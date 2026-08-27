import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";

export const DEFAULT_COMPANY_NAME = "PT Elang Senang Sejahtera";
export const DEFAULT_PPH_RATE_BPS = 50;

export type AppSettings = {
  id: string | null;
  companyName: string;
  defaultYear: number | null;
  pphRateBps: number;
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
      };
    }

    return {
      id: row.id,
      companyName: row.companyName,
      defaultYear: row.defaultYear,
      pphRateBps: row.pphRateBps,
    };
  } catch (error) {
    // Pooler blips (EADDRNOTAVAIL / transient) should not take down Reports.
    console.error("getSettings failed; using defaults", error);
    return {
      id: null,
      companyName: DEFAULT_COMPANY_NAME,
      defaultYear: null,
      pphRateBps: DEFAULT_PPH_RATE_BPS,
    };
  }
}

export async function getDefaultYear(): Promise<number> {
  const settings = await getSettings();
  return settings.defaultYear ?? new Date().getFullYear();
}

export async function updateSettings(input: {
  companyName: string;
  defaultYear: number | null;
  pphRateBps: number;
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

  const existing = await getSettings();
  const values = {
    companyName,
    defaultYear,
    pphRateBps,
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
