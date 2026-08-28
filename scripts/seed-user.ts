import { createUser } from "../lib/services/users";

async function main() {
  const email = process.argv[2] ?? process.env.SEED_USER_EMAIL;
  const password = process.argv[3] ?? process.env.SEED_USER_PASSWORD;

  if (!email || !password) {
    console.error(
      "Usage: npm run db:seed-user -- <email> <password>\n" +
        "   or set SEED_USER_EMAIL and SEED_USER_PASSWORD in env",
    );
    process.exit(1);
  }

  console.log(`Creating user ${email}…`);
  const user = await createUser({ email, password });
  console.log(`Done: ${user.email} (${user.id})`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
