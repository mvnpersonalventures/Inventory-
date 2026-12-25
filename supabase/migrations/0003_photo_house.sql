-- A house built from real photos and floor plans, plus account deletion.

-- =========================================================================
-- 1. Rooms remember how they really look, and whether their size is a guess
-- =========================================================================
alter table public.areas
  add column size_estimated boolean not null default false,
  add column floor_color text check (floor_color ~ '^#[0-9a-f]{6}$'),
  add column wall_color  text check (wall_color  ~ '^#[0-9a-f]{6}$'),
  add column floor_material text check (length(floor_material) <= 40);

-- =========================================================================
-- 2. Photos of the home
-- =========================================================================
-- Files live at {household_id}/{id}.jpg and {household_id}/{id}-s.jpg. The path
-- is derived, never stored, so no row can point at another home's file.
-- A photo with no room is temporary: a daily job deletes it, file included.
-- Removing a room therefore removes its photos within a day.
create table public.area_photos (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  area_id      uuid,
  width        int not null check (width  between 1 and 10000),
  height       int not null check (height between 1 and 10000),
  position     int not null default 0,   -- best overview of the room first
  created_at   timestamptz not null default now(),
  unique (id, household_id),
  foreign key (area_id, household_id) references public.areas (id, household_id)
    on delete set null (area_id)
);
create index area_photos_area_idx on public.area_photos (household_id, area_id);
create index area_photos_loose_idx on public.area_photos (created_at) where area_id is null;

alter table public.area_photos enable row level security;
create policy area_photos_select on public.area_photos for select
  using (public.is_household_member(household_id));
create policy area_photos_update on public.area_photos for update
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
-- The server adds and removes photos so the row and its files stay in step.
-- Members may only choose which room a photo belongs to.
revoke insert, update, delete, truncate on public.area_photos from anon, authenticated;
grant update (area_id, position) on public.area_photos to authenticated;

-- Where an appliance appears: a point on one photo, as fractions of its size.
alter table public.assets
  add column photo_id uuid,
  add column pin_x real check (pin_x between 0 and 1),
  add column pin_y real check (pin_y between 0 and 1),
  add constraint assets_photo_fk foreign key (photo_id, household_id)
    references public.area_photos (id, household_id) on delete set null (photo_id);

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('home-photos', 'home-photos', false, 4194304, array['image/jpeg'])
    on conflict (id) do nothing;
    -- Read only. Uploads go through the server, which checks them first.
    create policy home_photos_read on storage.objects for select to authenticated
      using (bucket_id = 'home-photos' and (storage.foldername(name))[1] in (
        select household_id::text from public.household_members where user_id = auth.uid()));
  end if;
end$$;

-- =========================================================================
-- 3. Save a reviewed house in one step, so a failure can't leave half of one
-- =========================================================================
-- Runs as the caller: row-level security still decides what they can touch.
create or replace function public.save_house(p_household uuid, p jsonb)
returns void language plpgsql security invoker set search_path = public as $$
declare wanted int; done int;
begin
  insert into areas as a (id, household_id, name, icon, kind, sort_order, floor, x, y, w, d,
                          size_estimated, floor_color, wall_color, floor_material)
    select r.id, p_household, r.name, r.icon, r.kind, r.sort_order, r.floor, r.x, r.y, r.w, r.d,
           r.size_estimated, r.floor_color, r.wall_color, r.floor_material
    from jsonb_to_recordset(p->'areas') as r(id uuid, name text, icon text, kind text, sort_order int,
      floor int, x int, y int, w int, d int, size_estimated boolean, floor_color text, wall_color text, floor_material text)
  on conflict (id) do update set
    name = excluded.name, icon = excluded.icon,
    floor = excluded.floor, x = excluded.x, y = excluded.y, w = excluded.w, d = excluded.d,
    size_estimated = excluded.size_estimated,
    -- A room not in these photos keeps the look it had.
    floor_color = coalesce(excluded.floor_color, a.floor_color),
    wall_color = coalesce(excluded.wall_color, a.wall_color),
    floor_material = coalesce(excluded.floor_material, a.floor_material);

  wanted := jsonb_array_length(p->'photos');
  update area_photos ph set area_id = r.area_id, position = coalesce(r.position, 0)
    from jsonb_to_recordset(p->'photos') as r(id uuid, area_id uuid, position int)
    where ph.id = r.id and ph.household_id = p_household;
  get diagnostics done = row_count;
  if done <> wanted then raise exception 'photos_expired' using errcode = 'P0001'; end if;

  insert into assets (id, household_id, area_id, kind, name, brand, photo_id, pin_x, pin_y)
    select r.id, p_household, r.area_id, r.kind, r.name, r.brand, r.photo_id, r.pin_x, r.pin_y
    from jsonb_to_recordset(p->'assets') as r(id uuid, area_id uuid, kind text, name text, brand text, photo_id uuid, pin_x real, pin_y real);

  -- Appliances already on record: show where they are instead of adding twins.
  update assets s set photo_id = r.photo_id, pin_x = r.pin_x, pin_y = r.pin_y
    from jsonb_to_recordset(p->'pins') as r(asset_id uuid, photo_id uuid, pin_x real, pin_y real)
    where s.id = r.asset_id and s.household_id = p_household;

  insert into maintenance_tasks (household_id, asset_id, title, interval_days, next_due_on, est_minutes, est_cost, supplies)
    select p_household, r.asset_id, r.title, r.interval_days, r.next_due_on, r.est_minutes, r.est_cost, r.supplies
    from jsonb_to_recordset(p->'tasks') as r(asset_id uuid, title text, interval_days int, next_due_on date, est_minutes int, est_cost numeric, supplies text);
end$$;

-- =========================================================================
-- 4. Account deletion
-- =========================================================================
-- Someone leaving a shared home must not take the home, or its scans, with them.
alter table public.households alter column created_by drop not null,
  drop constraint households_created_by_fkey,
  add constraint households_created_by_fkey foreign key (created_by) references auth.users(id) on delete set null;
alter table public.scans alter column created_by drop not null,
  drop constraint scans_created_by_fkey,
  add constraint scans_created_by_fkey foreign key (created_by) references auth.users(id) on delete set null;

-- Homes that end with this person, because nobody else lives there.
create or replace function public.homes_only_mine(p_user uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select m.household_id from household_members m
  where m.user_id = p_user and not exists (
    select 1 from household_members o where o.household_id = m.household_id and o.user_id <> p_user);
$$;

create or replace function public.erase_user(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare gone uuid[] := array(select homes_only_mine(p_user));
begin
  -- A shared home always keeps an owner: the longest-standing other member.
  update household_members m set role = 'owner'
  from (select distinct on (o.household_id) o.household_id, o.user_id
        from household_members o
        where o.user_id <> p_user
          and o.household_id in (select household_id from household_members where user_id = p_user)
          and not exists (select 1 from household_members k
            where k.household_id = o.household_id and k.user_id <> p_user and k.role = 'owner')
        order by o.household_id, o.created_at) heir
  where m.household_id = heir.household_id and m.user_id = heir.user_id;

  delete from audit_log where household_id = any(gone) or user_id = p_user;
  -- Keep spend totals for the books, without the person.
  update usage_ledger set user_id = null where user_id = p_user;
  delete from scan_photos where household_id = any(gone);
  delete from households where id = any(gone);
  delete from household_members where user_id = p_user;
end$$;
revoke execute on function public.homes_only_mine(uuid), public.erase_user(uuid) from public, anon, authenticated;
grant execute on function public.homes_only_mine(uuid), public.erase_user(uuid) to service_role;
