globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/workflow/timeline.ts
/** Map screen_key to human-readable activity name for the planning grid */
var SCREEN_KEY_ACTIVITIES = {
	intake_form: "RFQ Creation",
	document_review: "Department Review",
	consolidation: "Technical Consolidation",
	cost_entry: "Cost Entry",
	management_approval: "Approval",
	quote_preparation: "Quote Preparation & Customer Submission",
	submission: "Customer Follow-up / Won-Lost"
};
/** For the first non-parallel document_review step (PD initial), use a specific label */
function resolveActivity(step, allSteps) {
	const base = SCREEN_KEY_ACTIVITIES[step.screen_key || "document_review"] || "Review";
	if (step.screen_key === "document_review" && !step.is_parallel) {
		const seqDocReviewSteps = allSteps.filter((s) => s.screen_key === "document_review" && !s.is_parallel);
		if (seqDocReviewSteps.length > 0 && seqDocReviewSteps[0].sequence === step.sequence) return "Initial Technical Review";
	}
	return base;
}
function addDays(date, days) {
	const d = /* @__PURE__ */ new Date(date + "T00:00:00Z");
	d.setUTCDate(d.getUTCDate() + days);
	return d.toISOString().slice(0, 10);
}
/**
* Calculate timeline by backward scheduling from submission date.
*
* The quote_preparation step targets the submission date (it IS the submission).
* Steps after quote_preparation (e.g. BD follow-up) are post-submission activities
* and are scheduled forward from the submission date.
*/
function calculateTimeline(steps, submissionDate, rfqReceivedDate) {
	const sortedBySeq = [...steps].sort((a, b) => a.sequence - b.sequence);
	const quotePrepIdx = sortedBySeq.findIndex((s) => s.screen_key === "quote_preparation");
	let preSubmissionSteps;
	let postSubmissionSteps;
	if (quotePrepIdx >= 0) {
		preSubmissionSteps = sortedBySeq.slice(0, quotePrepIdx);
		postSubmissionSteps = sortedBySeq.slice(quotePrepIdx + 1);
	} else {
		preSubmissionSteps = sortedBySeq;
		postSubmissionSteps = [];
	}
	const result = [];
	const preReversed = [...preSubmissionSteps].sort((a, b) => b.sequence - a.sequence);
	let cursor = submissionDate;
	const processed = /* @__PURE__ */ new Set();
	for (const step of preReversed) {
		const idx = preReversed.indexOf(step);
		if (processed.has(idx)) continue;
		if (step.is_parallel && step.parallel_group !== null) {
			const group = preReversed.filter((s) => s.parallel_group === step.parallel_group);
			const maxDuration = Math.max(...group.map((s) => Math.max(s.duration_days, 1)));
			const targetDate = addDays(cursor, -maxDuration);
			for (const member of group) {
				processed.add(preReversed.indexOf(member));
				result.push({
					...member,
					target_date: targetDate,
					activity: resolveActivity(member, steps)
				});
			}
			cursor = targetDate;
		} else {
			const duration = Math.max(step.duration_days, 1);
			const targetDate = addDays(cursor, -duration);
			processed.add(idx);
			result.push({
				...step,
				target_date: targetDate,
				activity: resolveActivity(step, steps)
			});
			cursor = targetDate;
		}
	}
	if (quotePrepIdx >= 0) {
		const quotePrepStep = sortedBySeq[quotePrepIdx];
		result.push({
			...quotePrepStep,
			target_date: submissionDate,
			activity: resolveActivity(quotePrepStep, steps)
		});
	}
	let postCursor = submissionDate;
	for (const step of postSubmissionSteps) {
		const duration = Math.max(step.duration_days, 1);
		const targetDate = addDays(postCursor, duration);
		result.push({
			...step,
			target_date: targetDate,
			activity: resolveActivity(step, steps)
		});
		postCursor = targetDate;
	}
	return result.sort((a, b) => a.sequence - b.sequence);
}
/**
* Calculate timeline with validation.
* Returns both the timeline and whether it satisfies the rfq_received_date constraint.
*/
function calculateTimelineWithValidation(steps, submissionDate, rfqReceivedDate) {
	const timeline = calculateTimeline(steps, submissionDate, rfqReceivedDate);
	if (rfqReceivedDate && timeline.length > 0) {
		const earliestDate = timeline[0].target_date;
		if (earliestDate < rfqReceivedDate) return {
			timeline,
			valid: false,
			error: `The selected Quote Submission Date cannot accommodate the configured workflow durations. The earliest step would start on ${earliestDate}, which is before the RFQ Received Date (${rfqReceivedDate}). Please select a later submission date.`
		};
	}
	return {
		timeline,
		valid: true
	};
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
		const { project_id: projId, submission_date, rfq_received_date } = body;
		if (!projId || !submission_date) return json({ error: "project_id and submission_date required" }, 400);
		const defaultTemplate = await db.prepare(`SELECT id FROM workflow_templates WHERE company_id = ? AND is_active = 1 ORDER BY is_default DESC, name LIMIT 1`).bind(user.company_id).first();
		if (!defaultTemplate) return json({ error: "No active workflow template found. Please create one in Settings → Workflow Templates." }, 400);
		const { results: templateSteps } = await db.prepare(`SELECT department_id, department_name, sequence, duration_days, is_parallel, parallel_group, screen_key
       FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence`).bind(defaultTemplate.id).all();
		if (!templateSteps || templateSteps.length === 0) return json({ error: "Workflow template has no steps configured." }, 400);
		const ownerMap = {};
		const ownerByName = {};
		try {
			const { results: teamRows } = await db.prepare(`SELECT ptm.department_id, d.department_name, ptm.primary_owner_id, u.name as owner_name
         FROM project_team_mappings ptm
         JOIN departments d ON ptm.department_id = d.id
         JOIN users u ON ptm.primary_owner_id = u.id
         WHERE ptm.project_id = ? AND ptm.company_id = ?`).bind(projId, user.company_id).all();
			for (const row of teamRows || []) {
				ownerMap[row.department_id] = {
					owner_id: row.primary_owner_id,
					owner_name: row.owner_name
				};
				if (row.department_name) ownerByName[row.department_name.toLowerCase()] = {
					owner_id: row.primary_owner_id,
					owner_name: row.owner_name
				};
			}
		} catch {}
		if (Object.keys(ownerMap).length === 0) return json({ error: "No team mapping found for this project. Please configure the Team in the Project's Team tab." }, 400);
		const { timeline, valid, error } = calculateTimelineWithValidation(templateSteps.map((s) => ({
			department_id: s.department_id,
			department_name: s.department_name,
			sequence: s.sequence,
			duration_days: s.duration_days || 1,
			is_parallel: s.is_parallel === 1,
			parallel_group: s.parallel_group,
			screen_key: s.screen_key || "document_review"
		})), submission_date, rfq_received_date || void 0);
		return json({
			timeline: timeline.map((step) => {
				const owner = ownerMap[step.department_id] || ownerByName[step.department_name.toLowerCase()];
				return {
					...step,
					owner_id: owner?.owner_id || null,
					owner_name: owner?.owner_name || null
				};
			}),
			valid,
			error: error || void 0
		});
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
