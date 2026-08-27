import { jsonOk, withHermesAuth } from "@/lib/agent/http";
import { listInvoices } from "@/lib/services/invoices";

/**
 * Compatibility alias: some agents invent REST paths under /api/mcp/*.
 * Canonical access is MCP tool `list_invoices` or GET /api/agent/invoices.
 */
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
