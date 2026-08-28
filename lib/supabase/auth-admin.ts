import {
  getPublishableKey,
  getSecretKey,
  getSupabaseUrl,
} from "@/lib/supabase/env";

type AuthAdminUser = {
  id: string;
  email?: string;
  created_at: string;
  last_sign_in_at?: string | null;
};

function getAdminKey() {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    getSecretKey() ??
    getPublishableKey()
  );
}

function authAdminHeaders() {
  const key = getAdminKey();
  if (!key) {
    throw new Error("Missing Supabase admin key (SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY)");
  }
  return {
    Authorization: `Bearer ${key}`,
    apikey: key,
    "Content-Type": "application/json",
  };
}

function authAdminUrl(path: string) {
  const url = getSupabaseUrl();
  if (!url) {
    throw new Error("Missing SUPABASE_URL");
  }
  return `${url}/auth/v1/admin${path}`;
}

async function readAuthAdminError(response: Response) {
  try {
    const body = (await response.json()) as { msg?: string; message?: string };
    return body.msg ?? body.message ?? response.statusText;
  } catch {
    return response.statusText;
  }
}

export async function authAdminListUsers(): Promise<AuthAdminUser[]> {
  const response = await fetch(authAdminUrl("/users?per_page=200"), {
    headers: authAdminHeaders(),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(await readAuthAdminError(response));
  }

  const body = (await response.json()) as { users?: AuthAdminUser[] };
  return body.users ?? [];
}

export async function authAdminCreateUser(input: {
  email: string;
  password: string;
}): Promise<AuthAdminUser> {
  const response = await fetch(authAdminUrl("/users"), {
    method: "POST",
    headers: authAdminHeaders(),
    body: JSON.stringify({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      email_confirm: true,
    }),
  });

  if (!response.ok) {
    throw new Error(await readAuthAdminError(response));
  }

  const body = (await response.json()) as AuthAdminUser;
  return body;
}
