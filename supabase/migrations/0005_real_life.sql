-- Real life: people have more than one home, families change, rooms get
-- deleted with things still in them, and someone needs the water shutoff now.

-- =========================================================================
-- 1. Who lives here
-- =========================================================================
-- Members change only through the function below, so a home never ends up
-- without an owner.
drop policy if exists hm_update on public.household_members;
drop policy if exists hm_delete on public.household_members;

create or replace function public.manage_member(p_household uuid, p_user uuid, p_action text)
returns text language plpgsql security definer set search_path = public as $$
declare boss boolean; heir uuid;
begin
  -- Locks everyone's row, so two people can't both leave as the last owner.
  perform 1 from household_members where household_id = p_household order by user_id for update;
  boss := is_household_owner(p_household);
  if not is_household_member(p_household) or not (boss or (p_user = auth.uid() and p_action = 'remove')) then return 'forbidden'; end if;
  if not exists (select 1 from household_members where household_id = p_household and user_id = p_user) then return 'missing'; end if;

  if p_action = 'owner' then
    update household_members set role = 'owner' where household_id = p_household and user_id = p_user;
  elsif p_action = 'remove' then
    select user_id into heir from household_members where household_id = p_household and user_id <> p_user
      order by (role = 'owner') desc, created_at limit 1;
    -- Leaving an otherwise empty home means deleting it, which is its own step.
    if heir is null then return 'alone'; end if;
    update household_members set role = 'owner' where household_id = p_household and user_id = heir;
    delete from household_members where household_id = p_household and user_id = p_user;
    update push_subscriptions set household_id = null where household_id = p_household and user_id = p_user;
  else return 'forbidden';
  end if;
  return 'ok';
end$$;
revoke execute on function public.manage_member(uuid, uuid, text) from public, anon;
grant execute on function public.manage_member(uuid, uuid, text) to authenticated;

-- Reminders follow the person to every home they belong to. Losing one home
-- must not silently turn them off.
alter table public.push_subscriptions alter column household_id drop not null,
  drop constraint push_subscriptions_household_id_fkey,
  add constraint push_subscriptions_household_id_fkey foreign key (household_id) references public.households(id) on delete set null;

-- Deleting a home goes through the app, which removes its photos first.
drop policy if exists households_delete on public.households;

-- =========================================================================
-- 2. Deleting a room without losing what is in it
-- =========================================================================
create or replace function public.delete_area(p_area uuid, p_move_to uuid)
returns boolean language plpgsql security invoker set search_path = public as $$
declare a areas;
begin
  select * into a from areas where id = p_area for update;
  if not found then return false; end if;
  if p_move_to is not null then
    if p_move_to = p_area then raise exception 'same room' using errcode = '23514'; end if;
    -- The household is part of each foreign key, so another home's room is refused.
    update items set area_id = p_move_to where area_id = p_area;
    update assets set area_id = p_move_to where area_id = p_area;
    update maintenance_tasks set area_id = p_move_to where area_id = p_area;
    update projects set area_id = p_move_to where area_id = p_area;
    update areas set parent_id = p_move_to where parent_id = p_area and id <> p_move_to;
  end if;
  delete from areas where id = p_area;
  return true;
end$$;
revoke execute on function public.delete_area(uuid, uuid) from public, anon;
grant execute on function public.delete_area(uuid, uuid) to authenticated;

-- =========================================================================
-- 3. House info: shutoffs, breaker panel, who to call
-- =========================================================================
create table public.home_notes (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 80),
  body          text check (char_length(body) <= 2000),
  phone         text check (char_length(phone) <= 40),
  urgent        boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index home_notes_household_idx on public.home_notes (household_id);
alter table public.home_notes enable row level security;
create policy home_notes_rw on public.home_notes for all
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
create trigger trg_home_notes_updated before update on public.home_notes for each row execute function public.touch_updated_at();
