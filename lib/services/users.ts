import { getSecretKey, getSupabaseUrl } from "@/lib/supabase/env";

export type AppUser = {
  id: string;
  email: string;
  fullName: string | null;
  createdAt: string;
  emailConfirmed: boolean;
};

type SupabaseAuthUser = {
  id: string;
  email?: string;
  created_at: string;
  email_confirmed_at?: string | null;
  user_metadata?: { full_name?: string };
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

function validateEmail(email: string) {
  const trimmed = email.trim();
  if (!trimmed || !EMAIL_PATTERN.test(trimmed)) {
    throw new Error("Invalid email address");
  }
  return trimmed.toLowerCase();
}

function validatePassword(password: string) {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  return password;
}

function mapUser(user: SupabaseAuthUser): AppUser {
  return {
    id: user.id,
    email: user.email ?? "",
    fullName:
      typeof user.user_metadata?.full_name === "string"
        ? user.user_metadata.full_name
        : null,
    createdAt: user.created_at,
    emailConfirmed: user.email_confirmed_at != null,
  };
}

async function adminAuthFetch(path: string, init?: RequestInit) {
  const baseUrl = getSupabaseUrl();
  const key = getSecretKey();
  if (!baseUrl || !key) {
    throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY are required");
  }

  const response = await fetch(`${baseUrl}/auth/v1/admin${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${key}`,
      apikey: key,
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      typeof body?.msg === "string"
        ? body.msg
        : typeof body?.message === "string"
          ? body.message
          : `Auth admin request failed (${response.status})`;
    throw new Error(message);
  }

  return body;
}

export async function listUsers(): Promise<AppUser[]> {
  const body = await adminAuthFetch("/users?per_page=1000");
  const users = (body.users ?? []) as SupabaseAuthUser[];
  return users.map(mapUser).sort((a, b) => a.email.localeCompare(b.email));
}

export async function findUserByEmail(email: string): Promise<AppUser | null> {
  const users = await listUsers();
  const normalized = email.trim().toLowerCase();
  return users.find((user) => user.email.toLowerCase() === normalized) ?? null;
}

export async function createUser(input: {
  email: string;
  password: string;
  fullName?: string | null;
}): Promise<AppUser> {
  const email = validateEmail(input.email);
  const password = validatePassword(input.password);
  const fullName = input.fullName?.trim() || null;

  const existing = await findUserByEmail(email);
  if (existing) {
    throw new Error("A user with this email already exists");
  }

  const body = await adminAuthFetch("/users", {
    method: "POST",
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: fullName ? { full_name: fullName } : undefined,
    }),
  });

  return mapUser(body as SupabaseAuthUser);
}
