/**
 * A tool error the model can act on: say what went wrong and what to do next.
 *
 * It is returned as an ordinary tool result with isError: true, never thrown. A thrown
 * error reaches the model as an opaque failure (or none at all), and the model may then
 * tell the user the server is down. A result like this lets it recover and try again.
 */
export function toolError(whatHappened: string, whatToDoNext: string) {
  return {
    isError: true,
    content: [{ type: "text" as const, text: `${whatHappened} ${whatToDoNext}` }],
  };
}

/** Runs a storage call, turning an unexpected failure into a recoverable tool error. */
export async function withStore<T>(
  action: string,
  run: () => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; error: ReturnType<typeof toolError> }> {
  try {
    return { ok: true, value: await run() };
  } catch (err) {
    // Log the details for the developer; give the model a short message without internals.
    console.error(`Notes store failed while trying to ${action}:`, err);
    return {
      ok: false,
      error: toolError(`The notes store couldn't ${action} just now.`, "Wait a moment and try again once."),
    };
  }
}
