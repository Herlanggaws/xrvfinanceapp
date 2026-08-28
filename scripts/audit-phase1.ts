/** Quick audit — compare app vs Excel without mutating data. */
import * as XLSX from "xlsx";
import { eq, sql } from "drizzle-orm";
import { db } from "../db";
import { accounts, journalEntries, journalLines } from "../db/schema";
import { getBalanceSheet, getCumulativeBalances } from "../lib/services/journals";

async function accountNet(code: string) {
  const acc = await db.query.accounts.findFirst({ where: eq(accounts.code, code) });
  if (!acc) return 0;
  const [r] = await db
    .select({
      net: sql<number>`coalesce(sum(${journalLines.debit}),0) - coalesce(sum(${journalLines.credit}),0)`,
    })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalLines.journalEntryId, journalEntries.id))
    .where(eq(journalLines.accountId, acc.id));
  return Number(r?.net ?? 0);
}

async function lrNetBefore(year: number) {
  const [r] = await db
    .select({
      net: sql<number>`coalesce(sum(${journalLines.credit}),0) - coalesce(sum(${journalLines.debit}),0)`,
    })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalLines.journalEntryId, journalEntries.id))
    .innerJoin(accounts, eq(journalLines.accountId, accounts.id))
    .where(
      sql`${accounts.statementType} = 'LR' and ${journalEntries.year} < ${year}`,
    );
  return Number(r?.net ?? 0);
}

async function main() {
  const cum = await getCumulativeBalances(2026, 6);
  const bs = await getBalanceSheet(2026, 6);

  const codes = [
    "1100-99-0112",
    "1100-99-0113",
    "1100-99-0121",
    "1100-99-0131",
    "3100-99-0220",
    "4100-99-0112",
  ];

  console.log("=== App cumulative Jun 2026 ===");
  for (const code of codes) {
    const row = cum.find((r) => r.code === code);
    const drCr = row ? row.debit - row.credit : 0;
    const signed =
      code.startsWith("1") ? drCr : code.startsWith("4") ? row!.credit - row!.debit : row!.credit - row!.debit;
    console.log(`${code}: signed ${signed.toLocaleString("id-ID")}`);
  }

  console.log(`\nBS balanced: ${bs.balanced}`);
  console.log(`Assets: ${bs.totals.assets.toLocaleString("id-ID")}`);
  console.log(`L+E: ${bs.totals.liabilitiesPlusEquity.toLocaleString("id-ID")}`);

  const yc = await db.query.journalEntries.findFirst({
    where: eq(journalEntries.refNumber, "YEAR-CLOSE-2025"),
  });
  console.log(`\nYear close posted: ${yc ? yc.id : "none"}`);

  console.log(`LR net years < 2026 (still open): ${(await lrNetBefore(2026)).toLocaleString("id-ID")}`);
  console.log(`RE Dr-Cr net: ${(await accountNet("3100-99-0220")).toLocaleString("id-ID")}`);

  const wb = XLSX.readFile("docs/sources/0. INVOICE - PT ELANG SENANG SEJAHTERA.xlsx");
  const tb = wb.Sheets.TB26!;
  console.log("\n=== TB26 col P ===");
  for (const code of codes) {
    for (let r = 8; r < 500; r++) {
      if (String(tb[`A${r}`]?.v ?? "").trim() === code) {
        console.log(`${code}: ${tb[`P${r}`]?.v}`);
      }
    }
  }
}

main();
