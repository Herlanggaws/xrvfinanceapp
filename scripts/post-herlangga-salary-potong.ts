/**
 * Gaji Herlangga Rp 1jt/bulan — tidak cair, potong Piutang Karyawan.
 * Pola Juli: Dr 5100-99-0115 / Cr 1100-99-0131.
 *
 *   npx tsx --env-file=.env.local scripts/post-herlangga-salary-potong.ts
 *   npx tsx --env-file=.env.local scripts/post-herlangga-salary-potong.ts --apply
 */
import { sql } from "drizzle-orm";
import { db } from "../db";
import { SYSTEM_ACTOR_ID } from "../lib/system-actor";
import { createBalancedJournal } from "../lib/journals";

const APPLY = process.argv.includes("--apply");
const AMOUNT = 1_000_000;

/** Months after Jul 2026 (Jul already posted as UPAH-2026-07-HERLANGGA). */
const MONTHS: Array<{ entryDate: string; ref: string; label: string }> = [
  {
    entryDate: "2026-08-31",
    ref: "UPAH-2026-08-HERLANGGA",
    label: "Agustus",
  },
  {
    entryDate: "2026-09-30",
    ref: "UPAH-2026-09-HERLANGGA",
    label: "September",
  },
  {
    entryDate: "2026-10-31",
    ref: "UPAH-2026-10-HERLANGGA",
    label: "Oktober",
  },
  {
    entryDate: "2026-11-30",
    ref: "UPAH-2026-11-HERLANGGA",
    label: "November",
  },
  {
    entryDate: "2026-12-31",
    ref: "UPAH-2026-12-HERLANGGA",
    label: "Desember",
  },
];

function idr(n: number) {
  return `Rp ${n.toLocaleString("id-ID")}`;
}

async function main() {
  console.log(APPLY ? "APPLY mode" : "DRY-RUN (pass --apply to write)");

  for (const m of MONTHS) {
    const existing = await db.execute(sql`
      select id::text from journal_entries where ref_number = ${m.ref} limit 1
    `);
    if ((existing as unknown as { id: string }[]).length > 0) {
      console.log(`skip ${m.ref} (already exists)`);
      continue;
    }

    const memo = `Gaji ${m.label} 2026 Herlangga ${idr(AMOUNT)} — potong Piutang Karyawan (tidak cair)`;
    if (!APPLY) {
      console.log(`DRY-RUN ${m.entryDate} ${m.ref} Dr upah / Cr piutang ${idr(AMOUNT)}`);
      continue;
    }

    await createBalancedJournal({
      entryDate: m.entryDate,
      refNumber: m.ref,
      memo,
      sourceType: "manual",
      createdBy: SYSTEM_ACTOR_ID,
      lines: [
        { accountCode: "5100-99-0115", debit: AMOUNT, credit: 0 },
        { accountCode: "1100-99-0131", debit: 0, credit: AMOUNT },
      ],
    });
    console.log(`Posted ${m.ref} ${idr(AMOUNT)}`);
  }

  const piutang = await db.execute(sql`
    select (coalesce(sum(jl.debit),0) - coalesce(sum(jl.credit),0))::text as balance
    from journal_lines jl
    join journal_entries je on je.id = jl.journal_entry_id
    join accounts a on a.id = jl.account_id
    where a.code = '1100-99-0131'
  `);
  console.log(
    "Piutang Karyawan balance:",
    idr(Number((piutang as unknown as { balance: string }[])[0]?.balance ?? 0)),
  );

  const listed = await db.execute(sql`
    select je.entry_date::text, je.ref_number, left(je.memo, 80) as memo
    from journal_entries je
    where je.ref_number ilike 'UPAH-%HERLANGGA'
    order by je.entry_date
  `);
  console.log("Herlangga UPAH journals:", JSON.stringify(listed, null, 2));
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
