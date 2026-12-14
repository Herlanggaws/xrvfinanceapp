import {
  bigint,
  boolean,
  date,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
  index,
  jsonb,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";
import {
  BANK_RULE_STATUSES,
  PROPOSAL_STATUSES,
  type JournalProposalLine,
} from "../lib/proposals";

export const statementTypeEnum = pgEnum("statement_type", ["BS", "LR"]);
export const invoiceOrderStatusEnum = pgEnum("invoice_order_status", [
  "NEW",
  "REPEAT",
]);
export const invoicePaymentStatusEnum = pgEnum("invoice_payment_status", [
  "L",
  "BL",
]);
export const bankTxnSideEnum = pgEnum("bank_txn_side", ["CR", "DB"]);
export const bankTxnCategoryEnum = pgEnum("bank_txn_category", [
  "invoice_payment",
  "transfer",
  "interbank",
  "fee",
  "cogs",
  "promo",
  "meals",
  "tools",
  "staff_loan",
  "external_loan",
  "other",
  "interest",
  "tax",
  "payroll",
  "uncategorized",
]);

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(),
  email: text("email").notNull(),
  fullName: text("full_name"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 32 }).notNull(),
    name: text("name").notNull(),
    statementType: statementTypeEnum("statement_type").notNull(),
    isHeader: boolean("is_header").default(false).notNull(),
    parentCode: varchar("parent_code", { length: 32 }),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [uniqueIndex("accounts_code_uidx").on(t.code)],
);

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    notes: text("notes"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex("customers_name_uidx")
      .on(t.name)
      .where(sql`${t.deletedAt} is null`),
  ],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 64 }).notNull(),
    name: text("name").notNull(),
    customerId: uuid("customer_id").references(() => customers.id),
    isArchived: boolean("is_archived").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [uniqueIndex("projects_code_uidx").on(t.code)],
);

export const appSettings = pgTable("app_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  companyName: text("company_name").notNull(),
  defaultYear: integer("default_year"),
  pphRateBps: integer("pph_rate_bps").default(50).notNull(),
  lockedThrough: date("locked_through"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const bankAccounts = pgTable(
  "bank_accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 32 }).notNull(),
    name: text("name").notNull(),
    accountNumber: text("account_number"),
    coaAccountId: uuid("coa_account_id").references(() => accounts.id),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [uniqueIndex("bank_accounts_code_uidx").on(t.code)],
);

export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceNumber: text("invoice_number").notNull(),
    year: integer("year").notNull(),
    month: integer("month").notNull(),
    customerId: uuid("customer_id")
      .references(() => customers.id)
      .notNull(),
    projectId: uuid("project_id").references(() => projects.id),
    workOrder: text("work_order"),
    completedAt: date("completed_at"),
    orderStatus: invoiceOrderStatusEnum("order_status")
      .default("NEW")
      .notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    amountPaid: bigint("amount_paid", { mode: "number" }).default(0).notNull(),
    cost: bigint("cost", { mode: "number" }).default(0).notNull(),
    paymentStatus: invoicePaymentStatusEnum("payment_status")
      .default("BL")
      .notNull(),
    notes: text("notes"),
    sourceRef: text("source_ref"),
    isVoided: boolean("is_voided").default(false).notNull(),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex("invoices_number_uidx").on(t.invoiceNumber),
    index("invoices_customer_idx").on(t.customerId),
    index("invoices_status_idx").on(t.paymentStatus),
  ],
);

export const invoicePayments = pgTable(
  "invoice_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: uuid("invoice_id")
      .references(() => invoices.id)
      .notNull(),
    bankAccountId: uuid("bank_account_id").references(() => bankAccounts.id),
    paidAt: date("paid_at").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    taxWithheld: bigint("tax_withheld", { mode: "number" })
      .default(0)
      .notNull(),
    notes: text("notes"),
    bankTransactionId: uuid("bank_transaction_id"),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index("invoice_payments_invoice_idx").on(t.invoiceId)],
);

export const bankRules = pgTable(
  "bank_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    bankAccountId: uuid("bank_account_id").references(() => bankAccounts.id),
    side: bankTxnSideEnum("side"),
    matchType: text("match_type", { enum: ["contains", "regex"] }).notNull(),
    pattern: text("pattern").notNull(),
    amountMin: bigint("amount_min", { mode: "number" }),
    amountMax: bigint("amount_max", { mode: "number" }),
    category: bankTxnCategoryEnum("category").notNull(),
    matchedCustomerId: uuid("matched_customer_id").references(
      () => customers.id,
    ),
    priority: integer("priority").default(100).notNull(),
    active: boolean("active").default(true).notNull(),
    autoPost: boolean("auto_post").default(false).notNull(),
    approvedCount: integer("approved_count").default(0).notNull(),
    hitCount: integer("hit_count").default(0).notNull(),
    status: text("status", { enum: BANK_RULE_STATUSES })
      .default("active")
      .notNull(),
    proposalReason: text("proposal_reason"),
    rejectReason: text("reject_reason"),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index("bank_rules_active_priority_idx").on(t.active, t.priority)],
);

export const bankTransactions = pgTable(
  "bank_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    bankAccountId: uuid("bank_account_id")
      .references(() => bankAccounts.id)
      .notNull(),
    txnDate: date("txn_date").notNull(),
    description: text("description").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    side: bankTxnSideEnum("side").notNull(),
    balanceAfter: bigint("balance_after", { mode: "number" }),
    category: bankTxnCategoryEnum("category")
      .default("uncategorized")
      .notNull(),
    matchedInvoiceId: uuid("matched_invoice_id").references(() => invoices.id),
    proposedCategory: bankTxnCategoryEnum("proposed_category"),
    proposedInvoiceId: uuid("proposed_invoice_id").references(
      () => invoices.id,
    ),
    proposedBy: uuid("proposed_by"),
    proposedReason: text("proposed_reason"),
    proposedRuleId: uuid("proposed_rule_id").references(() => bankRules.id),
    proposedTaxWithheld: bigint("proposed_tax_withheld", { mode: "number" }),
    rejectedCategory: bankTxnCategoryEnum("rejected_category"),
    rejectReason: text("reject_reason"),
    rejectedAt: timestamp("rejected_at", { withTimezone: true }),
    externalKey: text("external_key"),
    rawPayload: text("raw_payload"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index("bank_txns_account_date_idx").on(t.bankAccountId, t.txnDate),
    uniqueIndex("bank_txns_external_key_uidx").on(t.externalKey),
  ],
);

export const journalEntries = pgTable(
  "journal_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entryDate: date("entry_date").notNull(),
    month: integer("month").notNull(),
    year: integer("year").notNull(),
    refNumber: text("ref_number"),
    department: text("department").default("Head Office"),
    projectId: uuid("project_id").references(() => projects.id),
    projectLabel: text("project_label"),
    memo: text("memo"),
    sourceType: text("source_type"),
    sourceId: uuid("source_id"),
    reversesEntryId: uuid("reverses_entry_id").references(
      (): AnyPgColumn => journalEntries.id,
    ),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index("journal_entries_date_idx").on(t.entryDate),
    index("journal_entries_year_month_idx").on(t.year, t.month),
  ],
);

export const journalLines = pgTable(
  "journal_lines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    journalEntryId: uuid("journal_entry_id")
      .references(() => journalEntries.id, { onDelete: "cascade" })
      .notNull(),
    accountId: uuid("account_id")
      .references(() => accounts.id)
      .notNull(),
    debit: bigint("debit", { mode: "number" }).default(0).notNull(),
    credit: bigint("credit", { mode: "number" }).default(0).notNull(),
    lineNo: integer("line_no").default(1).notNull(),
  },
  (t) => [index("journal_lines_entry_idx").on(t.journalEntryId)],
);

export const journalProposals = pgTable(
  "journal_proposals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entryDate: date("entry_date").notNull(),
    refNumber: text("ref_number"),
    memo: text("memo"),
    projectCode: text("project_code"),
    lines: jsonb("lines").$type<JournalProposalLine[]>().notNull(),
    reason: text("reason").notNull(),
    status: text("status", { enum: PROPOSAL_STATUSES })
      .default("pending")
      .notNull(),
    proposedBy: uuid("proposed_by"),
    rejectReason: text("reject_reason"),
    resolvedBy: uuid("resolved_by"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    journalEntryId: uuid("journal_entry_id").references(
      () => journalEntries.id,
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index("journal_proposals_status_idx").on(t.status, t.createdAt)],
);

export const bankAccountsRelations = relations(bankAccounts, ({ many }) => ({
  transactions: many(bankTransactions),
}));

export const bankRulesRelations = relations(bankRules, ({ one }) => ({
  bankAccount: one(bankAccounts, {
    fields: [bankRules.bankAccountId],
    references: [bankAccounts.id],
  }),
  matchedCustomer: one(customers, {
    fields: [bankRules.matchedCustomerId],
    references: [customers.id],
  }),
}));

export const bankTransactionsRelations = relations(
  bankTransactions,
  ({ one }) => ({
    bankAccount: one(bankAccounts, {
      fields: [bankTransactions.bankAccountId],
      references: [bankAccounts.id],
    }),
    matchedInvoice: one(invoices, {
      fields: [bankTransactions.matchedInvoiceId],
      references: [invoices.id],
    }),
  }),
);

export const customersRelations = relations(customers, ({ many }) => ({
  invoices: many(invoices),
  projects: many(projects),
}));

export const invoicesRelations = relations(invoices, ({ one, many }) => ({
  customer: one(customers, {
    fields: [invoices.customerId],
    references: [customers.id],
  }),
  project: one(projects, {
    fields: [invoices.projectId],
    references: [projects.id],
  }),
  payments: many(invoicePayments),
}));

export const invoicePaymentsRelations = relations(
  invoicePayments,
  ({ one }) => ({
    invoice: one(invoices, {
      fields: [invoicePayments.invoiceId],
      references: [invoices.id],
    }),
    bankAccount: one(bankAccounts, {
      fields: [invoicePayments.bankAccountId],
      references: [bankAccounts.id],
    }),
  }),
);

export const journalEntriesRelations = relations(
  journalEntries,
  ({ many, one }) => ({
    lines: many(journalLines),
    project: one(projects, {
      fields: [journalEntries.projectId],
      references: [projects.id],
    }),
  }),
);

export const journalLinesRelations = relations(journalLines, ({ one }) => ({
  entry: one(journalEntries, {
    fields: [journalLines.journalEntryId],
    references: [journalEntries.id],
  }),
  account: one(accounts, {
    fields: [journalLines.accountId],
    references: [accounts.id],
  }),
}));
