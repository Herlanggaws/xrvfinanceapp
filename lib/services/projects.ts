import { and, asc, count, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { customers, projects } from "@/db/schema";

export type ListProjectsInput = {
  q?: string;
  includeArchived?: boolean;
  page?: number;
  pageSize?: number;
};

export async function listProjects(input: ListProjectsInput = {}) {
  const pageSize = input.pageSize ?? 25;
  const page = Math.max(1, input.page ?? 1);
  const offset = (page - 1) * pageSize;

  const conditions = [];
  if (!input.includeArchived) {
    conditions.push(eq(projects.isArchived, false));
  }
  if (input.q?.trim()) {
    const q = `%${input.q.trim()}%`;
    conditions.push(or(ilike(projects.code, q), ilike(projects.name, q)));
  }

  const whereClause =
    conditions.length > 0 ? and(...conditions) : undefined;

  const [countRow] = await db
    .select({ total: count() })
    .from(projects)
    .where(whereClause);

  const items = await db
    .select({
      id: projects.id,
      code: projects.code,
      name: projects.name,
      customerId: projects.customerId,
      customerName: customers.name,
      isArchived: projects.isArchived,
      createdAt: projects.createdAt,
      updatedAt: projects.updatedAt,
    })
    .from(projects)
    .leftJoin(customers, eq(projects.customerId, customers.id))
    .where(whereClause)
    .orderBy(asc(projects.code))
    .limit(pageSize)
    .offset(offset);

  return {
    items,
    total: Number(countRow?.total ?? 0),
    page,
    pageSize,
  };
}

export async function createProject(input: {
  code: string;
  name: string;
  customerId?: string | null;
}) {
  const code = input.code.trim();
  const name = input.name.trim();
  if (!code) throw new Error("Code is required");
  if (!name) throw new Error("Name is required");

  const [row] = await db
    .insert(projects)
    .values({
      code,
      name,
      customerId: input.customerId || null,
      isArchived: false,
    })
    .returning();
  return row;
}

export async function updateProject(input: {
  id: string;
  name: string;
  customerId?: string | null;
}) {
  if (!input.id) throw new Error("Project id is required");
  const name = input.name.trim();
  if (!name) throw new Error("Name is required");

  const [row] = await db
    .update(projects)
    .set({
      name,
      customerId: input.customerId || null,
      updatedAt: new Date(),
    })
    .where(eq(projects.id, input.id))
    .returning();
  if (!row) throw new Error("Project not found");
  return row;
}

export async function setProjectArchived(input: {
  id: string;
  isArchived: boolean;
}) {
  if (!input.id) throw new Error("Project id is required");
  const [row] = await db
    .update(projects)
    .set({ isArchived: input.isArchived, updatedAt: new Date() })
    .where(eq(projects.id, input.id))
    .returning();
  if (!row) throw new Error("Project not found");
  return row;
}
