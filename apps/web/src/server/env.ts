import "server-only";
import { z } from "zod";

const postgresUrl = z.url({ protocol: /^postgres(ql)?$/ });
const schema = z.object({
  APP_URL: z.url({ protocol: /^https?$/ }),
  CLINIC_DATABASE_URL: postgresUrl,
  PLATFORM_DATABASE_URL: postgresUrl,
  SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  SUPABASE_SECRET_KEY: z.string().startsWith("sb_secret_"),
});

let cached: z.infer<typeof schema> | undefined;

/** Read on first use, so a build does not need runtime secrets. Names the variable that is wrong, never its value. */
export function env() {
  if (cached) return cached;
  const result = schema.safeParse(process.env);
  if (!result.success) {
    throw new Error(`Missing or invalid environment variables: ${result.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  }
  return (cached = result.data);
}
