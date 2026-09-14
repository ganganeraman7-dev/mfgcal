globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/documents/api-errors.ts
/** Patterns that indicate an internal/technical error that must never be shown to users. */
var INTERNAL_ERROR_SIGNATURES = [
	"D1_ERROR",
	"SQLITE_ERROR",
	"no such table",
	"no such column",
	"syntax error",
	"FOREIGN KEY constraint",
	"UNIQUE constraint",
	"NOT NULL constraint",
	"documents_broken"
];
/**
* Returns true if the raw error message looks like a leaked internal/DB error.
*/
function isInternalError(message) {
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
function handleApiError(context, err, userMessage = "Something went wrong. Please try again.", status = 500) {
	const message = err instanceof Error ? err.message : String(err);
	const stack = err instanceof Error ? err.stack : void 0;
	console.error(`[${context}] ${message}`, stack ? { stack } : "");
	const body = {
		error: isInternalError(message) ? userMessage : message || userMessage,
		code: context
	};
	return new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" }
	});
}
/**
* Build an HTML error page for endpoints that stream files (opened via
* `<a target="_blank">`), so the user does not see raw JSON/SQL in a browser tab.
*/
function htmlErrorResponse(userMessage, status = 500) {
	const html = `<!doctype html><html><head><meta charset="utf-8"><title>Document unavailable</title>
<style>body{font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;display:flex;align-items:center;justify-content:center;height:100vh;margin:0}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:32px 40px;max-width:420px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.08)}
h1{font-size:18px;margin:0 0 8px}p{color:#475569;font-size:14px;margin:0}</style></head>
<body><div class="card"><h1>Document unavailable</h1><p>${userMessage.replace(/[<>&]/g, (c) => ({
		"<": "&lt;",
		">": "&gt;",
		"&": "&amp;"
	})[c])}</p></div></body></html>`;
	return new Response(html, {
		status,
		headers: { "Content-Type": "text/html; charset=utf-8" }
	});
}
//#endregion
export { htmlErrorResponse as n, handleApiError as t };
