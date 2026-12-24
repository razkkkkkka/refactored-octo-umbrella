import { sql } from "kysely";
import { z } from "zod";

/** Which state of a record an edit was based on. Text, because a JavaScript date would lose the microseconds. */
export const versionInput = z.string().regex(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(\.\d+)?[+-]\d\d(:\d\d)?$/);
export const versionColumn = sql<string>`updated_at::text`;
export const isVersion = (version: string) => sql<boolean>`updated_at = ${version}::timestamptz`;
