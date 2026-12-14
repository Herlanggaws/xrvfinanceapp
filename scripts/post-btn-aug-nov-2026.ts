/**
 * Post BTN Aug–Nov 2026: fix Jul 31 tax journal, import mutasi,
 * create invoices, categorize, record Miliki payments with PPh.
 *
 *   npx tsx --env-file=.env.local scripts/post-btn-aug-nov-2026.ts
 *   npx tsx --env-file=.env.local scripts/post-btn-aug-nov-2026.ts --apply
 */
import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "../db";
import {
  bankAccounts,
  bankTransactions,
  customers,
  invoices,
} from "../db/schema";
import { SYSTEM_ACTOR_ID } from "../lib/system-actor";
import type { BankTxnCategory } from "../lib/bank-categories";
import { createBalancedJournal } from "../lib/journals";
import { toRupiah } from "../lib/money";
import { categorizeBankTransaction } from "../lib/services/bank";
import { createInvoice, recordPayment } from "../lib/services/invoices";

const APPLY = process.argv.includes("--apply");
const STMT = path.join(
  process.cwd(),
  "docs/sources/Rekening Koran_1797170538281_AUG-13Desember.xlsx",
);

const FROM = "2026-08-01";
const TO = "2026-11-30";

type Side = "CR" | "DB";

type StmtRow = {
  txnDate: string;
  description: string;
  amount: number;
  side: Side;
  sortKey: string;
};

type CategoryPlan =
  | { kind: "category"; category: BankTxnCategory; note?: string }
  | {
      kind: "invoice_payment";
      invoiceNumber: string;
      taxWithheld?: number;
      note?: string;
    };

function idr(n: number) {
  return `Rp ${n.toLocaleString("id-ID")}`;
}

function parseRupiah(raw: unknown): number {
  if (typeof raw === "number") return Math.round(raw);
  const t = String(raw ?? "")
    .replace(/Rp/gi, "")
    .replace(/\s/g, "")
    .replace(/\./g, "")
    .replace(/,/g, ".");
  const n = Number(t);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n);
}

function parseStmtDate(raw: string): { date: string; sortKey: string } {
  // "10 Dec 2026 22:31:42"
  const m = raw
    .trim()
    .match(
      /^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/,
    );
  if (!m) throw new Error(`Bad date: ${raw}`);
  const months: Record<string, string> = {
    Jan: "01",
    Feb: "02",
    Mar: "03",
    Apr: "04",
    May: "05",
    Jun: "06",
    Jul: "07",
    Aug: "08",
    Sep: "09",
    Oct: "10",
    Nov: "11",
    Dec: "12",
  };
  const month = months[m[2]];
  if (!month) throw new Error(`Bad month: ${raw}`);
  const day = m[1].padStart(2, "0");
  const date = `${m[3]}-${month}-${day}`;
  const sortKey = `${date}T${m[4]}:${m[5]}:${m[6]}`;
  return { date, sortKey };
}

function firstLine(remark: string): string {
  return remark
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)[0] ?? "BTN mutasi";
}

function compactRemark(remark: string): string {
  return remark
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join(" — ")
    .slice(0, 220);
}

function readStatement(): StmtRow[] {
  if (!fs.existsSync(STMT)) throw new Error(`Missing ${STMT}`);

  // openpyxl keeps BTN layout (col B date); SheetJS shifts empty col A.
  const py = `
import json, openpyxl
from datetime import datetime
wb = openpyxl.load_workbook(${JSON.stringify(STMT)}, data_only=True)
ws = wb.active
out = []
for i, row in enumerate(ws.iter_rows(values_only=True), 1):
    if i < 5 or not row[1]:
        continue
    when = str(row[1]).strip()
    dt = datetime.strptime(when, "%d %b %Y %H:%M:%S")
    date = dt.strftime("%Y-%m-%d")
    if date < ${JSON.stringify(FROM)} or date > ${JSON.stringify(TO)}:
        continue
    remark = str(row[2] or "")
    def rupiah(s):
        t = str(s or "").replace("Rp","").replace(" ","").replace(".","").replace(",",".")
        try: return round(float(t))
        except: return 0
    debit = rupiah(row[3]); credit = rupiah(row[5])
    if debit == 0 and credit == 0: continue
    side = "CR" if credit > 0 else "DB"
    amount = credit if side == "CR" else debit
    lines = [ln.strip() for ln in remark.replace("\\r","").split("\\n") if ln.strip()]
    description = " — ".join(lines)[:220] or (lines[0] if lines else "BTN mutasi")
    out.append({
      "txnDate": date,
      "description": description,
      "amount": amount,
      "side": side,
      "sortKey": dt.strftime("%Y-%m-%dT%H:%M:%S"),
    })
out.sort(key=lambda r: r["sortKey"])
print(json.dumps(out))
`;

  const raw = execFileSync("python3", ["-c", py], {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  });
  return JSON.parse(raw) as StmtRow[];
}

/** Matching plans keyed by date|side|amount — disambiguate with description includes. */
type MatchRule = {
  date: string;
  side: Side;
  amount: number;
  includes?: string[];
  plan: CategoryPlan;
};

function rules(): MatchRule[] {
  return ([
    // August
    {
      date: "2026-08-01",
      side: "DB",
      amount: 337_117,
      includes: ["GSUITE"],
      plan: { kind: "category", category: "tools", note: "Google Workspace" },
    },
    {
      date: "2026-08-02",
      side: "DB",
      amount: 1_599_000,
      plan: { kind: "category", category: "tools", note: "Apple Developer" },
    },
    {
      date: "2026-08-02",
      side: "DB",
      amount: 49_000,
      plan: { kind: "category", category: "meals" },
    },
    {
      date: "2026-08-05",
      side: "DB",
      amount: 2_500,
      plan: { kind: "category", category: "fee" },
    },
    {
      date: "2026-08-05",
      side: "DB",
      amount: 12_000_000,
      plan: { kind: "category", category: "interbank" },
    },
    {
      date: "2026-08-10",
      side: "CR",
      amount: 19_600_000,
      includes: ["MILIKI"],
      plan: {
        kind: "invoice_payment",
        invoiceNumber: "INV/10082026/XRV",
        taxWithheld: 400_000,
      },
    },
    {
      date: "2026-08-17",
      side: "DB",
      amount: 909_040,
      includes: ["EDC"],
      plan: { kind: "category", category: "tools", note: "EDC 17 Agu" },
    },
    {
      date: "2026-08-21",
      side: "DB",
      amount: 2_500,
      plan: { kind: "category", category: "fee" },
    },
    {
      date: "2026-08-21",
      side: "DB",
      amount: 17_000_000,
      plan: { kind: "category", category: "interbank" },
    },
    {
      date: "2026-08-24",
      side: "CR",
      amount: 21_070_000,
      includes: ["MILIKI"],
      plan: {
        kind: "invoice_payment",
        invoiceNumber: "INV/21082026/XRV",
        taxWithheld: 430_000,
      },
    },
    {
      date: "2026-08-26",
      side: "DB",
      amount: 1_100_000,
      plan: { kind: "category", category: "tools", note: "Cursor Pro Plus" },
    },
    {
      date: "2026-08-27",
      side: "DB",
      amount: 59_000,
      plan: { kind: "category", category: "tools", note: "iCloud" },
    },
    {
      date: "2026-08-29",
      side: "DB",
      amount: 65_000,
      plan: { kind: "category", category: "tools" },
    },
    {
      date: "2026-08-31",
      side: "CR",
      amount: 5_215,
      includes: ["Bunga"],
      plan: { kind: "category", category: "interest" },
    },
    {
      date: "2026-08-31",
      side: "DB",
      amount: 1_043,
      includes: ["Pajak"],
      plan: { kind: "category", category: "tax" },
    },
    {
      date: "2026 and 08-31",
      side: "DB",
      amount: 5_000,
      includes: ["Adm"],
      plan: { kind: "category", category: "fee" },
    },

    // September
    {
      date: "2026-09-01",
      side: "CR",
      amount: 1_909_450,
      plan: {
        kind: "invoice_payment",
        invoiceNumber: "INV/26082026/XRV",
      },
    },
    {
      date: "2026-09-01",
      side: "DB",
      amount: 331_168,
      includes: ["GSUITE"],
      plan: { kind: "category", category: "tools", note: "Google Workspace" },
    },
    {
      date: "2026-09-01",
      side: "DB",
      amount: 219_472,
      plan: { kind: "category", category: "tools", note: "OpusClip Starter" },
    },
    {
      date: "2026-09-07",
      side: "CR",
      amount: 562_578,
      includes: ["PAYPAL", "BOFA"],
      plan: {
        kind: "category",
        category: "external_loan",
        note: "PayPal withdraw → hutang Herlangga",
      },
    },
    {
      date: "2026-09-07",
      side: "DB",
      amount: 2_500,
      plan: { kind: "category", category: "fee" },
    },
    {
      date: "2026-09-07",
      side: "DB",
      amount: 10_000_000,
      plan: { kind: "category", category: "interbank" },
    },
    {
      date: "2026-09-08",
      side: "DB",
      amount: 10_000,
      plan: { kind: "category", category: "meals" },
    },
    {
      date: "2026-09-08",
      side: "DB",
      amount: 2_533_773,
      plan: { kind: "category", category: "tools", note: "OpusClip Pro" },
    },
    {
      date: "2026-09-10",
      side: "CR",
      amount: 9_310_000,
      includes: ["MILIKI"],
      plan: {
        kind: "invoice_payment",
        invoiceNumber: "INV/05092026/XRV",
        taxWithheld: 190_000,
      },
    },
    {
      date: "2026-09-20",
      side: "DB",
      amount: 2_500,
      plan: { kind: "category", category: "fee" },
    },
    {
      date: "2026-09-20",
      side: "DB",
      amount: 10_000_000,
      plan: { kind: "category", category: "interbank" },
    },
    {
      date: "2026-09-25",
      side: "CR",
      amount: 157_617,
      includes: ["FLIPTECH", "PayBridge"],
      plan: {
        kind: "category",
        category: "external_loan",
        note: "Payment gateway testing",
      },
    },
    {
      date: "2026-09-25",
      side: "CR",
      amount: 14_700_000,
      includes: ["MILIKI"],
      plan: {
        kind: "invoice_payment",
        invoiceNumber: "INV/21092026/XRV",
        taxWithheld: 300_000,
      },
    },
    {
      date: "2026-09-26",
      side: "DB",
      amount: 1_100_000,
      plan: { kind: "category", category: "tools", note: "Cursor Pro Plus" },
    },
    {
      date: "2026-09-27",
      side: "DB",
      amount: 59_000,
      plan: { kind: "category", category: "tools", note: "iCloud" },
    },
    {
      date: "2026-09-28",
      side: "DB",
      amount: 175_424,
      includes: ["CURSOR"],
      plan: { kind: "category", category: "tools", note: "Cursor usage" },
    },
    {
      date: "2026-09-29",
      side: "DB",
      amount: 65_000,
      plan: { kind: "category", category: "tools" },
    },
    {
      date: "2026-09-29",
      side: "CR",
      amount: 285_914,
      includes: ["FLIPTECH", "PayBridge"],
      plan: {
        kind: "category",
        category: "external_loan",
        note: "Payment gateway testing",
      },
    },
    {
      date: "2026-09-30",
      side: "CR",
      amount: 5_966,
      includes: ["Bunga"],
      plan: { kind: "category", category: "interest" },
    },
    {
      date: "2026-09-30",
      side: "DB",
      amount: 1_193,
      includes: ["Pajak"],
      plan: { kind: "category", category: "tax" },
    },
    {
      date: "2026-09-30",
      side: "DB",
      amount: 2_500,
      plan: { kind: "category", category: "fee" },
    },
    {
      date: "2026-09-30",
      side: "DB",
      amount: 7_000_000,
      plan: { kind: "category", category: "interbank" },
    },
    {
      date: "2026-09-30",
      side: "DB",
      amount: 2_000_000,
      includes: ["EDC"],
      plan: {
        kind: "category",
        category: "staff_loan",
        note: "Piutang Herlangga",
      },
    },
    {
      date: "2026-09-30",
      side: "DB",
      amount: 5_000,
      includes: ["Adm"],
      plan: { kind: "category", category: "fee" },
    },

    // October
    {
      date: "2026-10-01",
      side: "DB",
      amount: 334_525,
      includes: ["GSUITE"],
      plan: { kind: "category", category: "tools", note: "Google Workspace" },
    },
    {
      date: "2026-10-07",
      side: "DB",
      amount: 2_500,
      plan: { kind: "category", category: "fee" },
    },
    {
      date: "2026-10-07",
      side: "DB",
      amount: 8_500_000,
      plan: { kind: "category", category: "interbank" },
    },
    {
      date: "2026-10-08",
      side: "DB",
      amount: 14_500,
      plan: { kind: "category", category: "tools", note: "CapCut" },
    },
    {
      date: "2026-10-13",
      side: "DB",
      amount: 397_557,
      includes: ["CLAUDE"],
      plan: { kind: "category", category: "tools", note: "Claude Pro" },
    },
    {
      date: "2026-10-15",
      side: "CR",
      amount: 296_274,
      includes: ["PAYPAL", "BOFA"],
      plan: {
        kind: "category",
        category: "external_loan",
        note: "PayPal withdraw → hutang Herlangga",
      },
    },
    {
      date: "2026-10-16",
      side: "DB",
      amount: 18_740,
      plan: { kind: "category", category: "tools", note: "ElevenLabs" },
    },
    {
      date: "2026-10-21",
      side: "DB",
      amount: 2_000_000,
      includes: ["EDC"],
      plan: {
        kind: "category",
        category: "staff_loan",
        note: "Piutang Herlangga",
      },
    },
    {
      date: "2026-10-21",
      side: "DB",
      amount: 6_500,
      includes: ["JALIN"],
      plan: { kind: "category", category: "fee" },
    },
    {
      date: "2026-10-21",
      side: "DB",
      amount: 10_000_000,
      includes: ["JALIN", "BCA"],
      plan: { kind: "category", category: "interbank" },
    },
    {
      date: "2026-10-25",
      side: "CR",
      amount: 107_867,
      includes: ["FLIPTECH"],
      plan: {
        kind: "category",
        category: "external_loan",
        note: "Payment gateway testing",
      },
    },
    {
      date: "2026-10-26",
      side: "DB",
      amount: 1_100_000,
      plan: { kind: "category", category: "tools", note: "Cursor Pro Plus" },
    },
    {
      date: "2026-10-27",
      side: "DB",
      amount: 59_000,
      plan: { kind: "category", category: "tools", note: "iCloud" },
    },
    {
      date: "2026-10-28",
      side: "CR",
      amount: 14_592_200,
      includes: ["MILIKI"],
      plan: {
        kind: "invoice_payment",
        invoiceNumber: "INV/21102026/XRV",
        taxWithheld: 297_800,
      },
    },
    {
      date: "2026-10-29",
      side: "DB",
      amount: 65_000,
      plan: { kind: "category", category: "tools" },
    },
    {
      date: "2026-10-31",
      side: "CR",
      amount: 3_269,
      includes: ["Bunga"],
      plan: { kind: "category", category: "interest" },
    },
    {
      date: "2026-10-31",
      side: "DB",
      amount: 615,
      includes: ["Pajak"],
      plan: { kind: "category", category: "tax" },
    },
    {
      date: "2026-10-31",
      side: "DB",
      amount: 5_000,
      includes: ["Adm"],
      plan: { kind: "category", category: "fee" },
    },

    // November
    {
      date: "2026-11-01",
      side: "DB",
      amount: 2_500,
      plan: { kind: "category", category: "fee" },
    },
    {
      date: "2026-11-01",
      side: "DB",
      amount: 7_000_000,
      plan: { kind: "category", category: "interbank" },
    },
    {
      date: "2026-11-01",
      side: "DB",
      amount: 338_721,
      includes: ["GSUITE"],
      plan: { kind: "category", category: "tools", note: "Google Workspace" },
    },
    {
      date: "2026-11-03",
      side: "CR",
      amount: 17_081_400,
      includes: ["MILIKI"],
      plan: {
        kind: "invoice_payment",
        invoiceNumber: "INV/07102026/XRV",
        taxWithheld: 348_600,
      },
    },
    {
      date: "2026-11-06",
      side: "DB",
      amount: 2_500,
      plan: { kind: "category", category: "fee" },
    },
    {
      date: "2026-11-06",
      side: "DB",
      amount: 10_000_000,
      plan: { kind: "category", category: "interbank" },
    },
    {
      date: "2026-11-09",
      side: "CR",
      amount: 750_000,
      plan: {
        kind: "invoice_payment",
        invoiceNumber: "INV/06112026/XRV",
      },
    },
    {
      date: "2026-11-13",
      side: "DB",
      amount: 405_283,
      includes: ["CLAUDE"],
      plan: { kind: "category", category: "tools", note: "Claude Pro" },
    },
    {
      date: "2026-11-16",
      side: "DB",
      amount: 112_442,
      plan: { kind: "category", category: "tools", note: "ElevenLabs" },
    },
    {
      date: "2026-11-20",
      side: "CR",
      amount: 2_354_000,
      plan: {
        kind: "invoice_payment",
        invoiceNumber: "INV/17112026/XRV",
      },
    },
    {
      date: "2026-11-21",
      side: "DB",
      amount: 2_500,
      plan: { kind: "category", category: "fee" },
    },
    {
      date: "2026-11-21",
      side: "DB",
      amount: 5_000_000,
      plan: { kind: "category", category: "interbank" },
    },
    {
      date: "2026-11-22",
      side: "CR",
      amount: 18_578_350,
      includes: ["MILIKI"],
      plan: {
        kind: "invoice_payment",
        invoiceNumber: "INV/05112026/XRV",
        taxWithheld: 379_150,
      },
    },
    {
      date: "2026-11-24",
      side: "DB",
      amount: 2_500,
      plan: { kind: "category", category: "fee" },
    },
    {
      date: "2026-11-24",
      side: "DB",
      amount: 6_000_000,
      plan: { kind: "category", category: "interbank" },
    },
    {
      date: "2026-11-24",
      side: "DB",
      amount: 2_000_000,
      includes: ["EDC"],
      plan: {
        kind: "category",
        category: "staff_loan",
        note: "Piutang Herlangga",
      },
    },
    {
      date: "2026-11-26",
      side: "DB",
      amount: 1_855_289,
      plan: { kind: "category", category: "tools", note: "ElevenLabs Creator" },
    },
    {
      date: "2026-11-26",
      side: "DB",
      amount: 1_100_000,
      plan: { kind: "category", category: "tools", note: "Cursor Pro Plus" },
    },
    {
      date: "2026-11-27",
      side: "DB",
      amount: 59_000,
      plan: { kind: "category", category: "tools", note: "iCloud" },
    },
    {
      date: "2026-11-28",
      side: "DB",
      amount: 348_852,
      includes: ["CURSOR"],
      plan: { kind: "category", category: "tools", note: "Cursor usage" },
    },
    {
      date: "2026-11-29",
      side: "DB",
      amount: 65_000,
      plan: { kind: "category", category: "tools" },
    },
    {
      date: "2026-11-30",
      side: "CR",
      amount: 4_243,
      includes: ["Bunga"],
      plan: { kind: "category", category: "interest" },
    },
    {
      date: "2026-11-30",
      side: "DB",
      amount: 848,
      includes: ["Pajak"],
      plan: { kind: "category", category: "tax" },
    },
    {
      date: "2026-11-30",
      side: "DB",
      amount: 5_000,
      includes: ["Adm"],
      plan: { kind: "category", category: "fee" },
    },
  ] as MatchRule[]).map((r): MatchRule => ({
    ...r,
    // fix typo guard if any slipped in
    date: r.date.replace("2026 and 08-31", "2026-08-31"),
  }));
}

type InvoiceSpec = {
  invoiceNumber: string;
  customerName: string;
  year: number;
  month: number;
  amount: number;
  completedAt: string;
  notes: string;
  projectCode?: string;
};

function invoiceSpecs(): InvoiceSpec[] {
  return [
    {
      invoiceNumber: "INV/10082026/XRV",
      customerName: "PT MILIKI RUMAH INDONESIA",
      year: 2026,
      month: 8,
      amount: 20_000_000,
      completedAt: "2026-08-10",
      notes: "Change Request & Support - 10 Aug 2026",
      projectCode: "MILIKI",
    },
    {
      invoiceNumber: "INV/21082026/XRV",
      customerName: "PT MILIKI RUMAH INDONESIA",
      year: 2026,
      month: 8,
      amount: 21_500_000,
      completedAt: "2026-08-21",
      notes: "Change Request & Support - 21 Aug 2026",
      projectCode: "MILIKI",
    },
    {
      invoiceNumber: "INV/26082026/XRV",
      customerName: "NAHJA/NARK - Shofwan Hilmi Anshorulloh",
      year: 2026,
      month: 8,
      amount: 1_909_450,
      completedAt: "2026-08-26",
      notes: "Renewal Domain and Hosting",
      projectCode: "NAHJA",
    },
    {
      invoiceNumber: "INV/05092026/XRV",
      customerName: "PT MILIKI RUMAH INDONESIA",
      year: 2026,
      month: 9,
      amount: 9_500_000,
      completedAt: "2026-09-07",
      notes: "Change Request & Support - 07 Sept 2026 (bank matches / BI)",
      projectCode: "MILIKI",
    },
    {
      invoiceNumber: "INV/21092026/XRV",
      customerName: "PT MILIKI RUMAH INDONESIA",
      year: 2026,
      month: 9,
      amount: 15_000_000,
      completedAt: "2026-09-21",
      notes: "Change Request & Support - 21 Sept 2026",
      projectCode: "MILIKI",
    },
    {
      invoiceNumber: "INV/07102026/XRV",
      customerName: "PT MILIKI RUMAH INDONESIA",
      year: 2026,
      month: 10,
      amount: 17_430_000,
      completedAt: "2026-10-07",
      notes:
        "Change Request & Support - 7 Oct 2026 (nominal per mutasi 3 Nov; PDF 17.850.000 diabaikan)",
      projectCode: "MILIKI",
    },
    {
      invoiceNumber: "INV/21102026/XRV",
      customerName: "PT MILIKI RUMAH INDONESIA",
      year: 2026,
      month: 10,
      amount: 14_890_000,
      completedAt: "2026-10-21",
      notes: "Change Request & Support - 21 Oct 2026",
      projectCode: "MILIKI",
    },
    {
      invoiceNumber: "INV/05112026/XRV",
      customerName: "PT MILIKI RUMAH INDONESIA",
      year: 2026,
      month: 11,
      amount: 18_957_500,
      completedAt: "2026-11-05",
      notes: "Open API Development + Change Request & Support - 5 Nov 2026",
      projectCode: "MILIKI",
    },
    {
      invoiceNumber: "INV/06112026/XRV",
      customerName: "PT TDE - Gumilang Dewananta",
      year: 2026,
      month: 11,
      amount: 750_000,
      completedAt: "2026-11-06",
      notes: "Implementation Email Redirection on Contact Us - 6 Nov 2026",
      projectCode: "TDE",
    },
    {
      invoiceNumber: "INV/17112026/XRV",
      customerName: "Dassein",
      year: 2026,
      month: 11,
      amount: 2_354_000,
      completedAt: "2026-11-17",
      notes: "Perpanjang Hosting dan Domain - 17 Nov 2026",
      projectCode: "DASSEIN",
    },
    {
      invoiceNumber: "INV/20112026/XRV",
      customerName: "PT MILIKI RUMAH INDONESIA",
      year: 2026,
      month: 11,
      amount: 4_712_500,
      completedAt: "2026-11-20",
      notes:
        "Change Request & Support - 20 Nov 2026 (AR per 30 Nov; bayar 1 Des)",
      projectCode: "MILIKI",
    },
  ];
}

function matchRule(row: StmtRow, ruleList: MatchRule[]): MatchRule | null {
  const candidates = ruleList.filter(
    (r) =>
      r.date === row.txnDate &&
      r.side === row.side &&
      r.amount === row.amount,
  );
  if (candidates.length === 0) return null;
  if (candidates.length === 1) {
    const only = candidates[0];
    if (only.includes?.length) {
      const upper = row.description.toUpperCase();
      if (!only.includes.some((s) => upper.includes(s.toUpperCase()))) {
        return null;
      }
    }
    return only;
  }
  for (const c of candidates) {
    if (!c.includes?.length) continue;
    const upper = row.description.toUpperCase();
    if (c.includes.some((s) => upper.includes(s.toUpperCase()))) return c;
  }
  // Prefer more specific includes; else first without includes if unique among leftovers
  const without = candidates.filter((c) => !c.includes?.length);
  if (without.length === 1) return without[0];
  return null;
}

async function customerIdByName(name: string) {
  const row = await db.query.customers.findFirst({
    where: eq(customers.name, name),
  });
  if (!row) throw new Error(`Customer missing: ${name}`);
  return row.id;
}

async function ensureInvoice(spec: InvoiceSpec) {
  const existing = await db.query.invoices.findFirst({
    where: eq(invoices.invoiceNumber, spec.invoiceNumber),
  });
  if (existing) return existing;

  const customerId = await customerIdByName(spec.customerName);
  return createInvoice({
    invoiceNumber: spec.invoiceNumber,
    customerId,
    year: spec.year,
    month: spec.month,
    amount: spec.amount,
    completedAt: spec.completedAt,
    notes: spec.notes,
    projectCode: spec.projectCode,
    orderStatus: "REPEAT",
    createdBy: SYSTEM_ACTOR_ID,
  });
}

async function fixJulTaxJournal() {
  const btn = await db.query.bankAccounts.findFirst({
    where: eq(bankAccounts.code, "BTN"),
  });
  if (!btn) throw new Error("BTN bank account missing");

  const taxTxn = await db.query.bankTransactions.findFirst({
    where: and(
      eq(bankTransactions.bankAccountId, btn.id),
      eq(bankTransactions.txnDate, "2026-07-31"),
      eq(bankTransactions.amount, 904),
      eq(bankTransactions.side, "DB"),
    ),
  });
  if (!taxTxn) throw new Error("Jul 31 tax bank txn missing");

  const journals = await db.execute(sql`
    select id::text from journal_entries
    where source_type = 'bank_txn' and source_id = ${taxTxn.id}
    limit 1
  `);
  if ((journals as unknown as { id: string }[]).length > 0) {
    console.log("Jul 31 tax journal already exists");
    return;
  }

  if (!APPLY) {
    console.log(
      `DRY-RUN would post Jul 31 tax journal for txn ${taxTxn.id} (${idr(904)})`,
    );
    return;
  }

  // categorize no-ops when category unchanged — post directly
  await createBalancedJournal({
    entryDate: "2026-07-31",
    refNumber: taxTxn.description.slice(0, 120),
    memo: "Bank tax / PPh bunga",
    sourceType: "bank_txn",
    sourceId: taxTxn.id,
    createdBy: SYSTEM_ACTOR_ID,
    lines: [
      { accountCode: "7200-99-0112", debit: 904, credit: 0 },
      { accountCode: "1100-99-0112", debit: 0, credit: 904 },
    ],
  });
  console.log("Posted Jul 31 tax journal");
}

async function btnBookBalance(asOf: string) {
  const rows = await db.execute(sql`
    select (coalesce(sum(jl.debit),0) - coalesce(sum(jl.credit),0))::text as balance
    from journal_lines jl
    join journal_entries je on je.id = jl.journal_entry_id
    join accounts a on a.id = jl.account_id
    where a.code = '1100-99-0112'
      and je.entry_date <= ${asOf}
  `);
  return Number((rows as unknown as { balance: string }[])[0]?.balance ?? 0);
}

async function main() {
  console.log(APPLY ? "APPLY mode" : "DRY-RUN (pass --apply to write)");

  const stmt = readStatement();
  console.log(`Statement rows ${FROM}..${TO}: ${stmt.length}`);

  const ruleList = rules();
  const planned: Array<{ row: StmtRow; rule: MatchRule }> = [];
  const unmatched: StmtRow[] = [];

  for (const row of stmt) {
    const rule = matchRule(row, ruleList);
    if (!rule) unmatched.push(row);
    else planned.push({ row, rule });
  }

  if (unmatched.length) {
    console.log("\nUNMATCHED:");
    for (const u of unmatched) {
      console.log(
        `  ${u.txnDate} ${u.side} ${idr(u.amount)}  ${u.description.slice(0, 100)}`,
      );
    }
    throw new Error(`${unmatched.length} statement rows have no plan`);
  }

  // Detect duplicate rule consumption
  const used = new Set<MatchRule>();
  for (const p of planned) {
    if (used.has(p.rule)) {
      throw new Error(
        `Rule reused: ${p.rule.date} ${p.rule.side} ${p.rule.amount}`,
      );
    }
    used.add(p.rule);
  }
  if (planned.length !== stmt.length) {
    throw new Error("Plan count mismatch");
  }

  console.log(`Planned ${planned.length} categorizations`);

  await fixJulTaxJournal();

  const btn = await db.query.bankAccounts.findFirst({
    where: eq(bankAccounts.code, "BTN"),
  });
  if (!btn) throw new Error("BTN missing");

  let imported = 0;
  let skippedDuplicates = 0;
  if (!APPLY) {
    console.log(`DRY-RUN would import ${stmt.length} BTN rows`);
  } else {
    for (const row of stmt) {
      const externalKey = `${btn.id}|${row.txnDate}|${row.side}|${row.amount}|${row.description.slice(0, 80)}`;
      try {
        await db.insert(bankTransactions).values({
          bankAccountId: btn.id,
          txnDate: row.txnDate,
          description: row.description,
          amount: row.amount,
          side: row.side,
          category: "uncategorized",
          externalKey,
          rawPayload: JSON.stringify(row),
        });
        imported += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (
          message.includes("duplicate key") ||
          message.includes("unique constraint")
        ) {
          skippedDuplicates += 1;
        } else {
          throw error;
        }
      }
    }
    console.log("Import:", { imported, skippedDuplicates });
  }

  console.log("\nInvoices…");
  const invoiceByNumber = new Map<string, { id: string; amount: number }>();
  for (const spec of invoiceSpecs()) {
    if (!APPLY) {
      const existing = await db.query.invoices.findFirst({
        where: eq(invoices.invoiceNumber, spec.invoiceNumber),
      });
      console.log(
        `  ${spec.invoiceNumber} ${idr(spec.amount)} ${existing ? "exists" : "would create"}`,
      );
      if (existing) {
        invoiceByNumber.set(spec.invoiceNumber, {
          id: existing.id,
          amount: existing.amount,
        });
      }
      continue;
    }
    const inv = await ensureInvoice(spec);
    invoiceByNumber.set(spec.invoiceNumber, {
      id: inv.id,
      amount: inv.amount,
    });
    console.log(`  ${spec.invoiceNumber} ok (${inv.id})`);
  }

  if (!APPLY) {
    console.log("\nDRY-RUN categorize/payment plan:");
    for (const p of planned) {
      const plan = p.rule.plan;
      if (plan.kind === "category") {
        console.log(
          `  ${p.row.txnDate} ${p.row.side} ${idr(p.row.amount)} → ${plan.category}${plan.note ? ` (${plan.note})` : ""}`,
        );
      } else {
        console.log(
          `  ${p.row.txnDate} ${p.row.side} ${idr(p.row.amount)} → pay ${plan.invoiceNumber}` +
            (plan.taxWithheld ? ` + PPh ${idr(plan.taxWithheld)}` : ""),
        );
      }
    }
    const bal = await btnBookBalance("2026-07-31");
    console.log(`\nBTN book thru Jul 31 (before apply): ${idr(bal)}`);
    process.exit(0);
  }

  // Load imported txns in range
  const txns = await db
    .select()
    .from(bankTransactions)
    .where(
      and(
        eq(bankTransactions.bankAccountId, btn.id),
        gte(bankTransactions.txnDate, FROM),
        lte(bankTransactions.txnDate, TO),
      ),
    );

  function findTxn(row: StmtRow) {
    const matches = txns.filter(
      (t) =>
        t.txnDate === row.txnDate &&
        t.side === row.side &&
        t.amount === row.amount &&
        t.description === row.description,
    );
    if (matches.length === 1) return matches[0];
    // fallback: amount+date+side unique
    const loose = txns.filter(
      (t) =>
        t.txnDate === row.txnDate &&
        t.side === row.side &&
        t.amount === row.amount,
    );
    if (loose.length === 1) return loose[0];
    throw new Error(
      `Txn not found uniquely: ${row.txnDate} ${row.side} ${row.amount} (${matches.length}/${loose.length}) ${row.description.slice(0, 60)}`,
    );
  }

  console.log("\nCategorize / pay…");
  for (const p of planned) {
    const txn = findTxn(p.row);
    const plan = p.rule.plan;

    if (plan.kind === "category") {
      if (txn.category === plan.category) {
        // may still need journal if missing (tax-style bug) — force via uncategorized hop
        const journals = await db.execute(sql`
          select id::text from journal_entries
          where source_type = 'bank_txn' and source_id = ${txn.id}
          limit 1
        `);
        if ((journals as unknown as { id: string }[]).length === 0) {
          await db
            .update(bankTransactions)
            .set({ category: "uncategorized" })
            .where(eq(bankTransactions.id, txn.id));
          await categorizeBankTransaction({
            id: txn.id,
            category: plan.category,
            actorId: SYSTEM_ACTOR_ID,
          });
          console.log(
            `  re-posted ${plan.category} ${p.row.txnDate} ${idr(p.row.amount)}`,
          );
        }
        continue;
      }
      const result = await categorizeBankTransaction({
        id: txn.id,
        category: plan.category,
        actorId: SYSTEM_ACTOR_ID,
      });
      if (result.warning) console.warn("   warning:", result.warning);
      console.log(
        `  ${plan.category} ${p.row.txnDate} ${idr(p.row.amount)}${plan.note ? ` — ${plan.note}` : ""}`,
      );
      continue;
    }

    const inv = invoiceByNumber.get(plan.invoiceNumber);
    if (!inv) throw new Error(`Invoice missing in map: ${plan.invoiceNumber}`);

    // Payment with PPh first, then categorize (skips second recordPayment)
    await recordPayment({
      invoiceId: inv.id,
      amount: txn.amount,
      taxWithheld: plan.taxWithheld ?? 0,
      paidAt: txn.txnDate,
      bankAccountId: btn.id,
      bankTransactionId: txn.id,
      notes: `BTN match ${plan.invoiceNumber}`,
      createdBy: SYSTEM_ACTOR_ID,
    });

    await categorizeBankTransaction({
      id: txn.id,
      category: "invoice_payment",
      matchedInvoiceId: inv.id,
      actorId: SYSTEM_ACTOR_ID,
    });

    console.log(
      `  paid ${plan.invoiceNumber} bank ${idr(txn.amount)}` +
        (plan.taxWithheld ? ` + PPh ${idr(plan.taxWithheld)}` : ""),
    );
  }

  const balJul = await btnBookBalance("2026-07-31");
  const balNov = await btnBookBalance("2026-11-30");
  console.log(`\nBTN book thru Jul 31: ${idr(balJul)} (stmt ~24.303.497)`);
  console.log(`BTN book thru Nov 30: ${idr(balNov)} (stmt ~22.236.736)`);

  const openInv = await db.execute(sql`
    select invoice_number, amount::text, amount_paid::text, payment_status::text
    from invoices
    where invoice_number in (
      'INV/10082026/XRV','INV/21082026/XRV','INV/26082026/XRV',
      'INV/05092026/XRV','INV/21092026/XRV','INV/07102026/XRV',
      'INV/21102026/XRV','INV/05112026/XRV','INV/06112026/XRV',
      'INV/17112026/XRV','INV/20112026/XRV'
    )
    order by invoice_number
  `);
  console.log("\nInvoice status:");
  console.log(JSON.stringify(openInv, null, 2));

  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
