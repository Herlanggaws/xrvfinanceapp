"use client";

import { useState } from "react";
import { createAccountAction } from "@/lib/actions/accounts";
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

export function AddAccountDialog() {
  const [open, setOpen] = useState(false);
  const [statementType, setStatementType] = useState("BS");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Add account</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add account</DialogTitle>
          <DialogDescription>
            Create a chart of accounts entry. Code cannot be changed later.
          </DialogDescription>
        </DialogHeader>
        <ToastActionForm
          action={createAccountAction}
          successMessage="Account created"
          resetOnSuccess
          className="grid gap-4"
          onSuccess={() => setOpen(false)}
        >
          <input type="hidden" name="statementType" value={statementType} />
          <div className="space-y-2">
            <Label htmlFor="add-account-code">Code</Label>
            <Input
              id="add-account-code"
              name="code"
              placeholder="1100-99-0114"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="add-account-name">Name</Label>
            <Input id="add-account-name" name="name" required />
          </div>
          <div className="space-y-2">
            <Label>Statement type</Label>
            <Select value={statementType} onValueChange={setStatementType}>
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
            <Label htmlFor="add-account-parent">Parent code</Label>
            <Input
              id="add-account-parent"
              name="parentCode"
              placeholder="Optional"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="isHeader" value="true" />
            Header account (not for posting)
          </label>
          <Button type="submit">Save</Button>
        </ToastActionForm>
      </DialogContent>
    </Dialog>
  );
}
