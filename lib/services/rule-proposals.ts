import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { bankAccounts, bankRules, customers } from "@/db/schema";
import { isAssignableBankCategory, type BankTxnCategory } from "@/lib/bank-categories";
import {
  assertValidBankRulePattern,
  isBankRuleMatchType,
} from "@/lib/bank-rules";
import { MAX_REASON_LENGTH } from "@/lib/proposals";

const MAX_PATTERN_LENGTH = 200;
const PROPOSED_RULE_PRIORITY = 100;

export type RuleProposalInput = {
  pattern: string;
  matchType: string;
  bank?: string | null;
  side?: "CR" | "DB" | null;
  category: string;
  customer?: string | null;
  reason?: string | null;
};

async function resolveBankAccountId(bankCode: string | null | undefined) {
  if (!bankCode) return null;
  const bank = await db.query.bankAccounts.findFirst({
    where: eq(bankAccounts.code, bankCode.trim().toUpperCase()),
  });
  if (!bank) throw new Error(`Unknown bank code ${bankCode}`);
  return bank.id;
}

async function resolveCustomerId(name: string | null | undefined) {
  if (!name) return null;
  const matches = await db
    .select({ id: customers.id })
    .from(customers)
    .where(and(isNull(customers.deletedAt), sql`lower(${customers.name}) = lower(${name.trim()})`))
    .limit(2);
  if (matches.length !== 1) throw new Error(`Customer "${name}" not found (exact name needed)`);
  return matches[0].id;
}

async function assertNotDuplicate(rule: {
  pattern: string;
  matchType: "contains" | "regex";
  bankAccountId: string | null;
  side: "CR" | "DB" | null;
  category: BankTxnCategory;
}) {
  const sameBank = rule.bankAccountId
    ? eq(bankRules.bankAccountId, rule.bankAccountId)
    : isNull(bankRules.bankAccountId);
  const sameSide = rule.side ? eq(bankRules.side, rule.side) : isNull(bankRules.side);

  const [existing] = await db
    .select({ id: bankRules.id })
    .from(bankRules)
    .where(
      and(
        inArray(bankRules.status, ["pending", "active"]),
        eq(bankRules.matchType, rule.matchType),
        sql`lower(${bankRules.pattern}) = lower(${rule.pattern})`,
        eq(bankRules.category, rule.category),
        sameBank,
        sameSide,
      ),
    )
    .limit(1);
  if (existing) throw new Error("An equivalent rule is already pending or active");
}

/** The rule stays inert (status pending, inactive, no auto post) until a user approves it. */
export async function proposeRule(input: RuleProposalInput, proposedBy: string) {
  if (!isBankRuleMatchType(input.matchType)) throw new Error("matchType must be contains or regex");
  if (!isAssignableBankCategory(input.category)) throw new Error(`Unknown category ${input.category}`);

  const pattern = input.pattern.trim();
  if (pattern.length > MAX_PATTERN_LENGTH) throw new Error("pattern is too long");
  assertValidBankRulePattern(input.matchType, pattern);

  const isPaymentCategory = input.category === "invoice_payment";
  if (input.customer && !isPaymentCategory) {
    throw new Error("customer only applies to invoice_payment rules");
  }

  const bankAccountId = await resolveBankAccountId(input.bank);
  const side = input.side ?? null;
  await assertNotDuplicate({ pattern, matchType: input.matchType, bankAccountId, side, category: input.category });

  const [row] = await db
    .insert(bankRules)
    .values({
      bankAccountId,
      side,
      matchType: input.matchType,
      pattern,
      category: input.category,
      matchedCustomerId: await resolveCustomerId(input.customer),
      priority: PROPOSED_RULE_PRIORITY,
      active: false,
      autoPost: false,
      status: "pending",
      proposalReason: input.reason?.trim().slice(0, MAX_REASON_LENGTH) || null,
      createdBy: proposedBy,
    })
    .returning({ id: bankRules.id });
  return row.id;
}

async function assertPending(id: string) {
  const rule = await db.query.bankRules.findFirst({
    where: and(eq(bankRules.id, id), eq(bankRules.status, "pending")),
  });
  if (!rule) throw new Error("No pending rule proposal with this id");
}

export async function approveRuleProposal(id: string) {
  await assertPending(id);
  await db
    .update(bankRules)
    .set({ status: "active", active: true })
    .where(and(eq(bankRules.id, id), eq(bankRules.status, "pending")));
}

export async function rejectRuleProposal(id: string, reason: string) {
  const rejectReason = reason.trim().slice(0, MAX_REASON_LENGTH);
  if (!rejectReason) throw new Error("A reject reason is required");
  await assertPending(id);

  await db
    .update(bankRules)
    .set({ status: "rejected", active: false, rejectReason })
    .where(and(eq(bankRules.id, id), eq(bankRules.status, "pending")));
}
