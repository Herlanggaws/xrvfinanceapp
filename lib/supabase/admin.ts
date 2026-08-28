import { createClient } from "@supabase/supabase-js";
import { getSecretKey, getSupabaseUrl } from "@/lib/supabase/env";

/** Service-role client for auth.admin APIs (server + scripts). */
export function createAdminClient() {
  const url = getSupabaseUrl();
  const key = getSecretKey();
  if (!url || !key) {
    throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY are required");
  }
  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
