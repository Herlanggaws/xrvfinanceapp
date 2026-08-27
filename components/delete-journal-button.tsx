"use client";

import { useState, useTransition } from "react";
import { deleteJournalAction } from "@/lib/actions/journals";
import { Button } from "@/components/ui/button";

export function DeleteJournalButton({
  journalId,
  label,
}: {
  journalId: string;
  label?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="destructive"
        size="sm"
        disabled={pending}
        onClick={() => {
          const confirmed = window.confirm(
            `Delete this journal${label ? ` (${label})` : ""}? This cannot be undone.`,
          );
          if (!confirmed) return;

          setError(null);
          startTransition(async () => {
            try {
              const fd = new FormData();
              fd.set("journalId", journalId);
              await deleteJournalAction(fd);
            } catch (e) {
              setError(e instanceof Error ? e.message : "Failed to delete");
            }
          });
        }}
      >
        {pending ? "Deleting…" : "Delete"}
      </Button>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
