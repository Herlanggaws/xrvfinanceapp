import Link from "next/link";
import { format } from "date-fns";
import { requireAdmin } from "@/lib/actions/auth";
import { listUsers } from "@/lib/services/users";
import { AddUserDialog } from "@/components/add-user-dialog";
import { Badge } from "@/components/ui/badge";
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

export default async function UsersPage() {
  await requireAdmin();
  const users = await listUsers();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">User management</h1>
          <p className="text-sm text-stone-500">
            Create login accounts for team members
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
          <CardTitle>All users</CardTitle>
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
                  <TableHead>Name</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">{user.email}</TableCell>
                    <TableCell className="text-stone-600">
                      {user.fullName || "—"}
                    </TableCell>
                    <TableCell className="text-stone-600">
                      {format(new Date(user.createdAt), "dd MMM yyyy")}
                    </TableCell>
                    <TableCell>
                      {user.emailConfirmed ? (
                        <Badge variant="success">Confirmed</Badge>
                      ) : (
                        <Badge variant="warning">Pending</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyState
              title="No users yet."
              description="Add a login account so team members can access the dashboard."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
