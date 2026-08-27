export type ActionResult =
  | { ok: true; warning?: string }
  | { ok: false; error: string };

export function actionOk(warning?: string): ActionResult {
  return warning ? { ok: true, warning } : { ok: true };
}

export function actionError(error: unknown, fallback: string): ActionResult {
  if (error instanceof Error && error.message) {
    return { ok: false, error: error.message };
  }
  return { ok: false, error: fallback };
}
