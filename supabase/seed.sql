-- Local development only. `supabase db reset` runs this; hosted projects never do.
-- Migrations create the login roles without a password, so they cannot log in until one is set.
alter role clinic_app password 'local-only';
alter role platform_app password 'local-only';
