import { findUserByEmail, createUser } from "@/lib/services/users";

async function main() {
  const email = process.env.USER_EMAIL?.trim();
  const password = process.env.USER_PASSWORD;

  if (!email || !password) {
    console.error(
      "Usage: USER_EMAIL=user@example.com USER_PASSWORD='secret' npm run db:seed-user",
    );
    process.exit(1);
  }

  const existing = await findUserByEmail(email);
  if (existing) {
    console.log(`User already exists: ${existing.email} (${existing.id})`);
    return;
  }

  const user = await createUser({ email, password });
  console.log(`Created user: ${user.email} (${user.id})`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
