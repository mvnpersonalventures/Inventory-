-- Stand-in for the parts of Supabase the migrations rely on, so CI can test
-- access rules on a plain Postgres. Never run this on a real project.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create role authenticator login noinherit; grant anon,authenticated,service_role to authenticator;
  end if;
end$$;
create schema auth; create table auth.users(id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims',true)::json->>'sub','')::uuid $$;
grant usage on schema auth, public to anon,authenticated,service_role; grant execute on all functions in schema auth to public;
alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
alter default privileges in schema public grant all on sequences to anon,authenticated,service_role;
insert into auth.users values ('00000000-0000-4000-8000-00000000000a','a@test.dev'),('00000000-0000-4000-8000-00000000000b','b@test.dev');

create schema storage; grant usage on schema storage to anon,authenticated,service_role;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security; grant all on storage.objects to anon,authenticated,service_role;
create function storage.foldername(n text) returns text[] language sql immutable as $$ select (string_to_array(n,'/'))[1:array_length(string_to_array(n,'/'),1)-1] $$;
