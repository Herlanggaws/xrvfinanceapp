/**
 * Audit + optional fixes for balance sheet data quality.
 *
 * Usage:
 *   npm run db:fix-bs
 *   npm run db:fix-bs -- --apply-close
 *   npm run db:fix-bs -- --apply-reclass-loans
 *   npm run db:fix-bs -- --apply-btn-reconcile
 *   npm run db:fix-bs -- --apply-kas-bibit
 *   npm run db:fix-bs -- --apply-fa-capitalize
 *
 * --apply-close           Close prior-year LR into Laba Ditahan (3100-99-0220)
 * --apply-reclass-loans   Reclass Piutang Lain credits memo "external loan" → Hutang Pinjaman
 * --apply-btn-reconcile   Reverse duplicate BTN journals (excel vs invoice_payment) to match rekening koran
 * --apply-kas-bibit       Reverse malformed BIBIT excel journal on Kas; repost redemption+interest to BCA
 * --apply-fa-capitalize   Capitalize Komputer & Peralatan cost to match accumulated depreciation
 */
import { and, eq, gte, ilike, lte, lt, or, sql } from "drizzle-orm";
import { db } from "../db";
import { accounts, bankAccounts, journalEntries, journalLines } from "../db/schema";
import { SYSTEM_ACTOR_ID } from "../lib/system-actor";
import { createBalancedJournal } from "../lib/journals";
import {
  findReversalsForEntries,
  getBalanceSheet,
  getPriorYearUnclearedEarnings,
  isJournalAlreadyReversed,
  reverseJournalEntry,
} from "../lib/services/journals";

const RETAINED_EARNINGS = "3100-99-0220";
const PIUTANG_LAIN = "1100-99-0130";
const HUTANG_PINJAMAN = "2100-99-0230";
const CLOSE_REF_PREFIX = "YEAR-CLOSE";
const RECLASS_REF = "RECLASS-LOAN-PIUTANG-LAIN";

const BTN_CODE = "1100-99-0112";
const BTN_STMT_OPENING = 12264278;
const BTN_STMT_CLOSING = 31915340;
const BTN_STMT_FROM = "2026-02-28";
const BTN_STMT_TO = "2026-08-27";

const KAS_CODE = "1100-99-0111";
const BCA_CODE = "1100-99-0113";
const INTEREST_CODE = "7100-99-0112";
const OPENING_CODE = "3100-99-0240";
const BIBIT_ORIGINAL_REF = "BIBIT";
const BIBIT_RECLASS_REF = "BIBIT-RECLASS-BCA";
const BIBIT_REDEMPTION = 3_116_521;
const BIBIT_INTEREST = 7_129;

const FA_COST_CODE = "1100-99-0213";
const FA_ACCUM_CODE = "1100-99-0223";
const FA_CAPITALIZE_REF = "FA-CAPITALIZE-KOMPUTER";
const FA_MONTHLY_DEP = 292_323;

const applyClose = process.argv.includes("--apply-close");
const applyReclass = process.argv.includes("--apply-reclass-loans");
const applyBtnReconcile = process.argv.includes("--apply-btn-reconcile");
const applyKasBibit = process.argv.includes("--apply-kas-bibit");
const applyFaCapitalize = process.argv.includes("--apply-fa-capitalize");

function idr(n: number) {
  return `Rp ${n.toLocaleString("id-ID")}`;
}

async function ensureHutangPinjaman() {
  const existing = await db.query.accounts.findFirst({
    where: eq(accounts.code, HUTANG_PINJAMAN),
  });
  if (existing) return existing;

  const [row] = await db
    .insert(accounts)
    .values({
      code: HUTANG_PINJAMAN,
      name: "Hutang Pinjaman",
      statementType: "BS",
      isHeader: false,
      isActive: true,
    })
    .returning();
  console.log(`Created COA ${HUTANG_PINJAMAN} Hutang Pinjaman`);
  return row;
}

async function findExistingClose(closeYear: number) {
  return db.query.journalEntries.findFirst({
    where: and(
      eq(journalEntries.refNumber, `${CLOSE_REF_PREFIX}-${closeYear}`),
      eq(journalEntries.sourceType, "year_close"),
    ),
  });
}

async function priorYearLrBalances(beforeYear: number) {
  return db
    .select({
      code: accounts.code,
      name: accounts.name,
      debit: sql<number>`coalesce(sum(${journalLines.debit}), 0)`,
      credit: sql<number>`coalesce(sum(${journalLines.credit}), 0)`,
    })
    .from(journalLines)
    .innerJoin(
      journalEntries,
      eq(journalLines.journalEntryId, journalEntries.id),
    )
    .innerJoin(accounts, eq(journalLines.accountId, accounts.id))
    .where(
      and(lt(journalEntries.year, beforeYear), eq(accounts.statementType, "LR")),
    )
    .groupBy(accounts.code, accounts.name)
    .orderBy(accounts.code);
}

async function closePriorYears(reportYear: number) {
  const closeYear = reportYear - 1;
  const existing = await findExistingClose(closeYear);
  if (existing) {
    console.log(
      `Skip close: already have ${existing.refNumber} (${existing.id})`,
    );
    return;
  }

  const balances = await priorYearLrBalances(reportYear);
  const lines: Array<{ accountCode: string; debit: number; credit: number }> =
    [];

  for (const row of balances) {
    const debit = Number(row.debit);
    const credit = Number(row.credit);
    const netCredit = credit - debit;
    if (netCredit === 0) continue;
    if (netCredit > 0) {
      lines.push({ accountCode: row.code, debit: netCredit, credit: 0 });
    } else {
      lines.push({ accountCode: row.code, debit: 0, credit: -netCredit });
    }
  }

  if (lines.length === 0) {
    console.log("No prior-year LR balances to close.");
    return;
  }

  const lineDr = lines.reduce((s, l) => s + l.debit, 0);
  const lineCr = lines.reduce((s, l) => s + l.credit, 0);
  const plug = lineDr - lineCr;
  if (plug > 0) {
    lines.push({
      accountCode: RETAINED_EARNINGS,
      debit: 0,
      credit: plug,
    });
  } else if (plug < 0) {
    lines.push({
      accountCode: RETAINED_EARNINGS,
      debit: -plug,
      credit: 0,
    });
  }

  const entry = await createBalancedJournal({
    entryDate: `${closeYear}-12-31`,
    refNumber: `${CLOSE_REF_PREFIX}-${closeYear}`,
    memo: `Tutup buku P&L ${closeYear} ke Laba Ditahan (script fix-balance-sheet)`,
    sourceType: "year_close",
    lines,
  });

  console.log(
    `Posted year close ${CLOSE_REF_PREFIX}-${closeYear}: ${entry.id} (RE ${idr(Math.abs(plug))})`,
  );
}

async function loanNetOnPiutangLain(year: number, month: number) {
  const [agg] = await db
    .select({
      credit: sql<number>`coalesce(sum(${journalLines.credit}), 0)`,
      debit: sql<number>`coalesce(sum(${journalLines.debit}), 0)`,
      cnt: sql<number>`count(*)::int`,
    })
    .from(journalLines)
    .innerJoin(
      journalEntries,
      eq(journalLines.journalEntryId, journalEntries.id),
    )
    .innerJoin(accounts, eq(journalLines.accountId, accounts.id))
    .where(
      and(
        eq(accounts.code, PIUTANG_LAIN),
        or(
          lt(journalEntries.year, year),
          and(
            eq(journalEntries.year, year),
            sql`${journalEntries.month} <= ${month}`,
          ),
        ),
        ilike(journalEntries.memo, "%external loan%"),
      ),
    );

  return {
    credit: Number(agg?.credit ?? 0),
    debit: Number(agg?.debit ?? 0),
    cnt: Number(agg?.cnt ?? 0),
    netCredit: Number(agg?.credit ?? 0) - Number(agg?.debit ?? 0),
  };
}

async function findExistingReclass() {
  return db.query.journalEntries.findFirst({
    where: and(
      eq(journalEntries.refNumber, RECLASS_REF),
      eq(journalEntries.sourceType, "reclass"),
    ),
  });
}

async function reclassExternalLoans(year: number, month: number) {
  const existing = await findExistingReclass();
  if (existing) {
    console.log(`Skip reclass: already have ${RECLASS_REF} (${existing.id})`);
    return;
  }

  await ensureHutangPinjaman();
  const loan = await loanNetOnPiutangLain(year, month);
  if (loan.netCredit <= 0) {
    console.log(
      `No net credit on ${PIUTANG_LAIN} with memo external loan (net ${loan.netCredit}).`,
    );
    return;
  }

  const entry = await createBalancedJournal({
    entryDate: `${year}-${String(month).padStart(2, "0")}-28`,
    refNumber: RECLASS_REF,
    memo: `Reclass pinjaman eksternal dari Piutang Lain ke Hutang Pinjaman (YTD ${year}-${String(month).padStart(2, "0")})`,
    sourceType: "reclass",
    lines: [
      { accountCode: PIUTANG_LAIN, debit: loan.netCredit, credit: 0 },
      { accountCode: HUTANG_PINJAMAN, debit: 0, credit: loan.netCredit },
    ],
  });

  console.log(
    `Posted loan reclass ${RECLASS_REF}: ${entry.id} amount ${idr(loan.netCredit)} (${loan.cnt} lines)`,
  );
}

async function btnBookBalance(throughYear: number, throughMonth: number) {
  const btn = await db.query.accounts.findFirst({
    where: eq(accounts.code, BTN_CODE),
  });
  if (!btn) throw new Error(`COA ${BTN_CODE} missing`);

  const [row] = await db
    .select({
      debit: sql<number>`coalesce(sum(${journalLines.debit}), 0)`,
      credit: sql<number>`coalesce(sum(${journalLines.credit}), 0)`,
    })
    .from(journalLines)
    .innerJoin(
      journalEntries,
      eq(journalLines.journalEntryId, journalEntries.id),
    )
    .where(
      and(
        eq(journalLines.accountId, btn.id),
        or(
          lt(journalEntries.year, throughYear),
          and(
            eq(journalEntries.year, throughYear),
            sql`${journalEntries.month} <= ${throughMonth}`,
          ),
        ),
      ),
    );

  return Number(row.debit) - Number(row.credit);
}

type BtnJournalRow = {
  id: string;
  entryDate: string;
  sourceType: string | null;
  refNumber: string | null;
  memo: string | null;
  debit: number;
  credit: number;
};

async function listActiveBtnLines(
  fromDate: string,
  toDate: string,
): Promise<BtnJournalRow[]> {
  const btn = await db.query.accounts.findFirst({
    where: eq(accounts.code, BTN_CODE),
  });
  if (!btn) throw new Error(`COA ${BTN_CODE} missing`);

  const rows = await db
    .select({
      id: journalEntries.id,
      entryDate: journalEntries.entryDate,
      sourceType: journalEntries.sourceType,
      refNumber: journalEntries.refNumber,
      memo: journalEntries.memo,
      debit: journalLines.debit,
      credit: journalLines.credit,
    })
    .from(journalLines)
    .innerJoin(
      journalEntries,
      eq(journalLines.journalEntryId, journalEntries.id),
    )
    .where(
      and(
        eq(journalLines.accountId, btn.id),
        gte(journalEntries.entryDate, fromDate),
        lte(journalEntries.entryDate, toDate),
      ),
    );

  const revMap = await findReversalsForEntries([...new Set(rows.map((r) => r.id))]);
  return rows
    .filter((r) => !revMap.has(r.id))
    .map((r) => ({
      ...r,
      debit: Number(r.debit),
      credit: Number(r.credit),
    }));
}

/** excel_jurnal Dr BTN duplicates an active invoice_payment on same date+amount. */
async function findBtnExcelInvoiceDuplicates(fromDate: string, toDate: string) {
  const active = await listActiveBtnLines(fromDate, toDate);
  const invoiceKeys = new Set<string>();

  for (const row of active) {
    if (row.sourceType !== "invoice_payment" || row.debit <= 0) continue;
    invoiceKeys.add(`${row.entryDate}:${row.debit}`);
  }

  const duplicates: Array<{ excelId: string; key: string; ref: string | null }> =
    [];
  for (const row of active) {
    if (row.sourceType !== "excel_jurnal" || row.debit <= 0) continue;
    const key = `${row.entryDate}:${row.debit}`;
    if (!invoiceKeys.has(key)) continue;
    duplicates.push({ excelId: row.id, key, ref: row.refNumber });
  }

  return duplicates;
}

async function reconcileBtnToStatement() {
  const duplicates = await findBtnExcelInvoiceDuplicates(
    BTN_STMT_FROM,
    BTN_STMT_TO,
  );

  if (duplicates.length === 0) {
    console.log("BTN reconcile: no excel_jurnal / invoice_payment duplicates.");
    return;
  }

  for (const dup of duplicates) {
    if (await isJournalAlreadyReversed(dup.excelId)) {
      console.log(`Skip ${dup.key}: excel ${dup.excelId} already reversed`);
      continue;
    }

    const entry = await db.query.journalEntries.findFirst({
      where: eq(journalEntries.id, dup.excelId),
    });
    const reversal = await reverseJournalEntry(dup.excelId, SYSTEM_ACTOR_ID);
    console.log(
      `Reversed duplicate excel_jurnal ${dup.excelId} (${dup.key}) ref=${dup.ref?.slice(0, 40) ?? ""} → reversal ${reversal.id}`,
    );
    if (entry?.memo) {
      console.log(`  memo: ${entry.memo.slice(0, 70)}`);
    }
  }
}

async function kasBookBalance() {
  const kas = await db.query.accounts.findFirst({
    where: eq(accounts.code, KAS_CODE),
  });
  if (!kas) return 0;

  const [row] = await db
    .select({
      debit: sql<number>`coalesce(sum(${journalLines.debit}), 0)`,
      credit: sql<number>`coalesce(sum(${journalLines.credit}), 0)`,
    })
    .from(journalLines)
    .innerJoin(
      journalEntries,
      eq(journalLines.journalEntryId, journalEntries.id),
    )
    .where(eq(journalLines.accountId, kas.id));

  return Number(row.debit) - Number(row.credit);
}

async function findBibitOriginalEntry() {
  return db.query.journalEntries.findFirst({
    where: and(
      eq(journalEntries.refNumber, BIBIT_ORIGINAL_REF),
      eq(journalEntries.sourceType, "excel_jurnal"),
    ),
    with: {
      lines: { with: { account: true } },
    },
  });
}

async function findBibitReclassEntry() {
  return db.query.journalEntries.findFirst({
    where: and(
      eq(journalEntries.refNumber, BIBIT_RECLASS_REF),
      eq(journalEntries.sourceType, "reclass"),
    ),
  });
}

async function fixKasBibitToBca() {
  const kasBal = await kasBookBalance();
  const existingReclass = await findBibitReclassEntry();
  if (existingReclass) {
    console.log(
      `Kas BIBIT: reclass already posted (${BIBIT_RECLASS_REF} ${existingReclass.id})`,
    );
  } else {
    const original = await findBibitOriginalEntry();
    if (!original) {
      console.log("Kas BIBIT: original BIBIT excel entry not found — skip.");
    } else {
      if (!(await isJournalAlreadyReversed(original.id))) {
        const reversal = await reverseJournalEntry(original.id, SYSTEM_ACTOR_ID);
        console.log(
          `Reversed BIBIT excel on Kas ${original.id} → reversal ${reversal.id}`,
        );
      } else {
        console.log(`BIBIT original ${original.id} already reversed.`);
      }

      const entry = await createBalancedJournal({
        entryDate: original.entryDate,
        refNumber: BIBIT_RECLASS_REF,
        memo: "Bibit redemption + bunga masuk BCA (tanpa Kas); historis Sep 2025",
        sourceType: "reclass",
        lines: [
          { accountCode: BCA_CODE, debit: BIBIT_REDEMPTION, credit: 0 },
          { accountCode: OPENING_CODE, debit: 0, credit: BIBIT_REDEMPTION },
          { accountCode: BCA_CODE, debit: BIBIT_INTEREST, credit: 0 },
          { accountCode: INTEREST_CODE, debit: 0, credit: BIBIT_INTEREST },
        ],
      });
      console.log(
        `Posted ${BIBIT_RECLASS_REF}: BCA +${idr(BIBIT_REDEMPTION + BIBIT_INTEREST)} (redemption ${idr(BIBIT_REDEMPTION)}, bunga ${idr(BIBIT_INTEREST)})`,
      );
      console.log(`  journal ${entry.id}`);
    }
  }

  const kasBank = await db.query.bankAccounts.findFirst({
    where: eq(bankAccounts.code, "KAS"),
  });
  if (kasBank?.isActive) {
    await db
      .update(bankAccounts)
      .set({ isActive: false })
      .where(eq(bankAccounts.id, kasBank.id));
    console.log("Deactivated bank account KAS (no cash operations).");
  }

  const after = await kasBookBalance();
  console.log(`Kas Tunai balance: ${idr(kasBal)} → ${idr(after)}`);
}

async function printKasCheck() {
  const bal = await kasBookBalance();
  const kasBank = await db.query.bankAccounts.findFirst({
    where: eq(bankAccounts.code, "KAS"),
  });
  console.log("\n=== Kas Tunai ===");
  console.log(`Book balance: ${idr(bal)}`);
  console.log(`Bank module KAS: ${kasBank?.isActive ? "active" : "inactive"}`);
  if (bal !== 0) {
    console.log(
      "Fix: run --apply-kas-bibit to reverse BIBIT excel journal and repost to BCA.",
    );
  } else {
    console.log("Kas zero — OK if tidak pegang kas fisici.");
  }
}

async function faAccumBalance() {
  const accum = await db.query.accounts.findFirst({
    where: eq(accounts.code, FA_ACCUM_CODE),
  });
  if (!accum) return 0;

  const [row] = await db
    .select({
      debit: sql<number>`coalesce(sum(${journalLines.debit}), 0)`,
      credit: sql<number>`coalesce(sum(${journalLines.credit}), 0)`,
    })
    .from(journalLines)
    .innerJoin(
      journalEntries,
      eq(journalLines.journalEntryId, journalEntries.id),
    )
    .where(eq(journalLines.accountId, accum.id));

  return Number(row.debit) - Number(row.credit);
}

async function faCostBalance() {
  const cost = await db.query.accounts.findFirst({
    where: eq(accounts.code, FA_COST_CODE),
  });
  if (!cost) return 0;

  const [row] = await db
    .select({
      debit: sql<number>`coalesce(sum(${journalLines.debit}), 0)`,
      credit: sql<number>`coalesce(sum(${journalLines.credit}), 0)`,
    })
    .from(journalLines)
    .innerJoin(
      journalEntries,
      eq(journalLines.journalEntryId, journalEntries.id),
    )
    .where(eq(journalLines.accountId, cost.id));

  return Number(row.debit) - Number(row.credit);
}

async function findFaCapitalizeEntry() {
  return db.query.journalEntries.findFirst({
    where: and(
      eq(journalEntries.refNumber, FA_CAPITALIZE_REF),
      eq(journalEntries.sourceType, "reclass"),
    ),
  });
}

async function capitalizeKomputerEquipment() {
  const existing = await findFaCapitalizeEntry();
  if (existing) {
    console.log(
      `FA capitalize: already posted (${FA_CAPITALIZE_REF} ${existing.id})`,
    );
    return;
  }

  const accumNet = await faAccumBalance();
  const costNet = await faCostBalance();
  const capitalizeAmount = Math.abs(accumNet);

  if (capitalizeAmount === 0) {
    console.log("FA capitalize: no accumulated depreciation balance — skip.");
    return;
  }

  if (costNet >= capitalizeAmount) {
    console.log(
      `FA capitalize: cost ${idr(costNet)} already >= accum ${idr(capitalizeAmount)} — skip.`,
    );
    return;
  }

  const entry = await createBalancedJournal({
    entryDate: "2026-01-01",
    refNumber: FA_CAPITALIZE_REF,
    memo: `Capitalize Komputer & Peralatan historis (8× dep ${idr(FA_MONTHLY_DEP)}/bln) — offset Opening Balance`,
    sourceType: "reclass",
    lines: [
      { accountCode: FA_COST_CODE, debit: capitalizeAmount, credit: 0 },
      { accountCode: OPENING_CODE, debit: 0, credit: capitalizeAmount },
    ],
  });

  const netFa = capitalizeAmount + accumNet;
  console.log(
    `Posted ${FA_CAPITALIZE_REF}: Dr ${FA_COST_CODE} ${idr(capitalizeAmount)} / Cr ${OPENING_CODE}`,
  );
  console.log(`  journal ${entry.id}`);
  console.log(
    `  Net FA on BS: ${idr(netFa)} (cost ${idr(capitalizeAmount)} + accum ${idr(accumNet)})`,
  );
}

async function printFaCheck() {
  const cost = await faCostBalance();
  const accum = await faAccumBalance();
  const net = cost + accum;
  console.log("\n=== Aset tetap — Komputer & Peralatan ===");
  console.log(`Cost (${FA_COST_CODE}): ${idr(cost)}`);
  console.log(`Accum dep (${FA_ACCUM_CODE}): ${idr(accum)}`);
  console.log(`Net book value: ${idr(net)}`);
  if (accum !== 0 && cost === 0) {
    console.log(
      `Fix: run --apply-fa-capitalize to post cost ${idr(Math.abs(accum))} (match accum dep).`,
    );
  } else if (cost > 0) {
    const monthsAtCurrentRate = Math.round(cost / FA_MONTHLY_DEP);
    const remaining = cost + accum;
    console.log(`Cost capitalized — accum paired.`);
    console.log(
      `Dep schedule: ${monthsAtCurrentRate}× ${idr(FA_MONTHLY_DEP)}/bln posted; remaining depreciable ${idr(remaining)}.`,
    );
    if (remaining <= 0) {
      console.log(
        "STOP dep from Sep 2026 onward — asset fully depreciated. Posting again over-states expense & accum.",
      );
    } else {
      const monthsLeft = Math.ceil(remaining / FA_MONTHLY_DEP);
      console.log(`~${monthsLeft} month(s) left at ${idr(FA_MONTHLY_DEP)}/bln before fully depreciated.`);
    }
  }
}

async function printBtnStatementCheck(year: number, month: number) {
  const book = await btnBookBalance(year, month);
  const gap = book - BTN_STMT_CLOSING;
  const opening = await btnBookBalance(2026, 2);
  const duplicates = await findBtnExcelInvoiceDuplicates(
    BTN_STMT_FROM,
    BTN_STMT_TO,
  );

  console.log("\n=== BTN vs rekening koran (45501880001758) ===");
  console.log(`Statement opening (${BTN_STMT_FROM}): ${idr(BTN_STMT_OPENING)}`);
  console.log(`Statement closing (${BTN_STMT_TO}): ${idr(BTN_STMT_CLOSING)}`);
  console.log(`Book BTN cumulative: ${idr(book)}`);
  console.log(`Gap book − statement: ${idr(gap)}`);
  console.log(
    opening === BTN_STMT_OPENING
      ? "Opening Feb-28: match"
      : `Opening Feb-28: book ${idr(opening)} vs stmt ${idr(BTN_STMT_OPENING)}`,
  );
  if (duplicates.length > 0) {
    console.log("Pending excel duplicates (reverse excel, keep invoice_payment):");
    for (const d of duplicates) {
      console.log(`  ${d.key} excel ${d.excelId.slice(0, 8)}… ref=${d.ref?.slice(0, 45)}`);
    }
  } else {
    console.log("excel/invoice Dr BTN duplicates: none");
  }
}

async function printAudit(year: number, month: number) {
  const prior = await getPriorYearUnclearedEarnings(year);
  const bs = await getBalanceSheet(year, month);
  const loan = await loanNetOnPiutangLain(year, month);

  const btnPlug = await db.query.journalEntries.findFirst({
    where: and(
      eq(journalEntries.refNumber, "SALDO AWAL BTN 45501880001758"),
      eq(journalEntries.sourceType, "manual"),
    ),
  });
  const existingReclass = await findExistingReclass();

  console.log("\n=== Balance sheet audit ===");
  console.log(
    `Period: cumulative through ${year}-${String(month).padStart(2, "0")}`,
  );
  console.log(`Balanced: ${bs.balanced}`);
  console.log(`Total assets: ${idr(bs.totals.assets)}`);
  console.log(`Total L+E: ${idr(bs.totals.liabilitiesPlusEquity)}`);
  console.log(`Prior-year uncleared earnings: ${idr(prior)}`);
  console.log("\nWarnings:");
  for (const w of bs.warnings) {
    console.log(`  [${w.severity}] ${w.message}`);
  }
  if (bs.warnings.length === 0) console.log("  (none)");

  console.log("\n=== Draft corrective actions ===");
  console.log(
    prior !== 0
      ? `1. YEAR CLOSE: tutup P&L sebelum ${year} ke ${RETAINED_EARNINGS} (${idr(prior)}). Run with --apply-close`
      : `1. YEAR CLOSE: already clear.`,
  );
  console.log(
    btnPlug
      ? `2. BTN PLUG (manual): review/reverse ${btnPlug.refNumber} dated ${btnPlug.entryDate} — Dr Opening / Cr Bank 132.443.658. Match bank statement before changing.`
      : `2. BTN PLUG: not found.`,
  );
  console.log(
    existingReclass
      ? `3. LOAN RECLASS: already posted (${existingReclass.refNumber}).`
      : loan.netCredit > 0
        ? `3. LOAN RECLASS: ${PIUTANG_LAIN} net credit memo "external loan" ${idr(loan.netCredit)} → ${HUTANG_PINJAMAN}. Run with --apply-reclass-loans`
        : `3. LOAN RECLASS: nothing to reclass (net ${idr(loan.netCredit)}).`,
  );
  console.log(
    `4. FA: run --apply-fa-capitalize if accum dep exists without cost (Komputer & Peralatan).`,
  );
  console.log(
    `5. BTN: run --apply-btn-reconcile to reverse excel_jurnal duplicates (keep invoice_payment). Manual interbank BTN→BCA journals are intentional.`,
  );

  await printBtnStatementCheck(year, month);
  await printKasCheck();
  await printFaCheck();

  console.log("\nAssets:");
  for (const l of bs.assets) {
    console.log(`  ${l.code} ${l.name}: ${idr(l.amount)}`);
  }
  console.log("Liabilities:");
  for (const l of bs.liabilities) {
    console.log(`  ${l.code} ${l.name}: ${idr(l.amount)}`);
  }
  console.log("Equity:");
  for (const l of bs.equity) {
    console.log(`  ${l.code} ${l.name}: ${idr(l.amount)}`);
  }
}

async function main() {
  const year = 2026;
  const month = 8;

  if (applyClose) {
    await closePriorYears(year);
  }
  if (applyReclass) {
    await reclassExternalLoans(year, month);
  }
  if (applyBtnReconcile) {
    await reconcileBtnToStatement();
  }
  if (applyKasBibit) {
    await fixKasBibitToBca();
  }
  if (applyFaCapitalize) {
    await capitalizeKomputerEquipment();
  }

  await printAudit(year, month);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
