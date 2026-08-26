import { jsonOk, withHermesAuth } from "@/lib/agent/http";
import { exportInvoicesCsv } from "@/lib/services/invoices";

export async function GET(request: Request) {
  return withHermesAuth(request, async () => {
    const csv = await exportInvoicesCsv();
    return jsonOk({ csv });
  });
}
