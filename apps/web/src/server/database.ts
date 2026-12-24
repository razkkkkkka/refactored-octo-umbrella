import "server-only";
import { createDatabase, type Database } from "@clinic-os/db";
import { env } from "./env";

// Kept on globalThis so that hot reloading in development does not open a new pool on every change.
const store = globalThis as typeof globalThis & { clinicOsDatabase?: Database };

export function database(): Database {
  return (store.clinicOsDatabase ??= createDatabase({
    clinicUrl: env().CLINIC_DATABASE_URL,
    platformUrl: env().PLATFORM_DATABASE_URL,
  }));
}
