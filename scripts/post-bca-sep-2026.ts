/**
 * Post BCA Sep 2026.
 *
 *   npx tsx --env-file=.env.local scripts/post-bca-sep-2026.ts
 *   npx tsx --env-file=.env.local scripts/post-bca-sep-2026.ts --apply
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

/** Canonical Sep 2026 BCA mutasi (rounded IDR). Stmt CR 29.475.000 / DB 24.207.939. */
function rows(): Row[] {
  return [
    {
      txnDate: "2026-09-01",
      description:
        "TRSF E-BANKING DB 0109/FTSCY/WS95271 769761.00 Id cloud inv 18421 CLOUD HOSTING INDO",
      amount: 769_761,
      side: "DB",
      category: "tools",
      note: "IDCloud #1842135 ateliernark domain/hosting",
    },
    {
      txnDate: "2026-09-02",
      description:
        "TRSF E-BANKING DB 0109/FTSCY/WS95271 66000.00 Reimburse kopi agus AGUS SETIAWAN",
      amount: 66_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-03",
      description: "BIAYA ADM",
      amount: 14_000,
      side: "DB",
      category: "fee",
    },
    {
      txnDate: "2026-09-04",
      description:
        "TRSF E-BANKING DB 0409/FTSCY/WS95271 562577.00 Mutasi upwork elang HERLANGGA WICAKSON",
      amount: 562_577,
      side: "DB",
      category: "external_loan",
      note: "pencairan Upwork Herlangga via Xerv (bukan hutang)",
    },
    {
      txnDate: "2026-09-04",
      description:
        "TRSF E-BANKING DB 0409/FTSCY/WS95271 100000.00 RECLUB - Elang - Sep 4 - RACE TO 4 A NADYA DIAN PUSPITA",
      amount: 100_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-09-05",
      description:
        "TRSF E-BANKING DB 0509/FTSCY/WS95271 110000.00 RECLUB - Elang - Sep 5 - KBP PEEPS P MUHAMMAD FIRZA PAH",
      amount: 110_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-09-07",
      description:
        "TRSF E-BANKING CR 0709/FTSCY/WS95271 1250000.00 Vijay bayar hutang HERLANGGA WICAKSON",
      amount: 1_250_000,
      side: "CR",
      category: "staff_loan",
      note: "Vijay bayar → potong piutang Herlangga",
    },
    {
      txnDate: "2026-09-07",
      description: "TRANSAKSI DEBIT TGL: 07/09 QR Shopee Ind",
      amount: 760_700,
      side: "DB",
      category: "tools",
    },
    {
      txnDate: "2026-09-07",
      description: "BI-FAST CR BIF TRANSFER DR 200 ELANG SENANG SEJAH",
      amount: 10_000_000,
      side: "CR",
      category: "transfer",
      note: "interbank from BTN",
    },
    {
      txnDate: "2026-09-07",
      description:
        "TRSF E-BANKING DB 0709/FTSCY/WS95271 350000.00 Fee MR 7 sept BIVA CANDRA LUTFI",
      amount: 350_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-09-07",
      description:
        "TRSF E-BANKING DB 0709/FTSCY/WS95271 100000.00 Fee MR 7 sept AGUS SETIAWAN",
      amount: 100_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-09-07",
      description:
        "TRSF E-BANKING DB 0709/FTSCY/WS95271 812500.00 Fee MR 7 sept MIRZA ADITYA DELIA",
      amount: 812_500,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-09-07",
      description:
        "TRSF E-BANKING DB 0709/FTSCY/WS95271 650000.00 Fee MR 7 sept (checker) HERLANGGA WICAKSON",
      amount: 650_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-09-07",
      description:
        "TRSF E-BANKING DB 0709/FTSCY/WS95271 3415050.00 Fee MR 7 sept HERLANGGA WICAKSON",
      amount: 3_415_050,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-09-08",
      description:
        "TRSF E-BANKING DB 0809/FTSCY/WS95271 100000.00 Fee Perbawa PERBAWA RIZKY SYAR",
      amount: 100_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-09-08",
      description:
        "TRSF E-BANKING CR 0809/FTSCY/WS95271 1000000.00 Vijay bayar hutang HERLANGGA WICAKSON",
      amount: 1_000_000,
      side: "CR",
      category: "staff_loan",
      note: "Vijay bayar → potong piutang Herlangga",
    },
    {
      txnDate: "2026-09-09",
      description:
        "TRSF E-BANKING DB 0909/FTSCY/WS95271 120000.00 RECLUB - Elang - Sep 9 - 1C2H5P MUHAMMAD FIRZA PAH",
      amount: 120_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-09-10",
      description: "TRANSAKSI DEBIT TGL: 09/09 QR SOKAI",
      amount: 18_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-11",
      description:
        "TRSF E-BANKING DB 1009/FTSCY/WS95271 61000.00 Reimburse kopi AGUS SETIAWAN",
      amount: 61_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-11",
      description: "TRANSAKSI DEBIT TGL: 11/09 QR Runchise C",
      amount: 119_600,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-12",
      description:
        "TRSF E-BANKING DB 1109/FTSCY/WS95271 100000.00 RECLUB - Elang - Sep 11 - RACE TO 4 NADYA DIAN PUSPITA",
      amount: 100_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-09-13",
      description: "TRANSAKSI DEBIT TGL: 13/09 QR Pasti Suka",
      amount: 59_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-13",
      description: "TRANSAKSI DEBIT TGL: 13/09 QR Padel Main",
      amount: 5_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-09-13",
      description:
        "TRSF E-BANKING DB 1309/FTSCY/WS95271 50000.00 Padel oki PUSTIKA MAYANGSARI",
      amount: 50_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-09-15",
      description: "TRANSAKSI DEBIT TGL: 14/09 QR ISELLER",
      amount: 28_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-15",
      description: "TRANSAKSI DEBIT TGL: 15/09 QR Pecel Lele",
      amount: 29_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-15",
      description: "TRANSAKSI DEBIT TGL: 15/09 QR Find ur Sp",
      amount: 65_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-16",
      description: "TRANSAKSI DEBIT TGL: 16/09 QR FMI BELLAG",
      amount: 19_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-17",
      description: "TRANSAKSI DEBIT TGL: 17/09 QR sinang sna",
      amount: 15_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-17",
      description: "TRANSAKSI DEBIT TGL: 17/09 QR Dirga tahu",
      amount: 10_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-17",
      description:
        "TRSF E-BANKING DB 1709/FTSCY/WS95271 2500000.00 Web design payment 2609001 MUHAMAD FACHRY NUR",
      amount: 2_500_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-09-18",
      description:
        "TRSF E-BANKING DB 1809/FTSCY/WS95271 32000.00 Reimburse kopi AGUS SETIAWAN",
      amount: 32_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-18",
      description: "TRANSAKSI DEBIT TGL: 18/09 QR IDCLOUDHOS",
      amount: 294_150,
      side: "DB",
      category: "tools",
      note: "IDCloud top-up server (no 249)",
    },
    {
      txnDate: "2026-09-18",
      description: "TRANSAKSI DEBIT TGL: 18/09 QR FAMILYMART",
      amount: 16_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-18",
      description:
        "TRSF E-BANKING DB 1809/FTSCY/WS95271 150000.00 reimbursement HERLANGGA WICAKSON",
      amount: 150_000,
      side: "DB",
      category: "meals",
      note: "reimbursement Herlangga (unspecified)",
    },
    {
      txnDate: "2026-09-20",
      description: "TRANSAKSI DEBIT TGL: 20/09 QR Runchise C",
      amount: 27_600,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-20",
      description: "TRANSAKSI DEBIT TGL: 20/09 QR Runchise C (2)",
      amount: 59_800,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-20",
      description:
        "TRSF E-BANKING DB 2009/FTSCY/WS95271 75000.00 RECLUB - Elang - Sep 20 - 75K (2C2H1 REGY RANGGA ALAMSY",
      amount: 75_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-09-20",
      description: "BI-FAST CR BIF TRANSFER DR 200 ELANG SENANG SEJAH",
      amount: 10_000_000,
      side: "CR",
      category: "transfer",
      note: "interbank from BTN",
    },
    {
      txnDate: "2026-09-20",
      description:
        "TRSF E-BANKING DB 2009/FTSCY/WS95271 2000000.00 Fee MR 20 Sep BIVA CANDRA LUTFI",
      amount: 2_000_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-09-20",
      description:
        "TRSF E-BANKING DB 2009/FTSCY/WS95271 450000.00 Fee MR 20 Sep AGUS SETIAWAN",
      amount: 450_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-09-20",
      description:
        "TRSF E-BANKING DB 2009/FTSCY/WS95271 850000.00 Fee MR 20 Sep MIRZA ADITYA DELIA",
      amount: 850_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-09-20",
      description:
        "TRSF E-BANKING DB 2009/FTSCY/WS95271 950000.00 Fee MR 20 Sep HERLANGGA WICAKSON",
      amount: 950_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-09-20",
      description:
        "TRSF E-BANKING DB 2009/FTSCY/WS95271 5950000.00 Fee MR 20 Sep Lead HERLANGGA WICAKSON",
      amount: 5_950_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-09-20",
      description:
        "TRSF E-BANKING DB 2009/FTSCY/WS95271 150000.00 Fee MR 20 Sep devops MIRZA ADITYA DELIA",
      amount: 150_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-09-21",
      description:
        "TRSF E-BANKING CR 2009/FTSCY/WS95271 225000.00 MIRZA ADITYA DELIA",
      amount: 225_000,
      side: "CR",
      category: "other",
      note: "fee Mirza koreksi/return utk invoice Miliki ~Sep 10; manual Cr cogs",
    },
    {
      txnDate: "2026-09-23",
      description: "TRANSAKSI DEBIT TGL: 23/09 QR FMI BELLAG",
      amount: 20_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-23",
      description: "TRANSAKSI DEBIT TGL: 23/09 QR sinang sna",
      amount: 11_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-23",
      description: "TRANSAKSI DEBIT TGL: 23/09 QR SOKAI",
      amount: 18_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-24",
      description:
        "TRSF E-BANKING DB 2309/FTSCY/WS95271 80000.00 RECLUB - Elang - Sep 23 - 2C2H12P MUHAMMAD FIRZA PAH",
      amount: 80_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-09-24",
      description: "TRANSAKSI DEBIT TGL: 24/09 QR IDCLOUDHOS",
      amount: 149_000,
      side: "DB",
      category: "tools",
      note: "IDCloud top-up server (no 249)",
    },
    {
      txnDate: "2026-09-24",
      description: "TRANSAKSI DEBIT TGL: 24/09 QR IDCLOUDHOS (2)",
      amount: 9_900,
      side: "DB",
      category: "tools",
      note: "IDCloud top-up server (no 249)",
    },
    {
      txnDate: "2026-09-24",
      description: "TRANSAKSI DEBIT TGL: 24/09 QR IF - IKEA",
      amount: 55_800,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-24",
      description: "TRANSAKSI DEBIT TGL: 24/09 QR IDCLOUDHOS (3)",
      amount: 9_900,
      side: "DB",
      category: "tools",
      note: "IDCloud top-up server (no 249)",
    },
    {
      txnDate: "2026-09-25",
      description: "TRANSAKSI DEBIT TGL: 25/09 QR Runchise C",
      amount: 27_600,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-26",
      description:
        "TRSF E-BANKING DB 2609/FTSCY/WS95271 100000.00 RECLUB - Elang - Sep 25 - RACE TO 4 NADYA DIAN PUSPITA",
      amount: 100_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-09-26",
      description: "TRANSAKSI DEBIT TGL: 26/09 QR WEST COURT",
      amount: 30_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-27",
      description: "TRANSAKSI DEBIT TGL: 27/09 QR DJI 23 PAS",
      amount: 1_188_001,
      side: "DB",
      category: "tools",
    },
    {
      txnDate: "2026-09-28",
      description: "TRANSAKSI DEBIT TGL: 28/09 QR SBUX LOTTE",
      amount: 59_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-28",
      description: "TRANSAKSI DEBIT TGL: 28/09 QR DOIT",
      amount: 149_000,
      side: "DB",
      category: "tools",
      note: "payment gateway testing",
    },
    {
      txnDate: "2026-09-29",
      description: "TRANSAKSI DEBIT TGL: 28/09 QR DOIT (2)",
      amount: 149_000,
      side: "DB",
      category: "tools",
      note: "payment gateway testing",
    },
    {
      txnDate: "2026-09-30",
      description: "TRANSAKSI DEBIT TGL: 30/09 QR DOIT",
      amount: 19_000,
      side: "DB",
      category: "tools",
      note: "payment gateway testing",
    },
    {
      txnDate: "2026-09-30",
      description: "BI-FAST CR BIF TRANSFER DR 200 ELANG SENANG SEJAH",
      amount: 7_000_000,
      side: "CR",
      category: "transfer",
      note: "interbank from BTN",
    },
    {
      txnDate: "2026-09-30",
      description: "TRANSAKSI DEBIT TGL: 30/09 QR FMI BELLAG",
      amount: 19_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-09-30",
      description:
        "TRSF E-BANKING DB 3009/FTSCY/WS95271 100000.00 Ganti rugi waktu MUHAMMAD FIRZA PAH",
      amount: 100_000,
      side: "DB",
      category: "promo",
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

async function postMirzaFeeReturn(
  findTxn: (row: Row) => { id: string; description: string },
  list: Row[],
) {
  const row = list.find(
    (r) =>
      r.txnDate === "2026-09-21" &&
      r.side === "CR" &&
      r.amount === 225_000 &&
      r.category === "other",
  );
  if (!row) return;

  const ref = "MR-FEE-RETURN-2026-09-21-MIRZA-225000";
  const existing = await db.execute(sql`
    select id::text from journal_entries where ref_number = ${ref} limit 1
  `);
  if ((existing as unknown as { id: string }[]).length > 0) {
    console.log(`Mirza fee return already exists: ${ref}`);
    return;
  }

  if (!APPLY) {
    console.log(
      `DRY-RUN would post Dr BCA / Cr cogs ${idr(225_000)} (${ref})`,
    );
    return;
  }

  const txn = findTxn(row);
  await createBalancedJournal({
    entryDate: row.txnDate,
    refNumber: ref,
    memo: "Koreksi/return fee Mirza terkait invoice Miliki ~Sep 10 (INV/05092026)",
    sourceType: "bank_txn",
    sourceId: txn.id,
    createdBy: SYSTEM_ACTOR_ID,
    lines: [
      { accountCode: "1100-99-0113", debit: 225_000, credit: 0 },
      { accountCode: "5100-99-0112", debit: 0, credit: 225_000 },
    ],
  });
  console.log(`Posted ${ref} ${idr(225_000)}`);
}

async function main() {
  console.log(APPLY ? "APPLY mode" : "DRY-RUN (pass --apply to write)");

  const list = rows();
  console.log(`BCA Sep rows: ${list.length}`);

  const cr = list.filter((r) => r.side === "CR").reduce((s, r) => s + r.amount, 0);
  const dbAmt = list
    .filter((r) => r.side === "DB")
    .reduce((s, r) => s + r.amount, 0);
  console.log(`Sum CR ${idr(cr)} (stmt 29.475.000)`);
  console.log(`Sum DB ${idr(dbAmt)} (stmt 24.207.939)`);

  const balAug = await bcaBookBalance("2026-08-31");
  console.log(
    `Net move ${idr(cr - dbAmt)} → expected close ~${idr(balAug + cr - dbAmt)} (stmt 6.945.436,86)`,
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
    await postMirzaFeeReturn(() => ({ id: "", description: "" }), list);
    console.log(`BCA book thru Aug 31: ${idr(balAug)}`);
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
        gte(bankTransactions.txnDate, "2026-09-01"),
        lte(bankTransactions.txnDate, "2026-09-30"),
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

  await postMirzaFeeReturn(findTxn, list);

  const balSep = await bcaBookBalance("2026-09-30");
  console.log(`\nBCA book thru Aug 31: ${idr(balAug)} (stmt open ~1.678.376)`);
  console.log(`BCA book thru Sep 30: ${idr(balSep)} (stmt close ~6.945.437)`);

  const unc = await db.execute(sql`
    select count(*)::int as n from bank_transactions bt
    join bank_accounts ba on ba.id = bt.bank_account_id
    where ba.code = 'BCA' and bt.txn_date between '2026-09-01' and '2026-09-30'
      and bt.category = 'uncategorized'
  `);
  console.log("UNCATEGORIZED", JSON.stringify(unc));

  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
