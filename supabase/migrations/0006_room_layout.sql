-- What is inside each room: its real shape, doors, windows and furniture.
-- Checked by the app before saving; the database only caps its size.
alter table public.areas
  add column layout jsonb check (jsonb_typeof(layout) = 'object' and pg_column_size(layout) < 60000);

-- Rooms can now sit on half-foot steps.
alter table public.areas
  alter column x type numeric(5,1), alter column y type numeric(5,1),
  alter column w type numeric(5,1), alter column d type numeric(5,1);

-- As before, plus the layout and half-foot sizes.
create or replace function public.save_house(p_household uuid, p jsonb)
returns void language plpgsql security invoker set search_path = public as $$
declare wanted int; done int;
begin
  insert into areas as a (id, household_id, name, icon, kind, sort_order, floor, x, y, w, d,
                          size_estimated, floor_color, wall_color, floor_material, layout)
    select r.id, p_household, r.name, r.icon, r.kind, r.sort_order, r.floor, r.x, r.y, r.w, r.d,
           r.size_estimated, r.floor_color, r.wall_color, r.floor_material, nullif(r.layout, 'null'::jsonb)
    from jsonb_to_recordset(p->'areas') as r(id uuid, name text, icon text, kind text, sort_order int,
      floor int, x numeric, y numeric, w numeric, d numeric, size_estimated boolean, floor_color text, wall_color text, floor_material text, layout jsonb)
  on conflict (id) do update set
    name = excluded.name, icon = excluded.icon,
    floor = excluded.floor, x = excluded.x, y = excluded.y, w = excluded.w, d = excluded.d,
    size_estimated = excluded.size_estimated,
    -- A room not in these photos keeps the look it had.
    floor_color = coalesce(excluded.floor_color, a.floor_color),
    wall_color = coalesce(excluded.wall_color, a.wall_color),
    floor_material = coalesce(excluded.floor_material, a.floor_material),
    layout = coalesce(excluded.layout, a.layout);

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
