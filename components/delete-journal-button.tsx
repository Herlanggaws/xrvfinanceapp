"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteJournalAction } from "@/lib/actions/journals";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function DeleteJournalButton({
  journalId,
  label,
}: {
  journalId: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirmDelete() {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("journalId", journalId);
      const result = await deleteJournalAction(fd);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Journal deleted");
      setOpen(false);
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="destructive"
        size="sm"
        disabled={pending}
        onClick={() => setOpen(true)}
      >
        Delete
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Delete journal?"
        description={`Delete this journal${label ? ` (${label})` : ""}? This cannot be undone.`}
        confirmLabel="Delete"
        pending={pending}
        onConfirm={confirmDelete}
      />
    </>
  );
}
