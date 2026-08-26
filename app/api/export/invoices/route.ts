import { NextResponse } from "next/server";
import { exportInvoicesCsvAction } from "@/lib/actions/export";

export async function GET() {
  try {
    const csv = await exportInvoicesCsvAction();
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="invoices.csv"',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Export failed" },
      { status: 401 },
    );
  }
}
