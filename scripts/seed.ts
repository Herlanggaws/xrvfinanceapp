import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../db/schema";

const url = process.env.DATABASE_URL ?? process.env.DIRECT_URL!;
const client = postgres(url, { prepare: false, max: 1 });
const db = drizzle(client, { schema });

const COA_SEED: Array<{
  code: string;
  name: string;
  statementType: "BS" | "LR";
  isHeader?: boolean;
}> = [
  { code: "1100", name: "ASET", statementType: "BS", isHeader: true },
  { code: "1100-99-0111", name: "Kas Tunai", statementType: "BS" },
  { code: "1100-99-0112", name: "Bank BTN", statementType: "BS" },
  { code: "1100-99-0113", name: "Bank BCA (Perantara)", statementType: "BS" },
  { code: "1100-99-0121", name: "Piutang Usaha", statementType: "BS" },
  { code: "1100-99-0131", name: "Piutang Karyawan", statementType: "BS" },
  {
    code: "1100-99-0153",
    name: "Pajak Dibayar Dimuka - PPh Ps. 23",
    statementType: "BS",
  },
  { code: "2100-99-0210", name: "Hutang Usaha", statementType: "BS" },
  {
    code: "2100-99-0220",
    name: "Clearing Elang",
    statementType: "BS",
  },
  { code: "2100-99-0230", name: "Hutang Pinjaman", statementType: "BS" },
  { code: "3100-99-0210", name: "Modal", statementType: "BS" },
  { code: "3100-99-0220", name: "Laba Ditahan", statementType: "BS" },
  { code: "3100-99-0230", name: "Laba Berjalan", statementType: "BS" },
  { code: "3100-99-0240", name: "Opening Balance", statementType: "BS" },
  { code: "4100-99-0111", name: "Penjualan Produk", statementType: "LR" },
  { code: "4100-99-0112", name: "Penjualan Jasa", statementType: "LR" },
  { code: "5100-99-0112", name: "Beban Pembelian", statementType: "LR" },
  { code: "5100-99-0115", name: "Upah Harian", statementType: "LR" },
  { code: "6100-99-0111", name: "Beban Iklan & Promosi", statementType: "LR" },
  { code: "6100-99-0319", name: "Beban Operasional Kantor Lainnya", statementType: "LR" },
  { code: "6100-99-0322", name: "Beban Lain", statementType: "LR" },
  { code: "6100-99-0511", name: "Meals And Entertainment", statementType: "LR" },
  { code: "7100-99-0112", name: "Pendapatan Bunga Bank", statementType: "LR" },
  { code: "7200-99-0112", name: "Beban Jasa Bank - Adm Bank", statementType: "LR" },
];

const BANKS = [
  { code: "KAS", name: "Kas Tunai", accountNumber: null as string | null, coa: "1100-99-0111" },
  { code: "BCA", name: "Bank BCA (Perantara)", accountNumber: "2780536031", coa: "1100-99-0113" },
  { code: "BTN", name: "Bank BTN", accountNumber: null, coa: "1100-99-0112" },
];

async function upsertAccount(row: (typeof COA_SEED)[number]) {
  const existing = await db.query.accounts.findFirst({
    where: eq(schema.accounts.code, row.code),
  });
  if (existing) return existing;
  const [created] = await db
    .insert(schema.accounts)
    .values({
      code: row.code,
      name: row.name,
      statementType: row.statementType,
      isHeader: row.isHeader ?? false,
    })
    .returning();
  return created;
}

async function main() {
  console.log("Seeding COA + bank accounts…");

  for (const row of COA_SEED) {
    await upsertAccount(row);
  }

  for (const bank of BANKS) {
    const coa = await db.query.accounts.findFirst({
      where: eq(schema.accounts.code, bank.coa),
    });
    const existing = await db.query.bankAccounts.findFirst({
      where: eq(schema.bankAccounts.code, bank.code),
    });
    if (existing) continue;
    await db.insert(schema.bankAccounts).values({
      code: bank.code,
      name: bank.name,
      accountNumber: bank.accountNumber,
      coaAccountId: coa?.id,
    });
  }

  console.log("Seed complete.");
  await client.end();
}

main().catch(async (err) => {
  console.error(err);
  await client.end();
  process.exit(1);
});
