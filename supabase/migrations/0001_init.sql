-- Home Inventory: initial schema
-- Conventions:
--   * Every table has RLS enabled.
--   * Authorization is keyed on household_id; a user can read/write a row iff
--     they are a household_members row for that household.
--   * Service-role bypasses RLS by design (used only in trusted server routes).

create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

-- =========================================================================
-- households + membership
-- =========================================================================
create table public.households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  created_by  uuid not null references auth.users(id) on delete restrict,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.households enable row level security;

create type public.household_role as enum ('owner', 'member');

create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  role         public.household_role not null default 'member',
  created_at   timestamptz not null default now(),
  primary key (household_id, user_id)
);
alter table public.household_members enable row level security;

create table public.household_invites (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  email        text not null,
  token        text not null unique,
  invited_by   uuid not null references auth.users(id) on delete cascade,
  expires_at   timestamptz not null default (now() + interval '7 days'),
  accepted_at  timestamptz,
  created_at   timestamptz not null default now()
);
alter table public.household_invites enable row level security;

-- helper: is the calling user a member of this household?
create or replace function public.is_household_member(h uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.household_members
    where household_id = h and user_id = auth.uid()
  );
$$;

-- =========================================================================
-- areas (per household)
-- =========================================================================
create table public.areas (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name         text not null,
  icon         text not null default 'box',
  color        text not null default 'slate',
  sort_order   int  not null default 0,
  is_default   boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (household_id, name)
);
alter table public.areas enable row level security;

-- =========================================================================
-- categories (per household)
-- =========================================================================
create table public.categories (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name         text not null,
  color        text not null default 'slate',
  created_at   timestamptz not null default now(),
  unique (household_id, name)
);
alter table public.categories enable row level security;

-- =========================================================================
-- items
-- =========================================================================
create table public.items (
  id                  uuid primary key default gen_random_uuid(),
  household_id        uuid not null references public.households(id) on delete cascade,
  area_id             uuid not null references public.areas(id) on delete cascade,
  category_id         uuid references public.categories(id) on delete set null,
  name                text not null,
  brand               text,
  quantity            numeric not null default 1,
  unit                text not null default 'count',
  expiration_date     date,
  purchased_at        date,
  low_stock_threshold numeric,
  notes               text,
  primary_photo_path  text,
  is_low              boolean generated always as (
    low_stock_threshold is not null and quantity <= low_stock_threshold
  ) stored,
  created_by          uuid references auth.users(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  deleted_at          timestamptz
);
alter table public.items enable row level security;

create index items_household_area_idx on public.items (household_id, area_id) where deleted_at is null;
create index items_expiration_idx     on public.items (household_id, expiration_date) where deleted_at is null;
create index items_name_trgm_idx      on public.items using gin (name gin_trgm_ops);
create index items_low_idx            on public.items (household_id) where is_low = true and deleted_at is null;

-- =========================================================================
-- scans + detections
-- =========================================================================
create type public.scan_status as enum ('pending', 'reviewed', 'discarded');

create table public.scans (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  area_id      uuid not null references public.areas(id) on delete cascade,
  created_by   uuid not null references auth.users(id) on delete cascade,
  status       public.scan_status not null default 'pending',
  model        text not null,
  prompt_tokens     int  default 0,
  completion_tokens int  default 0,
  cache_read_tokens int  default 0,
  cost_usd          numeric(10,4) default 0,
  raw_response jsonb,
  created_at   timestamptz not null default now(),
  reviewed_at  timestamptz
);
alter table public.scans enable row level security;

create table public.scan_photos (
  id            uuid primary key default gen_random_uuid(),
  scan_id       uuid not null references public.scans(id) on delete cascade,
  household_id  uuid not null,
  storage_path  text not null,
  sha256        text,
  width         int,
  height        int,
  created_at    timestamptz not null default now()
);
alter table public.scan_photos enable row level security;

create table public.scan_detections (
  id              uuid primary key default gen_random_uuid(),
  scan_id         uuid not null references public.scans(id) on delete cascade,
  household_id    uuid not null,
  item_id         uuid references public.items(id) on delete set null,
  name            text not null,
  brand           text,
  quantity        numeric not null default 1,
  unit            text not null default 'count',
  expiration_date date,
  category_guess  text,
  confidence      numeric,
  evidence        text,
  accepted        boolean,
  created_at      timestamptz not null default now()
);
alter table public.scan_detections enable row level security;

-- =========================================================================
-- shopping list
-- =========================================================================
create table public.shopping_list_items (
  id              uuid primary key default gen_random_uuid(),
  household_id    uuid not null references public.households(id) on delete cascade,
  name            text not null,
  quantity        numeric not null default 1,
  unit            text not null default 'count',
  linked_item_id  uuid references public.items(id) on delete set null,
  added_by        uuid references auth.users(id) on delete set null,
  completed_at    timestamptz,
  created_at      timestamptz not null default now()
);
alter table public.shopping_list_items enable row level security;

-- =========================================================================
-- audit log
-- =========================================================================
create table public.audit_log (
  id            bigserial primary key,
  household_id  uuid not null,
  user_id       uuid,
  action        text not null,
  entity        text not null,
  entity_id     uuid,
  diff          jsonb,
  created_at    timestamptz not null default now()
);
alter table public.audit_log enable row level security;

-- =========================================================================
-- usage ledger (Anthropic spend tracking + cap enforcement)
-- =========================================================================
create table public.usage_ledger (
  id                bigserial primary key,
  household_id      uuid not null,
  user_id           uuid,
  scan_id           uuid references public.scans(id) on delete set null,
  model             text not null,
  prompt_tokens     int  not null default 0,
  completion_tokens int  not null default 0,
  cache_read_tokens int  not null default 0,
  cost_usd          numeric(10,4) not null default 0,
  created_at        timestamptz not null default now()
);
alter table public.usage_ledger enable row level security;

create index usage_ledger_household_month_idx
  on public.usage_ledger (household_id, date_trunc('month', created_at));

-- =========================================================================
-- triggers
-- =========================================================================
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end$$;

create trigger trg_households_updated  before update on public.households for each row execute function public.touch_updated_at();
create trigger trg_areas_updated       before update on public.areas      for each row execute function public.touch_updated_at();
create trigger trg_items_updated       before update on public.items      for each row execute function public.touch_updated_at();

-- Seed the 6 default areas whenever a household is created.
create or replace function public.seed_default_areas()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.areas (household_id, name, icon, color, sort_order, is_default) values
    (new.id, 'Kitchen',                  'utensils-crossed', 'amber',   10, true),
    (new.id, 'Upstairs Refrigerator',    'refrigerator',     'sky',     20, true),
    (new.id, 'Downstairs Refrigerator',  'refrigerator',     'cyan',    30, true),
    (new.id, 'Garage',                   'car',              'slate',   40, true),
    (new.id, 'Utility Closet',           'wrench',           'zinc',    50, true),
    (new.id, 'Attic',                    'home',             'stone',   60, true);
  return new;
end$$;

create trigger trg_seed_default_areas
  after insert on public.households
  for each row execute function public.seed_default_areas();

-- Auto-add the household creator as 'owner'.
create or replace function public.add_creator_as_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.household_members (household_id, user_id, role)
  values (new.id, new.created_by, 'owner');
  return new;
end$$;

create trigger trg_add_creator_as_owner
  after insert on public.households
  for each row execute function public.add_creator_as_owner();

-- Stamp household_id on dependent tables so RLS can be enforced cheaply.
create or replace function public.scan_photos_stamp_household()
returns trigger language plpgsql as $$
begin
  select s.household_id into new.household_id from public.scans s where s.id = new.scan_id;
  return new;
end$$;
create trigger trg_scan_photos_stamp_household
  before insert on public.scan_photos
  for each row execute function public.scan_photos_stamp_household();

create or replace function public.scan_detections_stamp_household()
returns trigger language plpgsql as $$
begin
  select s.household_id into new.household_id from public.scans s where s.id = new.scan_id;
  return new;
end$$;
create trigger trg_scan_detections_stamp_household
  before insert on public.scan_detections
  for each row execute function public.scan_detections_stamp_household();

-- =========================================================================
-- RLS policies
-- =========================================================================

-- households: a user can read households they belong to.
create policy households_select on public.households
  for select using (public.is_household_member(id));
create policy households_insert on public.households
  for insert with check (auth.uid() = created_by);
create policy households_update on public.households
  for update using (
    exists (select 1 from public.household_members
            where household_id = households.id and user_id = auth.uid() and role = 'owner')
  );
create policy households_delete on public.households
  for delete using (
    exists (select 1 from public.household_members
            where household_id = households.id and user_id = auth.uid() and role = 'owner')
  );

-- household_members: a user can see rows for households they belong to;
-- only owners can insert/delete (invite-accept flow uses service role).
create policy hm_select on public.household_members
  for select using (public.is_household_member(household_id));
create policy hm_modify on public.household_members
  for all
  using (
    exists (select 1 from public.household_members m
            where m.household_id = household_members.household_id
              and m.user_id = auth.uid() and m.role = 'owner')
  )
  with check (
    exists (select 1 from public.household_members m
            where m.household_id = household_members.household_id
              and m.user_id = auth.uid() and m.role = 'owner')
  );

-- household_invites: only members can read; only owners can write.
create policy hi_select on public.household_invites
  for select using (public.is_household_member(household_id));
create policy hi_modify on public.household_invites
  for all
  using (
    exists (select 1 from public.household_members m
            where m.household_id = household_invites.household_id
              and m.user_id = auth.uid() and m.role = 'owner')
  )
  with check (
    exists (select 1 from public.household_members m
            where m.household_id = household_invites.household_id
              and m.user_id = auth.uid() and m.role = 'owner')
  );

-- Generic "scoped by household_id" policy macro applied table-by-table:
create policy areas_rw on public.areas
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy categories_rw on public.categories
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy items_rw on public.items
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy scans_rw on public.scans
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy scan_photos_rw on public.scan_photos
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy scan_detections_rw on public.scan_detections
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy shopping_rw on public.shopping_list_items
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy audit_select on public.audit_log
  for select using (public.is_household_member(household_id));
-- writes to audit_log only by service role (no policy granted to authenticated).

create policy usage_select on public.usage_ledger
  for select using (public.is_household_member(household_id));
-- writes to usage_ledger only by service role.

-- =========================================================================
-- Storage bucket policies (run after `insert into storage.buckets ('scan-photos', ...)`)
-- The bucket itself is created by the app at deploy time / via Supabase Studio.
-- These policies restrict reads/writes to members of the household whose id
-- prefixes the object path: `{household_id}/{scan_id}/{filename}`.
-- =========================================================================
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    -- read: any household member
    if not exists (select 1 from pg_policies where schemaname='storage' and policyname='scan_photos_read') then
      execute $p$
        create policy scan_photos_read on storage.objects
          for select to authenticated
          using (
            bucket_id = 'scan-photos'
            and public.is_household_member((storage.foldername(name))[1]::uuid)
          )
      $p$;
    end if;
    -- write: any household member (server uses service role anyway, but this lets the client direct-upload)
    if not exists (select 1 from pg_policies where schemaname='storage' and policyname='scan_photos_write') then
      execute $p$
        create policy scan_photos_write on storage.objects
          for insert to authenticated
          with check (
            bucket_id = 'scan-photos'
            and public.is_household_member((storage.foldername(name))[1]::uuid)
          )
      $p$;
    end if;
  end if;
end$$;
