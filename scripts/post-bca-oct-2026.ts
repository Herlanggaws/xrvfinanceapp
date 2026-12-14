/**
 * Post BCA Oct 2026 (+ UPAH Agus/Mirza Monthly Salary 1 Okt = gaji Sep telat).
 *
 *   npx tsx --env-file=.env.local scripts/post-bca-oct-2026.ts
 *   npx tsx --env-file=.env.local scripts/post-bca-oct-2026.ts --apply
 */
import { and, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "../db";
import { bankAccounts, bankTransactions } from "../db/schema";
import { SYSTEM_ACTOR_ID } from "../lib/system-actor";
import type { BankTxnCategory } from "../lib/bank-categories";
import { createBalancedJournal } from "../lib/journals";
import { categorizeBankTransaction } from "../lib/services/bank";

const APPLY = process.argv.includes("--apply");

type Side = "CR" | "DB";

type Row = {
  txnDate: string;
  description: string;
  amount: number;
  side: Side;
  category: BankTxnCategory;
  note?: string;
};

function idr(n: number) {
  return `Rp ${n.toLocaleString("id-ID")}`;
}

/** Canonical Oct 2026 BCA mutasi. Stmt CR 20.750.000 / DB 27.518.950. */
function rows(): Row[] {
  return [
    {
      txnDate: "2026-10-01",
      description:
        "TRSF E-BANKING DB 0110/FTSCY/WS95271 300000.00 Monthly Salary MIRZA ADITYA DELIA",
      amount: 300_000,
      side: "DB",
      category: "other",
      note: "gaji Sep cair 1 Okt; + UPAH manual",
    },
    {
      txnDate: "2026-10-01",
      description:
        "TRSF E-BANKING DB 0110/FTSCY/WS95271 600000.00 Monthly Salary AGUS SETIAWAN",
      amount: 600_000,
      side: "DB",
      category: "other",
      note: "gaji Sep cair 1 Okt; + UPAH manual",
    },
    {
      txnDate: "2026-10-01",
      description:
        "TRSF E-BANKING DB 0110/FTSCY/WS95271 100000.00 Reimburse kopi dan ongkos MIRZA ADITYA DELIA",
      amount: 100_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-10-01",
      description:
        "TRSF E-BANKING DB 0110/FTSCY/WS95271 56000.00 Reimburse kopi AGUS SETIAWAN",
      amount: 56_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-10-01",
      description:
        "TRSF E-BANKING DB 0110/FTSCY/WS95271 72150.00 Reimburse Id Cloud host HERLANGGA WICAKSON",
      amount: 72_150,
      side: "DB",
      category: "tools",
    },
    {
      txnDate: "2026-10-02",
      description: "BIAYA ADM",
      amount: 14_000,
      side: "DB",
      category: "fee",
    },
    {
      txnDate: "2026-10-03",
      description: "TRANSAKSI DEBIT TGL: 03/10 QR IDCLOUDHOS",
      amount: 627_150,
      side: "DB",
      category: "tools",
      note: "IDCloud top-up server (no 249)",
    },
    {
      txnDate: "2026-10-03",
      description: "TRANSAKSI DEBIT TGL: 03/10 QR WEST COURT",
      amount: 28_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-10-03",
      description: "TRANSAKSI DEBIT TGL: 03/10 QR WEST COURT (2)",
      amount: 10_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-10-04",
      description:
        "TRSF E-BANKING DB 0310/FTSCY/WS95271 47500.00 Padel Bro Rio MUHAMMAD FARIO PB",
      amount: 47_500,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-10-06",
      description: "TRANSAKSI DEBIT TGL: 06/10 QR IDCLOUDHOS",
      amount: 122_100,
      side: "DB",
      category: "tools",
      note: "IDCloud top-up server (no 249)",
    },
    {
      txnDate: "2026-10-06",
      description: "TRANSAKSI DEBIT TGL: 06/10 QR IDCLOUDHOS (2)",
      amount: 1_121_100,
      side: "DB",
      category: "tools",
      note: "IDCloud top-up server (no 249)",
    },
    {
      txnDate: "2026-10-07",
      description:
        "TRSF E-BANKING DB 0710/FTSCY/WS95271 2350000.00 Fee MR CR Support BIVA CANDRA LUTFI",
      amount: 2_350_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-10-07",
      description:
        "TRSF E-BANKING DB 0710/FTSCY/WS95271 650000.00 Fee MR CR Support AGUS SETIAWAN",
      amount: 650_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-10-07",
      description:
        "TRSF E-BANKING DB 0710/FTSCY/WS95271 650000.00 Fee MR CR Support MIRZA ADITYA DELIA",
      amount: 650_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-10-07",
      description: "BI-FAST CR BIF TRANSFER DR 200 ELANG SENANG SEJAH",
      amount: 8_500_000,
      side: "CR",
      category: "transfer",
      note: "interbank from BTN",
    },
    {
      txnDate: "2026-10-07",
      description:
        "TRSF E-BANKING DB 0710/FTSCY/WS95271 1300000.00 Fee MR CR Support MP HERLANGGA WICAKSON",
      amount: 1_300_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-10-07",
      description:
        "TRSF E-BANKING DB 0710/FTSCY/WS95271 7150000.00 Fee MR CR Support Lead HERLANGGA WICAKSON",
      amount: 7_150_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-10-07",
      description:
        "TRSF E-BANKING CR 0710/FTSCY/WS95271 2000000.00 Bayar hutang whoosh HERLANGGA WICAKSON",
      amount: 2_000_000,
      side: "CR",
      category: "staff_loan",
      note: "pelunasan EDC BTN Sep 30",
    },
    {
      txnDate: "2026-10-08",
      description:
        "TRSF E-BANKING DB 0710/FTSCY/WS95271 99000.00 Reimburse berbudget BIVA CANDRA LUTFI",
      amount: 99_000,
      side: "DB",
      category: "tools",
    },
    {
      txnDate: "2026-10-08",
      description:
        "TRSF E-BANKING DB 0710/FTSCY/WS95271 44000.00 Reimburse kopi AGUS SETIAWAN",
      amount: 44_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-10-09",
      description:
        "TRSF E-BANKING DB 0910/FTSCY/WS95271 100000.00 RECLUB - Elang - Oct 9 - RACE TO 4 A NADYA DIAN PUSPITA",
      amount: 100_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-10-10",
      description:
        "TRSF E-BANKING DB 0910/FTSCY/WS95271 20000.00 Ext 1 jam padel NADYA DIAN PUSPITA",
      amount: 20_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-10-13",
      description: "TRANSAKSI DEBIT TGL: 13/10 QR FMI BELLAG",
      amount: 16_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-10-13",
      description: "TRANSAKSI DEBIT TGL: 13/10 QR Dapur Bu E",
      amount: 5_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-10-13",
      description:
        "TRSF E-BANKING CR 1310/FTSCY/WS95271 250000.00 Vijay bayar hutang HERLANGGA WICAKSON",
      amount: 250_000,
      side: "CR",
      category: "staff_loan",
      note: "Vijay bayar → potong piutang Herlangga",
    },
    {
      txnDate: "2026-10-14",
      description:
        "TRSF E-BANKING DB 1410/FTSCY/WS95271 81000.00 Reimburse makan dan kopi AGUS SETIAWAN",
      amount: 81_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-10-15",
      description: "TRANSAKSI DEBIT TGL: 15/10 QR IDCLOUDHOS",
      amount: 1_121_100,
      side: "DB",
      category: "tools",
      note: "IDCloud top-up server (no 249)",
    },
    {
      txnDate: "2026-10-15",
      description:
        "TRSF E-BANKING DB 1510/FTSCY/WS95271 447200.00 Ongkos sample excl bordir VIJAY WIJAYA",
      amount: 447_200,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-10-18",
      description: "TRANSAKSI DEBIT TGL: 18/10 QR IDCLOUDHOS",
      amount: 343_550,
      side: "DB",
      category: "tools",
      note: "IDCloud #1866940 bearbudget.id",
    },
    {
      txnDate: "2026-10-20",
      description:
        "TRSF E-BANKING DB 2010/FTSCY/WS95271 79000.00 Tenis beginner class SUSIANI",
      amount: 79_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-10-21",
      description: "SWITCHING CR DR 200 ELANG SENANG SEJAH /BTNMobile",
      amount: 10_000_000,
      side: "CR",
      category: "transfer",
      note: "interbank from BTN",
    },
    {
      txnDate: "2026-10-21",
      description:
        "TRSF E-BANKING DB 2110/FTSCY/WS95271 1550000.00 Fee MR 21 Oct BIVA CANDRA LUTFI",
      amount: 1_550_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-10-21",
      description:
        "TRSF E-BANKING DB 2110/FTSCY/WS95271 650000.00 Fee MR 21 Oct AGUS SETIAWAN",
      amount: 650_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-10-21",
      description:
        "TRSF E-BANKING DB 2110/FTSCY/WS95271 750000.00 Fee MR 20 Oct mp HERLANGGA WICAKSON",
      amount: 750_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-10-21",
      description:
        "TRSF E-BANKING DB 2110/FTSCY/WS95271 4380000.00 Fee MR 21 oct lead HERLANGGA WICAKSON",
      amount: 4_380_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-10-22",
      description:
        "TRSF E-BANKING DB 2110/FTSCY/WS95271 69000.00 Reimburse kopi AGUS SETIAWAN",
      amount: 69_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-10-23",
      description:
        "TRSF E-BANKING DB 2310/FTSCY/WS95271 2000000.00 Fee Marketing ads and assets DAVID SEBASTIAN CA",
      amount: 2_000_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-10-27",
      description: "TRANSAKSI DEBIT TGL: 27/10 QR IDCLOUDHOS",
      amount: 566_100,
      side: "DB",
      category: "tools",
      note: "IDCloud top-up server (no 249)",
    },
  ];
}

async function bcaBookBalance(asOf: string) {
  const result = await db.execute(sql`
    select (coalesce(sum(jl.debit),0) - coalesce(sum(jl.credit),0))::text as balance
    from journal_lines jl
    join journal_entries je on je.id = jl.journal_entry_id
    join accounts a on a.id = jl.account_id
    where a.code = '1100-99-0113'
      and je.entry_date <= ${asOf}
  `);
  return Number((result as unknown as { balance: string }[])[0]?.balance ?? 0);
}

async function postMonthlySalaryUpah(
  list: Row[],
  findTxn: (row: Row) => { id: string; description: string },
) {
  const salaryRows = list.filter(
    (r) =>
      r.category === "other" &&
      r.txnDate === "2026-10-01" &&
      r.description.includes("Monthly Salary"),
  );

  for (const row of salaryRows) {
    const who = row.description.includes("AGUS")
      ? "Agus"
      : row.description.includes("MIRZA")
        ? "Mirza"
        : "Staff";
    const ref = `UPAH-2026-10-01-${row.amount}`;
    const existing = await db.execute(sql`
      select id::text from journal_entries where ref_number = ${ref} limit 1
    `);
    if ((existing as unknown as { id: string }[]).length > 0) {
      console.log(`Salary upah already exists: ${ref}`);
      continue;
    }

    if (!APPLY) {
      console.log(
        `DRY-RUN would post Dr upah / Cr BCA ${idr(row.amount)} (${ref} ${who})`,
      );
      continue;
    }

    const txn = findTxn(row);
    await createBalancedJournal({
      entryDate: row.txnDate,
      refNumber: ref,
      memo: `Upah bulanan ${who} (gaji Sep cair 1 Okt) — ${row.description.slice(0, 70)}`,
      sourceType: "bank_txn",
      sourceId: txn.id,
      createdBy: SYSTEM_ACTOR_ID,
      lines: [
        { accountCode: "5100-99-0115", debit: row.amount, credit: 0 },
        { accountCode: "1100-99-0113", debit: 0, credit: row.amount },
      ],
    });
    console.log(`Posted ${ref} ${idr(row.amount)}`);
  }
}

async function main() {
  console.log(APPLY ? "APPLY mode" : "DRY-RUN (pass --apply to write)");

  const list = rows();
  console.log(`BCA Oct rows: ${list.length}`);

  const cr = list.filter((r) => r.side === "CR").reduce((s, r) => s + r.amount, 0);
  const dbAmt = list
    .filter((r) => r.side === "DB")
    .reduce((s, r) => s + r.amount, 0);
  console.log(`Sum CR ${idr(cr)} (stmt 20.750.000)`);
  console.log(`Sum DB ${idr(dbAmt)} (stmt 27.518.950)`);

  const balSep = await bcaBookBalance("2026-09-30");
  console.log(
    `Net move ${idr(cr - dbAmt)} → expected close ~${idr(balSep + cr - dbAmt)} (stmt 176.486,86)`,
  );

  const bca = await db.query.bankAccounts.findFirst({
    where: eq(bankAccounts.code, "BCA"),
  });
  if (!bca) throw new Error("BCA missing");

  if (!APPLY) {
    for (const r of list) {
      console.log(
        `  ${r.txnDate} ${r.side} ${idr(r.amount)} → ${r.category}${r.note ? ` (${r.note})` : ""}`,
      );
    }
    await postMonthlySalaryUpah(list, () => ({
      id: "00000000-0000-4000-8000-000000000000",
      description: "",
    }));
    console.log(`BCA book thru Sep 30: ${idr(balSep)}`);
    process.exit(0);
  }

  let imported = 0;
  let skippedDuplicates = 0;
  for (const row of list) {
    const externalKey = `${bca.id}|${row.txnDate}|${row.side}|${row.amount}|${row.description.slice(0, 80)}`;
    try {
      await db.insert(bankTransactions).values({
        bankAccountId: bca.id,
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

  const txns = await db
    .select()
    .from(bankTransactions)
    .where(
      and(
        eq(bankTransactions.bankAccountId, bca.id),
        gte(bankTransactions.txnDate, "2026-10-01"),
        lte(bankTransactions.txnDate, "2026-10-31"),
      ),
    );

  function findTxn(row: Row) {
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
      `Txn not found uniquely: ${row.txnDate} ${row.side} ${row.amount} ${row.description.slice(0, 40)}`,
    );
  }

  console.log("\nCategorize…");
  for (const row of list) {
    const txn = findTxn(row);
    if (txn.category === row.category) {
      if (row.category === "other" || row.category === "transfer") {
        console.log(`  skip ${row.category} ${row.txnDate} ${idr(row.amount)}`);
        continue;
      }
      const journals = await db.execute(sql`
        select id::text from journal_entries
        where source_type = 'bank_txn' and source_id = ${txn.id}
        limit 1
      `);
      if ((journals as unknown as { id: string }[]).length > 0) {
        console.log(`  already ${row.category} ${row.txnDate} ${idr(row.amount)}`);
        continue;
      }
      await db
        .update(bankTransactions)
        .set({ category: "uncategorized" })
        .where(eq(bankTransactions.id, txn.id));
    }

    const result = await categorizeBankTransaction({
      id: txn.id,
      category: row.category,
      actorId: SYSTEM_ACTOR_ID,
    });
    if (result.warning) console.warn("   warning:", result.warning);
    console.log(
      `  ${row.category} ${row.txnDate} ${idr(row.amount)}${row.note ? ` — ${row.note}` : ""}`,
    );
  }

  await postMonthlySalaryUpah(list, findTxn);

  const balOct = await bcaBookBalance("2026-10-31");
  console.log(`\nBCA book thru Sep 30: ${idr(balSep)} (stmt open ~6.945.437)`);
  console.log(`BCA book thru Oct 31: ${idr(balOct)} (stmt close ~176.487)`);

  const unc = await db.execute(sql`
    select count(*)::int as n from bank_transactions bt
    join bank_accounts ba on ba.id = bt.bank_account_id
    where ba.code = 'BCA' and bt.txn_date between '2026-10-01' and '2026-10-31'
      and bt.category = 'uncategorized'
  `);
  console.log("UNCATEGORIZED", JSON.stringify(unc));

  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
