globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, g as renderScript, r as renderTemplate, m as maybeRenderHead, b as addAttribute } from '../../../chunks/astro/server_CKlUuTrP.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_DQCGUBU7.mjs';
import { s as sendEmail } from '../../../chunks/email_UoriUOBZ.mjs';
export { renderers } from '../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$New = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$New;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime?.env?.DB;
  const resendKey = Astro2.locals.runtime?.env?.RESEND_API_KEY;
  let error = "";
  let errors = {};
  if (!db) {
    error = "Database connection unavailable";
  }
  const customers = db ? await db.prepare("SELECT id, company_name FROM customers WHERE user_id = ? ORDER BY company_name").bind(user.id).all() : { results: [] };
  const projects = db ? await db.prepare("SELECT id, name FROM projects WHERE user_id = ? ORDER BY name").bind(user.id).all() : { results: [] };
  const settings = db ? await db.prepare("SELECT default_currency FROM user_settings WHERE user_id = ?").bind(user.id).first() : null;
  const defaultCurrency = settings?.default_currency || "INR";
  const currencySymbols = { INR: "\u20B9", USD: "$", EUR: "\u20AC", GBP: "\xA3", AED: "\u062F.\u0625", SAR: "\uFDFC", AUD: "A$", CAD: "C$", JPY: "\xA5" };
  const currencySymbol = currencySymbols[defaultCurrency] || defaultCurrency;
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const isDraft = form.get("action") === "draft";
    const rfq_number = form.get("rfq_number")?.toString().trim() || "";
    const customer_id = form.get("customer_id")?.toString() || null;
    const customer_rfq_number = form.get("customer_rfq_number")?.toString().trim() || null;
    const rfq_type = form.get("rfq_type")?.toString() || "single_part";
    const rfq_source = form.get("rfq_source")?.toString() || null;
    const project_id = form.get("project_id")?.toString() || null;
    const part_name = form.get("part_name")?.toString().trim() || null;
    const quantity = parseInt(form.get("quantity")?.toString() || "0") || null;
    const quantity_unit = form.get("quantity_unit")?.toString() || "pieces";
    const due_date = form.get("due_date")?.toString() || null;
    const priority = form.get("priority")?.toString() || "medium";
    const status = form.get("status")?.toString() || "new";
    const estimated_value = parseFloat(form.get("estimated_value")?.toString() || "0") || null;
    const currency_code = form.get("currency_code")?.toString() || "INR";
    const win_probability = parseInt(form.get("win_probability")?.toString() || "") || null;
    const follow_up_date = form.get("follow_up_date")?.toString() || null;
    const material = form.get("material")?.toString().trim() || null;
    const thickness = parseFloat(form.get("thickness")?.toString() || "0") || null;
    const notes = form.get("notes")?.toString().trim() || null;
    if (!isDraft) {
      if (!rfq_number) errors.rfq_number = "RFQ Number is required";
      if (!customer_id) errors.customer_id = "Customer is required";
      if (!due_date) errors.due_date = "Due Date is required";
      if (quantity !== null && quantity <= 0) errors.quantity = "Quantity must be greater than zero";
      if (estimated_value !== null && estimated_value < 0) errors.estimated_value = "Value cannot be negative";
      if (win_probability !== null && (win_probability < 0 || win_probability > 100)) errors.win_probability = "Must be between 0 and 100";
    } else {
      if (!rfq_number) errors.rfq_number = "RFQ Number is required even for drafts";
    }
    if (Object.keys(errors).length === 0) {
      const id = crypto.randomUUID();
      const is_draft = isDraft ? 1 : 0;
      await db.prepare(`INSERT INTO rfqs (id, user_id, project_id, customer_id, rfq_number, customer_rfq_number, rfq_type, rfq_source, part_name, quantity, quantity_unit, due_date, priority, status, estimated_value, currency_code, win_probability, follow_up_date, material, thickness, notes, is_draft) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, user.id, project_id, customer_id, rfq_number, customer_rfq_number, rfq_type, rfq_source, part_name, quantity, quantity_unit, due_date, priority, isDraft ? "new" : status, estimated_value, currency_code, win_probability, follow_up_date, material, thickness, notes, is_draft).run();
      await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, ?, 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, isDraft ? "drafted" : "created", id, `${isDraft ? "Drafted" : "Created"} RFQ "${rfq_number}"`).run();
      if (!isDraft && due_date) {
        const nowIST = new Date(Date.now() + 5.5 * 36e5);
        const todayIST = nowIST.toISOString().split("T")[0];
        const tomorrowIST = new Date(nowIST.getTime() + 864e5).toISOString().split("T")[0];
        let notifType = "";
        let notifTitle = "";
        let notifMsg = "";
        if (due_date === todayIST) {
          notifType = "due_today";
          notifTitle = "RFQ Due Today";
          notifMsg = `${rfq_number}${part_name ? ` \u2014 ${part_name}` : ""} is due today.`;
        } else if (due_date === tomorrowIST) {
          notifType = "due_tomorrow";
          notifTitle = "RFQ Due Tomorrow";
          notifMsg = `${rfq_number}${part_name ? ` \u2014 ${part_name}` : ""} is due tomorrow.`;
        }
        if (notifType) {
          await db.prepare("INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), user.id, id, notifType, notifTitle, notifMsg, `/workspace/rfqs/${id}`).run();
          if (resendKey) {
            const color = notifType === "due_today" ? "#eab308" : "#6366f1";
            const emailHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
<div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px">
<div style="background:${color}10;border:1px solid ${color}30;border-radius:8px;padding:12px 16px;margin-bottom:24px">
<p style="margin:0;font-size:14px;font-weight:600;color:${color}">${notifTitle}</p>
</div>
<p style="font-size:14px;color:#71717a;margin:0 0 20px">Hi ${user.name},</p>
<table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:35%">RFQ Number</td><td style="padding:10px 0;font-weight:500">${rfq_number}</td></tr>
${part_name ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Part / Assembly</td><td style="padding:10px 0">${part_name}</td></tr>` : ""}
<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Due Date</td><td style="padding:10px 0;font-weight:500">${new Date(due_date).toLocaleDateString("en-IN")}</td></tr>
<tr><td style="padding:10px 0;color:#71717a">Priority</td><td style="padding:10px 0;text-transform:capitalize">${priority}</td></tr>
</table>
<a href="https://mfgcal.com/workspace/rfqs/${id}" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">View RFQ \u2192</a>
</div>
<p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by MfgCal</p>
</div></body></html>`;
            await sendEmail(resendKey, { to: user.email, subject: `${notifTitle}: ${rfq_number}`, html: emailHtml });
          }
        }
      }
      return Astro2.redirect(isDraft ? "/workspace/rfqs" : `/workspace/rfqs/${id}`);
    }
  }
  const inputClass = "w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors";
  const labelClass = "block text-sm font-medium mb-1.5";
  const errorInputClass = "w-full px-3 py-2.5 bg-surface-elevated border border-danger rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors";
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "New RFQ", "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="max-w-3xl"> <div class="mb-6"> <a href="/workspace/rfqs" class="text-sm text-text-muted hover:text-primary transition-colors">← Back to RFQs</a> <h1 class="text-2xl font-semibold mt-2">New RFQ</h1> </div> <div class="bg-surface-card border border-border rounded-xl p-6"> ${error && renderTemplate`<div class="mb-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`} ${Object.keys(errors).length > 0 && renderTemplate`<div class="mb-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">Please fix the highlighted errors below.</div>`} <form method="POST" id="rfq-form" class="space-y-5" enctype="multipart/form-data"> <!-- RFQ Type & RFQ Numbers --> <div class="grid sm:grid-cols-3 gap-4"> <div> <label for="rfq_type"${addAttribute(labelClass, "class")}>RFQ Type *</label> <select id="rfq_type" name="rfq_type" required${addAttribute(errors.rfq_type ? errorInputClass : inputClass, "class")}> <option value="single_part" selected>Single Part</option> <option value="assembly">Assembly</option> </select> ${errors.rfq_type && renderTemplate`<p class="text-xs text-danger mt-1">${errors.rfq_type}</p>`} </div> <div> <label for="rfq_number"${addAttribute(labelClass, "class")}>RFQ Number *</label> <input type="text" id="rfq_number" name="rfq_number" required${addAttribute(errors.rfq_number ? errorInputClass : inputClass, "class")} placeholder="RFQ-2026-001"> ${errors.rfq_number && renderTemplate`<p class="text-xs text-danger mt-1">${errors.rfq_number}</p>`} </div> <div> <label for="customer_rfq_number"${addAttribute(labelClass, "class")}>Customer RFQ No.</label> <input type="text" id="customer_rfq_number" name="customer_rfq_number"${addAttribute(inputClass, "class")} placeholder="BJ-RFQ-2026-145"> </div> </div> <!-- Customer & Source --> <div class="grid sm:grid-cols-2 gap-4"> <div> <label for="customer_id"${addAttribute(labelClass, "class")}>Customer *</label> <select id="customer_id" name="customer_id" required${addAttribute(errors.customer_id ? errorInputClass : inputClass, "class")}> <option value="">Select customer</option> ${customers.results.map((c) => renderTemplate`<option${addAttribute(c.id, "value")}>${c.company_name}</option>`)} </select> ${errors.customer_id && renderTemplate`<p class="text-xs text-danger mt-1">${errors.customer_id}</p>`} </div> <div> <label for="rfq_source"${addAttribute(labelClass, "class")}>RFQ Source</label> <select id="rfq_source" name="rfq_source"${addAttribute(inputClass, "class")}> <option value="">Select source</option> <option value="email">Email</option> <option value="customer_portal">Customer Portal</option> <option value="phone">Phone</option> <option value="customer_visit">Customer Visit</option> <option value="referral">Referral</option> <option value="other">Other</option> </select> </div> </div> <!-- Part & Quantity --> <div class="grid sm:grid-cols-3 gap-4"> <div> <label for="part_name"${addAttribute(labelClass, "class")}>Part Name</label> <input type="text" id="part_name" name="part_name"${addAttribute(inputClass, "class")} placeholder="Bracket Assembly"> </div> <div> <label for="quantity"${addAttribute(labelClass, "class")}>Quantity</label> <input type="number" id="quantity" name="quantity" min="1"${addAttribute(errors.quantity ? errorInputClass : inputClass, "class")} placeholder="1000"> ${errors.quantity && renderTemplate`<p class="text-xs text-danger mt-1">${errors.quantity}</p>`} </div> <div> <label for="quantity_unit"${addAttribute(labelClass, "class")}>Unit</label> <select id="quantity_unit" name="quantity_unit"${addAttribute(inputClass, "class")}> <option value="pieces" selected>Pieces</option> <option value="assemblies">Assemblies</option> <option value="sets">Sets</option> <option value="pairs">Pairs</option> <option value="kg">Kg</option> <option value="tons">Tons</option> </select> </div> </div> <!-- Due Date, Priority, Status --> <div class="grid sm:grid-cols-3 gap-4"> <div> <label for="due_date"${addAttribute(labelClass, "class")}>Due Date *</label> <input type="date" id="due_date" name="due_date" required${addAttribute(errors.due_date ? errorInputClass : inputClass, "class")}> ${errors.due_date && renderTemplate`<p class="text-xs text-danger mt-1">${errors.due_date}</p>`} </div> <div> <label for="priority"${addAttribute(labelClass, "class")}>Priority</label> <select id="priority" name="priority"${addAttribute(inputClass, "class")}> <option value="low">Low</option> <option value="medium" selected>Medium</option> <option value="high">High</option> <option value="critical">Critical</option> </select> </div> <div> <label for="status"${addAttribute(labelClass, "class")}>Status</label> <select id="status" name="status"${addAttribute(inputClass, "class")}> <option value="new" selected>New</option> <option value="reviewing">Reviewing</option> <option value="costing">Costing</option> <option value="quote_ready">Quote Ready</option> <option value="quote_sent">Quote Sent</option> <option value="won">Won</option> <option value="lost">Lost</option> <option value="expired">Expired</option> </select> </div> </div> <!-- Value, Win Probability, Follow-up --> <div class="grid sm:grid-cols-3 gap-4"> <div class="min-w-0"> <label for="estimated_value"${addAttribute(labelClass, "class")}>Est. Value</label> <div class="relative"> <span class="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-text-muted">${currencySymbol}</span> <input type="number" id="estimated_value" name="estimated_value" step="0.01" min="0"${addAttribute(errors.estimated_value ? "w-full pl-10 pr-3 py-2.5 bg-surface-elevated border border-danger rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" : "w-full pl-10 pr-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors", "class")} placeholder="50000"> <input type="hidden" name="currency_code"${addAttribute(defaultCurrency, "value")}> </div> ${errors.estimated_value && renderTemplate`<p class="text-xs text-danger mt-1">${errors.estimated_value}</p>`} </div> <div> <label for="win_probability"${addAttribute(labelClass, "class")}>Win Probability (%)</label> <input type="number" id="win_probability" name="win_probability" min="0" max="100"${addAttribute(errors.win_probability ? errorInputClass : inputClass, "class")} placeholder="50"> ${errors.win_probability && renderTemplate`<p class="text-xs text-danger mt-1">${errors.win_probability}</p>`} </div> <div> <label for="follow_up_date"${addAttribute(labelClass, "class")}>Follow-Up Date</label> <input type="date" id="follow_up_date" name="follow_up_date"${addAttribute(inputClass, "class")}> </div> </div> <!-- Material & Thickness --> <div class="grid sm:grid-cols-2 gap-4"> <div> <label for="material"${addAttribute(labelClass, "class")}>Material</label> <input type="text" id="material" name="material"${addAttribute(inputClass, "class")} placeholder="SS304"> </div> <div> <label for="thickness"${addAttribute(labelClass, "class")}>Thickness (mm)</label> <input type="number" id="thickness" name="thickness" step="0.01" min="0"${addAttribute(inputClass, "class")} placeholder="1.5"> </div> </div> <!-- Project --> <div> <label for="project_id"${addAttribute(labelClass, "class")}>Link to Project</label> <select id="project_id" name="project_id"${addAttribute(inputClass, "class")}> <option value="">No project</option> ${projects.results.map((p) => renderTemplate`<option${addAttribute(p.id, "value")}>${p.name}</option>`)} </select> </div> <!-- Notes --> <div> <label for="notes"${addAttribute(labelClass, "class")}>Notes</label> <textarea id="notes" name="notes" rows="3"${addAttribute(`${inputClass} resize-none`, "class")} placeholder="Additional details..."></textarea> </div> <!-- Attachments --> <div> <label${addAttribute(labelClass, "class")}>Attachments</label> <div id="attachment-zone" class="border-2 border-dashed border-border rounded-lg p-4 text-center hover:border-primary/50 transition-colors cursor-pointer"> <input type="file" id="file-input" multiple accept=".pdf,.xlsx,.xls,.jpg,.jpeg,.png,.zip" class="hidden"> <div class="text-text-muted text-sm"> <svg class="w-8 h-8 mx-auto mb-2 text-text-muted/60" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 16V4m0 0l-4 4m4-4l4 4M4 20h16"></path></svg> <p>Click or drag files here</p> <p class="text-xs mt-1 text-text-muted/60">PDF, Excel, JPG, PNG, ZIP — Max 10 MB per file</p> </div> </div> <ul id="file-list" class="mt-3 space-y-2"></ul> </div> <!-- Actions --> <div class="flex flex-wrap gap-3 pt-2"> <button type="submit" name="action" value="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Create RFQ</button> <button type="submit" name="action" value="draft" class="px-5 py-2.5 border border-border hover:bg-surface-elevated rounded-lg text-sm font-medium transition-colors">Save Draft</button> <a href="/workspace/rfqs" class="px-5 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Cancel</a> </div> </form> </div> </div> ` })} ${renderScript($$result, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/new.astro?astro&type=script&index=0&lang.ts")}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/new.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/new.astro";
const $$url = "/workspace/rfqs/new";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$New,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
