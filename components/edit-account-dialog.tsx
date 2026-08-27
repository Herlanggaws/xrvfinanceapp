"use client";

import { useState } from "react";
import { updateAccountAction } from "@/lib/actions/accounts";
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

type AccountRow = {
  id: string;
  code: string;
  name: string;
  statementType: "BS" | "LR";
  isHeader: boolean;
  parentCode: string | null;
};

export function EditAccountDialog({ account }: { account: AccountRow }) {
  const [open, setOpen] = useState(false);
  const [statementType, setStatementType] = useState(account.statementType);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setStatementType(account.statementType);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit account</DialogTitle>
          <DialogDescription>
            Code {account.code} is fixed. Update name or classification.
          </DialogDescription>
        </DialogHeader>
        <ToastActionForm
          action={updateAccountAction}
          successMessage="Account updated"
          className="grid gap-4"
          onSuccess={() => setOpen(false)}
        >
          <input type="hidden" name="id" value={account.id} />
          <input type="hidden" name="statementType" value={statementType} />
          <div className="space-y-2">
            <Label>Code</Label>
            <Input value={account.code} disabled />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`edit-account-name-${account.id}`}>Name</Label>
            <Input
              id={`edit-account-name-${account.id}`}
              name="name"
              defaultValue={account.name}
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Statement type</Label>
            <Select value={statementType} onValueChange={(v) => setStatementType(v as "BS" | "LR")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="BS">Balance sheet (BS)</SelectItem>
                <SelectItem value="LR">P&amp;L (LR)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor={`edit-account-parent-${account.id}`}>
              Parent code
            </Label>
            <Input
              id={`edit-account-parent-${account.id}`}
              name="parentCode"
              defaultValue={account.parentCode ?? ""}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="isHeader"
              value="true"
              defaultChecked={account.isHeader}
            />
            Header account (not for posting)
          </label>
          <Button type="submit">Update</Button>
        </ToastActionForm>
      </DialogContent>
    </Dialog>
  );
}
