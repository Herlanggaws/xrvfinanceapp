import { CLAUDE_ACTOR_ID } from "@/lib/system-actor";
import { jsonOk, withAgentAuth } from "@/lib/agent/http";
import {
  createJournal,
  listRecentJournals,
} from "@/lib/services/journals";

export async function GET(request: Request) {
  return withAgentAuth(request, async () => {
    const { searchParams } = new URL(request.url);
    const limit = Number(searchParams.get("limit") ?? 50);
    const journals = await listRecentJournals(
      Number.isFinite(limit) && limit > 0 ? limit : 50,
    );
    return jsonOk({ journals });
  });
}

export async function POST(request: Request) {
  return withAgentAuth(request, async () => {
    const body = (await request.json()) as {
      entryDate?: string;
      refNumber?: string | null;
      memo?: string | null;
      projectLabel?: string | null;
      lines?: Array<{
        accountCode: string;
        debit: number | string;
        credit: number | string;
      }>;
    };

    const journal = await createJournal({
      entryDate: body.entryDate ?? "",
      refNumber: body.refNumber,
      memo: body.memo,
      projectLabel: body.projectLabel,
      lines: body.lines ?? [],
      createdBy: CLAUDE_ACTOR_ID,
    });
    return jsonOk({ journal }, 201);
  });
}
