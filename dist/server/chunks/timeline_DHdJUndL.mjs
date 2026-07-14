globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/workflow/timeline.ts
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
			const maxDuration = Math.max(...group.map((s) => Math.max(s.duration_days, 1)));
			const targetDate = addDays(cursor, -maxDuration);
			for (const member of group) {
				processed.add(sorted.indexOf(member));
				result.push({
					...member,
					target_date: targetDate
				});
			}
			cursor = targetDate;
		} else {
			const duration = Math.max(step.duration_days, 1);
			const targetDate = addDays(cursor, -duration);
			processed.add(sorted.indexOf(step));
			result.push({
				...step,
				target_date: targetDate
			});
			cursor = targetDate;
		}
	}
	return result.sort((a, b) => a.sequence - b.sequence);
}
function recalculateFromOverride(steps, changedIndex, newDate) {
	const updated = steps.map((s) => ({ ...s }));
	updated[changedIndex].target_date = newDate;
	const changedSequence = updated[changedIndex].sequence;
	const downstream = updated.map((s, i) => ({
		step: s,
		index: i
	})).filter(({ step }) => step.sequence > changedSequence).sort((a, b) => a.step.sequence - b.step.sequence);
	if (downstream.length === 0) return updated;
	let cursor = addDays(updated[changedIndex].target_date, Math.max(updated[changedIndex].duration_days, 1));
	const processed = /* @__PURE__ */ new Set();
	for (const { step, index } of downstream) {
		if (processed.has(index)) continue;
		if (step.is_parallel && step.parallel_group !== null) {
			const group = downstream.filter((d) => d.step.parallel_group === step.parallel_group);
			for (const member of group) {
				processed.add(member.index);
				updated[member.index].target_date = cursor;
			}
			const maxDuration = Math.max(...group.map((d) => Math.max(d.step.duration_days, 1)));
			cursor = addDays(cursor, maxDuration);
		} else {
			processed.add(index);
			updated[index].target_date = cursor;
			cursor = addDays(cursor, Math.max(step.duration_days, 1));
		}
	}
	return updated;
}
//#endregion
//#region src/pages/workspace/api/timeline.ts
var timeline_exports = /* @__PURE__ */ __exportAll({
	POST: () => POST,
	prerender: () => false
});
var json = (d, s = 200) => new Response(JSON.stringify(d), {
	status: s,
	headers: { "Content-Type": "application/json" }
});
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const db = env.DB;
	const body = await request.json();
	const { action } = body;
	if (action === "calculate") {
		const { template_id, submission_date, project_id } = body;
		if (!template_id || !submission_date) return json({ error: "template_id and submission_date required" }, 400);
		const rows = await db.prepare(`SELECT department_id, department_name, sequence, duration_days, is_parallel, parallel_group
       FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence`).bind(template_id).all();
		if (!rows.results.length) return json({ error: "Template has no steps" }, 404);
		let teamMap = {};
		let resolvedProjectId = project_id || null;
		if (!resolvedProjectId) try {
			const defaultProject = await db.prepare(`SELECT id FROM projects WHERE company_id = ? LIMIT 1`).bind(user.company_id).first();
			if (defaultProject) resolvedProjectId = defaultProject.id;
		} catch {}
		if (resolvedProjectId) try {
			const team = await db.prepare(`SELECT ptm.department_id, ptm.primary_owner_id, u1.name as primary_name,
                  ptm.backup_owner_id, u2.name as backup_name
           FROM project_team_mappings ptm
           JOIN users u1 ON ptm.primary_owner_id = u1.id
           LEFT JOIN users u2 ON ptm.backup_owner_id = u2.id
           WHERE ptm.project_id = ? AND ptm.company_id = ?`).bind(resolvedProjectId, user.company_id).all();
			for (const m of team.results || []) teamMap[m.department_id] = {
				user_id: m.primary_owner_id,
				user_name: m.primary_name,
				backup_id: m.backup_owner_id || null,
				backup_name: m.backup_name || null
			};
		} catch {}
		const timeline = calculateTimeline(rows.results.map((r) => ({
			department_id: r.department_id,
			department_name: r.department_name,
			sequence: r.sequence,
			duration_days: r.duration_days || 1,
			is_parallel: r.is_parallel === 1,
			parallel_group: r.parallel_group
		})), submission_date);
		const { results: deptRows } = await db.prepare(`SELECT id, department_name FROM departments WHERE company_id = ?`).bind(user.company_id).all();
		const deptNameToId = {};
		for (const d of deptRows || []) deptNameToId[d.department_name] = d.id;
		return json({ timeline: timeline.map((step) => {
			const resolvedDeptId = deptNameToId[step.department_name] || step.department_id;
			const ptm = teamMap[resolvedDeptId] || teamMap[step.department_id];
			return {
				...step,
				department_id: resolvedDeptId,
				owner_id: ptm?.user_id || null,
				owner_name: ptm?.user_name || null,
				backup_owner_id: ptm?.backup_id || null,
				backup_owner_name: ptm?.backup_name || null
			};
		}) });
	}
	if (action === "calculate_from_project") {
		const { project_id: projId, submission_date } = body;
		if (!projId || !submission_date) return json({ error: "project_id and submission_date required" }, 400);
		const { results: teamRows } = await db.prepare(`SELECT ptm.department_id, d.department_name, d.department_code, ptm.primary_owner_id, u.name as owner_name
       FROM project_team_mappings ptm
       JOIN departments d ON ptm.department_id = d.id
       JOIN users u ON ptm.primary_owner_id = u.id
       WHERE ptm.project_id = ? AND ptm.company_id = ?
       ORDER BY d.department_name`).bind(projId, user.company_id).all();
		if (!teamRows || teamRows.length === 0) return json({ error: "No team mapping found for this project. Please configure the Team in the Project's Team tab." }, 400);
		const defaultTemplate = await db.prepare(`SELECT id FROM workflow_templates WHERE company_id = ? AND is_active = 1 ORDER BY is_default DESC, name LIMIT 1`).bind(user.company_id).first();
		let deptDurations = {};
		if (defaultTemplate) {
			const { results: templateSteps } = await db.prepare(`SELECT department_id, department_name, sequence, duration_days, is_parallel, parallel_group
         FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence`).bind(defaultTemplate.id).all();
			for (const s of templateSteps || []) {
				deptDurations[s.department_id] = {
					sequence: s.sequence,
					duration_days: s.duration_days || 1,
					is_parallel: s.is_parallel === 1,
					parallel_group: s.parallel_group
				};
				deptDurations[s.department_name] = {
					sequence: s.sequence,
					duration_days: s.duration_days || 1,
					is_parallel: s.is_parallel === 1,
					parallel_group: s.parallel_group
				};
			}
		}
		const DEPT_ORDER = [
			"Business Development",
			"Product Development",
			"Manufacturing Engineering",
			"Tool Engineering",
			"Material",
			"Sourcing",
			"Customer Pricing",
			"Management"
		];
		const PARALLEL_DEPTS = /* @__PURE__ */ new Set([
			"Manufacturing Engineering",
			"Tool Engineering",
			"Material",
			"Sourcing"
		]);
		const steps = teamRows.map((row, idx) => {
			const tmpl = deptDurations[row.department_id] || deptDurations[row.department_name];
			const isParallel = PARALLEL_DEPTS.has(row.department_name);
			return {
				department_id: row.department_id,
				department_name: row.department_name,
				sequence: tmpl?.sequence ?? (DEPT_ORDER.indexOf(row.department_name) + 1 || idx + 1),
				duration_days: tmpl?.duration_days ?? 1,
				is_parallel: tmpl?.is_parallel ?? isParallel,
				parallel_group: tmpl?.parallel_group ?? (isParallel ? 1 : null)
			};
		});
		steps.sort((a, b) => a.sequence - b.sequence);
		return json({ timeline: calculateTimeline(steps, submission_date).map((step) => {
			const teamRow = teamRows.find((t) => t.department_id === step.department_id);
			return {
				...step,
				owner_id: teamRow?.primary_owner_id || null,
				owner_name: teamRow?.owner_name || null
			};
		}) });
	}
	if (action === "recalculate") {
		const { steps, changed_index, new_date } = body;
		if (!steps || changed_index == null || !new_date) return json({ error: "steps, changed_index, new_date required" }, 400);
		return json({ timeline: recalculateFromOverride(steps, changed_index, new_date) });
	}
	if (action === "get_team") {
		const { project_id } = body;
		if (!project_id) return json({ error: "project_id required" }, 400);
		try {
			return json({ team: (await db.prepare(`SELECT ptm.department_id, d.department_name, ptm.primary_owner_id, u1.name as primary_name,
                ptm.backup_owner_id, u2.name as backup_name
         FROM project_team_mappings ptm
         JOIN departments d ON ptm.department_id = d.id
         JOIN users u1 ON ptm.primary_owner_id = u1.id
         LEFT JOIN users u2 ON ptm.backup_owner_id = u2.id
         WHERE ptm.project_id = ? AND ptm.company_id = ?`).bind(project_id, user.company_id).all()).results || [] });
		} catch {
			return json({ team: [] });
		}
	}
	if (action === "get_users") try {
		return json({ users: (await db.prepare(`SELECT id, name FROM users WHERE company_id = ? AND status = 'active' ORDER BY name`).bind(user.company_id).all()).results || [] });
	} catch {
		return json({ users: [] });
	}
	if (action === "get_department_users") {
		const { department_id, project_id: projId } = body;
		if (!department_id) return json({ error: "department_id required" }, 400);
		if (projId) try {
			const ptmRes = await db.prepare(`SELECT ptm.primary_owner_id as id, u.name,
           (SELECT COUNT(*) FROM rfq_department_tasks rdt WHERE rdt.assigned_to = u.id AND rdt.status IN ('assigned','in_progress')) as active_rfqs
           FROM project_team_mappings ptm
           JOIN users u ON ptm.primary_owner_id = u.id
           WHERE ptm.department_id = ? AND ptm.project_id = ? AND ptm.company_id = ?
           UNION
           SELECT ptm.backup_owner_id as id, u.name,
           (SELECT COUNT(*) FROM rfq_department_tasks rdt WHERE rdt.assigned_to = u.id AND rdt.status IN ('assigned','in_progress')) as active_rfqs
           FROM project_team_mappings ptm
           JOIN users u ON ptm.backup_owner_id = u.id
           WHERE ptm.department_id = ? AND ptm.project_id = ? AND ptm.company_id = ? AND ptm.backup_owner_id IS NOT NULL`).bind(department_id, projId, user.company_id, department_id, projId, user.company_id).all();
			if (ptmRes.results && ptmRes.results.length > 0) return json({ users: ptmRes.results });
		} catch {}
		try {
			return json({ users: (await db.prepare(`SELECT u.id, u.name,
         (SELECT COUNT(*) FROM rfq_department_tasks rdt WHERE rdt.assigned_to = u.id AND rdt.status IN ('assigned','in_progress')) as active_rfqs
         FROM users u WHERE u.company_id = ? AND u.status = 'active' ORDER BY u.name`).bind(user.company_id).all()).results || [] });
		} catch {
			return json({ users: [] });
		}
	}
	if (action === "override_owner") {
		const { rfq_id, department_id, original_owner_id, new_owner_id, reason } = body;
		if (!rfq_id || !department_id || !new_owner_id) return json({ error: "rfq_id, department_id, new_owner_id required" }, 400);
		try {
			const id = crypto.randomUUID();
			await db.prepare(`INSERT INTO rfq_owner_overrides (id, rfq_id, department_id, original_owner_id, new_owner_id, changed_by, reason) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(rfq_id, department_id) DO UPDATE SET original_owner_id=excluded.original_owner_id, new_owner_id=excluded.new_owner_id, changed_by=excluded.changed_by, reason=excluded.reason, changed_at=datetime('now')`).bind(id, rfq_id, department_id, original_owner_id || null, new_owner_id, user.id, reason || null).run();
		} catch {}
		try {
			await db.prepare(`INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'owner_changed', 'rfq', ?, ?, ?)`).bind(crypto.randomUUID(), user.id, rfq_id, `Owner changed for department ${department_id}`, JSON.stringify({
				department_id,
				original_owner_id,
				new_owner_id,
				reason
			})).run();
		} catch {}
		return json({ success: true });
	}
	return json({ error: "Invalid action" }, 400);
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/timeline@_@ts
var page = () => timeline_exports;
//#endregion
export { page };
