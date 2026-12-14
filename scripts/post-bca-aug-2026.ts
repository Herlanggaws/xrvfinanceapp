/**
 * Post BCA Aug 2026 + fix BTN Aug 17 sepatu tools→staff_loan
 * + manual journal Fee MR Herlangga potong piutang Rp 2.356.000.
 *
 *   npx tsx --env-file=.env.local scripts/post-bca-aug-2026.ts
 *   npx tsx --env-file=.env.local scripts/post-bca-aug-2026.ts --apply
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

/** Canonical Aug 2026 BCA mutasi (rounded IDR). */
function rows(): Row[] {
  return [
    {
      txnDate: "2026-08-03",
      description: "BIAYA ADM",
      amount: 14_000,
      side: "DB",
      category: "fee",
    },
    {
      txnDate: "2026-08-04",
      description:
        "TRSF E-BANKING DB 0408/FTSCY/WS95271 145000.00 ACHMAD NAOVAN SAND (padel)",
      amount: 145_000,
      side: "DB",
      category: "promo",
      note: "padel",
    },
    {
      txnDate: "2026-08-04",
      description:
        "TRSF E-BANKING DB 0408/FTSCY/WS95271 50000.00 Reimburse Coffee AGUS SETIAWAN",
      amount: 50_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-08-04",
      description:
        "TRSF E-BANKING DB 0408/FTFVA/WS95271 70001/GOPAY TOPUP 087821084158",
      amount: 356_200,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-08-04",
      description: "TRANSAKSI DEBIT TGL: 04/08 QR PAPS COURT",
      amount: 28_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-08-05",
      description:
        "TRSF E-BANKING DB 0508/FTFVA/WS95271 39358/OVO 087821084158",
      amount: 200_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-08-05",
      description:
        "TRSF E-BANKING DB 0508/FTSCY/WS95271 84000.00 Padel GRAHADEA KUSUF",
      amount: 84_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-08-05",
      description: "BI-FAST CR BIF TRANSFER DR 200 ELANG SENANG SEJAH",
      amount: 12_000_000,
      side: "CR",
      category: "transfer",
      note: "interbank from BTN (BTN side already journaled)",
    },
    {
      txnDate: "2026-08-05",
      description:
        "TRSF E-BANKING DB 0508/FTSCY/WS95271 1115000.00 MR - fee BIVA CANDRA LUTFI",
      amount: 1_115_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-08-05",
      description:
        "TRSF E-BANKING DB 0508/FTSCY/WS95271 500000.00 MR - Fee KITBERT",
      amount: 500_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-08-05",
      description:
        "TRSF E-BANKING DB 0508/FTSCY/WS95271 1600000.00 MR - Fee AGUS SETIAWAN",
      amount: 1_600_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-08-05",
      description:
        "TRSF E-BANKING DB 0508/FTSCY/WS95271 1125000.00 MR - Fee MIRZA ADITYA DELIA",
      amount: 1_125_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-08-05",
      description:
        "TRSF E-BANKING DB 0508/FTSCY/WS95271 5144000.00 Fee MR INV/10082026 net after potong piutang HERLANGGA WICAKSON",
      amount: 5_144_000,
      side: "DB",
      category: "cogs",
      note: "cash portion; + manual potong piutang 2.356.000",
    },
    {
      txnDate: "2026-08-06",
      description: "TRANSAKSI DEBIT TGL: 06/08 QR PT Akal Im (course)",
      amount: 200_990,
      side: "DB",
      category: "tools",
    },
    {
      txnDate: "2026-08-06",
      description: "TRANSAKSI DEBIT TGL: 06/08 QR Mayar (course)",
      amount: 280_000,
      side: "DB",
      category: "tools",
    },
    {
      txnDate: "2026-08-07",
      description:
        "TRSF E-BANKING DB 0708/FTSCY/WS95271 125000.00 RECLUB - Elang - Aug 7 - 1C2H MEN ACHMAD NAOVAN SAND",
      amount: 125_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-08-08",
      description:
        "TRSF E-BANKING DB 0808/FTSCY/WS95271 72150.00 reimburse MIRZA ADITYA DELIA",
      amount: 72_150,
      side: "DB",
      category: "tools",
    },
    {
      txnDate: "2026-08-09",
      description: "TRANSAKSI DEBIT TGL: 09/08 QR WEST COURT",
      amount: 35_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-08-10",
      description: "TRANSAKSI DEBIT TGL: 10/08 QR TWO CENTS.",
      amount: 48_510,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-08-11",
      description: "TRANSAKSI DEBIT TGL: 11/08 QR BUMI PANCA",
      amount: 34_980,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-08-11",
      description:
        "TRSF E-BANKING DB 1108/FTSCY/WS95271 50000.00 RECLUB - Elang - Aug 11 - Cloudsport ALFIAN PAMUNGKAS S",
      amount: 50_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-08-13",
      description: "TRANSAKSI DEBIT TGL: 13/08 QR IDCloudHos",
      amount: 566_100,
      side: "DB",
      category: "tools",
    },
    {
      txnDate: "2026-08-14",
      description: "TRANSAKSI DEBIT TGL: 14/08 QR KOPI SERU",
      amount: 45_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-08-15",
      description:
        "TRSF E-BANKING DB 1508/FTSCY/WS95271 80000.00 Padel bersama esa ESA FIRMAN HS",
      amount: 80_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-08-15",
      description: "TRANSAKSI DEBIT TGL: 15/08 QR Bakmi GM",
      amount: 196_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-08-15",
      description: "TRANSAKSI DEBIT TGL: 15/08 QR WEST COURT",
      amount: 60_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-08-15",
      description:
        "TRANSAKSI DEBIT TGL: 15/08 QR WEST COURT (pinjam Herlangga — diganti sama hari)",
      amount: 370_000,
      side: "DB",
      category: "staff_loan",
    },
    {
      txnDate: "2026-08-15",
      description:
        "TRSF E-BANKING CR 1508/FTSCY/WS95271 370000.00 Lapang padel HERLANGGA WICAKSON",
      amount: 370_000,
      side: "CR",
      category: "staff_loan",
      note: "pelunasan West Court 370k",
    },
    {
      txnDate: "2026-08-17",
      description:
        "TRSF E-BANKING DB 1708/FTSCY/WS95271 110000.00 RECLUB - Elang - Aug 17 - 2C2H12 MUHAMMAD FIRZA PAH",
      amount: 110_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-08-19",
      description:
        "TRSF E-BANKING DB 1808/FTSCY/WS95271 43000.00 Reimburse kopi AGUS SETIAWAN",
      amount: 43_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-08-19",
      description: "TRANSAKSI DEBIT TGL: 19/08 QR BOBOPOD CR",
      amount: 28_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-08-20",
      description:
        "TRSF E-BANKING DB 2008/FTSCY/WS95271 56700.00 Reimburse kopi AGUS SETIAWAN",
      amount: 56_700,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-08-21",
      description: "BI-FAST CR BIF TRANSFER DR 200 ELANG SENANG SEJAH",
      amount: 17_000_000,
      side: "CR",
      category: "transfer",
      note: "interbank from BTN",
    },
    {
      txnDate: "2026-08-21",
      description:
        "TRSF E-BANKING DB 2108/FTSCY/WS95271 1750000.00 BIVA CANDRA LUTFI",
      amount: 1_750_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-08-21",
      description:
        "TRSF E-BANKING DB 2108/FTSCY/WS95271 1000000.00 Fee MR 20 aug KITBERT",
      amount: 1_000_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-08-21",
      description:
        "TRSF E-BANKING DB 2108/FTSCY/WS95271 1250000.00 Fee MR 20 aug MIRZA ADITYA DELIA",
      amount: 1_250_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-08-21",
      description:
        "TRSF E-BANKING DB 2108/FTSCY/WS95271 1950000.00 Fee MR 20 aug AGUS SETIAWAN",
      amount: 1_950_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-08-21",
      description:
        "TRSF E-BANKING DB 2108/FTSCY/WS95271 9000000.00 Fee MR 20 aug HERLANGGA WICAKSON",
      amount: 9_000_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-08-21",
      description:
        "TRSF E-BANKING CR 2108/FTSCY/WS95271 909040.00 Ganti sepatu HERLANGGA WICAKSON",
      amount: 909_040,
      side: "CR",
      category: "staff_loan",
      note: "pelunasan EDC BTN 17 Agu sepatu",
    },
    {
      txnDate: "2026-08-21",
      description:
        "TRSF E-BANKING DB 2108/FTSCY/WS95271 300000.00 Deployment Fee MR 20 aug MIRZA ADITYA DELIA",
      amount: 300_000,
      side: "DB",
      category: "cogs",
    },
    {
      txnDate: "2026-08-24",
      description:
        "TRSF E-BANKING DB 2408/FTSCY/WS95271 110000.00 Padel Perkedel MUHAMMAD FIRZA PAH",
      amount: 110_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-08-25",
      description:
        "TRSF E-BANKING DB 2408/FTSCY/WS95271 200000.00 Compensation Rally Rank MUHAMMAD FIRZA PAH",
      amount: 200_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-08-28",
      description:
        "TRSF E-BANKING DB 2808/FTSCY/WS95271 100000.00 RECLUB - Elang - Aug 28 - RACE TO 4 NADYA DIAN PUSPITA",
      amount: 100_000,
      side: "DB",
      category: "promo",
    },
    {
      txnDate: "2026-08-28",
      description: "TRANSAKSI DEBIT TGL: 28/08 QR Runchise C",
      amount: 112_700,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-08-29",
      description:
        "TRSF E-BANKING DB 2908/FTFVA/WS95271 39358/OVO 087821084158",
      amount: 100_000,
      side: "DB",
      category: "meals",
    },
    {
      txnDate: "2026-08-30",
      description: "TRANSAKSI DEBIT TGL: 30/08 QR IDCLOUDHOS",
      amount: 72_150,
      side: "DB",
      category: "tools",
    },
    {
      txnDate: "2026-08-31",
      description:
        "TRSF E-BANKING DB 3108/FTSCY/WS95271 600000.00 Monthly Salary AGUS SETIAWAN",
      amount: 600_000,
      side: "DB",
      category: "other",
      note: "no auto-journal; same as Jul",
    },
    {
      txnDate: "2026-08-31",
      description:
        "TRSF E-BANKING DB 3108/FTSCY/WS95271 300000.00 Monthly Salary MIRZA ADITYA DELIA",
      amount: 300_000,
      side: "DB",
      category: "other",
      note: "no auto-journal; same as Jul",
    },
  ];
}

async function bcaBookBalance(asOf: string) {
  const rows = await db.execute(sql`
    select (coalesce(sum(jl.debit),0) - coalesce(sum(jl.credit),0))::text as balance
    from journal_lines jl
    join journal_entries je on je.id = jl.journal_entry_id
    join accounts a on a.id = jl.account_id
    where a.code = '1100-99-0113'
      and je.entry_date <= ${asOf}
  `);
  return Number((rows as unknown as { balance: string }[])[0]?.balance ?? 0);
}

async function fixBtnSepatu() {
  const btn = await db.query.bankAccounts.findFirst({
    where: eq(bankAccounts.code, "BTN"),
  });
  if (!btn) throw new Error("BTN missing");

  const txn = await db.query.bankTransactions.findFirst({
    where: and(
      eq(bankTransactions.bankAccountId, btn.id),
      eq(bankTransactions.txnDate, "2026-08-17"),
      eq(bankTransactions.amount, 909_040),
      eq(bankTransactions.side, "DB"),
    ),
  });
  if (!txn) throw new Error("BTN Aug 17 sepatu txn missing");

  if (txn.category === "staff_loan") {
    console.log("BTN Aug 17 sepatu already staff_loan");
    return;
  }

  if (!APPLY) {
    console.log(
      `DRY-RUN would reclassify BTN Aug 17 ${idr(909_040)} ${txn.category} → staff_loan`,
    );
    return;
  }

  const result = await categorizeBankTransaction({
    id: txn.id,
    category: "staff_loan",
    actorId: SYSTEM_ACTOR_ID,
  });
  if (result.warning) console.warn("  warning:", result.warning);
  console.log("Fixed BTN Aug 17 sepatu → staff_loan");
}

async function postMonthlySalaryUpah(
  list: Row[],
  findTxn: (row: Row) => { id: string; description: string },
) {
  const salaryRows = list.filter(
    (r) =>
      r.category === "other" &&
      r.txnDate === "2026-08-31" &&
      r.description.includes("Monthly Salary"),
  );

  for (const row of salaryRows) {
    const who = row.description.includes("AGUS")
      ? "Agus"
      : row.description.includes("MIRZA")
        ? "Mirza"
        : "Staff";
    const ref = `UPAH-2026-08-31-${row.amount}`;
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
      memo: `Upah bulanan ${who} — ${row.description.slice(0, 80)}`,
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

async function postHerlanggaPotongPiutang() {
  const ref = "MR-FEE-2026-08-10-HERLANGGA-POTONG";
  const existing = await db.execute(sql`
    select id::text from journal_entries where ref_number = ${ref} limit 1
  `);
  if ((existing as unknown as { id: string }[]).length > 0) {
    console.log("Herlangga potong piutang journal already exists");
    return;
  }

  if (!APPLY) {
    console.log(
      `DRY-RUN would post Dr cogs / Cr piutang ${idr(2_356_000)} (${ref})`,
    );
    return;
  }

  await createBalancedJournal({
    entryDate: "2026-08-05",
    refNumber: ref,
    memo: "Fee MR INV/10082026 Herlangga bruto 7.500.000 − cair 5.144.000 = potong piutang 2.356.000",
    sourceType: "manual",
    createdBy: SYSTEM_ACTOR_ID,
    lines: [
      { accountCode: "5100-99-0112", debit: 2_356_000, credit: 0 },
      { accountCode: "1100-99-0131", debit: 0, credit: 2_356_000 },
    ],
  });
  console.log(`Posted ${ref} ${idr(2_356_000)}`);
}

async function main() {
  console.log(APPLY ? "APPLY mode" : "DRY-RUN (pass --apply to write)");

  const list = rows();
  console.log(`BCA Aug rows: ${list.length}`);

  const cr = list.filter((r) => r.side === "CR").reduce((s, r) => s + r.amount, 0);
  const dbAmt = list
    .filter((r) => r.side === "DB")
    .reduce((s, r) => s + r.amount, 0);
  console.log(`Sum CR ${idr(cr)} (stmt 30.279.040)`);
  console.log(`Sum DB ${idr(dbAmt)} (stmt 29.607.480)`);
  console.log(
    `Net move ${idr(cr - dbAmt)} → expected close ~${idr(1_006_813 + cr - dbAmt)} (stmt 1.678.375,86)`,
  );

  await fixBtnSepatu();
  await postHerlanggaPotongPiutang();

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
    console.log(`BCA book thru Jul 31: ${idr(await bcaBookBalance("2026-07-31"))}`);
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
        gte(bankTransactions.txnDate, "2026-08-01"),
        lte(bankTransactions.txnDate, "2026-08-31"),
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

  const balJul = await bcaBookBalance("2026-07-31");
  const balAug = await bcaBookBalance("2026-08-31");
  console.log(`\nBCA book thru Jul 31: ${idr(balJul)} (stmt open ~1.006.816)`);
  console.log(`BCA book thru Aug 31: ${idr(balAug)} (stmt close ~1.678.376)`);

  const unc = await db.execute(sql`
    select count(*)::int as n from bank_transactions bt
    join bank_accounts ba on ba.id = bt.bank_account_id
    where ba.code = 'BCA' and bt.txn_date between '2026-08-01' and '2026-08-31'
      and bt.category = 'uncategorized'
  `);
  console.log("UNCATEGORIZED", JSON.stringify(unc));

  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
