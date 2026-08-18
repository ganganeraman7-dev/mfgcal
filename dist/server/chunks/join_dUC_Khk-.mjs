globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_mA29_NsY.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/join.astro
var join_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Join,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Join = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Join;
	const user = Astro.locals.user;
	const db = env.DB;
	let error = "";
	let success = "";
	if (Astro.request.method === "POST") {
		const code = (await Astro.request.formData()).get("join_code")?.toString().trim().toUpperCase() || "";
		if (!code) error = "Please enter a company code.";
		else {
			const comp = await db.prepare("SELECT id, name FROM companies WHERE join_code = ?").bind(code).first();
			if (!comp) error = "Invalid company code. Please check with the workspace owner.";
			else if (comp.id === user.company_id) error = "You are already a member of this workspace.";
			else if (await db.prepare("SELECT id, status FROM access_requests WHERE email = ? AND company_id = ? AND status = 'pending'").bind(user.email, comp.id).first()) error = "You already have a pending request for this workspace. Please wait for approval.";
			else {
				const reqId = crypto.randomUUID();
				await db.prepare("INSERT INTO access_requests (id, email, name, company_id) VALUES (?, ?, ?, ?)").bind(reqId, user.email, user.name, comp.id).run();
				success = `Request sent to "${comp.name}"! The workspace owner will review and approve your access. You'll be notified once approved.`;
			}
		}
	}
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Join Workspace",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-md mx-auto mt-8"><div class="bg-surface-card border border-border rounded-xl p-6"><h1 class="heading-1-workspace mb-2">Join a Workspace</h1><p class="text-sm text-text-muted mb-6">Enter the company code shared by the workspace owner to request access.</p>${error && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger mb-4">${error}</div>`}${success && renderTemplate`<div class="p-3 bg-success/10 border border-success/30 rounded-lg text-sm text-success mb-4">${success}</div>`}${!success && renderTemplate`<form method="POST" class="space-y-4"><div><label class="block text-xs text-text-muted mb-1.5">Your Email</label><input type="email"${addAttribute(user.email, "value")} disabled class="w-full px-3 py-2.5 bg-surface border border-border rounded-lg text-sm text-text-muted cursor-not-allowed"></div><div><label for="join_code" class="block text-xs text-text-muted mb-1.5">Company Code</label><input type="text" id="join_code" name="join_code" required placeholder="e.g. MFGC-5021" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm font-mono tracking-wider focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><p class="text-xs text-text-muted mt-1">Ask the workspace owner for this code (found in Settings → Team)</p></div><button type="submit" class="w-full px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Request to Join</button></form>`}${success && renderTemplate`<a href="/workspace/" class="block w-full px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors text-center">Back to Dashboard</a>`}</div></div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/join.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/join.astro";
var $$url = "/workspace/join/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/join@_@astro
var page = () => join_exports;
//#endregion
export { page };
