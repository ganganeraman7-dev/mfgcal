globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { l as forceLogoutSession, m as listSessions, p as invalidateAllSessions } from "./auth_n6bpWlei.mjs";
import { o as canManageTeam } from "./rbac_DWywGumT.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_0OIamtv0.mjs";
import { n as getClientIp, r as logAudit } from "./audit_BpYC0cKo.mjs";
import { n as INDUSTRIES, r as MANUFACTURING_PROCESSES, t as COMPANY_TYPES } from "./company-profile_DAUk_D-k.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/settings/index.astro
var settings_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Index,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Index = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index;
	const user = Astro.locals.user;
	const can = Astro.locals.can;
	const db = env.DB;
	let success = "";
	let error = "";
	const settings = await db.prepare("SELECT * FROM user_settings WHERE user_id = ?").bind(user.id).first();
	const userRow = await db.prepare("SELECT * FROM users WHERE id = ?").bind(user.id).first();
	const currencies = [
		"INR",
		"USD",
		"EUR",
		"GBP",
		"AED",
		"SAR",
		"AUD",
		"CAD",
		"JPY"
	];
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action")?.toString();
		if (action === "update_profile") {
			const name = form.get("name")?.toString().trim() || "";
			const company = form.get("company")?.toString().trim() || "";
			if (name) {
				await db.prepare("UPDATE users SET name = ?, company = ?, updated_at = datetime('now') WHERE id = ?").bind(name, company || null, user.id).run();
				success = "Profile updated successfully.";
			}
		}
		if (action === "update_notifications") {
			const email_rfq_due = form.get("email_rfq_due") ? 1 : 0;
			const email_rfq_overdue = form.get("email_rfq_overdue") ? 1 : 0;
			const email_no_activity = form.get("email_no_activity") ? 1 : 0;
			const due_date_reminders = form.get("due_date_reminders") ? 1 : 0;
			const overdue_reminders = form.get("overdue_reminders") ? 1 : 0;
			const sound_enabled = form.get("sound_enabled") ? 1 : 0;
			const desktop_notifications = form.get("desktop_notifications") ? 1 : 0;
			await db.prepare("UPDATE user_settings SET email_rfq_due = ?, email_rfq_overdue = ?, email_no_activity = ?, due_date_reminders = ?, overdue_reminders = ?, sound_enabled = ?, desktop_notifications = ?, updated_at = datetime('now') WHERE user_id = ?").bind(email_rfq_due, email_rfq_overdue, email_no_activity, due_date_reminders, overdue_reminders, sound_enabled, desktop_notifications, user.id).run();
			success = "Notification preferences saved.";
		}
		if (action === "update_currency") {
			const default_currency = form.get("default_currency")?.toString() || "INR";
			await db.prepare("UPDATE user_settings SET default_currency = ?, updated_at = datetime('now') WHERE user_id = ?").bind(default_currency, user.id).run();
			success = "Default currency updated.";
		}
		if (action === "change_password") {
			const currentPassword = form.get("current_password")?.toString() || "";
			const newPassword = form.get("new_password")?.toString() || "";
			if (!currentPassword) error = "Current password is required.";
			else if (newPassword.length < 8) error = "New password must be at least 8 characters.";
			else {
				const { authenticateUser } = await import("./auth_n6bpWlei.mjs").then((n) => n.t);
				if (!await authenticateUser(db, userRow.email, currentPassword)) error = "Current password is incorrect.";
				else {
					const { hashPassword } = await import("./auth_n6bpWlei.mjs").then((n) => n.t);
					const password_hash = await hashPassword(newPassword);
					await db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").bind(password_hash, user.id).run();
					await invalidateAllSessions(db, user.id, Astro.locals.session?.id);
					success = "Password changed successfully. All other sessions have been signed out.";
				}
			}
		}
		if (action === "export_rfqs") {
			const rfqs = await db.prepare("SELECT rfq_number, part_name, quantity, due_date, priority, status, estimated_value, currency_code, material, thickness, notes, created_at FROM rfqs WHERE user_id = ? ORDER BY created_at DESC").bind(user.id).all();
			const csv = "RFQ Number,Part Name,Quantity,Due Date,Priority,Status,Currency,Value,Material,Thickness,Notes,Created\n" + rfqs.results.map((r) => `"${r.rfq_number}","${r.part_name || ""}",${r.quantity || ""},"${r.due_date || ""}","${r.priority}","${r.status}","${r.currency_code || "INR"}",${r.estimated_value || ""},"${r.material || ""}",${r.thickness || ""},"${(r.notes || "").replace(/"/g, "\"\"")}","${r.created_at}"`).join("\n");
			await logAudit(db, {
				userId: user.id,
				userEmail: user.email,
				action: "export.generated",
				entityType: "export",
				newValue: {
					type: "rfqs",
					count: rfqs.results.length
				},
				ipAddress: getClientIp(Astro.request)
			});
			return new Response(csv, { headers: {
				"Content-Type": "text/csv",
				"Content-Disposition": "attachment; filename=\"rfqs-export.csv\""
			} });
		}
		if (action === "export_projects") {
			const projects = await db.prepare("SELECT project_name, description, status, created_at FROM projects WHERE company_id = ? ORDER BY created_at DESC").bind(user.company_id).all();
			const csv = "Name,Description,Status,Created\n" + projects.results.map((p) => `"${p.project_name}","${(p.description || "").replace(/"/g, "\"\"")}","${p.status}","${p.created_at}"`).join("\n");
			await logAudit(db, {
				userId: user.id,
				userEmail: user.email,
				action: "export.generated",
				entityType: "export",
				newValue: {
					type: "projects",
					count: projects.results.length
				},
				ipAddress: getClientIp(Astro.request)
			});
			return new Response(csv, { headers: {
				"Content-Type": "text/csv",
				"Content-Disposition": "attachment; filename=\"projects-export.csv\""
			} });
		}
		if (action === "export_calculations") {
			const csv = "Calculator,Name,Inputs,Results,Created\n" + (await db.prepare("SELECT calculator_type, name, inputs, results, created_at FROM saved_calculations WHERE user_id = ? ORDER BY created_at DESC").bind(user.id).all()).results.map((c) => `"${c.calculator_type}","${c.name || ""}","${(c.inputs || "").replace(/"/g, "\"\"")}","${(c.results || "").replace(/"/g, "\"\"")}","${c.created_at}"`).join("\n");
			return new Response(csv, { headers: {
				"Content-Type": "text/csv",
				"Content-Disposition": "attachment; filename=\"calculations-export.csv\""
			} });
		}
		if (action === "force_logout_session") {
			const targetSessionId = form.get("session_id")?.toString();
			if (targetSessionId && targetSessionId !== Astro.locals.session?.id) {
				await forceLogoutSession(db, targetSessionId, user.id);
				await logAudit(db, {
					userId: user.id,
					userEmail: user.email,
					action: "auth.logout",
					entityType: "session",
					entityId: targetSessionId,
					ipAddress: getClientIp(Astro.request)
				});
				success = "Session terminated.";
			}
		}
		if (action === "logout_all_devices") {
			await invalidateAllSessions(db, user.id, Astro.locals.session?.id);
			await logAudit(db, {
				userId: user.id,
				userEmail: user.email,
				action: "auth.logout",
				entityType: "session",
				newValue: { scope: "all_other_devices" },
				ipAddress: getClientIp(Astro.request)
			});
			success = "All other sessions have been terminated.";
		}
		if (action === "update_company_profile" && (user.role === "owner" || user.role === "admin" || user.role === "super_admin" || user.role === "sales") && user.company_id) {
			const industry = form.get("industry")?.toString() || "";
			const companyType = form.get("company_type")?.toString() || "";
			const processes = form.getAll("manufacturing_processes").map((p) => p.toString());
			const gst = form.get("gst_number")?.toString().trim() || "";
			await db.prepare("UPDATE companies SET industry = ?, company_type = ?, manufacturing_processes = ?, gst_number = ? WHERE id = ?").bind(industry || null, companyType || null, processes.length ? JSON.stringify(processes) : null, gst || null, user.company_id).run();
			success = "Company profile updated.";
		}
		if (success) return Astro.redirect("/workspace/settings?success=" + encodeURIComponent(success));
	}
	const successMsg = Astro.url.searchParams.get("success") || success;
	const activeSessions = await listSessions(db, user.id);
	const currentSessionId = Astro.locals.session?.id;
	const companyProfile = user.company_id ? await db.prepare("SELECT industry, company_type, manufacturing_processes, gst_number, join_code FROM companies WHERE id = ?").bind(user.company_id).first() : null;
	const companyProcesses = companyProfile?.manufacturing_processes ? JSON.parse(companyProfile.manufacturing_processes) : [];
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Settings",
		"user": user
	}, { "default": async ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-2xl space-y-8"><h1 class="heading-1-workspace">Settings</h1>${successMsg && renderTemplate`<div class="p-3 bg-success/10 border border-success/30 rounded-lg text-sm text-success">${successMsg}</div>`}${error && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`}<!-- Profile --><section class="bg-surface-card border border-border rounded-xl p-6"><div class="flex items-center justify-between mb-4"><h2 class="heading-2-workspace">Profile</h2><button type="button" id="btn-edit-profile" class="px-4 py-2 text-sm font-medium text-primary border border-primary/30 rounded-lg hover:bg-primary/10 transition-colors">Edit Profile</button></div><!-- VIEW MODE --><div id="profile-view" class="space-y-4"><div class="grid sm:grid-cols-2 gap-4"><div><p class="text-xs text-text-muted mb-1">Name</p><p class="text-sm font-medium">${userRow?.name || renderTemplate`<span class="text-text-muted italic">Not set</span>`}</p></div><div><p class="text-xs text-text-muted mb-1">Company</p><p class="text-sm font-medium">${userRow?.company || renderTemplate`<span class="text-text-muted italic">Not set</span>`}</p></div></div><div><p class="text-xs text-text-muted mb-1">Email</p><p class="text-sm font-medium">${userRow?.email}</p></div></div><!-- EDIT MODE --><form method="POST" id="profile-edit" class="space-y-4 hidden"><input type="hidden" name="action" value="update_profile"><div class="grid sm:grid-cols-2 gap-4"><div><label for="name" class="block text-xs text-text-muted mb-1.5">Name</label><input type="text" id="name" name="name"${addAttribute(userRow?.name || "", "value")} required class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"></div><div><label for="company" class="block text-xs text-text-muted mb-1.5">Company</label><input type="text" id="company" name="company"${addAttribute(userRow?.company || "", "value")} class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"></div></div><div><label class="block text-xs text-text-muted mb-1.5">Email</label><input type="email"${addAttribute(userRow?.email || "", "value")} disabled class="w-full px-3 py-2.5 bg-surface border border-border rounded-lg text-sm text-text-muted cursor-not-allowed"></div><div class="flex gap-3"><button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Save Changes</button><button type="button" id="btn-cancel-profile" class="px-5 py-2.5 border border-border rounded-lg text-sm font-medium hover:bg-surface-elevated transition-colors">Cancel</button></div></form></section><script>
    (function() {
      const editBtn = document.getElementById('btn-edit-profile');
      const cancelBtn = document.getElementById('btn-cancel-profile');
      const viewEl = document.getElementById('profile-view');
      const editEl = document.getElementById('profile-edit');
      if (!editBtn || !viewEl || !editEl) return;
      editBtn.addEventListener('click', () => { viewEl.classList.add('hidden'); editEl.classList.remove('hidden'); editBtn.classList.add('hidden'); });
      cancelBtn.addEventListener('click', () => { viewEl.classList.remove('hidden'); editEl.classList.add('hidden'); editBtn.classList.remove('hidden'); });
    })();
    <\/script><!-- Company Information -->${user.company_id && renderTemplate`<section class="bg-surface-card border border-border rounded-xl p-6" id="company-section"><div class="flex items-center justify-between mb-4"><h2 class="heading-2-workspace">Company Information</h2>${(user.role === "owner" || user.role === "admin" || user.role === "super_admin" || user.role === "sales") && renderTemplate`<button type="button" id="btn-edit-company" class="px-4 py-2 text-sm font-medium text-primary border border-primary/30 rounded-lg hover:bg-primary/10 transition-colors">Edit Company Profile</button>`}</div><!-- Company Code -->${companyProfile?.join_code && renderTemplate`<div class="mb-4 p-3 bg-primary/5 border border-primary/20 rounded-lg flex items-center justify-between"><div><p class="text-xs text-text-muted uppercase tracking-wide">Company Code</p><p class="font-mono text-lg font-semibold text-primary tracking-wider">${companyProfile.join_code}</p><p class="text-xs text-text-muted mt-0.5">Share this code with team members so they can join your workspace</p></div><button type="button" id="btn-copy-code"${addAttribute(companyProfile.join_code, "data-code")} class="px-3 py-2 text-xs font-medium text-primary border border-primary/30 rounded-lg hover:bg-primary/10 transition-colors">Copy Code</button></div>`}<!-- VIEW MODE --><div id="company-view" class="space-y-4"><div class="grid sm:grid-cols-2 gap-4"><div><p class="text-xs text-text-muted mb-1">Industry</p><p class="text-sm font-medium">${companyProfile?.industry || renderTemplate`<span class="text-text-muted italic">Not set</span>`}</p></div><div><p class="text-xs text-text-muted mb-1">Company Type</p><p class="text-sm font-medium">${companyProfile?.company_type || renderTemplate`<span class="text-text-muted italic">Not set</span>`}</p></div></div><div><p class="text-xs text-text-muted mb-2">Manufacturing Processes</p>${companyProcesses.length > 0 ? renderTemplate`<div class="flex flex-wrap gap-2">${companyProcesses.map((p) => renderTemplate`<span class="px-2.5 py-1 bg-primary/10 text-primary text-xs font-medium rounded-full">${p}</span>`)}</div>` : renderTemplate`<p class="text-sm text-text-muted italic">No processes selected</p>`}</div><div><p class="text-xs text-text-muted mb-1">GST Number</p><p class="text-sm font-medium">${companyProfile?.gst_number || renderTemplate`<span class="text-text-muted italic">Not set</span>`}</p></div></div><!-- EDIT MODE (hidden by default) -->${(user.role === "owner" || user.role === "admin" || user.role === "super_admin" || user.role === "sales") && renderTemplate`<form method="POST" id="company-edit" class="space-y-4 hidden"><input type="hidden" name="action" value="update_company_profile"><div class="grid sm:grid-cols-2 gap-4"><div><label class="block text-xs text-text-muted mb-1.5">Industry</label><select name="industry" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"><option value="">Select...</option>${INDUSTRIES.map((i) => renderTemplate`<option${addAttribute(i, "value")}${addAttribute(i === companyProfile?.industry, "selected")}>${i}</option>`)}</select></div><div><label class="block text-xs text-text-muted mb-1.5">Company Type</label><select name="company_type" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"><option value="">Select...</option>${COMPANY_TYPES.map((t) => renderTemplate`<option${addAttribute(t, "value")}${addAttribute(t === companyProfile?.company_type, "selected")}>${t}</option>`)}</select></div></div><div><label class="block text-xs text-text-muted mb-2">Manufacturing Processes</label><div id="process-search-wrap" class="relative mb-2"><input type="text" id="process-search" placeholder="Search processes..." class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"></div><div id="process-selected" class="flex flex-wrap gap-2 mb-3">${companyProcesses.map((p) => renderTemplate`<span class="process-tag inline-flex items-center gap-1 px-2.5 py-1 bg-primary/10 text-primary text-xs font-medium rounded-full cursor-pointer"${addAttribute(p, "data-process")}>${p}<svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M6 18L18 6M6 6l12 12"></path></svg></span>`)}</div><div id="process-options" class="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto p-3 bg-surface-elevated border border-border rounded-lg">${MANUFACTURING_PROCESSES.map((p) => renderTemplate`<label class="process-option flex items-center gap-1.5 text-xs cursor-pointer hover:text-primary transition-colors"${addAttribute(p, "data-process")}><input type="checkbox" name="manufacturing_processes"${addAttribute(p, "value")}${addAttribute(companyProcesses.includes(p), "checked")} class="rounded border-border text-primary focus:ring-primary w-3.5 h-3.5">${p}</label>`)}</div></div><div><label class="block text-xs text-text-muted mb-1.5">GST Number</label><input type="text" name="gst_number"${addAttribute(companyProfile?.gst_number || "", "value")} class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary" placeholder="27AAACX0000X1ZX"></div><div class="flex gap-3"><button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Save Changes</button><button type="button" id="btn-cancel-company" class="px-5 py-2.5 border border-border rounded-lg text-sm font-medium hover:bg-surface-elevated transition-colors">Cancel</button></div></form>`}</section>`}<script>
    (function() {
      const editBtn = document.getElementById('btn-edit-company');
      const cancelBtn = document.getElementById('btn-cancel-company');
      const viewEl = document.getElementById('company-view');
      const editEl = document.getElementById('company-edit');
      const searchInput = document.getElementById('process-search');
      if (!editBtn || !viewEl || !editEl) return;

      editBtn.addEventListener('click', () => { viewEl.classList.add('hidden'); editEl.classList.remove('hidden'); editBtn.classList.add('hidden'); });
      cancelBtn.addEventListener('click', () => { viewEl.classList.remove('hidden'); editEl.classList.add('hidden'); editBtn.classList.remove('hidden'); });

      // Copy company code
      const copyBtn = document.getElementById('btn-copy-code');
      if (copyBtn) {
        copyBtn.addEventListener('click', () => {
          navigator.clipboard.writeText(copyBtn.dataset.code).then(() => {
            copyBtn.textContent = 'Copied ✓';
            setTimeout(() => { copyBtn.textContent = 'Copy Code'; }, 2000);
          });
        });
      }

      // Process search filter
      if (searchInput) {
        searchInput.addEventListener('input', function() {
          const q = this.value.toLowerCase();
          document.querySelectorAll('.process-option').forEach(el => {
            el.style.display = el.dataset.process.toLowerCase().includes(q) ? '' : 'none';
          });
        });
      }

      // Tag removal
      document.getElementById('process-selected')?.addEventListener('click', function(e) {
        const tag = e.target.closest('.process-tag');
        if (!tag) return;
        const name = tag.dataset.process;
        const cb = editEl.querySelector(\`input[value="\${name}"]\`);
        if (cb) cb.checked = false;
        tag.remove();
      });

      // Sync tags on checkbox change
      document.getElementById('process-options')?.addEventListener('change', function(e) {
        if (e.target.type !== 'checkbox') return;
        const container = document.getElementById('process-selected');
        const name = e.target.value;
        if (e.target.checked) {
          const span = document.createElement('span');
          span.className = 'process-tag inline-flex items-center gap-1 px-2.5 py-1 bg-primary/10 text-primary text-xs font-medium rounded-full cursor-pointer';
          span.dataset.process = name;
          span.innerHTML = name + '<svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M6 18L18 6M6 6l12 12"/></svg>';
          container.appendChild(span);
        } else {
          container.querySelector(\`[data-process="\${name}"]\`)?.remove();
        }
      });
    })();
    <\/script><!-- Default Currency --><section class="bg-surface-card border border-border rounded-xl p-6"><div class="flex items-center justify-between mb-4"><h2 class="heading-2-workspace">Default Currency</h2><button type="button" id="btn-edit-currency" class="px-4 py-2 text-sm font-medium text-primary border border-primary/30 rounded-lg hover:bg-primary/10 transition-colors">Change</button></div><div id="currency-view"><div class="flex items-center gap-3"><span class="px-3 py-1.5 bg-primary/10 text-primary text-sm font-semibold rounded-lg">${settings?.default_currency || "INR"}</span><span class="text-xs text-text-muted">Pre-selected when creating new RFQs</span></div></div><form method="POST" id="currency-edit" class="space-y-4 hidden"><input type="hidden" name="action" value="update_currency"><div><label for="default_currency" class="block text-xs text-text-muted mb-1.5">Currency for new RFQs</label><select id="default_currency" name="default_currency" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors">${currencies.map((c) => renderTemplate`<option${addAttribute(c, "value")}${addAttribute(c === (settings?.default_currency || "INR"), "selected")}>${c}</option>`)}</select><p class="text-xs text-text-muted mt-1.5">Each RFQ can still use any currency.</p></div><div class="flex gap-3"><button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Save Changes</button><button type="button" id="btn-cancel-currency" class="px-5 py-2.5 border border-border rounded-lg text-sm font-medium hover:bg-surface-elevated transition-colors">Cancel</button></div></form></section><script>
    (function() {
      const eb = document.getElementById('btn-edit-currency'), cb = document.getElementById('btn-cancel-currency');
      const v = document.getElementById('currency-view'), e = document.getElementById('currency-edit');
      if (!eb||!v||!e) return;
      eb.addEventListener('click', () => { v.classList.add('hidden'); e.classList.remove('hidden'); eb.classList.add('hidden'); });
      cb.addEventListener('click', () => { v.classList.remove('hidden'); e.classList.add('hidden'); eb.classList.remove('hidden'); });
    })();
    <\/script><!-- Notification Settings --><section class="bg-surface-card border border-border rounded-xl p-6"><div class="flex items-center justify-between mb-4"><h2 class="heading-2-workspace">Notification Settings</h2><button type="button" id="btn-edit-notif" class="px-4 py-2 text-sm font-medium text-primary border border-primary/30 rounded-lg hover:bg-primary/10 transition-colors">Edit Preferences</button></div><!-- VIEW MODE --><div id="notif-view" class="space-y-3"><div><p class="text-xs text-text-muted mb-2">Email Notifications</p><div class="flex flex-wrap gap-2">${settings?.email_rfq_due !== 0 && renderTemplate`<span class="px-2.5 py-1 bg-success/10 text-success text-xs font-medium rounded-full">Due Date Reminders</span>`}${settings?.email_rfq_overdue !== 0 && renderTemplate`<span class="px-2.5 py-1 bg-success/10 text-success text-xs font-medium rounded-full">Overdue Reminders</span>`}${settings?.email_no_activity !== 0 && renderTemplate`<span class="px-2.5 py-1 bg-success/10 text-success text-xs font-medium rounded-full">No Activity Alert</span>`}${settings?.email_rfq_due === 0 && settings?.email_rfq_overdue === 0 && settings?.email_no_activity === 0 && renderTemplate`<span class="text-sm text-text-muted italic">All disabled</span>`}</div></div><div><p class="text-xs text-text-muted mb-2">In-App Notifications</p><div class="flex flex-wrap gap-2">${settings?.due_date_reminders !== 0 && renderTemplate`<span class="px-2.5 py-1 bg-success/10 text-success text-xs font-medium rounded-full">Due Dates</span>`}${settings?.overdue_reminders !== 0 && renderTemplate`<span class="px-2.5 py-1 bg-success/10 text-success text-xs font-medium rounded-full">Overdue</span>`}${settings?.due_date_reminders === 0 && settings?.overdue_reminders === 0 && renderTemplate`<span class="text-sm text-text-muted italic">All disabled</span>`}</div></div><div><p class="text-xs text-text-muted mb-2">Sound & Desktop</p><div class="flex flex-wrap gap-2">${settings?.sound_enabled !== 0 && renderTemplate`<span class="px-2.5 py-1 bg-success/10 text-success text-xs font-medium rounded-full">Sound</span>`}${settings?.desktop_notifications !== 0 && renderTemplate`<span class="px-2.5 py-1 bg-success/10 text-success text-xs font-medium rounded-full">Desktop</span>`}${settings?.sound_enabled === 0 && settings?.desktop_notifications === 0 && renderTemplate`<span class="text-sm text-text-muted italic">All disabled</span>`}</div></div></div><!-- EDIT MODE --><form method="POST" id="notif-edit" class="space-y-5 hidden"><input type="hidden" name="action" value="update_notifications"><div class="space-y-1 mb-3"><h3 class="card-title">Email Notifications</h3><p class="text-xs text-text-muted">Sent to ${userRow?.email}</p></div><label class="flex items-center gap-3 cursor-pointer"><input type="checkbox" name="email_rfq_due"${addAttribute(settings?.email_rfq_due !== 0, "checked")} class="w-4 h-4 rounded border-border text-primary focus:ring-primary"><div><p class="text-sm">Due Date Reminders</p><p class="text-xs text-text-muted">3 days before, 1 day before, and due today</p></div></label><label class="flex items-center gap-3 cursor-pointer"><input type="checkbox" name="email_rfq_overdue"${addAttribute(settings?.email_rfq_overdue !== 0, "checked")} class="w-4 h-4 rounded border-border text-primary focus:ring-primary"><div><p class="text-sm">Overdue Reminders</p><p class="text-xs text-text-muted">Daily email when RFQs are past due</p></div></label><label class="flex items-center gap-3 cursor-pointer"><input type="checkbox" name="email_no_activity"${addAttribute(settings?.email_no_activity !== 0, "checked")} class="w-4 h-4 rounded border-border text-primary focus:ring-primary"><div><p class="text-sm">No Activity Alert</p><p class="text-xs text-text-muted">Notify if no workspace activity for 7 days</p></div></label><hr class="border-border"><div class="space-y-1 mb-3"><h3 class="card-title">In-App Notifications</h3><p class="text-xs text-text-muted">Bell icon alerts inside MfgCal</p></div><label class="flex items-center gap-3 cursor-pointer"><input type="checkbox" name="due_date_reminders"${addAttribute(settings?.due_date_reminders !== 0, "checked")} class="w-4 h-4 rounded border-border text-primary focus:ring-primary"><div><p class="text-sm">Due Date Reminders</p><p class="text-xs text-text-muted">In-app notifications for upcoming due dates</p></div></label><label class="flex items-center gap-3 cursor-pointer"><input type="checkbox" name="overdue_reminders"${addAttribute(settings?.overdue_reminders !== 0, "checked")} class="w-4 h-4 rounded border-border text-primary focus:ring-primary"><div><p class="text-sm">Overdue Reminders</p><p class="text-xs text-text-muted">In-app notifications for overdue RFQs</p></div></label><hr class="border-border"><div class="space-y-1 mb-3"><h3 class="card-title">Sound & Desktop</h3></div><label class="flex items-center gap-3 cursor-pointer"><input type="checkbox" name="sound_enabled" id="sound_toggle"${addAttribute(settings?.sound_enabled !== 0, "checked")} class="w-4 h-4 rounded border-border text-primary focus:ring-primary"><div><p class="text-sm">Sound Notifications</p><p class="text-xs text-text-muted">Play a sound when new notifications arrive</p></div></label><label class="flex items-center gap-3 cursor-pointer"><input type="checkbox" name="desktop_notifications"${addAttribute(settings?.desktop_notifications !== 0, "checked")} class="w-4 h-4 rounded border-border text-primary focus:ring-primary"><div><p class="text-sm">Desktop Notifications</p><p class="text-xs text-text-muted">Browser push notifications (future)</p></div></label><div class="flex gap-3 pt-2"><button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Save Preferences</button><button type="button" id="btn-cancel-notif" class="px-5 py-2.5 border border-border rounded-lg text-sm font-medium hover:bg-surface-elevated transition-colors">Cancel</button></div></form></section><script>
    (function() {
      const eb = document.getElementById('btn-edit-notif'), cb = document.getElementById('btn-cancel-notif');
      const v = document.getElementById('notif-view'), e = document.getElementById('notif-edit');
      if (!eb||!v||!e) return;
      eb.addEventListener('click', () => { v.classList.add('hidden'); e.classList.remove('hidden'); eb.classList.add('hidden'); });
      cb.addEventListener('click', () => { v.classList.remove('hidden'); e.classList.add('hidden'); eb.classList.remove('hidden'); });
      // Sync sound toggle with localStorage
      document.getElementById('sound_toggle')?.addEventListener('change', function() {
        localStorage.setItem('sound_enabled', this.checked ? '1' : '0');
      });
    })();
    <\/script><!-- Change Password --><section class="bg-surface-card border border-border rounded-xl p-6"><div class="flex items-center justify-between"><div><h2 class="heading-2-workspace">Security</h2><p class="text-xs text-text-muted mt-1" id="pw-hint">Password last changed — manage your account security</p></div><button type="button" id="btn-edit-password" class="px-4 py-2 text-sm font-medium text-primary border border-primary/30 rounded-lg hover:bg-primary/10 transition-colors">Change Password</button></div><form method="POST" id="password-edit" class="space-y-4 mt-4 hidden"><input type="hidden" name="action" value="change_password"><div><label for="current_password" class="block text-xs text-text-muted mb-1.5">Current Password</label><input type="password" id="current_password" name="current_password" required autocomplete="current-password" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="Enter current password"></div><div><label for="new_password" class="block text-xs text-text-muted mb-1.5">New Password</label><input type="password" id="new_password" name="new_password" required minlength="8" autocomplete="new-password" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="Min. 8 characters"></div><div class="flex gap-3"><button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Update Password</button><button type="button" id="btn-cancel-password" class="px-5 py-2.5 border border-border rounded-lg text-sm font-medium hover:bg-surface-elevated transition-colors">Cancel</button></div></form></section><script>
    (function() {
      const eb = document.getElementById('btn-edit-password'), cb = document.getElementById('btn-cancel-password');
      const e = document.getElementById('password-edit');
      if (!eb||!e) return;
      eb.addEventListener('click', () => { e.classList.remove('hidden'); eb.classList.add('hidden'); });
      cb.addEventListener('click', () => { e.classList.add('hidden'); eb.classList.remove('hidden'); });
    })();
    <\/script><!-- Active Sessions --><section class="bg-surface-card border border-border rounded-xl p-6"><div class="flex items-center justify-between mb-4"><h2 class="heading-2-workspace">Active Sessions</h2><form method="POST"><input type="hidden" name="action" value="logout_all_devices"><button type="submit" class="px-4 py-2 text-sm border border-danger/50 text-danger hover:bg-danger/10 rounded-lg transition-colors" onclick="return confirm('This will sign out all other devices. Continue?')">Logout All Devices</button></form></div><p class="text-sm text-text-muted mb-4">Manage where you're signed in. Force logout any session you don't recognize.</p><div class="space-y-3">${activeSessions.map((s) => {
		const isCurrent = s.id === currentSessionId;
		const ua = s.user_agent || "Unknown device";
		const browser = ua.match(/Chrome|Firefox|Safari|Edge|Opera/)?.[0] || "Browser";
		const os = ua.match(/Windows|Mac OS|Linux|Android|iOS/)?.[0] || "Unknown OS";
		const created = (/* @__PURE__ */ new Date(s.created_at + "Z")).toLocaleDateString("en-IN", {
			day: "numeric",
			month: "short",
			year: "numeric",
			hour: "2-digit",
			minute: "2-digit"
		});
		return renderTemplate`<div${addAttribute(`flex items-center justify-between p-3 rounded-lg border ${isCurrent ? "border-primary/30 bg-primary/5" : "border-border bg-surface-elevated"}`, "class")}><div class="flex items-center gap-3 min-w-0"><svg class="w-5 h-5 text-text-muted shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path d="M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25A2.25 2.25 0 015.25 3h13.5A2.25 2.25 0 0121 5.25z"></path></svg><div class="min-w-0"><div class="text-sm font-medium truncate">${browser} on ${os} ${isCurrent && renderTemplate`<span class="text-primary font-semibold">(This device)</span>`}</div><div class="text-xs text-text-muted">${s.ip_address || "Unknown IP"} · ${created}</div></div></div>${!isCurrent && renderTemplate`<form method="POST" class="shrink-0 ml-3"><input type="hidden" name="action" value="force_logout_session"><input type="hidden" name="session_id"${addAttribute(s.id, "value")}><button type="submit" class="px-3 py-1.5 text-xs border border-danger/40 text-danger hover:bg-danger/10 rounded-md transition-colors">Force Logout</button></form>`}</div>`;
	})}${activeSessions.length === 0 && renderTemplate`<p class="text-sm text-text-muted">No active sessions found.</p>`}</div></section><!-- Export Data --><section class="bg-surface-card border border-border rounded-xl p-6"><h2 class="heading-2-workspace mb-4">Export Data</h2><p class="text-sm text-text-muted mb-4">Download your data as CSV files.</p><div class="flex flex-wrap gap-3"><form method="POST"><input type="hidden" name="action" value="export_rfqs"><button type="submit" class="px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Export RFQs</button></form><form method="POST"><input type="hidden" name="action" value="export_projects"><button type="submit" class="px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Export Projects</button></form><form method="POST"><input type="hidden" name="action" value="export_calculations"><button type="submit" class="px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Export Calculations</button></form></div></section><!-- Team Management -->${canManageTeam(user.role) && renderTemplate`<section class="bg-surface-card border border-border rounded-xl p-6"><h2 class="heading-2-workspace mb-2">Team Management</h2><p class="text-sm text-text-muted mb-4">Invite members, manage roles, approve access requests, and control workspace access.</p><a href="/workspace/settings/team/" class="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"></path></svg>Manage Team</a></section>`}<!-- Departments -->${(user.role === "owner" || user.role === "admin" || user.role === "super_admin" || user.role === "sales") && renderTemplate`<section class="bg-surface-card border border-border rounded-xl p-6"><h2 class="heading-2-workspace mb-2">Departments</h2><p class="text-sm text-text-muted mb-4">Define your company's departments and their workflow responsibilities (intake, reviewer, pricing, approval).</p><a href="/workspace/settings/departments" class="inline-flex items-center gap-2 px-4 py-2.5 bg-surface-elevated border border-border text-text rounded-lg text-sm font-medium hover:border-primary hover:text-primary transition-colors"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"></path></svg>Manage Departments</a></section>`}<!-- Workflow Templates -->${(user.role === "owner" || user.role === "admin" || user.role === "super_admin" || user.role === "sales") && renderTemplate`<section class="bg-surface-card border border-border rounded-xl p-6"><h2 class="heading-2-workspace mb-2">Workflow Templates</h2><p class="text-sm text-text-muted mb-4">Define department sequence and parallel review groups. No dates — those are set per-RFQ.</p><a href="/workspace/settings/workflow-templates/" class="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h7"></path></svg>Manage Workflow Templates</a></section>`}<!-- Working Calendars -->${(user.role === "owner" || user.role === "admin" || user.role === "super_admin" || user.role === "sales" || user.role === "engineering") && renderTemplate`<section class="bg-surface-card border border-border rounded-xl p-6"><h2 class="heading-2-workspace mb-2">Working Calendars</h2><p class="text-sm text-text-muted mb-4">Define working days, holidays, and exceptions. Calendars are required for project scheduling.</p><a href="/workspace/settings/calendars/" class="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>Manage Calendars</a></section>`}<!-- Project Templates -->${(user.role === "owner" || user.role === "admin" || user.role === "super_admin" || user.role === "sales" || user.role === "engineering") && renderTemplate`<section class="bg-surface-card border border-border rounded-xl p-6"><h2 class="heading-2-workspace mb-2">Project Templates</h2><p class="text-sm text-text-muted mb-4">Define reusable project structures with milestones. Templates define the execution structure for your projects.</p><a href="/workspace/settings/project-templates/" class="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>Manage Project Templates</a></section>`}<!-- RFQ → Project Template Mapping -->${(user.role === "owner" || user.role === "admin" || user.role === "super_admin" || user.role === "sales" || user.role === "engineering") && renderTemplate`<section class="bg-surface-card border border-border rounded-xl p-6"><h2 class="heading-2-workspace mb-2">RFQ → Project Template Mapping</h2><p class="text-sm text-text-muted mb-4">Map RFQ Workflow Templates to Project Templates. Controls which project structure is suggested when an RFQ is won.</p><a href="/workspace/settings/rfq-project-mapping/" class="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"></path></svg>Manage Mappings</a></section>`}<!-- Project Team Mapping (moved to Projects → Team tab) --><!-- Configuration is now managed per-project at /workspace/projects/[id]/?tab=team --><!-- Audit Logs (admin/management only) -->${can("audit_logs", "view") && renderTemplate`<section class="bg-surface-card border border-border rounded-xl p-6"><h2 class="heading-2-workspace mb-2">Audit Logs</h2><p class="text-sm text-text-muted mb-4">View all user actions across the workspace for compliance and security.</p><a href="/workspace/settings/audit-logs/" class="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"></path></svg>View Audit Logs</a></section>`}<!-- Development (super_admin only) -->${user.role === "super_admin" && renderTemplate`<section class="bg-surface-card border border-border rounded-xl p-6"><h2 class="heading-2-workspace mb-2">Development</h2><p class="text-sm text-text-muted mb-4">Tools for development, testing, and demo environments.</p><div class="space-y-3"><div class="flex items-center gap-4"><button id="btn-seed-demo" type="button" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Generate Demo Workspace</button><button id="btn-reset-demo" type="button" class="px-5 py-2.5 border border-danger/50 text-danger hover:bg-danger/10 rounded-lg text-sm font-medium transition-colors">Reset Demo Workspace</button></div><div id="seed-status" class="hidden p-3 rounded-lg text-sm"></div></div></section>`}<script>
    (function() {
      const btnSeed = document.getElementById('btn-seed-demo');
      const btnReset = document.getElementById('btn-reset-demo');
      const status = document.getElementById('seed-status');

      function showStatus(msg, type) {
        status.className = 'p-3 rounded-lg text-sm ' + (type === 'success' ? 'bg-success/10 border border-success/30 text-success' : type === 'error' ? 'bg-danger/10 border border-danger/30 text-danger' : 'bg-primary/10 border border-primary/30 text-primary');
        status.textContent = msg;
        status.classList.remove('hidden');
      }

      async function runSeed() {
        btnSeed.disabled = true;
        btnSeed.textContent = 'Generating...';
        showStatus('Generating demo workspace — this may take a few seconds...', 'info');
        try {
          const res = await fetch('/workspace/seed-demo', { method: 'POST' });
          const data = await res.json();
          if (data.success) {
            let msg = data.message;
            if (data.report) msg += '\\n\\nCustomers: ' + data.report.customers + ' | Projects: ' + data.report.projects + ' | RFQs: ' + data.report.rfqs + ' | Won: ' + data.report.won + ' | Lost: ' + data.report.lost + ' | Pipeline: ' + data.report.pipelineValue + ' | Active: ' + data.report.activeCustomers + ' | Cooling: ' + data.report.coolingCustomers + ' | Dormant: ' + data.report.dormantCustomers;
            showStatus(msg, 'success');
          } else {
            showStatus('Error: ' + data.message, 'error');
          }
        } catch (e) {
          showStatus('Network error: ' + e.message, 'error');
        }
        btnSeed.disabled = false;
        btnSeed.textContent = 'Generate Demo Workspace';
      }

      btnSeed.addEventListener('click', runSeed);
      btnReset.addEventListener('click', runSeed); // Reset re-generates (idempotent)
    })();
    <\/script><!-- Account Info --><section class="bg-surface-card border border-border rounded-xl p-6"><h2 class="heading-2-workspace mb-2">Account</h2><p class="text-sm text-text-muted">Member since ${new Date(userRow?.created_at || "").toLocaleDateString()}</p></section></div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/index.astro";
var $$url = "/workspace/settings/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/settings/index@_@astro
var page = () => settings_exports;
//#endregion
export { page };
