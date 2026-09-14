/**
 * Safe API error handling for document endpoints (and other JSON APIs).
 *
 * Goal: never leak SQL / schema / stack details (e.g. "D1_ERROR: no such table:
 * documents_broken") to end users. The real technical error is logged
 * server-side (visible in `wrangler tail` / Workers logs) while the client
 * receives a stable, user-friendly message and an error code for support.
 */

export interface SafeErrorBody {
  error: string;
  code: string;
}

/** Patterns that indicate an internal/technical error that must never be shown to users. */
const INTERNAL_ERROR_SIGNATURES = [
  'D1_ERROR',
  'SQLITE_ERROR',
  'no such table',
  'no such column',
  'syntax error',
  'FOREIGN KEY constraint',
  'UNIQUE constraint',
  'NOT NULL constraint',
  'documents_broken',
];

/**
 * Returns true if the raw error message looks like a leaked internal/DB error.
 */
export function isInternalError(message: string): boolean {
  const lower = message.toLowerCase();
  return INTERNAL_ERROR_SIGNATURES.some((sig) => lower.includes(sig.toLowerCase()));
}

/**
 * Log the real error server-side and return a sanitized JSON Response.
 *
 * @param context  Short label for where the error occurred (e.g. "documents.download").
 * @param err      The caught error.
 * @param userMessage  Optional friendly message to show the user.
 * @param status   HTTP status (default 500).
 */
export function handleApiError(
  context: string,
  err: unknown,
  userMessage = 'Something went wrong. Please try again.',
  status = 500,
): Response {
  const message = err instanceof Error ? err.message : String(err);
  const stack = err instanceof Error ? err.stack : undefined;

  // Always log the real error server-side for diagnostics.
  console.error(`[${context}] ${message}`, stack ? { stack } : '');

  // Never surface internal DB/SQL details to the client.
  const safeMessage = isInternalError(message) ? userMessage : (message || userMessage);

  const body: SafeErrorBody = {
    error: safeMessage,
    code: context,
  };
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Build an HTML error page for endpoints that stream files (opened via
 * `<a target="_blank">`), so the user does not see raw JSON/SQL in a browser tab.
 */
export function htmlErrorResponse(userMessage: string, status = 500): Response {
  const safe = userMessage.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c] as string));
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Document unavailable</title>
<style>body{font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;display:flex;align-items:center;justify-content:center;height:100vh;margin:0}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:32px 40px;max-width:420px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.08)}
h1{font-size:18px;margin:0 0 8px}p{color:#475569;font-size:14px;margin:0}</style></head>
<body><div class="card"><h1>Document unavailable</h1><p>${safe}</p></div></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
