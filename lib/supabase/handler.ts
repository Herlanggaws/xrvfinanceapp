import {
  createSupabaseContext,
  withSupabase,
  type WithSupabaseConfig,
} from "@supabase/server";
import { resolveEnv } from "@supabase/server/core";
import { supabaseServerEnv } from "@/lib/supabase/env";

export function resolveSupabaseEnv() {
  return resolveEnv(supabaseServerEnv());
}

export async function createApiContext(
  request: Request,
  options: WithSupabaseConfig = { auth: "user" },
) {
  return createSupabaseContext(request, {
    ...options,
    env: supabaseServerEnv(),
  });
}

/**
 * Wrap a Web Fetch handler with @supabase/server auth + clients.
 * Use from Next.js route handlers via: `export const GET = apiHandler(...)`
 */
export function apiHandler(
  config: WithSupabaseConfig,
  handler: Parameters<typeof withSupabase>[1],
) {
  return withSupabase({ ...config, env: supabaseServerEnv() }, handler);
}
