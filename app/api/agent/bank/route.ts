import { jsonOk, withAgentAuth } from "@/lib/agent/http";
import {
  isBankTxnCategory,
  type BankTxnCategory,
} from "@/lib/bank-categories";
import {
  categorizeBankTransaction,
  importBankTransactions,
  listBankAccounts,
  listBankTransactions,
} from "@/lib/services/bank";

export async function GET(request: Request) {
  return withAgentAuth(request, async () => {
    const { searchParams } = new URL(request.url);
    const resource = searchParams.get("resource") ?? "accounts";
    const limit = Number(searchParams.get("limit") ?? 100);

    if (resource === "transactions") {
      const transactions = await listBankTransactions(
        Number.isFinite(limit) && limit > 0 ? limit : 100,
      );
      return jsonOk({ transactions });
    }

    const accounts = await listBankAccounts();
    return jsonOk({ accounts });
  });
}

export async function POST(request: Request) {
  return withAgentAuth(request, async () => {
    const body = (await request.json()) as {
      action?: string;
      bankAccountId?: string;
      csv?: string;
      id?: string;
      category?: string;
      matchedInvoiceId?: string | null;
      taxWithheld?: number;
    };

    if (body.action === "categorize") {
      const rawCategory = body.category ?? "uncategorized";
      const category: BankTxnCategory = isBankTxnCategory(rawCategory)
        ? rawCategory
        : "uncategorized";
      const result = await categorizeBankTransaction({
        id: body.id ?? "",
        category,
        matchedInvoiceId: body.matchedInvoiceId,
        taxWithheld: body.taxWithheld,
      });
      return jsonOk(result);
    }

    const result = await importBankTransactions({
      bankAccountId: body.bankAccountId ?? "",
      csv: body.csv ?? "",
    });
    return jsonOk(result, 201);
  });
}
