"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { approveAllProposalsAction } from "@/lib/actions/review";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function ReviewApproveAllButton({ totalPending }: { totalPending: number }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function approveAll() {
    startTransition(async () => {
      const result = await approveAllProposalsAction();
      setOpen(false);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Approved ${totalPending} proposal${totalPending === 1 ? "" : "s"}`);
    });
  }

  return (
    <>
      <Button type="button" disabled={pending} onClick={() => setOpen(true)}>
        Approve all ({totalPending})
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Approve all pending proposals?"
        description={`This posts journals and categorizations for all ${totalPending} pending items as you. Items that fail are left pending and reported.`}
        confirmLabel="Approve all"
        confirmVariant="default"
        pending={pending}
        onConfirm={approveAll}
      />
    </>
  );
}
