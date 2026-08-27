import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const connectionString =
  process.env.DATABASE_URL ?? process.env.DIRECT_URL ?? "";

type GlobalDb = {
  postgresClient?: ReturnType<typeof postgres>;
};

const globalForDb = globalThis as typeof globalThis & GlobalDb;

// Reuse one pool across Next.js / Turbopack HMR so we don't exhaust pooler slots.
const client =
  globalForDb.postgresClient ??
  postgres(connectionString, {
    prepare: false,
    max: 5,
    idle_timeout: 20,
    max_lifetime: 60 * 5,
    connect_timeout: 10,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.postgresClient = client;
}

export const db = drizzle(client, { schema });
