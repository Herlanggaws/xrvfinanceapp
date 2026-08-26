import { jsonOk, withHermesAuth } from "@/lib/agent/http";
import { getDashboardStats } from "@/lib/services/invoices";

export async function GET(request: Request) {
  return withHermesAuth(request, async () => {
    return jsonOk(await getDashboardStats());
  });
}
