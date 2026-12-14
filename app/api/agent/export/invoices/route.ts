import { jsonOk, withAgentAuth } from "@/lib/agent/http";
import { exportInvoicesCsv } from "@/lib/services/invoices";

export async function GET(request: Request) {
  return withAgentAuth(request, async () => {
    const csv = await exportInvoicesCsv();
    return jsonOk({ csv });
  });
}
