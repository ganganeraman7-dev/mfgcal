globalThis.process ??= {}; globalThis.process.env ??= {};
export { renderers } from '../../../renderers.mjs';

function addDays(date, days) {
  const d = /* @__PURE__ */ new Date(date + "T00:00:00");
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
function calculateTimeline(steps, submissionDate) {
  const sorted = [...steps].sort((a, b) => b.sequence - a.sequence);
  const result = [];
  let cursor = submissionDate;
  const processed = /* @__PURE__ */ new Set();
  for (const step of sorted) {
    if (processed.has(sorted.indexOf(step))) continue;
    if (step.is_parallel && step.parallel_group !== null) {
      const group = sorted.filter((s) => s.parallel_group === step.parallel_group);
      const maxDuration = Math.max(...group.map((s) => s.duration_days));
      const targetDate = addDays(cursor, -(maxDuration - 1));
      for (const member of group) {
        processed.add(sorted.indexOf(member));
        result.push({ ...member, target_date: targetDate });
      }
      cursor = addDays(targetDate, -1);
    } else {
      const targetDate = addDays(cursor, -(step.duration_days - 1));
      processed.add(sorted.indexOf(step));
      result.push({ ...step, target_date: targetDate });
      cursor = addDays(targetDate, -1);
    }
  }
  return result.sort((a, b) => a.sequence - b.sequence);
}
function recalculateFromOverride(steps, changedIndex, newDate) {
  const updated = steps.map((s) => ({ ...s }));
  updated[changedIndex].target_date = newDate;
  const changedSequence = updated[changedIndex].sequence;
  const downstream = updated.map((s, i) => ({ step: s, index: i })).filter(({ step }) => step.sequence > changedSequence).sort((a, b) => a.step.sequence - b.step.sequence);
  if (downstream.length === 0) return updated;
  let cursor = addDays(updated[changedIndex].target_date, updated[changedIndex].duration_days);
  const processed = /* @__PURE__ */ new Set();
  for (const { step, index } of downstream) {
    if (processed.has(index)) continue;
    if (step.is_parallel && step.parallel_group !== null) {
      const group = downstream.filter((d) => d.step.parallel_group === step.parallel_group);
      for (const member of group) {
        processed.add(member.index);
        updated[member.index].target_date = cursor;
      }
      const maxDuration = Math.max(...group.map((d) => d.step.duration_days));
      cursor = addDays(cursor, maxDuration);
    } else {
      processed.add(index);
      updated[index].target_date = cursor;
      cursor = addDays(cursor, step.duration_days);
    }
  }
  return updated;
}

const prerender = false;
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json" } });
const POST = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: "Unauthorized" }, 401);
  const db = locals.runtime.env.DB;
  const body = await request.json();
  const { action } = body;
  if (action === "calculate") {
    const { template_id, submission_date } = body;
    if (!template_id || !submission_date) return json({ error: "template_id and submission_date required" }, 400);
    const rows = await db.prepare(
      `SELECT department_id, department_name, sequence, duration_days, is_parallel, parallel_group FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence`
    ).bind(template_id).all();
    if (!rows.results.length) return json({ error: "Template has no steps" }, 404);
    const steps = rows.results.map((r) => ({
      department_id: r.department_id,
      department_name: r.department_name,
      sequence: r.sequence,
      duration_days: r.duration_days || 0,
      is_parallel: r.is_parallel === 1,
      parallel_group: r.parallel_group
    }));
    const timeline = calculateTimeline(steps, submission_date);
    return json({ timeline });
  }
  if (action === "recalculate") {
    const { steps, changed_index, new_date } = body;
    if (!steps || changed_index == null || !new_date) return json({ error: "steps, changed_index, new_date required" }, 400);
    const result = recalculateFromOverride(steps, changed_index, new_date);
    return json({ timeline: result });
  }
  if (action === "get_team") {
    const { customer_id } = body;
    if (!customer_id) return json({ error: "customer_id required" }, 400);
    try {
      const res = await db.prepare(
        `SELECT ctm.department_name, ctm.user_id, u.first_name || ' ' || u.last_name as user_name FROM customer_team_mappings ctm JOIN users u ON ctm.user_id = u.id WHERE ctm.company_id = ? AND ctm.customer_id = ?`
      ).bind(user.company_id, customer_id).all();
      return json({ team: res.results || [] });
    } catch {
      return json({ team: [] });
    }
  }
  if (action === "get_users") {
    try {
      const res = await db.prepare(
        `SELECT id, first_name || ' ' || last_name as name FROM users WHERE company_id = ? AND is_active = 1 ORDER BY first_name`
      ).bind(user.company_id).all();
      return json({ users: res.results || [] });
    } catch {
      return json({ users: [] });
    }
  }
  return json({ error: "Invalid action" }, 400);
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  POST,
  prerender
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
