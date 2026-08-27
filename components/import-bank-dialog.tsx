"use client";

import { useState } from "react";
import { importBankTransactionsAction } from "@/lib/actions/bank";
import { ToastActionForm } from "@/components/toast-action-form";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type BankOption = { id: string; name: string };

export function ImportBankDialog({ banks }: { banks: BankOption[] }) {
  const [open, setOpen] = useState(false);
  const [bankAccountId, setBankAccountId] = useState(banks[0]?.id ?? "");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Import</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Import transactions</DialogTitle>
          <DialogDescription>
            Paste CSV/TSV lines (date, description, amount, CR/DB) or full BCA
            mutasi export.
          </DialogDescription>
        </DialogHeader>
        <ToastActionForm
          action={importBankTransactionsAction}
          className="space-y-4"
          onSuccess={() => setOpen(false)}
        >
          <input type="hidden" name="bankAccountId" value={bankAccountId} />
          <div className="space-y-2">
            <Label htmlFor="import-bank-account">Bank account</Label>
            <Select value={bankAccountId} onValueChange={setBankAccountId}>
              <SelectTrigger id="import-bank-account">
                <SelectValue placeholder="Select account…" />
              </SelectTrigger>
              <SelectContent>
                {banks.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="csv">Rows</Label>
            <Textarea
              id="csv"
              name="csv"
              rows={8}
              placeholder={
                "03/08/2026\tBIAYA ADM\t0998\t14000\tDB\t992815.86\n" +
                "atau: 2026-01-06\tINV payment\t16680000\tCR"
              }
              required
            />
          </div>
          <Button type="submit" disabled={!bankAccountId}>
            Import
          </Button>
        </ToastActionForm>
      </DialogContent>
    </Dialog>
  );
}
