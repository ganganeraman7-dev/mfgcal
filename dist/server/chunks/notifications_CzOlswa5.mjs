globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/notifications.ts
var notifications_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	POST: () => POST,
	prerender: () => false
});
var GET = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) return new Response("Unauthorized", { status: 401 });
	const db = env.DB;
	const unread = await db.prepare("SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0").bind(user.id).first();
	const notifications = await db.prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20").bind(user.id).all();
	console.info("[Notifications GET]", JSON.stringify({
		userId: user.id,
		unreadCount: unread?.c || 0,
		totalFetched: (notifications.results || []).length
	}));
	return new Response(JSON.stringify({
		unread_count: unread?.c || 0,
		notifications: notifications.results
	}), { headers: { "Content-Type": "application/json" } });
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return new Response("Unauthorized", { status: 401 });
	const db = env.DB;
	const body = await request.json();
	if (body.action === "mark_read" && body.id) await db.prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?").bind(body.id, user.id).run();
	else if (body.action === "mark_all_read") await db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0").bind(user.id).run();
	return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/notifications@_@ts
var page = () => notifications_exports;
//#endregion
export { page };
