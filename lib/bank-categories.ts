export const BANK_TXN_CATEGORIES = [
  "uncategorized",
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
  "interest",
  "tax",
  "payroll",
  "other",
] as const;

export type BankTxnCategory = (typeof BANK_TXN_CATEGORIES)[number];

/** Auto-journal mapping when categorizing a bank row (not invoice_payment). */
export type CategoryJournalRule = {
  /** Fixed COA for non-interbank rules. */
  counterpartCode?: string;
  /** Resolve counterpart from the bank account of this mutasi (BCA↔BTN, Kas→BCA). */
  interbank?: boolean;
  /** DB = money out: Dr counterpart / Cr bank. CR = money in: Dr bank / Cr counterpart. */
  sides: ReadonlyArray<"DB" | "CR">;
  memo: string;
};

const JOURNAL_BY_CATEGORY: Partial<
  Record<BankTxnCategory, CategoryJournalRule>
> = {
  fee: {
    counterpartCode: "7200-99-0112",
    sides: ["DB"],
    memo: "Bank fee",
  },
  cogs: {
    counterpartCode: "5100-99-0112",
    sides: ["DB"],
    memo: "Bank cogs",
  },
  promo: {
    counterpartCode: "6100-99-0111",
    sides: ["DB"],
    memo: "Bank promo",
  },
  meals: {
    counterpartCode: "6100-99-0511",
    sides: ["DB"],
    memo: "Bank meals",
  },
  tools: {
    counterpartCode: "6100-99-0317",
    sides: ["DB"],
    memo: "Bank tools / SaaS",
  },
  staff_loan: {
    counterpartCode: "1100-99-0131",
    sides: ["DB", "CR"],
    memo: "Bank staff loan",
  },
  external_loan: {
    counterpartCode: "2100-99-0230",
    sides: ["DB", "CR"],
    memo: "Bank external loan",
  },
  interest: {
    counterpartCode: "7100-99-0112",
    sides: ["CR"],
    memo: "Bank interest",
  },
  tax: {
    counterpartCode: "7200-99-0112",
    sides: ["DB"],
    memo: "Bank tax / PPh bunga",
  },
  payroll: {
    counterpartCode: "5100-99-0115",
    sides: ["DB"],
    memo: "Bank payroll (Upah Harian)",
  },
  interbank: {
    interbank: true,
    sides: ["DB", "CR"],
    memo: "Bank interbank",
  },
};

export const BANK_CATEGORIES_WITH_JOURNAL_RULE = Object.keys(
  JOURNAL_BY_CATEGORY,
) as BankTxnCategory[];

/** Default pair: BCA↔BTN; Kas pairs with BCA. */
export function interbankCounterpartCode(thisBankCoa: string): string {
  if (thisBankCoa === "1100-99-0113") return "1100-99-0112";
  if (thisBankCoa === "1100-99-0112") return "1100-99-0113";
  return "1100-99-0113";
}

export function bankCategoryJournalRule(
  category: BankTxnCategory,
  side: "CR" | "DB",
): CategoryJournalRule | null {
  const rule = JOURNAL_BY_CATEGORY[category];
  if (!rule) return null;
  if (!rule.sides.includes(side)) return null;
  return rule;
}

export function isBankTxnCategory(value: string): value is BankTxnCategory {
  return (BANK_TXN_CATEGORIES as readonly string[]).includes(value);
}

/** COA accounts that mirror bank/cash balances; only bank rows and invoice payments may touch them. */
export const BANK_COA_CODES = [
  "1100-99-0111",
  "1100-99-0112",
  "1100-99-0113",
] as const;

export function isAssignableBankCategory(
  value: string,
): value is Exclude<BankTxnCategory, "uncategorized"> {
  return isBankTxnCategory(value) && value !== "uncategorized";
}
