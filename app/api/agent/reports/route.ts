import { jsonOk, withHermesAuth } from "@/lib/agent/http";
import { getDashboardStats } from "@/lib/services/invoices";
import {
  getProfitAndLoss,
  getProjectPnl,
  getTrialBalance,
} from "@/lib/services/journals";

export async function GET(request: Request) {
  return withHermesAuth(request, async () => {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") ?? "dashboard";
    const year = Number(searchParams.get("year") ?? new Date().getFullYear());
    const monthRaw = searchParams.get("month");
    const month = monthRaw ? Number(monthRaw) : undefined;

    if (type === "trial_balance") {
      return jsonOk({
        year,
        month: month ?? null,
        rows: await getTrialBalance(year, month),
      });
    }

    if (type === "profit_and_loss") {
      return jsonOk({ year, ...(await getProfitAndLoss(year)) });
    }

    if (type === "project_pnl") {
      return jsonOk({ year, rows: await getProjectPnl(year) });
    }

    return jsonOk(await getDashboardStats());
  });
}
