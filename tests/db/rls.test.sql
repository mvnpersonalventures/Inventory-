-- Access-rule tests. Run after the stub and all migrations:
--   psql -v ON_ERROR_STOP=1 -f tests/db/rls.test.sql
-- Any failed assertion aborts with a non-zero exit.
begin;
create function pg_temp.act_as(u text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u)::text, true);
$$;
create function pg_temp.refuses(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return true; end$$;

do $$
begin
  assert not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 'a public table has RLS off';
end$$;

set local role authenticated;
do $$
declare a uuid := '00000000-0000-4000-8000-00000000000a'; b uuid := '00000000-0000-4000-8000-00000000000b';
  ha uuid; hb uuid; ra uuid; rb uuid; asset uuid; task uuid; due date;
begin
  perform pg_temp.act_as(a::text);
  insert into households (name, created_by) values ('A', a) returning id into ha;
  assert (select count(*) from areas) = 6, 'default areas not seeded';
  assert (select role from household_members where user_id = a) = 'owner', 'creator is not owner';
  select id into ra from areas where name = 'Kitchen';
  insert into items (household_id, area_id, name) values (ha, ra, 'Milk');
  insert into assets (household_id, area_id, kind, name) values (ha, ra, 'refrigerator', 'Fridge') returning id into asset;
  insert into maintenance_tasks (household_id, asset_id, title, interval_days, next_due_on)
    values (ha, asset, 'Water filter', 180, '2026-01-01') returning id into task;
  insert into projects (household_id, title) values (ha, 'Paint');

  due := complete_maintenance(task, '2026-02-01');
  assert due = date '2026-02-01' + 180, 'next due date wrong';
  perform complete_maintenance(task, '2026-02-01');
  assert (select count(*) from maintenance_log) = 1, 'double completion logged twice';

  perform pg_temp.act_as(b::text);
  insert into households (name, created_by) values ('B', b) returning id into hb;
  select id into rb from areas where name = 'Kitchen';
  assert (select count(*) from households) = 1 and (select count(*) from items) = 0
     and (select count(*) from assets) = 0 and (select count(*) from maintenance_tasks) = 0
     and (select count(*) from maintenance_log) = 0 and (select count(*) from projects) = 0,
     'B can read A''s home';
  assert complete_maintenance(task, '2026-03-01') is null, 'B completed A''s task';
  assert pg_temp.refuses(format('insert into items (household_id, area_id, name) values (%L, %L, ''x'')', ha, ra)), 'B wrote to A';
  assert pg_temp.refuses(format('insert into items (household_id, area_id, name) values (%L, %L, ''x'')', hb, ra)), 'B''s item sits in A''s room';
  assert pg_temp.refuses(format('insert into household_members values (%L, %L, ''owner'')', ha, b)), 'B joined A uninvited';
  assert pg_temp.refuses(format('insert into usage_ledger (household_id, model, cost_usd) values (%L, ''m'', -99)', hb)), 'spend ledger is writable';
  assert pg_temp.refuses(format('insert into push_subscriptions values (''e'', %L, %L, ''k'', ''a'')', b, ha)), 'B subscribed to A''s reminders';
end$$;

-- Photos of the inside of someone's home, saving a house, and leaving.
reset role;
do $$
declare a uuid := '00000000-0000-4000-8000-00000000000a'; b uuid := '00000000-0000-4000-8000-00000000000b';
  ha uuid := (select id from households where name = 'A'); hb uuid := (select id from households where name = 'B');
  pa uuid := gen_random_uuid(); pb uuid := gen_random_uuid(); room uuid := gen_random_uuid(); asset uuid := gen_random_uuid();
  kitchen_b uuid := (select id from areas where household_id = hb and name = 'Kitchen'); house jsonb;
begin
  insert into area_photos (id, household_id, width, height) values (pa, ha, 100, 80), (pb, hb, 100, 80);
  insert into storage.objects (bucket_id, name) values ('home-photos', ha || '/' || pa || '.jpg'), ('home-photos', hb || '/' || pb || '.jpg');
  set local role authenticated;

  perform pg_temp.act_as(b::text);
  assert (select array_agg(id) from area_photos) = array[pb], 'B sees A''s photo rows';
  assert (select count(*) from storage.objects) = 1, 'B can open A''s photo files';
  assert pg_temp.refuses(format('insert into storage.objects (bucket_id, name) values (''home-photos'', %L)', hb || '/x.jpg')), 'members can bypass upload checks';
  assert pg_temp.refuses(format('update area_photos set household_id = %L where id = %L', ha, pb)), 'photo can change homes';
  assert pg_temp.refuses(format('delete from area_photos where id = %L', pb)), 'photo row removed without its file';
  assert pg_temp.refuses(format('select save_house(%L, %L)', ha, '{"areas":[{"id":"' || room || '","name":"X","icon":"box","kind":"room","sort_order":1,"size_estimated":true}],"photos":[],"assets":[],"pins":[],"tasks":[]}')), 'B built in A''s home';
  assert pg_temp.refuses(format('select homes_only_mine(%L)', a)) and pg_temp.refuses(format('select erase_user(%L)', a)), 'B can erase A';

  perform pg_temp.act_as(a::text);
  house := jsonb_build_object(
    'areas', jsonb_build_array(jsonb_build_object('id', room, 'name', 'Den', 'icon', 'sofa', 'kind', 'room', 'sort_order', 1, 'floor', 0, 'x', 0, 'y', 0, 'w', 12, 'd', 10, 'size_estimated', true, 'floor_color', '#aa8866')),
    'photos', jsonb_build_array(jsonb_build_object('id', pa, 'area_id', room)),
    'assets', jsonb_build_array(jsonb_build_object('id', asset, 'area_id', room, 'kind', 'furnace', 'name', 'Furnace', 'photo_id', pa, 'pin_x', 0.5, 'pin_y', 0.25)),
    'pins', '[]'::jsonb,
    'tasks', jsonb_build_array(jsonb_build_object('asset_id', asset, 'title', 'Filter', 'interval_days', 90, 'next_due_on', '2027-01-01')));
  perform save_house(ha, house);
  assert (select area_id from area_photos where id = pa) = room and (select pin_x from assets where id = asset) = 0.5, 'house not saved';
  -- All or nothing: someone else's photo in the list undoes the new room too.
  assert pg_temp.refuses(format('select save_house(%L, %L)', ha, jsonb_set(jsonb_set(jsonb_set(jsonb_set(house, '{areas,0,id}', to_jsonb(gen_random_uuid())), '{areas,0,name}', '"Half"'), '{photos,0,id}', to_jsonb(pb)), '{assets}', '[]'))), 'used B''s photo';
  assert not exists (select 1 from areas where name = 'Half'), 'half a house was saved';
  delete from areas where id = room;
  assert (select area_id is null from area_photos where id = pa), 'photo of a deleted room is not queued for cleanup';

  -- B joins A's home, then A leaves for good.
  reset role;
  insert into household_members values (ha, b, 'member');
  assert (select count(*) from homes_only_mine(a)) = 0, 'a shared home counted as private';
  perform erase_user(a);
  delete from auth.users where id = a;
  assert (select role from household_members where household_id = ha and user_id = b) = 'owner', 'home left without an owner';
  assert exists (select 1 from items where household_id = ha), 'shared home lost its contents';
  perform erase_user(b);
  delete from auth.users where id = b;
  assert not exists (select 1 from households) and not exists (select 1 from area_photos), 'data outlived its people';
end$$;
rollback;
