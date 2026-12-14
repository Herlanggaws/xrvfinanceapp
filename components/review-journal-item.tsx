"use client";

import { useMemo, useState } from "react";
import { updateJournalProposalAction } from "@/lib/actions/review";
import { formatIdr } from "@/lib/money";
import type { JournalProposalLine } from "@/lib/proposals";
import { ReviewApproveButton } from "@/components/review-approve-button";
import { ReviewRejectDialog } from "@/components/review-reject-dialog";
import { ToastActionForm } from "@/components/toast-action-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const NATIVE_SELECT_CLASS =
  "flex h-10 w-full rounded-md border border-stone-300 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2";

export type ReviewAccountOption = { code: string; name: string };

export type ReviewJournalProposal = {
  id: string;
  entryDate: string;
  refNumber: string | null;
  memo: string | null;
  projectCode: string | null;
  lines: JournalProposalLine[];
  reason: string;
  proposer: string;
  totalAmount: number;
};

type EditableLine = { account: string; dr: string; cr: string; project: string };

function toEditableLines(lines: JournalProposalLine[]): EditableLine[] {
  return lines.map((line) => ({
    account: line.account,
    dr: line.dr ? String(line.dr) : "",
    cr: line.cr ? String(line.cr) : "",
    project: line.project ?? "",
  }));
}

function EditJournalProposalDialog({
  proposal,
  accounts,
}: {
  proposal: ReviewJournalProposal;
  accounts: ReviewAccountOption[];
}) {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState(() => toEditableLines(proposal.lines));
  const fieldId = (name: string) => `review-journal-${proposal.id}-${name}`;

  const totals = useMemo(() => {
    const debit = lines.reduce((sum, line) => sum + Number(line.dr || 0), 0);
    const credit = lines.reduce((sum, line) => sum + Number(line.cr || 0), 0);
    return { debit, credit, isBalanced: debit === credit && debit > 0 };
  }, [lines]);

  function changeLine(index: number, patch: Partial<EditableLine>) {
    setLines(lines.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Edit journal proposal</DialogTitle>
          <DialogDescription>
            Saving keeps the proposal pending; approve it afterwards.
          </DialogDescription>
        </DialogHeader>
        <ToastActionForm
          action={updateJournalProposalAction}
          successMessage="Proposal updated"
          className="grid gap-4"
          onSuccess={() => setOpen(false)}
        >
          <input type="hidden" name="id" value={proposal.id} />
          <input type="hidden" name="reason" value={proposal.reason} />
          <input type="hidden" name="lines" value={JSON.stringify(lines)} />
          <div className="grid gap-3 md:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor={fieldId("date")}>Date</Label>
              <Input id={fieldId("date")} name="date" type="date" required defaultValue={proposal.entryDate} />
            </div>
            <div className="space-y-2">
              <Label htmlFor={fieldId("ref")}>Ref</Label>
              <Input id={fieldId("ref")} name="ref" defaultValue={proposal.refNumber ?? ""} />
            </div>
            <div className="space-y-2">
              <Label htmlFor={fieldId("memo")}>Memo</Label>
              <Input id={fieldId("memo")} name="memo" required defaultValue={proposal.memo ?? ""} />
            </div>
          </div>
          <div className="space-y-2">
            {lines.map((line, index) => (
              <div key={index} className="grid gap-2 md:grid-cols-[2fr_1fr_1fr_auto]">
                <select
                  aria-label={`Line ${index + 1} account`}
                  value={line.account}
                  onChange={(e) => changeLine(index, { account: e.target.value })}
                  className={NATIVE_SELECT_CLASS}
                >
                  {accounts.map((account) => (
                    <option key={account.code} value={account.code}>
                      {account.code} — {account.name}
                    </option>
                  ))}
                </select>
                <Input
                  aria-label={`Line ${index + 1} debit`}
                  type="number"
                  min={0}
                  placeholder="Debit"
                  value={line.dr}
                  onChange={(e) => changeLine(index, { dr: e.target.value, cr: "" })}
                />
                <Input
                  aria-label={`Line ${index + 1} credit`}
                  type="number"
                  min={0}
                  placeholder="Credit"
                  value={line.cr}
                  onChange={(e) => changeLine(index, { cr: e.target.value, dr: "" })}
                />
                {lines.length > 2 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-10"
                    onClick={() => setLines(lines.filter((_, i) => i !== index))}
                  >
                    Remove
                  </Button>
                ) : (
                  <div className="hidden md:block" />
                )}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setLines([...lines, { account: accounts[0]?.code ?? "", dr: "", cr: "", project: "" }])
              }
            >
              Add line
            </Button>
            <span className="text-sm text-stone-600">
              Debit {totals.debit.toLocaleString("id-ID")} / Credit{" "}
              {totals.credit.toLocaleString("id-ID")}
              {totals.isBalanced ? " · balanced" : " · unbalanced"}
            </span>
            <Button type="submit" disabled={!totals.isBalanced}>
              Save changes
            </Button>
          </div>
        </ToastActionForm>
      </DialogContent>
    </Dialog>
  );
}

export function ReviewJournalItem({
  proposal,
  accounts,
}: {
  proposal: ReviewJournalProposal;
  accounts: ReviewAccountOption[];
}) {
  return (
    <div className="space-y-3 rounded-md border border-stone-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="text-sm font-medium">{proposal.memo}</div>
          <div className="text-xs text-stone-500">
            {proposal.entryDate}
            {proposal.refNumber ? ` · ${proposal.refNumber}` : ""}
            {proposal.projectCode ? ` · ${proposal.projectCode}` : ""} ·{" "}
            {formatIdr(proposal.totalAmount)}
          </div>
          <div className="text-xs text-stone-500">
            by {proposal.proposer} — {proposal.reason}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ReviewApproveButton kind="journal" id={proposal.id} />
          <EditJournalProposalDialog proposal={proposal} accounts={accounts} />
          <ReviewRejectDialog
            kind="journal"
            id={proposal.id}
            summary={`${proposal.entryDate} ${proposal.memo ?? "journal"}`}
          />
        </div>
      </div>
      <table className="w-full text-xs">
        <tbody>
          {proposal.lines.map((line, index) => (
            <tr key={index} className="border-t border-stone-100">
              <td className="py-1 font-mono text-stone-700">{line.account}</td>
              <td className="py-1 text-right tabular-nums">
                {line.dr ? formatIdr(line.dr) : ""}
              </td>
              <td className="py-1 text-right tabular-nums">
                {line.cr ? formatIdr(line.cr) : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
