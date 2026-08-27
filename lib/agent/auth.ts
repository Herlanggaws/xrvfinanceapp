import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

/** Fixed UUID for Hermes mutations (created_by columns are uuid, not text). */
export const HERMES_ACTOR_ID = "00000000-0000-4000-8000-6865726d6573";
export const HERMES_ACTOR_LABEL = "hermes-agent";

function getExpectedKey() {
  return process.env.HERMES_API_KEY?.trim() ?? "";
}

export function assertHermesApiKeyConfigured() {
  if (!getExpectedKey()) {
    throw new Error("HERMES_API_KEY is not configured");
  }
}

export function verifyHermesBearer(request: Request): boolean {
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

export function requireHermesAuth(request: Request): NextResponse | null {
  try {
    assertHermesApiKeyConfigured();
  } catch {
    return NextResponse.json(
      { error: "HERMES_API_KEY is not configured on the server" },
      { status: 500 },
    );
  }

  if (!verifyHermesBearer(request)) {
    return unauthorizedJson("Invalid or missing Hermes API key");
  }

  return null;
}
