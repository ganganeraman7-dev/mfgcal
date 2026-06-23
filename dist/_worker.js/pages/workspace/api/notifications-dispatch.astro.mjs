globalThis.process ??= {}; globalThis.process.env ??= {};
import { s as sendEmail } from '../../../chunks/email_C11lvzjh.mjs';
export { renderers } from '../../../renderers.mjs';

const ACTIVE_CHANNELS = ["in_app", "email"];
const REMINDER_SCHEDULE = [
  { days_before: 7, label: "7 days before due" },
  { days_before: 3, label: "3 days before due" },
  { days_before: 1, label: "1 day before due" },
  { days_before: 0, label: "Due today" }
];
const ESCALATION_MATRIX = [
  { overdue_days: 1, level: 1, targets: ["assigned_user"] },
  { overdue_days: 3, level: 2, targets: ["assigned_user", "department_head"] },
  { overdue_days: 5, level: 3, targets: ["assigned_user", "department_head", "product_development"] },
  { overdue_days: 7, level: 4, targets: ["assigned_user", "department_head", "product_development", "business_development"] },
  { overdue_days: 10, level: 5, targets: ["assigned_user", "department_head", "product_development", "business_development", "management"] }
];

const TEMPLATES = {
  rfq_created: {
    subject: "New RFQ Created: {{rfq_number}}",
    body: `<p>A new RFQ has been created.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Customer RFQ" customer_rfq_number}}{{row "Due Date" due_date}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">View RFQ →</a></p>`
  },
  rfq_assigned: {
    subject: "RFQ Assigned: {{rfq_number}} — {{department}}",
    body: `<p>You have been assigned a review task.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Target Date" target_date}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">View Task →</a></p>`
  },
  rfq_completed: {
    subject: "Review Completed: {{rfq_number}} — {{department}}",
    body: `<p>Department review has been completed.</p><table>{{row "RFQ Number" rfq_number}}{{row "Department" department}}{{row "Completed" completion_date}}{{row "Actual Days" actual_days}}{{row "Target Days" target_days}}{{row "Delay" delay_days}}</table><p><a href="{{rfq_link}}">View RFQ →</a></p>`
  },
  clarification_requested: {
    subject: "Clarification Needed: {{rfq_number}}",
    body: `<p>A department has requested clarification.</p><table>{{row "RFQ Number" rfq_number}}{{row "Department" department}}{{row "Requested By" assigned_user}}{{row "Reason" clarification_reason}}</table><p><a href="{{rfq_link}}">Respond →</a></p>`
  },
  clarification_resolved: {
    subject: "Clarification Resolved: {{rfq_number}}",
    body: `<p>Your clarification request has been resolved.</p><table>{{row "RFQ Number" rfq_number}}{{row "Remarks" remarks}}</table><p><a href="{{rfq_link}}">Continue Task →</a></p>`
  },
  rejected: {
    subject: "Task Rejected: {{rfq_number}} — {{department}}",
    body: `<p>A department task has been rejected.</p><table>{{row "RFQ Number" rfq_number}}{{row "Department" department}}{{row "Reason" rejection_reason}}{{row "Remarks" remarks}}</table><p><a href="{{rfq_link}}">Review →</a></p>`
  },
  revision_created: {
    subject: "Revision Created: {{rfq_number}} — Rev {{revision_number}}",
    body: `<p>A customer revision has been received.</p><table>{{row "RFQ Number" rfq_number}}{{row "Revision" revision_number}}{{row "Reason" remarks}}{{row "Customer" customer_name}}</table><p><a href="{{rfq_link}}">View Revision →</a></p>`
  },
  overdue_warning: {
    subject: "⚠️ Overdue: {{rfq_number}} — {{overdue_days}} days",
    body: `<p>Your task is overdue.</p><table>{{row "RFQ Number" rfq_number}}{{row "Department" department}}{{row "Target Date" target_date}}{{row "Overdue Days" overdue_days}}</table><p><a href="{{rfq_link}}">Take Action →</a></p>`
  },
  escalation_notice: {
    subject: "🚨 Escalation Level {{escalation_level}}: {{rfq_number}}",
    body: `<p>This RFQ requires immediate attention.</p><table>{{row "RFQ Number" rfq_number}}{{row "Overdue Days" overdue_days}}{{row "Escalation Level" escalation_level}}{{row "Department" department}}{{row "Assigned To" assigned_user}}</table><p><a href="{{rfq_link}}">Resolve Now →</a></p>`
  },
  management_approval_required: {
    subject: "Approval Required: {{rfq_number}}",
    body: `<p>An RFQ pricing is ready for your approval.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">Review & Approve →</a></p>`
  },
  management_approved: {
    subject: "✅ Approved: {{rfq_number}}",
    body: `<p>Management has approved the quotation.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}</table><p><a href="{{rfq_link}}">Prepare Quotation →</a></p>`
  },
  management_rejected: {
    subject: "❌ Rejected: {{rfq_number}}",
    body: `<p>Management has rejected the pricing.</p><table>{{row "RFQ Number" rfq_number}}{{row "Reason" rejection_reason}}{{row "Remarks" remarks}}</table><p><a href="{{rfq_link}}">Revise Pricing →</a></p>`
  },
  quote_submitted: {
    subject: "Quotation Submitted: {{rfq_number}}",
    body: `<p>Quotation has been sent to customer.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Submitted By" assigned_user}}</table><p><a href="{{rfq_link}}">View →</a></p>`
  },
  rfq_won: {
    subject: "🎉 RFQ Won: {{rfq_number}}",
    body: `<p>Congratulations! This RFQ has been awarded.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">View Details →</a></p>`
  },
  rfq_lost: {
    subject: "RFQ Lost: {{rfq_number}}",
    body: `<p>This RFQ has been marked as lost.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Reason" rejection_reason}}</table><p><a href="{{rfq_link}}">View Details →</a></p>`
  }
};
function renderVars(text, vars) {
  return text.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] || "—");
}
function renderRows(text, vars) {
  return text.replace(/\{\{row "([^"]+)" (\w+)\}\}/g, (_, label, key) => {
    const val = vars[key] || "—";
    return `<tr><td style="padding:8px 12px;color:#71717a;font-size:13px">${label}</td><td style="padding:8px 12px;font-size:13px;font-weight:500">${val}</td></tr>`;
  });
}
function renderTemplate(type, vars) {
  const tmpl = TEMPLATES[type];
  if (!tmpl) return null;
  const subject = renderVars(tmpl.subject, vars);
  const bodyContent = renderRows(renderVars(tmpl.body, vars), vars);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
<div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px">
<div style="margin-bottom:20px"><img src="https://mfgcal.com/favicon-96x96.png" width="32" height="32" alt="MfgCal" style="border-radius:6px"></div>
${bodyContent}
</div>
<p style="text-align:center;font-size:11px;color:#a1a1aa;margin:16px 0 0">MfgCal RFQ Tracker • <a href="https://mfgcal.com" style="color:#6366f1;text-decoration:none">mfgcal.com</a></p>
</div></body></html>`;
  return { subject, html };
}

function id() {
  return crypto.randomUUID();
}
function now() {
  return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
async function dispatch(db, env, payload) {
  const ts = now();
  const template = renderTemplate(payload.type, payload.vars);
  const title = template?.subject || payload.type.replace(/_/g, " ");
  const message = buildMessage(payload);
  for (const recipient of payload.recipients) {
    await db.prepare(
      `INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).bind(id(), payload.company_id, recipient.user_id, payload.rfq_id, payload.type, title, message, ts).run();
    if (ACTIVE_CHANNELS.includes("email") && template) {
      await db.prepare(
        `INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, retry_count, body_html) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, 0, ?)`
      ).bind(id(), payload.company_id, payload.rfq_id, recipient.email, payload.type, template.subject, ts, template.html).run();
    }
    await db.prepare(
      `INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by, performed_at) VALUES (?, ?, ?, 'notification.created', ?, ?, ?)`
    ).bind(id(), payload.company_id, payload.rfq_id, JSON.stringify({ type: payload.type, recipient: recipient.user_id }), payload.triggered_by, ts).run();
  }
}
function buildMessage(p) {
  const v = p.vars;
  const parts = [];
  if (v.rfq_number) parts.push(`RFQ: ${v.rfq_number}`);
  if (v.customer_name) parts.push(`Customer: ${v.customer_name}`);
  if (v.department) parts.push(`Dept: ${v.department}`);
  if (v.remarks) parts.push(v.remarks);
  return parts.join(" | ") || p.type.replace(/_/g, " ");
}

async function processNotificationCron(env) {
  const db = env.DB;
  let reminders = 0;
  let escalations = 0;
  reminders = await processReminders(db, env);
  escalations = await processEscalations(db, env);
  await processRfqOverdue(db, env);
  const emailResult = await processEmailQueue(db, env.BREVO_API_KEY);
  return { reminders, escalations, ...emailResult };
}
async function processReminders(db, env) {
  let count = 0;
  (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
  for (const schedule of REMINDER_SCHEDULE) {
    const dateExpr = schedule.days_before === 0 ? `date('now')` : `date('now', '+${schedule.days_before} days')`;
    const tasks = await db.prepare(`
      SELECT dt.id, dt.company_id, dt.rfq_id, dt.assigned_to, dt.target_date, dt.department_id,
             u.email, u.first_name || ' ' || u.last_name as name,
             r.internal_rfq_number, c.customer_name, d.department_name
      FROM rfq_department_tasks dt
      JOIN users u ON dt.assigned_to = u.id
      JOIN rfqs r ON dt.rfq_id = r.id
      JOIN customers cu ON r.customer_id = cu.id
      JOIN departments d ON dt.department_id = d.id
      LEFT JOIN customers c ON r.customer_id = c.id
      WHERE dt.status NOT IN ('completed', 'rejected', 'revision_pending')
      AND dt.target_date = ${dateExpr}
    `).all();
    for (const task of tasks.results || []) {
      await dispatch(db, env, {
        type: "overdue_warning",
        company_id: task.company_id,
        rfq_id: task.rfq_id,
        recipients: [{ user_id: task.assigned_to, email: task.email, name: task.name }],
        vars: {
          rfq_number: task.internal_rfq_number,
          customer_name: task.customer_name || "",
          department: task.department_name,
          target_date: task.target_date,
          overdue_days: String(schedule.days_before === 0 ? "Due Today" : `${schedule.days_before} days remaining`),
          rfq_link: `https://mfgcal.com/workspace/rfqs/${task.rfq_id}`
        },
        triggered_by: "system"
      });
      count++;
    }
  }
  return count;
}
async function processEscalations(db, env) {
  let count = 0;
  const overdueTasks = await db.prepare(`
    SELECT dt.id, dt.company_id, dt.rfq_id, dt.assigned_to, dt.assigned_by, dt.target_date, dt.department_id,
           u.email as user_email, u.first_name || ' ' || u.last_name as user_name,
           r.internal_rfq_number, d.department_code, d.department_name
    FROM rfq_department_tasks dt
    JOIN users u ON dt.assigned_to = u.id
    JOIN rfqs r ON dt.rfq_id = r.id
    JOIN departments d ON dt.department_id = d.id
    WHERE dt.status NOT IN ('completed', 'rejected', 'revision_pending')
    AND dt.target_date < date('now')
  `).all();
  for (const task of overdueTasks.results || []) {
    const overdueDays = Math.floor((Date.now() - new Date(task.target_date).getTime()) / 864e5);
    let matchedLevel = ESCALATION_MATRIX[0];
    for (const level of ESCALATION_MATRIX) {
      if (overdueDays >= level.overdue_days) matchedLevel = level;
    }
    const isExactMatch = ESCALATION_MATRIX.some((l) => l.overdue_days === overdueDays);
    if (!isExactMatch) continue;
    await db.prepare(`UPDATE rfq_department_tasks SET status = 'overdue', updated_at = datetime('now') WHERE id = ? AND status NOT IN ('completed','rejected','revision_pending')`).bind(task.id).run();
    const recipients = [];
    for (const target of matchedLevel.targets) {
      if (target === "assigned_user") {
        recipients.push({ user_id: task.assigned_to, email: task.user_email, name: task.user_name });
      } else if (target === "department_head") {
        const head = await db.prepare(`SELECT u.id as user_id, u.email, u.first_name || ' ' || u.last_name as name FROM users u WHERE u.department_id = ? AND u.is_active = 1 ORDER BY u.created_at LIMIT 1`).bind(task.department_id).first();
        if (head) recipients.push(head);
      } else if (target === "product_development") {
        const devs = await db.prepare(`SELECT u.id as user_id, u.email, u.first_name || ' ' || u.last_name as name FROM users u JOIN departments d ON u.department_id = d.id WHERE d.department_code = 'PD' AND u.company_id = ? AND u.is_active = 1`).bind(task.company_id).all();
        recipients.push(...devs.results || []);
      } else if (target === "business_development") {
        const bds = await db.prepare(`SELECT u.id as user_id, u.email, u.first_name || ' ' || u.last_name as name FROM users u JOIN departments d ON u.department_id = d.id WHERE d.department_code = 'BD' AND u.company_id = ? AND u.is_active = 1`).bind(task.company_id).all();
        recipients.push(...bds.results || []);
      } else if (target === "management") {
        const mgmt = await db.prepare(`SELECT u.id as user_id, u.email, u.first_name || ' ' || u.last_name as name FROM users u JOIN departments d ON u.department_id = d.id WHERE d.department_code = 'MGMT' AND u.company_id = ? AND u.is_active = 1`).bind(task.company_id).all();
        recipients.push(...mgmt.results || []);
      }
    }
    const seen = /* @__PURE__ */ new Set();
    const uniqueRecipients = recipients.filter((r) => {
      if (seen.has(r.user_id)) return false;
      seen.add(r.user_id);
      return true;
    });
    await dispatch(db, env, {
      type: "escalation_notice",
      company_id: task.company_id,
      rfq_id: task.rfq_id,
      recipients: uniqueRecipients,
      vars: {
        rfq_number: task.internal_rfq_number,
        department: task.department_name,
        assigned_user: task.user_name,
        target_date: task.target_date,
        overdue_days: String(overdueDays),
        escalation_level: String(matchedLevel.level),
        rfq_link: `https://mfgcal.com/workspace/rfqs/${task.rfq_id}`
      },
      triggered_by: "system"
    });
    count++;
  }
  return count;
}
async function processRfqOverdue(db, env) {
  const overdueRfqs = await db.prepare(`
    SELECT r.id, r.company_id, r.internal_rfq_number, r.rfq_owner_id, r.quote_due_date,
           u.email, u.first_name || ' ' || u.last_name as name, c.customer_name
    FROM rfqs r JOIN users u ON r.rfq_owner_id = u.id LEFT JOIN customers c ON r.customer_id = c.id
    WHERE r.quote_due_date = date('now', '-1 day')
    AND r.current_status NOT IN ('won','lost','cancelled','quote_submitted')
  `).all();
  for (const rfq of overdueRfqs.results || []) {
    await dispatch(db, env, {
      type: "overdue_warning",
      company_id: rfq.company_id,
      rfq_id: rfq.id,
      recipients: [{ user_id: rfq.rfq_owner_id, email: rfq.email, name: rfq.name }],
      vars: { rfq_number: rfq.internal_rfq_number, customer_name: rfq.customer_name || "", due_date: rfq.quote_due_date, rfq_link: `https://mfgcal.com/workspace/rfqs/${rfq.id}` },
      triggered_by: "system"
    });
  }
}
async function processEmailQueue(db, apiKey) {
  let sent = 0, failed = 0;
  const pending = await db.prepare(
    `SELECT id, recipient_email, subject, body_html, retry_count FROM email_queue WHERE status IN ('pending', 'retrying') ORDER BY created_at LIMIT 50`
  ).all();
  for (const email of pending.results || []) {
    const result = await sendEmail(apiKey, { to: email.recipient_email, subject: email.subject, html: email.body_html });
    if (result.success) {
      await db.prepare(`UPDATE email_queue SET status = 'sent', sent_at = datetime('now') WHERE id = ?`).bind(email.id).run();
      sent++;
    } else {
      const newRetry = email.retry_count + 1;
      const newStatus = newRetry >= 3 ? "failed" : "retrying";
      await db.prepare(`UPDATE email_queue SET status = ?, retry_count = ? WHERE id = ?`).bind(newStatus, newRetry, email.id).run();
      failed++;
    }
  }
  return { emails_sent: sent, emails_failed: failed };
}

const prerender = false;
const POST = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return new Response("Unauthorized", { status: 401 });
  const db = locals.runtime.env.DB;
  const body = await request.json();
  const { action } = body;
  try {
    let result;
    if (action === "dispatch") {
      const { type, rfq_id, recipient_id, message } = body;
      result = await dispatch(db, { type, rfq_id, recipient_id, message, sender_id: user.id, company_id: user.company_id });
    } else if (action === "process_cron") {
      result = await processNotificationCron(db, user.company_id);
    } else {
      return new Response(JSON.stringify({ ok: false, error: "Unknown action" }), { headers: { "Content-Type": "application/json" } });
    }
    return new Response(JSON.stringify({ ok: true, ...result }), { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: e.message }), { headers: { "Content-Type": "application/json" } });
  }
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  POST,
  prerender
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
