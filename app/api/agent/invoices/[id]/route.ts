import { jsonOk, withHermesAuth } from "@/lib/agent/http";
import { getInvoice } from "@/lib/services/invoices";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  return withHermesAuth(request, async () => {
    const { id } = await params;
    const invoice = await getInvoice(id);
    return jsonOk({ invoice });
  });
}
