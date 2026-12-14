/**
 * Seed bank_rules from (a) categorized bank_transactions grouped by description
 * pattern and (b) the fixed ops mapping from feedback.md / scripts/post-*.ts.
 *
 * Dry-run by default: only SELECTs, prints the rules it would insert.
 *
 *   npx tsx --env-file=.env.local scripts/seed-bank-rules.ts
 *   npx tsx --env-file=.env.local scripts/seed-bank-rules.ts --apply
 */
import { eq } from "drizzle-orm";
import { db } from "../db";
import {
  bankAccounts,
  bankRules,
  bankTransactions,
  customers,
  invoices,
} from "../db/schema";
import type { BankTxnCategory } from "../lib/bank-categories";
import {
  createBankRuleMatcher,
  escapeRegexLiteral,
  type BankRuleMatchType,
} from "../lib/bank-rules";
import { SYSTEM_ACTOR_ID } from "../lib/system-actor";

const APPLY = process.argv.includes("--apply");

const FIXED_RULE_PRIORITY = 200;
const DERIVED_RULE_PRIORITY = 100;
const MIN_ROWS_PER_DERIVED_GROUP = 2;
const MIN_LITERAL_LETTERS_IN_PATTERN = 3;
const MIN_DERIVED_AGREEMENT_RATIO = 0.9;
const MIN_LITERAL_WORD_TOKENS_IN_DERIVED_PATTERN = 2;
const REGEX_WHITESPACE_SEPARATOR = "\\s+";
const REGEX_PLACEHOLDER_TOKEN = "\\S+";
const GENERIC_BANK_PREFIX_TOKENS = new Set([
  "trsf", "e-banking", "db", "transaksi", "debit", "tgl:", "qr", "atm", "sa",
  "visa", "pos", "edc", "purchase", "bifast", "incoming", "outgoing", "bi-fast", "cr",
]);
const EXCLUDED_NAME = /vijay/i;
const PATTERN_COLUMN_WIDTH = 58;

type Side = "CR" | "DB";

type SeedTransaction = {
  id: string;
  bankAccountId: string;
  description: string;
  amount: number;
  side: Side;
  category: BankTxnCategory;
  customerId: string | null;
  customerName: string | null;
};

type RuleDraft = {
  source: "fixed" | "derived";
  bankCode: string | null;
  side: Side | null;
  matchType: BankRuleMatchType;
  pattern: string;
  amountMin: number | null;
  amountMax: number | null;
  category: BankTxnCategory;
  matchedCustomerId: string | null;
  priority: number;
  autoPost: boolean;
};

type ResolvedRule = RuleDraft & { bankAccountId: string | null };

type ScoredRule = ResolvedRule & { matchedRows: number; agreeingRows: number };

type DroppedRule = { label: string; reason: string };

type ExistingRule = Pick<
  typeof bankRules.$inferSelect,
  "bankAccountId" | "side" | "matchType" | "pattern"
>;

// BCA's CR leg of a BTN→BCA transfer is `transfer`, not `interbank`: the BTN leg
// already posts both sides, so `interbank` here would double-journal.
const FIXED_RULES: RuleDraft[] = [
  fixedRule({ pattern: "IDCLOUDHOS", side: "DB", category: "tools" }),
  fixedRule({
    matchType: "regex",
    pattern: "upwork.*herlangga",
    side: "DB",
    bankCode: "BCA",
    category: "external_loan",
  }),
  fixedRule({ pattern: "PAYPAL", side: "CR", bankCode: "BTN", category: "external_loan" }),
  fixedRule({ pattern: "FLIPTECH", side: "CR", bankCode: "BTN", category: "external_loan" }),
  fixedRule({ pattern: "BIAYA ADM", side: "DB", category: "fee", autoPost: true }),
  fixedRule({ pattern: "Biaya Adm Kartu Atm", side: "DB", category: "fee", autoPost: true }),
  fixedRule({ pattern: "Bunga Rekening", side: "CR", category: "interest", autoPost: true }),
  fixedRule({ pattern: "Pajak", side: "DB", bankCode: "BTN", category: "tax", autoPost: true }),
  fixedRule({
    matchType: "regex",
    pattern: "\\bbca\\b|elang senang sejah",
    side: "DB",
    bankCode: "BTN",
    amountMin: 1_000_000,
    category: "interbank",
  }),
  fixedRule({
    pattern: "ELANG SENANG SEJAH",
    side: "CR",
    bankCode: "BCA",
    category: "transfer",
  }),
  fixedRule({
    matchType: "regex",
    pattern: "salary.*(agus|mirza)",
    side: "DB",
    bankCode: "BCA",
    category: "payroll",
  }),
];

function fixedRule(
  input: Partial<RuleDraft> & Pick<RuleDraft, "pattern" | "category">,
): RuleDraft {
  return {
    source: "fixed",
    bankCode: null,
    side: null,
    matchType: "contains",
    amountMin: null,
    amountMax: null,
    matchedCustomerId: null,
    priority: FIXED_RULE_PRIORITY,
    autoPost: false,
    ...input,
  };
}

function toRegexFromDescription(description: string): string {
  const tokens = description.trim().split(/\s+/);
  return tokens
    .map((token) =>
      /\d/.test(token) ? "\\S+" : escapeRegexLiteral(token.toLowerCase()),
    )
    .join("\\s+");
}

function hasEnoughLiteralText(regexPattern: string): boolean {
  const letters = regexPattern.replace(/\\[a-zA-Z]\+?/g, "").match(/[a-z]/gi);
  return (letters?.length ?? 0) >= MIN_LITERAL_LETTERS_IN_PATTERN;
}

function unescapeRegexLiteral(text: string): string {
  return text.replace(/\\(.)/g, "$1");
}

function literalWordTokens(regexPattern: string): string[] {
  return regexPattern
    .split(REGEX_WHITESPACE_SEPARATOR)
    .filter((token) => token !== REGEX_PLACEHOLDER_TOKEN)
    .map(unescapeRegexLiteral)
    .filter(
      (token) =>
        /[a-z]/i.test(token) && !GENERIC_BANK_PREFIX_TOKENS.has(token.toLowerCase()),
    );
}

function isExcludedTransaction(txn: SeedTransaction): boolean {
  return (
    EXCLUDED_NAME.test(txn.description) ||
    EXCLUDED_NAME.test(txn.customerName ?? "")
  );
}

type DescriptionGroup = { pattern: string; rows: SeedTransaction[] };

function groupByDescriptionPattern(
  transactions: SeedTransaction[],
): DescriptionGroup[] {
  const groups = new Map<string, DescriptionGroup>();
  for (const txn of transactions) {
    const pattern = toRegexFromDescription(txn.description);
    if (!hasEnoughLiteralText(pattern)) continue;
    const key = JSON.stringify([txn.bankAccountId, txn.side, pattern]);
    const group = groups.get(key) ?? { pattern, rows: [] };
    group.rows.push(txn);
    groups.set(key, group);
  }
  return [...groups.values()];
}

function isConsistentGroup(rows: SeedTransaction[]): boolean {
  const [first] = rows;
  return rows.every(
    (row) =>
      row.category === first.category && row.customerId === first.customerId,
  );
}

function deriveRules(
  transactions: SeedTransaction[],
  bankCodeById: Map<string, string>,
): RuleDraft[] {
  const categorized = transactions.filter(
    (txn) => txn.category !== "uncategorized" && !isExcludedTransaction(txn),
  );

  return groupByDescriptionPattern(categorized)
    .filter(({ rows }) => rows.length >= MIN_ROWS_PER_DERIVED_GROUP)
    .filter(({ rows }) => isConsistentGroup(rows))
    .map(({ pattern, rows }) => {
      const [first] = rows;
      const isInvoicePayment = first.category === "invoice_payment";
      return {
        source: "derived" as const,
        bankCode: bankCodeById.get(first.bankAccountId) ?? null,
        side: first.side,
        matchType: "regex" as const,
        pattern,
        amountMin: null,
        amountMax: null,
        category: first.category,
        matchedCustomerId: isInvoicePayment ? first.customerId : null,
        priority: DERIVED_RULE_PRIORITY,
        autoPost: false,
      };
    });
}

function resolveBankIds(
  drafts: RuleDraft[],
  bankIdByCode: Map<string, string>,
): ResolvedRule[] {
  return drafts.map((draft) => {
    if (!draft.bankCode) return { ...draft, bankAccountId: null };
    const bankAccountId = bankIdByCode.get(draft.bankCode);
    if (!bankAccountId) {
      throw new Error(`Bank account with code ${draft.bankCode} not found`);
    }
    return { ...draft, bankAccountId };
  });
}

function ruleIdentity(rule: ExistingRule): string {
  return [
    rule.bankAccountId ?? "*",
    rule.side ?? "*",
    rule.matchType,
    rule.pattern.toLowerCase(),
  ].join("|");
}

function isSubsumedBy(candidate: ResolvedRule, kept: ResolvedRule): boolean {
  const sameScope =
    candidate.bankAccountId === kept.bankAccountId &&
    candidate.side === kept.side &&
    candidate.category === kept.category;
  const bothContains =
    candidate.matchType === "contains" && kept.matchType === "contains";
  return (
    sameScope &&
    bothContains &&
    candidate.pattern.toLowerCase().includes(kept.pattern.toLowerCase())
  );
}

function describeRule(rule: ResolvedRule): string {
  return `${rule.source}: ${rule.pattern} → ${rule.category}`;
}

function dedupeRules(
  candidates: ResolvedRule[],
  existing: ExistingRule[],
): { kept: ResolvedRule[]; dropped: DroppedRule[] } {
  const existingIdentities = new Set(existing.map(ruleIdentity));
  const kept: ResolvedRule[] = [];
  const dropped: DroppedRule[] = [];

  for (const candidate of candidates) {
    const identity = ruleIdentity(candidate);
    const subsumer = kept.find((rule) => isSubsumedBy(candidate, rule));
    if (existingIdentities.has(identity)) {
      dropped.push({ label: describeRule(candidate), reason: "already in bank_rules" });
    } else if (kept.some((rule) => ruleIdentity(rule) === identity)) {
      dropped.push({ label: describeRule(candidate), reason: "duplicate of another proposed rule" });
    } else if (subsumer) {
      dropped.push({ label: describeRule(candidate), reason: `covered by "${subsumer.pattern}"` });
    } else {
      kept.push(candidate);
    }
  }
  return { kept, dropped };
}

function dropDerivedCoveredByFixed(
  derived: ResolvedRule[],
  fixed: ResolvedRule[],
  transactions: SeedTransaction[],
): { kept: ResolvedRule[]; dropped: DroppedRule[] } {
  const fixedMatchers = fixed.map((rule) => ({
    rule,
    matches: createBankRuleMatcher(rule),
  }));
  const kept: ResolvedRule[] = [];
  const dropped: DroppedRule[] = [];

  for (const rule of derived) {
    const matchesDerived = createBankRuleMatcher(rule);
    const sample = transactions.find(matchesDerived);
    const covering = sample && fixedMatchers.find((fixedMatcher) => fixedMatcher.matches(sample));
    if (covering) {
      dropped.push({
        label: describeRule(rule),
        reason: `covered by fixed "${covering.rule.pattern}" → ${covering.rule.category}`,
      });
    } else {
      kept.push(rule);
    }
  }
  return { kept, dropped };
}

function scoreRules(
  rules: ResolvedRule[],
  transactions: SeedTransaction[],
): ScoredRule[] {
  return rules.map((rule) => {
    const matches = createBankRuleMatcher(rule);
    const matched = transactions.filter(matches);
    const agreeingRows = matched.filter((txn) => txn.category === rule.category).length;
    return { ...rule, matchedRows: matched.length, agreeingRows };
  });
}

function dropDerivedWithFewLiteralTokens(derived: ResolvedRule[]): {
  kept: ResolvedRule[];
  dropped: DroppedRule[];
} {
  const kept: ResolvedRule[] = [];
  const dropped: DroppedRule[] = [];

  for (const rule of derived) {
    const tokenCount = literalWordTokens(rule.pattern).length;
    if (tokenCount >= MIN_LITERAL_WORD_TOKENS_IN_DERIVED_PATTERN) {
      kept.push(rule);
      continue;
    }
    dropped.push({
      label: describeRule(rule),
      reason: `${tokenCount} literal word token(s), need ${MIN_LITERAL_WORD_TOKENS_IN_DERIVED_PATTERN}`,
    });
  }
  return { kept, dropped };
}

function agreementRatio(rule: ScoredRule): number {
  return rule.matchedRows === 0 ? 0 : rule.agreeingRows / rule.matchedRows;
}

function dropLowAgreementRules(scored: ScoredRule[]): {
  kept: ScoredRule[];
  dropped: DroppedRule[];
} {
  const kept: ScoredRule[] = [];
  const dropped: DroppedRule[] = [];

  for (const rule of scored) {
    const ratio = agreementRatio(rule);
    if (ratio >= MIN_DERIVED_AGREEMENT_RATIO) {
      kept.push(rule);
      continue;
    }
    dropped.push({
      label: describeRule(rule),
      reason: `agree/matched ${rule.agreeingRows}/${rule.matchedRows} = ${ratio.toFixed(2)}, need ${MIN_DERIVED_AGREEMENT_RATIO}`,
    });
  }
  return { kept, dropped };
}

function dedupeBySameMatchedTransactions(
  scored: ScoredRule[],
  transactions: SeedTransaction[],
): { kept: ScoredRule[]; dropped: DroppedRule[] } {
  const winnerByMatchedSet = new Map<string, ScoredRule>();
  const dropped: DroppedRule[] = [];

  for (const rule of scored) {
    const matches = createBankRuleMatcher(rule);
    const matchedSetKey = transactions
      .filter(matches)
      .map((txn) => txn.id)
      .sort()
      .join(",");
    const incumbent = winnerByMatchedSet.get(matchedSetKey);
    if (!incumbent) {
      winnerByMatchedSet.set(matchedSetKey, rule);
      continue;
    }

    const challengerWins =
      literalWordTokens(rule.pattern).length >
      literalWordTokens(incumbent.pattern).length;
    const [winner, loser] = challengerWins ? [rule, incumbent] : [incumbent, rule];
    winnerByMatchedSet.set(matchedSetKey, winner);
    dropped.push({
      label: describeRule(loser),
      reason: `same transactions as "${winner.pattern}"`,
    });
  }
  return { kept: [...winnerByMatchedSet.values()], dropped };
}

function truncate(text: string, width: number): string {
  return text.length <= width ? text : `${text.slice(0, width - 1)}…`;
}

function formatRuleRow(rule: ScoredRule): string {
  return [
    rule.source.padEnd(7),
    (rule.bankCode ?? "*").padEnd(4),
    (rule.side ?? "*").padEnd(4),
    rule.matchType.padEnd(8),
    truncate(rule.pattern, PATTERN_COLUMN_WIDTH).padEnd(PATTERN_COLUMN_WIDTH),
    rule.category.padEnd(14),
    (rule.autoPost ? "auto" : "").padEnd(5),
    String(rule.matchedRows).padStart(7),
    String(rule.agreeingRows).padStart(7),
  ].join("  ");
}

function printRules(rules: ScoredRule[]) {
  const header = [
    "source ", "bank", "side", "type    ",
    "pattern".padEnd(PATTERN_COLUMN_WIDTH),
    "category      ", "post ", "matched", "agree  ",
  ].join("  ");
  console.log(header);
  console.log("-".repeat(header.length));
  for (const rule of rules) console.log(formatRuleRow(rule));
}

function printDropped(dropped: DroppedRule[]) {
  if (dropped.length === 0) return;
  console.log(`\nSkipped ${dropped.length}:`);
  for (const item of dropped) console.log(`  - ${item.label}  [${item.reason}]`);
}

async function loadBanks() {
  return db
    .select({ id: bankAccounts.id, code: bankAccounts.code })
    .from(bankAccounts);
}

async function loadTransactions(): Promise<SeedTransaction[]> {
  return db
    .select({
      id: bankTransactions.id,
      bankAccountId: bankTransactions.bankAccountId,
      description: bankTransactions.description,
      amount: bankTransactions.amount,
      side: bankTransactions.side,
      category: bankTransactions.category,
      customerId: invoices.customerId,
      customerName: customers.name,
    })
    .from(bankTransactions)
    .leftJoin(invoices, eq(bankTransactions.matchedInvoiceId, invoices.id))
    .leftJoin(customers, eq(invoices.customerId, customers.id));
}

async function loadExistingRules(): Promise<ExistingRule[]> {
  try {
    return await db
      .select({
        bankAccountId: bankRules.bankAccountId,
        side: bankRules.side,
        matchType: bankRules.matchType,
        pattern: bankRules.pattern,
      })
      .from(bankRules);
  } catch (error) {
    const code = (error as { cause?: { code?: string } }).cause?.code;
    const isMissingTable = code === "42P01";
    if (!APPLY && isMissingTable) {
      console.log("bank_rules table not found (migration not applied yet) — assuming no existing rules.\n");
      return [];
    }
    throw error;
  }
}

async function insertRules(rules: ScoredRule[]) {
  await db.insert(bankRules).values(
    rules.map((rule) => ({
      bankAccountId: rule.bankAccountId,
      side: rule.side,
      matchType: rule.matchType,
      pattern: rule.pattern,
      amountMin: rule.amountMin,
      amountMax: rule.amountMax,
      category: rule.category,
      matchedCustomerId: rule.matchedCustomerId,
      priority: rule.priority,
      autoPost: rule.autoPost,
      createdBy: SYSTEM_ACTOR_ID,
    })),
  );
}

async function buildProposal() {
  const [banks, transactions, existing] = await Promise.all([
    loadBanks(),
    loadTransactions(),
    loadExistingRules(),
  ]);
  const bankIdByCode = new Map(banks.map((bank) => [bank.code, bank.id]));
  const bankCodeById = new Map(banks.map((bank) => [bank.id, bank.code]));

  const fixed = resolveBankIds(FIXED_RULES, bankIdByCode);
  const derived = resolveBankIds(
    deriveRules(transactions, bankCodeById),
    bankIdByCode,
  );

  const fixedResult = dedupeRules(fixed, existing);
  const derivedWithTokens = dropDerivedWithFewLiteralTokens(derived);
  const derivedUncovered = dropDerivedCoveredByFixed(
    derivedWithTokens.kept,
    fixedResult.kept,
    transactions,
  );
  const derivedResult = dedupeRules(derivedUncovered.kept, [
    ...existing,
    ...fixedResult.kept,
  ]);
  const derivedAgreeing = dropLowAgreementRules(
    scoreRules(derivedResult.kept, transactions),
  );
  const derivedDistinct = dedupeBySameMatchedTransactions(
    derivedAgreeing.kept,
    transactions,
  );

  const proposed = [
    ...scoreRules(fixedResult.kept, transactions),
    ...derivedDistinct.kept,
  ].sort((a, b) => b.matchedRows - a.matchedRows);

  return {
    proposed,
    fixedCount: fixedResult.kept.length,
    derivedCount: derivedDistinct.kept.length,
    scannedCount: transactions.length,
    existingCount: existing.length,
    dropped: [
      ...fixedResult.dropped,
      ...derivedWithTokens.dropped,
      ...derivedUncovered.dropped,
      ...derivedResult.dropped,
      ...derivedAgreeing.dropped,
      ...derivedDistinct.dropped,
    ],
  };
}

async function main() {
  console.log(
    APPLY ? "APPLY mode — rules will be inserted" : "DRY-RUN (pass --apply to insert)",
  );

  const report = await buildProposal();
  const { proposed } = report;

  console.log(
    `Scanned ${report.scannedCount} bank transactions, ${report.existingCount} existing rules.`,
  );
  console.log(
    `Proposed rules: ${proposed.length} (${report.fixedCount} fixed, ${report.derivedCount} derived)\n`,
  );
  printRules(proposed);
  printDropped(report.dropped);

  if (!APPLY) {
    console.log("\nDry-run only; nothing was written.");
    process.exit(0);
  }
  if (proposed.length > 0) await insertRules(proposed);
  console.log(`\nInserted ${proposed.length} rules.`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
