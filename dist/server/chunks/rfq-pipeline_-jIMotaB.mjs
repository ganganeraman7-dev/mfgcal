globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { i as WORKFLOW_MATRIX, n as STAGE_ALIASES$1 } from "./ownership-matrix_5HAfNofL.mjs";
//#region src/lib/rfq-pipeline.ts
var rfq_pipeline_exports = /* @__PURE__ */ __exportAll({
	BACKWARD_MSG: () => BACKWARD_MSG,
	OWNER_MAP: () => OWNER_MAP,
	PIPELINE_STAGES: () => PIPELINE_STAGES,
	STAGE_LABELS: () => STAGE_LABELS,
	advanceWorkflow: () => advanceWorkflow,
	areParallelReviewsComplete: () => areParallelReviewsComplete,
	autoAdvanceIfParallelComplete: () => autoAdvanceIfParallelComplete,
	canTransition: () => canTransition,
	generateRfqNumber: () => generateRfqNumber,
	getStageLabel: () => getStageLabel
});
/**
* RFQ Pipeline stage progression rules (SaaS-Ready).
* No hardcoded review departments. Parallel reviews are dynamic from DB.
*/
var PIPELINE_STAGES = [
	"new",
	"reviewing",
	"parallel_review",
	"consolidation",
	"costing",
	"management_review",
	"quote_ready",
	"quote_sent",
	"won",
	"lost",
	"cancelled",
	"archived"
];
var VALID_TRANSITIONS = Object.fromEntries(PIPELINE_STAGES.map((s) => [s, WORKFLOW_MATRIX[s]?.next ?? []]));
function canTransition(from, to) {
	return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}
var STAGE_LABELS = Object.fromEntries(PIPELINE_STAGES.map((s) => [s, WORKFLOW_MATRIX[s]?.label ?? s]));
/**
* Legacy / refactor-era status values mapped onto the canonical pipeline stage,
* so every surface (list, detail, dashboard, timeline, queue) renders the SAME label.
* Sourced from the single Workflow Ownership Matrix.
*/
var STAGE_ALIASES = STAGE_ALIASES$1;
/**
* SINGLE SOURCE OF TRUTH for the human-readable workflow stage label.
* All pages MUST use this so the same RFQ always shows the same stage everywhere.
*/
function getStageLabel(status) {
	if (!status) return "—";
	return STAGE_LABELS[STAGE_ALIASES[status] || status] || status.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}
/** Generate auto RFQ number: RFQ-YYYY-MM-XXXX */
async function generateRfqNumber(db, companyId) {
	const now = new Date(Date.now() + 5.5 * 36e5);
	const year = now.getFullYear();
	const month = String(now.getMonth() + 1).padStart(2, "0");
	const key = `${year}-${month}`;
	const row = await db.prepare(`SELECT last_seq FROM rfq_number_seq WHERE company_id = ? AND year_month = ?`).bind(companyId, key).first();
	const next = (row?.last_seq ?? 0) + 1;
	if (row) await db.prepare(`UPDATE rfq_number_seq SET last_seq = ? WHERE company_id = ? AND year_month = ?`).bind(next, companyId, key).run();
	else await db.prepare(`INSERT INTO rfq_number_seq (company_id, year_month, last_seq) VALUES (?, ?, ?)`).bind(companyId, key, next).run();
	return `RFQ-${year}-${month}-${String(next).padStart(4, "0")}`;
}
/**
* Check if all department reviews are complete for an RFQ.
* Dynamic — queries rfq_department_tasks table, not a hardcoded list.
*/
async function areParallelReviewsComplete(db, rfqId) {
	const { results } = await db.prepare(`SELECT dt.status, d.department_name FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id WHERE dt.rfq_id = ?`).bind(rfqId).all();
	if (!results || results.length === 0) return {
		complete: false,
		pending: ["No reviews initialized"]
	};
	const pending = results.filter((r) => r.status !== "completed").map((r) => r.department_name);
	return {
		complete: pending.length === 0,
		pending
	};
}
var OWNER_MAP = Object.fromEntries(PIPELINE_STAGES.map((s) => [s, WORKFLOW_MATRIX[s]?.ownerLabel ?? "Unknown"]));
/**
* Advance RFQ workflow status with full side effects:
* - Validates transition is legal
* - For parallel_review: validates all dept tasks are complete before allowing consolidation
* - For reviewing → parallel_review: initializes department tasks
* - Logs activity and audit trail
* - Creates notifications
*/
async function advanceWorkflow(db, rfqId, fromStatus, toStatus, userId, companyId) {
	if (!canTransition(fromStatus, toStatus)) return {
		success: false,
		error: "Invalid status transition."
	};
	if (fromStatus === "parallel_review" && toStatus === "consolidation") {
		const { complete, pending } = await areParallelReviewsComplete(db, rfqId);
		if (!complete) return {
			success: false,
			error: `Cannot advance: pending reviews from ${pending.join(", ")}`
		};
	}
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const stmts = [db.prepare("UPDATE rfqs SET status = ?, updated_at = ? WHERE id = ? AND company_id = ?").bind(toStatus, ts, rfqId, companyId), db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'status_changed', 'rfq', ?, ?, ?)").bind(crypto.randomUUID(), userId, rfqId, `Workflow: ${STAGE_LABELS[fromStatus] || fromStatus} → ${STAGE_LABELS[toStatus] || toStatus}`, JSON.stringify({
		from: fromStatus,
		to: toStatus,
		owner: OWNER_MAP[toStatus] || "Unknown"
	}))];
	const statusHistoryStmt = db.prepare("INSERT INTO rfq_status_history (id, company_id, rfq_id, old_status, new_status, changed_by, change_reason, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), companyId, rfqId, fromStatus, toStatus, userId, `Workflow advanced: ${fromStatus} → ${toStatus}`, ts);
	if (toStatus === "parallel_review") {
		const existing = await db.prepare("SELECT COUNT(*) as cnt FROM rfq_department_tasks WHERE rfq_id = ? AND company_id = ?").bind(rfqId, companyId).first();
		if (!existing || existing.cnt === 0) {
			const rfqRow = await db.prepare("SELECT project_id, rfq_number, customer_id FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
			const projectId = rfqRow?.project_id || null;
			const rfqNumber = rfqRow?.rfq_number || rfqId;
			const targetRows = (await db.prepare(`SELECT t.department_id, t.target_date, d.department_name, d.department_code
         FROM rfq_department_targets t JOIN departments d ON t.department_id = d.id
         WHERE t.rfq_id = ? AND t.company_id = ? AND d.department_code IN ('MFG_ENG', 'TOOL_ENG', 'MATERIAL', 'SOURCING')`).bind(rfqId, companyId).all()).results || [];
			if (targetRows.length === 0) return {
				success: false,
				error: "Cannot start Department Review: select at least one department (with a target date) before sending for review."
			};
			const { results: handoffDocs } = await db.prepare(`SELECT department_id, COUNT(*) as doc_count FROM documents
         WHERE rfq_id = ? AND company_id = ? AND source_type = 'department_handoff'
         GROUP BY department_id`).bind(rfqId, companyId).all();
			const docCountByDept = {};
			for (const row of handoffDocs || []) docCountByDept[row.department_id] = row.doc_count;
			const parallelDeptCodes = /* @__PURE__ */ new Set([
				"MFG_ENG",
				"TOOL_ENG",
				"MATERIAL",
				"SOURCING"
			]);
			const { results: deptCodeLookup } = await db.prepare(`SELECT id, department_code FROM departments WHERE company_id = ?`).bind(companyId).all();
			const deptIdToCode = {};
			for (const d of deptCodeLookup || []) deptIdToCode[d.id] = d.department_code;
			const deptsWithoutDocs = targetRows.filter((t) => parallelDeptCodes.has(deptIdToCode[t.department_id] || "")).filter((t) => !docCountByDept[t.department_id] || docCountByDept[t.department_id] < 1);
			if (deptsWithoutDocs.length > 0) return {
				success: false,
				error: `Please upload at least one document for every assigned department before submitting this RFQ for parallel review. Missing documents for: ${deptsWithoutDocs.map((t) => t.department_name).join(", ")}`
			};
			const unassigned = [];
			const reviewStmts = [];
			const emailStmts = [];
			for (const t of targetRows) {
				let assigneeId = null;
				let resolutionMethod = "none";
				if (projectId) {
					const ptm = await db.prepare(`SELECT ptm.primary_owner_id, ptm.backup_owner_id,
                    u1.email as primary_email, u1.name as primary_name,
                    u2.email as backup_email, u2.name as backup_name
             FROM project_team_mappings ptm
             LEFT JOIN users u1 ON ptm.primary_owner_id = u1.id
             LEFT JOIN users u2 ON ptm.backup_owner_id = u2.id
             WHERE ptm.project_id = ? AND ptm.department_id = ? AND ptm.company_id = ?`).bind(projectId, t.department_id, companyId).first();
					if (ptm) {
						if (ptm.primary_email ? await db.prepare("SELECT id FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.primary_owner_id).first() : null) {
							assigneeId = ptm.primary_owner_id;
							resolutionMethod = "ptm_primary";
						} else if (ptm.backup_owner_id) {
							if (await db.prepare("SELECT id FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.backup_owner_id).first()) {
								assigneeId = ptm.backup_owner_id;
								resolutionMethod = "ptm_backup";
							}
						}
					}
				}
				if (!assigneeId) {
					const targetAssignee = await db.prepare("SELECT assigned_to FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ? AND department_id = ? AND assigned_to IS NOT NULL").bind(rfqId, companyId, t.department_id).first();
					if (targetAssignee?.assigned_to) {
						if (await db.prepare("SELECT id FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(targetAssignee.assigned_to).first()) {
							assigneeId = targetAssignee.assigned_to;
							resolutionMethod = "target_assigned_to";
						}
					}
				}
				if (!assigneeId) {
					const deptInfo = await db.prepare("SELECT department_code FROM departments WHERE id = ? AND company_id = ?").bind(t.department_id, companyId).first();
					if (deptInfo?.department_code) {
						const targetAccessType = {
							MFG_ENG: "manufacturing_engineering",
							TOOL_ENG: "tool_engineering",
							MATERIAL: "material",
							SOURCING: "sourcing",
							PD: "product_development",
							BD: "business_development",
							PRICING: "customer_pricing",
							MGMT: "management"
						}[deptInfo.department_code];
						if (targetAccessType) {
							const fallback = await db.prepare("SELECT id FROM users WHERE access_type = ? AND company_id = ? AND (status IS NULL OR status = 'active') ORDER BY created_at LIMIT 1").bind(targetAccessType, companyId).first();
							if (fallback) {
								assigneeId = fallback.id;
								resolutionMethod = "access_type_fallback";
							}
						}
						if (!assigneeId) {
							const fallback2 = await db.prepare("SELECT id FROM users WHERE (department = ? OR department = ?) AND company_id = ? AND (status IS NULL OR status = 'active') ORDER BY created_at LIMIT 1").bind(deptInfo.department_code, t.department_name, companyId).first();
							if (fallback2) {
								assigneeId = fallback2.id;
								resolutionMethod = "dept_code_fallback";
							}
						}
					}
				}
				if (!assigneeId) {
					console.warn("[advanceWorkflow] No owner found for department", JSON.stringify({
						rfqId,
						companyId,
						department: t.department_name,
						departmentId: t.department_id,
						projectId,
						hasProject: !!projectId,
						resolution: "FAILED — no PTM, no target assignee, no access_type match, no dept_code match"
					}));
					unassigned.push(t.department_name);
					continue;
				}
				console.info("[advanceWorkflow] Owner resolved", JSON.stringify({
					rfqId,
					department: t.department_name,
					assigneeId,
					method: resolutionMethod
				}));
				const assigneeInfo = await db.prepare("SELECT email, name FROM users WHERE id = ?").bind(assigneeId).first();
				const taskId = crypto.randomUUID();
				reviewStmts.push(db.prepare("INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, assigned_date, target_date, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'assigned', ?, ?)").bind(taskId, companyId, rfqId, t.department_id, assigneeId, userId, ts, t.target_date, ts, ts));
				reviewStmts.push(db.prepare("UPDATE rfq_department_targets SET assigned_to = ?, status = 'assigned' WHERE rfq_id = ? AND company_id = ? AND department_id = ?").bind(assigneeId, rfqId, companyId, t.department_id));
				reviewStmts.push(db.prepare("INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link, is_read, created_at) VALUES (?, ?, ?, 'task_assigned', ?, ?, ?, 0, ?)").bind(crypto.randomUUID(), assigneeId, rfqId, `Review Task Assigned: ${t.department_name}`, `You have been assigned a department review task for ${rfqNumber}.`, `/workspace/rfqs/${rfqId}/`, ts));
				if (assigneeInfo?.email) {
					const subject = `[MfgCal] Review Task Assigned: ${t.department_name} — ${rfqNumber}`;
					const html = `<p>Hi ${assigneeInfo.name || "Team"},</p><p>You have been assigned the <strong>${t.department_name}</strong> review for <strong>${rfqNumber}</strong>.</p><p>Target date: <strong>${t.target_date}</strong></p><p><a href="https://mfgcal.com/workspace/rfqs/${rfqId}">Open RFQ →</a></p><p>— MfgCal Workflow</p>`;
					emailStmts.push(db.prepare("INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, body_html) VALUES (?, ?, ?, ?, 'task_assigned', ?, 'pending', ?, ?)").bind(crypto.randomUUID(), companyId, rfqId, assigneeInfo.email, subject, ts, html));
				}
			}
			if (unassigned.length > 0) return {
				success: false,
				error: `No active owner found for: ${unassigned.join(", ")}. Configure Project Team Mapping for these departments before starting Department Review.`
			};
			console.info("[advanceWorkflow] Department tasks created", JSON.stringify({
				rfqId,
				companyId,
				rfqNumber,
				departmentsCount: targetRows.length,
				departments: targetRows.map((t) => t.department_name),
				tasksCreated: reviewStmts.length / 3
			}));
			stmts.push(...reviewStmts, ...emailStmts);
		}
	}
	const seqDeptCode = {
		reviewing: "PD",
		consolidation: "PD",
		costing: "PRICING",
		management_review: "MGMT",
		quote_ready: "PRICING",
		quote_sent: "BD"
	}[toStatus];
	if (seqDeptCode) {
		const ownerLabel = OWNER_MAP[toStatus] || "Unknown";
		let seqProjectId = null;
		let seqRfqNumber = rfqId;
		try {
			const rfqInfo = await db.prepare("SELECT project_id, rfq_number FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
			if (rfqInfo) {
				seqProjectId = rfqInfo.project_id;
				seqRfqNumber = rfqInfo.rfq_number || rfqId;
			}
		} catch {}
		let seqOwnerId = null;
		let seqOwnerEmail = null;
		let seqOwnerName = null;
		if (seqProjectId) try {
			const dept = await db.prepare("SELECT id FROM departments WHERE company_id = ? AND department_code = ? AND is_active = 1").bind(companyId, seqDeptCode).first();
			if (dept) {
				const ptm = await db.prepare("SELECT primary_owner_id, backup_owner_id FROM project_team_mappings WHERE project_id = ? AND department_id = ? AND company_id = ?").bind(seqProjectId, dept.id, companyId).first();
				if (ptm) {
					const primary = await db.prepare("SELECT id, email, name FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.primary_owner_id).first();
					if (primary) {
						seqOwnerId = primary.id;
						seqOwnerEmail = primary.email;
						seqOwnerName = primary.name;
					} else if (ptm.backup_owner_id) {
						const backup = await db.prepare("SELECT id, email, name FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.backup_owner_id).first();
						if (backup) {
							seqOwnerId = backup.id;
							seqOwnerEmail = backup.email;
							seqOwnerName = backup.name;
						}
					}
				}
			}
		} catch {}
		if (!seqOwnerId) try {
			const deptName = ownerLabel;
			const fallback = await db.prepare("SELECT id, email, name FROM users WHERE company_id = ? AND (status IS NULL OR status = 'active') AND (department LIKE ? OR access_type = ?) ORDER BY created_at LIMIT 1").bind(companyId, `%${deptName}%`, seqDeptCode.toLowerCase()).first();
			if (fallback) {
				seqOwnerId = fallback.id;
				seqOwnerEmail = fallback.email;
				seqOwnerName = fallback.name;
			}
		} catch {}
		const notifyUserId = seqOwnerId || userId;
		stmts.push(db.prepare("INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link, is_read, created_at) VALUES (?, ?, ?, 'rfq_assigned', ?, ?, ?, 0, ?)").bind(crypto.randomUUID(), notifyUserId, rfqId, `RFQ Assigned to ${ownerLabel}`, `${seqRfqNumber} — Workflow advanced to ${ownerLabel}. Action required.`, `/workspace/rfqs/${rfqId}/`, ts));
		if (seqOwnerEmail) {
			const subject = `[MfgCal] RFQ ${seqRfqNumber} — Action Required: ${ownerLabel}`;
			const html = `<p>Hi ${seqOwnerName || "Team"},</p><p>RFQ <strong>${seqRfqNumber}</strong> has advanced to <strong>${ownerLabel}</strong> and requires your action.</p><p><a href="https://mfgcal.com/workspace/rfqs/${rfqId}">Open RFQ →</a></p><p>— MfgCal Workflow</p>`;
			stmts.push(db.prepare("INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, body_html) VALUES (?, ?, ?, ?, 'rfq_assigned', ?, 'pending', ?, ?)").bind(crypto.randomUUID(), companyId, rfqId, seqOwnerEmail, subject, ts, html));
		}
	}
	try {
		await db.batch(stmts);
	} catch (e) {
		console.error("[advanceWorkflow] DB batch failed", JSON.stringify({
			rfqId,
			companyId,
			userId,
			fromStatus,
			toStatus,
			owner: OWNER_MAP[toStatus] || "Unknown",
			error: e?.message || String(e),
			cause: e?.cause?.message || void 0
		}));
		return {
			success: false,
			error: "Failed to advance workflow. Please try again or contact support."
		};
	}
	try {
		await statusHistoryStmt.run();
	} catch (_) {}
	return { success: true };
}
/**
* Auto-advance RFQ from parallel_review → consolidation when all dept tasks are complete.
* Call this after completing a department task.
*/
async function autoAdvanceIfParallelComplete(db, rfqId, companyId, userId) {
	const rfq = await db.prepare("SELECT status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq || rfq.status !== "parallel_review") return false;
	const { complete } = await areParallelReviewsComplete(db, rfqId);
	if (!complete) return false;
	return (await advanceWorkflow(db, rfqId, "parallel_review", "consolidation", userId, companyId)).success;
}
//#endregion
export { rfq_pipeline_exports as i, generateRfqNumber as n, getStageLabel as r, advanceWorkflow as t };
