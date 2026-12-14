"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/actions/auth";
import {
  actionError,
  actionOk,
  type ActionResult,
} from "@/lib/actions/result";
import { toRupiah } from "@/lib/money";
import type { JournalProposalLine } from "@/lib/proposals";
import {
  approveBankProposal,
  rejectBankProposal,
  updateBankProposal,
} from "@/lib/services/bank-proposals";
import {
  approveJournalProposal,
  rejectJournalProposal,
  updateJournalProposal,
} from "@/lib/services/journal-proposals";
import {
  approveRuleProposal,
  rejectRuleProposal,
} from "@/lib/services/rule-proposals";
import {
  approveAllPending,
  type ReviewKind,
} from "@/lib/services/review";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function reviewKind(formData: FormData): ReviewKind {
  const kind = text(formData, "kind");
  if (kind === "bank" || kind === "journal" || kind === "rule") return kind;
  throw new Error("Unknown proposal kind");
}

function refreshDashboard() {
  revalidatePath("/dashboard", "layout");
}

function parseJournalLines(formData: FormData): JournalProposalLine[] {
  const raw = JSON.parse(text(formData, "lines") || "[]") as Array<{
    account: string;
    dr: number | string;
    cr: number | string;
    project?: string | null;
  }>;
  return raw.map((line) => ({
    account: line.account,
    dr: toRupiah(line.dr),
    cr: toRupiah(line.cr),
    project: line.project || null,
  }));
}

export async function approveProposalAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const kind = reviewKind(formData);
    const id = text(formData, "id");

    if (kind === "rule") await approveRuleProposal(id);
    if (kind === "journal") await approveJournalProposal(id, user.id);
    if (kind === "bank") {
      const result = await approveBankProposal(id, user.id);
      refreshDashboard();
      return actionOk(result.warning);
    }
    refreshDashboard();
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to approve proposal");
  }
}

export async function rejectProposalAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const kind = reviewKind(formData);
    const id = text(formData, "id");
    const reason = text(formData, "reason");

    if (kind === "bank") await rejectBankProposal(id, reason);
    if (kind === "journal") await rejectJournalProposal(id, reason, user.id);
    if (kind === "rule") await rejectRuleProposal(id, reason);
    refreshDashboard();
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to reject proposal");
  }
}

export async function updateBankProposalAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    const taxRaw = text(formData, "taxWithheld");
    await updateBankProposal(text(formData, "id"), {
      category: text(formData, "category"),
      invoiceId: text(formData, "invoiceId") || null,
      taxWithheld: taxRaw ? toRupiah(taxRaw) : null,
    });
    refreshDashboard();
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to update proposal");
  }
}

export async function updateJournalProposalAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    await updateJournalProposal(text(formData, "id"), {
      date: text(formData, "date"),
      ref: text(formData, "ref") || null,
      memo: text(formData, "memo"),
      reason: text(formData, "reason"),
      lines: parseJournalLines(formData),
    });
    refreshDashboard();
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to update journal proposal");
  }
}

export async function approveAllProposalsAction(): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const result = await approveAllPending(user.id);
    refreshDashboard();

    if (result.failures.length === 0) return actionOk();
    const first = result.failures[0];
    return {
      ok: false,
      error: `Approved ${result.approved}, ${result.failures.length} failed (first: ${first.kind} — ${first.error})`,
    };
  } catch (error) {
    return actionError(error, "Failed to approve all proposals");
  }
}
