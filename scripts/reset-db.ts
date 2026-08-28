/**
 * Wipe transactional financial data for a clean Excel re-import.
 *
 * Usage:
 *   npm run db:reset -- --confirm
 */
import postgres from "postgres";

const url = process.env.DATABASE_URL ?? process.env.DIRECT_URL!;
const confirm = process.argv.includes("--confirm");

async function main() {
  if (!confirm) {
    console.error(
      "Refusing to reset without --confirm.\nUsage: npm run db:reset -- --confirm",
    );
    process.exitCode = 1;
    return;
  }

  const sql = postgres(url, { prepare: false, max: 1 });

  console.log("Resetting financial data…");

  await sql`delete from journal_lines`;
  await sql`update journal_entries set reverses_entry_id = null`;
  await sql`delete from journal_entries`;
  await sql`delete from invoice_payments`;
  await sql`delete from bank_transactions`;
  await sql`delete from invoices`;
  await sql`delete from projects`;
  await sql`delete from customers`;
  await sql`delete from bank_accounts`;
  await sql`delete from accounts`;

  console.log("Done. Run: npm run db:seed && npm run db:import");
  await sql.end();
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
