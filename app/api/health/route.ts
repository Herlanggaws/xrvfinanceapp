import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { apiHandler, resolveSupabaseEnv } from "@/lib/supabase/handler";
import {
  getJwksUrl,
  getPublishableKey,
  getSecretKey,
  getSupabaseUrl,
} from "@/lib/supabase/env";

export const GET = apiHandler({ auth: "none" }, async () => {
  const url = getSupabaseUrl();
  const publishable = getPublishableKey();
  const secret = getSecretKey();
  const jwksUrl = getJwksUrl();

  if (!url || !publishable) {
    return NextResponse.json(
      {
        ok: false,
        error: "SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY missing",
      },
      { status: 500 },
    );
  }

  const { data: env, error: envError } = resolveSupabaseEnv();
  if (envError || !env) {
    return NextResponse.json(
      {
        ok: false,
        error: envError?.message ?? "resolveEnv failed",
        url,
        jwksUrl,
        hasPublishableKey: Boolean(publishable),
        hasSecretKey: Boolean(secret),
      },
      { status: 500 },
    );
  }

  let jwksOk = false;
  try {
    const jwksRes = await fetch(jwksUrl, { cache: "no-store" });
    jwksOk = jwksRes.ok;
  } catch {
    jwksOk = false;
  }

  let hasSession = false;
  let sessionError: string | null = null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getSession();
    if (error) sessionError = error.message;
    hasSession = Boolean(data.session);
  } catch (err) {
    sessionError = err instanceof Error ? err.message : "session check failed";
  }

  return NextResponse.json({
    ok: true,
    url: env.url,
    projectRef: "dxcfosvodihvqatumtkg",
    jwksUrl,
    jwksOk,
    hasPublishableKey: Boolean(publishable),
    hasSecretKey: Boolean(secret),
    hasSession,
    sessionError,
    via: "@supabase/server",
  });
});
