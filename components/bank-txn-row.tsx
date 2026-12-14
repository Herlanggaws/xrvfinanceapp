"use client";

import Link from "next/link";
import { useState } from "react";
import { categorizeBankTxnAction } from "@/lib/actions/bank";
import { formatIdr } from "@/lib/money";
import { ToastActionForm } from "@/components/toast-action-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BANK_TXN_CATEGORIES } from "@/lib/bank-categories";
import { suggestTaxWithheld } from "@/lib/withholding";

type InvoiceOption = {
  id: string;
  invoiceNumber: string;
  customerName?: string | null;
  remaining: number;
};

type BankTxnRowProps = {
  txn: {
    id: string;
    txnDate: string;
    description: string;
    amount: number;
    side: string;
    category: string;
    matchedInvoiceId: string | null;
    proposedCategory?: string | null;
    proposedInvoiceId?: string | null;
    proposedReason?: string | null;
    proposedTaxWithheld?: number | null;
    bankAccount?: { name: string } | null;
    matchedInvoice?: {
      id: string;
      invoiceNumber: string;
      customer?: { name: string } | null;
    } | null;
  };
  openInvoices: InvoiceOption[];
};

export function BankTxnRow({ txn, openInvoices }: BankTxnRowProps) {
  const hasPendingProposal =
    txn.category === "uncategorized" && txn.proposedCategory != null;
  const [category, setCategory] = useState(
    hasPendingProposal ? txn.proposedCategory! : txn.category,
  );
  const [matchedInvoiceId, setMatchedInvoiceId] = useState(
    txn.matchedInvoiceId ?? (hasPendingProposal ? txn.proposedInvoiceId : null) ?? "",
  );
  const [taxWithheld, setTaxWithheld] = useState(
    hasPendingProposal && txn.proposedTaxWithheld
      ? String(txn.proposedTaxWithheld)
      : "",
  );

  const isNewInvoiceMatch =
    category === "invoice_payment" &&
    txn.side === "CR" &&
    matchedInvoiceId !== "" &&
    !(txn.category === "invoice_payment" && txn.matchedInvoiceId === matchedInvoiceId);

  function selectInvoice(invoiceId: string) {
    setMatchedInvoiceId(invoiceId);
    const invoice = openInvoices.find((inv) => inv.id === invoiceId);
    const suggestion = invoice
      ? suggestTaxWithheld(txn.amount, invoice.remaining)
      : null;
    setTaxWithheld(suggestion != null ? String(suggestion) : "");
  }

  return (
    <div className="grid gap-3 rounded-md border border-stone-200 p-4 md:grid-cols-[1fr_120px_100px_1fr]">
      <div>
        <div className="text-sm font-medium">{txn.description}</div>
        <div className="text-xs text-stone-500">
          {txn.txnDate}
          {txn.bankAccount?.name ? ` · ${txn.bankAccount.name}` : ""}
        </div>
        {hasPendingProposal ? (
          <div className="mt-1 text-xs text-amber-700">
            Proposed: {txn.proposedCategory}
            {txn.proposedReason ? ` (${txn.proposedReason})` : ""} — Save to
            approve
          </div>
        ) : null}
        {txn.matchedInvoice ? (
          <Link
            href={`/dashboard/invoices/${txn.matchedInvoice.id}`}
            className="mt-1 inline-block text-xs text-emerald-700 hover:underline"
          >
            {txn.matchedInvoice.invoiceNumber}
            {txn.matchedInvoice.customer?.name
              ? ` · ${txn.matchedInvoice.customer.name}`
              : ""}
          </Link>
        ) : null}
      </div>
      <div className="text-sm font-medium tabular-nums">
        {formatIdr(txn.amount)}
      </div>
      <Badge variant={txn.side === "CR" ? "success" : "muted"}>{txn.side}</Badge>

      <ToastActionForm
        action={categorizeBankTxnAction}
        successMessage="Saved"
        className="flex flex-wrap gap-2"
      >
        <input type="hidden" name="id" value={txn.id} />
        <input type="hidden" name="category" value={category} />
        <input type="hidden" name="matchedInvoiceId" value={matchedInvoiceId} />
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="h-8 w-[160px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {BANK_TXN_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={matchedInvoiceId || "__none__"}
          onValueChange={(v) => selectInvoice(v === "__none__" ? "" : v)}
        >
          <SelectTrigger className="h-8 max-w-[220px] text-xs">
            <SelectValue placeholder="Match invoice…" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">Match invoice…</SelectItem>
            {openInvoices.map((inv) => (
              <SelectItem key={inv.id} value={inv.id}>
                {inv.invoiceNumber}
                {inv.customerName ? ` · ${inv.customerName}` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isNewInvoiceMatch ? (
          <div className="flex w-full flex-col gap-1">
            <Label htmlFor={`taxWithheld-${txn.id}`} className="text-xs">
              PPh withheld (Rp)
            </Label>
            <Input
              id={`taxWithheld-${txn.id}`}
              name="taxWithheld"
              type="number"
              min={0}
              step={1}
              placeholder="0"
              value={taxWithheld}
              onChange={(e) => setTaxWithheld(e.target.value)}
              className="h-8 w-[160px] text-xs"
            />
            <span className="text-xs text-stone-500">
              Bank + PPh must not exceed the invoice balance. Prefilled with 2%
              when the bank amount is about 98% of the balance.
            </span>
          </div>
        ) : null}
        <Button type="submit" size="sm" variant="secondary">
          Save
        </Button>
      </ToastActionForm>
    </div>
  );
}
