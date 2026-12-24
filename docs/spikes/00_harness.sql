-- Minimal stand-in for the parts of Supabase the spike relies on. Not a migration.
create extension if not exists btree_gist;
do $$ begin
  if not exists (select from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select from pg_roles where rolname='app_worker')    then create role app_worker    nologin; end if;
  -- Login roles used by the two apps. NOINHERIT: they hold no table access until a transaction switches role.
  if not exists (select from pg_roles where rolname='clinic_app')   then create role clinic_app   login noinherit; end if;
  if not exists (select from pg_roles where rolname='platform_app') then create role platform_app login; end if;
end $$;
grant authenticated to clinic_app;
create schema auth;
grant usage on schema auth to authenticated, app_worker;
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
