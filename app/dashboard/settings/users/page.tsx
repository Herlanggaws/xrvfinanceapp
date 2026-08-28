import Link from "next/link";
import { format } from "date-fns";
import { listUsers } from "@/lib/services/users";
import { AddUserDialog } from "@/components/add-user-dialog";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function formatDateTime(value: string | null) {
  if (!value) return "—";
  return format(new Date(value), "dd MMM yyyy HH:mm");
}

export default async function SettingsUsersPage() {
  const users = await listUsers();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">User management</h1>
          <p className="text-sm text-stone-500">
            Kelola akun login yang bisa mengakses aplikasi finance
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="/dashboard/settings">Back to settings</Link>
          </Button>
          <AddUserDialog />
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle>Semua user</CardTitle>
          {users.length > 0 ? (
            <span className="text-sm font-normal text-stone-500">
              {users.length} total
            </span>
          ) : null}
        </CardHeader>
        <CardContent>
          {users.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email</TableHead>
                  <TableHead>Dibuat</TableHead>
                  <TableHead>Login terakhir</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">{user.email}</TableCell>
                    <TableCell className="text-stone-600">
                      {formatDateTime(user.createdAt)}
                    </TableCell>
                    <TableCell className="text-stone-600">
                      {formatDateTime(user.lastSignInAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyState
              title="Belum ada user."
              description="Tambah user pertama agar tim bisa login ke aplikasi."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
