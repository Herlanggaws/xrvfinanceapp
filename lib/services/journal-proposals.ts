import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { accounts, journalProposals, projects } from "@/db/schema";
import { BANK_COA_CODES } from "@/lib/bank-categories";
import { createBalancedJournal } from "@/lib/journals";
import { assertPeriodOpen } from "@/lib/journal-guards";
import { MAX_REASON_LENGTH, type JournalProposalLine } from "@/lib/proposals";
import { parseIsoDate } from "@/lib/services/journals";

const MAX_MEMO_LENGTH = 200;
const MAX_REF_LENGTH = 120;
const MIN_LINES = 2;
const MAX_LINES = 20;

export type JournalProposalInput = {
  date: string;
  memo: string;
  ref?: string | null;
  lines: JournalProposalLine[];
  reason: string;
};

export type NormalizedJournalProposal = {
  entryDate: string;
  memo: string;
  refNumber: string | null;
  projectCode: string | null;
  lines: JournalProposalLine[];
  reason: string;
};

function requireText(value: string | null | undefined, label: string, max: number): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed) throw new Error(`${label} is required`);
  if (trimmed.length > max) throw new Error(`${label} is longer than ${max} characters`);
  return trimmed;
}

function isRupiah(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function normalizeLine(line: JournalProposalLine, position: number): JournalProposalLine {
  const label = `Line ${position}`;
  if (!isRupiah(line.dr) || !isRupiah(line.cr)) {
    throw new Error(`${label}: dr and cr must be whole rupiah, zero or more`);
  }
  if ((line.dr > 0) === (line.cr > 0)) {
    throw new Error(`${label}: exactly one of dr or cr must be above zero`);
  }
  const account = line.account.trim();
  if (!account) throw new Error(`${label}: account is required`);
  return { account, dr: line.dr, cr: line.cr, project: line.project?.trim() || null };
}

function assertBalanced(lines: JournalProposalLine[]) {
  const debit = lines.reduce((sum, line) => sum + line.dr, 0);
  const credit = lines.reduce((sum, line) => sum + line.cr, 0);
  if (debit !== credit) {
    throw new Error(`Unbalanced journal: dr ${debit} != cr ${credit}`);
  }
}

async function assertPostableAccounts(lines: JournalProposalLine[]) {
  const codes = [...new Set(lines.map((line) => line.account))];
  const rows = await db.select().from(accounts).where(inArray(accounts.code, codes));
  const byCode = new Map(rows.map((row) => [row.code, row]));

  for (const code of codes) {
    const account = byCode.get(code);
    if (!account) throw new Error(`Unknown account ${code}`);
    if (account.isHeader) throw new Error(`${code} is a header account`);
    if (!account.isActive) throw new Error(`${code} is inactive`);
    if ((BANK_COA_CODES as readonly string[]).includes(code)) {
      throw new Error(`${code} is a bank account; bank movements go through categorization`);
    }
  }
}

/** The journal path stores one project label per entry, so mixed projects cannot be posted. */
async function resolveProjectCode(lines: JournalProposalLine[]): Promise<string | null> {
  const codes = [...new Set(lines.map((line) => line.project).filter(Boolean))] as string[];
  if (codes.length > 1) throw new Error("All lines must share one project");
  if (codes.length === 0) return null;

  const project = await db.query.projects.findFirst({
    where: and(eq(projects.code, codes[0]), eq(projects.isArchived, false)),
  });
  if (!project) throw new Error(`Unknown or archived project ${codes[0]}`);
  return project.code;
}

export async function normalizeJournalProposal(
  input: JournalProposalInput,
): Promise<NormalizedJournalProposal> {
  const entryDate = parseIsoDate(input.date);
  if (!entryDate) throw new Error("date must be a valid YYYY-MM-DD");
  await assertPeriodOpen(entryDate);

  if (input.lines.length < MIN_LINES || input.lines.length > MAX_LINES) {
    throw new Error(`A journal needs ${MIN_LINES}-${MAX_LINES} lines`);
  }
  const lines = input.lines.map((line, index) => normalizeLine(line, index + 1));
  assertBalanced(lines);
  await assertPostableAccounts(lines);

  return {
    entryDate,
    memo: requireText(input.memo, "memo", MAX_MEMO_LENGTH),
    refNumber: input.ref?.trim() ? requireText(input.ref, "ref", MAX_REF_LENGTH) : null,
    projectCode: await resolveProjectCode(lines),
    lines,
    reason: requireText(input.reason, "reason", MAX_REASON_LENGTH),
  };
}

async function assertRefNotPending(refNumber: string | null) {
  if (!refNumber) return;
  const existing = await db.query.journalProposals.findFirst({
    where: and(
      eq(journalProposals.refNumber, refNumber),
      eq(journalProposals.status, "pending"),
    ),
  });
  if (existing) throw new Error(`A pending proposal already uses ref ${refNumber}`);
}

export async function createJournalProposal(input: JournalProposalInput, proposedBy: string) {
  const proposal = await normalizeJournalProposal(input);
  await assertRefNotPending(proposal.refNumber);

  const [row] = await db
    .insert(journalProposals)
    .values({
      entryDate: proposal.entryDate,
      refNumber: proposal.refNumber,
      memo: proposal.memo,
      projectCode: proposal.projectCode,
      lines: proposal.lines,
      reason: proposal.reason,
      proposedBy,
    })
    .returning({ id: journalProposals.id });
  return row.id;
}

async function findPending(id: string) {
  const row = await db.query.journalProposals.findFirst({
    where: and(eq(journalProposals.id, id), eq(journalProposals.status, "pending")),
  });
  if (!row) throw new Error("No pending journal proposal with this id");
  return row;
}

export async function updateJournalProposal(id: string, input: JournalProposalInput) {
  await findPending(id);
  const proposal = await normalizeJournalProposal(input);

  await db
    .update(journalProposals)
    .set({
      entryDate: proposal.entryDate,
      refNumber: proposal.refNumber,
      memo: proposal.memo,
      projectCode: proposal.projectCode,
      lines: proposal.lines,
      reason: proposal.reason,
    })
    .where(and(eq(journalProposals.id, id), eq(journalProposals.status, "pending")));
}

/** Claim, post and link in one transaction so a failed post leaves the proposal pending. */
export async function approveJournalProposal(id: string, actorId: string) {
  const pending = await findPending(id);

  return db.transaction(async (tx) => {
    const [claimed] = await tx
      .update(journalProposals)
      .set({ status: "approved", resolvedBy: actorId, resolvedAt: new Date() })
      .where(and(eq(journalProposals.id, id), eq(journalProposals.status, "pending")))
      .returning({ id: journalProposals.id });
    if (!claimed) throw new Error("Proposal was already resolved");

    const entry = await createBalancedJournal(
      {
        entryDate: pending.entryDate,
        refNumber: pending.refNumber,
        memo: pending.memo,
        projectLabel: pending.projectCode,
        sourceType: "manual",
        createdBy: actorId,
        lines: pending.lines.map((line) => ({
          accountCode: line.account,
          debit: line.dr,
          credit: line.cr,
        })),
      },
      tx,
    );

    await tx
      .update(journalProposals)
      .set({ journalEntryId: entry.id })
      .where(eq(journalProposals.id, id));
    return entry;
  });
}

export async function rejectJournalProposal(id: string, reason: string, actorId: string) {
  const rejectReason = requireText(reason, "A reject reason", MAX_REASON_LENGTH);
  await findPending(id);

  await db
    .update(journalProposals)
    .set({
      status: "rejected",
      rejectReason,
      resolvedBy: actorId,
      resolvedAt: new Date(),
    })
    .where(and(eq(journalProposals.id, id), eq(journalProposals.status, "pending")));
}
