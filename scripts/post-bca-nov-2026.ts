/**
 * Post BCA Nov 2026.
 * Sharing profit → other + manual Dr Laba Ditahan / Cr BCA.
 *
 *   npx tsx --env-file=.env.local scripts/post-bca-nov-2026.ts
 *   npx tsx --env-file=.env.local scripts/post-bca-nov-2026.ts --apply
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

/** Canonical Nov 2026 BCA mutasi. Stmt CR 28.000.000 / DB 25.314.599. */
function rows(): Row[] {
  return [
    {
      txnDate: "2026-11-01",
      description: "BI-FAST CR BIF TRANSFER DR 200 ELANG SENANG SEJAH",
      amount: 7_000_000,
      side: "CR",
      category: "transfer",
      note: "interbank from BTN",
    },
    {
      txnDate: "2026-11-01",
      description:
        "TRSF E-BANKING DB 0111/FTSCY/WS95271 600000.00 Monthly salary AGUS SETIAWAN",
      amount: 600_000,
      side: "DB",
      category: "other",
      note: "gaji Okt cair 1 Nov; + UPAH manual",
    },
    {
      txnDate: "2026-11-01",
      description:
        "TRSF E-BANKING DB 0111/FTSCY/WS95271 300000.00 Monthly salary MIRZA ADITYA DELIA",
      amount: 300_000,
      side: "DB",
      category: "other",
      note: "gaji Okt cair 1 Nov; + UPAH manual",
    },
    {
      txnDate: "2026-11-02",
      description: "TRANSAKSI DEBIT TGL: 02/11 QR Meta Platf",
      amount: 1_500_000,
      side: "DB",
      category: "promo",
      note: "Meta ads",
    },
    {
      txnDate: "2026-11-02",
      description: "BIAYA ADM",
      amount: 14_000,
      side: "DB",
      category: "fee",
    },
    {
      txnDate: "2026-11-03",
      description:
        "TRSF E-BANKING DB 0311/FTSCY/WS95271 1950000.00 Fee MR MP 5 nov HERLANGGA WICAKSON",
      amount: 1_950_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-11-06",
      description:
        "TRSF E-BANKING DB 0611/FTSCY/WS95271 125000.00 Padel parahadel RICO SEPTIAN",
      amount: 125_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-11-07",
      description: "TRANSAKSI DEBIT TGL: 06/11 QR ALFAMART R",
      amount: 6_500,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-11-07",
      description: "BI-FAST CR BIF TRANSFER DR 200 ELANG SENANG SEJAH",
      amount: 10_000_000,
      side: "CR",
      category: "transfer",
      note: "interbank from BTN (posted bank date 7 Nov)",
    },
    {
      txnDate: "2026-11-07",
      description:
        "TRSF E-BANKING DB 0611/FTSCY/WS95271 2475000.00 Fee MR 5 Nov BIVA CANDRA LUTFI",
      amount: 2_475_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-11-07",
      description:
        "TRSF E-BANKING DB 0611/FTSCY/WS95271 410000.00 Fee MR 5 Nov AGUS SETIAWAN",
      amount: 410_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-11-07",
      description:
        "TRSF E-BANKING DB 0611/FTSCY/WS95271 7000000.00 Fee MR lead HERLANGGA WICAKSON",
      amount: 7_000_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-11-07",
      description:
        "TRSF E-BANKING DB 0611/FTSCY/WS95271 150000.00 Bonus BIVA CANDRA LUTFI",
      amount: 150_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-11-10",
      description: "TRANSAKSI DEBIT TGL: 09/11 QR IDCLOUDHOS",
      amount: 233_100,
      side: "DB",
      category: "tools",
      note: "IDCloud #1874084 saidloop.com",
    },
    {
      txnDate: "2026-11-10",
      description:
        "TRSF E-BANKING DB 1011/FTSCY/WS95271 148000.00 Reimburse pizza HERLANGGA WICAKSON",
      amount: 148_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-11-13",
      description:
        "TRSF E-BANKING DB 1211/FTSCY/WS95271 65000.00 Produksi vijay sample VIJAY WIJAYA",
      amount: 65_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-11-13",
      description:
        "TRSF E-BANKING DB 1311/FTSCY/WS95271 1000000.00 Marketing kit sticker RIZA MUBAROQ",
      amount: 1_000_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-11-14",
      description: "TRANSAKSI DEBIT TGL: 14/11 QR WEST COURT",
      amount: 145_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-11-14",
      description: "TRANSAKSI DEBIT TGL: 14/11 QR WEST COURT (2)",
      amount: 370_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-11-15",
      description: "TRANSAKSI DEBIT TGL: 14/11 QR TENNIS4FUN",
      amount: 79_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-11-15",
      description: "TRANSAKSI DEBIT TGL: 15/11 QR Decathlon",
      amount: 479_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-11-18",
      description: "TRANSAKSI DEBIT TGL: 17/11 QR ISELLER",
      amount: 14_999,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-11-18",
      description:
        "TRSF E-BANKING DB 1711/FTSCY/WS95271 48000.00 Reimburse kopi AGUS SETIAWAN",
      amount: 48_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-11-21",
      description: "BI-FAST CR BIF TRANSFER DR 200 ELANG SENANG SEJAH",
      amount: 5_000_000,
      side: "CR",
      category: "transfer",
      note: "interbank from BTN",
    },
    {
      txnDate: "2026-11-21",
      description:
        "TRSF E-BANKING DB 2111/FTSCY/WS95271 550000.00 Fee MR 20 Nov BIVA CANDRA LUTFI",
      amount: 550_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-11-21",
      description:
        "TRSF E-BANKING DB 2111/FTSCY/WS95271 100000.00 Fee MR 20 Nov KITBERT",
      amount: 100_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-11-21",
      description:
        "TRSF E-BANKING DB 2111/FTSCY/WS95271 250000.00 Fee MR 20 Nov HERLANGGA WICAKSON",
      amount: 250_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-11-21",
      description:
        "TRSF E-BANKING DB 2111/FTSCY/WS95271 1700000.00 Fee MR 20 Nov Lead HERLANGGA WICAKSON",
      amount: 1_700_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-11-21",
      description:
        "TRSF E-BANKING DB 2111/FTSCY/WS95271 500000.00 Fee TDE HERLANGGA WICAKSON",
      amount: 500_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-11-24",
      description:
        "TRSF E-BANKING DB 2311/FTSCY/WS95271 48000.00 Reimburse kopi AGUS SETIAWAN",
      amount: 48_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-11-24",
      description: "BI-FAST CR BIF TRANSFER DR 200 ELANG SENANG SEJAH",
      amount: 6_000_000,
      side: "CR",
      category: "transfer",
      note: "interbank from BTN",
    },
    {
      txnDate: "2026-11-24",
      description:
        "TRSF E-BANKING DB 2411/FTSCY/WS95271 250000.00 Sharing profit xerv 2026 AGUS SETIAWAN",
      amount: 250_000,
      side: "DB",
      category: "other",
      note: "bagi hasil → Dr Laba Ditahan",
    },
    {
      txnDate: "2026-11-24",
      description:
        "TRSF E-BANKING DB 2411/FTSCY/WS95271 750000.00 Sharing profit xerv 2026 MIRZA ADITYA DELIA",
      amount: 750_000,
      side: "DB",
      category: "other",
      note: "bagi hasil → Dr Laba Ditahan",
    },
    {
      txnDate: "2026-11-24",
      description:
        "TRSF E-BANKING DB 2411/FTSCY/WS95271 2500000.00 Sharing profit xerv 2026 HERLANGGA WICAKSON",
      amount: 2_500_000,
      side: "DB",
      category: "other",
      note: "bagi hasil → Dr Laba Ditahan",
    },
    {
      txnDate: "2026-11-24",
      description: "TRANSAKSI DEBIT TGL: 24/11 QR IDCLOUDHOS",
      amount: 1_554_000,
      side: "DB",
      category: "tools",
      note: "IDCloud #1875575 dassein.design",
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
      r.txnDate === "2026-11-01" &&
      r.description.toLowerCase().includes("monthly salary"),
  );

  for (const row of salaryRows) {
    const who = row.description.includes("AGUS")
      ? "Agus"
      : row.description.includes("MIRZA")
        ? "Mirza"
        : "Staff";
    const ref = `UPAH-2026-11-01-${row.amount}`;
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
      memo: `Upah bulanan ${who} (gaji Okt cair 1 Nov) — ${row.description.slice(0, 70)}`,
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

async function postSharingProfit(
  list: Row[],
  findTxn: (row: Row) => { id: string; description: string },
) {
  const profitRows = list.filter(
    (r) =>
      r.category === "other" &&
      r.description.includes("Sharing profit"),
  );

  for (const row of profitRows) {
    const who = row.description.includes("AGUS")
      ? "Agus"
      : row.description.includes("MIRZA")
        ? "Mirza"
        : row.description.includes("HERLANGGA")
          ? "Herlangga"
          : "Staff";
    const ref = `BAGI-HASIL-2026-11-24-${who.toUpperCase()}-${row.amount}`;
    const existing = await db.execute(sql`
      select id::text from journal_entries where ref_number = ${ref} limit 1
    `);
    if ((existing as unknown as { id: string }[]).length > 0) {
      console.log(`Sharing profit already exists: ${ref}`);
      continue;
    }

    if (!APPLY) {
      console.log(
        `DRY-RUN would post Dr Laba Ditahan / Cr BCA ${idr(row.amount)} (${ref})`,
      );
      continue;
    }

    const txn = findTxn(row);
    await createBalancedJournal({
      entryDate: row.txnDate,
      refNumber: ref,
      memo: `Bagi hasil usaha XERV 2026 — ${who}`,
      sourceType: "bank_txn",
      sourceId: txn.id,
      createdBy: SYSTEM_ACTOR_ID,
      lines: [
        { accountCode: "3100-99-0220", debit: row.amount, credit: 0 },
        { accountCode: "1100-99-0113", debit: 0, credit: row.amount },
      ],
    });
    console.log(`Posted ${ref} ${idr(row.amount)}`);
  }
}

async function main() {
  console.log(APPLY ? "APPLY mode" : "DRY-RUN (pass --apply to write)");

  const list = rows();
  console.log(`BCA Nov rows: ${list.length}`);

  const cr = list.filter((r) => r.side === "CR").reduce((s, r) => s + r.amount, 0);
  const dbAmt = list
    .filter((r) => r.side === "DB")
    .reduce((s, r) => s + r.amount, 0);
  console.log(`Sum CR ${idr(cr)} (stmt 28.000.000)`);
  console.log(`Sum DB ${idr(dbAmt)} (stmt 25.314.599)`);

  const balOct = await bcaBookBalance("2026-10-31");
  console.log(
    `Net move ${idr(cr - dbAmt)} → expected close ~${idr(balOct + cr - dbAmt)} (stmt 2.861.887,86)`,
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
    await postSharingProfit(list, () => ({
      id: "00000000-0000-4000-8000-000000000000",
      description: "",
    }));
    console.log(`BCA book thru Oct 31: ${idr(balOct)}`);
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
        gte(bankTransactions.txnDate, "2026-11-01"),
        lte(bankTransactions.txnDate, "2026-11-30"),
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
  await postSharingProfit(list, findTxn);

  const balNov = await bcaBookBalance("2026-11-30");
  console.log(`\nBCA book thru Oct 31: ${idr(balOct)} (stmt open ~176.487)`);
  console.log(`BCA book thru Nov 30: ${idr(balNov)} (stmt close ~2.861.888)`);

  const unc = await db.execute(sql`
    select count(*)::int as n from bank_transactions bt
    join bank_accounts ba on ba.id = bt.bank_account_id
    where ba.code = 'BCA' and bt.txn_date between '2026-11-01' and '2026-11-30'
      and bt.category = 'uncategorized'
  `);
  console.log("UNCATEGORIZED", JSON.stringify(unc));

  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
