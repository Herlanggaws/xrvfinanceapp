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
        <Button>Tambah user</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tambah user</DialogTitle>
          <DialogDescription>
            Buat akun login baru dengan email dan password. User langsung bisa
            masuk tanpa konfirmasi email.
          </DialogDescription>
        </DialogHeader>
        <ToastActionForm
          action={createUserAction}
          successMessage="User berhasil ditambahkan"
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
          <Button type="submit">Simpan</Button>
        </ToastActionForm>
      </DialogContent>
    </Dialog>
  );
}
