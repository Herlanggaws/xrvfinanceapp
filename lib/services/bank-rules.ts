import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  bankAccounts,
  bankRules,
  bankTransactions,
  customers,
  invoices,
} from "@/db/schema";
import {
  BANK_CATEGORIES_WITH_JOURNAL_RULE,
  bankCategoryJournalRule,
  isBankTxnCategory,
  type BankTxnCategory,
} from "@/lib/bank-categories";
import {
  assertValidBankRulePattern,
  AUTO_POST_MIN_APPROVALS,
  createBankRuleMatcher,
  isBankRuleMatchType,
  type BankRuleMatchType,
} from "@/lib/bank-rules";
import type { DbExecutor } from "@/lib/journals";
import { categorizeBankTransaction } from "@/lib/services/bank";
import { SYSTEM_ACTOR_ID } from "@/lib/system-actor";

type BankRule = typeof bankRules.$inferSelect;
type BankTransaction = typeof bankTransactions.$inferSelect;

type RuleMatch = { txn: BankTransaction; rule: BankRule };

export type ApplyBankRulesOptions = {
  /** Who is credited with the proposals; defaults to the system actor. */
  proposedBy?: string;
  /** Callers that must never post journals (the agent API) pass false. */
  allowAutoPost?: boolean;
};

export type ApplyBankRulesResult = {
  proposed: number;
  autoPosted: number;
  autoPostFailures: Array<{ id: string; error: string }>;
};

export async function listBankRules() {
  const rows = await db
    .select({
      rule: bankRules,
      bankAccountName: bankAccounts.name,
      customerName: customers.name,
    })
    .from(bankRules)
    .leftJoin(bankAccounts, eq(bankRules.bankAccountId, bankAccounts.id))
    .leftJoin(customers, eq(bankRules.matchedCustomerId, customers.id))
    .where(eq(bankRules.status, "active"))
    .orderBy(
      desc(bankRules.active),
      desc(bankRules.priority),
      asc(bankRules.createdAt),
    );

  return rows.map((row) => ({
    ...row.rule,
    bankAccountName: row.bankAccountName,
    customerName: row.customerName,
  }));
}

type UpdateBankRuleInput = {
  id: string;
  bankAccountId: string | null;
  side: "CR" | "DB" | null;
  matchType: string;
  pattern: string;
  amountMin: number | null;
  amountMax: number | null;
  category: string;
  matchedCustomerId: string | null;
  priority: number;
  autoPost: boolean;
};

type ValidatedRuleFields = {
  matchType: BankRuleMatchType;
  pattern: string;
  category: BankTxnCategory;
};

function validateRuleFields(input: UpdateBankRuleInput): ValidatedRuleFields {
  if (!isBankRuleMatchType(input.matchType)) {
    throw new Error("Match type must be contains or regex");
  }
  if (!isBankTxnCategory(input.category) || input.category === "uncategorized") {
    throw new Error("Pick a valid category");
  }
  const pattern = input.pattern.trim();
  assertValidBankRulePattern(input.matchType, pattern);

  const { amountMin, amountMax } = input;
  if ((amountMin != null && amountMin < 0) || (amountMax != null && amountMax < 0)) {
    throw new Error("Amount range cannot be negative");
  }
  if (amountMin != null && amountMax != null && amountMin > amountMax) {
    throw new Error("Amount min cannot exceed amount max");
  }
  if (!Number.isInteger(input.priority)) {
    throw new Error("Priority must be a whole number");
  }
  const canAutoPost = BANK_CATEGORIES_WITH_JOURNAL_RULE.includes(input.category);
  if (input.autoPost && !canAutoPost) {
    throw new Error("Auto post needs a category that has an auto-journal");
  }

  return { matchType: input.matchType, pattern, category: input.category };
}

function changesWhatRuleMatches(
  existing: BankRule,
  next: UpdateBankRuleInput,
  fields: ValidatedRuleFields,
): boolean {
  return (
    existing.bankAccountId !== next.bankAccountId ||
    existing.side !== next.side ||
    existing.matchType !== fields.matchType ||
    existing.pattern !== fields.pattern ||
    existing.amountMin !== next.amountMin ||
    existing.amountMax !== next.amountMax ||
    existing.category !== fields.category
  );
}

export async function updateBankRule(input: UpdateBankRuleInput) {
  if (!input.id) throw new Error("Rule id is required");
  const fields = validateRuleFields(input);

  const existing = await db.query.bankRules.findFirst({
    where: eq(bankRules.id, input.id),
  });
  if (!existing) throw new Error("Bank rule not found");

  // Approvals were earned by the old definition; auto_post must be re-earned.
  const approvedCount = changesWhatRuleMatches(existing, input, fields)
    ? 0
    : existing.approvedCount;

  const [row] = await db
    .update(bankRules)
    .set({
      bankAccountId: input.bankAccountId,
      side: input.side,
      matchType: fields.matchType,
      pattern: fields.pattern,
      amountMin: input.amountMin,
      amountMax: input.amountMax,
      category: fields.category,
      matchedCustomerId: input.matchedCustomerId,
      priority: input.priority,
      autoPost: input.autoPost,
      approvedCount,
    })
    .where(eq(bankRules.id, input.id))
    .returning();
  return row;
}

export async function setBankRuleActive(input: { id: string; active: boolean }) {
  if (!input.id) throw new Error("Rule id is required");
  const [row] = await db
    .update(bankRules)
    .set({ active: input.active })
    .where(eq(bankRules.id, input.id))
    .returning();
  if (!row) throw new Error("Bank rule not found");
  return row;
}

async function listActiveRulesByPriority(): Promise<BankRule[]> {
  return db
    .select()
    .from(bankRules)
    .where(and(eq(bankRules.active, true), eq(bankRules.status, "active")))
    .orderBy(desc(bankRules.priority), asc(bankRules.createdAt), asc(bankRules.id));
}

function matchTransactionsToRules(
  rules: BankRule[],
  txns: BankTransaction[],
): RuleMatch[] {
  const matchers = rules.flatMap((rule) => {
    try {
      return [{ rule, matches: createBankRuleMatcher(rule) }];
    } catch {
      return [];
    }
  });

  return txns.flatMap((txn) => {
    const hit = matchers.find((matcher) =>
      matcher.matches({
        bankAccountId: txn.bankAccountId,
        side: txn.side,
        description: txn.description,
        amount: txn.amount,
      }),
    );
    return hit ? [{ txn, rule: hit.rule }] : [];
  });
}

async function findUniqueOpenInvoiceId(
  executor: DbExecutor,
  customerId: string,
  amount: number,
): Promise<string | null> {
  const candidates = await executor
    .select({ id: invoices.id })
    .from(invoices)
    .where(
      and(
        eq(invoices.customerId, customerId),
        eq(invoices.paymentStatus, "BL"),
        eq(invoices.isVoided, false),
        sql`${invoices.amount} - ${invoices.amountPaid} = ${amount}`,
      ),
    )
    .limit(2);
  return candidates.length === 1 ? candidates[0].id : null;
}

async function resolveProposedInvoiceId(
  executor: DbExecutor,
  match: RuleMatch,
): Promise<string | null> {
  const { rule, txn } = match;
  const needsInvoice =
    rule.category === "invoice_payment" &&
    txn.side === "CR" &&
    rule.matchedCustomerId != null;
  if (!needsInvoice) return null;
  return findUniqueOpenInvoiceId(executor, rule.matchedCustomerId!, txn.amount);
}

function proposalReason(rule: BankRule): string {
  return `rule "${rule.pattern}"`.slice(0, 160);
}

async function saveProposals(matches: RuleMatch[], proposedBy: string) {
  await db.transaction(async (tx) => {
    for (const match of matches) {
      await tx
        .update(bankTransactions)
        .set({
          proposedCategory: match.rule.category,
          proposedInvoiceId: await resolveProposedInvoiceId(tx, match),
          proposedBy,
          proposedReason: proposalReason(match.rule),
          proposedRuleId: match.rule.id,
        })
        .where(eq(bankTransactions.id, match.txn.id));
    }

    const hitsByRuleId = new Map<string, number>();
    for (const { rule } of matches) {
      hitsByRuleId.set(rule.id, (hitsByRuleId.get(rule.id) ?? 0) + 1);
    }
    for (const [ruleId, hits] of hitsByRuleId) {
      await tx
        .update(bankRules)
        .set({ hitCount: sql`${bankRules.hitCount} + ${hits}` })
        .where(eq(bankRules.id, ruleId));
    }
  });
}

function canAutoPost({ rule, txn }: RuleMatch): boolean {
  return (
    rule.autoPost &&
    rule.approvedCount >= AUTO_POST_MIN_APPROVALS &&
    bankCategoryJournalRule(rule.category, txn.side) != null
  );
}

// Detaching the rule keeps a later manual re-save from counting as an approval.
async function markProposalAutoPosted({ txn, rule }: RuleMatch) {
  await db
    .update(bankTransactions)
    .set({
      proposedRuleId: null,
      proposedReason: `Auto-posted by ${proposalReason(rule)}`.slice(0, 200),
    })
    .where(eq(bankTransactions.id, txn.id));
}

async function autoPostMatches(matches: RuleMatch[]) {
  let autoPosted = 0;
  const autoPostFailures: ApplyBankRulesResult["autoPostFailures"] = [];

  for (const match of matches.filter(canAutoPost)) {
    try {
      await categorizeBankTransaction({
        id: match.txn.id,
        category: match.rule.category,
        actorId: SYSTEM_ACTOR_ID,
      });
      await markProposalAutoPosted(match);
      autoPosted += 1;
    } catch (error) {
      autoPostFailures.push({
        id: match.txn.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return { autoPosted, autoPostFailures };
}

/**
 * Fills proposed_* on freshly imported rows. Only rules with auto_post and
 * enough approvals go on to the regular categorize path; everything else
 * waits for a human.
 */
export async function applyBankRules(
  newIds: string[],
  options: ApplyBankRulesOptions = {},
): Promise<ApplyBankRulesResult> {
  const noMatches = { proposed: 0, autoPosted: 0, autoPostFailures: [] };
  if (newIds.length === 0) return noMatches;

  const [rules, txns] = await Promise.all([
    listActiveRulesByPriority(),
    db
      .select()
      .from(bankTransactions)
      .where(
        and(
          inArray(bankTransactions.id, newIds),
          eq(bankTransactions.category, "uncategorized"),
        ),
      ),
  ]);

  const matches = matchTransactionsToRules(rules, txns);
  if (matches.length === 0) return noMatches;

  await saveProposals(matches, options.proposedBy ?? SYSTEM_ACTOR_ID);
  const autoPostResult =
    options.allowAutoPost === false
      ? { autoPosted: 0, autoPostFailures: [] }
      : await autoPostMatches(matches);
  return { proposed: matches.length, ...autoPostResult };
}

/**
 * Counts a human categorization as an approval of the rule that proposed it.
 * Clearing proposed_rule_id makes repeated saves of the same row count once.
 */
export async function recordBankRuleApproval(input: {
  transactionId: string;
  category: BankTxnCategory;
}) {
  await db.transaction(async (tx) => {
    const txn = await tx.query.bankTransactions.findFirst({
      where: eq(bankTransactions.id, input.transactionId),
    });
    const ruleId = txn?.proposedRuleId;
    if (!ruleId || txn.proposedCategory !== input.category) return;

    const [claimed] = await tx
      .update(bankTransactions)
      .set({ proposedRuleId: null })
      .where(
        and(
          eq(bankTransactions.id, txn.id),
          eq(bankTransactions.proposedRuleId, ruleId),
        ),
      )
      .returning({ id: bankTransactions.id });
    if (!claimed) return;

    await tx
      .update(bankRules)
      .set({ approvedCount: sql`${bankRules.approvedCount} + 1` })
      .where(eq(bankRules.id, ruleId));
  });
}
