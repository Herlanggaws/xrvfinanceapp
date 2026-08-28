"use client";

import { useState } from "react";
import { createUserAction } from "@/lib/actions/users";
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

export function AddUserDialog() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Add user</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add user</DialogTitle>
          <DialogDescription>
            Create a login account with email and password. The user can sign in
            immediately.
          </DialogDescription>
        </DialogHeader>
        <ToastActionForm
          action={createUserAction}
          successMessage="User created"
          resetOnSuccess
          className="grid gap-4"
          onSuccess={() => setOpen(false)}
        >
          <div className="space-y-2">
            <Label htmlFor="add-user-email">Email</Label>
            <Input
              id="add-user-email"
              name="email"
              type="email"
              autoComplete="off"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="add-user-password">Password</Label>
            <Input
              id="add-user-password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="add-user-full-name">Full name (optional)</Label>
            <Input id="add-user-full-name" name="fullName" autoComplete="off" />
          </div>
          <Button type="submit">Save</Button>
        </ToastActionForm>
      </DialogContent>
    </Dialog>
  );
}
