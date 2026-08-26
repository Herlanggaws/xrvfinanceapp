import { NextResponse } from "next/server";
import { requireHermesAuth } from "@/lib/agent/auth";

export function jsonOk(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function jsonError(error: unknown, status = 400) {
  const message = error instanceof Error ? error.message : "Request failed";
  return NextResponse.json({ error: message }, { status });
}

export async function withHermesAuth(
  request: Request,
  handler: () => Promise<NextResponse>,
) {
  const denied = requireHermesAuth(request);
  if (denied) return denied;
  try {
    return await handler();
  } catch (error) {
    return jsonError(error);
  }
}
