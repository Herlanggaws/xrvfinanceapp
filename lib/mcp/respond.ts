export function textResult(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

export function errorResult(error: unknown) {
  const message = error instanceof Error ? error.message : "Tool failed";
  return {
    isError: true as const,
    content: [{ type: "text" as const, text: message }],
  };
}

export async function runTool(handler: () => Promise<string>) {
  try {
    return textResult(await handler());
  } catch (error) {
    return errorResult(error);
  }
}
