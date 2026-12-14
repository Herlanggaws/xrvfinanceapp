import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

function getExpectedKey() {
  return process.env.AGENT_API_KEY?.trim() ?? "";
}

export function assertAgentApiKeyConfigured() {
  if (!getExpectedKey()) {
    throw new Error("AGENT_API_KEY is not configured");
  }
}

export function verifyAgentBearer(request: Request): boolean {
  const expected = getExpectedKey();
  if (!expected) return false;

  const header = request.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;

  const provided = match[1].trim();
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function unauthorizedJson(message = "Unauthorized") {
  return NextResponse.json({ error: message }, { status: 401 });
}

export function requireAgentAuth(request: Request): NextResponse | null {
  try {
    assertAgentApiKeyConfigured();
  } catch {
    return NextResponse.json(
      { error: "AGENT_API_KEY is not configured on the server" },
      { status: 500 },
    );
  }

  if (!verifyAgentBearer(request)) {
    return unauthorizedJson("Invalid or missing agent API key");
  }

  return null;
}
