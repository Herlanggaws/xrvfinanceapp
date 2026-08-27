import { and, asc, count, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { accounts, bankAccounts } from "@/db/schema";

export type ListAccountsInput = {
  q?: string;
  statementType?: "BS" | "LR";
  includeInactive?: boolean;
  page?: number;
  pageSize?: number;
};

export async function listAccounts(input: ListAccountsInput = {}) {
  const pageSize = input.pageSize ?? 50;
  const page = Math.max(1, input.page ?? 1);
  const offset = (page - 1) * pageSize;

  const conditions = [];
  if (!input.includeInactive) {
    conditions.push(eq(accounts.isActive, true));
  }
  if (input.statementType) {
    conditions.push(eq(accounts.statementType, input.statementType));
  }
  if (input.q?.trim()) {
    const q = `%${input.q.trim()}%`;
    conditions.push(or(ilike(accounts.code, q), ilike(accounts.name, q)));
  }

  const whereClause =
    conditions.length > 0 ? and(...conditions) : undefined;

  const [countRow] = await db
    .select({ total: count() })
    .from(accounts)
    .where(whereClause);

  const items = await db
    .select()
    .from(accounts)
    .where(whereClause)
    .orderBy(asc(accounts.code))
    .limit(pageSize)
    .offset(offset);

  return {
    items,
    total: Number(countRow?.total ?? 0),
    page,
    pageSize,
  };
}

export async function listLeafAccountsForPicker(statementType?: "BS" | "LR") {
  const conditions = [
    eq(accounts.isActive, true),
    eq(accounts.isHeader, false),
  ];
  if (statementType) {
    conditions.push(eq(accounts.statementType, statementType));
  }

  return db
    .select({
      id: accounts.id,
      code: accounts.code,
      name: accounts.name,
      statementType: accounts.statementType,
    })
    .from(accounts)
    .where(and(...conditions))
    .orderBy(asc(accounts.code));
}

export async function createAccount(input: {
  code: string;
  name: string;
  statementType: "BS" | "LR";
  isHeader?: boolean;
  parentCode?: string | null;
}) {
  const code = input.code.trim();
  const name = input.name.trim();
  if (!code) throw new Error("Code is required");
  if (!name) throw new Error("Name is required");
  if (input.statementType !== "BS" && input.statementType !== "LR") {
    throw new Error("Statement type must be BS or LR");
  }

  const [row] = await db
    .insert(accounts)
    .values({
      code,
      name,
      statementType: input.statementType,
      isHeader: Boolean(input.isHeader),
      parentCode: input.parentCode?.trim() || null,
      isActive: true,
    })
    .returning();
  return row;
}

export async function updateAccount(input: {
  id: string;
  name: string;
  statementType: "BS" | "LR";
  isHeader?: boolean;
  parentCode?: string | null;
}) {
  if (!input.id) throw new Error("Account id is required");
  const name = input.name.trim();
  if (!name) throw new Error("Name is required");
  if (input.statementType !== "BS" && input.statementType !== "LR") {
    throw new Error("Statement type must be BS or LR");
  }

  const [row] = await db
    .update(accounts)
    .set({
      name,
      statementType: input.statementType,
      isHeader: Boolean(input.isHeader),
      parentCode: input.parentCode?.trim() || null,
    })
    .where(eq(accounts.id, input.id))
    .returning();
  if (!row) throw new Error("Account not found");
  return row;
}

export async function setAccountActive(input: {
  id: string;
  isActive: boolean;
}) {
  if (!input.id) throw new Error("Account id is required");

  if (!input.isActive) {
    const [linked] = await db
      .select({ total: count() })
      .from(bankAccounts)
      .where(
        and(
          eq(bankAccounts.coaAccountId, input.id),
          eq(bankAccounts.isActive, true),
        ),
      );
    if (Number(linked?.total ?? 0) > 0) {
      throw new Error(
        "Cannot deactivate: an active bank account still uses this COA",
      );
    }
  }

  const [row] = await db
    .update(accounts)
    .set({ isActive: input.isActive })
    .where(eq(accounts.id, input.id))
    .returning();
  if (!row) throw new Error("Account not found");
  return row;
}
