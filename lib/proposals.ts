export const PROPOSAL_STATUSES = ["pending", "approved", "rejected"] as const;

export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const BANK_RULE_STATUSES = ["pending", "active", "rejected"] as const;

export type BankRuleStatus = (typeof BANK_RULE_STATUSES)[number];

/** One line of a proposed journal, exactly as the agent submitted it. */
export type JournalProposalLine = {
  account: string;
  dr: number;
  cr: number;
  project?: string | null;
};

export const MAX_REASON_LENGTH = 200;
