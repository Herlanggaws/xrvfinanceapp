/**
 * Cross-check Piutang Usaha (GL) vs REKAP excel Detail sheet.
 * Usage: npx tsx --env-file=.env.local scripts/crosscheck-ar.ts
 */
import { eq } from "drizzle-orm";
import { db } from "../db";
import { accounts, journalEntries, journalLines } from "../db/schema";

const INV_RE = /INV\/[\dA-Z/]+/gi;

function idr(n: number) {
  return `Rp ${n.toLocaleString("id-ID")}`;
}

async function glByInvoiceNumber() {
  const acc = await db.query.accounts.findFirst({
    where: eq(accounts.code, "1100-99-0121"),
  });
  if (!acc) throw new Error("Piutang Usaha account missing");

  const lines = await db
    .select({
      ref: journalEntries.refNumber,
      debit: journalLines.debit,
      credit: journalLines.credit,
    })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalLines.journalEntryId, journalEntries.id))
    .where(eq(journalLines.accountId, acc.id));

  const byInv = new Map<string, number>();
  let totalNet = 0;
  let unallocated = 0;

  for (const l of lines) {
    const net = Number(l.debit) - Number(l.credit);
    totalNet += net;
    const ref = l.ref ?? "";
    const matches = ref.match(INV_RE);
    if (!matches?.length) {
      unallocated += net;
      continue;
    }
    for (const m of matches) {
      const inv = m.toUpperCase();
      byInv.set(inv, (byInv.get(inv) ?? 0) + net);
    }
  }

  return { byInv, totalNet, unallocated };
}

async function main() {
  const { byInv, totalNet, unallocated } = await glByInvoiceNumber();

  const { execSync } = await import("child_process");
  const recap: Array<{
    inv: string;
    amount: number;
    paid: number;
    remaining: number;
    status: string;
    customer: string;
  }> = JSON.parse(
    execSync("python3 scripts/parse-recap.py", { encoding: "utf8", cwd: process.cwd() }),
  );

  const recapByInv = new Map(recap.map((r) => [r.inv, r]));

  console.log("=== Piutang Usaha summary ===");
  console.log(`GL total net: ${idr(totalNet)}`);
  console.log(`GL unallocated (no INV# in ref): ${idr(unallocated)}`);
  console.log(
    `REKAP expected remaining (BL only): ${idr(recap.filter((r) => r.status === "BL").reduce((s, r) => s + r.remaining, 0))}`,
  );

  type Row = {
    inv: string;
    customer: string;
    excelStatus: string;
    excelRemaining: number;
    glNet: number;
    gap: number;
  };

  const mismatches: Row[] = [];
  for (const r of recap) {
    const glNet = byInv.get(r.inv) ?? 0;
    const expected = r.status === "BL" ? r.remaining : 0;
    const gap = glNet - expected;
    if (Math.abs(gap) > 1000) {
      mismatches.push({
        inv: r.inv,
        customer: r.customer,
        excelStatus: r.status,
        excelRemaining: r.remaining,
        glNet,
        gap,
      });
    }
  }

  // GL open not in recap
  const glOnly: Array<{ inv: string; glNet: number }> = [];
  for (const [inv, glNet] of byInv.entries()) {
    if (Math.abs(glNet) <= 1000) continue;
    if (!recapByInv.has(inv)) glOnly.push({ inv, glNet });
  }

  console.log(`\n=== Mismatch: GL net vs REKAP expected (${mismatches.length}) ===`);
  mismatches.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  for (const m of mismatches) {
    console.log(
      `${m.inv} | ${m.customer} | Excel ${m.excelStatus} rem ${idr(m.excelRemaining)} | GL ${idr(m.glNet)} | gap ${idr(m.gap)}`,
    );
  }

  console.log(`\n=== GL open not in REKAP (${glOnly.length}) ===`);
  for (const g of glOnly.sort((a, b) => Math.abs(b.glNet) - Math.abs(a.glNet)).slice(0, 10)) {
    console.log(`${g.inv} | GL ${idr(g.glNet)}`);
  }

  const clearL = mismatches.filter((m) => m.excelStatus === "L" && m.glNet > 1000);
  const fixBL = mismatches.filter((m) => m.excelStatus === "BL");
  console.log(`\n=== Draft fix summary ===`);
  console.log(`L invoices with stale GL AR (need Cr Piutang): ${clearL.length} invoices, total ${idr(clearL.reduce((s, m) => s + m.glNet, 0))}`);
  console.log(`BL invoices with wrong GL AR: ${fixBL.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
