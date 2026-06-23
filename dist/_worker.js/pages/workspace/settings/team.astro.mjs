globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, b as addAttribute, m as maybeRenderHead } from '../../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_Bf7zAoo6.mjs';
import { c as canManageTeam, A as ASSIGNABLE_ACCESS_TYPES, a as ACCESS_TYPE_LABELS, r as resolveAccessType } from '../../../chunks/rbac_kD9lRziG.mjs';
import { l as logAudit, g as getClientIp } from '../../../chunks/audit_Da4RSEQ0.mjs';
import { invalidateAllSessions } from '../../../chunks/auth_BRL72NZS.mjs';
export { renderers } from '../../../renderers.mjs';

var __freeze = Object.freeze;
var __defProp = Object.defineProperty;
var __template = (cooked, raw) => __freeze(__defProp(cooked, "raw", { value: __freeze(cooked.slice()) }));
var _a;
const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Team = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Team;
  const user = Astro2.locals.user;
  Astro2.locals.can;
  const db = Astro2.locals.runtime.env.DB;
  if (!canManageTeam(user.role)) return Astro2.redirect("/workspace/403");
  if (!user.company_id) return Astro2.redirect("/workspace");
  let success = "";
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const action = form.get("action")?.toString();
    if (action === "update_access_type") {
      const targetId = form.get("target_user_id")?.toString();
      const newAccessType = form.get("access_type")?.toString();
      if (targetId && newAccessType && ASSIGNABLE_ACCESS_TYPES.includes(newAccessType)) {
        const target = await db.prepare("SELECT id, email, role, access_type FROM users WHERE id = ? AND company_id = ?").bind(targetId, user.company_id).first();
        if (target && target.role !== "owner" && target.id !== user.id) {
          await db.prepare("UPDATE users SET access_type = ?, updated_at = datetime('now') WHERE id = ?").bind(newAccessType, targetId).run();
          await logAudit(db, { userId: user.id, userEmail: user.email, action: "rfq.updated", entityType: "user", entityId: targetId, oldValue: { access_type: target.access_type }, newValue: { access_type: newAccessType }, ipAddress: getClientIp(Astro2.request) });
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
          await logAudit(db, { userId: user.id, userEmail: user.email, action: "rfq.deleted", entityType: "user", entityId: targetId, oldValue: { email: target.email }, ipAddress: getClientIp(Astro2.request) });
          success = `${target.email} removed from workspace.`;
        }
      }
    }
    if (action === "revoke_invite") {
      const invId = form.get("invitation_id")?.toString();
      if (invId) await db.prepare("UPDATE invitations SET status = 'revoked' WHERE id = ? AND company_id = ?").bind(invId, user.company_id).run();
      success = "Invitation revoked.";
    }
    if (action === "approve_request" && (user.role === "owner" || user.role === "super_admin" || user.role === "admin")) {
      const reqId = form.get("request_id")?.toString();
      if (reqId) {
        const req = await db.prepare("SELECT * FROM access_requests WHERE id = ? AND company_id = ? AND status = 'pending'").bind(reqId, user.company_id).first();
        if (req) {
          const invId = crypto.randomUUID();
          const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1e3).toISOString();
          await db.prepare("INSERT INTO invitations (id, company_id, email, role, invited_by, status, expires_at) VALUES (?, ?, ?, 'viewer', ?, 'pending', ?)").bind(invId, user.company_id, req.email, user.id, expires).run();
          await db.prepare("UPDATE access_requests SET status = 'approved', reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ?").bind(user.id, reqId).run();
          success = `${req.email} approved. Invitation sent.`;
        }
      }
    }
    if (action === "reject_request" && (user.role === "owner" || user.role === "super_admin" || user.role === "admin")) {
      const reqId = form.get("request_id")?.toString();
      if (reqId) {
        await db.prepare("UPDATE access_requests SET status = 'rejected', reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ? AND company_id = ?").bind(user.id, reqId, user.company_id).run();
        success = "Access request rejected.";
      }
    }
    if (success) return Astro2.redirect("/workspace/settings/team?success=" + encodeURIComponent(success));
  }
  const successMsg = Astro2.url.searchParams.get("success") || "";
  const members = (await db.prepare("SELECT id, name, email, role, department, access_type, status, last_login_at, created_at FROM users WHERE company_id = ? ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, created_at").bind(user.company_id).all()).results || [];
  const pendingInvites = (await db.prepare("SELECT id, email, role, access_type, expires_at, created_at FROM invitations WHERE company_id = ? AND status = 'pending' ORDER BY created_at DESC").bind(user.company_id).all()).results || [];
  const accessRequests = (await db.prepare("SELECT id, email, name, created_at FROM access_requests WHERE company_id = ? AND status = 'pending' ORDER BY created_at DESC").bind(user.company_id).all()).results || [];
  const company = await db.prepare("SELECT name, gst_number, industry, join_code, domain FROM companies WHERE id = ?").bind(user.company_id).first();
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Team Management", "user": user }, { "default": async ($$result2) => renderTemplate(_a || (_a = __template([" ", '<div class="max-w-4xl space-y-6"> <div class="flex items-center justify-between"> <div> <h1 class="heading-1-workspace">Team Management</h1> <p class="text-sm text-text-muted">', " \xB7 ", " member", '</p> </div> <div class="flex items-center gap-3"> ', ' <button id="btn-invite" class="px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">+ Invite Member</button> </div> </div> ', ' <!-- Invite Modal (hidden) --> <div id="invite-panel" class="hidden bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-3">Invite New Member</h3> <form id="invite-form" class="grid sm:grid-cols-3 gap-3"> <input type="email" name="email" placeholder="Email" required class="px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary"> <select name="access_type" class="px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm"> ', ' </select> <button type="submit" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium">Send Invite</button> </form> <div id="invite-status" class="hidden mt-2 p-2 rounded text-xs"></div> </div>  ', "  ", '  <div class="bg-surface-card border border-border rounded-xl overflow-hidden"> <div class="overflow-x-auto"> <table class="w-full text-sm"> <thead class="bg-surface-elevated border-b border-border"> <tr> <th class="text-left px-4 py-3 font-medium text-text-muted text-xs">User</th> <th class="text-left px-4 py-3 font-medium text-text-muted text-xs">Access Type</th> <th class="text-left px-4 py-3 font-medium text-text-muted text-xs">Status</th> <th class="text-left px-4 py-3 font-medium text-text-muted text-xs">Last Login</th> <th class="text-right px-4 py-3 font-medium text-text-muted text-xs">Actions</th> </tr> </thead> <tbody class="divide-y divide-border"> ', " </tbody> </table> </div> </div> </div> <script>\n  (function() {\n    document.getElementById('btn-invite')?.addEventListener('click', () => {\n      document.getElementById('invite-panel')?.classList.toggle('hidden');\n    });\n    const form = document.getElementById('invite-form');\n    if (!form) return;\n    form.addEventListener('submit', async (e) => {\n      e.preventDefault();\n      const status = document.getElementById('invite-status');\n      const fd = new FormData(form);\n      status.textContent = 'Sending...'; status.className = 'mt-2 p-2 rounded text-xs bg-surface border border-border'; status.classList.remove('hidden');\n      try {\n        const res = await fetch('/workspace/invitations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: fd.get('email'), access_type: fd.get('access_type') }) });\n        const data = await res.json();\n        if (data.success) { status.className = 'mt-2 p-2 rounded text-xs bg-success/10 border border-success/30 text-success'; status.textContent = 'Invitation sent! Share link: ' + data.invite_url; form.reset(); }\n        else { status.className = 'mt-2 p-2 rounded text-xs bg-danger/10 border border-danger/30 text-danger'; status.textContent = data.error; }\n      } catch { status.className = 'mt-2 p-2 rounded text-xs bg-danger/10 border border-danger/30 text-danger'; status.textContent = 'Network error'; }\n    });\n  })();\n  <\/script> "])), maybeRenderHead(), company?.name, members.length, members.length !== 1 ? "s" : "", company?.join_code && renderTemplate`<div class="text-right"> <p class="text-[10px] text-text-muted uppercase tracking-wide">Company Code</p> <p class="font-mono text-sm font-semibold text-primary tracking-wider">${company.join_code}</p> </div>`, successMsg && renderTemplate`<div class="p-3 bg-success/10 border border-success/30 rounded-lg text-sm text-success">${successMsg}</div>`, ASSIGNABLE_ACCESS_TYPES.map((at) => renderTemplate`<option${addAttribute(at, "value")}>${ACCESS_TYPE_LABELS[at]}</option>`), accessRequests.length > 0 && renderTemplate`<div class="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4"> <h3 class="text-sm font-semibold mb-2 text-yellow-300">Pending Access Requests (${accessRequests.length})</h3> ${accessRequests.map((req) => renderTemplate`<div class="flex items-center justify-between py-2 border-b border-yellow-500/10 last:border-0"> <div><span class="text-sm">${req.name}</span> <span class="text-xs text-text-muted">${req.email}</span></div> <div class="flex gap-2"> <form method="POST"><input type="hidden" name="action" value="approve_request"><input type="hidden" name="request_id"${addAttribute(req.id, "value")}><button class="px-3 py-1 text-xs bg-success/20 text-success rounded">Approve</button></form> <form method="POST"><input type="hidden" name="action" value="reject_request"><input type="hidden" name="request_id"${addAttribute(req.id, "value")}><button class="px-3 py-1 text-xs bg-danger/20 text-danger rounded">Reject</button></form> </div> </div>`)} </div>`, pendingInvites.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4"> <h3 class="text-xs font-medium text-text-muted uppercase tracking-wide mb-3">Pending Invitations</h3> <div class="space-y-2"> ${pendingInvites.map((inv) => renderTemplate`<div class="flex items-center justify-between p-2 rounded border border-border/50 bg-surface-elevated"> <div><span class="text-sm">${inv.email}</span> <span class="text-xs text-text-muted ml-2">${ACCESS_TYPE_LABELS[inv.access_type] || inv.access_type || inv.role}</span></div> <form method="POST" class="flex items-center gap-2"> <span class="text-xs text-text-muted">Expires ${(/* @__PURE__ */ new Date(inv.expires_at + "Z")).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span> <input type="hidden" name="action" value="revoke_invite"><input type="hidden" name="invitation_id"${addAttribute(inv.id, "value")}> <button class="px-2 py-1 text-xs border border-danger/40 text-danger hover:bg-danger/10 rounded">Revoke</button> </form> </div>`)} </div> </div>`, members.map((m) => {
    const isSelf = m.id === user.id;
    const isOwner = m.role === "owner";
    const canModify = !isSelf && !isOwner && (user.role === "owner" || user.role === "super_admin" || user.role === "admin");
    return renderTemplate`<tr class="hover:bg-surface-elevated/50"> <td class="px-4 py-3"> <p class="font-medium">${m.name || "\u2014"}</p> <p class="text-xs text-text-muted">${m.email}</p> </td> <td class="px-4 py-3"> ${canModify ? renderTemplate`<form method="POST" class="inline"><input type="hidden" name="action" value="update_access_type"><input type="hidden" name="target_user_id"${addAttribute(m.id, "value")}> <select name="access_type" onchange="this.form.submit()" class="px-2 py-1 text-xs bg-surface border border-border rounded cursor-pointer"> ${ASSIGNABLE_ACCESS_TYPES.map((at) => renderTemplate`<option${addAttribute(at, "value")}${addAttribute(at === resolveAccessType(m), "selected")}>${ACCESS_TYPE_LABELS[at]}</option>`)} </select> </form>` : renderTemplate`<span${addAttribute(`inline-block px-2 py-0.5 text-xs rounded ${isOwner ? "bg-primary/10 text-primary" : "bg-surface-elevated"}`, "class")}>${ACCESS_TYPE_LABELS[resolveAccessType(m)] || resolveAccessType(m)}</span>`} </td> <td class="px-4 py-3"> <span${addAttribute(`inline-block px-2 py-0.5 text-xs rounded ${m.status === "active" ? "bg-success/10 text-success" : "bg-danger/10 text-danger"}`, "class")}>${m.status || "active"}</span> </td> <td class="px-4 py-3 text-xs text-text-muted">${m.last_login_at ? (/* @__PURE__ */ new Date(m.last_login_at + "Z")).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Never"}</td> <td class="px-4 py-3 text-right"> ${canModify && (user.role === "owner" || user.role === "super_admin") && renderTemplate`<div class="flex items-center justify-end gap-1"> <form method="POST"><input type="hidden" name="action" value="disable_user"><input type="hidden" name="target_user_id"${addAttribute(m.id, "value")}> <button class="px-2 py-1 text-xs border border-border rounded hover:bg-surface-elevated">${m.status === "disabled" ? "Enable" : "Disable"}</button> </form> <form method="POST" onsubmit="return confirm('Remove this user from the workspace?')"><input type="hidden" name="action" value="remove_user"><input type="hidden" name="target_user_id"${addAttribute(m.id, "value")}> <button class="px-2 py-1 text-xs border border-danger/40 text-danger rounded hover:bg-danger/10">Remove</button> </form> </div>`} ${isSelf && renderTemplate`<span class="text-xs text-text-muted">You</span>`} </td> </tr>`;
  })) })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/team.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/team.astro";
const $$url = "/workspace/settings/team/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Team,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
