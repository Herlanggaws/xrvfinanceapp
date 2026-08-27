"use client";

import Link from "next/link";
import { useState } from "react";
import { categorizeBankTxnAction } from "@/lib/actions/bank";
import { formatIdr } from "@/lib/money";
import { ToastActionForm } from "@/components/toast-action-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type InvoiceOption = {
  id: string;
  invoiceNumber: string;
  customerName?: string | null;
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
    bankAccount?: { name: string } | null;
    matchedInvoice?: {
      id: string;
      invoiceNumber: string;
      customer?: { name: string } | null;
    } | null;
  };
  openInvoices: InvoiceOption[];
  readOnly?: boolean;
};

const CATEGORIES = [
  "uncategorized",
  "invoice_payment",
  "transfer",
  "fee",
  "cogs",
  "interest",
  "tax",
  "other",
] as const;

export function BankTxnRow({
  txn,
  openInvoices,
  readOnly = false,
}: BankTxnRowProps) {
  const [category, setCategory] = useState(txn.category);
  const [matchedInvoiceId, setMatchedInvoiceId] = useState(
    txn.matchedInvoiceId ?? "",
  );

  return (
    <div className="grid gap-3 rounded-md border border-stone-200 p-4 md:grid-cols-[1fr_120px_100px_1fr]">
      <div>
        <div className="text-sm font-medium">{txn.description}</div>
        <div className="text-xs text-stone-500">
          {txn.txnDate}
          {txn.bankAccount?.name ? ` · ${txn.bankAccount.name}` : ""}
        </div>
      </div>
      <div className="text-sm font-medium tabular-nums">
        {formatIdr(txn.amount)}
      </div>
      <Badge variant={txn.side === "CR" ? "success" : "muted"}>{txn.side}</Badge>

      {readOnly ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="muted">{txn.category}</Badge>
          {txn.matchedInvoice ? (
            <Link
              href={`/dashboard/invoices/${txn.matchedInvoice.id}`}
              className="text-emerald-700 hover:underline"
            >
              {txn.matchedInvoice.invoiceNumber}
              {txn.matchedInvoice.customer?.name
                ? ` · ${txn.matchedInvoice.customer.name}`
                : ""}
            </Link>
          ) : null}
        </div>
      ) : (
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
              {CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={matchedInvoiceId || "__none__"}
            onValueChange={(v) =>
              setMatchedInvoiceId(v === "__none__" ? "" : v)
            }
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
          <Button type="submit" size="sm" variant="secondary">
            Save
          </Button>
        </ToastActionForm>
      )}
    </div>
  );
}
