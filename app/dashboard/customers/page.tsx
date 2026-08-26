import { desc } from "drizzle-orm";
import { db } from "@/db";
import { customers } from "@/db/schema";
import {
  createCustomerAction,
  updateCustomerAction,
} from "@/lib/actions/finance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function CustomersPage() {
  const rows = await db.select().from(customers).orderBy(desc(customers.createdAt));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Customers</h1>
        <p className="text-sm text-stone-500">Customer master for invoices</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add customer</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={createCustomerAction} className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input id="name" name="name" required />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="notes">Notes</Label>
              <Textarea id="notes" name="notes" />
            </div>
            <Button type="submit">Save</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>All customers ({rows.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {rows.map((c) => (
            <form
              key={c.id}
              action={updateCustomerAction}
              className="grid gap-3 rounded-md border border-stone-200 p-4 md:grid-cols-[1fr_1fr_auto]"
            >
              <input type="hidden" name="id" value={c.id} />
              <Input name="name" defaultValue={c.name} required />
              <Input name="notes" defaultValue={c.notes ?? ""} placeholder="Notes" />
              <Button type="submit" variant="secondary">
                Update
              </Button>
            </form>
          ))}
          {rows.length === 0 ? (
            <p className="text-sm text-stone-500">No customers yet.</p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
