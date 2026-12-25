-- Whole-home management: house model, assets, maintenance, projects, push.
-- Also repairs 0001's access rules. Safe on a database where 0001 was applied
-- (fully or partially).

-- =========================================================================
-- 1. Repairs to 0001
-- =========================================================================
create index if not exists usage_ledger_household_month_idx
  on public.usage_ledger (household_id, created_at);

-- Owner check that does not go through RLS. The 0001 policies queried
-- household_members from inside its own policy, which Postgres rejects with
-- "infinite recursion" on every read.
create or replace function public.is_household_owner(h uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.household_members
    where household_id = h and user_id = auth.uid() and role = 'owner'
  );
$$;

drop policy if exists hm_modify on public.household_members;
drop policy if exists hm_update on public.household_members;
drop policy if exists hm_delete on public.household_members;
-- No insert policy: members are added by the creation trigger or by the
-- invite-accept route (service role).
create policy hm_update on public.household_members
  for update using (public.is_household_owner(household_id))
  with check (public.is_household_owner(household_id));
create policy hm_delete on public.household_members
  for delete using (public.is_household_owner(household_id));

drop policy if exists hi_modify on public.household_invites;
drop policy if exists hi_select on public.household_invites;
-- Invite rows carry the join token, so only owners may read them.
create policy hi_owner on public.household_invites
  for all using (public.is_household_owner(household_id))
  with check (public.is_household_owner(household_id) and invited_by = auth.uid());

-- INSERT ... RETURNING checks the select policy before the AFTER trigger has
-- added the creator as a member, so the creator must be able to see the row.
drop policy if exists households_select on public.households;
create policy households_select on public.households
  for select using (public.is_household_member(id) or created_by = auth.uid());

-- Money and usage: members may read scans but not rewrite their cost.
revoke insert, update, delete on public.usage_ledger, public.audit_log from anon, authenticated;

-- =========================================================================
-- 2. House model: an area is now a room (or a storage unit inside a room)
-- =========================================================================
alter table public.households
  add column if not exists year_built int check (year_built between 1600 and 2200),
  add column if not exists square_feet int check (square_feet between 50 and 100000);

alter table public.areas
  add column kind      text not null default 'room' check (kind in ('room', 'outdoor', 'storage')),
  add column parent_id uuid,
  add column floor     int check (floor between -2 and 6),
  -- Position and size on the floor plan, in feet. Null = not placed yet.
  add column x int check (x between 0 and 500),
  add column y int check (y between 0 and 500),
  add column w int check (w between 2 and 200),
  add column d int check (d between 2 and 200),
  add constraint areas_placed_whole check (num_nulls(floor, x, y, w, d) in (0, 5)),
  add constraint areas_id_household_key unique (id, household_id),
  add constraint areas_parent_fk foreign key (parent_id, household_id)
    references public.areas (id, household_id) on delete set null (parent_id);

-- Composite keys stop a row in one household pointing at another's room.
-- It replaces the plain key: two links between the same tables would make API
-- joins ambiguous.
alter table public.items
  drop constraint if exists items_area_id_fkey,
  add constraint items_area_household_fk foreign key (area_id, household_id)
    references public.areas (id, household_id) on delete cascade;

update public.areas set kind = 'storage' where icon = 'refrigerator';

create or replace function public.seed_default_areas()
returns trigger language plpgsql security definer set search_path = public as $$
declare kitchen uuid;
begin
  insert into public.areas (household_id, name, icon, color, sort_order, is_default)
    values (new.id, 'Kitchen', 'utensils-crossed', 'amber', 10, true)
    returning id into kitchen;
  insert into public.areas (household_id, name, icon, color, sort_order, is_default, kind, parent_id) values
    (new.id, 'Upstairs Refrigerator',   'refrigerator', 'sky',  20, true, 'storage', kitchen),
    (new.id, 'Downstairs Refrigerator', 'refrigerator', 'cyan', 30, true, 'storage', null);
  insert into public.areas (household_id, name, icon, color, sort_order, is_default) values
    (new.id, 'Garage',         'car',    'slate', 40, true),
    (new.id, 'Utility Closet', 'wrench', 'zinc',  50, true),
    (new.id, 'Attic',          'home',   'stone', 60, true);
  return new;
end$$;

-- =========================================================================
-- 3. Assets: appliances, systems, fixtures
-- =========================================================================
create table public.assets (
  id                  uuid primary key default gen_random_uuid(),
  household_id        uuid not null references public.households(id) on delete cascade,
  area_id             uuid,
  kind                text not null,               -- key in lib/home/catalog.ts
  name                text not null,
  brand               text,
  model               text,
  serial              text,
  installed_on        date,
  condition           text not null default 'good' check (condition in ('good', 'fair', 'poor')),
  life_years          numeric check (life_years > 0 and life_years <= 150),
  replacement_cost    numeric check (replacement_cost >= 0),
  warranty_until      date,
  notes               text,
  retired_at          timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (id, household_id),
  foreign key (area_id, household_id) references public.areas (id, household_id)
    on delete set null (area_id)
);
create index assets_household_idx on public.assets (household_id) where retired_at is null;

-- =========================================================================
-- 4. Recurring maintenance
-- =========================================================================
create table public.maintenance_tasks (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references public.households(id) on delete cascade,
  asset_id       uuid,
  area_id        uuid,
  title          text not null,
  interval_days  int  not null check (interval_days between 1 and 7300),
  next_due_on    date not null,
  last_done_on   date,
  est_minutes    int check (est_minutes between 1 and 10000),
  est_cost       numeric check (est_cost >= 0),
  supplies       text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, household_id),
  foreign key (asset_id, household_id) references public.assets (id, household_id) on delete cascade,
  foreign key (area_id, household_id) references public.areas (id, household_id)
    on delete set null (area_id)
);
create index maintenance_due_idx on public.maintenance_tasks (household_id, next_due_on);

create table public.maintenance_log (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  task_id      uuid not null,
  done_on      date not null,
  cost         numeric check (cost >= 0),
  notes        text,
  done_by      uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  foreign key (task_id, household_id) references public.maintenance_tasks (id, household_id) on delete cascade
);
create index maintenance_log_task_idx on public.maintenance_log (task_id, done_on desc);

-- Logging and rescheduling happen together or not at all. Runs as the caller,
-- so RLS still decides which tasks can be completed.
create or replace function public.complete_maintenance(p_task uuid, p_done_on date, p_cost numeric default null)
returns date language plpgsql security invoker set search_path = public as $$
declare t public.maintenance_tasks;
begin
  select * into t from public.maintenance_tasks where id = p_task for update;
  if not found then return null; end if;
  -- A double tap (or two family members) must not log the same job twice.
  if t.last_done_on = p_done_on then return t.next_due_on; end if;
  insert into public.maintenance_log (household_id, task_id, done_on, cost, done_by)
    values (t.household_id, t.id, p_done_on, p_cost, auth.uid());
  update public.maintenance_tasks
    set last_done_on = greatest(coalesce(last_done_on, p_done_on), p_done_on),
        next_due_on = greatest(coalesce(last_done_on, p_done_on), p_done_on) + interval_days
    where id = t.id
    returning next_due_on into t.next_due_on;
  return t.next_due_on;
end$$;

-- =========================================================================
-- 5. Projects: one-off to-dos, repairs, remodels
-- =========================================================================
create table public.projects (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  area_id       uuid,
  asset_id      uuid,
  title         text not null,
  kind          text not null default 'todo' check (kind in ('todo', 'repair', 'remodel')),
  status        text not null default 'planned' check (status in ('idea', 'planned', 'in_progress', 'done')),
  priority      int  not null default 2 check (priority between 1 and 3),   -- 1 = high
  est_minutes   int check (est_minutes between 1 and 100000),
  est_cost      numeric check (est_cost >= 0),
  due_on        date,
  notes         text,
  completed_at  timestamptz,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  foreign key (area_id, household_id) references public.areas (id, household_id)
    on delete set null (area_id),
  foreign key (asset_id, household_id) references public.assets (id, household_id)
    on delete set null (asset_id)
);
create index projects_open_idx on public.projects (household_id, status, priority);

-- =========================================================================
-- 6. Push notifications
-- =========================================================================
create table public.push_subscriptions (
  endpoint          text primary key,
  user_id           uuid not null references auth.users(id) on delete cascade,
  household_id      uuid not null references public.households(id) on delete cascade,
  p256dh            text not null,
  auth              text not null,
  last_notified_on  date,
  created_at        timestamptz not null default now()
);
create index push_household_idx on public.push_subscriptions (household_id);

-- =========================================================================
-- 7. Row-level security
-- =========================================================================
alter table public.assets             enable row level security;
alter table public.maintenance_tasks  enable row level security;
alter table public.maintenance_log    enable row level security;
alter table public.projects           enable row level security;
alter table public.push_subscriptions enable row level security;

create policy assets_rw on public.assets for all
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
create policy maintenance_tasks_rw on public.maintenance_tasks for all
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
create policy projects_rw on public.projects for all
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
-- The log is append-only history.
create policy maintenance_log_select on public.maintenance_log for select
  using (public.is_household_member(household_id));
create policy maintenance_log_insert on public.maintenance_log for insert
  with check (public.is_household_member(household_id) and done_by = auth.uid());
-- A device belongs to one person, even within a household.
create policy push_own on public.push_subscriptions for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_household_member(household_id));

create trigger trg_assets_updated      before update on public.assets            for each row execute function public.touch_updated_at();
create trigger trg_maintenance_updated before update on public.maintenance_tasks for each row execute function public.touch_updated_at();
create trigger trg_projects_updated    before update on public.projects          for each row execute function public.touch_updated_at();

-- Private photo bucket, so it is no longer a manual step.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('scan-photos', 'scan-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
  end if;
end$$;

-- =========================================================================
-- 8. AI spend and request totals, summed in the database
-- =========================================================================
-- Summing rows in the app silently under-counts past PostgREST's row limit,
-- which would let a busy household run past its cap.
create or replace function public.ai_usage(p_household uuid, p_user uuid)
returns table (month_cost numeric, user_calls_last_hour bigint)
language sql stable security definer set search_path = public as $$
  select
    coalesce(sum(cost_usd) filter (where created_at >= date_trunc('month', now())), 0),
    count(*) filter (where user_id = p_user and created_at > now() - interval '1 hour')
  from public.usage_ledger
  where household_id = p_household
    and created_at >= least(date_trunc('month', now()), now() - interval '1 hour');
$$;
revoke execute on function public.ai_usage(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ai_usage(uuid, uuid) to service_role;
