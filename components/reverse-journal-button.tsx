"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { reverseJournalAction } from "@/lib/actions/journals";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function ReverseJournalButton({
  journalId,
  label,
}: {
  journalId: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirmReverse() {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("journalId", journalId);
      const result = await reverseJournalAction(fd);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Journal reversed");
      setOpen(false);
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() => setOpen(true)}
      >
        Reverse
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Reverse journal?"
        description={`Post a reversing entry for this journal${label ? ` (${label})` : ""}? The original entry will remain in the ledger.`}
        confirmLabel="Reverse"
        pending={pending}
        onConfirm={confirmReverse}
      />
    </>
  );
}
