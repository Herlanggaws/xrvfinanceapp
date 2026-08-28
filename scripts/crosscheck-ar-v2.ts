/**
 * Cross-check Piutang vs REKAP using ref/memo search (accurate netting).
 */
import { execSync } from "child_process";
import { eq, ilike, or } from "drizzle-orm";
import { db } from "../db";
import { accounts, journalEntries, journalLines } from "../db/schema";

function idr(n: number) {
  return `Rp ${n.toLocaleString("id-ID")}`;
}

function invCore(inv: string) {
  // INV/06102025/XRV → 06102025
  const m = inv.match(/INV\/(?:PI\/)?(\d{8})\/XRV/i);
  return m?.[1] ?? inv;
}

async function piutangNetForDateCore(core: string) {
  const rows = await db.query.journalEntries.findMany({
    where: or(
      ilike(journalEntries.refNumber, `%${core}%`),
      ilike(journalEntries.memo, `%${core}%`),
    ),
    with: { lines: { with: { account: true } } },
  });
  let net = 0;
  for (const e of rows) {
    for (const l of e.lines) {
      if (l.account.code === "1100-99-0121") {
        net += Number(l.debit) - Number(l.credit);
      }
    }
  }
  return net;
}

async function totalPiutang() {
  const acc = await db.query.accounts.findFirst({
    where: eq(accounts.code, "1100-99-0121"),
  });
  const rows = await db
    .select({
      d: journalLines.debit,
      c: journalLines.credit,
    })
    .from(journalLines)
    .where(eq(journalLines.accountId, acc!.id));
  return rows.reduce((s, r) => s + Number(r.d) - Number(r.c), 0);
}

async function main() {
  const recap: Array<{
    inv: string;
    amount: number;
    remaining: number;
    status: string;
    customer: string;
  }> = JSON.parse(execSync("python3 scripts/parse-recap.py", { encoding: "utf8" }));

  console.log("=== Piutang cross-check (ref/memo match) ===\n");
  console.log(`GL Piutang total: ${idr(await totalPiutang())}`);
  console.log(
    `REKAP BL remaining: ${idr(recap.filter((r) => r.status === "BL").reduce((s, r) => s + r.remaining, 0))}\n`,
  );

  type Mismatch = {
    inv: string;
    customer: string;
    status: string;
    expected: number;
    glNet: number;
    gap: number;
    action: string;
  };

  const mismatches: Mismatch[] = [];

  for (const r of recap) {
    const core = invCore(r.inv);
    const glNet = await piutangNetForDateCore(core);
    const expected = r.status === "BL" ? r.remaining : 0;
    const gap = glNet - expected;
    if (Math.abs(gap) <= 1000) continue;

    let action = "investigate";
    if (r.status === "L" && glNet > 0) action = "post payment clear (Cr Piutang / Dr Bank or Opening)";
    if (r.status === "BL" && glNet > expected) action = "post partial payment clear";
    if (r.status === "BL" && glNet === r.amount) action = "post partial payment OR update invoice paid";

    mismatches.push({
      inv: r.inv,
      customer: r.customer,
      status: r.status,
      expected,
      glNet,
      gap,
      action,
    });
  }

  mismatches.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));

  console.log(`Mismatches (${mismatches.length}):\n`);
  for (const m of mismatches) {
    console.log(
      `${m.inv} | ${m.status} | ${m.customer.slice(0, 28)} | expected ${idr(m.expected)} | GL ${idr(m.glNet)} | gap ${idr(m.gap)}`,
    );
    console.log(`  → ${m.action}`);
  }

  const clearTotal = mismatches.filter((m) => m.status === "L").reduce((s, m) => s + m.glNet, 0);
  console.log(`\n=== Fix draft ===`);
  console.log(`L invoices — post Cr Piutang total: ${idr(clearTotal)}`);
  console.log(`Target Piutang after fix: ${idr(recap.filter((r) => r.status === "BL").reduce((s, r) => s + r.remaining, 0))}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
