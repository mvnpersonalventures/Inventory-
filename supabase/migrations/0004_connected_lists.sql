-- The lists keep each other up to date:
--   running low -> shopping list -> bought -> back in stock
--   upkeep due  -> shopping list -> bought -> spare part -> used when done
-- Also: undo a finished job, and replace an appliance without losing its upkeep.

-- =========================================================================
-- 1. Links. Each includes the household, so a link can't cross homes.
-- =========================================================================
alter table public.items add constraint items_id_household_key unique (id, household_id);

alter table public.shopping_list_items
  drop constraint shopping_list_items_linked_item_id_fkey,
  add constraint shopping_item_fk foreign key (linked_item_id, household_id)
    references public.items (id, household_id) on delete set null (linked_item_id),
  add column task_id uuid,
  add constraint shopping_task_fk foreign key (task_id, household_id)
    references public.maintenance_tasks (id, household_id) on delete set null (task_id),
  add column auto boolean not null default false,       -- added because something ran low
  add column stocked_at timestamptz;                    -- put into inventory, or deliberately not
update public.shopping_list_items set stocked_at = completed_at;
create unique index shopping_one_open_per_item on public.shopping_list_items (linked_item_id)
  where completed_at is null and linked_item_id is not null;
create unique index shopping_one_open_per_task on public.shopping_list_items (task_id)
  where completed_at is null and task_id is not null;

alter table public.maintenance_tasks
  add column part_item_id uuid,
  add constraint maintenance_part_fk foreign key (part_item_id, household_id)
    references public.items (id, household_id) on delete set null (part_item_id);

-- What a finished job changed, so it can be put back.
alter table public.maintenance_log
  add column prev_due_on date, add column prev_done_on date, add column used_item_id uuid;

-- =========================================================================
-- 2. Running low
-- =========================================================================
create or replace function public.sync_low_item() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if new.deleted_at is not null or not new.is_low then
    delete from shopping_list_items where linked_item_id = new.id and auto and completed_at is null;
  -- Only at the moment it becomes low. Someone who removes it from the list meant it.
  elsif tg_op = 'INSERT' or not old.is_low or old.deleted_at is not null then
    if not exists (select 1 from shopping_list_items where linked_item_id = new.id and completed_at is null) then
      insert into shopping_list_items (household_id, name, unit, linked_item_id, auto, added_by, quantity)
        values (new.household_id, new.name, new.unit, new.id, true, auth.uid(),
                greatest(1, floor(new.low_stock_threshold - new.quantity) + 1));
    end if;
  end if;
  return null;
end$$;
create trigger trg_items_low after insert or update of quantity, low_stock_threshold, deleted_at on public.items
  for each row execute function public.sync_low_item();

-- "Milk" typed by hand is the milk already in the fridge.
create or replace function public.link_shopping_item() returns trigger
language plpgsql security invoker set search_path = public as $$
declare found uuid[];
begin
  if new.linked_item_id is null and new.task_id is null then
    found := array(select id from items where household_id = new.household_id and deleted_at is null
      and lower(name) = lower(new.name) and lower(unit) = lower(new.unit) limit 2);
    if cardinality(found) = 1 and not exists (
      select 1 from shopping_list_items where linked_item_id = found[1] and completed_at is null)
    then new.linked_item_id := found[1]; end if;
  end if;
  return new;
end$$;
create trigger trg_shopping_link before insert on public.shopping_list_items
  for each row execute function public.link_shopping_item();

-- =========================================================================
-- 3. Bought, and put away
-- =========================================================================
create or replace function public.add_stock(p_item uuid, p_quantity numeric, p_today date)
returns uuid language sql security invoker set search_path = public as $$
  update items set
    -- The old date belonged to what has been used up.
    expiration_date = case when quantity <= 0 then null else expiration_date end,
    quantity = quantity + p_quantity, purchased_at = p_today
  where id = p_item and deleted_at is null returning area_id;
$$;

-- Ticks or unticks a row. Something already in inventory is restocked at once.
-- Returns where it went, or null if someone still has to say.
create or replace function public.set_bought(p_row uuid, p_bought boolean, p_today date)
returns table (area_id uuid) language plpgsql security invoker set search_path = public as $$
declare r shopping_list_items; went uuid;
begin
  select * into r from shopping_list_items s where s.id = p_row for update;
  if not found then return; end if;
  if p_bought and r.completed_at is null then
    -- Closed before stock changes, so the low-stock trigger leaves it alone.
    update shopping_list_items set completed_at = now() where id = r.id;
    if r.linked_item_id is not null then
      went := add_stock(r.linked_item_id, r.quantity, p_today);
      if went is not null then update shopping_list_items set stocked_at = now() where id = r.id; end if;
    end if;
  elsif not p_bought and r.completed_at is not null then
    delete from shopping_list_items s where s.id <> r.id and s.completed_at is null
      and (s.linked_item_id = r.linked_item_id or s.task_id = r.task_id);
    update shopping_list_items set completed_at = null, stocked_at = null where id = r.id;
    if r.stocked_at is not null and r.linked_item_id is not null then
      update items set quantity = greatest(0, quantity - r.quantity) where id = r.linked_item_id;
    end if;
  end if;
  return query select went;
end$$;

-- Puts a bought row into a place. No place means "don't keep track of this".
create or replace function public.put_away(p_row uuid, p_area uuid, p_today date)
returns void language plpgsql security invoker set search_path = public as $$
declare r shopping_list_items; item uuid;
begin
  select * into r from shopping_list_items where id = p_row and completed_at is not null and stocked_at is null for update;
  if not found then return; end if;
  if p_area is not null then
    select id into item from items where household_id = r.household_id and area_id = p_area and deleted_at is null
      and lower(name) = lower(r.name) and lower(unit) = lower(r.unit) limit 1;
    if item is null then
      insert into items (household_id, area_id, name, quantity, unit, purchased_at, created_by)
        values (r.household_id, p_area, r.name, r.quantity, r.unit, p_today, auth.uid()) returning id into item;
    else
      perform add_stock(item, r.quantity, p_today);
    end if;
    if r.task_id is not null then update maintenance_tasks set part_item_id = item where id = r.task_id; end if;
  end if;
  update shopping_list_items set stocked_at = now(), linked_item_id = coalesce(item, linked_item_id) where id = r.id;
end$$;

-- =========================================================================
-- 4. Finishing a job uses its spare part, and can be undone
-- =========================================================================
create or replace function public.complete_maintenance(p_task uuid, p_done_on date, p_cost numeric default null)
returns date language plpgsql security invoker set search_path = public as $$
declare t public.maintenance_tasks; used uuid;
begin
  select * into t from public.maintenance_tasks where id = p_task for update;
  if not found then return null; end if;
  -- A double tap (or two family members) must not log the same job twice.
  if t.last_done_on = p_done_on then return t.next_due_on; end if;
  update items set quantity = quantity - 1
    where id = t.part_item_id and deleted_at is null and quantity >= 1 returning id into used;
  insert into public.maintenance_log (household_id, task_id, done_on, cost, done_by, prev_due_on, prev_done_on, used_item_id)
    values (t.household_id, t.id, p_done_on, p_cost, auth.uid(), t.next_due_on, t.last_done_on, used);
  update public.maintenance_tasks
    set last_done_on = greatest(coalesce(last_done_on, p_done_on), p_done_on),
        next_due_on = greatest(coalesce(last_done_on, p_done_on), p_done_on) + interval_days
    where id = t.id
    returning next_due_on into t.next_due_on;
  return t.next_due_on;
end$$;

-- History stays append-only for members. This removes only your own entry, only
-- while it is the latest and fresh, which is why it runs with extra rights.
create or replace function public.undo_maintenance(p_task uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare t maintenance_tasks; l maintenance_log;
begin
  select * into t from maintenance_tasks where id = p_task for update;
  if not found or not is_household_member(t.household_id) then return false; end if;
  select * into l from maintenance_log where task_id = t.id order by created_at desc limit 1;
  if not found or l.done_by is distinct from auth.uid() or l.done_on is distinct from t.last_done_on
    or l.prev_due_on is null or l.created_at < now() - interval '1 hour' then return false; end if;
  delete from maintenance_log where id = l.id;
  update maintenance_tasks set last_done_on = l.prev_done_on, next_due_on = l.prev_due_on where id = t.id;
  update items set quantity = quantity + 1 where id = l.used_item_id and household_id = t.household_id;
  return true;
end$$;

-- =========================================================================
-- 5. A new appliance in the old one's place
-- =========================================================================
create or replace function public.replace_asset(p_asset uuid, p_installed date, p_brand text, p_model text, p_today date)
returns uuid language plpgsql security invoker set search_path = public as $$
declare old assets; fresh uuid;
begin
  select * into old from assets where id = p_asset and retired_at is null for update;
  if not found then return null; end if;
  insert into assets (household_id, area_id, kind, name, brand, model, installed_on, life_years, replacement_cost, photo_id, pin_x, pin_y)
    values (old.household_id, old.area_id, old.kind, old.name, p_brand, p_model, p_installed, old.life_years, old.replacement_cost, old.photo_id, old.pin_x, old.pin_y)
    returning id into fresh;
  update assets set retired_at = now() where id = old.id;
  -- Copied, not moved: the old one keeps its history. Spares may not fit the new model.
  insert into maintenance_tasks (household_id, asset_id, area_id, title, interval_days, next_due_on, est_minutes, est_cost, supplies)
    select household_id, fresh, area_id, title, interval_days,
           greatest(p_installed + interval_days, p_today + least(7, interval_days)), est_minutes, est_cost, supplies
    from maintenance_tasks where asset_id = old.id;
  delete from shopping_list_items where completed_at is null and task_id in (select id from maintenance_tasks where asset_id = old.id);
  update projects set asset_id = fresh where asset_id = old.id and status <> 'done';
  return fresh;
end$$;

revoke execute on function public.add_stock(uuid, numeric, date), public.set_bought(uuid, boolean, date), public.put_away(uuid, uuid, date),
  public.undo_maintenance(uuid), public.replace_asset(uuid, date, text, text, date) from public, anon;
grant execute on function public.add_stock(uuid, numeric, date), public.set_bought(uuid, boolean, date), public.put_away(uuid, uuid, date),
  public.undo_maintenance(uuid), public.replace_asset(uuid, date, text, text, date) to authenticated;
