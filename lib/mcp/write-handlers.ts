import { CLAUDE_ACTOR_ID } from "@/lib/system-actor";
import type { JournalProposalLine } from "@/lib/proposals";
import { proposeCategorization } from "@/lib/services/bank-proposals";
import { createJournalProposal } from "@/lib/services/journal-proposals";
import { proposeRule, type RuleProposalInput } from "@/lib/services/rule-proposals";
import { importStatement } from "@/lib/services/statement-import";

export type CategorizationItem = {
  id: string;
  category: string;
  invoiceId?: string;
  taxWithheld?: number;
  reason: string;
};

type RejectedItem = { id: string; error: string };

export async function handleImportStatement(input: {
  bankCode: string;
  filename: string;
  fileBase64: string;
}): Promise<string> {
  const result = await importStatement({
    bankCode: input.bankCode,
    fileName: input.filename,
    fileBase64: input.fileBase64,
    actorId: CLAUDE_ACTOR_ID,
  });
  return JSON.stringify(result);
}

async function proposeOne(item: CategorizationItem): Promise<RejectedItem | null> {
  try {
    await proposeCategorization({ ...item, proposedBy: CLAUDE_ACTOR_ID });
    return null;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { id: item.id, error: message };
  }
}

/** Items are independent: one bad row never blocks the rest of the batch. */
export async function handleProposeCategorizations(items: CategorizationItem[]): Promise<string> {
  const rejected: RejectedItem[] = [];
  for (const item of items) {
    const failure = await proposeOne(item);
    if (failure) rejected.push(failure);
  }
  return JSON.stringify({ ok: items.length - rejected.length, rejected });
}

export async function handleProposeJournal(input: {
  date: string;
  memo: string;
  ref?: string;
  lines: JournalProposalLine[];
  reason: string;
}): Promise<string> {
  const id = await createJournalProposal(input, CLAUDE_ACTOR_ID);
  return JSON.stringify({ id, status: "pending" });
}

export async function handleProposeRule(input: RuleProposalInput): Promise<string> {
  const id = await proposeRule(input, CLAUDE_ACTOR_ID);
  return JSON.stringify({ id, status: "pending" });
}
