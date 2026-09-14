globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { p as invalidateAllSessions } from "./auth_BwYlULH-.mjs";
import { t as CANONICAL_ACCESS_TYPE_MAP } from "./template-service_BnaU4rYa.mjs";
import { m as resolveAccessType, o as canManageTeam } from "./rbac_CovylN5n.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_vltqn-pJ.mjs";
import { n as getClientIp, r as logAudit } from "./audit_BpYC0cKo.mjs";
import { i as validateTeamAccessType, n as getAccessTypeLabelsMap, r as getTeamAssignableRoles } from "./team-departments_D-Tfmf9n.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/settings/team.astro
var team_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Team,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Team = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Team;
	const user = Astro.locals.user;
	Astro.locals.can;
	const db = env.DB;
	if (!canManageTeam(user.role)) return Astro.redirect("/workspace/403/");
	if (!user.company_id) return Astro.redirect("/workspace");
	const assignableRoles = await getTeamAssignableRoles(db, user.company_id);
	const labelsMap = await getAccessTypeLabelsMap(db, user.company_id);
	let success = "";
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action")?.toString();
		if (action === "update_access_type") {
			const targetId = form.get("target_user_id")?.toString();
			const newAccessType = form.get("access_type")?.toString();
			if (targetId && newAccessType && await validateTeamAccessType(db, user.company_id, newAccessType)) {
				const target = await db.prepare("SELECT id, email, role, access_type FROM users WHERE id = ? AND company_id = ?").bind(targetId, user.company_id).first();
				if (target && target.role !== "owner" && target.id !== user.id) {
					const roleFromAccess = (() => {
						if (["admin", "management"].includes(newAccessType)) return "admin";
						if (newAccessType === "business_development") return "sales";
						if (newAccessType === "product_development") return "engineering";
						if (["manufacturing_engineering", "tool_engineering"].includes(newAccessType)) return "engineering";
						if (["material", "sourcing"].includes(newAccessType)) return "procurement";
						if (newAccessType === "customer_pricing") return "costing";
						if (newAccessType === "read_only") return "viewer";
						return "engineering";
					})();
					const reverseCanonical = {};
					for (const [name, canonical] of Object.entries(CANONICAL_ACCESS_TYPE_MAP)) {
						if (!reverseCanonical[canonical]) reverseCanonical[canonical] = [];
						reverseCanonical[canonical].push(name);
					}
					const candidateNames = reverseCanonical[newAccessType] || [newAccessType];
					let matchingDeptId = null;
					let matchedDeptName = null;
					try {
						const allDepts = await db.prepare(`SELECT id, department_name, department_code FROM departments WHERE company_id = ? AND is_active = 1`).bind(user.company_id).all();
						for (const d of allDepts.results || []) {
							const deptCode = d.department_code.toLowerCase();
							const deptNameNorm = d.department_name.toLowerCase().replace(/\s+/g, "_");
							if (deptCode === newAccessType || deptNameNorm === newAccessType) {
								matchingDeptId = d.id;
								matchedDeptName = d.department_name;
								break;
							}
							if (candidateNames.includes(deptNameNorm) || candidateNames.includes(deptCode)) {
								matchingDeptId = d.id;
								matchedDeptName = d.department_name;
								break;
							}
						}
					} catch {}
					if (!matchedDeptName) matchedDeptName = assignableRoles.find((r) => r.code === newAccessType)?.label || newAccessType.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
					if (matchingDeptId) try {
						await db.prepare("UPDATE users SET access_type = ?, role = ?, department_id = ?, department = ?, updated_at = datetime('now') WHERE id = ?").bind(newAccessType, roleFromAccess, matchingDeptId, matchedDeptName, targetId).run();
					} catch {
						try {
							await db.prepare("UPDATE users SET access_type = ?, role = ?, department = ?, updated_at = datetime('now') WHERE id = ?").bind(newAccessType, roleFromAccess, matchedDeptName, targetId).run();
						} catch {
							await db.prepare("UPDATE users SET access_type = ?, role = ?, updated_at = datetime('now') WHERE id = ?").bind(newAccessType, roleFromAccess, targetId).run();
						}
					}
					else try {
						await db.prepare("UPDATE users SET access_type = ?, role = ?, department = ?, updated_at = datetime('now') WHERE id = ?").bind(newAccessType, roleFromAccess, matchedDeptName, targetId).run();
					} catch {
						await db.prepare("UPDATE users SET access_type = ?, role = ?, updated_at = datetime('now') WHERE id = ?").bind(newAccessType, roleFromAccess, targetId).run();
					}
					await logAudit(db, {
						userId: user.id,
						userEmail: user.email,
						action: "rfq.updated",
						entityType: "user",
						entityId: targetId,
						oldValue: { access_type: target.access_type },
						newValue: { access_type: newAccessType },
						ipAddress: getClientIp(Astro.request)
					});
					success = `Access type updated for ${target.email}.`;
				}
			}
		}
		if (action === "disable_user" && (user.role === "owner" || user.role === "super_admin")) {
			const targetId = form.get("target_user_id")?.toString();
			if (targetId && targetId !== user.id) {
				const target = await db.prepare("SELECT id, role, status FROM users WHERE id = ? AND company_id = ?").bind(targetId, user.company_id).first();
				if (target && target.role !== "owner") {
					const newStatus = target.status === "active" ? "disabled" : "active";
					await db.prepare("UPDATE users SET status = ? WHERE id = ?").bind(newStatus, targetId).run();
					if (newStatus === "disabled") await invalidateAllSessions(db, targetId);
					success = newStatus === "disabled" ? "User disabled." : "User re-enabled.";
				}
			}
		}
		if (action === "remove_user" && (user.role === "owner" || user.role === "super_admin")) {
			const targetId = form.get("target_user_id")?.toString();
			if (targetId && targetId !== user.id) {
				const target = await db.prepare("SELECT id, email, role FROM users WHERE id = ? AND company_id = ?").bind(targetId, user.company_id).first();
				if (target && target.role !== "owner") {
					await db.prepare("UPDATE users SET company_id = NULL, role = 'viewer' WHERE id = ?").bind(targetId).run();
					await invalidateAllSessions(db, targetId);
					await logAudit(db, {
						userId: user.id,
						userEmail: user.email,
						action: "rfq.deleted",
						entityType: "user",
						entityId: targetId,
						oldValue: { email: target.email },
						ipAddress: getClientIp(Astro.request)
					});
					success = `${target.email} removed from workspace.`;
				}
			}
		}
		if (action === "revoke_invite") {
			const invId = form.get("invitation_id")?.toString();
			if (invId) await db.prepare("UPDATE invitations SET status = 'revoked' WHERE id = ? AND company_id = ?").bind(invId, user.company_id).run();
			success = "Invitation revoked.";
		}
		if (action === "approve_request" && (user.role === "owner" || user.role === "super_admin" || user.role === "admin" || user.role === "sales")) {
			const reqId = form.get("request_id")?.toString();
			if (reqId) {
				const req = await db.prepare("SELECT * FROM access_requests WHERE id = ? AND company_id = ? AND status = 'pending'").bind(reqId, user.company_id).first();
				if (req) {
					const invId = crypto.randomUUID();
					const expires = new Date(Date.now() + 10080 * 60 * 1e3).toISOString();
					await db.prepare("INSERT INTO invitations (id, company_id, email, role, invited_by, status, expires_at) VALUES (?, ?, ?, 'viewer', ?, 'pending', ?)").bind(invId, user.company_id, req.email, user.id, expires).run();
					await db.prepare("UPDATE access_requests SET status = 'approved', reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ?").bind(user.id, reqId).run();
					success = `${req.email} approved. Invitation sent.`;
				}
			}
		}
		if (action === "reject_request" && (user.role === "owner" || user.role === "super_admin" || user.role === "admin" || user.role === "sales")) {
			const reqId = form.get("request_id")?.toString();
			if (reqId) {
				await db.prepare("UPDATE access_requests SET status = 'rejected', reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ? AND company_id = ?").bind(user.id, reqId, user.company_id).run();
				success = "Access request rejected.";
			}
		}
		if (success) return Astro.redirect("/workspace/settings/team?success=" + encodeURIComponent(success));
	}
	const successMsg = Astro.url.searchParams.get("success") || "";
	let members = [];
	try {
		members = (await db.prepare("SELECT u.id, u.name, u.email, u.role, COALESCE(d.department_name, u.department) as department, u.access_type, u.status, u.last_login_at, u.created_at FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.company_id = ? ORDER BY CASE u.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.created_at").bind(user.company_id).all()).results || [];
	} catch {
		members = (await db.prepare("SELECT id, name, email, role, department, access_type, status, last_login_at, created_at FROM users WHERE company_id = ? ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, created_at").bind(user.company_id).all()).results || [];
	}
	const pendingInvites = (await db.prepare("SELECT id, email, role, access_type, expires_at, created_at FROM invitations WHERE company_id = ? AND status = 'pending' ORDER BY created_at DESC").bind(user.company_id).all()).results || [];
	const accessRequests = (await db.prepare("SELECT id, email, name, created_at FROM access_requests WHERE company_id = ? AND status = 'pending' ORDER BY created_at DESC").bind(user.company_id).all()).results || [];
	const company = await db.prepare("SELECT name, gst_number, industry, join_code, domain FROM companies WHERE id = ?").bind(user.company_id).first();
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Team Management",
		"user": user
	}, { "default": async ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-4xl space-y-6"><div class="flex items-center justify-between"><div><h1 class="heading-1-workspace">Team Management</h1><p class="text-sm text-text-muted">${company?.name} · ${members.length} member${members.length !== 1 ? "s" : ""}</p></div><div class="flex items-center gap-3">${company?.join_code && renderTemplate`<div class="text-right"><p class="text-[10px] text-text-muted uppercase tracking-wide">Company Code</p><p class="font-mono text-sm font-semibold text-primary tracking-wider">${company.join_code}</p></div>`}<button id="btn-invite" class="px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">+ Invite Member</button></div></div>${successMsg && renderTemplate`<div class="p-3 bg-success/10 border border-success/30 rounded-lg text-sm text-success">${successMsg}</div>`}<!-- Invite Modal (hidden) --><div id="invite-panel" class="hidden bg-surface-card border border-border rounded-xl p-5"><h3 class="text-sm font-semibold mb-3">Invite New Member</h3><form id="invite-form" class="grid sm:grid-cols-3 gap-3"><input type="email" name="email" placeholder="Email" required class="px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary"><select name="access_type" class="px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm">${assignableRoles.map((role) => renderTemplate`<option${addAttribute(role.code, "value")}>${role.label}</option>`)}</select><button type="submit" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium">Send Invite</button></form><div id="invite-status" class="hidden mt-2 p-2 rounded text-xs"></div></div>${accessRequests.length > 0 && renderTemplate`<div class="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4"><h3 class="text-sm font-semibold mb-2 text-yellow-300">Pending Access Requests (${accessRequests.length})</h3>${accessRequests.map((req) => renderTemplate`<div class="flex items-center justify-between py-2 border-b border-yellow-500/10 last:border-0"><div><span class="text-sm">${req.name}</span> <span class="text-xs text-text-muted">${req.email}</span></div><div class="flex gap-2"><form method="POST"><input type="hidden" name="action" value="approve_request"><input type="hidden" name="request_id"${addAttribute(req.id, "value")}><button class="px-3 py-1 text-xs bg-success/20 text-success rounded">Approve</button></form><form method="POST"><input type="hidden" name="action" value="reject_request"><input type="hidden" name="request_id"${addAttribute(req.id, "value")}><button class="px-3 py-1 text-xs bg-danger/20 text-danger rounded">Reject</button></form></div></div>`)}</div>`}${pendingInvites.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4"><h3 class="text-xs font-medium text-text-muted uppercase tracking-wide mb-3">Pending Invitations</h3><div class="space-y-2">${pendingInvites.map((inv) => renderTemplate`<div class="flex items-center justify-between p-2 rounded border border-border/50 bg-surface-elevated"><div><span class="text-sm">${inv.email}</span> <span class="text-xs text-text-muted ml-2">${labelsMap[inv.access_type] || inv.access_type || inv.role}</span></div><form method="POST" class="flex items-center gap-2"><span class="text-xs text-text-muted">Expires ${(/* @__PURE__ */ new Date(inv.expires_at + "Z")).toLocaleDateString("en-IN", {
		day: "numeric",
		month: "short"
	})}</span><input type="hidden" name="action" value="revoke_invite"><input type="hidden" name="invitation_id"${addAttribute(inv.id, "value")}><button class="px-2 py-1 text-xs border border-danger/40 text-danger hover:bg-danger/10 rounded">Revoke</button></form></div>`)}</div></div>`}<div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="overflow-x-auto"><table class="w-full text-sm table-fixed"><thead class="bg-surface-elevated border-b border-border"><tr><th class="text-left px-4 py-3 font-medium text-text-muted text-xs w-[22%] min-w-[140px]">User</th><th class="text-left px-4 py-3 font-medium text-text-muted text-xs w-[18%] min-w-[100px]">Department</th><th class="text-left px-4 py-3 font-medium text-text-muted text-xs w-[20%] min-w-[120px]">Access Type</th><th class="text-left px-4 py-3 font-medium text-text-muted text-xs w-[10%] min-w-[70px]">Status</th><th class="text-left px-4 py-3 font-medium text-text-muted text-xs w-[12%] min-w-[80px]">Last Login</th><th class="text-right px-4 py-3 font-medium text-text-muted text-xs w-[18%] min-w-[120px]">Actions</th></tr></thead><tbody class="divide-y divide-border">${members.map((m) => {
		const isSelf = m.id === user.id;
		const isOwner = m.role === "owner";
		const canModify = !isSelf && !isOwner && (user.role === "owner" || user.role === "super_admin" || user.role === "admin" || user.role === "sales");
		return renderTemplate`<tr class="hover:bg-surface-elevated/50"><td class="px-4 py-3"><p class="font-medium truncate">${m.name || "—"}</p><p class="text-xs text-text-muted truncate">${m.email}</p></td><td class="px-4 py-3 text-sm"><span class="break-words line-clamp-2">${m.department || "—"}</span></td><td class="px-4 py-3"><div class="flex items-center gap-2"><span${addAttribute(`inline-block px-2 py-1 text-xs rounded break-words max-w-[140px] ${isOwner ? "bg-primary/10 text-primary" : "bg-surface-elevated border border-border"}`, "class")}>${labelsMap[resolveAccessType(m)] || resolveAccessType(m)}</span>${canModify && renderTemplate`<button type="button" class="edit-role-btn w-6 h-6 flex-shrink-0 flex items-center justify-center text-text-muted hover:text-primary hover:bg-primary/10 rounded transition-colors" title="Change access type"${addAttribute(m.id, "data-user-id")}${addAttribute(m.name || m.email, "data-user-name")}${addAttribute(m.email, "data-user-email")}${addAttribute(resolveAccessType(m), "data-current-role")}><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8.5 1.5l2 2M1 11l.5-2L9 1.5l2 2L3.5 11 1 11z"></path></svg></button>`}</div></td><td class="px-4 py-3"><span${addAttribute(`inline-block px-2 py-0.5 text-xs rounded ${m.status === "active" ? "bg-success/10 text-success" : "bg-danger/10 text-danger"}`, "class")}>${m.status || "active"}</span></td><td class="px-4 py-3 text-xs text-text-muted">${m.last_login_at ? (/* @__PURE__ */ new Date(m.last_login_at + "Z")).toLocaleDateString("en-IN", {
			day: "numeric",
			month: "short",
			year: "numeric"
		}) : "Never"}</td><td class="px-4 py-3 text-right">${canModify && (user.role === "owner" || user.role === "super_admin") && renderTemplate`<div class="flex items-center justify-end gap-1"><form method="POST"><input type="hidden" name="action" value="disable_user"><input type="hidden" name="target_user_id"${addAttribute(m.id, "value")}><button class="px-2 py-1 text-xs border border-border rounded hover:bg-surface-elevated whitespace-nowrap">${m.status === "disabled" ? "Enable" : "Disable"}</button></form><form method="POST" onsubmit="return confirm('Remove this user from the workspace?')"><input type="hidden" name="action" value="remove_user"><input type="hidden" name="target_user_id"${addAttribute(m.id, "value")}><button class="px-2 py-1 text-xs border border-danger/40 text-danger rounded hover:bg-danger/10 whitespace-nowrap">Remove</button></form></div>`}${isSelf && renderTemplate`<span class="text-xs text-text-muted">You</span>`}</td></tr>`;
	})}</tbody></table></div></div><dialog id="edit-role-modal" class="m-auto rounded-xl p-6 w-[90vw] max-w-md shadow-xl backdrop:bg-black/60" style="background-color: var(--color-surface-card); border: 1px solid var(--color-border); color: var(--color-text);"><form method="POST" id="edit-role-form"><input type="hidden" name="action" value="update_access_type"><input type="hidden" name="target_user_id" id="modal-target-user-id" value=""><h3 class="text-base font-semibold mb-1" style="color: var(--color-text);">Edit Team Member</h3><p class="text-sm mb-4" id="modal-user-context" style="color: var(--color-text-muted);"></p><label class="block mb-4"><span class="text-sm font-medium" style="color: var(--color-text-muted);">Access Type</span><select name="access_type" id="modal-access-type" class="mt-1.5 w-full rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary" style="background-color: var(--color-surface-elevated); border: 1px solid var(--color-border); color: var(--color-text);">${assignableRoles.map((role) => renderTemplate`<option${addAttribute(role.code, "value")}>${role.label}</option>`)}</select></label><div class="flex gap-2 justify-end"><button type="button" onclick="this.closest('dialog').close()" class="px-4 py-2 text-sm rounded-lg transition-colors" style="border: 1px solid var(--color-border); color: var(--color-text-muted);">Cancel</button><button type="submit" class="px-4 py-2 text-sm rounded-lg bg-primary hover:bg-primary-hover text-white font-medium transition-colors">Save</button></div></form></dialog></div><script>
  (function() {
    document.getElementById('btn-invite')?.addEventListener('click', () => {
      document.getElementById('invite-panel')?.classList.toggle('hidden');
    });
    const form = document.getElementById('invite-form');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const status = document.getElementById('invite-status');
        const fd = new FormData(form);
        status.textContent = 'Sending...'; status.className = 'mt-2 p-2 rounded text-xs bg-surface border border-border'; status.classList.remove('hidden');
        try {
          const res = await fetch('/workspace/invitations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: fd.get('email'), access_type: fd.get('access_type') }) });
          const data = await res.json();
          if (data.success) { status.className = 'mt-2 p-2 rounded text-xs bg-success/10 border border-success/30 text-success'; status.textContent = 'Invitation sent! Share link: ' + data.invite_url; form.reset(); }
          else { status.className = 'mt-2 p-2 rounded text-xs bg-danger/10 border border-danger/30 text-danger'; status.textContent = data.error; }
        } catch { status.className = 'mt-2 p-2 rounded text-xs bg-danger/10 border border-danger/30 text-danger'; status.textContent = 'Network error'; }
      });
    }

    // Edit Role Modal logic
    const modal = document.getElementById('edit-role-modal');
    const modalUserId = document.getElementById('modal-target-user-id');
    const modalContext = document.getElementById('modal-user-context');
    const modalSelect = document.getElementById('modal-access-type');

    document.querySelectorAll('.edit-role-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        const userId = btn.getAttribute('data-user-id');
        const userName = btn.getAttribute('data-user-name');
        const userEmail = btn.getAttribute('data-user-email');
        const currentRole = btn.getAttribute('data-current-role');

        modalUserId.value = userId;
        modalContext.textContent = userName + (userName !== userEmail ? ' (' + userEmail + ')' : '');
        modalSelect.value = currentRole;

        modal.showModal();
      });
    });
  })();
  <\/script>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/team.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/team.astro";
var $$url = "/workspace/settings/team/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/settings/team@_@astro
var page = () => team_exports;
//#endregion
export { page };
