globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, b as addAttribute, m as maybeRenderHead } from '../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../chunks/WorkspaceLayout_CYUSFoxh.mjs';
export { renderers } from '../../renderers.mjs';

var __freeze = Object.freeze;
var __defProp = Object.defineProperty;
var __template = (cooked, raw) => __freeze(__defProp(cooked, "raw", { value: __freeze(raw || cooked.slice()) }));
var _a;
const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  let success = "";
  let error = "";
  const settings = await db.prepare("SELECT * FROM user_settings WHERE user_id = ?").bind(user.id).first();
  const userRow = await db.prepare("SELECT * FROM users WHERE id = ?").bind(user.id).first();
  const currencies = ["INR", "USD", "EUR", "GBP", "AED", "SAR", "AUD", "CAD", "JPY"];
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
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
      const newPassword = form.get("new_password")?.toString() || "";
      if (newPassword.length < 8) {
        error = "Password must be at least 8 characters.";
      } else {
        const encoder = new TextEncoder();
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(newPassword), "PBKDF2", false, ["deriveBits"]);
        const hash = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 1e5, hash: "SHA-256" }, keyMaterial, 256);
        const saltHex = Array.from(salt).map((b) => b.toString(16).padStart(2, "0")).join("");
        const hashHex = Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
        const password_hash = `${saltHex}:${hashHex}`;
        await db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").bind(password_hash, user.id).run();
        success = "Password changed successfully.";
      }
    }
    if (action === "export_rfqs") {
      const rfqs = await db.prepare("SELECT rfq_number, part_name, quantity, due_date, priority, status, estimated_value, currency_code, material, thickness, notes, created_at FROM rfqs WHERE user_id = ? ORDER BY created_at DESC").bind(user.id).all();
      const csv = "RFQ Number,Part Name,Quantity,Due Date,Priority,Status,Currency,Value,Material,Thickness,Notes,Created\n" + rfqs.results.map((r) => `"${r.rfq_number}","${r.part_name || ""}",${r.quantity || ""},"${r.due_date || ""}","${r.priority}","${r.status}","${r.currency_code || "INR"}",${r.estimated_value || ""},"${r.material || ""}",${r.thickness || ""},"${(r.notes || "").replace(/"/g, '""')}","${r.created_at}"`).join("\n");
      return new Response(csv, { headers: { "Content-Type": "text/csv", "Content-Disposition": 'attachment; filename="rfqs-export.csv"' } });
    }
    if (action === "export_projects") {
      const projects = await db.prepare("SELECT name, description, status, created_at FROM projects WHERE user_id = ? ORDER BY created_at DESC").bind(user.id).all();
      const csv = "Name,Description,Status,Created\n" + projects.results.map((p) => `"${p.name}","${(p.description || "").replace(/"/g, '""')}","${p.status}","${p.created_at}"`).join("\n");
      return new Response(csv, { headers: { "Content-Type": "text/csv", "Content-Disposition": 'attachment; filename="projects-export.csv"' } });
    }
    if (action === "export_calculations") {
      const calcs = await db.prepare("SELECT calculator_type, name, inputs, results, created_at FROM saved_calculations WHERE user_id = ? ORDER BY created_at DESC").bind(user.id).all();
      const csv = "Calculator,Name,Inputs,Results,Created\n" + calcs.results.map((c) => `"${c.calculator_type}","${c.name || ""}","${(c.inputs || "").replace(/"/g, '""')}","${(c.results || "").replace(/"/g, '""')}","${c.created_at}"`).join("\n");
      return new Response(csv, { headers: { "Content-Type": "text/csv", "Content-Disposition": 'attachment; filename="calculations-export.csv"' } });
    }
    if (success) return Astro2.redirect("/workspace/settings?success=" + encodeURIComponent(success));
  }
  const successMsg = Astro2.url.searchParams.get("success") || success;
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Settings", "user": user }, { "default": async ($$result2) => renderTemplate(_a || (_a = __template([" ", '<div class="max-w-2xl space-y-8"> <h1 class="heading-1-workspace">Settings</h1> ', " ", ' <!-- Profile --> <section class="bg-surface-card border border-border rounded-xl p-6"> <h2 class="heading-2-workspace mb-4">Profile</h2> <form method="POST" class="space-y-4"> <input type="hidden" name="action" value="update_profile"> <div class="grid sm:grid-cols-2 gap-4"> <div> <label for="name" class="block text-sm font-medium mb-1.5">Name</label> <input type="text" id="name" name="name"', ' required class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"> </div> <div> <label for="company" class="block text-sm font-medium mb-1.5">Company</label> <input type="text" id="company" name="company"', ' class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"> </div> </div> <div> <label class="block text-sm font-medium mb-1.5">Email</label> <input type="email"', ' disabled class="w-full px-3 py-2.5 bg-surface border border-border rounded-lg text-sm text-text-muted cursor-not-allowed"> </div> <button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Save Profile</button> </form> </section> <!-- Notification Preferences --> <section class="bg-surface-card border border-border rounded-xl p-6"> <h2 class="heading-2-workspace mb-4">Default Currency</h2> <form method="POST" class="space-y-4"> <input type="hidden" name="action" value="update_currency"> <div> <label for="default_currency" class="block text-sm font-medium mb-1.5">Currency for new RFQs</label> <select id="default_currency" name="default_currency" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"> ', ' </select> <p class="text-xs text-text-muted mt-1.5">This sets the pre-selected currency when creating new RFQs. Each RFQ can still use any currency.</p> </div> <button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Save Currency</button> </form> </section> <!-- Notification Preferences --> <section class="bg-surface-card border border-border rounded-xl p-6"> <h2 class="heading-2-workspace mb-4">Notification Settings</h2> <form method="POST" class="space-y-5"> <input type="hidden" name="action" value="update_notifications"> <div class="space-y-1 mb-3"> <h3 class="card-title">Email Notifications</h3> <p class="text-xs text-text-muted">Sent to ', '</p> </div> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="email_rfq_due"', ' class="w-4 h-4 rounded border-border text-primary focus:ring-primary"> <div><p class="text-sm">Due Date Reminders</p><p class="text-xs text-text-muted">3 days before, 1 day before, and due today</p></div> </label> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="email_rfq_overdue"', ' class="w-4 h-4 rounded border-border text-primary focus:ring-primary"> <div><p class="text-sm">Overdue Reminders</p><p class="text-xs text-text-muted">Daily email when RFQs are past due</p></div> </label> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="email_no_activity"', ' class="w-4 h-4 rounded border-border text-primary focus:ring-primary"> <div><p class="text-sm">No Activity Alert</p><p class="text-xs text-text-muted">Notify if no workspace activity for 7 days</p></div> </label> <hr class="border-border"> <div class="space-y-1 mb-3"> <h3 class="card-title">In-App Notifications</h3> <p class="text-xs text-text-muted">Bell icon alerts inside MfgCal</p> </div> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="due_date_reminders"', ' class="w-4 h-4 rounded border-border text-primary focus:ring-primary"> <div><p class="text-sm">Due Date Reminders</p><p class="text-xs text-text-muted">In-app notifications for upcoming due dates</p></div> </label> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="overdue_reminders"', ' class="w-4 h-4 rounded border-border text-primary focus:ring-primary"> <div><p class="text-sm">Overdue Reminders</p><p class="text-xs text-text-muted">In-app notifications for overdue RFQs</p></div> </label> <hr class="border-border"> <div class="space-y-1 mb-3"> <h3 class="card-title">Sound & Desktop</h3> </div> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="sound_enabled" id="sound_toggle"', ' class="w-4 h-4 rounded border-border text-primary focus:ring-primary"> <div><p class="text-sm">Sound Notifications</p><p class="text-xs text-text-muted">Play a sound when new notifications arrive</p></div> </label> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="desktop_notifications"', ` class="w-4 h-4 rounded border-border text-primary focus:ring-primary"> <div><p class="text-sm">Desktop Notifications</p><p class="text-xs text-text-muted">Browser push notifications (future)</p></div> </label> <button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Save Preferences</button> </form> </section> <script>
      // Sync sound toggle with localStorage for immediate client-side effect
      document.getElementById('sound_toggle')?.addEventListener('change', function() {
        localStorage.setItem('sound_enabled', this.checked ? '1' : '0');
      });
    <\/script> <!-- Change Password --> <section class="bg-surface-card border border-border rounded-xl p-6"> <h2 class="heading-2-workspace mb-4">Change Password</h2> <form method="POST" class="space-y-4"> <input type="hidden" name="action" value="change_password"> <div> <label for="new_password" class="block text-sm font-medium mb-1.5">New Password</label> <input type="password" id="new_password" name="new_password" required minlength="8" autocomplete="new-password" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="Min. 8 characters"> </div> <button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Change Password</button> </form> </section> <!-- Export Data --> <section class="bg-surface-card border border-border rounded-xl p-6"> <h2 class="heading-2-workspace mb-4">Export Data</h2> <p class="text-sm text-text-muted mb-4">Download your data as CSV files.</p> <div class="flex flex-wrap gap-3"> <form method="POST"><input type="hidden" name="action" value="export_rfqs"><button type="submit" class="px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Export RFQs</button></form> <form method="POST"><input type="hidden" name="action" value="export_projects"><button type="submit" class="px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Export Projects</button></form> <form method="POST"><input type="hidden" name="action" value="export_calculations"><button type="submit" class="px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Export Calculations</button></form> </div> </section> <!-- Development --> <section class="bg-surface-card border border-border rounded-xl p-6"> <h2 class="heading-2-workspace mb-2">Development</h2> <p class="text-sm text-text-muted mb-4">Tools for development, testing, and demo environments.</p> <div class="space-y-3"> <div class="flex items-center gap-4"> <button id="btn-seed-demo" type="button" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Generate Demo Workspace</button> <button id="btn-reset-demo" type="button" class="px-5 py-2.5 border border-danger/50 text-danger hover:bg-danger/10 rounded-lg text-sm font-medium transition-colors">Reset Demo Workspace</button> </div> <div id="seed-status" class="hidden p-3 rounded-lg text-sm"></div> </div> </section> <script>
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
        showStatus('Generating demo workspace \u2014 this may take a few seconds...', 'info');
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
    <\/script> <!-- Account Info --> <section class="bg-surface-card border border-border rounded-xl p-6"> <h2 class="heading-2-workspace mb-2">Account</h2> <p class="text-sm text-text-muted">Member since `, "</p> </section> </div> "], [" ", '<div class="max-w-2xl space-y-8"> <h1 class="heading-1-workspace">Settings</h1> ', " ", ' <!-- Profile --> <section class="bg-surface-card border border-border rounded-xl p-6"> <h2 class="heading-2-workspace mb-4">Profile</h2> <form method="POST" class="space-y-4"> <input type="hidden" name="action" value="update_profile"> <div class="grid sm:grid-cols-2 gap-4"> <div> <label for="name" class="block text-sm font-medium mb-1.5">Name</label> <input type="text" id="name" name="name"', ' required class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"> </div> <div> <label for="company" class="block text-sm font-medium mb-1.5">Company</label> <input type="text" id="company" name="company"', ' class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"> </div> </div> <div> <label class="block text-sm font-medium mb-1.5">Email</label> <input type="email"', ' disabled class="w-full px-3 py-2.5 bg-surface border border-border rounded-lg text-sm text-text-muted cursor-not-allowed"> </div> <button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Save Profile</button> </form> </section> <!-- Notification Preferences --> <section class="bg-surface-card border border-border rounded-xl p-6"> <h2 class="heading-2-workspace mb-4">Default Currency</h2> <form method="POST" class="space-y-4"> <input type="hidden" name="action" value="update_currency"> <div> <label for="default_currency" class="block text-sm font-medium mb-1.5">Currency for new RFQs</label> <select id="default_currency" name="default_currency" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"> ', ' </select> <p class="text-xs text-text-muted mt-1.5">This sets the pre-selected currency when creating new RFQs. Each RFQ can still use any currency.</p> </div> <button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Save Currency</button> </form> </section> <!-- Notification Preferences --> <section class="bg-surface-card border border-border rounded-xl p-6"> <h2 class="heading-2-workspace mb-4">Notification Settings</h2> <form method="POST" class="space-y-5"> <input type="hidden" name="action" value="update_notifications"> <div class="space-y-1 mb-3"> <h3 class="card-title">Email Notifications</h3> <p class="text-xs text-text-muted">Sent to ', '</p> </div> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="email_rfq_due"', ' class="w-4 h-4 rounded border-border text-primary focus:ring-primary"> <div><p class="text-sm">Due Date Reminders</p><p class="text-xs text-text-muted">3 days before, 1 day before, and due today</p></div> </label> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="email_rfq_overdue"', ' class="w-4 h-4 rounded border-border text-primary focus:ring-primary"> <div><p class="text-sm">Overdue Reminders</p><p class="text-xs text-text-muted">Daily email when RFQs are past due</p></div> </label> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="email_no_activity"', ' class="w-4 h-4 rounded border-border text-primary focus:ring-primary"> <div><p class="text-sm">No Activity Alert</p><p class="text-xs text-text-muted">Notify if no workspace activity for 7 days</p></div> </label> <hr class="border-border"> <div class="space-y-1 mb-3"> <h3 class="card-title">In-App Notifications</h3> <p class="text-xs text-text-muted">Bell icon alerts inside MfgCal</p> </div> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="due_date_reminders"', ' class="w-4 h-4 rounded border-border text-primary focus:ring-primary"> <div><p class="text-sm">Due Date Reminders</p><p class="text-xs text-text-muted">In-app notifications for upcoming due dates</p></div> </label> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="overdue_reminders"', ' class="w-4 h-4 rounded border-border text-primary focus:ring-primary"> <div><p class="text-sm">Overdue Reminders</p><p class="text-xs text-text-muted">In-app notifications for overdue RFQs</p></div> </label> <hr class="border-border"> <div class="space-y-1 mb-3"> <h3 class="card-title">Sound & Desktop</h3> </div> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="sound_enabled" id="sound_toggle"', ' class="w-4 h-4 rounded border-border text-primary focus:ring-primary"> <div><p class="text-sm">Sound Notifications</p><p class="text-xs text-text-muted">Play a sound when new notifications arrive</p></div> </label> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="desktop_notifications"', ` class="w-4 h-4 rounded border-border text-primary focus:ring-primary"> <div><p class="text-sm">Desktop Notifications</p><p class="text-xs text-text-muted">Browser push notifications (future)</p></div> </label> <button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Save Preferences</button> </form> </section> <script>
      // Sync sound toggle with localStorage for immediate client-side effect
      document.getElementById('sound_toggle')?.addEventListener('change', function() {
        localStorage.setItem('sound_enabled', this.checked ? '1' : '0');
      });
    <\/script> <!-- Change Password --> <section class="bg-surface-card border border-border rounded-xl p-6"> <h2 class="heading-2-workspace mb-4">Change Password</h2> <form method="POST" class="space-y-4"> <input type="hidden" name="action" value="change_password"> <div> <label for="new_password" class="block text-sm font-medium mb-1.5">New Password</label> <input type="password" id="new_password" name="new_password" required minlength="8" autocomplete="new-password" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="Min. 8 characters"> </div> <button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Change Password</button> </form> </section> <!-- Export Data --> <section class="bg-surface-card border border-border rounded-xl p-6"> <h2 class="heading-2-workspace mb-4">Export Data</h2> <p class="text-sm text-text-muted mb-4">Download your data as CSV files.</p> <div class="flex flex-wrap gap-3"> <form method="POST"><input type="hidden" name="action" value="export_rfqs"><button type="submit" class="px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Export RFQs</button></form> <form method="POST"><input type="hidden" name="action" value="export_projects"><button type="submit" class="px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Export Projects</button></form> <form method="POST"><input type="hidden" name="action" value="export_calculations"><button type="submit" class="px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Export Calculations</button></form> </div> </section> <!-- Development --> <section class="bg-surface-card border border-border rounded-xl p-6"> <h2 class="heading-2-workspace mb-2">Development</h2> <p class="text-sm text-text-muted mb-4">Tools for development, testing, and demo environments.</p> <div class="space-y-3"> <div class="flex items-center gap-4"> <button id="btn-seed-demo" type="button" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Generate Demo Workspace</button> <button id="btn-reset-demo" type="button" class="px-5 py-2.5 border border-danger/50 text-danger hover:bg-danger/10 rounded-lg text-sm font-medium transition-colors">Reset Demo Workspace</button> </div> <div id="seed-status" class="hidden p-3 rounded-lg text-sm"></div> </div> </section> <script>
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
        showStatus('Generating demo workspace \u2014 this may take a few seconds...', 'info');
        try {
          const res = await fetch('/workspace/seed-demo', { method: 'POST' });
          const data = await res.json();
          if (data.success) {
            let msg = data.message;
            if (data.report) msg += '\\\\n\\\\nCustomers: ' + data.report.customers + ' | Projects: ' + data.report.projects + ' | RFQs: ' + data.report.rfqs + ' | Won: ' + data.report.won + ' | Lost: ' + data.report.lost + ' | Pipeline: ' + data.report.pipelineValue + ' | Active: ' + data.report.activeCustomers + ' | Cooling: ' + data.report.coolingCustomers + ' | Dormant: ' + data.report.dormantCustomers;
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
    <\/script> <!-- Account Info --> <section class="bg-surface-card border border-border rounded-xl p-6"> <h2 class="heading-2-workspace mb-2">Account</h2> <p class="text-sm text-text-muted">Member since `, "</p> </section> </div> "])), maybeRenderHead(), successMsg && renderTemplate`<div class="p-3 bg-success/10 border border-success/30 rounded-lg text-sm text-success">${successMsg}</div>`, error && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`, addAttribute(userRow?.name || "", "value"), addAttribute(userRow?.company || "", "value"), addAttribute(userRow?.email || "", "value"), currencies.map((c) => renderTemplate`<option${addAttribute(c, "value")}${addAttribute(c === (settings?.default_currency || "INR"), "selected")}>${c}</option>`), userRow?.email, addAttribute(settings?.email_rfq_due !== 0, "checked"), addAttribute(settings?.email_rfq_overdue !== 0, "checked"), addAttribute(settings?.email_no_activity !== 0, "checked"), addAttribute(settings?.due_date_reminders !== 0, "checked"), addAttribute(settings?.overdue_reminders !== 0, "checked"), addAttribute(settings?.sound_enabled !== 0, "checked"), addAttribute(settings?.desktop_notifications !== 0, "checked"), new Date(userRow?.created_at || "").toLocaleDateString()) })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/index.astro";
const $$url = "/workspace/settings/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
