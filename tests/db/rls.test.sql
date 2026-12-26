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

-- Lists that keep each other up to date.
reset role;
do $$
declare a uuid := '00000000-0000-4000-8000-00000000000a'; b uuid := '00000000-0000-4000-8000-00000000000b';
  ha uuid := (select id from households where name = 'A'); room uuid := (select id from areas where household_id = ha and name = 'Kitchen');
  milk uuid; line uuid; job uuid; fridge uuid; fresh uuid; due date;
begin
  set local role authenticated;
  perform pg_temp.act_as(a::text);

  insert into items (household_id, area_id, name, quantity, low_stock_threshold, expiration_date) values (ha, room, 'Oat milk', 3, 1, '2026-01-05') returning id into milk;
  assert not exists (select 1 from shopping_list_items where linked_item_id = milk), 'listed while in stock';
  update items set quantity = 0 where id = milk;
  select id into line from shopping_list_items where linked_item_id = milk and auto and completed_at is null and quantity = 2;
  assert line is not null, 'low item not listed';
  update items set quantity = 5 where id = milk;
  assert not exists (select 1 from shopping_list_items where linked_item_id = milk), 'restocked by hand but still listed';
  update items set quantity = 0 where id = milk;
  select id into line from shopping_list_items where linked_item_id = milk;
  assert (select area_id from set_bought(line, true, '2026-02-01')) = room, 'did not say where it went';
  perform set_bought(line, true, '2026-02-01');
  assert (select quantity = 2 and expiration_date is null and purchased_at = '2026-02-01' from items where id = milk), 'bought milk not stocked exactly once';
  perform set_bought(line, false, '2026-02-01');
  assert (select quantity from items where id = milk) = 0 and (select count(*) from shopping_list_items where linked_item_id = milk and completed_at is null) = 1, 'untick did not reverse';
  delete from shopping_list_items where id = line;
  update items set quantity = 0.5 where id = milk;
  assert not exists (select 1 from shopping_list_items where linked_item_id = milk), 'nags after being removed from the list';
  insert into shopping_list_items (household_id, name) values (ha, 'oat MILK') returning id into line;
  assert (select linked_item_id from shopping_list_items where id = line) = milk, 'typed name not matched to stock';

  -- A due filter: list, buy, put away, use, undo.
  insert into assets (household_id, area_id, kind, name, installed_on) values (ha, room, 'refrigerator', 'Fridge', '2015-01-01') returning id into fridge;
  insert into maintenance_tasks (household_id, asset_id, title, interval_days, next_due_on, supplies) values (ha, fridge, 'Filter', 182, '2026-02-01', 'Filter') returning id into job;
  insert into shopping_list_items (household_id, name, quantity, task_id) values (ha, 'Fridge filter', 2, job) returning id into line;
  assert (select area_id from set_bought(line, true, '2026-02-01')) is null, 'guessed a place';
  perform put_away(line, room, '2026-02-01'); perform put_away(line, room, '2026-02-01');
  assert (select i.quantity from maintenance_tasks t join items i on i.id = t.part_item_id where t.id = job) = 2, 'spare not stocked once';
  due := complete_maintenance(job, '2026-02-02');
  assert due = '2026-08-03' and (select quantity from items where name = 'Fridge filter') = 1, 'spare not used';

  perform pg_temp.act_as(b::text);
  assert not undo_maintenance(job), 'B undid A''s work';
  assert replace_asset(fridge, '2026-02-01', null, null, '2026-02-01') is null, 'B replaced A''s fridge';
  perform set_bought(line, false, '2026-02-01');
  perform pg_temp.act_as(a::text);
  assert (select completed_at is not null from shopping_list_items where id = line), 'B changed A''s list';

  assert undo_maintenance(job) and not undo_maintenance(job), 'undo should work once';
  assert (select next_due_on = '2026-02-01' and last_done_on is null from maintenance_tasks where id = job) and (select quantity from items where name = 'Fridge filter') = 2, 'undo incomplete';

  perform complete_maintenance(job, '2026-02-02');
  fresh := replace_asset(fridge, '2026-03-01', 'Bosch', 'B36', '2026-03-02');
  assert (select retired_at is not null from assets where id = fridge) and (select brand = 'Bosch' and area_id = room from assets where id = fresh), 'fridge not replaced';
  assert (select next_due_on = '2026-08-30' and part_item_id is null and last_done_on is null from maintenance_tasks where asset_id = fresh), 'new fridge has wrong upkeep';
  assert (select count(*) from maintenance_log where task_id = job) = 1, 'old history lost';
  assert replace_asset(fridge, '2026-03-01', null, null, '2026-03-02') is null, 'replaced twice';
end$$;

-- Families change, rooms get deleted, and each home's info stays private.
reset role;
do $$
declare a uuid := '00000000-0000-4000-8000-00000000000a'; b uuid := '00000000-0000-4000-8000-00000000000b';
  ha uuid := (select id from households where name = 'A'); hb uuid := (select id from households where name = 'B');
  old_room uuid := gen_random_uuid(); other uuid; theirs uuid := (select id from areas where household_id = (select id from households where name = 'B') limit 1); thing uuid;
begin
  set local role authenticated;
  perform pg_temp.act_as(b::text);
  assert manage_member(ha, a, 'remove') = 'forbidden' and manage_member(ha, b, 'owner') = 'forbidden', 'B managed A''s family';
  insert into home_notes (household_id, title) values (hb, 'Gas');
  assert pg_temp.refuses(format('insert into home_notes (household_id, title) values (%L, ''x'')', ha)), 'B wrote to A''s house info';

  perform pg_temp.act_as(a::text);
  assert not exists (select 1 from home_notes), 'A reads B''s house info';
  assert manage_member(ha, a, 'remove') = 'alone', 'last person walked out';
  delete from household_members where user_id = a; delete from households where id = ha;
  assert exists (select 1 from household_members where user_id = a) and exists (select 1 from households where id = ha), 'the app was bypassed';

  -- A room's shape and furniture are saved, and survive a reading that skips that room.
  select id into other from areas where household_id = ha and name = 'Kitchen';
  perform save_house(ha, jsonb_build_object('areas', jsonb_build_array(jsonb_build_object('id', other, 'name', 'Kitchen', 'icon', 'box', 'kind', 'room', 'sort_order', 0,
    'floor', 0, 'x', 0, 'y', 0, 'w', 12.5, 'd', 9, 'size_estimated', true, 'layout', '{"w":12.5,"things":[]}'::jsonb)), 'photos', '[]'::jsonb, 'assets', '[]'::jsonb, 'pins', '[]'::jsonb, 'tasks', '[]'::jsonb));
  assert (select w = 12.5 and layout->>'w' = '12.5' from areas where id = other), 'layout or half foot lost';
  perform save_house(ha, jsonb_build_object('areas', jsonb_build_array(jsonb_build_object('id', other, 'name', 'Kitchen', 'icon', 'box', 'kind', 'room', 'sort_order', 0,
    'floor', 0, 'x', 0, 'y', 0, 'w', 12.5, 'd', 9, 'size_estimated', true, 'layout', null)), 'photos', '[]'::jsonb, 'assets', '[]'::jsonb, 'pins', '[]'::jsonb, 'tasks', '[]'::jsonb));
  assert (select layout is not null from areas where id = other), 'layout wiped by a reading without one';
  -- Equipment from a listing keeps its age, and never overwrites one somebody entered.
  insert into assets (household_id, kind, name, installed_on) values (ha, 'boiler', 'Old boiler', '2001-01-01') returning id into thing;
  perform save_house(ha, jsonb_build_object('areas', '[]'::jsonb, 'photos', '[]'::jsonb, 'pins', '[]'::jsonb, 'tasks', '[]'::jsonb,
    'assets', jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'area_id', null, 'kind', 'roof', 'name', 'Listed roof', 'installed_on', '2018-07-01', 'notes', 'From the listing sheet.')),
    'dates', jsonb_build_array(jsonb_build_object('asset_id', thing, 'installed_on', '2015-07-01'))));
  assert (select installed_on = '2018-07-01' and notes is not null from assets where name = 'Listed roof'), 'listed roof lost its age';
  assert (select installed_on = '2001-01-01' from assets where id = thing), 'an age somebody entered was replaced';
  assert pg_temp.refuses(format('update areas set layout = ''[]'' where id = %L', other)), 'layout of the wrong shape accepted';
  insert into areas (id, household_id, name) values (old_room, ha, 'Old den');
  insert into items (household_id, area_id, name) values (ha, old_room, 'Lamp') returning id into thing;
  assert pg_temp.refuses(format('select delete_area(%L, %L)', old_room, theirs)), 'things moved into B''s home';
  assert delete_area(old_room, other), 'room not deleted';
  assert (select area_id from items where id = thing) = other, 'lamp lost with the room';
  assert not delete_area(theirs, null), 'A deleted B''s room';

  -- B moves in, is made an owner, and A leaves.
  reset role;
  insert into household_members values (ha, b, 'member');
  set local role authenticated;
  perform pg_temp.act_as(b::text);
  assert manage_member(ha, a, 'remove') = 'forbidden', 'a member removed the owner';
  perform pg_temp.act_as(a::text);
  assert manage_member(ha, a, 'remove') = 'ok', 'could not leave';
  assert not exists (select 1 from items where household_id = ha), 'still sees the home after leaving';
  perform pg_temp.act_as(b::text);
  assert (select role from household_members where household_id = ha and user_id = b) = 'owner', 'home left without an owner';
  -- Put things back for the checks below.
  reset role;
  insert into household_members values (ha, a, 'owner');
  delete from household_members where household_id = ha and user_id = b;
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
