-- Hosted projects only, once, in the Supabase SQL Editor after the migrations. Run it again to replace both passwords.
-- Gives the application's two database logins new random passwords and shows them once, as the settings the hosting needs.
-- Replace POOLER_HOST first: dashboard, Connect, Transaction pooler, the part between "@" and ":6543".
begin;
do $$
declare
  login text;
  secret text;
begin
  foreach login in array array['clinic_app', 'platform_app'] loop
    secret := encode(extensions.gen_random_bytes(24), 'hex');
    execute format('alter role %I password %L', login, secret);
    perform set_config('setup.' || login, secret, true);
  end loop;
end $$;
select setting || '=postgresql://' || login || '.PROJECT_REF:' || current_setting('setup.' || login) || '@POOLER_HOST:6543/postgres' as copy_this
from (values ('CLINIC_DATABASE_URL', 'clinic_app'), ('PLATFORM_DATABASE_URL', 'platform_app')) as t (setting, login);
commit;
