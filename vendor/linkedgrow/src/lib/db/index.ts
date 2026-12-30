import { assertFrontendEnvironment } from "../deployment";
import { drizzle } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import * as schema from "./schema";

assertFrontendEnvironment(process.env);

// Turso/LibSQL client configuration
// Uses Turso in production, local SQLite file in development
export const client = createClient({
  url: process.env.TURSO_DATABASE_URL || "file:linkedgrow.db",
  authToken: process.env.TURSO_AUTH_TOKEN || undefined,
});

export const db = drizzle(client, { schema });

export * from "./schema";
