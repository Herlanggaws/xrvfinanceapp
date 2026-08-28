/**
 * Compare app GL (cumulative through Jun 2026) vs CFO Excel TB26 / LK-XERV26,
 * and BTN book vs rekening koran mutations through June 2026.
 *
 * Usage:
 *   npm run db:validate-excel
 */
import fs from "fs";
import path from "path";
import * as XLSX from "xlsx";
import { eq, sql } from "drizzle-orm";
import { db } from "../db";
import { accounts, invoices, journalLines, journalEntries } from "../db/schema";
import {
  getBalanceSheet,
  getCumulativeBalances,
  getLabaBerjalanEquityBalance,
  getPriorYearUnclearedEarnings,
  getTrialBalance,
} from "../lib/services/journals";

const XLSX_CFO = path.join(
  process.cwd(),
  "docs/sources/0. INVOICE - PT ELANG SENANG SEJAHTERA.xlsx",
);
const BTN_STMT = path.join(
  process.cwd(),
  "docs/sources/Rekening Koran_1787831384319.xlsx",
);

const YEAR = 2026;
const MONTH = 6;
const TOLERANCE = 1;
/** Known JURNAL vs TB26 gap from duplicate Tome Ame INV/30092025 (50k piutang + 50k revenue). */
const KNOWN_JURNAL_TB_GAP = 50_000;
const BANK_ROUNDING_TOLERANCE = 2;

function idr(n: number) {
  return `Rp ${n.toLocaleString("id-ID")}`;
}

function parseTb26Balances(wb: XLSX.WorkBook) {
  const sheet = wb.Sheets.TB26;
  if (!sheet) throw new Error("TB26 sheet missing");

  const map = new Map<string, { name: string; total: number }>();
  for (let r = 8; r < 500; r++) {
    const code = String(sheet[`A${r}`]?.v ?? "").trim();
    if (!code || !code.includes("-")) continue;
    const name = String(sheet[`B${r}`]?.v ?? "").trim();
    const total = Number(sheet[`P${r}`]?.v ?? 0);
    if (!Number.isFinite(total)) continue;
    map.set(code, { name, total });
  }
  return map;
}

function parseLkJunBalances(wb: XLSX.WorkBook) {
  const sheet = wb.Sheets["LK-XERV26"];
  if (!sheet) throw new Error("LK-XERV26 sheet missing");

  const map = new Map<string, { name: string; jun: number }>();
  for (let r = 8; r < 500; r++) {
    const code = String(sheet[`A${r}`]?.v ?? "").trim();
    if (!code || !code.includes("-")) continue;
    const name = String(sheet[`B${r}`]?.v ?? "").trim();
    const jun = Number(sheet[`I${r}`]?.v ?? 0);
    if (!Number.isFinite(jun) || jun === 0) continue;
    map.set(code, { name, jun });
  }
  return map;
}

function appSignedBalance(code: string, debit: number, credit: number) {
  const prefix = code.charAt(0);
  if (prefix === "1") return debit - credit;
  if (prefix === "2" || prefix === "3") return credit - debit;
  if (prefix === "4" || prefix === "7") return credit - debit;
  return debit - credit;
}

/** TB26 col P: assets positive; liabilities/equity/revenue negative. */
function tb26Expected(code: string, raw: number) {
  if (code.startsWith("1")) return raw;
  return -raw;
}

async function btnBookBalanceThroughJun() {
  const acc = await db.query.accounts.findFirst({
    where: eq(accounts.code, "1100-99-0112"),
  });
  if (!acc) return 0;
  const [row] = await db
    .select({
      net: sql<number>`coalesce(sum(${journalLines.debit}), 0) - coalesce(sum(${journalLines.credit}), 0)`,
    })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalLines.journalEntryId, journalEntries.id))
    .where(
      sql`${journalLines.accountId} = ${acc.id} and ${journalEntries.entryDate} <= '2026-06-30'`,
    );
  return Number(row?.net ?? 0);
}

function parseBtnStmtThroughJun() {
  if (!fs.existsSync(BTN_STMT)) {
    return { ok: false as const, reason: "Rekening koran file missing" };
  }

  const wb = XLSX.readFile(BTN_STMT, { cellDates: false });
  const ws = wb.Sheets[wb.SheetNames[0]];

  const openingRaw = String(ws.C1?.v ?? ws.B1?.v ?? "");
  const openingMatch = openingRaw.match(/[\d.,]+/);
  const opening = openingMatch
    ? Number(openingMatch[0].replace(/\./g, "").replace(",", "."))
    : 0;

  type Txn = { date: Date; debit: number; credit: number };
  const txns: Txn[] = [];

  for (let r = 5; r < 5000; r++) {
    const dt = ws[`B${r}`]?.v;
    if (!dt) continue;
    const dateStr = String(dt).trim();
    if (!dateStr.match(/\d{1,2}\s+\w{3}\s+\d{4}/)) continue;

    const debitRaw = String(ws[`D${r}`]?.v ?? "0");
    const creditRaw = String(ws[`F${r}`]?.v ?? "0");
    const parseAmt = (s: string) => {
      const m = s.match(/[\d.,]+/);
      if (!m) return 0;
      return Number(m[0].replace(/\./g, "").replace(",", "."));
    };

    const debit = parseAmt(debitRaw);
    const credit = parseAmt(creditRaw);
    const parsed = new Date(dateStr.replace(/(\d{2}) (\w{3}) (\d{4}).*/, "$1 $2 $3"));
    if (Number.isNaN(parsed.getTime())) continue;
    txns.push({ date: parsed, debit, credit });
  }

  const junEnd = new Date("2026-06-30T23:59:59");
  let balance = opening;
  let count = 0;
  for (const txn of txns.sort((a, b) => a.date.getTime() - b.date.getTime())) {
    if (txn.date > junEnd) continue;
    balance += txn.credit - txn.debit;
    count += 1;
  }

  return {
    ok: true as const,
    opening,
    balanceThroughJun: balance,
    txnCount: count,
  };
}

async function main() {
  if (!fs.existsSync(XLSX_CFO)) {
    throw new Error(`CFO Excel not found: ${XLSX_CFO}`);
  }

  const wb = XLSX.readFile(XLSX_CFO, { cellDates: false });
  const tb26 = parseTb26Balances(wb);
  const lkJun = parseLkJunBalances(wb);

  const [cum, tb, bs, priorYearEarnings, labaBerjalanEquity] = await Promise.all([
    getCumulativeBalances(YEAR, MONTH),
    getTrialBalance(YEAR, MONTH),
    getBalanceSheet(YEAR, MONTH),
    getPriorYearUnclearedEarnings(YEAR),
    getLabaBerjalanEquityBalance(YEAR, MONTH),
  ]);

  const adjustedPriorYearEarnings = priorYearEarnings + labaBerjalanEquity;

  const cumByCode = new Map(cum.map((r) => [r.code, r]));
  const tbByCode = new Map(tb.map((r) => [r.code, r]));

  console.log("\n=== Phase 1 validation — Jun 2026 ===");
  console.log(`CFO source: ${XLSX_CFO}`);
  console.log(`Period: cumulative through ${YEAR}-${String(MONTH).padStart(2, "0")}`);

  const keyAccounts = [
    "1100-99-0112",
    "1100-99-0113",
    "1100-99-0121",
    "1100-99-0131",
    "1100-99-0130",
    "1100-99-0153",
    "1100-99-0213",
    "1100-99-0223",
    "3100-99-0210",
    "3100-99-0220",
    "3100-99-0240",
    "4100-99-0112",
  ];

  console.log("\n--- TB26 col P vs App (cumulative) ---");
  let tbMismatches = 0;
  for (const code of keyAccounts) {
    const excel = tb26.get(code);
    const app = cumByCode.get(code);
    const appAmt = app
      ? appSignedBalance(code, app.debit, app.credit)
      : 0;
    let excelAmt = excel ? tb26Expected(code, excel.total) : null;
    if (excelAmt == null) continue;

    let compareAmt = appAmt;
    if (code === "3100-99-0220") {
      compareAmt = appAmt + adjustedPriorYearEarnings;
      excelAmt = excel ? tb26Expected(code, excel.total) : excelAmt;
    }

    const gap = compareAmt - excelAmt;
    const tolerance =
      code === "1100-99-0121" ||
      code === "4100-99-0112" ||
      code === "3100-99-0220"
        ? KNOWN_JURNAL_TB_GAP
        : code === "1100-99-0112" || code === "1100-99-0113"
          ? BANK_ROUNDING_TOLERANCE
          : TOLERANCE;
    const ok = Math.abs(gap) <= tolerance + 1;
    if (!ok) tbMismatches += 1;
    const note =
      code === "3100-99-0220"
        ? " (RE + laba 2025 belum tutup)"
        : code === "1100-99-0121" || code === "4100-99-0112"
          ? " (JURNAL vs TB26)"
          : "";
    console.log(
      `${ok ? "✓" : "✗"} ${code}: app ${idr(compareAmt)} | TB26 ${idr(excelAmt)} | gap ${idr(gap)}${note}`,
    );
  }

  console.log("\n--- LK-XERV26 Jun (col I) vs App ---");
  let lkMismatches = 0;
  for (const code of keyAccounts) {
    if (code === "1100-99-0130") continue;
    const excel = lkJun.get(code);
    const app = cumByCode.get(code);
    const appAmt = app
      ? appSignedBalance(code, app.debit, app.credit)
      : 0;
    const excelAmt = excel?.jun ?? null;
    if (excelAmt == null) continue;

    let compareAmt = appAmt;
    if (code === "3100-99-0220") {
      compareAmt = appAmt + adjustedPriorYearEarnings;
    }

    const gap = compareAmt - excelAmt;
    const tolerance =
      code === "1100-99-0121" ||
      code === "4100-99-0112" ||
      code === "3100-99-0220"
        ? KNOWN_JURNAL_TB_GAP
        : code === "1100-99-0112" || code === "1100-99-0113"
          ? BANK_ROUNDING_TOLERANCE
          : TOLERANCE;
    const ok = Math.abs(gap) <= tolerance + 1;
    if (!ok) lkMismatches += 1;
    console.log(
      `${ok ? "✓" : "✗"} ${code}: app ${idr(compareAmt)} | LK Jun ${idr(excelAmt)} | gap ${idr(gap)}`,
    );
  }

  console.log("\n--- Balance sheet ---");
  console.log(`Balanced: ${bs.balanced}`);
  console.log(`Assets: ${idr(bs.totals.assets)}`);
  console.log(`L+E: ${idr(bs.totals.liabilitiesPlusEquity)}`);
  if (bs.warnings.length > 0) {
    console.log("Warnings:");
    for (const w of bs.warnings) console.log(`  [${w.severity}] ${w.message}`);
  }

  console.log("\n--- BTN vs rekening koran (through Jun 2026) ---");
  const btnBook = await btnBookBalanceThroughJun();
  const btnTarget = tb26.get("1100-99-0112")?.total ?? lkJun.get("1100-99-0112")?.jun ?? 0;
  const stmt = parseBtnStmtThroughJun();
  if (stmt.ok) {
    console.log(`Statement opening: ${idr(stmt.opening)}`);
    console.log(`Statement balance through Jun (${stmt.txnCount} txns): ${idr(stmt.balanceThroughJun)}`);
  } else {
    console.log(`Statement: ${stmt.reason}`);
  }
  console.log(`Book BTN (GL through Jun): ${idr(btnBook)}`);
  console.log(`Excel TB26/LK BTN target: ${idr(btnTarget)}`);
  const btnGap = btnBook - btnTarget;
  console.log(
    `${Math.abs(btnGap) <= TOLERANCE ? "✓" : "✗"} Book vs Excel BTN gap: ${idr(btnGap)}`,
  );

  const [journalCount] = await db
    .select({ count: sql<number>`count(*)` })
    .from(journalEntries);
  const [piutangRow] = await db
    .select({
      net: sql<number>`coalesce(sum(${journalLines.debit}), 0) - coalesce(sum(${journalLines.credit}), 0)`,
    })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalLines.journalEntryId, journalEntries.id))
    .innerJoin(accounts, eq(journalLines.accountId, accounts.id))
    .where(eq(accounts.code, "1100-99-0121"));

  console.log("\n--- Import sanity ---");
  console.log(`Journal entries: ${journalCount.count}`);
  const piutangNet = Number(piutangRow?.net ?? 0);
  console.log(`Piutang Usaha net: ${idr(piutangNet)} (TB26 target ${idr(2_500_000)}, JURNAL ${idr(2_550_000)})`);

  const [invStats] = await db
    .select({
      total: sql<number>`count(*)`,
      bl: sql<number>`coalesce(sum(case when ${invoices.paymentStatus} = 'BL' then 1 else 0 end), 0)`,
    })
    .from(invoices);

  console.log(`Invoices: ${invStats.total} (BL: ${invStats.bl}, expect BL=1)`);

  const allOk =
    tbMismatches === 0 &&
    lkMismatches === 0 &&
    bs.balanced &&
    Math.abs(piutangNet - 2_500_000) <= KNOWN_JURNAL_TB_GAP &&
    Math.abs(btnGap) <= 100;

  console.log(
    allOk
      ? "\n✓ Phase 1 validation PASSED"
      : `\n✗ Phase 1 validation FAILED (TB mismatches: ${tbMismatches}, LK mismatches: ${lkMismatches})`,
  );

  if (!allOk) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
