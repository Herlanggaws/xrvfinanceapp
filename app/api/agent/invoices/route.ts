import { HERMES_ACTOR_ID } from "@/lib/agent/auth";
import { jsonOk, withHermesAuth } from "@/lib/agent/http";
import {
  createInvoice,
  listInvoices,
  recordPayment,
  voidInvoice,
} from "@/lib/services/invoices";

export async function GET(request: Request) {
  return withHermesAuth(request, async () => {
    const { searchParams } = new URL(request.url);
    const limit = Number(searchParams.get("limit") ?? 100);
    const pageSize = Number.isFinite(limit) && limit > 0 ? limit : 100;
    const { items: invoices } = await listInvoices({
      pageSize,
      includeVoided: true,
    });
    return jsonOk({ invoices });
  });
}

export async function POST(request: Request) {
  return withHermesAuth(request, async () => {
    const body = (await request.json()) as {
      action?: string;
      invoiceNumber?: string;
      customerId?: string;
      year?: number;
      month?: number;
      amount?: number;
      cost?: number;
      orderStatus?: "NEW" | "REPEAT";
      notes?: string | null;
      completedAt?: string | null;
      projectCode?: string | null;
      invoiceId?: string;
      paidAt?: string;
      bankAccountId?: string | null;
    };

    if (body.action === "record_payment") {
      const invoice = await recordPayment({
        invoiceId: body.invoiceId ?? "",
        amount: body.amount ?? 0,
        paidAt: body.paidAt ?? "",
        bankAccountId: body.bankAccountId,
        notes: body.notes,
        createdBy: HERMES_ACTOR_ID,
      });
      return jsonOk({ invoice });
    }

    if (body.action === "void") {
      const invoice = await voidInvoice(body.invoiceId ?? "");
      return jsonOk({ invoice });
    }

    const invoice = await createInvoice({
      invoiceNumber: body.invoiceNumber ?? "",
      customerId: body.customerId ?? "",
      year: body.year ?? 0,
      month: body.month ?? 0,
      amount: body.amount ?? 0,
      cost: body.cost,
      orderStatus: body.orderStatus,
      notes: body.notes,
      completedAt: body.completedAt,
      projectCode: body.projectCode,
      createdBy: HERMES_ACTOR_ID,
    });
    return jsonOk({ invoice }, 201);
  });
}
