// Local Supabase defaults. The application connects through the transaction pooler, as it does in production.
export const adminUrl = process.env.ADMIN_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
export const clinicUrl =
  process.env.CLINIC_DATABASE_URL ?? "postgresql://clinic_app.pooler-dev:local-only@127.0.0.1:54329/postgres";
export const platformUrl =
  process.env.PLATFORM_DATABASE_URL ?? "postgresql://platform_app.pooler-dev:local-only@127.0.0.1:54329/postgres";
