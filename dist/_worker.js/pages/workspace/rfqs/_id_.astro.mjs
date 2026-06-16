globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, h as defineScriptVars, b as addAttribute, g as renderScript, m as maybeRenderHead } from '../../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_D0GvfZBO.mjs';
import { s as sendEmail, a as buildQuoteEmailHtml, c as buildFollowUpEmailHtml } from '../../../chunks/email_C11lvzjh.mjs';
import { t as todayIST, i as isOverdue } from '../../../chunks/rfq-filters_BIt1odPm.mjs';
import { f as formatCurrency } from '../../../chunks/currency_Bu2grnLS.mjs';
export { renderers } from '../../../renderers.mjs';

var __freeze = Object.freeze;
var __defProp = Object.defineProperty;
var __template = (cooked, raw) => __freeze(__defProp(cooked, "raw", { value: __freeze(cooked.slice()) }));
var _a;
const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const resendKey = (Astro2.locals.runtime.env.BREVO_API_KEY || "").trim() || void 0;
  const rfqId = Astro2.params.id;
  const rfq = await db.prepare("SELECT r.*, c.company_name, c.contact_person, c.email as customer_email, c.phone, p.name as project_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id LEFT JOIN projects p ON r.project_id = p.id WHERE r.id = ? AND r.user_id = ?").bind(rfqId, user.id).first();
  if (!rfq) return Astro2.redirect("/workspace/rfqs");
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const action = form.get("action")?.toString();
    if (action === "update_rfq") {
      const isReadOnly = ["won", "lost"].includes(rfq.status) && form.get("_reopen") !== "1";
      if (isReadOnly) return Astro2.redirect(`/workspace/rfqs/${rfqId}`);
      const fields = {
        customer_id: form.get("customer_id")?.toString() || null,
        customer_rfq_number: form.get("customer_rfq_number")?.toString().trim() || null,
        rfq_type: form.get("rfq_type")?.toString() || "single_part",
        rfq_source: form.get("rfq_source")?.toString() || null,
        part_name: form.get("part_name")?.toString().trim() || null,
        quantity: parseInt(form.get("quantity")?.toString() || "0") || null,
        quantity_unit: form.get("quantity_unit")?.toString() || "pieces",
        due_date: form.get("due_date")?.toString() || null,
        priority: form.get("priority")?.toString() || "medium",
        status: form.get("status")?.toString() || rfq.status,
        estimated_value: parseFloat(form.get("estimated_value")?.toString() || "0") || null,
        currency_code: form.get("currency_code")?.toString() || "INR",
        material: form.get("material")?.toString().trim() || null,
        thickness: parseFloat(form.get("thickness")?.toString() || "0") || null,
        win_probability: parseInt(form.get("win_probability")?.toString() || "") || null,
        follow_up_date: form.get("follow_up_date")?.toString() || null,
        notes: form.get("notes")?.toString().trim() || null
      };
      const fieldLabels = {
        customer_id: "Customer",
        customer_rfq_number: "Customer RFQ Number",
        rfq_type: "RFQ Type",
        rfq_source: "RFQ Source",
        part_name: "Part / Assembly Name",
        quantity: "Quantity",
        quantity_unit: "Quantity Unit",
        due_date: "Due Date",
        priority: "Priority",
        status: "Status",
        estimated_value: "Estimated Value",
        currency_code: "Currency",
        material: "Material",
        thickness: "Thickness",
        win_probability: "Win Probability",
        follow_up_date: "Follow-Up Date",
        notes: "Notes"
      };
      const changes = [];
      for (const [key, newVal] of Object.entries(fields)) {
        const oldVal = rfq[key];
        const oldNorm = oldVal === void 0 || oldVal === null ? null : oldVal;
        const newNorm = newVal === void 0 || newVal === null ? null : newVal;
        if (String(oldNorm) !== String(newNorm)) {
          const label = fieldLabels[key] || key;
          if (key === "status") {
            changes.push(`Status changed: ${oldNorm || "none"} \u2192 ${newNorm}`);
          } else if (key === "estimated_value") {
            changes.push(`${label} changed: ${oldNorm ? formatCurrency(Number(oldNorm), rfq.currency_code || "INR") : "\u2014"} \u2192 ${newNorm ? formatCurrency(Number(newNorm), fields.currency_code) : "\u2014"}`);
          } else if (key === "due_date" || key === "follow_up_date") {
            changes.push(`${label} changed: ${oldNorm ? new Date(oldNorm).toLocaleDateString("en-IN") : "\u2014"} \u2192 ${newNorm ? new Date(newNorm).toLocaleDateString("en-IN") : "\u2014"}`);
          } else {
            changes.push(`${label} changed: ${oldNorm || "\u2014"} \u2192 ${newNorm || "\u2014"}`);
          }
        }
      }
      let editErrors = {};
      const receivedDate = rfq.rfq_received_date || null;
      if (receivedDate) {
        if (fields.due_date && fields.due_date < receivedDate)
          editErrors.due_date = "Due Date cannot be before RFQ Received Date.";
        if (fields.follow_up_date && fields.follow_up_date < receivedDate)
          editErrors.follow_up_date = "Next Follow-Up Date cannot be before RFQ Received Date.";
      }
      if (fields.follow_up_date && fields.due_date && fields.follow_up_date > fields.due_date)
        editErrors.follow_up_date = editErrors.follow_up_date || "Next Follow-Up Date cannot be after Due Date.";
      if (Object.keys(editErrors).length > 0) {
        return Astro2.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent(Object.values(editErrors).join(" "))}`);
      }
      await db.prepare(`UPDATE rfqs SET customer_id=?, customer_rfq_number=?, rfq_type=?, rfq_source=?, part_name=?, quantity=?, quantity_unit=?, due_date=?, priority=?, status=?, estimated_value=?, currency_code=?, material=?, thickness=?, win_probability=?, follow_up_date=?, notes=?, updated_at=datetime('now') WHERE id=? AND user_id=?`).bind(fields.customer_id, fields.customer_rfq_number, fields.rfq_type, fields.rfq_source, fields.part_name, fields.quantity, fields.quantity_unit, fields.due_date, fields.priority, fields.status, fields.estimated_value, fields.currency_code, fields.material, fields.thickness, fields.win_probability, fields.follow_up_date, fields.notes, rfqId, user.id).run();
      for (const desc of changes) {
        await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'field_changed', 'rfq', ?, ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, desc, JSON.stringify({ rfq_number: rfq.rfq_number })).run();
      }
      if (changes.length === 0) ;
      if (fields.due_date && fields.due_date !== rfq.due_date) {
        const nowIST = new Date(Date.now() + 5.5 * 36e5);
        const todayIST2 = nowIST.toISOString().split("T")[0];
        const tomorrowIST = new Date(nowIST.getTime() + 864e5).toISOString().split("T")[0];
        const dueDateObj = new Date(fields.due_date);
        const daysUntil = Math.ceil((dueDateObj.getTime() - nowIST.getTime()) / 864e5);
        let nType = "";
        let nTitle = "";
        if (fields.due_date === todayIST2) {
          nType = "due_today";
          nTitle = "RFQ Due Today";
        } else if (fields.due_date === tomorrowIST) {
          nType = "due_tomorrow";
          nTitle = "RFQ Due Tomorrow";
        } else if (fields.due_date > todayIST2) {
          nType = "due_date_set";
          nTitle = `RFQ Due in ${daysUntil} Day${daysUntil !== 1 ? "s" : ""}`;
        }
        if (nType) {
          const nMsg = `${rfq.rfq_number}${fields.part_name ? ` \u2014 ${fields.part_name}` : ""} deadline: ${dueDateObj.toLocaleDateString("en-IN")}`;
          await db.prepare("INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, nType, nTitle, nMsg, `/workspace/rfqs/${rfqId}`).run();
          if (resendKey) {
            const color = nType === "due_today" ? "#eab308" : nType === "due_tomorrow" ? "#f97316" : "#6366f1";
            const html = `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
<div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px">
<div style="background:${color}10;border:1px solid ${color}30;border-radius:8px;padding:12px 16px;margin-bottom:24px">
<p style="margin:0;font-size:14px;font-weight:600;color:${color}">${nTitle}</p>
</div>
<p style="font-size:14px;color:#71717a;margin:0 0 20px">Hi ${user.name},</p>
<table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:35%">RFQ Number</td><td style="padding:10px 0;font-weight:500">${rfq.rfq_number}</td></tr>
${fields.part_name ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Part / Assembly</td><td style="padding:10px 0">${fields.part_name}</td></tr>` : ""}
<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Due Date</td><td style="padding:10px 0;font-weight:500;color:${color}">${dueDateObj.toLocaleDateString("en-IN")}</td></tr>
<tr><td style="padding:10px 0;color:#71717a">Priority</td><td style="padding:10px 0;text-transform:capitalize">${fields.priority}</td></tr>
</table>
<a href="https://mfgcal.com/workspace/rfqs/${rfqId}" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">View RFQ \u2192</a>
</div>
<p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by MfgCal</p>
</div></body></html>`;
            await sendEmail(resendKey, { to: user.email, subject: `${nTitle}: ${rfq.rfq_number}`, html });
          }
        }
      }
      return Astro2.redirect(`/workspace/rfqs/${rfqId}?saved=1`);
    }
    if (action === "add_note") {
      const content = form.get("content")?.toString().trim();
      if (content) {
        await db.prepare("INSERT INTO notes (id, user_id, rfq_id, content) VALUES (?, ?, ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, content).run();
        await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'note_added', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Note added to RFQ ${rfq.rfq_number}`).run();
      }
      return Astro2.redirect(`/workspace/rfqs/${rfqId}`);
    }
    if (action === "edit_note") {
      const noteId = form.get("note_id")?.toString();
      const content = form.get("content")?.toString().trim();
      if (noteId && content) {
        await db.prepare("UPDATE notes SET content = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ? AND rfq_id = ?").bind(content, noteId, user.id, rfqId).run();
      }
      return Astro2.redirect(`/workspace/rfqs/${rfqId}`);
    }
    if (action === "delete_note") {
      const noteId = form.get("note_id")?.toString();
      if (noteId) {
        await db.prepare("DELETE FROM notes WHERE id = ? AND user_id = ? AND rfq_id = ?").bind(noteId, user.id, rfqId).run();
      }
      return Astro2.redirect(`/workspace/rfqs/${rfqId}`);
    }
    if (action === "upload_attachment") {
      const file = form.get("file");
      const allowedExts = [".pdf", ".xlsx", ".docx", ".step", ".stp", ".dxf", ".dwg", ".zip"];
      if (file && file.size > 0) {
        const ext = "." + file.name.split(".").pop().toLowerCase();
        if (!allowedExts.includes(ext)) return Astro2.redirect(`/workspace/rfqs/${rfqId}`);
        const attachId = crypto.randomUUID();
        const storageKey = `rfq/${rfqId}/${attachId}-${file.name}`;
        const storage = Astro2.locals.runtime.env.STORAGE;
        await storage.put(storageKey, await file.arrayBuffer(), { httpMetadata: { contentType: file.type || "application/octet-stream" } });
        await db.prepare("INSERT INTO rfq_attachments (id, rfq_id, user_id, file_name, file_size, file_type, storage_key) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(attachId, rfqId, user.id, file.name, file.size, file.type || "application/octet-stream", storageKey).run();
        await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'attachment_uploaded', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Uploaded ${file.name}`).run();
      }
      return Astro2.redirect(`/workspace/rfqs/${rfqId}`);
    }
    if (action === "delete_attachment") {
      const attachId = form.get("attachment_id")?.toString();
      if (attachId) {
        const att = await db.prepare("SELECT file_name, storage_key FROM rfq_attachments WHERE id = ? AND user_id = ?").bind(attachId, user.id).first();
        await db.prepare("DELETE FROM rfq_attachments WHERE id = ? AND user_id = ?").bind(attachId, user.id).run();
        if (att) {
          await Astro2.locals.runtime.env.STORAGE.delete(att.storage_key);
          await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'attachment_deleted', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Deleted ${att.file_name}`).run();
        }
      }
      return Astro2.redirect(`/workspace/rfqs/${rfqId}`);
    }
    if (action === "delete") {
      if (rfq.status !== "new" && rfq.is_draft !== 1) {
        return Astro2.redirect(`/workspace/rfqs/${rfqId}`);
      }
      await db.prepare("DELETE FROM rfqs WHERE id = ? AND user_id = ?").bind(rfqId, user.id).run();
      return Astro2.redirect("/workspace/rfqs");
    }
    if (action === "send_quote") {
      if (!rfq.customer_email) return Astro2.redirect(`/workspace/rfqs/${rfqId}?err=no_email`);
      if (!resendKey) return Astro2.redirect(`/workspace/rfqs/${rfqId}?err=no_key`);
      const html = buildQuoteEmailHtml({
        customerName: rfq.contact_person || rfq.company_name,
        rfqNumber: rfq.rfq_number,
        partName: rfq.part_name,
        quantity: rfq.quantity,
        quantityUnit: rfq.quantity_unit,
        material: rfq.material,
        estimatedValue: rfq.estimated_value,
        currencyCode: rfq.currency_code,
        notes: rfq.notes,
        senderName: user.name,
        senderCompany: user.company
      });
      const result = await sendEmail(resendKey, {
        to: rfq.customer_email,
        subject: `Quotation: ${rfq.rfq_number}${rfq.part_name ? ` \u2014 ${rfq.part_name}` : ""}`,
        html,
        replyTo: user.email
      });
      if (result.success) {
        await db.prepare("UPDATE rfqs SET status = 'quote_sent', updated_at = datetime('now') WHERE id = ? AND user_id = ?").bind(rfqId, user.id).run();
        await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'quote_sent', 'rfq', ?, ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Quote emailed to ${rfq.customer_email}`, JSON.stringify({ email_id: result.id })).run();
        return Astro2.redirect(`/workspace/rfqs/${rfqId}?sent=1`);
      }
      return Astro2.redirect(`/workspace/rfqs/${rfqId}?err=send_failed`);
    }
    if (action === "send_followup") {
      if (!rfq.customer_email) return Astro2.redirect(`/workspace/rfqs/${rfqId}?err=no_email`);
      if (!resendKey) return Astro2.redirect(`/workspace/rfqs/${rfqId}?err=no_key`);
      const daysSince = Math.floor((Date.now() - (/* @__PURE__ */ new Date(rfq.updated_at + "Z")).getTime()) / 864e5);
      const html = buildFollowUpEmailHtml({
        customerName: rfq.contact_person || rfq.company_name,
        rfqNumber: rfq.rfq_number,
        partName: rfq.part_name,
        daysSinceQuote: daysSince || 1,
        senderName: user.name,
        senderCompany: user.company
      });
      const result = await sendEmail(resendKey, {
        to: rfq.customer_email,
        subject: `Follow-up: ${rfq.rfq_number}${rfq.part_name ? ` \u2014 ${rfq.part_name}` : ""}`,
        html,
        replyTo: user.email
      });
      if (result.success) {
        await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'followup_sent', 'rfq', ?, ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Follow-up email sent to ${rfq.customer_email}`, JSON.stringify({ email_id: result.id })).run();
        return Astro2.redirect(`/workspace/rfqs/${rfqId}?sent=followup`);
      }
      return Astro2.redirect(`/workspace/rfqs/${rfqId}?err=send_failed`);
    }
  }
  const customers = await db.prepare("SELECT id, company_name FROM customers WHERE user_id = ? ORDER BY company_name").bind(user.id).all();
  const rfqNotes = await db.prepare("SELECT * FROM notes WHERE rfq_id = ? AND user_id = ? ORDER BY created_at DESC").bind(rfqId, user.id).all();
  const rfqActivity = await db.prepare("SELECT * FROM activity WHERE entity_type = 'rfq' AND entity_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 30").bind(rfqId, user.id).all();
  const attachments = await db.prepare("SELECT * FROM rfq_attachments WHERE rfq_id = ? AND user_id = ? ORDER BY created_at DESC").bind(rfqId, user.id).all();
  const statusColors = {
    new: "bg-blue-500/10 text-blue-400",
    reviewing: "bg-purple-500/10 text-purple-400",
    costing: "bg-amber-500/10 text-amber-400",
    quote_ready: "bg-cyan-500/10 text-cyan-400",
    quote_sent: "bg-indigo-500/10 text-indigo-400",
    won: "bg-success/10 text-success",
    lost: "bg-danger/10 text-danger",
    expired: "bg-surface-elevated text-text-muted"
  };
  const priorityColors = {
    low: "bg-surface-elevated text-text-muted",
    medium: "bg-warning/10 text-warning",
    high: "bg-orange-500/10 text-orange-400",
    critical: "bg-danger/10 text-danger"
  };
  const createdDate = /* @__PURE__ */ new Date(rfq.created_at + "Z");
  const updatedDate = /* @__PURE__ */ new Date(rfq.updated_at + "Z");
  const now = /* @__PURE__ */ new Date();
  const rfqAgeDays = Math.floor((now.getTime() - createdDate.getTime()) / 864e5);
  const today = todayIST();
  let daysRemaining = null;
  let isOverdue$1 = false;
  if (rfq.due_date) {
    const dueDate = rfq.due_date.slice(0, 10);
    const diffMs = (/* @__PURE__ */ new Date(dueDate + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime();
    daysRemaining = Math.round(diffMs / 864e5);
    isOverdue$1 = isOverdue(rfq, today);
  }
  const isWonLost = ["won", "lost"].includes(rfq.status);
  const isQuoteSent = rfq.status === "quote_sent";
  const rfqReceivedDate = rfq.rfq_received_date || "";
  const canDelete = rfq.is_draft === 1 || rfq.status === "new";
  const showSaved = Astro2.url.searchParams.get("saved") === "1";
  const showSent = Astro2.url.searchParams.get("sent");
  const showErr = Astro2.url.searchParams.get("err");
  const canSendQuote = rfq.customer_email && ["quote_ready", "costing", "reviewing"].includes(rfq.status);
  const canSendFollowup = rfq.customer_email && rfq.status === "quote_sent";
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": `RFQ ${rfq.rfq_number}`, "user": user }, { "default": async ($$result2) => renderTemplate(_a || (_a = __template([" ", '<div class="space-y-6" id="rfq-page"> <!-- Success Notification --> ', " ", " ", " ", ' <!-- Header --> <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"> <div> <a href="/workspace/rfqs" class="text-sm text-text-muted hover:text-primary transition-colors">\u2190 RFQs</a> <h1 class="heading-1-workspace mt-1">', '</h1> <div class="flex items-center gap-3 mt-2 flex-wrap"> <span', ">", "</span> <span", ">", '</span> </div> <!-- Metadata Bar --> <div class="flex items-center gap-4 mt-3 text-xs text-text-muted flex-wrap"> <span>Created: ', "</span> <span>Updated: ", " ", "</span> <span>Age: ", " ", "</span> ", ' </div> </div> <div class="flex gap-2 flex-wrap" id="header-actions"> <!-- View mode buttons --> <div id="view-actions" class="flex gap-2"> ', " ", " ", " ", ' </div> <!-- Edit mode buttons (hidden by default) --> <div id="edit-actions" class="hidden flex gap-2"> <button type="submit" form="edit-form" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors" id="btn-save">Save Changes</button> <button type="button" id="btn-cancel" class="px-3 py-2 border border-border text-text-muted rounded-lg text-xs hover:bg-surface-elevated transition-colors">Cancel</button> </div> </div> </div> <!-- Quote Sent Warning Banner --> ', " <!-- Due Date Warning Banners --> ", " ", " ", ' <!-- Content Grid --> <div class="grid lg:grid-cols-3 gap-6"> <!-- Main Content --> <div class="lg:col-span-2 space-y-6"> <!-- RFQ Details Card - View Mode --> <div id="view-details" class="bg-surface-card border border-border rounded-xl p-5 overflow-hidden"> <h2 class="heading-2-workspace mb-4">RFQ Details</h2> <dl class="grid sm:grid-cols-2 gap-4 text-sm min-w-0"> <div class="min-w-0"><dt class="text-text-muted text-xs">Customer</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Customer RFQ Number</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">RFQ Type</dt><dd class="mt-0.5 break-words capitalize">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">RFQ Source</dt><dd class="mt-0.5 break-words capitalize">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Part / Assembly Name</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Quantity</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Due Date</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Priority</dt><dd class="mt-0.5 break-words capitalize">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Status</dt><dd class="mt-0.5 break-words capitalize">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Estimated Value</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Material</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Thickness</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Win Probability</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Follow-Up Date</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Project</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Internal RFQ Number</dt><dd class="mt-0.5 break-words font-mono text-text-muted">', "</dd></div> </dl> ", ' </div> <!-- RFQ Details Card - Edit Mode (hidden by default) --> <form id="edit-form" method="POST" class="hidden bg-surface-card border border-border rounded-xl p-5"> <input type="hidden" name="action" value="update_rfq"> <input type="hidden" name="_reopen" id="reopen-flag" value="0"> <h2 class="heading-2-workspace mb-4">Edit RFQ</h2> <!-- Locked Fields (read-only display) --> <div class="grid sm:grid-cols-2 gap-4 mb-6 p-3 bg-surface-elevated rounded-lg border border-border/50"> <div><span class="text-xs text-text-muted">Internal RFQ Number</span><p class="text-sm font-mono mt-0.5">', '</p></div> <div><span class="text-xs text-text-muted">Created Date</span><p class="text-sm mt-0.5">', '</p></div> </div> <div class="grid sm:grid-cols-2 gap-4 text-sm"> <div> <label class="block text-xs font-medium mb-1.5">Customer</label> <select name="customer_id" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> <option value="">\u2014 Select \u2014</option> ', ' </select> </div> <div> <label class="block text-xs font-medium mb-1.5">Customer RFQ Number</label> <input type="text" name="customer_rfq_number"', ' class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">RFQ Type</label> <select name="rfq_type" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> ', ' </select> </div> <div> <label class="block text-xs font-medium mb-1.5">RFQ Source</label> <select name="rfq_source" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> <option value="">\u2014 Select \u2014</option> ', ' </select> </div> <div> <label class="block text-xs font-medium mb-1.5">Part / Assembly Name</label> <input type="text" name="part_name"', ' class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div class="grid grid-cols-2 gap-2"> <div> <label class="block text-xs font-medium mb-1.5">Quantity</label> <input type="number" name="quantity"', ' min="0" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">Unit</label> <select name="quantity_unit" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> ', ' </select> </div> </div> <div> <label class="block text-xs font-medium mb-1.5">Due Date</label> <input type="date" name="due_date" id="edit_due_date"', ' class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> <p id="err_edit_due_date" class="text-xs text-danger mt-1 hidden"></p> </div> <div> <label class="block text-xs font-medium mb-1.5">Priority</label> <select name="priority" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> ', ' </select> </div> <div> <label class="block text-xs font-medium mb-1.5">Status</label> <select name="status" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> ', ' </select> </div> <div class="grid grid-cols-2 gap-2"> <div> <label class="block text-xs font-medium mb-1.5">Estimated Value</label> <input type="number" name="estimated_value"', ' min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">Currency</label> <select name="currency_code" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> ', ' </select> </div> </div> <div> <label class="block text-xs font-medium mb-1.5">Material</label> <input type="text" name="material"', ' class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">Thickness (mm)</label> <input type="number" name="thickness"', ' min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">Win Probability (%)</label> <input type="number" name="win_probability"', ' min="0" max="100" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">Follow-Up Date</label> <input type="date" name="follow_up_date" id="edit_follow_up_date"', ' class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> <p id="err_edit_follow_up_date" class="text-xs text-danger mt-1 hidden"></p> </div> <div class="sm:col-span-2"> <label class="block text-xs font-medium mb-1.5">Notes</label> <textarea name="notes" rows="3" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors resize-none">', '</textarea> </div> </div> </form> <!-- Notes & Updates Timeline --> <div class="bg-surface-card border border-border rounded-xl"> <div class="p-4 border-b border-border flex items-center justify-between"> <h2 class="heading-2-workspace">Notes & Updates</h2> </div> <div class="p-4 space-y-4"> <!-- Add Note Form --> <form method="POST" class="pb-4 border-b border-border"> <input type="hidden" name="action" value="add_note"> <textarea name="content" rows="2" required placeholder="Add a note..." class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none mb-2"></textarea> <button type="submit" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors">Add Note</button> </form> <!-- Notes Timeline --> ', ' </div> </div> <!-- Attachments --> <div class="bg-surface-card border border-border rounded-xl"> <div class="p-4 border-b border-border flex items-center justify-between"> <h2 class="heading-2-workspace">Attachments (', ')</h2> <button type="button" id="add-attachment-btn" class="px-3 py-1.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors inline-flex items-center gap-1.5"> <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg>\nAdd Attachment\n</button> </div> <div class="p-4 space-y-4"> <!-- Upload area (hidden by default) --> <form method="POST" enctype="multipart/form-data" id="attachment-form" class="hidden"> <input type="hidden" name="action" value="upload_attachment"> <div id="drop-zone" class="border-2 border-dashed border-border rounded-lg p-6 text-center hover:border-primary/50 transition-colors cursor-pointer"> <svg class="w-8 h-8 mx-auto text-text-muted mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg> <p class="text-sm font-medium mb-1">Drag & drop files here</p> <p class="text-xs text-text-muted mb-3">or click to browse</p> <p class="text-xs text-text-muted">PDF, XLSX, DOCX, STEP, STP, DXF, DWG, ZIP</p> <input type="file" name="file" id="file-input" required class="hidden" accept=".pdf,.xlsx,.docx,.step,.stp,.dxf,.dwg,.zip"> </div> <div id="file-preview" class="hidden mt-3 flex items-center justify-between p-3 bg-surface-elevated rounded-lg"> <span id="file-preview-name" class="text-sm truncate"></span> <div class="flex items-center gap-2 shrink-0"> <button type="button" id="file-clear" class="text-xs text-text-muted hover:text-danger">Remove</button> <button type="submit" class="px-3 py-1.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors">Upload</button> </div> </div> </form> ', " </div> </div> ", ' </div> <!-- Sidebar --> <div class="space-y-6"> <!-- Customer Info --> <div class="bg-surface-card border border-border rounded-xl p-5 overflow-hidden"> <h2 class="heading-2-workspace mb-3">Customer</h2> ', ' </div> <!-- Activity Audit Trail --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h2 class="heading-2-workspace mb-3">Activity Trail</h2> ', " </div> </div> </div> </div> <script>(function(){", "\n    // Edit Mode Toggle\n    const viewDetails = document.getElementById('view-details');\n    const editForm = document.getElementById('edit-form');\n    const viewActions = document.getElementById('view-actions');\n    const editActions = document.getElementById('edit-actions');\n    const btnEdit = document.getElementById('btn-edit');\n    const btnReopen = document.getElementById('btn-reopen');\n    const btnCancel = document.getElementById('btn-cancel');\n    const quoteBanner = document.getElementById('quote-sent-banner');\n    const reopenFlag = document.getElementById('reopen-flag');\n\n    let isDirty = false;\n\n    function enterEditMode() {\n      viewDetails?.classList.add('hidden');\n      editForm?.classList.remove('hidden');\n      viewActions?.classList.add('hidden');\n      editActions?.classList.remove('hidden');\n      if (isQuoteSent && quoteBanner) quoteBanner.classList.remove('hidden');\n      isDirty = false;\n    }\n\n    function exitEditMode() {\n      viewDetails?.classList.remove('hidden');\n      editForm?.classList.add('hidden');\n      viewActions?.classList.remove('hidden');\n      editActions?.classList.add('hidden');\n      if (quoteBanner) quoteBanner.classList.add('hidden');\n      isDirty = false;\n    }\n\n    btnEdit?.addEventListener('click', enterEditMode);\n    btnReopen?.addEventListener('click', () => {\n      if (reopenFlag) reopenFlag.value = '1';\n      enterEditMode();\n    });\n    btnCancel?.addEventListener('click', () => {\n      if (isDirty && !confirm('You have unsaved changes. Discard?')) return;\n      exitEditMode();\n    });\n\n    // Track form changes for unsaved protection\n    editForm?.addEventListener('input', () => { isDirty = true; });\n    editForm?.addEventListener('change', () => { isDirty = true; });\n\n    // Unsaved changes protection\n    window.addEventListener('beforeunload', (e) => {\n      if (isDirty) {\n        e.preventDefault();\n        e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';\n      }\n    });\n\n    // Clear dirty flag on form submit\n    editForm?.addEventListener('submit', () => { isDirty = false; });\n\n    // Notes edit/cancel\n    document.querySelectorAll('.note-edit-btn').forEach(btn => {\n      btn.addEventListener('click', () => {\n        const container = btn.closest('[data-note-id]');\n        container?.querySelector('.note-view')?.classList.add('hidden');\n        container?.querySelector('.note-edit-form')?.classList.remove('hidden');\n      });\n    });\n    document.querySelectorAll('.note-cancel-btn').forEach(btn => {\n      btn.addEventListener('click', () => {\n        const container = btn.closest('[data-note-id]');\n        container?.querySelector('.note-view')?.classList.remove('hidden');\n        container?.querySelector('.note-edit-form')?.classList.add('hidden');\n      });\n    });\n\n    // Auto-dismiss save toast\n    const toast = document.getElementById('save-toast');\n    if (toast) {\n      setTimeout(() => { toast.style.opacity = '0'; toast.style.transition = 'opacity 0.3s'; }, 3000);\n      setTimeout(() => toast.remove(), 3300);\n      // Clean URL\n      history.replaceState(null, '', window.location.pathname);\n    }\n\n    // Loading state on save\n    const btnSave = document.getElementById('btn-save');\n    editForm?.addEventListener('submit', (e) => {\n      // Timeline validation\n      const dueInput = document.getElementById('edit_due_date');\n      const followInput = document.getElementById('edit_follow_up_date');\n      const errDue = document.getElementById('err_edit_due_date');\n      const errFollow = document.getElementById('err_edit_follow_up_date');\n      let valid = true;\n\n      if (errDue) { errDue.textContent = ''; errDue.classList.add('hidden'); dueInput?.classList.remove('border-danger'); dueInput?.classList.add('border-border'); }\n      if (errFollow) { errFollow.textContent = ''; errFollow.classList.add('hidden'); followInput?.classList.remove('border-danger'); followInput?.classList.add('border-border'); }\n\n      const dueVal = dueInput?.value || '';\n      const followVal = followInput?.value || '';\n\n      if (rfqReceivedDate) {\n        if (dueVal && dueVal < rfqReceivedDate) {\n          errDue.textContent = 'Due Date cannot be before RFQ Received Date.'; errDue.classList.remove('hidden'); dueInput.classList.add('border-danger'); dueInput.classList.remove('border-border'); valid = false;\n        }\n        if (followVal && followVal < rfqReceivedDate) {\n          errFollow.textContent = 'Next Follow-Up Date cannot be before RFQ Received Date.'; errFollow.classList.remove('hidden'); followInput.classList.add('border-danger'); followInput.classList.remove('border-border'); valid = false;\n        }\n      }\n      if (followVal && dueVal && followVal > dueVal) {\n        errFollow.textContent = 'Next Follow-Up Date cannot be after Due Date.'; errFollow.classList.remove('hidden'); followInput.classList.add('border-danger'); followInput.classList.remove('border-border'); valid = false;\n      }\n\n      if (!valid) { e.preventDefault(); return; }\n\n      if (btnSave) {\n        btnSave.textContent = 'Saving...';\n        btnSave.setAttribute('disabled', 'true');\n        btnSave.classList.add('opacity-60');\n      }\n    });\n  })();<\/script> "])), maybeRenderHead(), showSaved && renderTemplate`<div id="save-toast" class="fixed top-4 right-4 z-50 px-4 py-3 bg-success/10 border border-success/30 text-success rounded-lg text-sm font-medium shadow-lg animate-fade-in">
✓ RFQ updated successfully.
</div>`, showSent === "1" && renderTemplate`<div id="save-toast" class="fixed top-4 right-4 z-50 px-4 py-3 bg-success/10 border border-success/30 text-success rounded-lg text-sm font-medium shadow-lg animate-fade-in">
✓ Quote emailed to customer successfully.
</div>`, showSent === "followup" && renderTemplate`<div id="save-toast" class="fixed top-4 right-4 z-50 px-4 py-3 bg-success/10 border border-success/30 text-success rounded-lg text-sm font-medium shadow-lg animate-fade-in">
✓ Follow-up email sent successfully.
</div>`, showErr && renderTemplate`<div id="save-toast" class="fixed top-4 right-4 z-50 px-4 py-3 bg-danger/10 border border-danger/30 text-danger rounded-lg text-sm font-medium shadow-lg animate-fade-in"> ${showErr === "no_email" ? "\u2717 Customer has no email address." : showErr === "no_key" ? "\u2717 Email service not configured." : "\u2717 Failed to send email. Please try again."} </div>`, rfq.rfq_number, addAttribute(["text-xs px-2 py-0.5 rounded-full capitalize", statusColors[rfq.status] || ""], "class:list"), rfq.status.replace("_", " "), addAttribute(["text-xs px-2 py-0.5 rounded-full capitalize", priorityColors[rfq.priority] || ""], "class:list"), rfq.priority, createdDate.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }), updatedDate.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }), updatedDate.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }), rfqAgeDays, rfqAgeDays === 1 ? "Day" : "Days", daysRemaining !== null && renderTemplate`<span${addAttribute([isOverdue$1 ? "text-danger font-medium" : daysRemaining <= 3 ? "text-warning" : ""], "class:list")}> ${isOverdue$1 ? `Overdue by ${Math.abs(daysRemaining)} Days` : `${daysRemaining} Days Left`} </span>`, canSendQuote && renderTemplate`<form method="POST" onsubmit="return confirm('Send quotation email to the customer?')"> <input type="hidden" name="action" value="send_quote"> <button type="submit" class="px-3 py-2 bg-success hover:bg-success/90 text-white rounded-lg text-xs font-medium transition-colors">📧 Send Quote</button> </form>`, canSendFollowup && renderTemplate`<form method="POST" onsubmit="return confirm('Send follow-up email to the customer?')"> <input type="hidden" name="action" value="send_followup"> <button type="submit" class="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium transition-colors">📧 Follow Up</button> </form>`, isWonLost ? renderTemplate`<button type="button" id="btn-reopen" class="px-3 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors">Reopen RFQ</button>` : renderTemplate`<button type="button" id="btn-edit" class="px-3 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors">Edit RFQ</button>`, canDelete && renderTemplate`<form method="POST" onsubmit="return confirm('Delete this RFQ?')"> <input type="hidden" name="action" value="delete"> <button type="submit" class="px-3 py-2 border border-danger/30 text-danger rounded-lg text-xs hover:bg-danger/10 transition-colors">Delete</button> </form>`, isQuoteSent && renderTemplate`<div id="quote-sent-banner" class="hidden p-3 bg-warning/10 border border-warning/30 rounded-lg text-sm text-warning">
⚠️ Quotation has already been sent. Changes may impact submitted pricing.
</div>`, isOverdue$1 && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger font-medium">
🚨 This RFQ is overdue by ${Math.abs(daysRemaining)} day${Math.abs(daysRemaining) !== 1 ? "s" : ""}.
</div>`, daysRemaining === 0 && !isOverdue$1 && renderTemplate`<div class="p-3 bg-warning/10 border border-warning/30 rounded-lg text-sm text-warning font-medium">
⚠️ This RFQ is due today.
</div>`, daysRemaining === 1 && renderTemplate`<div class="p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg text-sm text-blue-400 font-medium">
📅 This RFQ is due tomorrow.
</div>`, rfq.company_name || "\u2014", rfq.customer_rfq_number || "\u2014", rfq.rfq_type?.replace("_", " ") || "\u2014", rfq.rfq_source || "\u2014", rfq.part_name || "\u2014", rfq.quantity ? `${rfq.quantity.toLocaleString()} ${rfq.quantity_unit || "pieces"}` : "\u2014", rfq.due_date ? new Date(rfq.due_date).toLocaleDateString("en-IN") : "\u2014", rfq.priority, rfq.status.replace("_", " "), rfq.estimated_value ? formatCurrency(Number(rfq.estimated_value), rfq.currency_code || "INR") : "\u2014", rfq.material || "\u2014", rfq.thickness ? `${rfq.thickness} mm` : "\u2014", rfq.win_probability != null ? `${rfq.win_probability}%` : "\u2014", rfq.follow_up_date ? new Date(rfq.follow_up_date).toLocaleDateString("en-IN") : "\u2014", rfq.project_name ? renderTemplate`<a${addAttribute(`/workspace/projects/${rfq.project_id}`, "href")} class="text-primary hover:underline">${rfq.project_name}</a>` : "\u2014", rfq.rfq_number, rfq.notes && renderTemplate`<div class="mt-4 pt-4 border-t border-border"> <dt class="text-text-muted text-xs mb-1">Notes</dt> <p class="text-sm whitespace-pre-wrap">${rfq.notes}</p> </div>`, rfq.rfq_number, createdDate.toLocaleDateString("en-IN"), customers.results.map((c) => renderTemplate`<option${addAttribute(c.id, "value")}${addAttribute(rfq.customer_id === c.id, "selected")}>${c.company_name}</option>`), addAttribute(rfq.customer_rfq_number || "", "value"), ["single_part", "assembly", "multi_part", "prototype", "repeat_order"].map((t) => renderTemplate`<option${addAttribute(t, "value")}${addAttribute(rfq.rfq_type === t, "selected")}>${t.replace(/_/g, " ")}</option>`), ["email", "phone", "walk_in", "website", "referral", "tender", "repeat"].map((s) => renderTemplate`<option${addAttribute(s, "value")}${addAttribute(rfq.rfq_source === s, "selected")}>${s.replace(/_/g, " ")}</option>`), addAttribute(rfq.part_name || "", "value"), addAttribute(rfq.quantity || "", "value"), ["pieces", "kg", "tons", "meters", "sets", "lots"].map((u) => renderTemplate`<option${addAttribute(u, "value")}${addAttribute(rfq.quantity_unit === u, "selected")}>${u}</option>`), addAttribute(rfq.due_date || "", "value"), ["low", "medium", "high", "critical"].map((p) => renderTemplate`<option${addAttribute(p, "value")}${addAttribute(rfq.priority === p, "selected")}>${p}</option>`), ["new", "reviewing", "costing", "quote_ready", "quote_sent", "won", "lost", "expired"].map((s) => renderTemplate`<option${addAttribute(s, "value")}${addAttribute(rfq.status === s, "selected")}>${s.replace("_", " ")}</option>`), addAttribute(rfq.estimated_value || "", "value"), ["INR", "USD", "EUR", "GBP", "AED", "SAR", "AUD", "CAD", "JPY"].map((c) => renderTemplate`<option${addAttribute(c, "value")}${addAttribute(rfq.currency_code === c, "selected")}>${c}</option>`), addAttribute(rfq.material || "", "value"), addAttribute(rfq.thickness || "", "value"), addAttribute(rfq.win_probability ?? "", "value"), addAttribute(rfq.follow_up_date || "", "value"), rfq.notes || "", rfqNotes.results.length === 0 ? renderTemplate`<p class="text-sm text-text-muted py-2">No notes yet.</p>` : renderTemplate`<div class="space-y-3"> ${rfqNotes.results.map((n) => renderTemplate`<div class="group p-3 bg-surface-elevated rounded-lg relative"${addAttribute(n.id, "data-note-id")}> <div class="note-view"> <p class="text-sm whitespace-pre-wrap pr-16">${n.content}</p> <div class="flex items-center justify-between mt-2"> <p class="text-xs text-text-muted"> ${user.name} · ${(/* @__PURE__ */ new Date(n.created_at + "Z")).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} ${(/* @__PURE__ */ new Date(n.created_at + "Z")).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })} ${n.updated_at !== n.created_at && renderTemplate`<span class="italic"> (edited)</span>`} </p> <div class="hidden group-hover:flex gap-1"> <button type="button" class="note-edit-btn text-xs text-primary hover:underline">Edit</button> <form method="POST" class="inline" onsubmit="return confirm('Delete this note?')"> <input type="hidden" name="action" value="delete_note"> <input type="hidden" name="note_id"${addAttribute(n.id, "value")}> <button type="submit" class="text-xs text-danger hover:underline ml-2">Delete</button> </form> </div> </div> </div> <form method="POST" class="note-edit-form hidden"> <input type="hidden" name="action" value="edit_note"> <input type="hidden" name="note_id"${addAttribute(n.id, "value")}> <textarea name="content" rows="2" class="w-full px-3 py-2 bg-surface-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors resize-none mb-2">${n.content}</textarea> <div class="flex gap-2"> <button type="submit" class="px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium">Save</button> <button type="button" class="note-cancel-btn px-3 py-1.5 border border-border rounded-lg text-xs text-text-muted">Cancel</button> </div> </form> </div>`)} </div>`, attachments.results.length, attachments.results.length === 0 ? renderTemplate`<p class="text-sm text-text-muted">No attachments uploaded yet.</p>` : renderTemplate`<div class="space-y-2"> ${attachments.results.map((a) => renderTemplate`<div class="flex items-center justify-between p-3 bg-surface-elevated rounded-lg group"> <div class="min-w-0"> <p class="text-sm font-medium truncate">${a.file_name}</p> <p class="text-xs text-text-muted">${a.file_size < 1024 * 1024 ? `${(a.file_size / 1024).toFixed(1)} KB` : `${(a.file_size / (1024 * 1024)).toFixed(1)} MB`} · ${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleDateString("en-IN")}</p> </div> <div class="flex items-center gap-2 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"> <a${addAttribute(`/workspace/rfqs/${rfqId}/attachments/${a.id}?preview=1`, "href")} class="text-xs text-primary hover:underline">Preview</a> <a${addAttribute(`/workspace/rfqs/${rfqId}/attachments/${a.id}?download=1`, "href")} class="text-xs text-primary hover:underline">Download</a> <form method="POST" onsubmit="return confirm('Delete this attachment?')"> <input type="hidden" name="action" value="delete_attachment"> <input type="hidden" name="attachment_id"${addAttribute(a.id, "value")}> <button type="submit" class="text-xs text-danger hover:underline">Delete</button> </form> </div> </div>`)} </div>`, renderScript($$result2, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/index.astro?astro&type=script&index=0&lang.ts"), rfq.company_name ? renderTemplate`<div class="text-sm space-y-1 min-w-0"> <p class="font-medium break-words">${rfq.company_name}</p> ${rfq.contact_person && renderTemplate`<p class="text-text-muted break-words">${rfq.contact_person}</p>`} ${rfq.customer_email && renderTemplate`<p class="text-text-muted break-words">${rfq.customer_email}</p>`} ${rfq.phone && renderTemplate`<p class="text-text-muted break-words">${rfq.phone}</p>`} </div>` : renderTemplate`<p class="text-sm text-text-muted">No customer linked.</p>`, rfqActivity.results.length === 0 ? renderTemplate`<p class="text-sm text-text-muted">No activity yet.</p>` : renderTemplate`<div class="space-y-3 max-h-96 overflow-y-auto"> ${rfqActivity.results.map((a) => renderTemplate`<div class="flex gap-3 text-xs"> <div class="flex flex-col items-center"> <div${addAttribute(["w-2 h-2 rounded-full shrink-0 mt-1", a.type === "field_changed" ? "bg-warning" : a.type === "note_added" ? "bg-cyan-400" : a.type === "attachment_uploaded" || a.type === "attachment_deleted" ? "bg-purple-400" : "bg-primary"], "class:list")}></div> <div class="w-px h-full bg-border mt-1"></div> </div> <div class="pb-3"> <p class="text-text leading-relaxed">${a.description}</p> <p class="text-text-muted mt-0.5">${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} ${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })}</p> </div> </div>`)} </div>`, defineScriptVars({ isWonLost, isQuoteSent, rfqReceivedDate })) })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/index.astro";
const $$url = "/workspace/rfqs/[id]/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
