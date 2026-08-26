import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { customers } from "@/db/schema";

export async function listCustomers() {
  return db.select().from(customers).orderBy(desc(customers.createdAt));
}

export async function createCustomer(input: {
  name: string;
  notes?: string | null;
}) {
  const name = input.name.trim();
  if (!name) throw new Error("Name is required");
  const notes = input.notes?.trim() || null;
  const [row] = await db.insert(customers).values({ name, notes }).returning();
  return row;
}

export async function updateCustomer(input: {
  id: string;
  name: string;
  notes?: string | null;
}) {
  if (!input.id || !input.name.trim()) throw new Error("Invalid customer");
  const [row] = await db
    .update(customers)
    .set({
      name: input.name.trim(),
      notes: input.notes?.trim() || null,
      updatedAt: new Date(),
    })
    .where(eq(customers.id, input.id))
    .returning();
  if (!row) throw new Error("Customer not found");
  return row;
}
