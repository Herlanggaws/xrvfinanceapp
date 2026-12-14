/**
 * Sync missing JURNAL vouchers from excel (prevent duplicate postings).
 *
 * Root cause addressed: JURNAL rows with the same date+ref are not always
 * consecutive (e.g. multiple BIFAST piutang credits before bank debits).
 * Import grouped consecutive rows only, so payment vouchers were dropped.
 *
 * Source: docs/sources/0. INVOICE - PT ELANG SENANG SEJAHTERA.xlsx → JURNAL sheet
 * Target TB26 Jun: Piutang Usaha Rp 2.500.000
 *
 * Usage:
 *   npm run db:fix-ar
 *   npm run db:fix-ar -- --apply
 */
import fs from "fs";
import path from "path";
import * as XLSX from "xlsx";
import { eq, sql } from "drizzle-orm";
import { db } from "../db";
import { accounts, journalEntries, journalLines } from "../db/schema";
import { SYSTEM_ACTOR_ID } from "../lib/system-actor";
import { createBalancedJournal } from "../lib/journals";
import { toRupiah } from "../lib/money";

const XLSX_PATH = path.join(
  process.cwd(),
  "docs/sources/0. INVOICE - PT ELANG SENANG SEJAHTERA.xlsx",
);

const PIUTANG = "1100-99-0121";
const HUTANG = "2100-99-0210";
const TB26_PIUTANG_JUN = 2_500_000;

const apply = process.argv.includes("--apply");

type Line = { coa: string; debit: number; credit: number };

type JurnalLine = Line & {
  date: string;
  month: number;
  year: number;
  ref: string;
  project: string;
};

type Voucher = {
  date: string;
  month: number;
  year: number;
  ref: string;
  project: string;
  lines: Line[];
};

type PostPlan = {
  kind: "full" | "reclass";
  voucher: Voucher;
  reason: string;
};

function idr(n: number) {
  return `Rp ${n.toLocaleString("id-ID")}`;
}

function excelSerialToIso(serial: unknown): string | null {
  if (serial == null || serial === "" || serial === 0) return null;
  if (serial instanceof Date) return serial.toISOString().slice(0, 10);
  const n = Number(serial);
  if (!Number.isFinite(n) || n < 20000) return null;
  const utc = Date.UTC(1899, 11, 30) + n * 86400000;
  return new Date(utc).toISOString().slice(0, 10);
}

function normalizeRef(ref: string) {
  return ref.replace(/\s+/g, " ").trim();
}

function refKey(date: string, ref: string) {
  return `${date}::${normalizeRef(ref).slice(0, 120)}`;
}

function lineKey(line: Line) {
  return `${line.coa}:${line.debit}:${line.credit}`;
}

function lineFingerprint(lines: Line[]) {
  return [...lines]
    .sort(
      (a, b) =>
        a.coa.localeCompare(b.coa) || a.debit - b.debit || a.credit - b.credit,
    )
    .map(lineKey)
    .join("|");
}

function strictFingerprint(v: Voucher) {
  return `${v.date}::${normalizeRef(v.ref)}::${lineFingerprint(v.lines)}`;
}

function economicFingerprint(v: Voucher) {
  return `${v.date}::${lineFingerprint(v.lines)}`;
}

function parseJurnalLines(wb: XLSX.WorkBook): JurnalLine[] {
  const sheet = wb.Sheets.JURNAL;
  if (!sheet) throw new Error("JURNAL sheet missing");

  const lines: JurnalLine[] = [];
  for (let r = 7; r < 2000; r++) {
    const no = sheet[`A${r}`]?.v;
    if (no == null) continue;
    const coa = String(sheet[`D${r}`]?.v ?? "").trim();
    if (!coa) continue;
    const iso = excelSerialToIso(sheet[`B${r}`]?.v);
    if (!iso) continue;
    const month = Number(sheet[`C${r}`]?.v ?? iso.slice(5, 7));
    lines.push({
      date: iso,
      month,
      year: Number(iso.slice(0, 4)),
      coa,
      debit: toRupiah(sheet[`F${r}`]?.v as number),
      credit: toRupiah(sheet[`G${r}`]?.v as number),
      ref: String(sheet[`I${r}`]?.v ?? "").slice(0, 240),
      project: String(sheet[`K${r}`]?.v ?? "").slice(0, 120),
    });
  }
  return lines;
}

/** Group all rows sharing date+ref (rows need not be consecutive). */
function parseJurnalVouchers(lines: JurnalLine[]): Voucher[] {
  const map = new Map<string, Voucher>();

  for (const line of lines) {
    const key = refKey(line.date, line.ref);
    const existing = map.get(key);
    if (existing) {
      existing.lines.push({
        coa: line.coa,
        debit: line.debit,
        credit: line.credit,
      });
      continue;
    }
    map.set(key, {
      date: line.date,
      month: line.month,
      year: line.year,
      ref: line.ref,
      project: line.project,
      lines: [{ coa: line.coa, debit: line.debit, credit: line.credit }],
    });
  }

  const vouchers: Voucher[] = [];
  for (const voucher of map.values()) {
    const debit = voucher.lines.reduce((s, l) => s + l.debit, 0);
    const credit = voucher.lines.reduce((s, l) => s + l.credit, 0);
    if (debit === credit && debit > 0) vouchers.push(voucher);
  }
  return vouchers;
}

function countLines(lines: Line[]) {
  const counts = new Map<string, number>();
  for (const line of lines) {
    const key = lineKey(line);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function subtractLines(source: Line[], consumed: Line[]) {
  const remaining = countLines(source);
  for (const line of consumed) {
    const key = lineKey(line);
    const left = (remaining.get(key) ?? 0) - 1;
    if (left <= 0) remaining.delete(key);
    else remaining.set(key, left);
  }

  const lines: Line[] = [];
  for (const [key, qty] of remaining) {
    const [coa, debit, credit] = key.split(":");
    for (let i = 0; i < qty; i++) {
      lines.push({
        coa,
        debit: Number(debit),
        credit: Number(credit),
      });
    }
  }
  return lines;
}

function voucherTotal(lines: Line[]) {
  return lines.reduce((s, l) => s + l.debit - l.credit, 0);
}

type GlEntry = {
  id: string;
  sourceType: string;
  lines: Line[];
};

async function loadGlIndex() {
  const rows = await db.query.journalEntries.findMany({
    with: {
      lines: {
        with: { account: true },
      },
    },
  });

  const strict = new Set<string>();
  const economic = new Set<string>();
  const piutangCredits = new Map<string, number>();
  const hutangDebits = new Map<string, number>();
  const byDateRef = new Map<string, GlEntry[]>();
  const byDate = new Map<string, GlEntry[]>();

  for (const entry of rows) {
    const lines = entry.lines.map((l) => ({
      coa: l.account.code,
      debit: Number(l.debit),
      credit: Number(l.credit),
    }));
    const voucher: Voucher = {
      date: entry.entryDate,
      month: entry.month,
      year: entry.year,
      ref: entry.refNumber ?? "",
      project: entry.projectLabel ?? "",
      lines,
    };
    strict.add(strictFingerprint(voucher));
    economic.add(economicFingerprint(voucher));

    if (entry.refNumber) {
      const key = refKey(entry.entryDate, entry.refNumber);
      const list = byDateRef.get(key) ?? [];
      list.push({ id: entry.id, sourceType: entry.sourceType ?? "", lines });
      byDateRef.set(key, list);
    }

    const dateList = byDate.get(entry.entryDate) ?? [];
    dateList.push({ id: entry.id, sourceType: entry.sourceType ?? "", lines });
    byDate.set(entry.entryDate, dateList);

    for (const line of lines) {
      if (line.coa === PIUTANG && line.credit > 0) {
        const key = `${entry.entryDate}:${line.credit}`;
        piutangCredits.set(key, (piutangCredits.get(key) ?? 0) + 1);
      }
      if (line.coa === HUTANG && line.debit > 0) {
        const key = `${entry.entryDate}:${line.debit}`;
        hutangDebits.set(key, (hutangDebits.get(key) ?? 0) + 1);
      }
    }
  }

  return { strict, economic, piutangCredits, hutangDebits, byDateRef, byDate };
}

function isGloballyDuplicate(
  v: Voucher,
  fp: Awaited<ReturnType<typeof loadGlIndex>>,
): string | null {
  if (fp.strict.has(strictFingerprint(v))) return "strict fingerprint";
  if (fp.economic.has(economicFingerprint(v))) return "economic fingerprint";

  for (const line of v.lines) {
    if (line.coa === PIUTANG && line.credit > 0) {
      const key = `${v.date}:${line.credit}`;
      if ((fp.piutangCredits.get(key) ?? 0) > 0) {
        return `piutang Cr ${idr(line.credit)} on ${v.date}`;
      }
    }
    if (line.coa === HUTANG && line.debit > 0) {
      const key = `${v.date}:${line.debit}`;
      if ((fp.hutangDebits.get(key) ?? 0) > 0) {
        return `hutang Dr ${idr(line.debit)} on ${v.date}`;
      }
    }
  }

  return null;
}

function buildReclassPlan(
  excel: Voucher,
  glEntries: GlEntry[],
): PostPlan | null {
  const glLines = glEntries.flatMap((e) => e.lines);
  const missing = subtractLines(excel.lines, glLines);
  if (missing.length === 0) return null;

  const missingPiutangCredits = missing.filter(
    (l) => l.coa === PIUTANG && l.credit > 0,
  );
  if (missingPiutangCredits.length === 0) return null;

  const reclassLines: Line[] = [...missingPiutangCredits];
  for (const piutangCr of missingPiutangCredits) {
    const bankDr = glLines.find(
      (l) =>
        l.debit === piutangCr.credit &&
        l.coa.startsWith("1100-99-01") &&
        l.coa !== PIUTANG,
    );
    if (!bankDr) return null;

    const wrongCredit = glLines.find(
      (l) =>
        l.credit === piutangCr.credit &&
        l.coa !== PIUTANG &&
        !l.coa.startsWith("4"),
    );
    if (!wrongCredit) return null;

    reclassLines.push({
      coa: wrongCredit.coa,
      debit: wrongCredit.credit,
      credit: 0,
    });
  }

  const debit = reclassLines.reduce((s, l) => s + l.debit, 0);
  const credit = reclassLines.reduce((s, l) => s + l.credit, 0);
  if (debit !== credit || debit === 0) return null;

  const dupKey = `${excel.date}::reclass::${lineFingerprint(reclassLines)}`;
  if (reclassLines.length === 0) return null;

  return {
    kind: "reclass",
    voucher: {
      ...excel,
      ref: `${excel.ref.slice(0, 200)} [AR reclass]`,
      lines: reclassLines,
    },
    reason: `date+ref exists (${glEntries.map((e) => e.sourceType).join(", ")}); reclass to Cr Piutang`,
  };
}

function buildPlans(
  vouchers: Voucher[],
  fp: Awaited<ReturnType<typeof loadGlIndex>>,
) {
  const plans: PostPlan[] = [];
  const skipped: Array<{ v: Voucher; reason: string }> = [];

  for (const voucher of vouchers) {
    const touchesArAp = voucher.lines.some(
      (l) => l.coa === PIUTANG || l.coa === HUTANG,
    );
    if (!touchesArAp) continue;

    const globalDup = isGloballyDuplicate(voucher, fp);
    if (globalDup) {
      skipped.push({ v: voucher, reason: globalDup });
      continue;
    }

    const glEntries = fp.byDateRef.get(refKey(voucher.date, voucher.ref)) ?? [];
    if (glEntries.length === 0) {
      plans.push({
        kind: "full",
        voucher,
        reason: "not in GL",
      });
      continue;
    }

    const glLines = glEntries.flatMap((e) => e.lines);
    const missing = subtractLines(voucher.lines, glLines);
    if (missing.length === 0) {
      skipped.push({ v: voucher, reason: "lines already in GL (date+ref)" });
      continue;
    }

    const reclass = buildReclassPlan(voucher, glEntries);
    if (reclass) {
      plans.push(reclass);
      continue;
    }

    if (missing.every((l) => l.coa === PIUTANG || l.coa === HUTANG)) {
      const pairedBank = missing.flatMap((piutangLine) => {
        if (piutangLine.coa !== PIUTANG && piutangLine.coa !== HUTANG) return [];
        const amount =
          piutangLine.credit > 0 ? piutangLine.credit : piutangLine.debit;
        const bankLine = glLines.find(
          (l) =>
            l.debit === amount &&
            l.coa.startsWith("1100-99-01") &&
            l.coa !== PIUTANG,
        );
        if (!bankLine) return [];
        return [
          piutangLine,
          {
            coa: bankLine.coa,
            debit: amount,
            credit: 0,
          },
        ];
      });

      if (
        pairedBank.length === missing.length * 2 &&
        pairedBank.length > 0
      ) {
        skipped.push({
          v: voucher,
          reason: "bank side already in GL — use reclass path",
        });
        continue;
      }
    }

    skipped.push({
      v: voucher,
      reason: "date+ref exists with different lines — manual review",
    });
  }

  return { plans, skipped };
}

function buildOrphanPlans(
  allLines: JurnalLine[],
  vouchers: Voucher[],
  fp: Awaited<ReturnType<typeof loadGlIndex>>,
) {
  const plans: PostPlan[] = [];

  const excelPiutang = allLines.filter((l) => l.coa === PIUTANG);
  const glPiutangKeys = new Map<string, number>();
  for (const [key, count] of fp.piutangCredits) {
    const [date, credit] = key.split(":");
    glPiutangKeys.set(`${date}:0:${credit}`, count);
  }

  const coveredByVoucher = new Set<string>();
  for (const voucher of vouchers) {
    for (const line of voucher.lines.filter((l) => l.coa === PIUTANG)) {
      coveredByVoucher.add(lineKey(line));
    }
  }

  for (const line of excelPiutang) {
    if (line.debit === 0 && line.credit === 0) continue;
    const key = lineKey(line);
    if (coveredByVoucher.has(key)) continue;

    const glCount =
      line.credit > 0
        ? (fp.piutangCredits.get(`${line.date}:${line.credit}`) ?? 0)
        : 0;
    if (line.credit > 0 && glCount > 0) continue;

    const glEntries = fp.byDateRef.get(refKey(line.date, line.ref)) ?? [];
    if (glEntries.length > 0) {
      const reclass = buildReclassPlan(
        {
          date: line.date,
          month: line.month,
          year: line.year,
          ref: line.ref,
          project: line.project,
          lines: [
            { coa: PIUTANG, debit: 0, credit: line.credit },
            { coa: "1100-99-0112", debit: line.credit, credit: 0 },
          ],
        },
        glEntries,
      );
      if (reclass && !isGloballyDuplicate(reclass.voucher, fp)) {
        plans.push(reclass);
        continue;
      }
    }

    const sameDayEntries = fp.byDate.get(line.date) ?? [];
    if (sameDayEntries.length > 0 && line.credit > 0) {
      const reclass = buildReclassPlan(
        {
          date: line.date,
          month: line.month,
          year: line.year,
          ref: `${line.ref.slice(0, 180)} [AR orphan]`,
          project: line.project,
          lines: [
            { coa: PIUTANG, debit: 0, credit: line.credit },
            { coa: "1100-99-0112", debit: line.credit, credit: 0 },
          ],
        },
        sameDayEntries,
      );
      if (reclass && !isGloballyDuplicate(reclass.voucher, fp)) {
        plans.push(reclass);
        continue;
      }
    }

    const bankLine = allLines.find(
      (l) =>
        l.date === line.date &&
        l.coa.startsWith("1100-99-01") &&
        l.coa !== PIUTANG &&
        l.debit === line.credit &&
        line.credit > 0,
    );
    if (!bankLine) {
      const crossDateBank = allLines.find(
        (l) =>
          l.coa.startsWith("1100-99-01") &&
          l.coa !== PIUTANG &&
          l.debit === line.credit &&
          line.credit > 0 &&
          Math.abs(
            new Date(l.date).getTime() - new Date(line.date).getTime(),
          ) <=
            14 * 86400000,
      );
      if (!crossDateBank) continue;

      const orphanVoucher: Voucher = {
        date: line.date,
        month: line.month,
        year: line.year,
        ref: line.ref,
        project: line.project,
        lines: [
          { coa: PIUTANG, debit: 0, credit: line.credit },
          {
            coa: crossDateBank.coa,
            debit: line.credit,
            credit: 0,
          },
        ],
      };
      if (!isGloballyDuplicate(orphanVoucher, fp)) {
        plans.push({
          kind: "full",
          voucher: orphanVoucher,
          reason: "orphan piutang Cr paired with JURNAL bank (cross-date)",
        });
      }
      continue;
    }

    const orphanVoucher: Voucher = {
      date: line.date,
      month: line.month,
      year: line.year,
      ref: line.ref,
      project: line.project,
      lines: [
        { coa: PIUTANG, debit: 0, credit: line.credit },
        { coa: bankLine.coa, debit: line.credit, credit: 0 },
      ],
    };
    if (!isGloballyDuplicate(orphanVoucher, fp)) {
      plans.push({
        kind: "full",
        voucher: orphanVoucher,
        reason: "orphan piutang Cr paired with JURNAL bank line",
      });
    }
  }

  return plans;
}

async function piutangBalance() {
  const acc = await db.query.accounts.findFirst({
    where: eq(accounts.code, PIUTANG),
  });
  if (!acc) return 0;
  const [row] = await db
    .select({
      net: sql<number>`coalesce(sum(${journalLines.debit}), 0) - coalesce(sum(${journalLines.credit}), 0)`,
    })
    .from(journalLines)
    .where(eq(journalLines.accountId, acc.id));
  return Number(row?.net ?? 0);
}

function dedupePlans(plans: PostPlan[]) {
  const seen = new Set<string>();
  return plans.filter((plan) => {
    const key = strictFingerprint(plan.voucher);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function main() {
  if (!fs.existsSync(XLSX_PATH)) {
    throw new Error(`Excel not found: ${XLSX_PATH}`);
  }

  const wb = XLSX.readFile(XLSX_PATH, { cellDates: false });
  const allLines = parseJurnalLines(wb);
  const vouchers = parseJurnalVouchers(allLines);
  const fp = await loadGlIndex();
  const piutangBefore = await piutangBalance();

  const { plans: voucherPlans, skipped } = buildPlans(vouchers, fp);
  const orphanPlans = buildOrphanPlans(allLines, vouchers, fp);
  const plans = dedupePlans([...voucherPlans, ...orphanPlans]);

  const piutangPlans = plans.filter((p) =>
    p.voucher.lines.some((l) => l.coa === PIUTANG),
  );
  const projectedPiutangDelta = piutangPlans.reduce(
    (s, p) => s + voucherTotal(p.voucher.lines.filter((l) => l.coa === PIUTANG)),
    0,
  );

  console.log("\n=== JURNAL sync audit (dedupe-safe) ===");
  console.log(`Source: ${XLSX_PATH}`);
  console.log(`Balanced vouchers in JURNAL (date+ref grouping): ${vouchers.length}`);
  console.log(`Skipped (already synced): ${skipped.length}`);
  console.log(`To post: ${plans.length}`);
  console.log(`  — full vouchers: ${plans.filter((p) => p.kind === "full").length}`);
  console.log(
    `  — reclass (bank posted, piutang missing): ${plans.filter((p) => p.kind === "reclass").length}`,
  );
  console.log(`  — touches Piutang: ${piutangPlans.length}`);
  console.log(`Piutang Usaha now: ${idr(piutangBefore)}`);
  console.log(`Projected delta (piutang lines only): ${idr(projectedPiutangDelta)}`);
  console.log(
    `Projected after sync: ${idr(piutangBefore + projectedPiutangDelta)}`,
  );
  console.log(`TB26 Jun target: ${idr(TB26_PIUTANG_JUN)}`);
  console.log(`Gap now: ${idr(piutangBefore - TB26_PIUTANG_JUN)}`);

  if (piutangPlans.length > 0) {
    console.log("\nPlanned postings (first 20):");
    for (const plan of piutangPlans.slice(0, 20)) {
      const piutangLine = plan.voucher.lines.find((l) => l.coa === PIUTANG);
      const tag =
        piutangLine && piutangLine.credit > 0
          ? `Cr ${idr(piutangLine.credit)}`
          : piutangLine && piutangLine.debit > 0
            ? `Dr ${idr(piutangLine.debit)}`
            : "";
      console.log(
        `  [${plan.kind}] ${plan.voucher.date} ${tag} | ${normalizeRef(plan.voucher.ref).slice(0, 55)}`,
      );
      console.log(`    ${plan.reason}`);
    }
    if (piutangPlans.length > 20) {
      console.log(`  … +${piutangPlans.length - 20} more`);
    }
  }

  if (!apply) {
    console.log("\nDry run — pass --apply to post planned journals only.");
    return;
  }

  if (plans.length === 0) {
    console.log("\nNothing to apply.");
    return;
  }

  console.log(`\nApplying ${plans.length} journal(s)…`);
  let posted = 0;
  for (const plan of plans) {
    const entry = await createBalancedJournal({
      entryDate: plan.voucher.date,
      refNumber: plan.voucher.ref.slice(0, 240) || null,
      projectLabel: plan.voucher.project || null,
      memo:
        plan.kind === "reclass"
          ? "AR reclass from JURNAL (bank already posted)"
          : "Synced from JURNAL sheet (dedupe-safe)",
      sourceType: "excel_jurnal",
      createdBy: SYSTEM_ACTOR_ID,
      lines: plan.voucher.lines.map((l) => ({
        accountCode: l.coa,
        debit: l.debit,
        credit: l.credit,
      })),
    });
    posted += 1;
    console.log(
      `  Posted ${entry.id.slice(0, 8)}… [${plan.kind}] ${plan.voucher.date} | ${normalizeRef(plan.voucher.ref).slice(0, 50)}`,
    );
  }

  const piutangAfter = await piutangBalance();
  console.log(`\nPosted: ${posted}`);
  console.log(`Piutang Usaha: ${idr(piutangBefore)} → ${idr(piutangAfter)}`);
  console.log(`TB26 Jun target: ${idr(TB26_PIUTANG_JUN)}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
