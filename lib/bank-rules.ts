export const BANK_RULE_MATCH_TYPES = ["contains", "regex"] as const;

export type BankRuleMatchType = (typeof BANK_RULE_MATCH_TYPES)[number];

export const AUTO_POST_MIN_APPROVALS = 3;

export type BankRuleCriteria = {
  bankAccountId: string | null;
  side: "CR" | "DB" | null;
  matchType: BankRuleMatchType;
  pattern: string;
  amountMin: number | null;
  amountMax: number | null;
};

export type MatchableBankTransaction = {
  bankAccountId: string;
  side: "CR" | "DB";
  description: string;
  amount: number;
};

export function isBankRuleMatchType(value: string): value is BankRuleMatchType {
  return (BANK_RULE_MATCH_TYPES as readonly string[]).includes(value);
}

export function escapeRegexLiteral(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function compileDescriptionTest(
  matchType: BankRuleMatchType,
  pattern: string,
): (description: string) => boolean {
  if (matchType === "regex") {
    const compiled = new RegExp(pattern, "i");
    return (description) => compiled.test(description);
  }
  const needle = pattern.toLowerCase();
  return (description) => description.toLowerCase().includes(needle);
}

/** Throws when the pattern is empty or the regex does not compile. */
export function assertValidBankRulePattern(
  matchType: BankRuleMatchType,
  pattern: string,
): void {
  if (!pattern.trim()) throw new Error("Pattern is required");
  try {
    compileDescriptionTest(matchType, pattern);
  } catch {
    throw new Error(`Invalid regex pattern: ${pattern}`);
  }
}

export function createBankRuleMatcher(
  rule: BankRuleCriteria,
): (txn: MatchableBankTransaction) => boolean {
  const descriptionMatches = compileDescriptionTest(
    rule.matchType,
    rule.pattern,
  );

  return (txn) => {
    if (rule.bankAccountId && rule.bankAccountId !== txn.bankAccountId) {
      return false;
    }
    if (rule.side && rule.side !== txn.side) return false;
    if (rule.amountMin != null && txn.amount < rule.amountMin) return false;
    if (rule.amountMax != null && txn.amount > rule.amountMax) return false;
    return descriptionMatches(txn.description);
  };
}
