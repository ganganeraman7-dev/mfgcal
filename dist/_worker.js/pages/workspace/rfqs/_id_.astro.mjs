globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, d as renderComponent, r as renderTemplate, h as defineScriptVars, b as addAttribute, e as renderScript, F as Fragment, m as maybeRenderHead } from '../../../chunks/astro/server_BaikB3hC.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_BOv69cEc.mjs';
import { s as sendEmail, a as buildQuoteEmailHtml, c as buildFollowUpEmailHtml } from '../../../chunks/email_C11lvzjh.mjs';
import { t as todayIST, i as isOverdue } from '../../../chunks/rfq-filters_f7-Ug8KD.mjs';
import { f as formatCurrency } from '../../../chunks/currency_Bu2grnLS.mjs';
import { computeCompletion, canTransitionToQuoteReady, getCategoryLabel, STATUS_LABELS } from '../../../chunks/costing-workflow_D5RpOwL_.mjs';
import { l as logAudit, g as getClientIp } from '../../../chunks/audit_Da4RSEQ0.mjs';
export { renderers } from '../../../renderers.mjs';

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
  const can = Astro2.locals.can;
  if (!can("rfqs", "view")) return Astro2.redirect("/workspace/403");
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
      if (rfq.status === "costing" && fields.status === "quote_ready") {
        const catResult = await db.prepare("SELECT * FROM rfq_review_categories WHERE rfq_id = ?").bind(rfqId).all();
        const actsByCategory = {};
        for (const c of catResult.results) {
          const acts = await db.prepare("SELECT * FROM rfq_review_activities WHERE review_category_id = ?").bind(c.id).all();
          actsByCategory[c.id] = acts.results;
        }
        const { validateCostingToQuoteReady } = await import('../../../chunks/costing-workflow_D5RpOwL_.mjs');
        const check = validateCostingToQuoteReady(catResult.results, actsByCategory);
        if (!check.allowed) {
          return Astro2.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent(check.message)}`);
        }
      }
      if (rfq.status === "quote_ready" && fields.status === "quote_sent") {
        return Astro2.redirect(`/workspace/rfqs/${rfqId}?fill_commercial=1#commercial-quotation`);
      }
      await db.prepare(`UPDATE rfqs SET customer_id=?, customer_rfq_number=?, rfq_type=?, rfq_source=?, part_name=?, quantity=?, quantity_unit=?, due_date=?, priority=?, status=?, estimated_value=?, currency_code=?, material=?, thickness=?, win_probability=?, follow_up_date=?, notes=?, updated_at=datetime('now') WHERE id=? AND user_id=?`).bind(fields.customer_id, fields.customer_rfq_number, fields.rfq_type, fields.rfq_source, fields.part_name, fields.quantity, fields.quantity_unit, fields.due_date, fields.priority, fields.status, fields.estimated_value, fields.currency_code, fields.material, fields.thickness, fields.win_probability, fields.follow_up_date, fields.notes, rfqId, user.id).run();
      for (const desc of changes) {
        await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'field_changed', 'rfq', ?, ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, desc, JSON.stringify({ rfq_number: rfq.rfq_number })).run();
      }
      if (changes.length > 0) {
        const statusChanged = fields.status !== rfq.status;
        await logAudit(db, { userId: user.id, userEmail: user.email, action: statusChanged ? "rfq.status_changed" : "rfq.updated", entityType: "rfq", entityId: rfqId, oldValue: statusChanged ? { status: rfq.status } : void 0, newValue: statusChanged ? { status: fields.status } : { changes: changes.slice(0, 5) }, ipAddress: getClientIp(Astro2.request) });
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
    if (action === "advance_status") {
      const newStatus = form.get("new_status")?.toString();
      if (newStatus) {
        const { canTransition } = await import('../../../chunks/rfq-pipeline_3QP5oX7Z.mjs');
        if (!canTransition(rfq.status, newStatus)) {
          return Astro2.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("Invalid status transition.")}`);
        }
        if (rfq.status === "quote_ready" && newStatus === "quote_sent") {
          return Astro2.redirect(`/workspace/rfqs/${rfqId}?fill_commercial=1#commercial-quotation`);
        }
        await db.prepare("UPDATE rfqs SET status = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?").bind(newStatus, rfqId, user.id).run();
        await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'status_changed', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Status changed: ${rfq.status.replace("_", " ")} \u2192 ${newStatus.replace("_", " ")}`).run();
        await logAudit(db, { userId: user.id, userEmail: user.email, action: "rfq.status_changed", entityType: "rfq", entityId: rfqId, oldValue: { status: rfq.status }, newValue: { status: newStatus }, ipAddress: getClientIp(Astro2.request) });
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
        await logAudit(db, { userId: user.id, userEmail: user.email, action: "file.uploaded", entityType: "file", entityId: attachId, newValue: { file_name: file.name, rfq_id: rfqId }, ipAddress: getClientIp(Astro2.request) });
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
    if (action === "send_quote") {
      if (!rfq.customer_email) return Astro2.redirect(`/workspace/rfqs/${rfqId}?err=no_email`);
      if (!resendKey) return Astro2.redirect(`/workspace/rfqs/${rfqId}?err=no_key`);
      if (!rfq.quoted_price || !rfq.total_quote_value || !rfq.quotation_reference) {
        return Astro2.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("Cannot send quote email. Complete all required Commercial & Quotation fields first.")}`);
      }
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
    if (action === "init_costing_reviews") {
      const templateId = form.get("template_id")?.toString();
      let categories = [];
      if (templateId) {
        const tmpl = await db.prepare("SELECT id FROM costing_templates WHERE id = ? AND user_id = ?").bind(templateId, user.id).first();
        if (tmpl) {
          const tCats = await db.prepare("SELECT * FROM costing_template_categories WHERE template_id = ? ORDER BY sort_order").bind(templateId).all();
          for (const tc of tCats.results) {
            const tActs = await db.prepare("SELECT name FROM costing_template_activities WHERE template_category_id = ? ORDER BY sort_order").bind(tc.id).all();
            categories.push({ key: tc.category_key, isRequired: tc.is_required, sort: tc.sort_order, dept: tc.responsible_department, activities: tActs.results.map((a) => a.name) });
          }
        }
      }
      if (categories.length === 0) {
        const { REVIEW_CATEGORIES: RC, getSubActivities, MANDATORY_FOR_QUOTE_READY: MFQ } = await import('../../../chunks/costing-workflow_D5RpOwL_.mjs');
        const subActs = getSubActivities(rfq.manufacturing_process);
        categories = RC.map((c) => ({ key: c.key, isRequired: MFQ.includes(c.key) ? 1 : 0, sort: c.sort, dept: null, activities: subActs[c.key] || [] }));
      }
      await db.prepare("DELETE FROM rfq_review_categories WHERE rfq_id = ?").bind(rfqId).run();
      for (const cat of categories) {
        const catId = crypto.randomUUID();
        await db.prepare("INSERT INTO rfq_review_categories (id, rfq_id, category_key, status, is_required, sort_order, assigned_department) VALUES (?, ?, ?, 'not_started', ?, ?, ?)").bind(catId, rfqId, cat.key, cat.isRequired, cat.sort, cat.dept).run();
        for (let i = 0; i < cat.activities.length; i++) {
          await db.prepare("INSERT INTO rfq_review_activities (id, review_category_id, name, status, sort_order) VALUES (?, ?, ?, 'not_started', ?)").bind(crypto.randomUUID(), catId, cat.activities[i], i).run();
        }
      }
      return Astro2.redirect(`/workspace/rfqs/${rfqId}?reviews_init=1#costing-dashboard`);
    }
    if (action === "update_review_status") {
      const categoryId = form.get("category_id")?.toString();
      const newStatus = form.get("new_status")?.toString();
      if (categoryId && newStatus) {
        const catOwnership = await db.prepare("SELECT id FROM rfq_review_categories WHERE id = ? AND rfq_id = ?").bind(categoryId, rfqId).first();
        if (!catOwnership) return Astro2.redirect(`/workspace/rfqs/${rfqId}`);
        const actCount = await db.prepare("SELECT COUNT(*) as c FROM rfq_review_activities WHERE review_category_id = ?").bind(categoryId).first();
        if (actCount && actCount.c === 0) {
          const completedDate = newStatus === "completed" ? todayIST() : null;
          await db.prepare("UPDATE rfq_review_categories SET status = ?, completed_date = ?, updated_at = datetime('now') WHERE id = ? AND rfq_id = ?").bind(newStatus, completedDate, categoryId, rfqId).run();
          if (newStatus === "completed") {
            await logAudit(db, { userId: user.id, userEmail: user.email, action: "costing.approved", entityType: "rfq", entityId: rfqId, newValue: { category_id: categoryId, status: newStatus }, ipAddress: getClientIp(Astro2.request) });
          }
          if (rfq.status === "costing") {
            const allCats = await db.prepare("SELECT * FROM rfq_review_categories WHERE rfq_id = ?").bind(rfqId).all();
            const actsByCategory = {};
            for (const c of allCats.results) {
              const acts = await db.prepare("SELECT * FROM rfq_review_activities WHERE review_category_id = ?").bind(c.id).all();
              actsByCategory[c.id] = acts.results;
            }
            const { canTransitionToQuoteReady: checkReady } = await import('../../../chunks/costing-workflow_D5RpOwL_.mjs');
            const check = checkReady(allCats.results, actsByCategory);
            if (check.allowed) {
              await db.prepare("UPDATE rfqs SET status = 'quote_ready', updated_at = datetime('now') WHERE id = ?").bind(rfqId).run();
              await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'status_changed', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, "RFQ automatically moved from Costing to Quote Ready after completion of all mandatory reviews and approvals.").run();
              await db.prepare("INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link) VALUES (?, ?, ?, 'quote_ready', 'RFQ Quote Ready', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `${rfq.rfq_number} is now Quote Ready \u2014 all mandatory reviews completed.`, `/workspace/rfqs/${rfqId}`).run();
            }
          }
        }
      }
      return Astro2.redirect(`/workspace/rfqs/${rfqId}`);
    }
    if (action === "management_approval") {
      const categoryId = form.get("category_id")?.toString();
      const decision = form.get("decision")?.toString();
      const remarks = form.get("remarks")?.toString().trim() || null;
      if (categoryId && decision) {
        const catOwnership = await db.prepare("SELECT id FROM rfq_review_categories WHERE id = ? AND rfq_id = ?").bind(categoryId, rfqId).first();
        if (!catOwnership) return Astro2.redirect(`/workspace/rfqs/${rfqId}`);
        const statusMap = { approve: "completed", reject: "rejected", rework: "rework_required" };
        const newStatus = statusMap[decision] || "not_started";
        const completedDate = newStatus === "completed" ? todayIST() : null;
        await db.prepare("UPDATE rfq_review_categories SET status = ?, completed_date = ?, remarks = ?, updated_at = datetime('now') WHERE id = ? AND rfq_id = ?").bind(newStatus, completedDate, remarks, categoryId, rfqId).run();
        await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'management_approval', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Management Approval status changed to ${newStatus === "completed" ? "Approved" : newStatus === "rejected" ? "Rejected" : "Rework Required"} by ${user.name}${remarks ? ": " + remarks : ""}`).run();
        await logAudit(db, { userId: user.id, userEmail: user.email, action: "management.approved", entityType: "rfq", entityId: rfqId, newValue: { decision, remarks }, ipAddress: getClientIp(Astro2.request) });
        if (rfq.status === "costing") {
          const allCats = await db.prepare("SELECT * FROM rfq_review_categories WHERE rfq_id = ?").bind(rfqId).all();
          const actsByCategory = {};
          for (const c of allCats.results) {
            const acts = await db.prepare("SELECT * FROM rfq_review_activities WHERE review_category_id = ?").bind(c.id).all();
            actsByCategory[c.id] = acts.results;
          }
          const { canTransitionToQuoteReady: checkReady } = await import('../../../chunks/costing-workflow_D5RpOwL_.mjs');
          const check = checkReady(allCats.results, actsByCategory);
          if (check.allowed) {
            await db.prepare("UPDATE rfqs SET status = 'quote_ready', updated_at = datetime('now') WHERE id = ?").bind(rfqId).run();
            await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'status_changed', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, "RFQ automatically moved from Costing to Quote Ready after completion of all mandatory reviews and approvals.").run();
            await db.prepare("INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link) VALUES (?, ?, ?, 'quote_ready', 'RFQ Quote Ready', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `${rfq.rfq_number} is now Quote Ready \u2014 all mandatory reviews completed.`, `/workspace/rfqs/${rfqId}`).run();
          }
        }
      }
      return Astro2.redirect(`/workspace/rfqs/${rfqId}`);
    }
    if (action === "update_activity_status") {
      const activityId = form.get("activity_id")?.toString();
      const newStatus = form.get("new_status")?.toString();
      if (activityId && newStatus) {
        const actOwnership = await db.prepare(
          "SELECT a.id, a.review_category_id FROM rfq_review_activities a JOIN rfq_review_categories c ON a.review_category_id = c.id WHERE a.id = ? AND c.rfq_id = ?"
        ).bind(activityId, rfqId).first();
        if (!actOwnership) return Astro2.redirect(`/workspace/rfqs/${rfqId}`);
        const completedDate = newStatus === "completed" ? todayIST() : null;
        await db.prepare("UPDATE rfq_review_activities SET status = ?, completed_date = ?, updated_at = datetime('now') WHERE id = ?").bind(newStatus, completedDate, activityId).run();
        const act = actOwnership;
        if (act) {
          const { calculateCategoryStatus } = await import('../../../chunks/costing-workflow_D5RpOwL_.mjs');
          const siblings = await db.prepare("SELECT * FROM rfq_review_activities WHERE review_category_id = ?").bind(act.review_category_id).all();
          const derivedStatus = calculateCategoryStatus(siblings.results);
          const catCompleted = derivedStatus === "completed" ? todayIST() : null;
          await db.prepare("UPDATE rfq_review_categories SET status = ?, completed_date = ?, updated_at = datetime('now') WHERE id = ? AND rfq_id = ?").bind(derivedStatus, catCompleted, act.review_category_id, rfqId).run();
          if (rfq.status === "costing") {
            const allCats = await db.prepare("SELECT * FROM rfq_review_categories WHERE rfq_id = ?").bind(rfqId).all();
            const actsByCategory = {};
            for (const c of allCats.results) {
              const acts = await db.prepare("SELECT * FROM rfq_review_activities WHERE review_category_id = ?").bind(c.id).all();
              actsByCategory[c.id] = acts.results;
            }
            const { canTransitionToQuoteReady: checkReady } = await import('../../../chunks/costing-workflow_D5RpOwL_.mjs');
            const check = checkReady(allCats.results, actsByCategory);
            if (check.allowed) {
              await db.prepare("UPDATE rfqs SET status = 'quote_ready', updated_at = datetime('now') WHERE id = ?").bind(rfqId).run();
              await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'status_changed', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, "RFQ automatically moved from Costing to Quote Ready after completion of all mandatory reviews and approvals.").run();
              await db.prepare("INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link) VALUES (?, ?, ?, 'quote_ready', 'RFQ Quote Ready', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `${rfq.rfq_number} is now Quote Ready \u2014 all mandatory reviews completed.`, `/workspace/rfqs/${rfqId}`).run();
            }
          }
        }
      }
      return Astro2.redirect(`/workspace/rfqs/${rfqId}`);
    }
    if (action === "update_commercial") {
      const quoted_price = parseFloat(form.get("quoted_price")?.toString() || "0") || null;
      const total_quote_value = parseFloat(form.get("total_quote_value")?.toString() || "0") || null;
      const quotation_reference = form.get("quotation_reference")?.toString().trim() || null;
      const customer_submission_date = form.get("customer_submission_date")?.toString() || null;
      const win_probability = parseInt(form.get("win_probability")?.toString() || "") || null;
      const expected_award_date = form.get("expected_award_date")?.toString() || null;
      const commercial_remarks = form.get("commercial_remarks")?.toString().trim() || null;
      const press_tool_cost = parseFloat(form.get("press_tool_cost")?.toString() || "0") || null;
      const prototype_cost = parseFloat(form.get("prototype_cost")?.toString() || "0") || null;
      const development_cost = parseFloat(form.get("development_cost")?.toString() || "0") || null;
      const mold_cost = parseFloat(form.get("mold_cost")?.toString() || "0") || null;
      const hot_runner_cost = parseFloat(form.get("hot_runner_cost")?.toString() || "0") || null;
      const prototype_mold_cost = parseFloat(form.get("prototype_mold_cost")?.toString() || "0") || null;
      const fixture_cost = parseFloat(form.get("fixture_cost")?.toString() || "0") || null;
      const cnc_programming_cost = parseFloat(form.get("cnc_programming_cost")?.toString() || "0") || null;
      const jig_fixture_cost = parseFloat(form.get("jig_fixture_cost")?.toString() || "0") || null;
      try {
        await db.prepare(`UPDATE rfqs SET quoted_price=?, total_quote_value=?, quotation_reference=?, customer_submission_date=?, win_probability=?, expected_award_date=?, commercial_remarks=?, press_tool_cost=?, prototype_cost=?, development_cost=?, mold_cost=?, hot_runner_cost=?, prototype_mold_cost=?, fixture_cost=?, cnc_programming_cost=?, jig_fixture_cost=?, updated_at=datetime('now') WHERE id=? AND user_id=?`).bind(quoted_price, total_quote_value, quotation_reference, customer_submission_date, win_probability, expected_award_date, commercial_remarks, press_tool_cost, prototype_cost, development_cost, mold_cost, hot_runner_cost, prototype_mold_cost, fixture_cost, cnc_programming_cost, jig_fixture_cost, rfqId, user.id).run();
      } catch (_) {
        try {
          await db.prepare(`UPDATE rfqs SET quoted_price=?, win_probability=?, expected_award_date=?, commercial_remarks=?, updated_at=datetime('now') WHERE id=? AND user_id=?`).bind(quoted_price, win_probability, expected_award_date, commercial_remarks, rfqId, user.id).run();
        } catch (_2) {
          await db.prepare(`UPDATE rfqs SET win_probability=?, expected_award_date=?, updated_at=datetime('now') WHERE id=? AND user_id=?`).bind(win_probability, expected_award_date, rfqId, user.id).run();
        }
      }
      const pdfFile = form.get("quotation_pdf");
      if (pdfFile && pdfFile.size > 0) {
        const bucket = Astro2.locals.runtime?.env?.ATTACHMENTS;
        if (bucket) {
          const storageKey = `rfqs/${rfqId}/quotation/${pdfFile.name}`;
          await bucket.put(storageKey, await pdfFile.arrayBuffer(), { httpMetadata: { contentType: pdfFile.type } });
          const prev = await db.prepare("SELECT id FROM rfq_attachments WHERE rfq_id = ? AND user_id = ? AND category = 'quotation'").bind(rfqId, user.id).first();
          if (prev) {
            await db.prepare("DELETE FROM rfq_attachments WHERE id = ?").bind(prev.id).run();
          }
          await db.prepare("INSERT INTO rfq_attachments (id, rfq_id, user_id, file_name, file_size, file_type, storage_key, category) VALUES (?, ?, ?, ?, ?, ?, ?, 'quotation')").bind(crypto.randomUUID(), rfqId, user.id, pdfFile.name, pdfFile.size, pdfFile.type, storageKey).run();
          await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'field_changed', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, "Quotation PDF uploaded").run();
        }
      }
      await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'field_changed', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, "Commercial information completed").run();
      return Astro2.redirect(`/workspace/rfqs/${rfqId}?saved=1`);
    }
    if (action === "send_quotation") {
      const missing = [];
      if (!rfq.quoted_price) missing.push("Quoted Price Per Piece");
      if (!rfq.total_quote_value) missing.push("Total Quote Value");
      if (!rfq.quotation_reference) missing.push("Quotation Reference Number");
      if (missing.length > 0) {
        return Astro2.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("Cannot send quotation. Missing: " + missing.join(", "))}`);
      }
      await db.prepare("UPDATE rfqs SET status = 'quote_sent', updated_at = datetime('now') WHERE id = ? AND user_id = ?").bind(rfqId, user.id).run();
      await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'quote_sent', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, "Quotation sent to customer").run();
      await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'status_changed', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, "RFQ status changed from Quote Ready to Quote Sent").run();
      return Astro2.redirect(`/workspace/rfqs/${rfqId}?sent=1`);
    }
  }
  const customers = await db.prepare("SELECT id, company_name FROM customers WHERE user_id = ? ORDER BY company_name").bind(user.id).all();
  const rfqNotes = await db.prepare("SELECT * FROM notes WHERE rfq_id = ? AND user_id = ? ORDER BY created_at DESC").bind(rfqId, user.id).all();
  const rfqActivity = await db.prepare("SELECT * FROM activity WHERE entity_type = 'rfq' AND entity_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 30").bind(rfqId, user.id).all();
  const attachments = await db.prepare("SELECT * FROM rfq_attachments WHERE rfq_id = ? AND user_id = ? ORDER BY created_at DESC").bind(rfqId, user.id).all();
  const quotationAttachment = attachments.results.find((a) => a.category === "quotation") || null;
  let reviewCategories = [];
  let reviewActivities = {};
  let costingCompletion = 0;
  let quoteReadyCheck = { allowed: false, blockers: [] };
  if (rfq.status === "costing" || rfq.status === "quote_ready") {
    try {
      const catResult = await db.prepare("SELECT * FROM rfq_review_categories WHERE rfq_id = ? ORDER BY sort_order").bind(rfqId).all();
      reviewCategories = catResult.results;
      for (const cat of reviewCategories) {
        const acts = await db.prepare("SELECT * FROM rfq_review_activities WHERE review_category_id = ? ORDER BY sort_order").bind(cat.id).all();
        reviewActivities[cat.id] = acts.results;
      }
      costingCompletion = computeCompletion(reviewCategories);
      quoteReadyCheck = canTransitionToQuoteReady(reviewCategories, reviewActivities);
    } catch (_) {
    }
  }
  const statusColors = {
    new: "bg-blue-500/10 text-blue-400",
    reviewing: "bg-purple-500/10 text-purple-400",
    costing: "bg-amber-500/10 text-amber-400",
    quote_ready: "bg-cyan-500/10 text-cyan-400",
    quote_sent: "bg-indigo-500/10 text-indigo-400",
    won: "bg-success/10 text-success",
    lost: "bg-danger/10 text-danger"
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
  const showSaved = Astro2.url.searchParams.get("saved") === "1";
  const reviewsInit = Astro2.url.searchParams.get("reviews_init") === "1";
  const showSent = Astro2.url.searchParams.get("sent");
  const showErr = Astro2.url.searchParams.get("err");
  const showError = Astro2.url.searchParams.get("error");
  const costingBlocked = Astro2.url.searchParams.get("costing_blocked") === "1";
  const fillCommercial = Astro2.url.searchParams.get("fill_commercial") === "1";
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": `RFQ ${rfq.rfq_number}`, "user": user }, { "default": async ($$result2) => renderTemplate(_a || (_a = __template([" ", '<div class="space-y-6" id="rfq-page"> <!-- Success Notification --> ', " ", " ", " ", " ", " ", ' <!-- Header --> <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"> <div> <a href="/workspace/rfqs" class="text-sm text-text-muted hover:text-primary transition-colors">\u2190 RFQs</a> <h1 class="heading-1-workspace mt-1">', '</h1> <div class="flex items-center gap-3 mt-2 flex-wrap"> <span', ">", "</span> <span", ">", '</span> </div> <!-- Metadata Bar --> <div class="flex items-center gap-4 mt-3 text-xs text-text-muted flex-wrap"> <span>Created: ', "</span> <span>Updated: ", " ", "</span> <span>Age: ", " ", "</span> ", ' </div> </div> <div class="flex gap-2 flex-wrap" id="header-actions"> <!-- Workflow-driven action buttons --> <div id="view-actions" class="flex gap-2 items-center"> ', " ", " ", " ", " ", " ", " ", ' </div> <!-- Edit mode buttons (hidden by default) --> <div id="edit-actions" class="hidden flex gap-2"> <button type="submit" form="edit-form" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors" id="btn-save">Save Changes</button> <button type="button" id="btn-cancel" class="px-3 py-2 border border-border text-text-muted rounded-lg text-xs hover:bg-surface-elevated transition-colors">Cancel</button> </div> </div> </div> <!-- Quote Sent Warning Banner --> ', " <!-- Due Date Warning Banners --> ", " ", " ", ' <!-- Content Grid --> <div class="grid lg:grid-cols-3 gap-6"> <!-- Main Content --> <div class="lg:col-span-2 space-y-6"> <!-- RFQ Details Card - View Mode --> <div id="view-details" class="bg-surface-card border border-border rounded-xl p-5 overflow-hidden"> <h2 class="heading-2-workspace mb-4">RFQ Details</h2> <dl class="grid sm:grid-cols-2 gap-4 text-sm min-w-0"> <div class="min-w-0"><dt class="text-text-muted text-xs">Customer</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Customer RFQ Number</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">RFQ Type</dt><dd class="mt-0.5 break-words capitalize">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">RFQ Source</dt><dd class="mt-0.5 break-words capitalize">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Part / Assembly Name</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Quantity</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Due Date</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Priority</dt><dd class="mt-0.5 break-words capitalize">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Status</dt><dd class="mt-0.5 break-words capitalize">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Estimated Value</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Material</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Thickness</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Win Probability</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Follow-Up Date</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Project</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Internal RFQ Number</dt><dd class="mt-0.5 break-words font-mono text-text-muted">', "</dd></div> </dl> ", ' </div> <!-- RFQ Details Card - Edit Mode (hidden by default) --> <form id="edit-form" method="POST" class="hidden bg-surface-card border border-border rounded-xl p-5"> <input type="hidden" name="action" value="update_rfq"> <input type="hidden" name="_reopen" id="reopen-flag" value="0"> <h2 class="heading-2-workspace mb-4">Edit RFQ</h2> <!-- Locked Fields (read-only display) --> <div class="grid sm:grid-cols-2 gap-4 mb-6 p-3 bg-surface-elevated rounded-lg border border-border/50"> <div><span class="text-xs text-text-muted">Internal RFQ Number</span><p class="text-sm font-mono mt-0.5">', '</p></div> <div><span class="text-xs text-text-muted">Created Date</span><p class="text-sm mt-0.5">', '</p></div> </div> <div class="grid sm:grid-cols-2 gap-4 text-sm"> <div> <label class="block text-xs font-medium mb-1.5">Customer</label> <select name="customer_id" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> <option value="">\u2014 Select \u2014</option> ', ' </select> </div> <div> <label class="block text-xs font-medium mb-1.5">Customer RFQ Number</label> <input type="text" name="customer_rfq_number"', ' class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">RFQ Type</label> <select name="rfq_type" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> ', ' </select> </div> <div> <label class="block text-xs font-medium mb-1.5">RFQ Source</label> <select name="rfq_source" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> <option value="">\u2014 Select \u2014</option> ', ' </select> </div> <div> <label class="block text-xs font-medium mb-1.5">Part / Assembly Name</label> <input type="text" name="part_name"', ' class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div class="grid grid-cols-2 gap-2"> <div> <label class="block text-xs font-medium mb-1.5">Quantity</label> <input type="number" name="quantity"', ' min="0" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">Unit</label> <select name="quantity_unit" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> ', ' </select> </div> </div> <div> <label class="block text-xs font-medium mb-1.5">Due Date</label> <input type="date" name="due_date" id="edit_due_date"', ' class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> <p id="err_edit_due_date" class="text-xs text-danger mt-1 hidden"></p> </div> <div> <label class="block text-xs font-medium mb-1.5">Priority</label> <select name="priority" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> ', ' </select> </div> <div> <label class="block text-xs font-medium mb-1.5">Status</label> <select name="status" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> ', " </select> ", ' </div> <div class="grid grid-cols-2 gap-2"> <div> <label class="block text-xs font-medium mb-1.5">Estimated Value</label> <input type="number" name="estimated_value"', ' min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">Currency</label> <select name="currency_code" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> ', ' </select> </div> </div> <div> <label class="block text-xs font-medium mb-1.5">Material</label> <input type="text" name="material"', ' class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">Thickness (mm)</label> <input type="number" name="thickness"', ' min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">Win Probability (%)</label> <input type="number" name="win_probability"', ' min="0" max="100" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">Follow-Up Date</label> <input type="date" name="follow_up_date" id="edit_follow_up_date"', ' class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> <p id="err_edit_follow_up_date" class="text-xs text-danger mt-1 hidden"></p> </div> <div class="sm:col-span-2"> <label class="block text-xs font-medium mb-1.5">Notes</label> <textarea name="notes" rows="3" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors resize-none">', "</textarea> </div> </div> </form> <!-- Costing Review Dashboard --> ", " <!-- Commercial & Quotation Information (visible at Quote Ready / Quote Sent) --> ", ' <!-- Notes & Updates Timeline --> <div class="bg-surface-card border border-border rounded-xl"> <div class="p-4 border-b border-border flex items-center justify-between"> <h2 class="heading-2-workspace">Notes & Updates</h2> </div> <div class="p-4 space-y-4"> <!-- Add Note Form --> <form method="POST" class="pb-4 border-b border-border"> <input type="hidden" name="action" value="add_note"> <textarea name="content" rows="2" required placeholder="Add a note..." class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none mb-2"></textarea> <button type="submit" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors">Add Note</button> </form> <!-- Notes Timeline --> ', ' </div> </div> <!-- Attachments --> <div class="bg-surface-card border border-border rounded-xl"> <div class="p-4 border-b border-border flex items-center justify-between"> <h2 class="heading-2-workspace">Attachments (', ')</h2> <button type="button" id="add-attachment-btn" class="px-3 py-1.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors inline-flex items-center gap-1.5"> <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg>\nAdd Attachment\n</button> </div> <div class="p-4 space-y-4"> <!-- Upload area (hidden by default) --> <form method="POST" enctype="multipart/form-data" id="attachment-form" class="hidden"> <input type="hidden" name="action" value="upload_attachment"> <div id="drop-zone" class="border-2 border-dashed border-border rounded-lg p-6 text-center hover:border-primary/50 transition-colors cursor-pointer"> <svg class="w-8 h-8 mx-auto text-text-muted mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg> <p class="text-sm font-medium mb-1">Drag & drop files here</p> <p class="text-xs text-text-muted mb-3">or click to browse</p> <p class="text-xs text-text-muted">PDF, XLSX, DOCX, STEP, STP, DXF, DWG, ZIP</p> <input type="file" name="file" id="file-input" required class="hidden" accept=".pdf,.xlsx,.docx,.step,.stp,.dxf,.dwg,.zip"> </div> <div id="file-preview" class="hidden mt-3 flex items-center justify-between p-3 bg-surface-elevated rounded-lg"> <span id="file-preview-name" class="text-sm truncate"></span> <div class="flex items-center gap-2 shrink-0"> <button type="button" id="file-clear" class="text-xs text-text-muted hover:text-danger">Remove</button> <button type="submit" class="px-3 py-1.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors">Upload</button> </div> </div> </form> ', " </div> </div> ", ' </div> <!-- Sidebar --> <div class="space-y-6"> <!-- Customer Info --> <div class="bg-surface-card border border-border rounded-xl p-5 overflow-hidden"> <h2 class="heading-2-workspace mb-3">Customer</h2> ', ' </div> <!-- Activity Audit Trail --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h2 class="heading-2-workspace mb-3">Activity Trail</h2> ', " </div> </div> </div> </div> <script>(function(){", "\n    // Convert to FTG Project\n    const btnConvert = document.getElementById('btn-convert-ftg');\n    if (btnConvert) {\n      btnConvert.addEventListener('click', async () => {\n        if (!confirm('Create an FTG Project from this won RFQ?')) return;\n        btnConvert.disabled = true;\n        btnConvert.textContent = 'Converting...';\n        const res = await fetch('/workspace/ftg/convert/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rfq_id: rfqId }) });\n        const data = await res.json();\n        if (res.ok) { window.location.href = `/workspace/ftg/projects/${data.project_id}/`; }\n        else if (res.status === 409) { window.location.href = `/workspace/ftg/projects/${data.project_id}/`; }\n        else { alert(data.error || 'Conversion failed'); btnConvert.disabled = false; btnConvert.textContent = '\u{1F527} Convert to FTG Project'; }\n      });\n    }\n\n    // Auto-scroll to costing dashboard when redirected from list\n    if (costingBlocked) {\n      setTimeout(() => {\n        const el = document.getElementById('costing-dashboard');\n        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });\n      }, 200);\n    }\n\n    // Edit Mode Toggle\n    const viewDetails = document.getElementById('view-details');\n    const editForm = document.getElementById('edit-form');\n    const viewActions = document.getElementById('view-actions');\n    const editActions = document.getElementById('edit-actions');\n    const btnEdit = document.getElementById('btn-edit');\n    const btnReopen = document.getElementById('btn-reopen');\n    const btnCancel = document.getElementById('btn-cancel');\n    const quoteBanner = document.getElementById('quote-sent-banner');\n    const reopenFlag = document.getElementById('reopen-flag');\n\n    let isDirty = false;\n\n    function enterEditMode() {\n      viewDetails?.classList.add('hidden');\n      editForm?.classList.remove('hidden');\n      viewActions?.classList.add('hidden');\n      editActions?.classList.remove('hidden');\n      if (isQuoteSent && quoteBanner) quoteBanner.classList.remove('hidden');\n      isDirty = false;\n    }\n\n    function exitEditMode() {\n      viewDetails?.classList.remove('hidden');\n      editForm?.classList.add('hidden');\n      viewActions?.classList.remove('hidden');\n      editActions?.classList.add('hidden');\n      if (quoteBanner) quoteBanner.classList.add('hidden');\n      isDirty = false;\n    }\n\n    btnEdit?.addEventListener('click', enterEditMode);\n    btnReopen?.addEventListener('click', () => {\n      if (reopenFlag) reopenFlag.value = '1';\n      enterEditMode();\n    });\n    btnCancel?.addEventListener('click', () => {\n      if (isDirty && !confirm('You have unsaved changes. Discard?')) return;\n      exitEditMode();\n    });\n\n    // Track form changes for unsaved protection\n    editForm?.addEventListener('input', () => { isDirty = true; });\n    editForm?.addEventListener('change', () => { isDirty = true; });\n\n    // Unsaved changes protection\n    window.addEventListener('beforeunload', (e) => {\n      if (isDirty) {\n        e.preventDefault();\n        e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';\n      }\n    });\n\n    // Clear dirty flag on form submit\n    editForm?.addEventListener('submit', () => { isDirty = false; });\n\n    // Notes edit/cancel\n    document.querySelectorAll('.note-edit-btn').forEach(btn => {\n      btn.addEventListener('click', () => {\n        const container = btn.closest('[data-note-id]');\n        container?.querySelector('.note-view')?.classList.add('hidden');\n        container?.querySelector('.note-edit-form')?.classList.remove('hidden');\n      });\n    });\n    document.querySelectorAll('.note-cancel-btn').forEach(btn => {\n      btn.addEventListener('click', () => {\n        const container = btn.closest('[data-note-id]');\n        container?.querySelector('.note-view')?.classList.remove('hidden');\n        container?.querySelector('.note-edit-form')?.classList.add('hidden');\n      });\n    });\n\n    // Auto-dismiss save toast\n    const toast = document.getElementById('save-toast');\n    if (toast) {\n      setTimeout(() => { toast.style.opacity = '0'; toast.style.transition = 'opacity 0.3s'; }, 3000);\n      setTimeout(() => toast.remove(), 3300);\n      // Clean URL\n      history.replaceState(null, '', window.location.pathname);\n    }\n\n    // Loading state on save\n    const btnSave = document.getElementById('btn-save');\n    editForm?.addEventListener('submit', (e) => {\n      // Timeline validation\n      const dueInput = document.getElementById('edit_due_date');\n      const followInput = document.getElementById('edit_follow_up_date');\n      const errDue = document.getElementById('err_edit_due_date');\n      const errFollow = document.getElementById('err_edit_follow_up_date');\n      let valid = true;\n\n      if (errDue) { errDue.textContent = ''; errDue.classList.add('hidden'); dueInput?.classList.remove('border-danger'); dueInput?.classList.add('border-border'); }\n      if (errFollow) { errFollow.textContent = ''; errFollow.classList.add('hidden'); followInput?.classList.remove('border-danger'); followInput?.classList.add('border-border'); }\n\n      const dueVal = dueInput?.value || '';\n      const followVal = followInput?.value || '';\n\n      if (rfqReceivedDate) {\n        if (dueVal && dueVal < rfqReceivedDate) {\n          errDue.textContent = 'Due Date cannot be before RFQ Received Date.'; errDue.classList.remove('hidden'); dueInput.classList.add('border-danger'); dueInput.classList.remove('border-border'); valid = false;\n        }\n        if (followVal && followVal < rfqReceivedDate) {\n          errFollow.textContent = 'Next Follow-Up Date cannot be before RFQ Received Date.'; errFollow.classList.remove('hidden'); followInput.classList.add('border-danger'); followInput.classList.remove('border-border'); valid = false;\n        }\n      }\n      if (followVal && dueVal && followVal > dueVal) {\n        errFollow.textContent = 'Next Follow-Up Date cannot be after Due Date.'; errFollow.classList.remove('hidden'); followInput.classList.add('border-danger'); followInput.classList.remove('border-border'); valid = false;\n      }\n\n      if (!valid) { e.preventDefault(); return; }\n\n      if (btnSave) {\n        btnSave.textContent = 'Saving...';\n        btnSave.setAttribute('disabled', 'true');\n        btnSave.classList.add('opacity-60');\n      }\n    });\n  })();<\/script> "], [" ", '<div class="space-y-6" id="rfq-page"> <!-- Success Notification --> ', " ", " ", " ", " ", " ", ' <!-- Header --> <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"> <div> <a href="/workspace/rfqs" class="text-sm text-text-muted hover:text-primary transition-colors">\u2190 RFQs</a> <h1 class="heading-1-workspace mt-1">', '</h1> <div class="flex items-center gap-3 mt-2 flex-wrap"> <span', ">", "</span> <span", ">", '</span> </div> <!-- Metadata Bar --> <div class="flex items-center gap-4 mt-3 text-xs text-text-muted flex-wrap"> <span>Created: ', "</span> <span>Updated: ", " ", "</span> <span>Age: ", " ", "</span> ", ' </div> </div> <div class="flex gap-2 flex-wrap" id="header-actions"> <!-- Workflow-driven action buttons --> <div id="view-actions" class="flex gap-2 items-center"> ', " ", " ", " ", " ", " ", " ", ' </div> <!-- Edit mode buttons (hidden by default) --> <div id="edit-actions" class="hidden flex gap-2"> <button type="submit" form="edit-form" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors" id="btn-save">Save Changes</button> <button type="button" id="btn-cancel" class="px-3 py-2 border border-border text-text-muted rounded-lg text-xs hover:bg-surface-elevated transition-colors">Cancel</button> </div> </div> </div> <!-- Quote Sent Warning Banner --> ', " <!-- Due Date Warning Banners --> ", " ", " ", ' <!-- Content Grid --> <div class="grid lg:grid-cols-3 gap-6"> <!-- Main Content --> <div class="lg:col-span-2 space-y-6"> <!-- RFQ Details Card - View Mode --> <div id="view-details" class="bg-surface-card border border-border rounded-xl p-5 overflow-hidden"> <h2 class="heading-2-workspace mb-4">RFQ Details</h2> <dl class="grid sm:grid-cols-2 gap-4 text-sm min-w-0"> <div class="min-w-0"><dt class="text-text-muted text-xs">Customer</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Customer RFQ Number</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">RFQ Type</dt><dd class="mt-0.5 break-words capitalize">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">RFQ Source</dt><dd class="mt-0.5 break-words capitalize">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Part / Assembly Name</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Quantity</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Due Date</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Priority</dt><dd class="mt-0.5 break-words capitalize">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Status</dt><dd class="mt-0.5 break-words capitalize">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Estimated Value</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Material</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Thickness</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Win Probability</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Follow-Up Date</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Project</dt><dd class="mt-0.5 break-words">', '</dd></div> <div class="min-w-0"><dt class="text-text-muted text-xs">Internal RFQ Number</dt><dd class="mt-0.5 break-words font-mono text-text-muted">', "</dd></div> </dl> ", ' </div> <!-- RFQ Details Card - Edit Mode (hidden by default) --> <form id="edit-form" method="POST" class="hidden bg-surface-card border border-border rounded-xl p-5"> <input type="hidden" name="action" value="update_rfq"> <input type="hidden" name="_reopen" id="reopen-flag" value="0"> <h2 class="heading-2-workspace mb-4">Edit RFQ</h2> <!-- Locked Fields (read-only display) --> <div class="grid sm:grid-cols-2 gap-4 mb-6 p-3 bg-surface-elevated rounded-lg border border-border/50"> <div><span class="text-xs text-text-muted">Internal RFQ Number</span><p class="text-sm font-mono mt-0.5">', '</p></div> <div><span class="text-xs text-text-muted">Created Date</span><p class="text-sm mt-0.5">', '</p></div> </div> <div class="grid sm:grid-cols-2 gap-4 text-sm"> <div> <label class="block text-xs font-medium mb-1.5">Customer</label> <select name="customer_id" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> <option value="">\u2014 Select \u2014</option> ', ' </select> </div> <div> <label class="block text-xs font-medium mb-1.5">Customer RFQ Number</label> <input type="text" name="customer_rfq_number"', ' class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">RFQ Type</label> <select name="rfq_type" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> ', ' </select> </div> <div> <label class="block text-xs font-medium mb-1.5">RFQ Source</label> <select name="rfq_source" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> <option value="">\u2014 Select \u2014</option> ', ' </select> </div> <div> <label class="block text-xs font-medium mb-1.5">Part / Assembly Name</label> <input type="text" name="part_name"', ' class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div class="grid grid-cols-2 gap-2"> <div> <label class="block text-xs font-medium mb-1.5">Quantity</label> <input type="number" name="quantity"', ' min="0" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">Unit</label> <select name="quantity_unit" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> ', ' </select> </div> </div> <div> <label class="block text-xs font-medium mb-1.5">Due Date</label> <input type="date" name="due_date" id="edit_due_date"', ' class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> <p id="err_edit_due_date" class="text-xs text-danger mt-1 hidden"></p> </div> <div> <label class="block text-xs font-medium mb-1.5">Priority</label> <select name="priority" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> ', ' </select> </div> <div> <label class="block text-xs font-medium mb-1.5">Status</label> <select name="status" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> ', " </select> ", ' </div> <div class="grid grid-cols-2 gap-2"> <div> <label class="block text-xs font-medium mb-1.5">Estimated Value</label> <input type="number" name="estimated_value"', ' min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">Currency</label> <select name="currency_code" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> ', ' </select> </div> </div> <div> <label class="block text-xs font-medium mb-1.5">Material</label> <input type="text" name="material"', ' class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">Thickness (mm)</label> <input type="number" name="thickness"', ' min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">Win Probability (%)</label> <input type="number" name="win_probability"', ' min="0" max="100" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">Follow-Up Date</label> <input type="date" name="follow_up_date" id="edit_follow_up_date"', ' class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> <p id="err_edit_follow_up_date" class="text-xs text-danger mt-1 hidden"></p> </div> <div class="sm:col-span-2"> <label class="block text-xs font-medium mb-1.5">Notes</label> <textarea name="notes" rows="3" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors resize-none">', "</textarea> </div> </div> </form> <!-- Costing Review Dashboard --> ", " <!-- Commercial & Quotation Information (visible at Quote Ready / Quote Sent) --> ", ' <!-- Notes & Updates Timeline --> <div class="bg-surface-card border border-border rounded-xl"> <div class="p-4 border-b border-border flex items-center justify-between"> <h2 class="heading-2-workspace">Notes & Updates</h2> </div> <div class="p-4 space-y-4"> <!-- Add Note Form --> <form method="POST" class="pb-4 border-b border-border"> <input type="hidden" name="action" value="add_note"> <textarea name="content" rows="2" required placeholder="Add a note..." class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none mb-2"></textarea> <button type="submit" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors">Add Note</button> </form> <!-- Notes Timeline --> ', ' </div> </div> <!-- Attachments --> <div class="bg-surface-card border border-border rounded-xl"> <div class="p-4 border-b border-border flex items-center justify-between"> <h2 class="heading-2-workspace">Attachments (', ')</h2> <button type="button" id="add-attachment-btn" class="px-3 py-1.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors inline-flex items-center gap-1.5"> <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg>\nAdd Attachment\n</button> </div> <div class="p-4 space-y-4"> <!-- Upload area (hidden by default) --> <form method="POST" enctype="multipart/form-data" id="attachment-form" class="hidden"> <input type="hidden" name="action" value="upload_attachment"> <div id="drop-zone" class="border-2 border-dashed border-border rounded-lg p-6 text-center hover:border-primary/50 transition-colors cursor-pointer"> <svg class="w-8 h-8 mx-auto text-text-muted mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg> <p class="text-sm font-medium mb-1">Drag & drop files here</p> <p class="text-xs text-text-muted mb-3">or click to browse</p> <p class="text-xs text-text-muted">PDF, XLSX, DOCX, STEP, STP, DXF, DWG, ZIP</p> <input type="file" name="file" id="file-input" required class="hidden" accept=".pdf,.xlsx,.docx,.step,.stp,.dxf,.dwg,.zip"> </div> <div id="file-preview" class="hidden mt-3 flex items-center justify-between p-3 bg-surface-elevated rounded-lg"> <span id="file-preview-name" class="text-sm truncate"></span> <div class="flex items-center gap-2 shrink-0"> <button type="button" id="file-clear" class="text-xs text-text-muted hover:text-danger">Remove</button> <button type="submit" class="px-3 py-1.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors">Upload</button> </div> </div> </form> ', " </div> </div> ", ' </div> <!-- Sidebar --> <div class="space-y-6"> <!-- Customer Info --> <div class="bg-surface-card border border-border rounded-xl p-5 overflow-hidden"> <h2 class="heading-2-workspace mb-3">Customer</h2> ', ' </div> <!-- Activity Audit Trail --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h2 class="heading-2-workspace mb-3">Activity Trail</h2> ', " </div> </div> </div> </div> <script>(function(){", "\n    // Convert to FTG Project\n    const btnConvert = document.getElementById('btn-convert-ftg');\n    if (btnConvert) {\n      btnConvert.addEventListener('click', async () => {\n        if (!confirm('Create an FTG Project from this won RFQ?')) return;\n        btnConvert.disabled = true;\n        btnConvert.textContent = 'Converting...';\n        const res = await fetch('/workspace/ftg/convert/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rfq_id: rfqId }) });\n        const data = await res.json();\n        if (res.ok) { window.location.href = \\`/workspace/ftg/projects/\\${data.project_id}/\\`; }\n        else if (res.status === 409) { window.location.href = \\`/workspace/ftg/projects/\\${data.project_id}/\\`; }\n        else { alert(data.error || 'Conversion failed'); btnConvert.disabled = false; btnConvert.textContent = '\u{1F527} Convert to FTG Project'; }\n      });\n    }\n\n    // Auto-scroll to costing dashboard when redirected from list\n    if (costingBlocked) {\n      setTimeout(() => {\n        const el = document.getElementById('costing-dashboard');\n        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });\n      }, 200);\n    }\n\n    // Edit Mode Toggle\n    const viewDetails = document.getElementById('view-details');\n    const editForm = document.getElementById('edit-form');\n    const viewActions = document.getElementById('view-actions');\n    const editActions = document.getElementById('edit-actions');\n    const btnEdit = document.getElementById('btn-edit');\n    const btnReopen = document.getElementById('btn-reopen');\n    const btnCancel = document.getElementById('btn-cancel');\n    const quoteBanner = document.getElementById('quote-sent-banner');\n    const reopenFlag = document.getElementById('reopen-flag');\n\n    let isDirty = false;\n\n    function enterEditMode() {\n      viewDetails?.classList.add('hidden');\n      editForm?.classList.remove('hidden');\n      viewActions?.classList.add('hidden');\n      editActions?.classList.remove('hidden');\n      if (isQuoteSent && quoteBanner) quoteBanner.classList.remove('hidden');\n      isDirty = false;\n    }\n\n    function exitEditMode() {\n      viewDetails?.classList.remove('hidden');\n      editForm?.classList.add('hidden');\n      viewActions?.classList.remove('hidden');\n      editActions?.classList.add('hidden');\n      if (quoteBanner) quoteBanner.classList.add('hidden');\n      isDirty = false;\n    }\n\n    btnEdit?.addEventListener('click', enterEditMode);\n    btnReopen?.addEventListener('click', () => {\n      if (reopenFlag) reopenFlag.value = '1';\n      enterEditMode();\n    });\n    btnCancel?.addEventListener('click', () => {\n      if (isDirty && !confirm('You have unsaved changes. Discard?')) return;\n      exitEditMode();\n    });\n\n    // Track form changes for unsaved protection\n    editForm?.addEventListener('input', () => { isDirty = true; });\n    editForm?.addEventListener('change', () => { isDirty = true; });\n\n    // Unsaved changes protection\n    window.addEventListener('beforeunload', (e) => {\n      if (isDirty) {\n        e.preventDefault();\n        e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';\n      }\n    });\n\n    // Clear dirty flag on form submit\n    editForm?.addEventListener('submit', () => { isDirty = false; });\n\n    // Notes edit/cancel\n    document.querySelectorAll('.note-edit-btn').forEach(btn => {\n      btn.addEventListener('click', () => {\n        const container = btn.closest('[data-note-id]');\n        container?.querySelector('.note-view')?.classList.add('hidden');\n        container?.querySelector('.note-edit-form')?.classList.remove('hidden');\n      });\n    });\n    document.querySelectorAll('.note-cancel-btn').forEach(btn => {\n      btn.addEventListener('click', () => {\n        const container = btn.closest('[data-note-id]');\n        container?.querySelector('.note-view')?.classList.remove('hidden');\n        container?.querySelector('.note-edit-form')?.classList.add('hidden');\n      });\n    });\n\n    // Auto-dismiss save toast\n    const toast = document.getElementById('save-toast');\n    if (toast) {\n      setTimeout(() => { toast.style.opacity = '0'; toast.style.transition = 'opacity 0.3s'; }, 3000);\n      setTimeout(() => toast.remove(), 3300);\n      // Clean URL\n      history.replaceState(null, '', window.location.pathname);\n    }\n\n    // Loading state on save\n    const btnSave = document.getElementById('btn-save');\n    editForm?.addEventListener('submit', (e) => {\n      // Timeline validation\n      const dueInput = document.getElementById('edit_due_date');\n      const followInput = document.getElementById('edit_follow_up_date');\n      const errDue = document.getElementById('err_edit_due_date');\n      const errFollow = document.getElementById('err_edit_follow_up_date');\n      let valid = true;\n\n      if (errDue) { errDue.textContent = ''; errDue.classList.add('hidden'); dueInput?.classList.remove('border-danger'); dueInput?.classList.add('border-border'); }\n      if (errFollow) { errFollow.textContent = ''; errFollow.classList.add('hidden'); followInput?.classList.remove('border-danger'); followInput?.classList.add('border-border'); }\n\n      const dueVal = dueInput?.value || '';\n      const followVal = followInput?.value || '';\n\n      if (rfqReceivedDate) {\n        if (dueVal && dueVal < rfqReceivedDate) {\n          errDue.textContent = 'Due Date cannot be before RFQ Received Date.'; errDue.classList.remove('hidden'); dueInput.classList.add('border-danger'); dueInput.classList.remove('border-border'); valid = false;\n        }\n        if (followVal && followVal < rfqReceivedDate) {\n          errFollow.textContent = 'Next Follow-Up Date cannot be before RFQ Received Date.'; errFollow.classList.remove('hidden'); followInput.classList.add('border-danger'); followInput.classList.remove('border-border'); valid = false;\n        }\n      }\n      if (followVal && dueVal && followVal > dueVal) {\n        errFollow.textContent = 'Next Follow-Up Date cannot be after Due Date.'; errFollow.classList.remove('hidden'); followInput.classList.add('border-danger'); followInput.classList.remove('border-border'); valid = false;\n      }\n\n      if (!valid) { e.preventDefault(); return; }\n\n      if (btnSave) {\n        btnSave.textContent = 'Saving...';\n        btnSave.setAttribute('disabled', 'true');\n        btnSave.classList.add('opacity-60');\n      }\n    });\n  })();<\/script> "])), maybeRenderHead(), showSaved && renderTemplate`<div id="save-toast" class="fixed top-4 right-4 z-50 px-4 py-3 bg-success/10 border border-success/30 text-success rounded-lg text-sm font-medium shadow-lg animate-fade-in">
✓ RFQ updated successfully.
</div>`, reviewsInit && renderTemplate`<div id="save-toast" class="fixed top-16 right-4 z-50 px-4 py-3 bg-success/10 border border-success/30 text-success rounded-lg text-sm font-medium shadow-lg animate-fade-in">
✓ Costing reviews initialized successfully.
</div>`, showSent === "1" && renderTemplate`<div id="save-toast" class="fixed top-4 right-4 z-50 px-4 py-3 bg-success/10 border border-success/30 text-success rounded-lg text-sm font-medium shadow-lg animate-fade-in">
✓ Quote emailed to customer successfully.
</div>`, showSent === "followup" && renderTemplate`<div id="save-toast" class="fixed top-4 right-4 z-50 px-4 py-3 bg-success/10 border border-success/30 text-success rounded-lg text-sm font-medium shadow-lg animate-fade-in">
✓ Follow-up email sent successfully.
</div>`, showErr && renderTemplate`<div id="save-toast" class="fixed top-4 right-4 z-50 px-4 py-3 bg-danger/10 border border-danger/30 text-danger rounded-lg text-sm font-medium shadow-lg animate-fade-in"> ${showErr === "no_email" ? "\u2717 Customer has no email address." : showErr === "no_key" ? "\u2717 Email service not configured." : "\u2717 Failed to send email. Please try again."} </div>`, showError && renderTemplate`<div id="save-toast" class="fixed top-4 right-4 z-50 max-w-md px-4 py-3 bg-amber-500/10 border border-amber-500/30 text-amber-400 rounded-lg text-sm font-medium shadow-lg animate-fade-in">
⚠ ${showError} </div>`, rfq.rfq_number, addAttribute(["text-xs px-2 py-0.5 rounded-full capitalize", statusColors[rfq.status] || ""], "class:list"), rfq.status.replace("_", " "), addAttribute(["text-xs px-2 py-0.5 rounded-full capitalize", priorityColors[rfq.priority] || ""], "class:list"), rfq.priority, createdDate.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }), updatedDate.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }), updatedDate.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }), rfqAgeDays, rfqAgeDays === 1 ? "Day" : "Days", daysRemaining !== null && renderTemplate`<span${addAttribute([isOverdue$1 ? "text-danger font-medium" : daysRemaining <= 3 ? "text-warning" : ""], "class:list")}> ${isOverdue$1 ? `Overdue by ${Math.abs(daysRemaining)} Days` : `${daysRemaining} Days Left`} </span>`, rfq.status === "new" && renderTemplate`<form method="POST"> <input type="hidden" name="action" value="advance_status"> <input type="hidden" name="new_status" value="reviewing"> <button type="submit" class="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold transition-colors">▶ Start Review</button> </form>`, rfq.status === "reviewing" && renderTemplate`<form method="POST"> <input type="hidden" name="action" value="advance_status"> <input type="hidden" name="new_status" value="costing"> <button type="submit" class="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold transition-colors">✓ Complete Review</button> </form>`, rfq.status === "costing" && renderTemplate`<a href="#costing-dashboard" class="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold transition-colors inline-flex items-center">⚙ Continue Costing</a>`, rfq.status === "quote_ready" && renderTemplate`<a href="#commercial-quotation" class="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition-colors inline-flex items-center">📋 Prepare & Send Quote</a>`, rfq.status === "quote_sent" && renderTemplate`<div class="flex gap-2"> <form method="POST"> <input type="hidden" name="action" value="advance_status"> <input type="hidden" name="new_status" value="won"> <button type="submit" class="px-4 py-2 bg-success hover:bg-success/90 text-white rounded-lg text-xs font-semibold transition-colors">🏆 Mark Won</button> </form> <form method="POST"> <input type="hidden" name="action" value="advance_status"> <input type="hidden" name="new_status" value="lost"> <button type="submit" class="px-4 py-2 bg-danger hover:bg-danger/90 text-white rounded-lg text-xs font-semibold transition-colors">✕ Mark Lost</button> </form> </div>`, isWonLost ? renderTemplate`<button type="button" id="btn-reopen" class="px-3 py-2 border border-border text-text-muted rounded-lg text-xs hover:bg-surface-elevated transition-colors">Reopen RFQ</button>` : renderTemplate`<button type="button" id="btn-edit" class="px-3 py-2 border border-border text-text-muted rounded-lg text-xs hover:bg-surface-elevated transition-colors">Edit RFQ</button>`, rfq.status === "won" && renderTemplate`<button type="button" id="btn-convert-ftg" class="px-3 py-2 bg-primary hover:bg-primary/90 text-white rounded-lg text-xs font-medium transition-colors">🔧 Convert to FTG Project</button>`, isQuoteSent && renderTemplate`<div id="quote-sent-banner" class="hidden p-3 bg-warning/10 border border-warning/30 rounded-lg text-sm text-warning">
⚠️ Quotation has already been sent. Changes may impact submitted pricing.
</div>`, isOverdue$1 && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger font-medium">
🚨 This RFQ is overdue by ${Math.abs(daysRemaining)} day${Math.abs(daysRemaining) !== 1 ? "s" : ""}.
</div>`, daysRemaining === 0 && !isOverdue$1 && renderTemplate`<div class="p-3 bg-warning/10 border border-warning/30 rounded-lg text-sm text-warning font-medium">
⚠️ This RFQ is due today.
</div>`, daysRemaining === 1 && renderTemplate`<div class="p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg text-sm text-blue-400 font-medium">
📅 This RFQ is due tomorrow.
</div>`, rfq.company_name || "\u2014", rfq.customer_rfq_number || "\u2014", rfq.rfq_type?.replace("_", " ") || "\u2014", rfq.rfq_source || "\u2014", rfq.part_name || "\u2014", rfq.quantity ? `${rfq.quantity.toLocaleString()} ${rfq.quantity_unit || "pieces"}` : "\u2014", rfq.due_date ? new Date(rfq.due_date).toLocaleDateString("en-IN") : "\u2014", rfq.priority, rfq.status.replace("_", " "), rfq.estimated_value ? formatCurrency(Number(rfq.estimated_value), rfq.currency_code || "INR") : "\u2014", rfq.material || "\u2014", rfq.thickness ? `${rfq.thickness} mm` : "\u2014", rfq.win_probability != null ? `${rfq.win_probability}%` : "\u2014", rfq.follow_up_date ? new Date(rfq.follow_up_date).toLocaleDateString("en-IN") : "\u2014", rfq.project_name ? renderTemplate`<a${addAttribute(`/workspace/projects/${rfq.project_id}`, "href")} class="text-primary hover:underline">${rfq.project_name}</a>` : "\u2014", rfq.rfq_number, rfq.notes && renderTemplate`<div class="mt-4 pt-4 border-t border-border"> <dt class="text-text-muted text-xs mb-1">Notes</dt> <p class="text-sm whitespace-pre-wrap">${rfq.notes}</p> </div>`, rfq.rfq_number, createdDate.toLocaleDateString("en-IN"), customers.results.map((c) => renderTemplate`<option${addAttribute(c.id, "value")}${addAttribute(rfq.customer_id === c.id, "selected")}>${c.company_name}</option>`), addAttribute(rfq.customer_rfq_number || "", "value"), ["single_part", "assembly", "multi_part", "prototype", "repeat_order"].map((t) => renderTemplate`<option${addAttribute(t, "value")}${addAttribute(rfq.rfq_type === t, "selected")}>${t.replace(/_/g, " ")}</option>`), ["email", "phone", "walk_in", "website", "referral", "tender", "repeat"].map((s) => renderTemplate`<option${addAttribute(s, "value")}${addAttribute(rfq.rfq_source === s, "selected")}>${s.replace(/_/g, " ")}</option>`), addAttribute(rfq.part_name || "", "value"), addAttribute(rfq.quantity || "", "value"), ["pieces", "kg", "tons", "meters", "sets", "lots"].map((u) => renderTemplate`<option${addAttribute(u, "value")}${addAttribute(rfq.quantity_unit === u, "selected")}>${u}</option>`), addAttribute(rfq.due_date || "", "value"), ["low", "medium", "high", "critical"].map((p) => renderTemplate`<option${addAttribute(p, "value")}${addAttribute(rfq.priority === p, "selected")}>${p}</option>`), ["new", "reviewing", "costing", "quote_ready", "quote_sent", "won", "lost"].map((s) => {
    const blocked = s === "quote_ready" && rfq.status === "costing" && !quoteReadyCheck.allowed && reviewCategories.length > 0;
    return renderTemplate`<option${addAttribute(s, "value")}${addAttribute(rfq.status === s, "selected")}${addAttribute(blocked, "disabled")}>${s.replace("_", " ")}${blocked ? " (reviews pending)" : ""}</option>`;
  }), rfq.status === "costing" && !quoteReadyCheck.allowed && reviewCategories.length > 0 && renderTemplate`<p class="text-[11px] text-amber-400 mt-1">Complete all mandatory reviews to unlock Quote Ready.</p>`, addAttribute(rfq.estimated_value || "", "value"), ["INR", "USD", "EUR", "GBP", "AED", "SAR", "AUD", "CAD", "JPY"].map((c) => renderTemplate`<option${addAttribute(c, "value")}${addAttribute(rfq.currency_code === c, "selected")}>${c}</option>`), addAttribute(rfq.material || "", "value"), addAttribute(rfq.thickness || "", "value"), addAttribute(rfq.win_probability ?? "", "value"), addAttribute(rfq.follow_up_date || "", "value"), rfq.notes || "", (rfq.status === "costing" || rfq.status === "quote_ready") && renderTemplate`<div id="costing-dashboard"${addAttribute(["bg-surface-card border rounded-xl", costingBlocked ? "border-amber-500/50 ring-2 ring-amber-500/20" : "border-border"], "class:list")}> ${costingBlocked && renderTemplate`<div class="p-4 bg-amber-500/10 border-b border-amber-500/30 rounded-t-xl"> <div class="flex items-center gap-2 mb-1"> <svg class="w-5 h-5 text-amber-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"></path></svg> <p class="text-sm font-semibold text-amber-400">Before moving this RFQ to Quote Ready, complete the pending costing reviews and approvals.</p> </div> </div>`} <div class="p-4 border-b border-border flex items-center justify-between"> <div class="flex items-center gap-3"> <h2 class="heading-2-workspace">Costing Review Dashboard</h2> <span class="text-xs px-2 py-0.5 bg-amber-500/10 text-amber-400 rounded-full">${costingCompletion}% Complete</span> </div> ${quoteReadyCheck.allowed && rfq.status === "costing" && renderTemplate`<span class="text-xs text-success font-medium">✓ Ready for Quote</span>`} </div> ${reviewCategories.length === 0 ? renderTemplate`<div class="p-6 text-center"> <p class="text-text-muted text-sm mb-4">No review categories initialized. Set up the costing workflow to track review progress.</p> <form method="POST"> <input type="hidden" name="action" value="init_costing_reviews"> <button type="submit" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Initialize Reviews (Default Template)</button> </form> </div>` : renderTemplate`<div class="p-4 space-y-3"> <!-- Progress Bar --> <div class="w-full bg-surface-elevated rounded-full h-2"> <div class="bg-primary h-2 rounded-full transition-all"${addAttribute(`width: ${costingCompletion}%`, "style")}></div> </div> <!-- Category Grid --> <div class="grid gap-3"> ${reviewCategories.map((cat) => {
    const activities = reviewActivities[cat.id] || [];
    const completedCount = activities.filter((a) => a.status === "completed").length;
    const totalCount = activities.length;
    const statusIcon = cat.status === "completed" ? "\u2713" : cat.status === "in_progress" ? "\u25D0" : cat.status === "rejected" ? "\u2715" : cat.status === "rework_required" ? "\u21BA" : "\u25CB";
    const badgeClass = cat.status === "not_started" ? "bg-gray-100 text-gray-600 border-gray-300" : cat.status === "in_progress" ? "bg-blue-50 text-blue-600 border-blue-300" : cat.status === "completed" ? "bg-green-50 text-green-600 border-green-300" : cat.status === "rework_required" ? "bg-orange-50 text-orange-600 border-orange-300" : "bg-red-50 text-red-600 border-red-300";
    const isManagement = cat.category_key === "management";
    const hasActivities = totalCount > 0;
    return renderTemplate`<div${addAttribute(["border rounded-lg p-3", costingBlocked && cat.is_required && cat.status !== "completed" ? "border-amber-500/50 bg-amber-500/5" : "border-border"], "class:list")}> <div class="flex items-center justify-between gap-3"> <div> <span class="text-sm font-medium">${getCategoryLabel(cat.category_key)}${!cat.is_required ? " (optional)" : ""}</span> ${hasActivities && renderTemplate`<span class="text-xs text-text-muted ml-2">${completedCount}/${totalCount} Activities Completed</span>`} </div>  ${hasActivities && !isManagement && renderTemplate`<span${addAttribute(["h-8 text-xs font-semibold rounded-full px-3 inline-flex items-center border", badgeClass], "class:list")}> ${statusIcon} ${STATUS_LABELS[cat.status]} </span>`}  ${!hasActivities && !isManagement && renderTemplate`<form method="POST"> <input type="hidden" name="action" value="update_review_status"> <input type="hidden" name="category_id"${addAttribute(cat.id, "value")}> <select name="new_status" onchange="this.form.submit()"${addAttribute(["h-8 text-xs font-semibold rounded-full px-3 pr-7 cursor-pointer appearance-none transition-all border-2 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-primary", cat.status === "not_started" ? "bg-white border-gray-300 text-gray-600" : cat.status === "in_progress" ? "bg-white border-blue-400 text-blue-600" : cat.status === "completed" ? "bg-white border-green-400 text-green-600" : cat.status === "rework_required" ? "bg-white border-orange-400 text-orange-600" : "bg-white border-red-400 text-red-600"], "class:list")} style="background-image:url('data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%236b7280%22 stroke-width=%222.5%22><path d=%22M6 9l6 6 6-6%22/></svg>');background-repeat:no-repeat;background-position:right 8px center;"> <option value="not_started"${addAttribute(cat.status === "not_started", "selected")}>○ Not Started</option> <option value="in_progress"${addAttribute(cat.status === "in_progress", "selected")}>◐ In Progress</option> <option value="completed"${addAttribute(cat.status === "completed", "selected")}>✓ Completed</option> <option value="rework_required"${addAttribute(cat.status === "rework_required", "selected")}>↺ Rework Required</option> <option value="rejected"${addAttribute(cat.status === "rejected", "selected")}>✕ Rejected</option> </select> </form>`}  ${isManagement && renderTemplate`<span${addAttribute(["h-8 text-xs font-semibold rounded-full px-3 inline-flex items-center border", badgeClass], "class:list")}> ${statusIcon} ${STATUS_LABELS[cat.status]} </span>`} </div>  ${hasActivities && renderTemplate`<div class="mt-3 space-y-2 pl-2"> ${activities.map((act) => renderTemplate`<div class="flex items-center justify-between gap-3"> <span class="text-sm text-text-muted">${act.name}</span> <form method="POST"> <input type="hidden" name="action" value="update_activity_status"> <input type="hidden" name="activity_id"${addAttribute(act.id, "value")}> <select name="new_status" onchange="this.form.submit()"${addAttribute(["h-8 text-xs font-semibold rounded-full px-3 pr-7 cursor-pointer appearance-none transition-all border-2 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-primary", act.status === "not_started" ? "bg-white border-gray-300 text-gray-600" : act.status === "in_progress" ? "bg-white border-blue-400 text-blue-600" : act.status === "completed" ? "bg-white border-green-400 text-green-600" : act.status === "rework_required" ? "bg-white border-orange-400 text-orange-600" : "bg-white border-red-400 text-red-600"], "class:list")} style="background-image:url('data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%236b7280%22 stroke-width=%222.5%22><path d=%22M6 9l6 6 6-6%22/></svg>');background-repeat:no-repeat;background-position:right 8px center;"> <option value="not_started"${addAttribute(act.status === "not_started", "selected")}>○ Not Started</option> <option value="in_progress"${addAttribute(act.status === "in_progress", "selected")}>◐ In Progress</option> <option value="completed"${addAttribute(act.status === "completed", "selected")}>✓ Completed</option> <option value="rework_required"${addAttribute(act.status === "rework_required", "selected")}>↺ Rework</option> <option value="rejected"${addAttribute(act.status === "rejected", "selected")}>✕ Rejected</option> </select> </form> </div>`)} </div>`}  ${isManagement && renderTemplate`<form method="POST" class="mt-3 space-y-2 border-t border-border pt-3"> <input type="hidden" name="action" value="management_approval"> <input type="hidden" name="category_id"${addAttribute(cat.id, "value")}> <textarea name="remarks" rows="2" placeholder="Comments (optional)" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs focus:outline-none focus:border-primary resize-none"></textarea> <div class="flex gap-2"> <button type="submit" name="decision" value="approve" class="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-medium transition-colors">✓ Approve</button> <button type="submit" name="decision" value="rework" class="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-xs font-medium transition-colors">↺ Request Rework</button> <button type="submit" name="decision" value="reject" class="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-medium transition-colors">✕ Reject</button> </div> ${cat.remarks && renderTemplate`<p class="text-xs text-text-muted italic">Last remarks: ${cat.remarks}</p>`} ${cat.completed_date && cat.status === "completed" && renderTemplate`<p class="text-xs text-success">Approved on ${cat.completed_date}</p>`} </form>`} </div>`;
  })} </div>  ${!quoteReadyCheck.allowed && quoteReadyCheck.blockers.length > 0 && renderTemplate`<div class="mt-3 p-4 bg-amber-500/5 border border-amber-500/20 rounded-lg"> <div class="flex items-center gap-2 mb-2"> <svg class="w-4 h-4 text-amber-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"></path></svg> <p class="text-sm font-medium text-amber-400"> ${rfq.status === "costing" ? "RFQ cannot be moved to Quote Ready." : "RFQ cannot be moved to Quote Sent."} </p> </div> <p class="text-xs text-text-muted mb-2">Complete all mandatory costing reviews and approvals first.</p> <p class="text-xs font-medium text-text-muted mb-1">Pending Reviews:</p> <ul class="text-xs text-text-muted space-y-0.5 max-h-32 overflow-y-auto"> ${quoteReadyCheck.blockers.slice(0, 10).map((b) => renderTemplate`<li>• ${b}</li>`)} ${quoteReadyCheck.blockers.length > 10 && renderTemplate`<li class="text-amber-400">...and ${quoteReadyCheck.blockers.length - 10} more</li>`} </ul> </div>`} ${quoteReadyCheck.allowed && reviewCategories.length > 0 && renderTemplate`<div class="mt-3 p-3 bg-success/5 border border-success/20 rounded-lg flex items-center gap-2"> <svg class="w-4 h-4 text-success shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"></path><path d="M22 4L12 14.01l-3-3"></path></svg> <p class="text-xs text-success font-medium">All mandatory reviews completed. RFQ is ready to advance.</p> </div>`} </div>`} </div>`, (rfq.status === "quote_ready" || rfq.status === "quote_sent") && renderTemplate`<div id="commercial-quotation"${addAttribute(["bg-surface-card border rounded-xl", fillCommercial ? "border-primary ring-2 ring-primary/20" : "border-border"], "class:list")}> ${fillCommercial && renderTemplate`<div class="p-3 bg-primary/10 border-b border-primary/30 rounded-t-xl"> <p class="text-sm font-medium text-primary">📋 Complete the quotation details below to proceed with sending the quote.</p> </div>`} <div class="p-4 border-b border-border"> <h2 class="heading-2-workspace">Commercial & Quotation Information</h2> <p class="text-xs text-text-muted mt-1">Complete before sending quotation</p> </div> <form method="POST" enctype="multipart/form-data" class="p-4"> <input type="hidden" name="action" value="update_commercial"> <div class="grid sm:grid-cols-2 gap-4 text-sm"> <div> <label class="block text-xs font-medium mb-1.5">Quoted Price Per Piece <span class="text-danger">*</span></label> <input type="number" name="quoted_price"${addAttribute(rfq.quoted_price || "", "value")} min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors" placeholder="45"> </div> <div> <label class="block text-xs font-medium mb-1.5">Total Quote Value <span class="text-danger">*</span></label> <input type="number" name="total_quote_value"${addAttribute(rfq.total_quote_value || "", "value")} min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors" placeholder="500000"> </div> <div> <label class="block text-xs font-medium mb-1.5">Quotation Reference Number <span class="text-danger">*</span></label> <input type="text" name="quotation_reference"${addAttribute(rfq.quotation_reference || "", "value")} class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors" placeholder="QTN-2026-001"> </div> <div> <label class="block text-xs font-medium mb-1.5">Customer Submission Date</label> <input type="date" name="customer_submission_date"${addAttribute(rfq.customer_submission_date || "", "value")} class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div> <label class="block text-xs font-medium mb-1.5">Win Probability (%)</label> <input type="number" name="win_probability"${addAttribute(rfq.win_probability ?? "", "value")} min="0" max="100" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors" placeholder="50"> </div> <div> <label class="block text-xs font-medium mb-1.5">Expected Award Date</label> <input type="date" name="expected_award_date"${addAttribute(rfq.expected_award_date || "", "value")} class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"> </div> <div class="sm:col-span-2"> <label class="block text-xs font-medium mb-1.5">Commercial Remarks</label> <textarea name="commercial_remarks" rows="2" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors resize-none" placeholder="Any additional notes on pricing, terms, or conditions...">${rfq.commercial_remarks || ""}</textarea> </div>  ${(rfq.manufacturing_process === "press_parts" || !rfq.manufacturing_process) && renderTemplate`${renderComponent($$result2, "Fragment", Fragment, {}, { "default": async ($$result3) => renderTemplate` <div><label class="block text-xs font-medium mb-1.5">Press Tool Cost</label><input type="number" name="press_tool_cost"${addAttribute(rfq.press_tool_cost || "", "value")} min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div> <div><label class="block text-xs font-medium mb-1.5">Prototype Cost</label><input type="number" name="prototype_cost"${addAttribute(rfq.prototype_cost || "", "value")} min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div> <div><label class="block text-xs font-medium mb-1.5">Development Cost</label><input type="number" name="development_cost"${addAttribute(rfq.development_cost || "", "value")} min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div> ` })}`} ${rfq.manufacturing_process === "injection_molding" && renderTemplate`${renderComponent($$result2, "Fragment", Fragment, {}, { "default": async ($$result3) => renderTemplate` <div><label class="block text-xs font-medium mb-1.5">Mold Cost</label><input type="number" name="mold_cost"${addAttribute(rfq.mold_cost || "", "value")} min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div> <div><label class="block text-xs font-medium mb-1.5">Hot Runner Cost</label><input type="number" name="hot_runner_cost"${addAttribute(rfq.hot_runner_cost || "", "value")} min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div> <div><label class="block text-xs font-medium mb-1.5">Prototype Mold Cost</label><input type="number" name="prototype_mold_cost"${addAttribute(rfq.prototype_mold_cost || "", "value")} min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div> <div><label class="block text-xs font-medium mb-1.5">Development Cost</label><input type="number" name="development_cost"${addAttribute(rfq.development_cost || "", "value")} min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div> ` })}`} ${rfq.manufacturing_process === "machining" && renderTemplate`${renderComponent($$result2, "Fragment", Fragment, {}, { "default": async ($$result3) => renderTemplate` <div><label class="block text-xs font-medium mb-1.5">Fixture Cost</label><input type="number" name="fixture_cost"${addAttribute(rfq.fixture_cost || "", "value")} min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div> <div><label class="block text-xs font-medium mb-1.5">CNC Programming Cost</label><input type="number" name="cnc_programming_cost"${addAttribute(rfq.cnc_programming_cost || "", "value")} min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div> <div><label class="block text-xs font-medium mb-1.5">Development Cost</label><input type="number" name="development_cost"${addAttribute(rfq.development_cost || "", "value")} min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div> ` })}`} ${rfq.manufacturing_process === "fabrication" && renderTemplate`${renderComponent($$result2, "Fragment", Fragment, {}, { "default": async ($$result3) => renderTemplate` <div><label class="block text-xs font-medium mb-1.5">Jig / Fixture Cost</label><input type="number" name="jig_fixture_cost"${addAttribute(rfq.jig_fixture_cost || "", "value")} min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div> <div><label class="block text-xs font-medium mb-1.5">Development Cost</label><input type="number" name="development_cost"${addAttribute(rfq.development_cost || "", "value")} min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div> ` })}`} <div class="sm:col-span-2"> <label class="block text-xs font-medium mb-1.5">Upload Quotation PDF</label> ${quotationAttachment ? renderTemplate`<div class="flex items-center gap-2 p-2 bg-success/5 border border-success/20 rounded-lg"> <svg class="w-4 h-4 text-success shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg> <span class="text-xs text-success">${quotationAttachment.file_name}</span> </div>` : renderTemplate`<input type="file" name="quotation_pdf" accept=".pdf,application/pdf" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm file:mr-3 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-primary/10 file:text-primary hover:file:bg-primary/20">`} </div> </div> <div class="mt-4 flex items-center gap-3"> <button type="submit" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors">Save Commercial Info</button> </div> </form>  ${rfq.status === "quote_ready" && renderTemplate`<div class="px-4 pb-4 border-t border-border pt-4"> ${rfq.quoted_price && rfq.total_quote_value && rfq.quotation_reference ? renderTemplate`<form method="POST"> <input type="hidden" name="action" value="send_quotation"> <button type="submit" class="w-full px-4 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-semibold transition-colors flex items-center justify-center gap-2"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"></path></svg>
Send Quotation
</button> </form>` : renderTemplate`<div class="p-3 bg-amber-500/5 border border-amber-500/20 rounded-lg"> <p class="text-xs font-medium text-amber-400 mb-2">⚠️ Complete the following before sending:</p> <ul class="text-xs text-text-muted space-y-0.5"> ${!rfq.quoted_price && renderTemplate`<li>• Quoted Price Per Piece</li>`} ${!rfq.total_quote_value && renderTemplate`<li>• Total Quote Value</li>`} ${!rfq.quotation_reference && renderTemplate`<li>• Quotation Reference Number</li>`} </ul> </div>`} </div>`} </div>`, rfqNotes.results.length === 0 ? renderTemplate`<p class="text-sm text-text-muted py-2">No notes yet.</p>` : renderTemplate`<div class="space-y-3"> ${rfqNotes.results.map((n) => renderTemplate`<div class="group p-3 bg-surface-elevated rounded-lg relative"${addAttribute(n.id, "data-note-id")}> <div class="note-view"> <p class="text-sm whitespace-pre-wrap pr-16">${n.content}</p> <div class="flex items-center justify-between mt-2"> <p class="text-xs text-text-muted"> ${user.name} · ${(/* @__PURE__ */ new Date(n.created_at + "Z")).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} ${(/* @__PURE__ */ new Date(n.created_at + "Z")).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })} ${n.updated_at !== n.created_at && renderTemplate`<span class="italic"> (edited)</span>`} </p> <div class="hidden group-hover:flex gap-1"> <button type="button" class="note-edit-btn text-xs text-primary hover:underline">Edit</button> <form method="POST" class="inline" onsubmit="return confirm('Delete this note?')"> <input type="hidden" name="action" value="delete_note"> <input type="hidden" name="note_id"${addAttribute(n.id, "value")}> <button type="submit" class="text-xs text-danger hover:underline ml-2">Delete</button> </form> </div> </div> </div> <form method="POST" class="note-edit-form hidden"> <input type="hidden" name="action" value="edit_note"> <input type="hidden" name="note_id"${addAttribute(n.id, "value")}> <textarea name="content" rows="2" class="w-full px-3 py-2 bg-surface-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors resize-none mb-2">${n.content}</textarea> <div class="flex gap-2"> <button type="submit" class="px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium">Save</button> <button type="button" class="note-cancel-btn px-3 py-1.5 border border-border rounded-lg text-xs text-text-muted">Cancel</button> </div> </form> </div>`)} </div>`, attachments.results.length, attachments.results.length === 0 ? renderTemplate`<p class="text-sm text-text-muted">No attachments uploaded yet.</p>` : renderTemplate`<div class="space-y-2"> ${attachments.results.map((a) => renderTemplate`<div class="flex items-center justify-between p-3 bg-surface-elevated rounded-lg group"> <div class="min-w-0"> <p class="text-sm font-medium truncate">${a.file_name}</p> <p class="text-xs text-text-muted">${a.file_size < 1024 * 1024 ? `${(a.file_size / 1024).toFixed(1)} KB` : `${(a.file_size / (1024 * 1024)).toFixed(1)} MB`} · ${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleDateString("en-IN")}</p> </div> <div class="flex items-center gap-2 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"> <a${addAttribute(`/workspace/rfqs/${rfqId}/attachments/${a.id}?preview=1`, "href")} class="text-xs text-primary hover:underline">Preview</a> <a${addAttribute(`/workspace/rfqs/${rfqId}/attachments/${a.id}?download=1`, "href")} class="text-xs text-primary hover:underline">Download</a> <form method="POST" onsubmit="return confirm('Delete this attachment?')"> <input type="hidden" name="action" value="delete_attachment"> <input type="hidden" name="attachment_id"${addAttribute(a.id, "value")}> <button type="submit" class="text-xs text-danger hover:underline">Delete</button> </form> </div> </div>`)} </div>`, renderScript($$result2, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/index.astro?astro&type=script&index=0&lang.ts"), rfq.company_name ? renderTemplate`<div class="text-sm space-y-1 min-w-0"> <p class="font-medium break-words">${rfq.company_name}</p> ${rfq.contact_person && renderTemplate`<p class="text-text-muted break-words">${rfq.contact_person}</p>`} ${rfq.customer_email && renderTemplate`<p class="text-text-muted break-words">${rfq.customer_email}</p>`} ${rfq.phone && renderTemplate`<p class="text-text-muted break-words">${rfq.phone}</p>`} </div>` : renderTemplate`<p class="text-sm text-text-muted">No customer linked.</p>`, rfqActivity.results.length === 0 ? renderTemplate`<p class="text-sm text-text-muted">No activity yet.</p>` : renderTemplate`<div class="space-y-3 max-h-96 overflow-y-auto"> ${rfqActivity.results.map((a) => renderTemplate`<div class="flex gap-3 text-xs"> <div class="flex flex-col items-center"> <div${addAttribute(["w-2 h-2 rounded-full shrink-0 mt-1", a.type === "field_changed" ? "bg-warning" : a.type === "note_added" ? "bg-cyan-400" : a.type === "attachment_uploaded" || a.type === "attachment_deleted" ? "bg-purple-400" : "bg-primary"], "class:list")}></div> <div class="w-px h-full bg-border mt-1"></div> </div> <div class="pb-3"> <p class="text-text leading-relaxed">${a.description}</p> <p class="text-text-muted mt-0.5">${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} ${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })}</p> </div> </div>`)} </div>`, defineScriptVars({ isWonLost, isQuoteSent, rfqReceivedDate, costingBlocked, rfqId: rfq.id })) })}`;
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
