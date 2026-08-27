"use client";

import { useTransition, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/actions/result";

export function ToastActionForm({
  action,
  successMessage,
  className,
  children,
  resetOnSuccess = false,
  onSuccess,
}: {
  action: (formData: FormData) => Promise<ActionResult>;
  successMessage?: string;
  className?: string;
  children: ReactNode;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
}) {
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    startTransition(async () => {
      const result = await action(formData);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (result.warning) {
        toast.warning(result.warning);
      } else if (successMessage) {
        toast.success(successMessage);
      }
      if (resetOnSuccess) {
        form.reset();
      }
      onSuccess?.();
    });
  }

  return (
    <form
      className={className}
      onSubmit={onSubmit}
      aria-busy={pending}
      data-pending={pending ? "true" : undefined}
    >
      {children}
    </form>
  );
}
