import { createBrowserClient } from "@supabase/ssr";
import { getPublishableKey, getSupabaseUrl } from "@/lib/supabase/env";

export function createClient() {
  return createBrowserClient(getSupabaseUrl(), getPublishableKey());
}
