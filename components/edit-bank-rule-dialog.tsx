"use client";

import { useState } from "react";
import { updateBankRuleAction } from "@/lib/actions/bank-rules";
import { BANK_TXN_CATEGORIES } from "@/lib/bank-categories";
import {
  AUTO_POST_MIN_APPROVALS,
  BANK_RULE_MATCH_TYPES,
} from "@/lib/bank-rules";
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

type Option = { id: string; name: string };

export type BankRuleFormRow = {
  id: string;
  bankAccountId: string | null;
  side: "CR" | "DB" | null;
  matchType: string;
  pattern: string;
  amountMin: number | null;
  amountMax: number | null;
  category: string;
  matchedCustomerId: string | null;
  priority: number;
  autoPost: boolean;
  approvedCount: number;
};

const NATIVE_SELECT_CLASS =
  "flex h-10 w-full rounded-md border border-stone-300 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2";

const ASSIGNABLE_CATEGORIES = BANK_TXN_CATEGORIES.filter(
  (category) => category !== "uncategorized",
);

export function EditBankRuleDialog({
  rule,
  banks,
  customers,
}: {
  rule: BankRuleFormRow;
  banks: Option[];
  customers: Option[];
}) {
  const [open, setOpen] = useState(false);
  const fieldId = (name: string) => `edit-bank-rule-${rule.id}-${name}`;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit bank rule</DialogTitle>
          <DialogDescription>
            Changing the pattern, scope, amount range, or category resets the
            approval count ({rule.approvedCount}), so auto post must be earned
            again.
          </DialogDescription>
        </DialogHeader>
        <ToastActionForm
          action={updateBankRuleAction}
          successMessage="Bank rule updated"
          className="grid gap-4"
          onSuccess={() => setOpen(false)}
        >
          <input type="hidden" name="id" value={rule.id} />

          <div className="grid grid-cols-[140px_1fr] gap-3">
            <div className="space-y-2">
              <Label htmlFor={fieldId("matchType")}>Match type</Label>
              <select
                id={fieldId("matchType")}
                name="matchType"
                defaultValue={rule.matchType}
                className={NATIVE_SELECT_CLASS}
              >
                {BANK_RULE_MATCH_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor={fieldId("pattern")}>
                Pattern (case-insensitive)
              </Label>
              <Input
                id={fieldId("pattern")}
                name="pattern"
                defaultValue={rule.pattern}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor={fieldId("bankAccountId")}>Bank account</Label>
              <select
                id={fieldId("bankAccountId")}
                name="bankAccountId"
                defaultValue={rule.bankAccountId ?? ""}
                className={NATIVE_SELECT_CLASS}
              >
                <option value="">All banks</option>
                {banks.map((bank) => (
                  <option key={bank.id} value={bank.id}>
                    {bank.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor={fieldId("side")}>Side</Label>
              <select
                id={fieldId("side")}
                name="side"
                defaultValue={rule.side ?? ""}
                className={NATIVE_SELECT_CLASS}
              >
                <option value="">Both</option>
                <option value="DB">DB (money out)</option>
                <option value="CR">CR (money in)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor={fieldId("amountMin")}>Amount min (Rp)</Label>
              <Input
                id={fieldId("amountMin")}
                name="amountMin"
                inputMode="numeric"
                defaultValue={rule.amountMin ?? ""}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={fieldId("amountMax")}>Amount max (Rp)</Label>
              <Input
                id={fieldId("amountMax")}
                name="amountMax"
                inputMode="numeric"
                defaultValue={rule.amountMax ?? ""}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor={fieldId("category")}>Category</Label>
              <select
                id={fieldId("category")}
                name="category"
                defaultValue={rule.category}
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
              <Label htmlFor={fieldId("matchedCustomerId")}>
                Customer (invoice_payment)
              </Label>
              <select
                id={fieldId("matchedCustomerId")}
                name="matchedCustomerId"
                defaultValue={rule.matchedCustomerId ?? ""}
                className={NATIVE_SELECT_CLASS}
              >
                <option value="">None</option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-[140px_1fr] items-end gap-3">
            <div className="space-y-2">
              <Label htmlFor={fieldId("priority")}>Priority</Label>
              <Input
                id={fieldId("priority")}
                name="priority"
                type="number"
                defaultValue={rule.priority}
                required
              />
            </div>
            <label className="flex h-10 items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="autoPost"
                defaultChecked={rule.autoPost}
                className="h-4 w-4"
              />
              Auto post after {AUTO_POST_MIN_APPROVALS} approvals
            </label>
          </div>

          <Button type="submit">Update</Button>
        </ToastActionForm>
      </DialogContent>
    </Dialog>
  );
}
