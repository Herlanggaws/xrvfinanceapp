"use client";

import { useState } from "react";
import { updateCustomerAction } from "@/lib/actions/finance";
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

type CustomerRow = {
  id: string;
  name: string;
  notes: string | null;
};

export function EditCustomerDialog({ customer }: { customer: CustomerRow }) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit customer</DialogTitle>
          <DialogDescription>Update name or notes.</DialogDescription>
        </DialogHeader>
        <ToastActionForm
          action={updateCustomerAction}
          successMessage="Customer updated"
          className="grid gap-4"
          onSuccess={() => setOpen(false)}
        >
          <input type="hidden" name="id" value={customer.id} />
          <div className="space-y-2">
            <Label htmlFor={`edit-customer-name-${customer.id}`}>Name</Label>
            <Input
              id={`edit-customer-name-${customer.id}`}
              name="name"
              defaultValue={customer.name}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`edit-customer-notes-${customer.id}`}>Notes</Label>
            <Textarea
              id={`edit-customer-notes-${customer.id}`}
              name="notes"
              defaultValue={customer.notes ?? ""}
            />
          </div>
          <Button type="submit">Update</Button>
        </ToastActionForm>
      </DialogContent>
    </Dialog>
  );
}
