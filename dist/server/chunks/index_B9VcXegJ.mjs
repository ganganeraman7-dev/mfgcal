globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, a as Fragment, d as renderTemplate, g as renderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { i as createInvitedUser, o as createSession, u as getSessionCookie } from "./auth_BwYlULH-.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/invite/accept/index.astro
var accept_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Index,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Index = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index;
	const db = env.DB;
	const token = Astro.url.searchParams.get("token");
	let error = "";
	let success = "";
	let invitation = null;
	let company = null;
	let mode = token ? "invitation" : "code";
	if (token) {
		invitation = await db.prepare("SELECT * FROM invitations WHERE id = ? AND status = 'pending'").bind(token).first();
		if (!invitation) error = "Invitation not found or already used.";
		else if (new Date(invitation.expires_at) < /* @__PURE__ */ new Date()) error = "Invitation has expired.";
		else company = await db.prepare("SELECT name FROM companies WHERE id = ?").bind(invitation.company_id).first();
	}
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action")?.toString();
		if (action === "accept_invite" && invitation && !error) {
			const name = form.get("name")?.toString().trim() || "";
			const password = form.get("password")?.toString() || "";
			if (!name) error = "Name is required.";
			else if (password.length < 8) error = "Password must be at least 8 characters.";
			else {
				const existingUser = await db.prepare("SELECT id FROM users WHERE email = ?").bind(invitation.email).first();
				if (existingUser) {
					await db.prepare("UPDATE users SET company_id = ?, role = ?, department = ?, access_type = ? WHERE id = ?").bind(invitation.company_id, invitation.role, invitation.department, invitation.access_type || invitation.role, existingUser.id).run();
					await db.prepare("UPDATE invitations SET status = 'accepted', accepted_at = datetime('now') WHERE id = ?").bind(token).run();
					const session = await createSession(db, existingUser.id, Astro.request);
					return new Response(null, {
						status: 302,
						headers: {
							Location: "/workspace",
							"Set-Cookie": getSessionCookie(session.id)
						}
					});
				} else {
					const user = await createInvitedUser(db, invitation.email, password, name, invitation.company_id, invitation.role, invitation.department, invitation.access_type || invitation.role);
					await db.prepare("UPDATE invitations SET status = 'accepted', accepted_at = datetime('now') WHERE id = ?").bind(token).run();
					await db.prepare("UPDATE users SET onboarding_completed = 1 WHERE id = ?").bind(user.id).run();
					const session = await createSession(db, user.id, Astro.request);
					return new Response(null, {
						status: 302,
						headers: {
							Location: "/workspace",
							"Set-Cookie": getSessionCookie(session.id)
						}
					});
				}
			}
		}
		if (action === "join_by_code") {
			const name = form.get("name")?.toString().trim() || "";
			const email = form.get("email")?.toString().trim().toLowerCase() || "";
			const code = form.get("join_code")?.toString().trim().toUpperCase() || "";
			const password = form.get("password")?.toString() || "";
			if (!name || !email || !code || !password) error = "All fields are required.";
			else if (password.length < 8) error = "Password must be at least 8 characters.";
			else {
				const comp = await db.prepare("SELECT id, name FROM companies WHERE join_code = ?").bind(code).first();
				if (!comp) error = "Invalid company code. Check with your workspace owner.";
				else if (await db.prepare("SELECT id FROM users WHERE email = ?").bind(email).first()) error = "An account with this email already exists. Please sign in and use the \"Join Workspace\" option from your profile menu.";
				else {
					const reqId = crypto.randomUUID();
					await db.prepare("INSERT INTO access_requests (id, email, name, company_id) VALUES (?, ?, ?, ?)").bind(reqId, email, name, comp.id).run();
					success = `Request sent to ${comp.name}! The workspace owner will review and approve your access.`;
					mode = "code";
				}
			}
		}
	}
	return renderTemplate`<html lang="en" data-astro-cid-psblponf><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Join Workspace — MfgCal</title><script>(function(){if(localStorage.getItem('theme')==='light')document.documentElement.classList.add('light')})()<\/script>${renderHead($$result)}</head><body data-astro-cid-psblponf><div class="card" data-astro-cid-psblponf><h1 data-astro-cid-psblponf>Join a Workspace</h1><p class="sub" data-astro-cid-psblponf>Join your team's manufacturing workspace</p>${error && renderTemplate`<div class="error" data-astro-cid-psblponf>${error}</div>`}${success && renderTemplate`<div class="success" data-astro-cid-psblponf>${success}</div>`}${mode === "invitation" && invitation && !error && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<p style="font-size:.875rem;margin-bottom:1rem" data-astro-cid-psblponf>You've been invited to <strong class="info" data-astro-cid-psblponf>${company?.name}</strong> as <span class="info" data-astro-cid-psblponf>${invitation.role}</span></p><form method="POST" data-astro-cid-psblponf><input type="hidden" name="action" value="accept_invite" data-astro-cid-psblponf><div class="field" data-astro-cid-psblponf><label data-astro-cid-psblponf>Email</label><input type="email"${addAttribute(invitation.email, "value")} disabled data-astro-cid-psblponf></div><div class="field" data-astro-cid-psblponf><label data-astro-cid-psblponf>Your Name</label><input type="text" name="name" required data-astro-cid-psblponf></div><div class="field" data-astro-cid-psblponf><label data-astro-cid-psblponf>Create Password</label><input type="password" name="password" minlength="8" required placeholder="Min. 8 characters" data-astro-cid-psblponf></div><button type="submit" data-astro-cid-psblponf>Join Workspace</button></form>` })}`}${mode === "code" && !success && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<div class="tabs" data-astro-cid-psblponf><div class="tab active" id="tab-code" data-astro-cid-psblponf>Company Code</div><div class="tab" id="tab-token" data-astro-cid-psblponf>Have Invite Link?</div></div><div class="panel active" id="panel-code" data-astro-cid-psblponf><form method="POST" data-astro-cid-psblponf><input type="hidden" name="action" value="join_by_code" data-astro-cid-psblponf><div class="field" data-astro-cid-psblponf><label data-astro-cid-psblponf>Your Name</label><input type="text" name="name" required placeholder="Full name" data-astro-cid-psblponf></div><div class="field" data-astro-cid-psblponf><label data-astro-cid-psblponf>Your Email</label><input type="email" name="email" required placeholder="you@email.com" data-astro-cid-psblponf></div><div class="field" data-astro-cid-psblponf><label data-astro-cid-psblponf>Company Code</label><input type="text" name="join_code" required placeholder="PREC-4829" style="font-family:monospace;letter-spacing:.1em" data-astro-cid-psblponf><p class="hint" data-astro-cid-psblponf>Ask your workspace owner for the code (Settings → Team)</p></div><div class="field" data-astro-cid-psblponf><label data-astro-cid-psblponf>Password</label><input type="password" name="password" minlength="8" required placeholder="Min. 8 characters" data-astro-cid-psblponf></div><button type="submit" data-astro-cid-psblponf>Request to Join</button></form></div><div class="panel" id="panel-token" data-astro-cid-psblponf><p style="font-size:.875rem;color:#a1a1aa;margin-bottom:1rem" data-astro-cid-psblponf>Paste your full invitation link in the browser address bar, or enter the token below:</p><form onsubmit="window.location.href='/workspace/invite/accept?token='+this.t.value;return false" data-astro-cid-psblponf><div class="field" data-astro-cid-psblponf><label data-astro-cid-psblponf>Invitation Token</label><input type="text" name="t" required placeholder="Paste token here" data-astro-cid-psblponf></div><button type="submit" data-astro-cid-psblponf>Go to Invitation</button></form></div>` })}`}<p style="margin-top:1.5rem;text-align:center" data-astro-cid-psblponf><a href="/workspace/signup/" data-astro-cid-psblponf>Create new workspace</a> · <a href="/workspace/login/" data-astro-cid-psblponf>Sign in</a></p></div><script>
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('panel-' + tab.id.replace('tab-','')).classList.add('active');
  });
});
<\/script></body></html>`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/invite/accept/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/invite/accept/index.astro";
var $$url = "/workspace/invite/accept/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/invite/accept/index@_@astro
var page = () => accept_exports;
//#endregion
export { page };
