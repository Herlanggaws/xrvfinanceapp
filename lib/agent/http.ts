import { NextResponse } from "next/server";
import { requireAgentAuth } from "@/lib/agent/auth";

export function jsonOk(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function jsonError(error: unknown, status = 400) {
  const message = error instanceof Error ? error.message : "Request failed";
  return NextResponse.json({ error: message }, { status });
}

export async function withAgentAuth(
  request: Request,
  handler: () => Promise<NextResponse>,
) {
  const denied = requireAgentAuth(request);
  if (denied) return denied;
  try {
    return await handler();
  } catch (error) {
    return jsonError(error);
  }
}
