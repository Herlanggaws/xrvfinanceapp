/**
 * One-off Excel migration from:
 * 0. INVOICE - PT ELANG SENANG SEJAHTERA.xlsx
 *
 * Import order: COA → customers/projects/invoices/payments → JURNAL (GL)
 */
import fs from "fs";
import path from "path";
import * as XLSX from "xlsx";
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../db/schema";
import { toRupiah } from "../lib/money";

const url = process.env.DATABASE_URL ?? process.env.DIRECT_URL!;
const client = postgres(url, { prepare: false, max: 1 });
const db = drizzle(client, { schema });

const XLSX_PATH = path.join(
  process.cwd(),
  "docs/sources/0. INVOICE - PT ELANG SENANG SEJAHTERA.xlsx",
);

function excelSerialToIso(serial: unknown): string | null {
  if (serial == null || serial === "" || serial === 0) return null;
  const n = Number(serial);
  if (!Number.isFinite(n) || n < 20000) return null;
  const utc = Date.UTC(1899, 11, 30) + n * 86400000;
  return new Date(utc).toISOString().slice(0, 10);
}

function sheetToRows(wb: XLSX.WorkBook, name: string): Record<string, unknown>[] {
  const sheet = wb.Sheets[name];
  if (!sheet) return [];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: null,
    raw: true,
  });
}

async function importCoa(wb: XLSX.WorkBook) {
  const sheet = wb.Sheets.COA;
  if (!sheet) return 0;
  const range = XLSX.utils.decode_range(sheet["!ref"] ?? "A1");
  let count = 0;

  for (let r = 5; r <= range.e.r; r++) {
    for (const [codeCol, nameCol, typeCol] of [
      ["A", "B", "C"],
      ["E", "F", "G"],
    ] as const) {
      const codeCell = sheet[`${codeCol}${r + 1}`];
      const nameCell = sheet[`${nameCol}${r + 1}`];
      const typeCell = sheet[`${typeCol}${r + 1}`];
      if (!codeCell || !nameCell) continue;
      const code = String(codeCell.v).trim();
      const name = String(nameCell.v).trim();
      const statementType = String(typeCell?.v ?? "BS").trim() === "LR" ? "LR" : "BS";
      if (!code || code === "COA" || !name) continue;

      const normalized = code.includes(".") ? code.split(".")[0] : code;
      const existing = await db.query.accounts.findFirst({
        where: eq(schema.accounts.code, normalized),
      });
      if (existing) continue;

      await db.insert(schema.accounts).values({
        code: normalized,
        name,
        statementType,
        isHeader: !normalized.includes("-"),
      });
      count += 1;
    }
  }
  return count;
}

function parseInvoiceNumber(raw: string): string {
  const match = raw.match(/INV\/[^\s-]+\/XRV[^\s]*/i);
  if (match) return match[0];
  const cleaned = raw.replace(/\s+-\s+XERV INVOICE.*$/i, "").trim();
  return cleaned.slice(0, 180) || raw.slice(0, 180);
}

async function importDetail(wb: XLSX.WorkBook) {
  const sheet = wb.Sheets.Detail;
  if (!sheet) return { invoices: 0, payments: 0, customers: 0 };

  const banks = await db.select().from(schema.bankAccounts);
  const bankByCode = Object.fromEntries(banks.map((b) => [b.code, b]));

  let invoicesCount = 0;
  let paymentsCount = 0;
  let customersCount = 0;

  for (let r = 7; r < 200; r++) {
    const no = sheet[`A${r}`]?.v;
    if (no == null || Number.isNaN(Number(no))) continue;

    const year = Number(sheet[`B${r}`]?.v);
    const month = Number(sheet[`C${r}`]?.v);
    const rawInv = String(sheet[`F${r}`]?.v ?? "");
    const customerName = String(sheet[`I${r}`]?.v ?? "").trim();
    const amount = toRupiah(sheet[`L${r}`]?.v as number);
    const paid = toRupiah(sheet[`M${r}`]?.v as number);
    const cost = toRupiah(sheet[`Q${r}`]?.v as number);
    const status = String(sheet[`P${r}`]?.v ?? "BL").trim() === "L" ? "L" : "BL";
    const orderStatus =
      String(sheet[`H${r}`]?.v ?? "NEW").trim().toUpperCase() === "REPEAT"
        ? "REPEAT"
        : "NEW";
    const notes = String(sheet[`S${r}`]?.v ?? "") || null;
    const completedAt = excelSerialToIso(sheet[`G${r}`]?.v);
    const paidAt = excelSerialToIso(sheet[`O${r}`]?.v);
    const bankLabel = String(sheet[`T${r}`]?.v ?? "BCA").toUpperCase();

    if (!customerName || !rawInv || !amount) continue;

    const invoiceNumber = parseInvoiceNumber(rawInv);

    let customer = await db.query.customers.findFirst({
      where: eq(schema.customers.name, customerName),
    });
    if (!customer) {
      const [created] = await db
        .insert(schema.customers)
        .values({ name: customerName })
        .returning();
      customer = created;
      customersCount += 1;
    }

    const projectCode = customerName
      .split("-")[0]
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "")
      .slice(0, 40);

    let project = await db.query.projects.findFirst({
      where: eq(schema.projects.code, projectCode),
    });
    if (!project) {
      const [created] = await db
        .insert(schema.projects)
        .values({
          code: projectCode,
          name: customerName,
          customerId: customer.id,
        })
        .returning();
      project = created;
    }

    const existingInv = await db.query.invoices.findFirst({
      where: eq(schema.invoices.invoiceNumber, invoiceNumber),
    });
    if (existingInv) continue;

    const [invoice] = await db
      .insert(schema.invoices)
      .values({
        invoiceNumber,
        year: year || 2025,
        month: month || 1,
        customerId: customer.id,
        projectId: project.id,
        amount,
        amountPaid: paid,
        cost,
        paymentStatus: status,
        orderStatus,
        notes,
        completedAt,
        sourceRef: rawInv.slice(0, 500),
      })
      .returning();
    invoicesCount += 1;

    if (paid > 0) {
      const bank =
        bankLabel.includes("BTN") && !bankLabel.includes("BCA")
          ? bankByCode.BTN
          : bankByCode.BCA;
      await db.insert(schema.invoicePayments).values({
        invoiceId: invoice.id,
        amount: paid,
        paidAt: paidAt ?? completedAt ?? `${year}-${String(month).padStart(2, "0")}-01`,
        bankAccountId: bank?.id,
        notes: "Imported from Excel Detail",
      });
      paymentsCount += 1;
    }
  }

  return { invoices: invoicesCount, payments: paymentsCount, customers: customersCount };
}

function voucherTotals(lines: Array<{ debit: number; credit: number }>) {
  const debit = lines.reduce((s, l) => s + l.debit, 0);
  const credit = lines.reduce((s, l) => s + l.credit, 0);
  return { debit, credit };
}

function isBalanced(lines: Array<{ debit: number; credit: number }>) {
  const { debit, credit } = voucherTotals(lines);
  return debit === credit && debit > 0;
}

const BANK_COAS = new Set(["1100-99-0112", "1100-99-0113"]);
const PIUTANG = "1100-99-0121";

type JurnalLine = {
  date: string;
  month: number;
  year: number;
  coa: string;
  debit: number;
  credit: number;
  ref: string;
  project: string;
};

function toVoucher(group: JurnalLine[]) {
  return {
    date: group[0].date,
    month: group[0].month,
    year: group[0].year,
    ref: group[0].ref,
    project: group[0].project,
    lines: group.map((l) => ({
      coa: l.coa,
      debit: l.debit,
      credit: l.credit,
    })),
  };
}

/** CFO JURNAL uses split refs for payroll (Dr per line, Cr bank on shorter ref). */
function groupJurnalVouchers(lines: JurnalLine[]) {
  const used = new Set<number>();
  const vouchers: Array<{
    date: string;
    month: number;
    year: number;
    ref: string;
    project: string;
    lines: Array<{ coa: string; debit: number; credit: number }>;
  }> = [];

  const byExact = new Map<string, number[]>();
  lines.forEach((line, index) => {
    const key = `${line.date}::${line.ref}`;
    const bucket = byExact.get(key) ?? [];
    bucket.push(index);
    byExact.set(key, bucket);
  });

  for (const indices of byExact.values()) {
    const group = indices.map((i) => lines[i]);
    if (!isBalanced(group)) continue;
    vouchers.push({
      date: group[0].date,
      month: group[0].month,
      year: group[0].year,
      ref: group[0].ref,
      project: group[0].project,
      lines: group.map((l) => ({
        coa: l.coa,
        debit: l.debit,
        credit: l.credit,
      })),
    });
    indices.forEach((i) => used.add(i));
  }

  const byDate = new Map<string, number[]>();
  lines.forEach((line, index) => {
    if (used.has(index)) return;
    const bucket = byDate.get(line.date) ?? [];
    bucket.push(index);
    byDate.set(line.date, bucket);
  });

  for (const [date, indices] of byDate) {
    const pool = indices.filter((i) => !used.has(i));
    const bankCredits = pool.filter(
      (i) => lines[i].credit > 0 && BANK_COAS.has(lines[i].coa),
    );

    for (const anchorIdx of bankCredits) {
      if (used.has(anchorIdx)) continue;
      const anchorRef = lines[anchorIdx].ref;
      const groupIdx = pool.filter(
        (i) =>
          !used.has(i) &&
          (lines[i].ref === anchorRef ||
            lines[i].ref.startsWith(`${anchorRef} -`)),
      );
      const group = groupIdx.map((i) => lines[i]);
      if (!isBalanced(group)) continue;

      vouchers.push({
        date,
        month: group[0].month,
        year: group[0].year,
        ref: anchorRef,
        project: group[0].project,
        lines: group.map((l) => ({
          coa: l.coa,
          debit: l.debit,
          credit: l.credit,
        })),
      });
      groupIdx.forEach((i) => used.add(i));
    }
  }

  let i = 0;
  while (i < lines.length) {
    if (used.has(i)) {
      i += 1;
      continue;
    }
    const group = [lines[i]];
    let j = i + 1;
    while (
      j < lines.length &&
      !used.has(j) &&
      lines[j].date === lines[i].date &&
      lines[j].ref === lines[i].ref
    ) {
      group.push(lines[j]);
      j += 1;
    }
    if (isBalanced(group)) {
      vouchers.push(toVoucher(group));
      for (let k = i; k < j; k++) used.add(k);
    }
    i = j;
  }

  // Potongan gaji: Cr Piutang Karyawan + Dr expense same date (ref contains name).
  for (const [date, indices] of byDate) {
    const pool = indices.filter((idx) => !used.has(idx));
    for (const creditIdx of pool.filter(
      (idx) =>
        lines[idx].coa === "1100-99-0131" && lines[idx].credit > 0,
    )) {
      if (used.has(creditIdx)) continue;
      const name = lines[creditIdx].ref.replace(/^POTONGAN GAJI\s+/i, "").trim();
      if (!name) continue;
      const groupIdx = pool.filter(
        (idx) =>
          !used.has(idx) &&
          (idx === creditIdx ||
            (lines[idx].debit > 0 && lines[idx].ref.includes(name))),
      );
      const group = groupIdx.map((idx) => lines[idx]);
      if (!isBalanced(group)) continue;
      vouchers.push(toVoucher(group));
      groupIdx.forEach((idx) => used.add(idx));
    }
  }

  // Opening balance: Saldo Berjalan + orphan piutang credits on same date.
  for (let r = 0; r < lines.length; r++) {
    if (used.has(r) || !lines[r].ref.includes("Saldo Berjalan")) continue;
    const groupIdx = [r];
    for (let s = 0; s < lines.length; s++) {
      if (used.has(s) || s === r || lines[s].date !== lines[r].date) continue;
      if (
        lines[s].coa === PIUTANG &&
        lines[s].credit > 0 &&
        !lines[s].ref.includes("Saldo Berjalan")
      ) {
        groupIdx.push(s);
      }
    }
    const group = groupIdx.map((idx) => lines[idx]);
    if (!isBalanced(group)) continue;
    vouchers.push(toVoucher(group));
    groupIdx.forEach((idx) => used.add(idx));
  }

  // Same-day remainder: all unused lines on a date that balance together.
  for (const [, indices] of byDate) {
    const groupIdx = indices.filter((idx) => !used.has(idx));
    if (groupIdx.length === 0) continue;
    const group = groupIdx.map((idx) => lines[idx]);
    if (!isBalanced(group)) continue;
    vouchers.push(toVoucher(group));
    groupIdx.forEach((idx) => used.add(idx));
  }

  // Cross-date: identical ref, split across adjacent days (common on TRSF exports).
  const byRef = new Map<string, number[]>();
  lines.forEach((line, index) => {
    if (used.has(index)) return;
    const bucket = byRef.get(line.ref) ?? [];
    bucket.push(index);
    byRef.set(line.ref, bucket);
  });
  for (const groupIdx of byRef.values()) {
    if (groupIdx.length < 2) continue;
    const group = groupIdx.map((idx) => lines[idx]);
    if (!isBalanced(group)) continue;
    vouchers.push(toVoucher(group));
    groupIdx.forEach((idx) => used.add(idx));
  }

  return vouchers;
}

async function importJurnal(wb: XLSX.WorkBook) {
  const sheet = wb.Sheets.JURNAL;
  if (!sheet) return { imported: 0, skipped: 0 };

  const lines: JurnalLine[] = [];
  for (let r = 7; r < 2000; r++) {
    const no = sheet[`A${r}`]?.v;
    if (no == null) continue;
    const coa = String(sheet[`D${r}`]?.v ?? "").trim();
    if (!coa) continue;
    const serial = sheet[`B${r}`]?.v;
    const iso = excelSerialToIso(serial);
    if (!iso) continue;
    const month = Number(sheet[`C${r}`]?.v ?? iso.slice(5, 7));
    const year = Number(iso.slice(0, 4));
    lines.push({
      date: iso,
      month,
      year,
      coa,
      debit: toRupiah(sheet[`F${r}`]?.v as number),
      credit: toRupiah(sheet[`G${r}`]?.v as number),
      ref: String(sheet[`I${r}`]?.v ?? "").slice(0, 240),
      project: String(sheet[`K${r}`]?.v ?? "").slice(0, 120),
    });
  }

  const voucherGroups = groupJurnalVouchers(lines);
  const lineCount = lines.length;

  let imported = 0;
  for (const group of voucherGroups) {
    // ensure accounts exist
    for (const line of group.lines) {
      const existing = await db.query.accounts.findFirst({
        where: eq(schema.accounts.code, line.coa),
      });
      if (!existing) {
        await db.insert(schema.accounts).values({
          code: line.coa,
          name: line.coa,
          statementType: line.coa.startsWith("4") || line.coa.startsWith("5") || line.coa.startsWith("6") || line.coa.startsWith("7")
            ? "LR"
            : "BS",
        });
      }
    }

    const [entry] = await db
      .insert(schema.journalEntries)
      .values({
        entryDate: group.date,
        month: group.month,
        year: group.year,
        refNumber: group.ref || null,
        projectLabel: group.project || null,
        sourceType: "excel_jurnal",
        memo: "Imported from JURNAL sheet",
      })
      .returning();

    let lineNo = 1;
    for (const line of group.lines) {
      const account = await db.query.accounts.findFirst({
        where: eq(schema.accounts.code, line.coa),
      });
      if (!account) continue;
      await db.insert(schema.journalLines).values({
        journalEntryId: entry.id,
        accountId: account.id,
        debit: line.debit,
        credit: line.credit,
        lineNo: lineNo++,
      });
    }
    imported += 1;
  }

  const covered = voucherGroups.reduce((s, v) => s + v.lines.length, 0);
  return { imported, skipped: lineCount - covered };
}

async function main() {
  if (!fs.existsSync(XLSX_PATH)) {
    throw new Error(`Excel file not found: ${XLSX_PATH}`);
  }

  console.log("Reading workbook…");
  const wb = XLSX.readFile(XLSX_PATH, { cellDates: false });

  const coaCount = await importCoa(wb);
  console.log(`COA imported: ${coaCount}`);

  // ensure banks exist
  for (const bank of [
    { code: "KAS", name: "Kas Tunai" },
    { code: "BCA", name: "Bank BCA (Perantara)" },
    { code: "BTN", name: "Bank BTN" },
  ]) {
    const existing = await db.query.bankAccounts.findFirst({
      where: eq(schema.bankAccounts.code, bank.code),
    });
    if (!existing) {
      await db.insert(schema.bankAccounts).values(bank);
    }
  }

  const detail = await importDetail(wb);
  console.log("Detail import:", detail);

  const journals = await importJurnal(wb);
  console.log(
    `Journal vouchers imported: ${journals.imported} (${journals.skipped} JURNAL lines in unbalanced groups)`,
  );

  const [invTotals] = await db
    .select({
      count: sql<number>`count(*)`,
      amount: sql<number>`coalesce(sum(${schema.invoices.amount}), 0)`,
      paid: sql<number>`coalesce(sum(${schema.invoices.amountPaid}), 0)`,
      paidStatus: sql<number>`coalesce(sum(case when ${schema.invoices.paymentStatus} = 'L' then 1 else 0 end), 0)`,
      unpaidStatus: sql<number>`coalesce(sum(case when ${schema.invoices.paymentStatus} = 'BL' then 1 else 0 end), 0)`,
    })
    .from(schema.invoices);

  console.log("\n=== Verification ===");
  console.log(`Invoices: ${invTotals.count} (expect ~44)`);
  console.log(`Total INV: ${Number(invTotals.amount).toLocaleString("id-ID")} (expect ~350,423,050)`);
  console.log(`Total Paid: ${Number(invTotals.paid).toLocaleString("id-ID")} (expect ~347,923,050)`);
  console.log(`L/BL: ${invTotals.paidStatus}/${invTotals.unpaidStatus} (expect 43/1)`);

  await client.end();
}

main().catch(async (err) => {
  console.error(err);
  await client.end();
  process.exit(1);
});
