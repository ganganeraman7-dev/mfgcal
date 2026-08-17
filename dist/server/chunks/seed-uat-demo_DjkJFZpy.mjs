globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { c as isOwnerOrAdmin } from "./rbac_DWywGumT.mjs";
import { s as recordTimelineEvent } from "./project-timeline-service_CdJDxVMQ.mjs";
import { i as recalculateProjectSchedule } from "./project-scheduling-service_BRssnZAM.mjs";
import "./activity-planning-service_aTlOU7N-.mjs";
import { c as updateActivityStatus } from "./activity-execution-service_sqi8DYw3.mjs";
import { i as setScheduleMode, r as setConstraint } from "./scheduling-constraint-service_lmubHjGL.mjs";
import { n as generateRfqNumber, t as advanceWorkflow } from "./rfq-pipeline_CGcsoR_6.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/seed-uat-demo.ts
/**
* Seed UAT Demo — End-to-End Manufacturing Demo
* POST /workspace/api/seed-uat-demo
* Admin-only. Creates RFQ→Won→Project→Activities→Dependencies→Milestones→Constraints
*/
var seed_uat_demo_exports = /* @__PURE__ */ __exportAll({
	POST: () => POST,
	prerender: () => false
});
var json = (data, status = 200) => new Response(JSON.stringify(data), {
	status,
	headers: { "Content-Type": "application/json" }
});
function genId() {
	return crypto.randomUUID();
}
var DEPT_USER = {
	BD: "demo-rahul-bd-001",
	DEV: "demo-amit-dev-003",
	TOOL_ENG: "demo-suresh-tool-005",
	MATERIAL: "demo-deepak-mat-006",
	SOURCING: "demo-rajesh-src-007",
	MFG_ENG: "demo-vikas-mfg-004",
	MGMT: "demo-anil-mgmt-009",
	PRICING: "demo-rohit-price-008"
};
var ACTS = [
	{
		name: "RFQ Review & Feasibility",
		days: 5,
		dept: "BD"
	},
	{
		name: "Customer Requirements Review",
		days: 8,
		dept: "DEV",
		subs: [
			{
				name: "Drawing Review",
				days: 3
			},
			{
				name: "Specification Review",
				days: 3
			},
			{
				name: "Requirement Confirmation",
				days: 2
			}
		]
	},
	{
		name: "Design & Engineering",
		days: 20,
		dept: "DEV",
		subs: [
			{
				name: "Concept Design",
				days: 5
			},
			{
				name: "Detailed Design",
				days: 8
			},
			{
				name: "Design Review",
				days: 3
			},
			{
				name: "Design Release",
				days: 0,
				ms: true
			}
		]
	},
	{
		name: "Tool Design",
		days: 18,
		dept: "TOOL_ENG",
		subs: [
			{
				name: "Tool Concept",
				days: 4
			},
			{
				name: "3D Model",
				days: 6
			},
			{
				name: "2D Drawing",
				days: 5
			},
			{
				name: "Tool Design Approval",
				days: 0,
				ms: true
			}
		]
	},
	{
		name: "Material Requirement Planning",
		days: 5,
		dept: "MATERIAL"
	},
	{
		name: "Material Procurement",
		days: 20,
		dept: "SOURCING",
		subs: [
			{
				name: "Material Requirement",
				days: 3
			},
			{
				name: "Supplier Selection",
				days: 5
			},
			{
				name: "PO Release",
				days: 2
			},
			{
				name: "Material Receipt",
				days: 10
			}
		]
	},
	{
		name: "Tool Manufacturing Planning",
		days: 5,
		dept: "MFG_ENG"
	},
	{
		name: "Rough Machining",
		days: 12,
		dept: "MFG_ENG"
	},
	{
		name: "Finish Machining",
		days: 10,
		dept: "MFG_ENG"
	},
	{
		name: "Heat Treatment",
		days: 5,
		dept: "MFG_ENG"
	},
	{
		name: "Tool Assembly",
		days: 10,
		dept: "MFG_ENG",
		subs: [
			{
				name: "Component Preparation",
				days: 3
			},
			{
				name: "Assembly",
				days: 5
			},
			{
				name: "Inspection",
				days: 2
			}
		]
	},
	{
		name: "Tool Trial Preparation",
		days: 3,
		dept: "MFG_ENG"
	},
	{
		name: "T0 Trial",
		days: 0,
		dept: "MFG_ENG",
		ms: true
	},
	{
		name: "T0 Corrections",
		days: 8,
		dept: "TOOL_ENG",
		subs: [
			{
				name: "Trial Issue Analysis",
				days: 2
			},
			{
				name: "Tool Modification",
				days: 4
			},
			{
				name: "Re-Inspection",
				days: 2
			}
		]
	},
	{
		name: "T1 Trial",
		days: 0,
		dept: "MFG_ENG",
		ms: true
	},
	{
		name: "Sample Preparation",
		days: 5,
		dept: "MFG_ENG"
	},
	{
		name: "T1 Sample Submission",
		days: 0,
		dept: "BD",
		ms: true
	},
	{
		name: "Customer Approval",
		days: 0,
		dept: "BD",
		ms: true
	},
	{
		name: "Production Ramp-Up",
		days: 15,
		dept: "MFG_ENG",
		subs: [
			{
				name: "Production Line Preparation",
				days: 5
			},
			{
				name: "Trial Production",
				days: 5
			},
			{
				name: "Process Validation",
				days: 5
			}
		]
	},
	{
		name: "T2 / Final Validation",
		days: 0,
		dept: "MFG_ENG",
		ms: true
	},
	{
		name: "Final Documentation",
		days: 5,
		dept: "DEV"
	},
	{
		name: "Start of Production",
		days: 0,
		dept: "MGMT",
		ms: true
	}
];
var POST = async ({ locals }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	if (!isOwnerOrAdmin(user.access_type || user.role)) return json({ error: "Forbidden. Admin access required." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const userId = user.id;
	const userEmail = user.email || "";
	const report = {};
	try {
		let custRow = await db.prepare(`SELECT id, company_name FROM customers WHERE company_id = ? AND company_name LIKE '%Tata%' LIMIT 1`).bind(companyId).first();
		if (!custRow) {
			const custId = genId();
			await db.prepare(`INSERT INTO customers (id, user_id, company_id, company_name, contact_person, email, phone, notes, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,datetime('now'),datetime('now'))`).bind(custId, userId, companyId, "Tata Auto Components", "Rajiv Mehta", "rajiv.mehta@tataautocomp.com", "+91-20-6613-5000", "Pune, Maharashtra").run();
			custRow = {
				id: custId,
				company_name: "Tata Auto Components"
			};
		}
		const rfqNumber = await generateRfqNumber(db, companyId);
		const rfqId = genId();
		await db.prepare(`INSERT INTO rfqs (id, user_id, company_id, customer_id, rfq_number, rfq_type, manufacturing_process,
     rfq_source, part_name, quantity, quantity_unit, priority, status, estimated_value, currency_code,
     material, thickness, is_draft, customer_location, product_category, product_number,
     rfq_received_date, quote_submission_due_date, customer_decision_date, sop_date,
     drawing_2d_available, drawing_3d_available, step_file_available, dxf_file_available,
     business_priority, notes, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'),datetime('now'))`).bind(rfqId, userId, companyId, custRow.id, rfqNumber, "single_part", "press_parts", "Email", "Front Bumper Bracket LH", 25e4, "pieces", "high", "new", 15e6, "INR", "SPCC-SD", 1.2, 0, "Pune", "automotive", "TAC-FBB-2026-001", "2026-08-10", "2026-08-25", "2026-09-15", "2027-03-01", 1, 1, 1, 1, "strategic", "Progressive die tool for front bumper bracket. 12-station progressive die, SPCC 1.2mm.").run();
		report.rfq = {
			id: rfqId,
			number: rfqNumber,
			customer: custRow.company_name,
			status: "new"
		};
		const wfSteps = [["new", "__advance_next__"], ["reviewing", "__advance_next__"]];
		const wfErrors = [];
		for (const [from, to] of wfSteps) {
			const r = await advanceWorkflow(db, rfqId, from, to, userId, companyId);
			if (!r.success) wfErrors.push(`${from}->${to}: ${r.error}`);
		}
		await db.prepare(`UPDATE rfq_department_tasks SET status = 'completed', actual_completion_date = datetime('now'), updated_at = datetime('now') WHERE rfq_id = ? AND company_id = ?`).bind(rfqId, companyId).run();
		const wfSteps2 = [
			["parallel_review", "__advance_next__"],
			["consolidation", "__advance_next__"],
			["costing", "__advance_next__"],
			["management_review", "__advance_next__"],
			["quote_ready", "__advance_next__"],
			["quote_sent", "won"]
		];
		for (const [from, to] of wfSteps2) {
			const r = await advanceWorkflow(db, rfqId, from, to, userId, companyId);
			if (!r.success) wfErrors.push(`${from}->${to}: ${r.error}`);
		}
		await db.prepare(`UPDATE rfqs SET won_at = datetime('now') WHERE id = ?`).bind(rfqId).run();
		report.workflow = {
			transitions: wfSteps.length + wfSteps2.length,
			errors: wfErrors.length > 0 ? wfErrors : void 0
		};
		const year = (/* @__PURE__ */ new Date()).getFullYear();
		const seqRow = await db.prepare(`SELECT id, last_number FROM project_number_sequences WHERE company_id = ? AND year = ?`).bind(companyId, year).first();
		let pSeq;
		if (seqRow) {
			pSeq = seqRow.last_number + 1;
			await db.prepare(`UPDATE project_number_sequences SET last_number = ?, updated_at = datetime('now') WHERE id = ?`).bind(pSeq, seqRow.id).run();
		} else {
			pSeq = 1;
			await db.prepare(`INSERT INTO project_number_sequences (id, company_id, year, last_number, updated_at) VALUES (?,?,?,?,datetime('now'))`).bind(genId(), companyId, year, pSeq).run();
		}
		const projectNumber = `PRJ-${year}-${String(pSeq).padStart(5, "0")}`;
		const cal = await db.prepare(`SELECT id FROM calendar_master WHERE company_id = ? AND is_default = 1 AND is_active = 1 LIMIT 1`).bind(companyId).first();
		if (!cal) return json({
			error: "No default calendar. Run calendar seed first.",
			report
		}, 422);
		const projectId = genId();
		await db.prepare(`INSERT INTO projects (id, company_id, project_number, project_name, description, customer_id,
     calendar_id, status, planned_start_date, deadline, actual_start_date,
     total_tasks, completed_tasks, progress_percentage, created_by, updated_by, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'),datetime('now'))`).bind(projectId, companyId, projectNumber, "Progressive Die Tool — Front Bumper Bracket LH", "Automotive tooling development for Tata Auto Components. 12-station progressive die, SPCC-SD 1.2mm.", custRow.id, cal.id, "active", "2026-09-01", "2027-03-15", "2026-09-01", 0, 0, 0, userId, userId).run();
		await db.prepare(`UPDATE rfqs SET project_id = ? WHERE id = ?`).bind(projectId, rfqId).run();
		report.project = {
			id: projectId,
			number: projectNumber,
			status: "active",
			calendar: cal.id
		};
		const depts = await db.prepare(`SELECT id, department_code FROM departments WHERE company_id = ? AND is_active = 1`).bind(companyId).all();
		const deptMap = {};
		const teamDepts = [];
		if (depts.results) for (const d of depts.results) {
			deptMap[d.department_code] = d.id;
			const ownerId = DEPT_USER[d.department_code];
			if (ownerId) {
				await db.prepare(`INSERT OR IGNORE INTO project_team_mappings (id, company_id, project_id, department_id, primary_owner_id, created_at, updated_at)
           VALUES (?,?,?,?,?,datetime('now'),datetime('now'))`).bind(genId(), companyId, projectId, d.id, ownerId).run();
				teamDepts.push(d.department_code);
			}
		}
		report.team = { mapped: teamDepts };
		const taskIds = /* @__PURE__ */ new Map();
		let mainCount = 0, subCount = 0;
		const actErrors = [];
		const nowAct = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
		let seqNo = 1;
		let sortOrder = 10;
		for (const act of ACTS) {
			const deptId = deptMap[act.dept] || null;
			const taskId = genId();
			const taskCode = `ACT-${String(seqNo).padStart(3, "0")}`;
			try {
				await db.prepare(`INSERT INTO project_tasks (
           id, company_id, project_id, source_milestone_id, task_code, task_name,
           description, sequence_no, sort_order, category, is_required, is_milestone,
           estimated_duration_days, planned_start, planned_finish, status,
           assigned_department, assigned_department_id, assigned_user_id,
           assignment_source, assignment_status, progress_percentage, priority,
           parent_task_id, activity_source, is_critical, total_float, free_float,
           early_start_offset, early_finish_offset, late_start_offset, late_finish_offset,
           created_by, updated_by, created_at, updated_at
         ) VALUES (
           ?, ?, ?, NULL, ?, ?,
           NULL, ?, ?, NULL, 1, ?,
           ?, NULL, NULL, 'not_started',
           ?, ?, ?,
           'manual', ?, 0, 'high',
           NULL, 'manual', 0, 0, 0,
           0, 0, 0, 0,
           ?, ?, ?, ?
         )`).bind(taskId, companyId, projectId, taskCode, act.name, seqNo, sortOrder, act.ms ? 1 : 0, act.days, act.dept, deptId, DEPT_USER[act.dept] || null, DEPT_USER[act.dept] ? "assigned" : "unassigned", userId, userId, nowAct, nowAct).run();
				taskIds.set(act.name, taskId);
				mainCount++;
				seqNo++;
				sortOrder += 10;
			} catch (e) {
				actErrors.push(`${act.name}: ${e.message || "insert failed"}`);
				seqNo++;
				sortOrder += 10;
				continue;
			}
			if (act.subs) {
				let subSort = sortOrder - 9;
				for (const s of act.subs) {
					const subId = genId();
					const subCode = `ACT-${String(seqNo).padStart(3, "0")}`;
					try {
						await db.prepare(`INSERT INTO project_tasks (
               id, company_id, project_id, source_milestone_id, task_code, task_name,
               description, sequence_no, sort_order, category, is_required, is_milestone,
               estimated_duration_days, planned_start, planned_finish, status,
               assigned_department, assigned_department_id, assigned_user_id,
               assignment_source, assignment_status, progress_percentage, priority,
               parent_task_id, activity_source, is_critical, total_float, free_float,
               early_start_offset, early_finish_offset, late_start_offset, late_finish_offset,
               created_by, updated_by, created_at, updated_at
             ) VALUES (
               ?, ?, ?, NULL, ?, ?,
               NULL, ?, ?, NULL, 1, ?,
               ?, NULL, NULL, 'not_started',
               ?, ?, ?,
               'manual', ?, 0, 'medium',
               ?, 'manual', 0, 0, 0,
               0, 0, 0, 0,
               ?, ?, ?, ?
             )`).bind(subId, companyId, projectId, subCode, s.name, seqNo, subSort, s.ms ? 1 : 0, s.days, act.dept, deptId, DEPT_USER[act.dept] || null, DEPT_USER[act.dept] ? "assigned" : "unassigned", taskId, userId, userId, nowAct, nowAct).run();
						taskIds.set(s.name, subId);
						subCount++;
					} catch (e) {
						actErrors.push(`${s.name}: ${e.message || "insert failed"}`);
					}
					seqNo++;
					subSort++;
				}
			}
		}
		await db.prepare(`UPDATE projects SET total_tasks = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?`).bind(mainCount + subCount, projectId, companyId).run();
		report.activities = {
			main: mainCount,
			sub: subCount,
			total: mainCount + subCount,
			errors: actErrors.length > 0 ? actErrors : void 0
		};
		const T = (n) => taskIds.get(n) || "";
		const depDefs = [
			[
				"RFQ Review & Feasibility",
				"Customer Requirements Review",
				"FS",
				0
			],
			[
				"Customer Requirements Review",
				"Design & Engineering",
				"FS",
				0
			],
			[
				"Design & Engineering",
				"Tool Design",
				"FS",
				0
			],
			[
				"Tool Design",
				"Material Requirement Planning",
				"FS",
				0
			],
			[
				"Material Requirement Planning",
				"Material Procurement",
				"FS",
				0
			],
			[
				"Tool Design",
				"Tool Manufacturing Planning",
				"FS",
				0
			],
			[
				"Material Procurement",
				"Tool Manufacturing Planning",
				"FS",
				0
			],
			[
				"Tool Manufacturing Planning",
				"Rough Machining",
				"FS",
				2
			],
			[
				"Rough Machining",
				"Finish Machining",
				"FS",
				0
			],
			[
				"Finish Machining",
				"Heat Treatment",
				"FS",
				0
			],
			[
				"Heat Treatment",
				"Tool Assembly",
				"FS",
				0
			],
			[
				"Tool Assembly",
				"Tool Trial Preparation",
				"FS",
				0
			],
			[
				"Tool Trial Preparation",
				"T0 Trial",
				"FS",
				0
			],
			[
				"T0 Trial",
				"T0 Corrections",
				"FS",
				0
			],
			[
				"T0 Corrections",
				"T1 Trial",
				"FS",
				0
			],
			[
				"T1 Trial",
				"Sample Preparation",
				"FS",
				0
			],
			[
				"Sample Preparation",
				"T1 Sample Submission",
				"FS",
				0
			],
			[
				"T1 Sample Submission",
				"Customer Approval",
				"FS",
				3
			],
			[
				"Customer Approval",
				"Production Ramp-Up",
				"FS",
				0
			],
			[
				"Production Ramp-Up",
				"T2 / Final Validation",
				"FS",
				0
			],
			[
				"T2 / Final Validation",
				"Final Documentation",
				"FS",
				0
			],
			[
				"Final Documentation",
				"Start of Production",
				"FS",
				0
			],
			[
				"Design & Engineering",
				"Material Requirement Planning",
				"SS",
				5
			],
			[
				"Tool Manufacturing Planning",
				"Material Procurement",
				"SS",
				0
			],
			[
				"Material Procurement",
				"Rough Machining",
				"FF",
				-2
			],
			[
				"T0 Corrections",
				"T1 Trial",
				"FF",
				0
			],
			[
				"Sample Preparation",
				"T1 Sample Submission",
				"SF",
				0
			]
		];
		let depOk = 0;
		const depErrors = [];
		const nowDep = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
		for (const [p, s, t, l] of depDefs) {
			const pId = T(p), sId = T(s);
			if (!pId || !sId) {
				depErrors.push(`Missing ID: ${p} or ${s}`);
				continue;
			}
			if (pId === sId) {
				depErrors.push(`Self-ref: ${p}`);
				continue;
			}
			try {
				await db.prepare(`INSERT INTO project_task_dependencies
           (id, company_id, project_id, predecessor_task_id, successor_task_id, dependency_type, lag_days, is_active, created_by, updated_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`).bind(genId(), companyId, projectId, pId, sId, t, l, userId, userId, nowDep, nowDep).run();
				depOk++;
			} catch (e) {
				depErrors.push(`${p}->${s}(${t}): ${e.message || "insert failed"}`);
			}
		}
		report.dependencies = {
			created: depOk,
			attempted: depDefs.length,
			types: {
				FS: 22,
				SS: 2,
				FF: 2,
				SF: 1
			},
			errors: depErrors.length > 0 ? depErrors : void 0
		};
		const msDefs = [
			["Design Release", "2026-10-20"],
			["Tool Design Approval", "2026-11-10"],
			["T0 Trial", "2026-12-01"],
			["T1 Trial", "2026-12-20"],
			["T1 Sample Submission", "2027-01-05"],
			["Customer Approval", "2027-01-15"],
			["T2 / Final Validation", "2027-02-28"],
			["Start of Production", "2027-03-10"]
		];
		let msOk = 0;
		for (const [name, date] of msDefs) {
			const tid = T(name);
			if (!tid) continue;
			await db.prepare(`INSERT INTO project_milestones (id, company_id, project_id, task_id, milestone_name, planned_date, status, is_critical, created_at, updated_at)
       VALUES (?,?,?,?,?,?,'pending',1,datetime('now'),datetime('now'))`).bind(genId(), companyId, projectId, tid, name, date).run();
			msOk++;
		}
		report.milestones = { created: msOk };
		const firstTid = T("RFQ Review & Feasibility");
		if (firstTid) await db.prepare(`UPDATE project_tasks SET planned_start = '2026-09-01' WHERE id = ? AND company_id = ?`).bind(firstTid, companyId).run();
		const schR = await recalculateProjectSchedule(db, companyId, projectId, userId, { new_start_date: "2026-09-01" });
		report.scheduling = {
			success: schR.success,
			tasks_updated: schR.data?.tasks_updated,
			error: schR.error
		};
		const conDefs = [
			[
				"Customer Approval",
				"SNET",
				"2027-01-15"
			],
			[
				"T2 / Final Validation",
				"FNLT",
				"2027-02-28"
			],
			[
				"T0 Trial",
				"MSO",
				"2026-12-01"
			],
			[
				"Start of Production",
				"MFO",
				"2027-03-10"
			]
		];
		let conOk = 0;
		for (const [name, ctype, cdate] of conDefs) {
			const tid = T(name);
			if (!tid) continue;
			if ((await setConstraint(db, companyId, userId, userEmail, {
				task_id: tid,
				project_id: projectId,
				constraint_type: ctype,
				constraint_date: cdate
			})).success) conOk++;
		}
		report.constraints = {
			set: conOk,
			attempted: conDefs.length
		};
		const manTid = T("Tool Manufacturing Planning");
		let manOk = false;
		if (manTid) manOk = (await setScheduleMode(db, companyId, userId, userEmail, {
			task_id: manTid,
			project_id: projectId,
			schedule_mode: "manual"
		})).success;
		report.manual_mode = {
			task: "Tool Manufacturing Planning",
			success: manOk
		};
		const execSequence = [
			["RFQ Review & Feasibility", "in_progress"],
			["RFQ Review & Feasibility", "completed"],
			["Drawing Review", "in_progress"],
			["Drawing Review", "completed"],
			["Specification Review", "in_progress"],
			["Specification Review", "completed"],
			["Requirement Confirmation", "in_progress"],
			["Requirement Confirmation", "completed"],
			["Customer Requirements Review", "in_progress"],
			["Customer Requirements Review", "completed"],
			["Design & Engineering", "in_progress"],
			["Concept Design", "in_progress"],
			["Concept Design", "completed"],
			["Detailed Design", "in_progress"]
		];
		let execOk = 0;
		const execErrors = [];
		for (const [name, targetStatus] of execSequence) {
			const tid = T(name);
			if (!tid) {
				execErrors.push(`${name}: task ID not found`);
				continue;
			}
			const r = await updateActivityStatus(db, companyId, userId, {
				task_id: tid,
				new_status: targetStatus
			});
			if (r.success) execOk++;
			else execErrors.push(`${name} → ${targetStatus}: ${r.error || r.code || "unknown"}`);
		}
		const finalCounts = await db.prepare(`SELECT
       SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
       SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress,
       SUM(CASE WHEN status = 'not_started' THEN 1 ELSE 0 END) as not_started
     FROM project_tasks WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).first();
		report.status_distribution = {
			transitions_attempted: execSequence.length,
			transitions_succeeded: execOk,
			completed: finalCounts?.completed || 0,
			in_progress: finalCounts?.in_progress || 0,
			not_started: finalCounts?.not_started || 0,
			errors: execErrors.length > 0 ? execErrors : void 0
		};
		await recalculateProjectSchedule(db, companyId, projectId, userId);
		await recordTimelineEvent(db, companyId, {
			project_id: projectId,
			event_type: "project_started",
			event_title: "UAT Demo Project Created",
			event_description: `RFQ ${rfqNumber} won → Project ${projectNumber} active. ${mainCount + subCount} activities, ${depOk} deps, ${msOk} milestones, ${conOk} constraints.`,
			performed_by: userId
		});
		return json({
			success: true,
			summary: `UAT Demo: RFQ ${rfqNumber} (won) → Project ${projectNumber} (active). ${mainCount + subCount} activities, ${depOk} dependencies, ${msOk} milestones.`,
			report: {
				...report,
				verification: {
					rfq_exists: true,
					rfq_status: "won",
					project_exists: true,
					project_linked: true,
					main_activities: mainCount,
					sub_activities: subCount,
					total_activities: mainCount + subCount,
					milestones: msOk,
					dependencies: depOk,
					constraints: conOk,
					manual_mode: manOk,
					team_departments: teamDepts.length,
					workflow_errors: wfErrors,
					activity_errors: actErrors,
					dependency_errors: depErrors
				}
			}
		});
	} catch (err) {
		return json({
			success: false,
			error: err?.message || "Unknown error",
			stack: err?.stack,
			report
		}, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/seed-uat-demo@_@ts
var page = () => seed_uat_demo_exports;
//#endregion
export { page };
