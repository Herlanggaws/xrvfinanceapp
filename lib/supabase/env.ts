/** Resolve Supabase URL / keys with new + legacy env names. */

export function getSupabaseUrl() {
  return (
    process.env.SUPABASE_URL ??
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    ""
  );
}

export function getPublishableKey() {
  return (
    process.env.SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    ""
  );
}

export function getSecretKey() {
  return (
    process.env.SUPABASE_SECRET_KEY ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    ""
  );
}

export function getJwksUrl() {
  return (
    process.env.SUPABASE_JWKS_URL ??
    (getSupabaseUrl()
      ? `${getSupabaseUrl()}/auth/v1/.well-known/jwks.json`
      : "")
  );
}

/** Env object for @supabase/server resolveEnv / withSupabase. */
export function supabaseServerEnv() {
  const url = getSupabaseUrl();
  const publishable = getPublishableKey();
  const secret = getSecretKey();
  const jwksUrl = getJwksUrl();

  return {
    url,
    publishableKeys: publishable ? { default: publishable } : undefined,
    secretKeys: secret ? { default: secret } : undefined,
    jwks: jwksUrl ? new URL(jwksUrl) : null,
  };
}
