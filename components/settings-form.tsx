"use client";

import { updateSettingsAction } from "@/lib/actions/settings";
import { ToastActionForm } from "@/components/toast-action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SettingsForm({
  companyName,
  defaultYear,
  pphPercent,
}: {
  companyName: string;
  defaultYear: number | null;
  pphPercent: string;
}) {
  return (
    <ToastActionForm
      action={updateSettingsAction}
      successMessage="Settings saved"
      className="grid max-w-lg gap-4"
    >
      <div className="space-y-2">
        <Label htmlFor="companyName">Company name</Label>
        <Input
          id="companyName"
          name="companyName"
          defaultValue={companyName}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="defaultYear">Default year</Label>
        <Input
          id="defaultYear"
          name="defaultYear"
          type="number"
          min={2000}
          max={2100}
          placeholder="Leave blank for calendar year"
          defaultValue={defaultYear ?? ""}
        />
        <p className="text-xs text-stone-500">
          Used as the default filter year on invoices, journals, reports, and
          export.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="pphPercent">PPh Final rate (%)</Label>
        <Input
          id="pphPercent"
          name="pphPercent"
          type="number"
          min={0}
          max={100}
          step="0.01"
          defaultValue={pphPercent}
          required
        />
        <p className="text-xs text-stone-500">
          Applied on P&amp;L as a computed line (not a posted journal).
        </p>
      </div>
      <Button type="submit">Save settings</Button>
    </ToastActionForm>
  );
}
