import { jsonOk, withAgentAuth } from "@/lib/agent/http";
import { getDashboardStats } from "@/lib/services/invoices";

export async function GET(request: Request) {
  return withAgentAuth(request, async () => {
    return jsonOk(await getDashboardStats());
  });
}
