"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setBankRuleActiveAction } from "@/lib/actions/bank-rules";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function ToggleBankRuleActiveButton({
  ruleId,
  pattern,
  isActive,
}: {
  ruleId: string;
  pattern: string;
  isActive: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const formData = new FormData();
      formData.set("id", ruleId);
      formData.set("active", isActive ? "false" : "true");
      const result = await setBankRuleActiveAction(formData);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(isActive ? "Rule deactivated" : "Rule reactivated");
      setOpen(false);
    });
  }

  return (
    <>
      <Button
        type="button"
        variant={isActive ? "destructive" : "outline"}
        size="sm"
        disabled={pending}
        onClick={() => setOpen(true)}
      >
        {isActive ? "Deactivate" : "Reactivate"}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={isActive ? "Deactivate rule?" : "Reactivate rule?"}
        description={
          isActive
            ? `Rule "${pattern}" will stop proposing categories on new imports.`
            : `Rule "${pattern}" will propose categories on new imports again.`
        }
        confirmLabel={isActive ? "Deactivate" : "Reactivate"}
        pending={pending}
        onConfirm={confirm}
      />
    </>
  );
}
