globalThis.process ??= {}; globalThis.process.env ??= {};
import { g as getWorkflowRole } from '../../../chunks/rbac_kD9lRziG.mjs';
export { renderers } from '../../../renderers.mjs';

const STAGE_OWNER = {
  rfq_received: "BD",
  rfq_preparation: "PD",
  department_reviews: "PD",
  development_consolidation: "PD",
  pricing_review: "PRICING",
  management_review: "MGMT",
  quote_ready: "PRICING",
  quote_submitted: "PRICING",
  won: "BD",
  lost: "BD",
  hold: "MGMT",
  cancelled: "MGMT"
};
const VALID_TRANSITIONS = {
  rfq_received: ["rfq_preparation"],
  rfq_preparation: ["department_reviews"],
  department_reviews: ["development_consolidation"],
  development_consolidation: ["pricing_review"],
  pricing_review: ["management_review"],
  management_review: ["quote_ready", "pricing_review"],
  quote_ready: ["quote_submitted"],
  quote_submitted: ["won", "lost", "hold", "cancelled"],
  won: [],
  lost: [],
  hold: ["quote_submitted"],
  cancelled: []
};
const VALID_TASK_TRANSITIONS = {
  assigned: ["in_progress"],
  in_progress: ["completed", "clarification_requested", "rejected"],
  completed: [],
  clarification_requested: ["in_progress"],
  rejected: [],
  overdue: ["in_progress", "completed"],
  revision_pending: ["assigned"]
};

function validateTransition(req) {
  const errors = [];
  const allowed = VALID_TRANSITIONS[req.from_status];
  if (!allowed || !allowed.includes(req.to_status)) {
    errors.push(`Transition from "${req.from_status}" to "${req.to_status}" is not permitted.`);
    return { allowed: false, errors };
  }
  const owner = STAGE_OWNER[req.from_status];
  const userCode = req.user_department.toUpperCase();
  if (userCode !== owner && userCode !== "ADMIN") {
    errors.push(`Only ${owner} department can advance from "${req.from_status}". Your department: ${req.user_department}.`);
  }
  return { allowed: errors.length === 0, errors };
}
function validateEntryConditions(to_status, ctx) {
  const errors = [];
  switch (to_status) {
    case "rfq_preparation":
      if (!ctx.has_customer) errors.push("Customer is required.");
      if (!ctx.has_rfq_number) errors.push("Internal RFQ number is required.");
      if (!ctx.has_received_date) errors.push("RFQ received date is required.");
      if (!ctx.has_due_date) errors.push("Quote due date is required.");
      if (!ctx.has_development_assignee) errors.push("Development engineer must be assigned.");
      break;
    case "department_reviews":
      if (!ctx.development_remarks_complete) errors.push("Development remarks must be completed.");
      if (!ctx.mandatory_fields_complete) errors.push("All mandatory fields must be filled.");
      if (!ctx.attachments_verified) errors.push("Attachments must be verified.");
      if (!ctx.has_department_targets) errors.push("Department target dates must be set.");
      break;
    case "development_consolidation":
      if (!ctx.all_dept_tasks_complete) {
        errors.push("All mandatory department tasks must be completed.");
        for (const dept of ctx.pending_dept_tasks) {
          errors.push(`  - ${dept}: task not completed`);
        }
      }
      break;
    case "pricing_review":
      if (!ctx.consolidation_complete) errors.push("Development consolidation must be complete.");
      break;
    case "management_review":
      if (!ctx.pricing_complete) errors.push("All pricing sections must be completed.");
      break;
    case "quote_ready":
      if (ctx.management_decision !== "approved") errors.push("Management approval is required.");
      break;
    case "quote_submitted":
      if (!ctx.quotation_uploaded) errors.push("Quotation document must be uploaded.");
      break;
  }
  return { allowed: errors.length === 0, errors };
}
function validateTaskTransition(req) {
  const errors = [];
  const allowed = VALID_TASK_TRANSITIONS[req.from_status];
  if (!allowed || !allowed.includes(req.to_status)) {
    errors.push(`Task cannot move from "${req.from_status}" to "${req.to_status}".`);
    return { allowed: false, errors };
  }
  if (req.to_status === "completed") {
    if (!req.remarks || req.remarks.trim().length === 0) {
      errors.push("Remarks are mandatory when completing a task.");
    }
  }
  if (req.to_status === "rejected") {
    if (!req.rejection_category) errors.push("Rejection category is required.");
    if (!req.rejection_reason || req.rejection_reason.trim().length === 0) errors.push("Rejection reason is required.");
    if (!req.remarks || req.remarks.trim().length === 0) errors.push("Remarks are mandatory for rejection.");
  }
  if (req.to_status === "clarification_requested") {
    if (!req.clarification_reason || req.clarification_reason.trim().length === 0) {
      errors.push("Clarification description is required.");
    }
  }
  return { allowed: errors.length === 0, errors };
}
function validateRevision(req) {
  const errors = [];
  const userCode = req.user_department.toUpperCase();
  if (userCode !== "BD" && userCode !== "ADMIN") {
    errors.push("Only Business Development can create revisions.");
  }
  if (!req.customer_revision || req.customer_revision.trim().length === 0) {
    errors.push("Customer revision reference is required.");
  }
  if (!req.revision_reason || req.revision_reason.trim().length === 0) {
    errors.push("Revision reason is required.");
  }
  if (!req.affected_department_ids || req.affected_department_ids.length === 0) {
    errors.push("At least one affected department must be selected.");
  }
  if (!req.has_documents) {
    errors.push("Revision documents must be attached.");
  }
  return { allowed: errors.length === 0, errors };
}

function id() {
  return crypto.randomUUID();
}
function now() {
  return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
async function transitionRfqStatus(db, rfqId, toStatus, userId, userDept, companyId, reason) {
  const rfq = await db.prepare(
    `SELECT current_status FROM rfqs WHERE id = ? AND company_id = ?`
  ).bind(rfqId, companyId).first();
  if (!rfq) return { success: false, errors: ["RFQ not found."] };
  const transReq = { from_status: rfq.current_status, to_status: toStatus, user_department: userDept};
  const transResult = validateTransition(transReq);
  if (!transResult.allowed) return { success: false, errors: transResult.errors };
  const ctx = await buildRfqContext(db, rfqId, companyId);
  const entryResult = validateEntryConditions(toStatus, ctx);
  if (!entryResult.allowed) return { success: false, errors: entryResult.errors };
  const ts = now();
  const stmts = [
    db.prepare(`UPDATE rfqs SET current_status = ?, updated_at = ? WHERE id = ? AND company_id = ?`).bind(toStatus, ts, rfqId, companyId),
    db.prepare(`INSERT INTO rfq_status_history (id, company_id, rfq_id, old_status, new_status, changed_by, change_reason, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(id(), companyId, rfqId, rfq.current_status, toStatus, userId, reason || null, ts),
    db.prepare(`INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, old_value, new_value, performed_by, performed_at) VALUES (?, ?, ?, 'rfq.status_changed', ?, ?, ?, ?)`).bind(id(), companyId, rfqId, JSON.stringify({ status: rfq.current_status }), JSON.stringify({ status: toStatus }), userId, ts)
  ];
  if (toStatus === "department_reviews") {
    const taskStmts = await createDepartmentTasks(db, rfqId, companyId, userId);
    stmts.push(...taskStmts);
  }
  await db.batch(stmts);
  return { success: true, errors: [] };
}
async function buildRfqContext(db, rfqId, companyId, toStatus) {
  const rfq = await db.prepare(
    `SELECT customer_id, internal_rfq_number, rfq_received_date, quote_due_date, assigned_development_user_id FROM rfqs WHERE id = ? AND company_id = ?`
  ).bind(rfqId, companyId).first();
  const targets = await db.prepare(
    `SELECT COUNT(*) as cnt FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ?`
  ).bind(rfqId, companyId).first();
  const tasks = await db.prepare(
    `SELECT dt.status, d.department_name FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id WHERE dt.rfq_id = ? AND dt.company_id = ?`
  ).bind(rfqId, companyId).all();
  const pendingTasks = (tasks.results || []).filter((t) => t.status !== "completed");
  const allComplete = (tasks.results || []).length > 0 && pendingTasks.length === 0;
  const pricing = await db.prepare(`SELECT id FROM rfq_pricing WHERE rfq_id = ?`).bind(rfqId).first();
  const quotation = await db.prepare(`SELECT id FROM rfq_attachments WHERE rfq_id = ? AND attachment_category = 'quotation'`).bind(rfqId).first();
  const mgmtDecision = await db.prepare(
    `SELECT new_status, change_reason FROM rfq_status_history WHERE rfq_id = ? AND old_status = 'management_review' ORDER BY changed_at DESC LIMIT 1`
  ).bind(rfqId).first();
  return {
    has_customer: !!rfq?.customer_id,
    has_rfq_number: !!rfq?.internal_rfq_number,
    has_received_date: !!rfq?.rfq_received_date,
    has_due_date: !!rfq?.quote_due_date,
    has_development_assignee: !!rfq?.assigned_development_user_id,
    has_department_targets: (targets?.cnt || 0) > 0,
    development_remarks_complete: true,
    mandatory_fields_complete: !!rfq?.customer_id && !!rfq?.quote_due_date,
    attachments_verified: true,
    all_dept_tasks_complete: allComplete,
    pending_dept_tasks: pendingTasks.map((t) => t.department_name),
    consolidation_complete: allComplete,
    pricing_complete: !!pricing,
    management_decision: mgmtDecision?.new_status === "quote_ready" ? "approved" : mgmtDecision?.new_status === "pricing_review" ? "rejected" : null,
    quotation_uploaded: !!quotation
  };
}
async function createDepartmentTasks(db, rfqId, companyId, assignedBy) {
  const targets = await db.prepare(
    `SELECT department_id, target_date FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ?`
  ).bind(rfqId, companyId).all();
  const stmts = [];
  const ts = now();
  for (const target of targets.results || []) {
    const assignee = await db.prepare(
      `SELECT u.id FROM users u
       LEFT JOIN departments d ON d.id = ? AND d.manager_id = u.id
       WHERE u.department_id = ? AND u.company_id = ? AND u.is_active = 1
       ORDER BY CASE WHEN d.manager_id = u.id THEN 0 ELSE 1 END
       LIMIT 1`
    ).bind(target.department_id, target.department_id, companyId).first();
    if (assignee) {
      const taskId = id();
      stmts.push(
        db.prepare(
          `INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, assigned_date, target_date, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'assigned', ?, ?)`
        ).bind(taskId, companyId, rfqId, target.department_id, assignee.id, assignedBy, ts, target.target_date, ts, ts)
      );
      stmts.push(
        db.prepare(
          `INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, created_at) VALUES (?, ?, ?, ?, 'task_assigned', 'New Task Assigned', ?, ?)`
        ).bind(id(), companyId, assignee.id, rfqId, "You have been assigned a department review task.", ts)
      );
      const email = await db.prepare(`SELECT email FROM users WHERE id = ?`).bind(assignee.id).first();
      if (email) {
        stmts.push(
          db.prepare(
            `INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at) VALUES (?, ?, ?, ?, 'task_assigned', 'New RFQ Review Task Assigned', 'pending', ?)`
          ).bind(id(), companyId, rfqId, email.email, ts)
        );
      }
    }
  }
  return stmts;
}
async function transitionTaskStatus(db, taskId, toStatus, userId, companyId, opts = {}) {
  const task = await db.prepare(
    `SELECT id, rfq_id, status, assigned_by, department_id FROM rfq_department_tasks WHERE id = ? AND company_id = ?`
  ).bind(taskId, companyId).first();
  if (!task) return { success: false, errors: ["Task not found."] };
  const req = {
    from_status: task.status,
    to_status: toStatus,
    remarks: opts.remarks,
    rejection_category: opts.rejection_category,
    rejection_reason: opts.rejection_reason,
    clarification_reason: opts.clarification_reason
  };
  const result = validateTaskTransition(req);
  if (!result.allowed) return { success: false, errors: result.errors };
  const ts = now();
  const stmts = [
    db.prepare(`UPDATE rfq_department_tasks SET status = ?, remarks = ?, rejection_reason = ?, clarification_reason = ?, updated_at = ? WHERE id = ? AND company_id = ?`).bind(toStatus, opts.remarks || null, opts.rejection_reason || null, opts.clarification_reason || null, ts, taskId, companyId),
    db.prepare(`INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, old_value, new_value, performed_by, performed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(id(), companyId, task.rfq_id, `task.${toStatus}`, JSON.stringify({ status: task.status }), JSON.stringify({ status: toStatus, remarks: opts.remarks }), userId, ts)
  ];
  if (toStatus === "completed") {
    stmts.push(db.prepare(`UPDATE rfq_department_tasks SET actual_completion_date = ? WHERE id = ?`).bind(ts, taskId));
  }
  if (toStatus === "rejected") {
    stmts.push(
      db.prepare(`INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, created_at) VALUES (?, ?, ?, ?, 'task_rejected', 'Task Rejected', ?, ?)`).bind(id(), companyId, task.assigned_by, task.rfq_id, `Task rejected: ${opts.rejection_reason}`, ts)
    );
  }
  if (toStatus === "clarification_requested") {
    stmts.push(
      db.prepare(`INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, created_at) VALUES (?, ?, ?, ?, 'clarification_requested', 'Clarification Needed', ?, ?)`).bind(id(), companyId, task.assigned_by, task.rfq_id, `Clarification requested: ${opts.clarification_reason}`, ts)
    );
  }
  await db.batch(stmts);
  return { success: true, errors: [] };
}
async function managementAction(db, rfqId, action, userId, companyId, reason) {
  if (action === "approve") {
    return transitionRfqStatus(db, rfqId, "quote_ready", userId, "MGMT", companyId, "Management approved");
  }
  if (action === "reject" || action === "rework") {
    if (!reason) return { success: false, errors: ["Rejection/rework reason is mandatory."] };
    return transitionRfqStatus(db, rfqId, "pricing_review", userId, "MGMT", companyId, reason);
  }
  return { success: false, errors: ["Invalid management action."] };
}
async function createRevision(db, rfqId, userId, userDept, companyId, data) {
  const req = { user_department: userDept, ...data };
  const result = validateRevision(req);
  if (!result.allowed) return { success: false, errors: result.errors };
  const rfq = await db.prepare(`SELECT revision_count FROM rfqs WHERE id = ? AND company_id = ?`).bind(rfqId, companyId).first();
  if (!rfq) return { success: false, errors: ["RFQ not found."] };
  const nextRev = rfq.revision_count + 1;
  const ts = now();
  const revId = id();
  const stmts = [
    db.prepare(`INSERT INTO rfq_revisions (id, company_id, rfq_id, revision_number, revision_reason, created_by, revision_date, affected_departments, revision_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`).bind(revId, companyId, rfqId, nextRev, data.revision_reason, userId, ts, JSON.stringify(data.affected_department_ids), ts),
    db.prepare(`UPDATE rfqs SET revision_count = ?, customer_revision = ?, updated_at = ? WHERE id = ? AND company_id = ?`).bind(nextRev, data.customer_revision, ts, rfqId, companyId),
    db.prepare(`INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by, performed_at) VALUES (?, ?, ?, 'rfq.revision_created', ?, ?, ?)`).bind(id(), companyId, rfqId, JSON.stringify({ revision: nextRev, reason: data.revision_reason }), userId, ts)
  ];
  for (const deptId of data.affected_department_ids) {
    stmts.push(
      db.prepare(`UPDATE rfq_department_tasks SET status = 'revision_pending', revision_required = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND department_id = ? AND status = 'completed'`).bind(ts, rfqId, companyId, deptId)
    );
  }
  await db.batch(stmts);
  return { success: true, errors: [], revision_number: nextRev };
}
async function recordOutcome(db, rfqId, outcome, userId, companyId, opts = {}) {
  const result = await transitionRfqStatus(db, rfqId, outcome, userId, "BD", companyId, opts.loss_reason);
  if (!result.success) return result;
  const ts = now();
  await db.batch([
    db.prepare(`INSERT INTO rfq_outcomes (id, company_id, rfq_id, outcome, outcome_date, loss_reason, business_value, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(id(), companyId, rfqId, outcome, ts, opts.loss_reason || null, opts.business_value || null, userId),
    db.prepare(`INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by, performed_at) VALUES (?, ?, ?, 'outcome.recorded', ?, ?, ?)`).bind(id(), companyId, rfqId, JSON.stringify({ outcome, value: opts.business_value }), userId, ts)
  ]);
  return { success: true, errors: [] };
}

const prerender = false;
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json" } });
const POST = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (!user.company_id) return json({ error: "No workspace" }, 403);
  const db = locals.runtime.env.DB;
  const body = await request.json();
  const { action } = body;
  try {
    const dept = getWorkflowRole(user).toUpperCase();
    if (action === "transition") {
      const result = await transitionRfqStatus(db, body.rfq_id, body.to_status, user.id, dept, user.company_id, body.reason);
      return json(result, result.success ? 200 : 400);
    }
    if (action === "task_transition") {
      const result = await transitionTaskStatus(db, body.task_id, body.to_status, user.id, user.company_id, body);
      return json(result, result.success ? 200 : 400);
    }
    if (action === "management_action") {
      const result = await managementAction(db, body.rfq_id, body.mgmt_action, user.id, user.company_id, body.reason);
      return json(result, result.success ? 200 : 400);
    }
    if (action === "revision") {
      const result = await createRevision(db, body.rfq_id, user.id, dept, user.company_id, body);
      return json(result, result.success ? 200 : 400);
    }
    if (action === "outcome") {
      const result = await recordOutcome(db, body.rfq_id, body.outcome, user.id, user.company_id, body);
      return json(result, result.success ? 200 : 400);
    }
    return json({ error: "Invalid action" }, 400);
  } catch (e) {
    return json({ error: e.message }, 500);
  }
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  POST,
  prerender
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
