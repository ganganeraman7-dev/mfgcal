globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, g as renderScript, r as renderTemplate, m as maybeRenderHead, b as addAttribute } from '../../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_Bt10In9T.mjs';
import { s as sendEmail } from '../../../chunks/email_C11lvzjh.mjs';
import { l as logAudit, g as getClientIp } from '../../../chunks/audit_Da4RSEQ0.mjs';
import { generateRfqNumber } from '../../../chunks/rfq-pipeline_CF77QqW4.mjs';
export { renderers } from '../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$New = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$New;
  const user = Astro2.locals.user;
  const can = Astro2.locals.can;
  if (!can("rfqs", "create")) return Astro2.redirect("/workspace/403");
  const db = Astro2.locals.runtime?.env?.DB;
  const resendKey = (Astro2.locals.runtime?.env?.BREVO_API_KEY || "").trim() || void 0;
  let error = "";
  let errors = {};
  if (!db) {
    error = "Database connection unavailable";
  }
  const customers = db ? await db.prepare("SELECT id, company_name FROM customers WHERE company_id = ? AND health_status = 'active' ORDER BY company_name").bind(user.company_id).all() : { results: [] };
  const projects = db ? await db.prepare("SELECT id, name FROM projects WHERE company_id = ? ORDER BY name").bind(user.company_id).all() : { results: [] };
  let departments = [];
  try {
    const res = await db.prepare("SELECT id, department_name, default_sla_days FROM departments WHERE company_id = ? AND is_active = 1 ORDER BY sort_order, department_name").bind(user.company_id).all();
    departments = res.results || [];
  } catch {
  }
  let workflowTemplates = [];
  try {
    const res = await db.prepare("SELECT id, name, manufacturing_process FROM workflow_templates WHERE company_id = ? AND is_active = 1 ORDER BY is_default DESC, name").bind(user.company_id).all();
    workflowTemplates = res.results || [];
  } catch {
  }
  const settings = db ? await db.prepare("SELECT default_currency FROM user_settings WHERE user_id = ?").bind(user.id).first() : null;
  const defaultCurrency = settings?.default_currency || "INR";
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const isDraft = form.get("action") === "draft";
    const rfq_number = "";
    const customer_id = form.get("customer_id")?.toString() || null;
    const customer_rfq_number = form.get("customer_rfq_number")?.toString().trim() || null;
    const internal_rfq_reference = form.get("internal_rfq_reference")?.toString().trim() || null;
    const customer_location = form.get("customer_location")?.toString().trim() || null;
    const customer_drawing_number = form.get("customer_drawing_number")?.toString().trim() || null;
    const customer_part_number = form.get("customer_part_number")?.toString().trim() || null;
    const industry = form.get("industry")?.toString().trim() || null;
    const rfq_type = form.get("rfq_type")?.toString() || "single_part";
    const manufacturing_process = form.get("manufacturing_process")?.toString() || "press_parts";
    const rfq_source = form.get("rfq_source")?.toString() || null;
    const project_id = form.get("project_id")?.toString() || null;
    const part_name = form.get("part_name")?.toString().trim() || null;
    const quantity = parseInt(form.get("quantity")?.toString() || "0") || null;
    const quantity_unit = form.get("quantity_unit")?.toString() || "pieces";
    const due_date = form.get("due_date")?.toString() || null;
    const priority = form.get("priority")?.toString() || "medium";
    const status = form.get("status")?.toString() || "new";
    const currency_code = form.get("currency_code")?.toString() || "INR";
    const follow_up_date = form.get("follow_up_date")?.toString() || null;
    const material = rfq_type === "single_part" ? form.get("material")?.toString().trim() || null : null;
    const thickness = rfq_type === "single_part" ? parseFloat(form.get("thickness")?.toString() || "0") || null : null;
    const product_category = form.get("product_category")?.toString().trim() || null;
    const product_number = form.get("product_number")?.toString().trim() || null;
    const rfq_received_date = form.get("rfq_received_date")?.toString() || null;
    const quote_submission_due_date = form.get("quote_submission_due_date")?.toString() || null;
    const customer_decision_date = form.get("customer_decision_date")?.toString() || null;
    const sop_date = form.get("sop_date")?.toString() || null;
    const drawing_2d_available = form.get("drawing_2d_available") ? 1 : 0;
    const drawing_3d_available = form.get("drawing_3d_available") ? 1 : 0;
    const step_file_available = form.get("step_file_available") ? 1 : 0;
    const dxf_file_available = form.get("dxf_file_available") ? 1 : 0;
    const notes = form.get("notes")?.toString().trim() || null;
    if (!isDraft) {
      if (!customer_id) errors.customer_id = "Customer is required";
    }
    if (rfq_received_date) {
      if (quote_submission_due_date && quote_submission_due_date < rfq_received_date)
        errors.quote_submission_due_date = "Quote Submission Due Date cannot be before RFQ Received Date.";
      if (due_date && due_date < rfq_received_date)
        errors.due_date = "Due Date cannot be before RFQ Received Date.";
      if (follow_up_date && follow_up_date < rfq_received_date)
        errors.follow_up_date = "Next Follow-Up Date cannot be before RFQ Received Date.";
    }
    if (quote_submission_due_date && customer_decision_date && customer_decision_date < quote_submission_due_date)
      errors.customer_decision_date = "Customer Decision Date cannot be earlier than Quote Submission Due Date.";
    if (customer_decision_date && sop_date && sop_date < customer_decision_date)
      errors.sop_date = "SOP Date cannot be earlier than Customer Decision Date.";
    if (follow_up_date && due_date && follow_up_date > due_date)
      errors.follow_up_date = errors.follow_up_date || "Next Follow-Up Date cannot be after Due Date.";
    if (Object.keys(errors).length === 0) {
      const id = crypto.randomUUID();
      const is_draft = isDraft ? 1 : 0;
      const generatedRfqNumber = await generateRfqNumber(db, user.company_id);
      try {
        await db.prepare(`INSERT INTO rfqs (id, user_id, company_id, project_id, customer_id, rfq_number, customer_rfq_number, internal_rfq_reference, rfq_type, manufacturing_process, rfq_source, part_name, quantity, quantity_unit, due_date, priority, status, currency_code, follow_up_date, material, thickness, notes, is_draft, customer_location, product_category, product_number, rfq_received_date, quote_submission_due_date, customer_decision_date, sop_date, drawing_2d_available, drawing_3d_available, step_file_available, dxf_file_available, customer_drawing_number, customer_part_number, industry) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, user.id, user.company_id, project_id, customer_id, generatedRfqNumber, customer_rfq_number, internal_rfq_reference, rfq_type, manufacturing_process, rfq_source, part_name, quantity, quantity_unit, due_date, priority, isDraft ? "new" : status, currency_code, follow_up_date, material, thickness, notes, is_draft, customer_location, product_category, product_number, rfq_received_date, quote_submission_due_date, customer_decision_date, sop_date, drawing_2d_available, drawing_3d_available, step_file_available, dxf_file_available, customer_drawing_number, customer_part_number, industry).run();
      } catch (_) {
        await db.prepare(`INSERT INTO rfqs (id, user_id, company_id, project_id, customer_id, rfq_number, customer_rfq_number, internal_rfq_reference, rfq_type, rfq_source, part_name, quantity, quantity_unit, due_date, priority, status, currency_code, follow_up_date, material, thickness, notes, is_draft, customer_location, product_category, product_number, rfq_received_date, quote_submission_due_date, customer_decision_date, sop_date, drawing_2d_available, drawing_3d_available, step_file_available, dxf_file_available, customer_drawing_number, customer_part_number, industry) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, user.id, user.company_id, project_id, customer_id, generatedRfqNumber, customer_rfq_number, internal_rfq_reference, rfq_type, rfq_source, part_name, quantity, quantity_unit, due_date, priority, isDraft ? "new" : status, currency_code, follow_up_date, material, thickness, notes, is_draft, customer_location, product_category, product_number, rfq_received_date, quote_submission_due_date, customer_decision_date, sop_date, drawing_2d_available, drawing_3d_available, step_file_available, dxf_file_available, customer_drawing_number, customer_part_number, industry).run();
      }
      if (rfq_type === "assembly") {
        const childNames = form.getAll("child_part_name[]");
        const childMaterials = form.getAll("child_material[]");
        const childThicknesses = form.getAll("child_thickness[]");
        const childQuantities = form.getAll("child_quantity[]");
        const childUnits = form.getAll("child_quantity_unit[]");
        const childNotes = form.getAll("child_notes[]");
        for (let i = 0; i < childNames.length; i++) {
          const cpName = childNames[i]?.toString().trim();
          if (!cpName) continue;
          await db.prepare(`INSERT INTO rfq_child_parts (id, rfq_id, part_name, material, thickness, quantity, quantity_unit, notes, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), id, cpName, childMaterials[i]?.toString().trim() || null, parseFloat(childThicknesses[i]?.toString() || "0") || null, parseInt(childQuantities[i]?.toString() || "0") || null, childUnits[i]?.toString() || "pieces", childNotes[i]?.toString().trim() || null, i).run();
        }
      }
      const pvYears = form.getAll("pv_year[]");
      const pvVolumes = form.getAll("pv_volume[]");
      for (let i = 0; i < pvYears.length; i++) {
        const yr = parseInt(pvYears[i]?.toString() || "0");
        const vol = parseInt(pvVolumes[i]?.toString() || "0");
        if (yr && vol) {
          await db.prepare(`INSERT INTO rfq_program_volumes (id, rfq_id, year, volume) VALUES (?, ?, ?, ?)`).bind(crypto.randomUUID(), id, yr, vol).run();
        }
      }
      await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, ?, 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, isDraft ? "drafted" : "created", id, `${isDraft ? "Drafted" : "Created"} RFQ "${rfq_number}"`).run();
      await logAudit(db, { userId: user.id, userEmail: user.email, action: "rfq.created", entityType: "rfq", entityId: id, newValue: { rfq_number, part_name, status: isDraft ? "new" : status }, ipAddress: getClientIp(Astro2.request) });
      if (!isDraft && due_date) {
        const nowIST = new Date(Date.now() + 5.5 * 36e5);
        const dueDateObj = new Date(due_date);
        const daysUntil = Math.ceil((dueDateObj.getTime() - nowIST.getTime()) / 864e5);
        const notifTitle = daysUntil <= 0 ? "RFQ Overdue" : daysUntil === 1 ? "RFQ Due Tomorrow" : `RFQ Due in ${daysUntil} Days`;
        const notifMsg = `${rfq_number}${part_name ? ` \u2014 ${part_name}` : ""} deadline: ${dueDateObj.toLocaleDateString("en-IN")}`;
        await db.prepare("INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), user.id, id, "due_date_set", notifTitle, notifMsg, `/workspace/rfqs/${id}`).run();
        if (resendKey) {
          const color = daysUntil <= 0 ? "#ef4444" : daysUntil === 1 ? "#f97316" : "#6366f1";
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
<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Due Date</td><td style="padding:10px 0;font-weight:500;color:${color}">${dueDateObj.toLocaleDateString("en-IN")}</td></tr>
<tr><td style="padding:10px 0;color:#71717a">Priority</td><td style="padding:10px 0;text-transform:capitalize">${priority}</td></tr>
</table>
<a href="https://mfgcal.com/workspace/rfqs/${id}" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">View RFQ \u2192</a>
</div>
<p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by MfgCal</p>
</div></body></html>`;
          const emailResult = await sendEmail(resendKey, { to: user.email, subject: `${notifTitle}: ${rfq_number}`, html: emailHtml });
          await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, ?, 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, emailResult.success ? "email_sent" : "email_failed", id, emailResult.success ? `Email sent: ${notifTitle}` : `Email failed: ${emailResult.error}`).run();
        }
      }
      form.get("timeline_template_id")?.toString() || null;
      const timelineDeptIds = form.getAll("timeline_dept_id[]");
      const timelineDeptNames = form.getAll("timeline_dept_name[]");
      const timelineDates = form.getAll("timeline_target_date[]");
      form.getAll("timeline_duration[]");
      form.getAll("timeline_sequence[]");
      const timelineUsers = form.getAll("timeline_assigned_user[]");
      if (timelineDeptIds.length > 0) {
        const stmts = [];
        for (let i = 0; i < timelineDeptIds.length; i++) {
          const deptId = timelineDeptIds[i]?.toString();
          const deptName = timelineDeptNames[i]?.toString() || "";
          const targetDate = timelineDates[i]?.toString() || "";
          const assignedUser = timelineUsers[i]?.toString() || null;
          if (!deptId || !targetDate) continue;
          stmts.push(db.prepare(
            `INSERT INTO rfq_department_targets (id, company_id, rfq_id, department_id, department_name, target_date, assigned_to, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'not_started')`
          ).bind(crypto.randomUUID(), user.company_id, id, deptId, deptName, targetDate, assignedUser));
        }
        if (stmts.length > 0) {
          try {
            await db.batch(stmts);
          } catch {
          }
        }
      }
      return Astro2.redirect(isDraft ? "/workspace/rfqs" : `/workspace/rfqs/${id}`);
    }
  }
  const inputClass = "w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors";
  const labelClass = "block text-sm font-medium mb-1.5";
  const errorInputClass = "w-full px-3 py-2.5 bg-surface-elevated border border-danger rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors";
  const checkboxClass = "w-4 h-4 rounded border-border text-primary focus:ring-primary";
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "New RFQ", "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="max-w-4xl"> <div class="mb-6"> <a href="/workspace/rfqs" class="text-sm text-text-muted hover:text-primary transition-colors">← Back to RFQs</a> <h1 class="heading-1-workspace mt-2">New RFQ</h1> </div> ${error && renderTemplate`<div class="mb-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`} ${Object.keys(errors).length > 0 && renderTemplate`<div class="mb-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">Please fix the highlighted errors below.</div>`} <form method="POST" id="rfq-form" class="space-y-4" enctype="multipart/form-data"> <input type="hidden" name="currency_code"${addAttribute(defaultCurrency, "value")}> <!-- 1. RFQ Information --> <details class="group bg-surface-card border border-border rounded-xl" open> <summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"> <span>1. RFQ Information</span> <svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg> </summary> <div class="px-6 pb-6 space-y-4 border-t border-border pt-4"> <div class="grid sm:grid-cols-3 gap-4"> <div> <label for="rfq_type"${addAttribute(labelClass, "class")}>RFQ Type *</label> <select id="rfq_type" name="rfq_type" required${addAttribute(inputClass, "class")}> <option value="single_part" selected>Single Part</option> <option value="assembly">Assembly</option> </select> </div> <div> <label for="manufacturing_process"${addAttribute(labelClass, "class")}>Manufacturing Process *</label> <select id="manufacturing_process" name="manufacturing_process" required${addAttribute(inputClass, "class")}> <option value="press_parts">Press Parts / Sheet Metal</option> <option value="injection_molding">Injection Molding</option> <option value="machining">Machining</option> <option value="fabrication">Fabrication</option> <option value="casting">Casting</option> <option value="tool_manufacturing">Tool Manufacturing</option> <option value="assembly">Assembly</option> <option value="other">Other</option> </select> </div> <div> <label${addAttribute(labelClass, "class")}>Internal RFQ Number</label> <div class="px-3 py-2.5 bg-surface border border-border rounded-lg text-sm text-text-muted italic">Auto-generated on save (RFQ-YYYY-MM-XXXX)</div> </div> <div> <label for="internal_rfq_reference"${addAttribute(labelClass, "class")}>Internal RFQ Reference</label> <input type="text" id="internal_rfq_reference" name="internal_rfq_reference"${addAttribute(inputClass, "class")} placeholder="SMAE/RFQ/2027/052"> </div> <div> <label for="rfq_source"${addAttribute(labelClass, "class")}>RFQ Source</label> <select id="rfq_source" name="rfq_source"${addAttribute(inputClass, "class")}> <option value="">Select source</option> <option value="email">Email</option> <option value="customer_portal">Customer Portal</option> <option value="phone">Phone</option> <option value="customer_visit">Customer Visit</option> <option value="referral">Referral</option> <option value="other">Other</option> </select> </div> </div> <div class="grid sm:grid-cols-3 gap-4"> <div> <label for="priority"${addAttribute(labelClass, "class")}>Priority</label> <select id="priority" name="priority"${addAttribute(inputClass, "class")}> <option value="low">Low</option> <option value="medium" selected>Medium</option> <option value="high">High</option> <option value="critical">Critical</option> </select> </div> <div> <label for="status"${addAttribute(labelClass, "class")}>Status</label> <select id="status" name="status"${addAttribute(inputClass, "class")}> <option value="new" selected>RFQ Creation</option> <option value="reviewing">Product Development</option> <option value="parallel_review">Department Review</option> <option value="consolidation">Consolidation</option> <option value="costing">Customer Pricing</option> <option value="management_review">Management Review</option> <option value="quote_ready">Quote Ready</option> <option value="quote_sent">Quote Sent</option> <option value="won">Won</option> <option value="lost">Lost</option> </select> </div> <div> <label for="project_id"${addAttribute(labelClass, "class")}>Link to Project</label> <select id="project_id" name="project_id"${addAttribute(inputClass, "class")}> <option value="">No project</option> ${projects.results.map((p) => renderTemplate`<option${addAttribute(p.id, "value")}>${p.name}</option>`)} </select> </div> </div> </div> </details> <!-- 2. Customer Information --> <details class="group bg-surface-card border border-border rounded-xl" open> <summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"> <span>2. Customer Information</span> <svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg> </summary> <div class="px-6 pb-6 space-y-4 border-t border-border pt-4"> <div class="grid sm:grid-cols-3 gap-4"> <div> <label for="customer_id"${addAttribute(labelClass, "class")}>Customer Name *</label> <select id="customer_id" name="customer_id" required${addAttribute(errors.customer_id ? errorInputClass : inputClass, "class")}> <option value="">Select customer</option> ${customers.results.map((c) => renderTemplate`<option${addAttribute(c.id, "value")}>${c.company_name}</option>`)} </select> ${errors.customer_id && renderTemplate`<p class="text-xs text-danger mt-1">${errors.customer_id}</p>`} </div> <div> <label for="customer_rfq_number"${addAttribute(labelClass, "class")}>Customer RFQ Number</label> <input type="text" id="customer_rfq_number" name="customer_rfq_number"${addAttribute(inputClass, "class")} placeholder="TVS/24"> </div> <div> <label for="customer_location"${addAttribute(labelClass, "class")}>Customer Location</label> <input type="text" id="customer_location" name="customer_location"${addAttribute(inputClass, "class")} placeholder="Hosur"> </div> </div> <div class="grid sm:grid-cols-3 gap-4"> <div> <label for="customer_drawing_number"${addAttribute(labelClass, "class")}>Customer Drawing Number</label> <input type="text" id="customer_drawing_number" name="customer_drawing_number"${addAttribute(inputClass, "class")} placeholder="DWG-001-A"> </div> <div> <label for="customer_part_number"${addAttribute(labelClass, "class")}>Customer Part Number</label> <input type="text" id="customer_part_number" name="customer_part_number"${addAttribute(inputClass, "class")} placeholder="PART-001"> </div> <div> <label for="industry"${addAttribute(labelClass, "class")}>Industry</label> <select id="industry" name="industry"${addAttribute(inputClass, "class")}> <option value="">Select industry</option> <option value="automotive">Automotive</option> <option value="aerospace">Aerospace</option> <option value="medical">Medical</option> <option value="electronics">Electronics</option> <option value="industrial">Industrial</option> <option value="consumer">Consumer</option> <option value="defense">Defense</option> <option value="energy">Energy</option> <option value="other">Other</option> </select> </div> </div> </div> </details> <!-- 3. Product Information --> <details class="group bg-surface-card border border-border rounded-xl" open> <summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"> <span>3. Product Information</span> <svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg> </summary> <div class="px-6 pb-6 space-y-4 border-t border-border pt-4"> <div class="grid sm:grid-cols-3 gap-4"> <div> <label for="product_category"${addAttribute(labelClass, "class")}>Product Category</label> <input type="text" id="product_category" name="product_category"${addAttribute(inputClass, "class")} placeholder="Rear Frame Assembly"> </div> <div> <label for="product_number"${addAttribute(labelClass, "class")}>Product Number</label> <input type="text" id="product_number" name="product_number"${addAttribute(inputClass, "class")} placeholder="H100"> </div> <div> <label for="part_name"${addAttribute(labelClass, "class")}><span id="part_name_label">Part Name</span></label> <input type="text" id="part_name" name="part_name"${addAttribute(inputClass, "class")} placeholder="Bracket Assembly"> </div> </div> <!-- Single Part only: Material, Thickness, Quantity --> <div id="single-part-fields" class="grid sm:grid-cols-3 gap-4"> <div> <label for="material"${addAttribute(labelClass, "class")}>Material</label> <input type="text" id="material" name="material"${addAttribute(inputClass, "class")} placeholder="SS304"> </div> <div> <label for="thickness"${addAttribute(labelClass, "class")}>Thickness (mm)</label> <input type="number" id="thickness" name="thickness" step="0.01" min="0"${addAttribute(inputClass, "class")} placeholder="1.5"> </div> <div> <label for="quantity"${addAttribute(labelClass, "class")}>Quantity</label> <div class="flex gap-2"> <input type="number" id="quantity" name="quantity" min="1"${addAttribute(`${inputClass} flex-1`, "class")} placeholder="1000"> <select id="quantity_unit" name="quantity_unit" class="w-24 px-2 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"> <option value="pieces" selected>Pcs</option> <option value="sets">Sets</option> <option value="pairs">Pairs</option> <option value="kg">Kg</option> <option value="tons">Tons</option> </select> </div> </div> </div> <!-- Assembly only: Quantity (no material/thickness at top level) --> <div id="assembly-quantity-field" class="hidden grid sm:grid-cols-3 gap-4"> <div> <label${addAttribute(labelClass, "class")}>Quantity</label> <div class="flex gap-2"> <input type="number" id="assembly_quantity" min="1"${addAttribute(`${inputClass} flex-1`, "class")} placeholder="1000"> <select id="assembly_quantity_unit" class="w-24 px-2 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"> <option value="pieces" selected>Pcs</option> <option value="sets">Sets</option> <option value="pairs">Pairs</option> <option value="kg">Kg</option> <option value="tons">Tons</option> </select> </div> </div> </div> </div> </details> <!-- 4. Program Information --> <details class="group bg-surface-card border border-border rounded-xl"> <summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"> <span>4. Program Information</span> <svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg> </summary> <div class="px-6 pb-6 border-t border-border pt-4"> <p class="text-sm text-text-muted mb-3">Yearly volume planning</p> <div id="program-volumes" class="space-y-2"> <div class="grid grid-cols-[1fr_1fr_auto] gap-2 items-end text-sm font-medium text-text-muted"> <span>Year</span><span>Volume</span><span class="w-8"></span> </div> </div> <button type="button" id="add-volume-btn" class="mt-3 px-3 py-1.5 text-sm border border-border rounded-lg hover:bg-surface-elevated transition-colors">+ Add Year</button> </div> </details> <!-- 5. Timeline Information --> <details class="group bg-surface-card border border-border rounded-xl"> <summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"> <span>5. Timeline Information</span> <svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg> </summary> <div class="px-6 pb-6 space-y-4 border-t border-border pt-4"> <div class="grid sm:grid-cols-3 gap-4"> <div> <label for="rfq_received_date"${addAttribute(labelClass, "class")}>RFQ Received Date</label> <input type="date" id="rfq_received_date" name="rfq_received_date"${addAttribute(errors.rfq_received_date ? errorInputClass : inputClass, "class")}> ${errors.rfq_received_date && renderTemplate`<p class="text-xs text-danger mt-1">${errors.rfq_received_date}</p>`} <p id="err_rfq_received_date" class="text-xs text-danger mt-1 hidden"></p> </div> <div> <label for="customer_decision_date"${addAttribute(labelClass, "class")}>Customer Decision Date</label> <input type="date" id="customer_decision_date" name="customer_decision_date"${addAttribute(errors.customer_decision_date ? errorInputClass : inputClass, "class")}> ${errors.customer_decision_date && renderTemplate`<p class="text-xs text-danger mt-1">${errors.customer_decision_date}</p>`} <p id="err_customer_decision_date" class="text-xs text-danger mt-1 hidden"></p> </div> <div> <label for="sop_date"${addAttribute(labelClass, "class")}>SOP Date</label> <input type="date" id="sop_date" name="sop_date"${addAttribute(errors.sop_date ? errorInputClass : inputClass, "class")}> ${errors.sop_date && renderTemplate`<p class="text-xs text-danger mt-1">${errors.sop_date}</p>`} <p id="err_sop_date" class="text-xs text-danger mt-1 hidden"></p> </div> </div> <div class="grid sm:grid-cols-3 gap-4"> <div> <label for="follow_up_date"${addAttribute(labelClass, "class")}>Next Follow-Up Date</label> <input type="date" id="follow_up_date" name="follow_up_date"${addAttribute(errors.follow_up_date ? errorInputClass : inputClass, "class")}> ${errors.follow_up_date && renderTemplate`<p class="text-xs text-danger mt-1">${errors.follow_up_date}</p>`} <p id="err_follow_up_date" class="text-xs text-danger mt-1 hidden"></p> </div> <div> <label for="due_date"${addAttribute(labelClass, "class")}>Due Date</label> <input type="date" id="due_date" name="due_date"${addAttribute(errors.due_date ? errorInputClass : inputClass, "class")}> ${errors.due_date && renderTemplate`<p class="text-xs text-danger mt-1">${errors.due_date}</p>`} <p id="err_due_date" class="text-xs text-danger mt-1 hidden"></p> </div> </div> <!-- Auto-suggestion banner --> <div id="date-suggestions" class="hidden p-3 bg-primary/5 border border-primary/20 rounded-lg text-sm"> <p class="font-medium text-primary mb-2">Suggested timeline based on RFQ Received Date:</p> <div class="flex flex-wrap gap-3" id="suggestion-buttons"></div> </div> </div> </details> <!-- 6. RFQ Timeline Planning --> <details class="group bg-surface-card border border-border rounded-xl" id="timeline-section"> <summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"> <span>6. RFQ Time Planning</span> <svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg> </summary> <div class="px-6 pb-6 space-y-4 border-t border-border pt-4"> <div class="grid sm:grid-cols-2 gap-4"> <div> <label for="timeline_submission_date"${addAttribute(labelClass, "class")}>Target Quote Submission Date *</label> <input type="date" id="timeline_submission_date" name="quote_submission_due_date"${addAttribute(inputClass, "class")}> </div> <div> <label for="timeline_template"${addAttribute(labelClass, "class")}>Workflow Template</label> <select id="timeline_template" name="timeline_template_id"${addAttribute(inputClass, "class")}> <option value="">Select template</option> ${workflowTemplates.map((t) => renderTemplate`<option${addAttribute(t.id, "value")}>${t.name}</option>`)} </select> </div> </div> <!-- Auto-generated time planning grid --> <div id="timeline-grid" class="hidden"> <div class="flex items-center justify-between mb-3"> <h4 class="text-sm font-semibold">Department Time Planning</h4> <span id="timeline-warning" class="hidden text-xs text-warning font-medium"></span> </div> <div class="overflow-x-auto"> <table class="w-full text-sm"> <thead> <tr class="border-b border-border text-left text-text-muted"> <th class="pb-2 pr-3 font-medium">Department</th> <th class="pb-2 pr-3 font-medium">Assigned To</th> <th class="pb-2 font-medium">Target Date</th> </tr> </thead> <tbody id="timeline-tbody"></tbody> </table> </div> </div> <!-- No template warning --> <div id="no-template-msg" class="hidden p-3 bg-warning/10 border border-warning/30 rounded-lg"> <p class="text-sm text-warning">⚠ No workflow template found. Create one in Settings → Workflow Templates.</p> </div> </div> </details> <!-- 8. Technical Information --> <details class="group bg-surface-card border border-border rounded-xl"> <summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"> <span>6. Technical Information</span> <svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg> </summary> <div class="px-6 pb-6 border-t border-border pt-4"> <div class="grid sm:grid-cols-2 gap-4"> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="drawing_2d_available" value="1"${addAttribute(checkboxClass, "class")}> <span class="text-sm">2D Drawing Available</span> </label> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="drawing_3d_available" value="1"${addAttribute(checkboxClass, "class")}> <span class="text-sm">3D CAD Available</span> </label> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="step_file_available" value="1"${addAttribute(checkboxClass, "class")}> <span class="text-sm">STEP File Available</span> </label> <label class="flex items-center gap-3 cursor-pointer"> <input type="checkbox" name="dxf_file_available" value="1"${addAttribute(checkboxClass, "class")}> <span class="text-sm">DXF File Available</span> </label> </div> </div> </details> <!-- 7. Child Parts (Assembly only) --> <details id="child-parts-section" class="group bg-surface-card border border-border rounded-xl hidden"> <summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"> <span>7. Child Parts</span> <svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg> </summary> <div class="px-6 pb-6 border-t border-border pt-4"> <div id="child-parts-list" class="space-y-3"></div> <button type="button" id="add-child-part-btn" class="mt-3 px-3 py-1.5 text-sm border border-border rounded-lg hover:bg-surface-elevated transition-colors">+ Add Child Part</button> </div> </details> <!-- 8. Attachments --> <details class="group bg-surface-card border border-border rounded-xl"> <summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"> <span>8. Attachments</span> <svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg> </summary> <div class="px-6 pb-6 border-t border-border pt-4"> <div id="attachment-zone" class="border-2 border-dashed border-border rounded-lg p-4 text-center hover:border-primary/50 transition-colors cursor-pointer"> <input type="file" id="file-input" multiple accept=".pdf,.xlsx,.xls,.jpg,.jpeg,.png,.zip,.step,.stp,.dxf,.igs,.iges" class="hidden"> <div class="text-text-muted text-sm"> <svg class="w-8 h-8 mx-auto mb-2 text-text-muted/60" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 16V4m0 0l-4 4m4-4l4 4M4 20h16"></path></svg> <p>Click or drag files here</p> <p class="text-xs mt-1 text-text-muted/60">PDF, Excel, Images, ZIP, CAD files — Max 10 MB per file</p> </div> </div> <ul id="file-list" class="mt-3 space-y-2"></ul> </div> </details> <!-- 9. Notes --> <details class="group bg-surface-card border border-border rounded-xl"> <summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"> <span>9. Notes</span> <svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg> </summary> <div class="px-6 pb-6 border-t border-border pt-4"> <textarea id="notes" name="notes" rows="4"${addAttribute(`${inputClass} resize-none`, "class")} placeholder="Additional details, special requirements, surface finish, tolerances..."></textarea> </div> </details> <!-- Actions --> <div class="flex flex-wrap gap-3 pt-2"> <button type="submit" name="action" value="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Create RFQ</button> <button type="submit" name="action" value="draft" class="px-5 py-2.5 border border-border hover:bg-surface-elevated rounded-lg text-sm font-medium transition-colors">Save Draft</button> <a href="/workspace/rfqs" class="px-5 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Cancel</a> </div> </form> </div> ` })} ${renderScript($$result, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/new.astro?astro&type=script&index=0&lang.ts")}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/new.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/new.astro";
const $$url = "/workspace/rfqs/new/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$New,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
