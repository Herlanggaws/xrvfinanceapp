import {
  authAdminCreateUser,
  authAdminListUsers,
} from "@/lib/supabase/auth-admin";

export type AppUser = {
  id: string;
  email: string;
  createdAt: string;
  lastSignInAt: string | null;
};

export async function listUsers(): Promise<AppUser[]> {
  const users = await authAdminListUsers();

  return users
    .map((user) => ({
      id: user.id,
      email: user.email ?? "(no email)",
      createdAt: user.created_at,
      lastSignInAt: user.last_sign_in_at ?? null,
    }))
    .sort((a, b) => a.email.localeCompare(b.email));
}

export async function createUser(input: {
  email: string;
  password: string;
}): Promise<AppUser> {
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (!email) {
    throw new Error("Email wajib diisi");
  }
  if (password.length < 8) {
    throw new Error("Password minimal 8 karakter");
  }

  const user = await authAdminCreateUser({ email, password });

  return {
    id: user.id,
    email: user.email ?? email,
    createdAt: user.created_at,
    lastSignInAt: user.last_sign_in_at ?? null,
  };
}
