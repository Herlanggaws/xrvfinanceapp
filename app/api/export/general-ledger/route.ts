import { NextRequest, NextResponse } from "next/server";
import { exportGeneralLedgerCsvAction } from "@/lib/actions/export";
import { getDefaultYear } from "@/lib/services/settings";

function parseYear(value: string | null, fallback: number) {
  if (!value) return fallback;
  const n = Number(value);
  return Number.isFinite(n) && n > 1900 ? Math.trunc(n) : fallback;
}

function parseMonth(value: string | null) {
  if (!value) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 && n <= 12 ? Math.trunc(n) : undefined;
}

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const accountCode = params.get("account")?.trim();
    if (!accountCode) {
      return NextResponse.json(
        { error: "Query parameter account is required" },
        { status: 400 },
      );
    }

    const year = parseYear(params.get("year"), await getDefaultYear());
    const month = parseMonth(params.get("month"));
    const modeParam = params.get("mode");
    const mode = modeParam === "period" ? "period" : "cumulative";

    const csv = await exportGeneralLedgerCsvAction({
      accountCode,
      year,
      month,
      mode,
    });

    const suffix =
      month != null
        ? `${year}-${String(month).padStart(2, "0")}`
        : String(year);
    const safeCode = accountCode.replace(/[^a-zA-Z0-9-]/g, "_");

    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="general-ledger-${safeCode}-${suffix}.csv"`,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Export failed";
    const status = message.includes("required") || message.includes("not found")
      ? 400
      : 401;
    return NextResponse.json({ error: message }, { status });
  }
}
