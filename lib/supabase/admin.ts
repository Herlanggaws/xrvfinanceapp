import { createClient } from "@supabase/supabase-js";
import { createAdminClient as createServerAdminClient } from "@supabase/server/core";
import {
  getPublishableKey,
  getSecretKey,
  getSupabaseUrl,
  supabaseServerEnv,
} from "@/lib/supabase/env";

/** Prefer @supabase/server admin client; fall back to supabase-js + secret key. */
export function createAdminClient() {
  try {
    return createServerAdminClient({ env: supabaseServerEnv() });
  } catch {
    const url = getSupabaseUrl();
    const key = getSecretKey() || getPublishableKey();
    return createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
}
