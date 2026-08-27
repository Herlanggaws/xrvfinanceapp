"use client";

import { useState } from "react";
import { updateBankAccountAction } from "@/lib/actions/bank-accounts";
import { ToastActionForm } from "@/components/toast-action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type CoaOption = { id: string; code: string; name: string };

type BankRow = {
  id: string;
  code: string;
  name: string;
  accountNumber: string | null;
  coaAccountId: string | null;
};

export function EditBankAccountDialog({
  bank,
  coaOptions,
}: {
  bank: BankRow;
  coaOptions: CoaOption[];
}) {
  const [open, setOpen] = useState(false);
  const [coaAccountId, setCoaAccountId] = useState(bank.coaAccountId ?? "");

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setCoaAccountId(bank.coaAccountId ?? "");
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit bank account</DialogTitle>
          <DialogDescription>
            Code {bank.code} is fixed. Update display name, number, or COA link.
          </DialogDescription>
        </DialogHeader>
        <ToastActionForm
          action={updateBankAccountAction}
          successMessage="Bank account updated"
          className="grid gap-4"
          onSuccess={() => setOpen(false)}
        >
          <input type="hidden" name="id" value={bank.id} />
          <input type="hidden" name="coaAccountId" value={coaAccountId} />
          <div className="space-y-2">
            <Label>Code</Label>
            <Input value={bank.code} disabled />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`edit-bank-name-${bank.id}`}>Name</Label>
            <Input
              id={`edit-bank-name-${bank.id}`}
              name="name"
              defaultValue={bank.name}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`edit-bank-number-${bank.id}`}>Account number</Label>
            <Input
              id={`edit-bank-number-${bank.id}`}
              name="accountNumber"
              defaultValue={bank.accountNumber ?? ""}
            />
          </div>
          <div className="space-y-2">
            <Label>COA account</Label>
            <Select
              value={coaAccountId || "none"}
              onValueChange={(v) => setCoaAccountId(v === "none" ? "" : v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select COA" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                {coaOptions.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="submit">Update</Button>
        </ToastActionForm>
      </DialogContent>
    </Dialog>
  );
}
