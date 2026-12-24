-- Login roles for the application. Passwords are set outside migrations (locally: seed.sql).
-- clinic_app is NOINHERIT: it can read nothing until a transaction switches to `authenticated`.
create role clinic_app login noinherit nobypassrls;
create role platform_app login noinherit nobypassrls;
grant authenticated to clinic_app;
alter role clinic_app set statement_timeout = '15s';
alter role clinic_app set idle_in_transaction_session_timeout = '15s';
alter role platform_app set statement_timeout = '15s';
alter role platform_app set idle_in_transaction_session_timeout = '15s';

-- Supabase grants the API roles broad access to new objects in `public`. We grant explicitly instead.
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke all on functions from anon, authenticated, service_role;
alter default privileges revoke execute on functions from public;

-- `app` holds functions, never tables. It is not reachable through any API.
create schema app;
grant usage on schema app to authenticated, platform_app;
