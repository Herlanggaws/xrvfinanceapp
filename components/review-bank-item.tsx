"use client";

import { useState } from "react";
import { updateBankProposalAction } from "@/lib/actions/review";
import { BANK_TXN_CATEGORIES } from "@/lib/bank-categories";
import { formatIdr } from "@/lib/money";
import { ReviewApproveButton } from "@/components/review-approve-button";
import { ReviewRejectDialog } from "@/components/review-reject-dialog";
import { ToastActionForm } from "@/components/toast-action-form";
import { Badge } from "@/components/ui/badge";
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

const ASSIGNABLE_CATEGORIES = BANK_TXN_CATEGORIES.filter(
  (category) => category !== "uncategorized",
);

export type ReviewInvoiceOption = {
  id: string;
  invoiceNumber: string;
  customerName: string | null;
  remaining: number;
};

export type ReviewBankProposal = {
  id: string;
  txnDate: string;
  description: string;
  amount: number;
  side: "CR" | "DB";
  bankName: string;
  category: string;
  invoiceId: string | null;
  invoiceNumber: string | null;
  customerName: string | null;
  taxWithheld: number | null;
  reason: string | null;
  proposer: string;
};

function EditBankProposalDialog({
  proposal,
  invoices,
}: {
  proposal: ReviewBankProposal;
  invoices: ReviewInvoiceOption[];
}) {
  const [open, setOpen] = useState(false);
  const fieldId = (name: string) => `review-bank-${proposal.id}-${name}`;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Edit proposal</DialogTitle>
          <DialogDescription>
            Saving keeps the proposal pending; approve it afterwards. Leave PPh
            empty to let the system suggest 2% when the amount is about 98% of
            the invoice balance.
          </DialogDescription>
        </DialogHeader>
        <ToastActionForm
          action={updateBankProposalAction}
          successMessage="Proposal updated"
          className="grid gap-4"
          onSuccess={() => setOpen(false)}
        >
          <input type="hidden" name="id" value={proposal.id} />
          <div className="space-y-2">
            <Label htmlFor={fieldId("category")}>Category</Label>
            <select
              id={fieldId("category")}
              name="category"
              defaultValue={proposal.category}
              className={NATIVE_SELECT_CLASS}
            >
              {ASSIGNABLE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor={fieldId("invoiceId")}>Invoice (invoice_payment)</Label>
            <select
              id={fieldId("invoiceId")}
              name="invoiceId"
              defaultValue={proposal.invoiceId ?? ""}
              className={NATIVE_SELECT_CLASS}
            >
              <option value="">None</option>
              {invoices.map((invoice) => (
                <option key={invoice.id} value={invoice.id}>
                  {invoice.invoiceNumber}
                  {invoice.customerName ? ` · ${invoice.customerName}` : ""} ·{" "}
                  {formatIdr(invoice.remaining)}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor={fieldId("taxWithheld")}>PPh withheld (Rp)</Label>
            <Input
              id={fieldId("taxWithheld")}
              name="taxWithheld"
              type="number"
              min={0}
              step={1}
              defaultValue={proposal.taxWithheld ?? ""}
            />
          </div>
          <Button type="submit">Save changes</Button>
        </ToastActionForm>
      </DialogContent>
    </Dialog>
  );
}

export function ReviewBankItem({
  proposal,
  invoices,
}: {
  proposal: ReviewBankProposal;
  invoices: ReviewInvoiceOption[];
}) {
  return (
    <div className="grid gap-3 rounded-md border border-stone-200 p-4 md:grid-cols-[1fr_auto]">
      <div className="space-y-1">
        <div className="text-sm font-medium">{proposal.description}</div>
        <div className="text-xs text-stone-500">
          {proposal.txnDate} · {proposal.bankName} ·{" "}
          <span className="font-medium tabular-nums text-stone-700">
            {formatIdr(proposal.amount)}
          </span>{" "}
          <Badge variant={proposal.side === "CR" ? "success" : "muted"}>
            {proposal.side}
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge>{proposal.category}</Badge>
          {proposal.invoiceNumber ? (
            <span className="text-emerald-700">
              {proposal.invoiceNumber}
              {proposal.customerName ? ` · ${proposal.customerName}` : ""}
            </span>
          ) : null}
          {proposal.taxWithheld ? (
            <span className="text-stone-600">
              PPh {formatIdr(proposal.taxWithheld)}
            </span>
          ) : null}
          <span className="text-stone-500">
            by {proposal.proposer}
            {proposal.reason ? ` — ${proposal.reason}` : ""}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ReviewApproveButton kind="bank" id={proposal.id} />
        <EditBankProposalDialog proposal={proposal} invoices={invoices} />
        <ReviewRejectDialog
          kind="bank"
          id={proposal.id}
          summary={`${proposal.txnDate} ${formatIdr(proposal.amount)} as ${proposal.category}`}
        />
      </div>
    </div>
  );
}
