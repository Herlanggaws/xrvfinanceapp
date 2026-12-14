/**
 * Post BTN Dec 1–10 2026: import mutasi, create INV/05122026,
 * settle INV/20112026 + INV/05122026 with PPh, categorize rest.
 *
 *   npx tsx --env-file=.env.local scripts/post-btn-dec-2026.ts
 *   npx tsx --env-file=.env.local scripts/post-btn-dec-2026.ts --apply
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
import { categorizeBankTransaction } from "../lib/services/bank";
import { createInvoice, recordPayment } from "../lib/services/invoices";

const APPLY = process.argv.includes("--apply");
const STMT = path.join(
  process.cwd(),
  "docs/sources/Rekening Koran_1797170538281_AUG-13Desember.xlsx",
);
const FROM = "2026-12-01";
const TO = "2026-12-10";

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

type MatchRule = {
  date: string;
  side: Side;
  amount: number;
  includes?: string[];
  plan: CategoryPlan;
};

function idr(n: number) {
  return `Rp ${n.toLocaleString("id-ID")}`;
}

function readStatement(): StmtRow[] {
  if (!fs.existsSync(STMT)) throw new Error(`Missing ${STMT}`);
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

function rules(): MatchRule[] {
  return [
    {
      date: "2026-12-01",
      side: "CR",
      amount: 4_618_250,
      includes: ["MILIKI"],
      plan: {
        kind: "invoice_payment",
        invoiceNumber: "INV/20112026/XRV",
        taxWithheld: 94_250,
      },
    },
    {
      date: "2026-12-01",
      side: "DB",
      amount: 343_123,
      includes: ["GSUITE"],
      plan: { kind: "category", category: "tools", note: "Google Workspace" },
    },
    {
      date: "2026-12-01",
      side: "DB",
      amount: 147_000,
      includes: ["EDC"],
      plan: { kind: "category", category: "meals" },
    },
    {
      date: "2026-12-01",
      side: "DB",
      amount: 52_000,
      includes: ["EDC"],
      plan: { kind: "category", category: "meals" },
    },
    {
      date: "2026-12-01",
      side: "DB",
      amount: 58_000,
      includes: ["EDC"],
      plan: { kind: "category", category: "meals" },
    },
    {
      date: "2026-12-01",
      side: "DB",
      amount: 29_000,
      includes: ["EDC"],
      plan: { kind: "category", category: "meals" },
    },
    {
      date: "2026-12-04",
      side: "DB",
      amount: 2_500,
      plan: { kind: "category", category: "fee" },
    },
    {
      date: "2026-12-04",
      side: "DB",
      amount: 6_000_000,
      plan: { kind: "category", category: "interbank" },
    },
    {
      date: "2026-12-10",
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
      date: "2026-12-10",
      side: "CR",
      amount: 6_125_000,
      includes: ["MILIKI"],
      plan: {
        kind: "invoice_payment",
        invoiceNumber: "INV/05122026/XRV",
        taxWithheld: 125_000,
      },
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
  const without = candidates.filter((c) => !c.includes?.length);
  if (without.length === 1) return without[0];
  return null;
}

async function ensureInvoice0512() {
  const existing = await db.query.invoices.findFirst({
    where: eq(invoices.invoiceNumber, "INV/05122026/XRV"),
  });
  if (existing) return existing;

  const miliki = await db.query.customers.findFirst({
    where: eq(customers.name, "PT MILIKI RUMAH INDONESIA"),
  });
  if (!miliki) throw new Error("Customer PT MILIKI RUMAH INDONESIA missing");

  return createInvoice({
    invoiceNumber: "INV/05122026/XRV",
    customerId: miliki.id,
    year: 2026,
    month: 12,
    amount: 6_250_000,
    completedAt: "2026-12-05",
    notes: "Change Request & Support - 5 Dec 2026",
    projectCode: "MILIKI",
    orderStatus: "REPEAT",
    createdBy: SYSTEM_ACTOR_ID,
  });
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

  const used = new Set<MatchRule>();
  for (const p of planned) {
    if (used.has(p.rule)) {
      throw new Error(
        `Rule reused: ${p.rule.date} ${p.rule.side} ${p.rule.amount}`,
      );
    }
    used.add(p.rule);
  }

  console.log(`Planned ${planned.length} categorizations`);

  const btn = await db.query.bankAccounts.findFirst({
    where: eq(bankAccounts.code, "BTN"),
  });
  if (!btn) throw new Error("BTN missing");

  if (!APPLY) {
    console.log(`DRY-RUN would import ${stmt.length} BTN rows`);
    console.log("DRY-RUN would ensure INV/05122026/XRV");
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
    console.log(`BTN book thru Nov 30: ${idr(await btnBookBalance("2026-11-30"))}`);
    process.exit(0);
  }

  let imported = 0;
  let skippedDuplicates = 0;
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

  const inv0512 = await ensureInvoice0512();
  console.log(`INV/05122026/XRV ok (${inv0512.id})`);

  const inv2011 = await db.query.invoices.findFirst({
    where: eq(invoices.invoiceNumber, "INV/20112026/XRV"),
  });
  if (!inv2011) throw new Error("INV/20112026/XRV missing");

  const invoiceByNumber = new Map([
    ["INV/05122026/XRV", inv0512],
    ["INV/20112026/XRV", inv2011],
  ]);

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
    const loose = txns.filter(
      (t) =>
        t.txnDate === row.txnDate &&
        t.side === row.side &&
        t.amount === row.amount,
    );
    if (loose.length === 1) return loose[0];
    throw new Error(
      `Txn not found uniquely: ${row.txnDate} ${row.side} ${row.amount}`,
    );
  }

  console.log("\nCategorize / pay…");
  for (const p of planned) {
    const txn = findTxn(p.row);
    const plan = p.rule.plan;

    if (plan.kind === "category") {
      if (txn.category === plan.category) {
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
    if (!inv) throw new Error(`Invoice missing: ${plan.invoiceNumber}`);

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

  const balNov = await btnBookBalance("2026-11-30");
  const balDec = await btnBookBalance("2026-12-10");
  console.log(`\nBTN book thru Nov 30: ${idr(balNov)}`);
  console.log(`BTN book thru Dec 10: ${idr(balDec)} (stmt closing ~24.348.363)`);

  const openInv = await db.execute(sql`
    select invoice_number, amount::text, amount_paid::text, payment_status::text
    from invoices
    where invoice_number in ('INV/20112026/XRV','INV/05122026/XRV')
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
