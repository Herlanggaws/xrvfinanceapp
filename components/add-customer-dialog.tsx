"use client";

import { useState } from "react";
import { createCustomerAction } from "@/lib/actions/finance";
import { ToastActionForm } from "@/components/toast-action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function AddCustomerDialog() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Add customer</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add customer</DialogTitle>
          <DialogDescription>
            Create a customer for invoicing and AR tracking.
          </DialogDescription>
        </DialogHeader>
        <ToastActionForm
          action={createCustomerAction}
          successMessage="Customer created"
          resetOnSuccess
          className="grid gap-4"
          onSuccess={() => setOpen(false)}
        >
          <div className="space-y-2">
            <Label htmlFor="add-customer-name">Name</Label>
            <Input id="add-customer-name" name="name" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="add-customer-notes">Notes</Label>
            <Textarea id="add-customer-notes" name="notes" />
          </div>
          <Button type="submit">Save</Button>
        </ToastActionForm>
      </DialogContent>
    </Dialog>
  );
}
