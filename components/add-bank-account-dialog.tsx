"use client";

import { useState } from "react";
import { createBankAccountAction } from "@/lib/actions/bank-accounts";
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

export function AddBankAccountDialog({
  coaOptions,
}: {
  coaOptions: CoaOption[];
}) {
  const [open, setOpen] = useState(false);
  const [coaAccountId, setCoaAccountId] = useState("");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Add bank account</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add bank account</DialogTitle>
          <DialogDescription>
            Register Kas/BCA/BTN or a new cash account. Code is fixed after
            create.
          </DialogDescription>
        </DialogHeader>
        <ToastActionForm
          action={createBankAccountAction}
          successMessage="Bank account created"
          resetOnSuccess
          className="grid gap-4"
          onSuccess={() => {
            setCoaAccountId("");
            setOpen(false);
          }}
        >
          <input type="hidden" name="coaAccountId" value={coaAccountId} />
          <div className="space-y-2">
            <Label htmlFor="add-bank-code">Code</Label>
            <Input
              id="add-bank-code"
              name="code"
              placeholder="BCA"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="add-bank-name">Name</Label>
            <Input id="add-bank-name" name="name" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="add-bank-number">Account number</Label>
            <Input id="add-bank-number" name="accountNumber" />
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
          <Button type="submit">Save</Button>
        </ToastActionForm>
      </DialogContent>
    </Dialog>
  );
}
