import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";

export const DEFAULT_COMPANY_NAME = "PT Elang Senang Sejahtera";
export const DEFAULT_PPH_RATE_BPS = 50;

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type AppSettings = {
  id: string | null;
  companyName: string;
  defaultYear: number | null;
  pphRateBps: number;
  lockedThrough: string | null;
};

export async function getSettings(): Promise<AppSettings> {
  try {
    const rows = await db
      .select()
      .from(appSettings)
      .orderBy(asc(appSettings.updatedAt))
      .limit(1);

    const row = rows[0];
    if (!row) {
      return {
        id: null,
        companyName: DEFAULT_COMPANY_NAME,
        defaultYear: null,
        pphRateBps: DEFAULT_PPH_RATE_BPS,
        lockedThrough: null,
      };
    }

    return {
      id: row.id,
      companyName: row.companyName,
      defaultYear: row.defaultYear,
      pphRateBps: row.pphRateBps,
      lockedThrough: row.lockedThrough,
    };
  } catch (error) {
    // Pooler blips (EADDRNOTAVAIL / transient) should not take down Reports.
    console.error("getSettings failed; using defaults", error);
    return {
      id: null,
      companyName: DEFAULT_COMPANY_NAME,
      defaultYear: null,
      pphRateBps: DEFAULT_PPH_RATE_BPS,
      lockedThrough: null,
    };
  }
}

export async function getDefaultYear(): Promise<number> {
  const settings = await getSettings();
  return settings.defaultYear ?? new Date().getFullYear();
}

function normalizeLockedThrough(value: string | null): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;

  const isValidDate =
    ISO_DATE_PATTERN.test(trimmed) &&
    new Date(`${trimmed}T00:00:00.000Z`).toISOString().slice(0, 10) === trimmed;
  if (!isValidDate) {
    throw new Error("Locked through must be a valid date (YYYY-MM-DD)");
  }
  return trimmed;
}

export async function updateSettings(input: {
  companyName: string;
  defaultYear: number | null;
  pphRateBps: number;
  lockedThrough: string | null;
}) {
  const companyName = input.companyName.trim();
  if (!companyName) throw new Error("Company name is required");

  const pphRateBps = Math.trunc(input.pphRateBps);
  if (!Number.isFinite(pphRateBps) || pphRateBps < 0 || pphRateBps > 10000) {
    throw new Error("PPh rate must be between 0 and 100%");
  }

  let defaultYear = input.defaultYear;
  if (defaultYear != null) {
    defaultYear = Math.trunc(defaultYear);
    if (defaultYear < 2000 || defaultYear > 2100) {
      throw new Error("Default year must be between 2000 and 2100");
    }
  }

  const lockedThrough = normalizeLockedThrough(input.lockedThrough);

  const existing = await getSettings();
  const values = {
    companyName,
    defaultYear,
    pphRateBps,
    lockedThrough,
    updatedAt: new Date(),
  };

  if (existing.id) {
    const [row] = await db
      .update(appSettings)
      .set(values)
      .where(eq(appSettings.id, existing.id))
      .returning();
    return row;
  }

  const [row] = await db.insert(appSettings).values(values).returning();
  return row;
}
