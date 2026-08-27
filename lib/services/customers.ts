import { and, asc, count, eq, ilike } from "drizzle-orm";
import { db } from "@/db";
import { customers } from "@/db/schema";

export type ListCustomersInput = {
  q?: string;
  page?: number;
  pageSize?: number;
};

export async function listCustomers(input: ListCustomersInput = {}) {
  const pageSize = input.pageSize ?? 25;
  const page = Math.max(1, input.page ?? 1);
  const offset = (page - 1) * pageSize;

  const conditions = [];
  if (input.q?.trim()) {
    conditions.push(ilike(customers.name, `%${input.q.trim()}%`));
  }

  const whereClause =
    conditions.length > 0 ? and(...conditions) : undefined;

  const [countRow] = await db
    .select({ total: count() })
    .from(customers)
    .where(whereClause);

  const items = await db
    .select()
    .from(customers)
    .where(whereClause)
    .orderBy(asc(customers.name))
    .limit(pageSize)
    .offset(offset);

  return {
    items,
    total: Number(countRow?.total ?? 0),
    page,
    pageSize,
  };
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
