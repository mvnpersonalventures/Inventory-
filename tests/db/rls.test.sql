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
rollback;
