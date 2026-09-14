globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, a as Fragment, d as renderTemplate, h as maybeRenderHead, i as renderComponent, v as defineScriptVars, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as renderScript } from "./script_DzCPLj4K.mjs";
import { _ as toAccessType, c as getParallelDepartments, d as getTemplateSteps, h as resolveEffectiveStatus, m as resolveEffectiveAccessType, n as SCREEN_KEY_TO_LEGACY_STATUS, o as getDepartmentLabelsMap, p as resolveCanonicalAccessType, r as buildOwnerMapFromTemplate, v as toDepartmentDomId, y as toDepartmentSlug } from "./template-service_BnaU4rYa.mjs";
import { a as canEditRfqHeader, l as canViewFinancials, m as resolveAccessType, s as canViewAllRfqs } from "./rbac_CovylN5n.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_vltqn-pJ.mjs";
import { r as formatCurrency } from "./currency_CizZX6rH.mjs";
import { a as formatRfqValue, l as todayIST, o as isRfqValueVisible } from "./rfq-filters_D9WueRMs.mjs";
import { n as getClientIp, r as logAudit } from "./audit_BpYC0cKo.mjs";
import { n as DriverValidationError } from "./project-driver-service_BA0nMf-S.mjs";
import { i as sendEmail, n as buildQuoteEmailHtml } from "./email_BN7Bay6O.mjs";
import { i as removeRfqIntendedDriver, n as getRfqIntendedDriver, r as getRfqIntendedDriverHistory, t as assignRfqIntendedDriver } from "./rfq-intended-driver-service_7oKsVHT9.mjs";
import { a as getReminderHistory, n as canEscalate, r as canSendReminder, t as calculateReminderStatus } from "./service_Cm6HlSpj.mjs";
import { n as canEscalateToManager, t as canEscalateToManagement } from "./communication-service_BkihSPW7.mjs";
import { t as getRfqWorkflowStageSteps } from "./rfq-workflow-stages_BB8YOBBm.mjs";
import { r as getWorkflowState } from "./engine_Dkz1RP_o.mjs";
import { r as getStageLabel } from "./rfq-pipeline_mB9qz-wk.mjs";
import { n as getVisibleActionsDynamic, t as canPerformActionDynamic } from "./permissions_DkQGeSwx.mjs";
import { i as computeCompletion, r as canTransitionToQuoteReady, s as loadCostingReviewData } from "./costing-workflow_ljfgTgwc.mjs";
import { a as normalizeSpecializedFindings, i as normalizeFindings, n as computeQuoteReady, o as parseRequiredFields, r as effectiveFindings, t as checkCompletionGate } from "./findings_Cg8luPQp.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/rfqs/[id]/index.astro
var _id__exports = /* @__PURE__ */ __exportAll({
	default: () => $$Index,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Index = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index;
	const user = Astro.locals.user;
	const can = Astro.locals.can;
	if (!can("rfqs", "view")) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	const resendKey = (env.BREVO_API_KEY || "").trim() || void 0;
	const rfqId = Astro.params.id;
	if (!rfqId) return Astro.redirect("/workspace/rfqs/");
	let rfq = null;
	try {
		rfq = await db.prepare("SELECT r.*, c.company_name, c.contact_person, c.email as customer_email, c.phone, p.project_name as project_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id LEFT JOIN projects p ON r.project_id = p.id WHERE r.id = ? AND r.company_id = ?").bind(rfqId, user.company_id).first();
	} catch (e) {
		console.error("[RFQ Detail] DB error loading rfq", JSON.stringify({
			rfqId,
			companyId: user.company_id,
			userId: user.id,
			error: e?.message || String(e)
		}));
		return new Response(null, {
			status: 404,
			headers: { "Location": "/workspace/rfqs" }
		});
	}
	if (!rfq) {
		console.warn("[RFQ Detail] RFQ not found or not in company scope", JSON.stringify({
			rfqId,
			companyId: user.company_id,
			userId: user.id
		}));
		return Astro.redirect("/workspace/rfqs/");
	}
	const userAccessType = resolveAccessType(user);
	const hasFinancialAccess = canViewFinancials(userAccessType);
	canViewAllRfqs(userAccessType);
	if (![
		"admin",
		"management",
		"business_development",
		"product_development",
		"customer_pricing"
	].includes(userAccessType)) {
		rfq.contact_person = null;
		rfq.customer_email = null;
		rfq.phone = null;
	}
	if (!hasFinancialAccess) {
		rfq.estimated_value = null;
		rfq.total_quote_value = null;
	}
	let companyDepts = [];
	try {
		companyDepts = (await db.prepare("SELECT id, department_name, department_code FROM departments WHERE company_id = ? AND is_active = 1 ORDER BY sort_order, department_name").bind(user.company_id).all()).results || [];
	} catch {}
	let intendedDriver = {
		is_assigned: false,
		role_id: null,
		role_name: null,
		user_id: null,
		user_name: null
	};
	let intendedDriverHistory = [];
	let driverRoles = [];
	let driverPeople = [];
	const canEditIntendedDriver = canEditRfqHeader(resolveAccessType(user)) && ![
		"won",
		"lost",
		"cancelled"
	].includes(rfq.status);
	try {
		intendedDriver = await getRfqIntendedDriver(db, user.company_id, rfqId);
	} catch {}
	try {
		intendedDriverHistory = await getRfqIntendedDriverHistory(db, user.company_id, rfqId);
	} catch {}
	if (canEditIntendedDriver) {
		try {
			driverRoles = (await db.prepare("SELECT id, name FROM company_roles WHERE company_id = ? AND is_active = 1 ORDER BY name").bind(user.company_id).all()).results || [];
		} catch {}
		try {
			driverPeople = (await db.prepare(`SELECT ur.role_id AS role_id, u.id AS user_id, u.name AS user_name
         FROM user_roles ur
         JOIN users u ON u.id = ur.user_id AND u.company_id = ur.company_id
         JOIN company_roles cr ON cr.id = ur.role_id AND cr.company_id = ur.company_id
        WHERE ur.company_id = ?
          AND cr.is_active = 1
          AND (u.status IS NULL OR u.status = 'active')
        ORDER BY u.name`).bind(user.company_id).all()).results || [];
		} catch {}
	}
	let stageTargetsMap = {};
	try {
		const stRes = await db.prepare("SELECT stage, target_date FROM rfq_stage_targets WHERE rfq_id = ? AND company_id = ?").bind(rfqId, user.company_id).all();
		for (const row of stRes.results || []) stageTargetsMap[row.stage] = row.target_date;
	} catch {}
	let deptTargetsMap = {};
	let deptTargetsByName = {};
	let deptTargetRows = [];
	try {
		deptTargetRows = (await db.prepare("SELECT department_id, department_name, target_date, assigned_to FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ? ORDER BY created_at").bind(rfqId, user.company_id).all()).results || [];
		for (const row of deptTargetRows) {
			deptTargetsMap[row.department_id] = row.target_date || "";
			if (row.department_name) deptTargetsByName[row.department_name] = row.target_date || "";
		}
	} catch {}
	let ownerNames = {};
	if (deptTargetRows.some((r) => r.assigned_to)) try {
		const ownerIds = deptTargetRows.filter((r) => r.assigned_to).map((r) => r.assigned_to);
		const placeholders = ownerIds.map(() => "?").join(",");
		const ownerRes = await db.prepare(`SELECT id, name, email FROM users WHERE id IN (${placeholders})`).bind(...ownerIds).all();
		for (const u of ownerRes.results || []) ownerNames[u.id] = u.name || u.email;
	} catch {}
	const isDynamic = true;
	let deptLabelsMap = {
		manufacturing_engineering: "Manufacturing Engineering",
		tool_engineering: "Tool Engineering",
		material: "Material",
		sourcing: "Sourcing"
	};
	let dynamicWorkflowSteps = [];
	let snapshotStepMapper = null;
	try {
		const projection = await getRfqWorkflowStageSteps(db, user.company_id, rfqId);
		if (projection && projection.steps.length > 0) {
			dynamicWorkflowSteps = projection.steps.map((s) => ({
				id: s.id,
				department_name: s.department_name,
				sequence: s.sequence,
				is_parallel: s.is_parallel,
				parallel_group: s.parallel_group,
				screen_key: s.screen_key,
				required_fields: s.required_fields ?? null,
				require_document: s.require_document ?? 1,
				owning_department_id: s.department_id ?? null
			}));
			snapshotStepMapper = projection.mapCurrentStepId;
		} else dynamicWorkflowSteps = await getTemplateSteps(db, user.company_id);
	} catch {}
	try {
		deptLabelsMap = await getDepartmentLabelsMap(db, user.company_id, dynamicWorkflowSteps);
	} catch (e) {}
	let workflowCurrentStepId = null;
	let workflowCurrentSequence = null;
	let workflowCurrentScreenKey = null;
	let workflowInstanceId = null;
	try {
		const wfState = await getWorkflowState(db, rfqId, user.company_id);
		if (wfState && wfState.instance && wfState.currentStep) {
			workflowCurrentStepId = snapshotStepMapper ? wfState.currentStep.id : wfState.instance.current_step_id;
			workflowCurrentSequence = wfState.instance.current_sequence;
			workflowCurrentScreenKey = wfState.currentStep.screen_key || null;
			workflowInstanceId = wfState.instance.id;
		} else if (wfState && wfState.instance) workflowInstanceId = wfState.instance.id;
	} catch (e) {
		console.error("[RFQ Detail] Failed to load workflow state", JSON.stringify({
			rfqId,
			error: e?.message
		}));
	}
	if (workflowCurrentScreenKey === "document_review" && workflowCurrentStepId) {
		const _step = dynamicWorkflowSteps.find((s) => s.id === workflowCurrentStepId);
		if (_step) {
			const _deptLower = _step.department_name.toLowerCase().trim();
			const _MGMT_NAMES = [
				"management",
				"management review",
				"director",
				"gm approval",
				"general manager"
			];
			if (_MGMT_NAMES.includes(_deptLower)) workflowCurrentScreenKey = "management_approval";
			else if ([
				"commercial",
				"customer pricing",
				"costing",
				"pricing",
				"quotation",
				"quotations"
			].includes(_deptLower)) if (dynamicWorkflowSteps.find((s) => s.sequence < _step.sequence && s.is_parallel === 0 && (s.screen_key === "management_approval" || _MGMT_NAMES.includes(s.department_name.toLowerCase().trim())))) workflowCurrentScreenKey = "quote_preparation";
			else workflowCurrentScreenKey = "cost_entry";
			else if ([
				"business development",
				"sales",
				"bd"
			].includes(_deptLower)) {
				const _seqSteps = dynamicWorkflowSteps.filter((s) => s.is_parallel === 0);
				const _maxSeq = Math.max(..._seqSteps.map((s) => s.sequence));
				if (_step.sequence === _maxSeq) workflowCurrentScreenKey = "submission";
			}
		}
	}
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action")?.toString();
		if (action === "set_intended_driver" || action === "remove_intended_driver") {
			if (!canEditRfqHeader(resolveAccessType(user))) return new Response(JSON.stringify({
				error: "Forbidden",
				message: "Only Business Development can change the intended Project Lead."
			}), {
				status: 403,
				headers: { "Content-Type": "application/json" }
			});
			if ([
				"won",
				"lost",
				"cancelled"
			].includes(rfq.status)) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("Cannot change the intended Project Lead on a closed RFQ.")}`);
			try {
				if (action === "remove_intended_driver") {
					const before = await getRfqIntendedDriver(db, user.company_id, rfqId);
					await removeRfqIntendedDriver(db, user.company_id, rfqId, user.id, form.get("reason")?.toString().trim() || null);
					await logAudit(db, {
						userId: user.id,
						userEmail: user.email,
						action: "rfq.updated",
						entityType: "rfq",
						entityId: rfqId,
						oldValue: {
							intended_project_driver_user_id: before.user_id,
							intended_project_driver_role_id: before.role_id
						},
						newValue: {
							intended_project_driver_user_id: null,
							intended_project_driver_role_id: null
						},
						ipAddress: getClientIp(Astro.request)
					});
					return Astro.redirect(`/workspace/rfqs/${rfqId}/?msg=${encodeURIComponent("Intended Project Lead removed.")}`);
				}
				const roleId = form.get("intended_project_driver_role_id")?.toString().trim() || "";
				const userId = form.get("intended_project_driver_user_id")?.toString().trim() || "";
				if (!roleId || !userId) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("Select both a role and a person for the intended Project Lead.")}`);
				const before = await getRfqIntendedDriver(db, user.company_id, rfqId);
				const after = await assignRfqIntendedDriver(db, user.company_id, rfqId, {
					roleId,
					userId,
					performedBy: user.id,
					reason: form.get("reason")?.toString().trim() || null
				});
				await logAudit(db, {
					userId: user.id,
					userEmail: user.email,
					action: "rfq.updated",
					entityType: "rfq",
					entityId: rfqId,
					oldValue: {
						intended_project_driver_user_id: before.user_id,
						intended_project_driver_role_id: before.role_id
					},
					newValue: {
						intended_project_driver_user_id: after.user_id,
						intended_project_driver_role_id: after.role_id
					},
					ipAddress: getClientIp(Astro.request)
				});
				return Astro.redirect(`/workspace/rfqs/${rfqId}/?msg=${encodeURIComponent("Intended Project Lead saved.")}`);
			} catch (e) {
				if (e instanceof DriverValidationError) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("Could not save intended Project Lead: " + e.message)}`);
				throw e;
			}
		}
		if (action === "update_rfq") {
			if (!canEditRfqHeader(resolveAccessType(user))) {
				console.warn("[RFQ Detail] Unauthorized edit attempt", JSON.stringify({
					rfqId,
					userId: user.id,
					accessType: resolveAccessType(user)
				}));
				return new Response(JSON.stringify({
					error: "Forbidden",
					message: "Only Business Development can edit the RFQ header."
				}), {
					status: 403,
					headers: { "Content-Type": "application/json" }
				});
			}
			if ([
				"won",
				"lost",
				"cancelled"
			].includes(rfq.status)) return Astro.redirect(`/workspace/rfqs/${rfqId}/`);
			const fields = {
				customer_id: form.get("customer_id")?.toString() || null,
				customer_rfq_number: form.get("customer_rfq_number")?.toString().trim() || null,
				internal_rfq_reference: form.get("internal_rfq_reference")?.toString().trim() || null,
				customer_drawing_number: form.get("customer_drawing_number")?.toString().trim() || null,
				customer_part_number: form.get("customer_part_number")?.toString().trim() || null,
				customer_location: form.get("customer_location")?.toString().trim() || null,
				industry: form.get("industry")?.toString().trim() || null,
				rfq_type: form.get("rfq_type")?.toString() || "single_part",
				manufacturing_process: form.get("manufacturing_process")?.toString() || null,
				product_category: form.get("product_category")?.toString().trim() || null,
				product_number: form.get("product_number")?.toString().trim() || null,
				rfq_source: form.get("rfq_source")?.toString() || null,
				part_name: form.get("part_name")?.toString().trim() || null,
				quantity: parseInt(form.get("quantity")?.toString() || "0") || null,
				quantity_unit: form.get("quantity_unit")?.toString() || "pieces",
				rfq_received_date: form.get("rfq_received_date")?.toString() || null,
				quote_submission_due_date: form.get("quote_submission_due_date")?.toString() || null,
				sop_date: form.get("sop_date")?.toString() || null,
				priority: form.get("priority")?.toString() || "medium",
				status: form.get("status")?.toString() || rfq.status,
				estimated_value: parseFloat(form.get("estimated_value")?.toString() || "0") || null,
				currency_code: form.get("currency_code")?.toString() || "INR",
				material: form.get("material")?.toString().trim() || null,
				thickness: parseFloat(form.get("thickness")?.toString() || "0") || null,
				win_probability: parseInt(form.get("win_probability")?.toString() || "") || null,
				notes: form.get("notes")?.toString().trim() || null
			};
			const fieldLabels = {
				customer_id: "Customer",
				customer_rfq_number: "Customer RFQ Number",
				internal_rfq_reference: "Internal RFQ Reference",
				customer_drawing_number: "Customer Drawing Number",
				customer_part_number: "Customer Part Number",
				customer_location: "Customer Location",
				industry: "Industry",
				rfq_type: "RFQ Type",
				manufacturing_process: "Manufacturing Process",
				product_category: "Product Category",
				product_number: "Product Number",
				rfq_source: "RFQ Source",
				part_name: "Part / Assembly Name",
				quantity: "Quantity",
				quantity_unit: "Quantity Unit",
				rfq_received_date: "RFQ Received Date",
				quote_submission_due_date: "Quote Submission Due Date",
				sop_date: "SOP Date",
				priority: "Priority",
				status: "Status",
				estimated_value: "Estimated Value",
				currency_code: "Currency",
				material: "Material",
				thickness: "Thickness",
				win_probability: "Win Probability",
				notes: "Notes"
			};
			const changes = [];
			for (const [key, newVal] of Object.entries(fields)) {
				const oldVal = rfq[key];
				const oldNorm = oldVal === void 0 || oldVal === null ? null : oldVal;
				const newNorm = newVal === void 0 || newVal === null ? null : newVal;
				if (String(oldNorm) !== String(newNorm)) {
					const label = fieldLabels[key] || key;
					if (key === "status") changes.push(`Status changed: ${oldNorm || "none"} → ${newNorm}`);
					else if (key === "estimated_value") changes.push(`${label} changed: ${oldNorm ? formatCurrency(Number(oldNorm), rfq.currency_code || "INR") : "—"} → ${newNorm ? formatCurrency(Number(newNorm), fields.currency_code || "INR") : "—"}`);
					else changes.push(`${label} changed: ${oldNorm || "—"} → ${newNorm || "—"}`);
				}
			}
			let editErrors = {};
			if (Object.keys(editErrors).length > 0) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent(Object.values(editErrors).join(" "))}`);
			if (rfq.status === "costing" && fields.status === "quote_ready") {
				const { categories: guardCats, activitiesByCategory: guardActs } = await loadCostingReviewData(db, rfqId);
				const { validateCostingToQuoteReady } = await import("./costing-workflow_ljfgTgwc.mjs").then((n) => n.a);
				const check = validateCostingToQuoteReady(guardCats, guardActs);
				if (!check.allowed) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent(check.message)}`);
			}
			if (rfq.status === "quote_ready" && fields.status === "quote_sent") {
				const missingFields = [];
				if (!rfq.quoted_price) missingFields.push("Quoted Price Per Piece");
				if (missingFields.length > 0) return Astro.redirect(`/workspace/rfqs/${rfqId}?fill_commercial=1&error=${encodeURIComponent("Please complete required fields: " + missingFields.join(", "))}#commercial-quotation`);
			}
			await db.prepare(`UPDATE rfqs SET customer_id=?, customer_rfq_number=?, rfq_type=?, rfq_source=?, part_name=?, quantity=?, quantity_unit=?, priority=?, status=?, estimated_value=?, currency_code=?, material=?, thickness=?, win_probability=?, notes=?, updated_at=datetime('now') WHERE id=? AND company_id=?`).bind(fields.customer_id, fields.customer_rfq_number, fields.rfq_type, fields.rfq_source, fields.part_name, fields.quantity, fields.quantity_unit, fields.priority, fields.status, fields.estimated_value, fields.currency_code, fields.material, fields.thickness, fields.win_probability, fields.notes, rfqId, user.company_id).run();
			for (const s of [
				{
					stage: "reviewing",
					owner: "Product Development",
					field: "target_product_development"
				},
				{
					stage: "consolidation",
					owner: "Product Development",
					field: "target_consolidation"
				},
				{
					stage: "costing",
					owner: "Customer Pricing",
					field: "target_customer_pricing"
				},
				{
					stage: "management_review",
					owner: "Management",
					field: "target_management_review"
				},
				{
					stage: "quote_ready",
					owner: "Customer Pricing",
					field: "target_quote_ready"
				},
				{
					stage: "quote_sent",
					owner: "Customer Pricing",
					field: "target_quote_submitted"
				}
			]) {
				const d = form.get(s.field)?.toString() || "";
				if (d) try {
					await db.prepare(`INSERT INTO rfq_stage_targets (id, company_id, rfq_id, stage, owner_department, target_date, status) VALUES (?, ?, ?, ?, ?, ?, 'not_started') ON CONFLICT(rfq_id, stage) DO UPDATE SET target_date = ?, owner_department = ?`).bind(crypto.randomUUID(), user.company_id, rfqId, s.stage, s.owner, d, d, s.owner).run();
				} catch {}
			}
			const selectedDeptIds = form.getAll("dept_ids[]").map((v) => v.toString());
			for (const deptId of selectedDeptIds) {
				const targetDate = form.get(`dept_target_${deptId}`)?.toString() || "";
				if (targetDate) try {
					await db.prepare(`UPDATE rfq_department_targets SET target_date = ? WHERE rfq_id = ? AND company_id = ? AND department_id = ?`).bind(targetDate, rfqId, user.company_id, deptId).run();
				} catch {}
			}
			for (const desc of changes) await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'field_changed', 'rfq', ?, ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, desc, JSON.stringify({ rfq_number: rfq.rfq_number })).run();
			if (changes.length > 0) {
				const statusChanged = fields.status !== rfq.status;
				await logAudit(db, {
					userId: user.id,
					userEmail: user.email,
					action: statusChanged ? "rfq.status_changed" : "rfq.updated",
					entityType: "rfq",
					entityId: rfqId,
					oldValue: statusChanged ? { status: rfq.status } : void 0,
					newValue: statusChanged ? { status: fields.status } : { changes: changes.slice(0, 5) },
					ipAddress: getClientIp(Astro.request)
				});
			}
			if (changes.length === 0) {}
			return Astro.redirect(`/workspace/rfqs/${rfqId}?saved=1`);
		}
		if (action === "add_note") {
			const content = form.get("content")?.toString().trim();
			if (content) {
				await db.prepare("INSERT INTO notes (id, user_id, rfq_id, content) VALUES (?, ?, ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, content).run();
				await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'note_added', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Note added to RFQ ${rfq.rfq_number}`).run();
			}
			return Astro.redirect(`/workspace/rfqs/${rfqId}/`);
		}
		if (action === "advance_status") {
			const newStatus = form.get("new_status")?.toString();
			if (newStatus) {
				const expectedStatus = form.get("expected_status")?.toString();
				if (expectedStatus && expectedStatus !== rfq.status) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("Workflow state has changed. Please refresh and try again.")}`);
				const FINAL_TERMINAL = [
					"won",
					"lost",
					"cancelled"
				];
				if (FINAL_TERMINAL.includes(rfq.status)) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("Cannot perform actions on a closed RFQ.")}`);
				if (rfq.status === "completed" && !FINAL_TERMINAL.includes(newStatus)) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("This RFQ workflow is completed. You can only mark it as Won or Lost.")}`);
				const permStatus = rfq.status;
				let hasPermission = false;
				try {
					const permTarget = newStatus.startsWith("__") ? newStatus : "__advance_next__";
					hasPermission = await canPerformActionDynamic(db, {
						rfqId,
						companyId: user.company_id,
						userAccessType: resolveAccessType(user),
						userId: user.id
					}, permTarget);
				} catch (e) {
					console.error("[advance_status] canPerformActionDynamic threw", JSON.stringify({
						rfqId,
						companyId: user.company_id,
						newStatus,
						error: e?.message || String(e)
					}));
					hasPermission = true;
				}
				if (!hasPermission) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("You do not have permission to perform this action.")}`);
				const { advanceWorkflow } = await import("./rfq-pipeline_mB9qz-wk.mjs").then((n) => n.i);
				if (permStatus === "quote_ready" && newStatus === "quote_sent") {
					const missing = [];
					if (!rfq.quoted_price) missing.push("Quoted Price Per Piece");
					if (missing.length > 0) return Astro.redirect(`/workspace/rfqs/${rfqId}?fill_commercial=1&error=${encodeURIComponent("Please complete required fields: " + missing.join(", "))}#commercial-quotation`);
					const submissionTs = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
					await db.prepare("UPDATE rfqs SET quote_submitted_at = ?, customer_submission_date = ?, updated_at = ? WHERE id = ? AND company_id = ?").bind(submissionTs, submissionTs, submissionTs, rfqId, user.company_id).run();
				}
				if (permStatus === "consolidation" && (newStatus === "costing" || newStatus === "commercial") || workflowCurrentScreenKey === "consolidation") {
					const pendingDepts = await db.prepare("SELECT d.department_name FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id WHERE dt.rfq_id = ? AND dt.company_id = ? AND dt.status != 'completed'").bind(rfqId, user.company_id).all();
					if (pendingDepts.results && pendingDepts.results.length > 0) {
						const deptNames = pendingDepts.results.map((d) => d.department_name).join(", ");
						return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("All assigned parallel department reviews must be completed before Product Development can perform Consolidation. Pending: " + deptNames)}`);
					}
					const pdDocCount = await db.prepare("SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'pd_consolidation'").bind(rfqId, user.company_id).first();
					if (!pdDocCount || pdDocCount.cnt < 1) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("Please upload at least one Product Development Consolidation document before submitting this RFQ to Customer Pricing.")}`);
					const lockTs = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
					await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'pd_consolidation' AND is_locked = 0").bind(lockTs, rfqId, user.company_id).run();
				}
				if (permStatus === "costing" && newStatus === "management_review") {
					const cpDocCount = await db.prepare("SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing'").bind(rfqId, user.company_id).first();
					if (!cpDocCount || cpDocCount.cnt < 1) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("Please upload at least one Customer Pricing document before submitting this RFQ for Management Review.")}`);
					const cpLockTs = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
					await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing' AND is_locked = 0").bind(cpLockTs, rfqId, user.company_id).run();
				}
				if (workflowCurrentScreenKey === "document_review" && workflowCurrentStepId) {
					const currentStep = dynamicWorkflowSteps.find((s) => s.id === workflowCurrentStepId);
					if (currentStep && currentStep.is_parallel === 0) {
						const stepSlug = currentStep.department_name.toLowerCase().replace(/\s+/g, "_");
						const stepSourceType = stepSlug + "_step";
						const stepDocCount = await db.prepare("SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND (source_type = ? OR source_type = ? OR source_type = 'department_handoff')").bind(rfqId, user.company_id, stepSourceType, stepSlug + "_review").first();
						if (!stepDocCount || stepDocCount.cnt < 1) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent(`Please upload at least one ${currentStep.department_name} document before advancing the workflow.`)}`);
						const stepLockTs = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
						await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND (source_type = ? OR source_type = ?) AND is_locked = 0").bind(stepLockTs, rfqId, user.company_id, stepSourceType, stepSlug + "_review").run();
					}
				}
				if (workflowCurrentScreenKey === "management_approval") {
					const approvalTs = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
					if (newStatus === "__advance_next__") {
						await db.prepare("UPDATE rfqs SET management_approved_at = ?, management_approved_by = ?, management_rejection_reason = NULL WHERE id = ? AND company_id = ?").bind(approvalTs, user.id, rfqId, user.company_id).run();
						await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'management_review' AND is_locked = 0").bind(approvalTs, rfqId, user.company_id).run();
					} else if (newStatus === "__go_back_one__" || newStatus === "__go_back_two__") {
						const reason = form.get("rejection_reason")?.toString()?.trim() || "Sent back by Management";
						await db.prepare("UPDATE rfqs SET management_rejection_reason = ?, management_approved_at = NULL, management_approved_by = NULL WHERE id = ? AND company_id = ?").bind(reason, rfqId, user.company_id).run();
					}
				}
				const engineTarget = newStatus.startsWith("__") ? newStatus : "__advance_next__";
				let result;
				try {
					result = await advanceWorkflow(db, rfqId, rfq.status, engineTarget, user.id, user.company_id);
				} catch (e) {
					console.error("[advance_status] advanceWorkflow threw", JSON.stringify({
						rfqId,
						companyId: user.company_id,
						from: rfq.status,
						to: newStatus,
						engineTarget,
						isDynamic,
						error: e?.message || String(e)
					}));
					return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("Workflow transition failed unexpectedly. Please try again.")}`);
				}
				if (!result.success) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent(result.error || "Transition failed.")}`);
				try {
					await logAudit(db, {
						userId: user.id,
						userEmail: user.email,
						action: "rfq.status_changed",
						entityType: "rfq",
						entityId: rfqId,
						oldValue: { status: rfq.status },
						newValue: { status: newStatus },
						ipAddress: getClientIp(Astro.request)
					});
				} catch (e) {
					console.error("[advance_status] audit log failed", JSON.stringify({
						rfqId,
						companyId: user.company_id,
						from: rfq.status,
						to: newStatus,
						error: e?.message || String(e)
					}));
				}
				return Astro.redirect(`/workspace/rfqs/${rfqId}?success=${encodeURIComponent("Workflow advanced successfully.")}`);
			}
			return Astro.redirect(`/workspace/rfqs/${rfqId}/`);
		}
		if (action === "edit_note") {
			const noteId = form.get("note_id")?.toString();
			const content = form.get("content")?.toString().trim();
			if (noteId && content) await db.prepare("UPDATE notes SET content = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ? AND rfq_id = ?").bind(content, noteId, user.id, rfqId).run();
			return Astro.redirect(`/workspace/rfqs/${rfqId}/`);
		}
		if (action === "delete_note") {
			const noteId = form.get("note_id")?.toString();
			if (noteId) await db.prepare("DELETE FROM notes WHERE id = ? AND user_id = ? AND rfq_id = ?").bind(noteId, user.id, rfqId).run();
			return Astro.redirect(`/workspace/rfqs/${rfqId}/`);
		}
		if (action === "upload_attachment") {
			const file = form.get("file");
			const allowedExts = [
				".pdf",
				".xlsx",
				".docx",
				".step",
				".stp",
				".dxf",
				".dwg",
				".zip"
			];
			if (file && file.size > 0) {
				const ext = "." + file.name.split(".").pop().toLowerCase();
				if (!allowedExts.includes(ext)) return Astro.redirect(`/workspace/rfqs/${rfqId}/`);
				const attachId = crypto.randomUUID();
				const storageKey = `rfq/${rfqId}/${attachId}-${file.name}`;
				await env.STORAGE.put(storageKey, await file.arrayBuffer(), { httpMetadata: { contentType: file.type || "application/octet-stream" } });
				await db.prepare("INSERT INTO rfq_attachments (id, rfq_id, user_id, file_name, file_size, file_type, storage_key) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(attachId, rfqId, user.id, file.name, file.size, file.type || "application/octet-stream", storageKey).run();
				await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'attachment_uploaded', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Uploaded ${file.name}`).run();
				await logAudit(db, {
					userId: user.id,
					userEmail: user.email,
					action: "file.uploaded",
					entityType: "file",
					entityId: attachId,
					newValue: {
						file_name: file.name,
						rfq_id: rfqId
					},
					ipAddress: getClientIp(Astro.request)
				});
			}
			return Astro.redirect(`/workspace/rfqs/${rfqId}/`);
		}
		if (action === "delete_attachment") {
			const attachId = form.get("attachment_id")?.toString();
			if (attachId) {
				const att = await db.prepare("SELECT file_name, storage_key FROM rfq_attachments WHERE id = ? AND user_id = ?").bind(attachId, user.id).first();
				await db.prepare("DELETE FROM rfq_attachments WHERE id = ? AND user_id = ?").bind(attachId, user.id).run();
				if (att) {
					await env.STORAGE.delete(att.storage_key);
					await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'attachment_deleted', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Deleted ${att.file_name}`).run();
				}
			}
			return Astro.redirect(`/workspace/rfqs/${rfqId}/`);
		}
		if (action === "send_quote") {
			if (!rfq.customer_email) return Astro.redirect(`/workspace/rfqs/${rfqId}?err=no_email`);
			if (!resendKey) return Astro.redirect(`/workspace/rfqs/${rfqId}?err=no_key`);
			if (!rfq.quoted_price || !rfq.total_quote_value) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("Cannot send quote email. Complete all required Commercial & Quotation fields first.")}`);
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
				subject: `Quotation: ${rfq.rfq_number}${rfq.part_name ? ` — ${rfq.part_name}` : ""}`,
				html,
				replyTo: user.email
			});
			if (result.success) {
				await db.prepare("UPDATE rfqs SET status = 'quote_sent', updated_at = datetime('now') WHERE id = ? AND user_id = ?").bind(rfqId, user.id).run();
				await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'quote_sent', 'rfq', ?, ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Quote emailed to ${rfq.customer_email}`, JSON.stringify({ email_id: result.id })).run();
				return Astro.redirect(`/workspace/rfqs/${rfqId}?sent=1`);
			}
			return Astro.redirect(`/workspace/rfqs/${rfqId}?err=send_failed`);
		}
		if (action === "init_costing_reviews") {
			const templateId = form.get("template_id")?.toString();
			let categories = [];
			if (templateId) {
				if (await db.prepare("SELECT id FROM costing_templates WHERE id = ? AND user_id = ?").bind(templateId, user.id).first()) {
					const tCats = await db.prepare("SELECT id, category_key, is_required, sort_order, responsible_department FROM costing_template_categories WHERE template_id = ? ORDER BY sort_order").bind(templateId).all();
					const allTActs = await db.prepare("SELECT ta.template_category_id, ta.name FROM costing_template_activities ta JOIN costing_template_categories tc ON ta.template_category_id = tc.id WHERE tc.template_id = ? ORDER BY ta.template_category_id, ta.sort_order").bind(templateId).all();
					const actsByTCat = {};
					for (const a of allTActs.results || []) {
						if (!actsByTCat[a.template_category_id]) actsByTCat[a.template_category_id] = [];
						actsByTCat[a.template_category_id].push(a.name);
					}
					for (const tc of tCats.results) categories.push({
						key: tc.category_key,
						isRequired: tc.is_required,
						sort: tc.sort_order,
						dept: tc.responsible_department,
						activities: actsByTCat[tc.id] || []
					});
				}
			}
			if (categories.length === 0) {
				const { REVIEW_CATEGORIES: RC, getSubActivities, MANDATORY_FOR_QUOTE_READY: MFQ } = await import("./costing-workflow_ljfgTgwc.mjs").then((n) => n.a);
				const subActs = getSubActivities(rfq.manufacturing_process);
				categories = RC.map((c) => ({
					key: c.key,
					isRequired: MFQ.includes(c.key) ? 1 : 0,
					sort: c.sort,
					dept: null,
					activities: subActs[c.key] || []
				}));
			}
			const batchStmts = [db.prepare("DELETE FROM rfq_review_categories WHERE rfq_id = ?").bind(rfqId)];
			for (const cat of categories) {
				const catId = crypto.randomUUID();
				batchStmts.push(db.prepare("INSERT INTO rfq_review_categories (id, rfq_id, category_key, status, is_required, sort_order, assigned_department) VALUES (?, ?, ?, 'not_started', ?, ?, ?)").bind(catId, rfqId, cat.key, cat.isRequired, cat.sort, cat.dept));
				for (let i = 0; i < cat.activities.length; i++) batchStmts.push(db.prepare("INSERT INTO rfq_review_activities (id, review_category_id, name, status, sort_order) VALUES (?, ?, ?, 'not_started', ?)").bind(crypto.randomUUID(), catId, cat.activities[i], i));
			}
			await db.batch(batchStmts);
			return Astro.redirect(`/workspace/rfqs/${rfqId}?reviews_init=1#costing-dashboard`);
		}
		if (action === "update_review_status") {
			const categoryId = form.get("category_id")?.toString();
			const newStatus = form.get("new_status")?.toString();
			if (categoryId && newStatus) {
				if (!await db.prepare("SELECT id FROM rfq_review_categories WHERE id = ? AND rfq_id = ?").bind(categoryId, rfqId).first()) return Astro.redirect(`/workspace/rfqs/${rfqId}/`);
				const actCount = await db.prepare("SELECT COUNT(*) as c FROM rfq_review_activities WHERE review_category_id = ?").bind(categoryId).first();
				if (actCount && actCount.c === 0) {
					const completedDate = newStatus === "completed" ? todayIST() : null;
					await db.prepare("UPDATE rfq_review_categories SET status = ?, completed_date = ?, updated_at = datetime('now') WHERE id = ? AND rfq_id = ?").bind(newStatus, completedDate, categoryId, rfqId).run();
					if (newStatus === "completed") await logAudit(db, {
						userId: user.id,
						userEmail: user.email,
						action: "costing.approved",
						entityType: "rfq",
						entityId: rfqId,
						newValue: {
							category_id: categoryId,
							status: newStatus
						},
						ipAddress: getClientIp(Astro.request)
					});
					if (rfq.status === "costing") {
						const { categories: allCatsArr, activitiesByCategory: actsByCategory } = await loadCostingReviewData(db, rfqId);
						const { canTransitionToQuoteReady: checkReady } = await import("./costing-workflow_ljfgTgwc.mjs").then((n) => n.a);
						if (checkReady(allCatsArr, actsByCategory).allowed) {
							await db.prepare("UPDATE rfqs SET status = 'quote_ready', updated_at = datetime('now') WHERE id = ?").bind(rfqId).run();
							await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'status_changed', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, "RFQ automatically moved from Costing to Quote Ready after completion of all mandatory reviews and approvals.").run();
							await db.prepare("INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link) VALUES (?, ?, ?, 'quote_ready', 'RFQ Quote Ready', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `${rfq.rfq_number} is now Quote Ready — all mandatory reviews completed.`, `/workspace/rfqs/${rfqId}/`).run();
							if (workflowInstanceId) try {
								const quoteStep = dynamicWorkflowSteps.find((s) => s.screen_key === "quote_preparation");
								if (quoteStep) await db.prepare("UPDATE workflow_instances SET current_step_id = ?, current_sequence = ?, updated_at = datetime('now') WHERE id = ?").bind(quoteStep.id, quoteStep.sequence, workflowInstanceId).run();
							} catch (e) {
								console.error("[update_review_status] workflow_instances sync failed", JSON.stringify({
									rfqId,
									error: e?.message || String(e)
								}));
							}
						}
					}
				}
			}
			return Astro.redirect(`/workspace/rfqs/${rfqId}/`);
		}
		if (action === "management_approval") {
			const categoryId = form.get("category_id")?.toString();
			const decision = form.get("decision")?.toString();
			const remarks = form.get("remarks")?.toString().trim() || null;
			if (categoryId && decision) {
				if (!await db.prepare("SELECT id FROM rfq_review_categories WHERE id = ? AND rfq_id = ?").bind(categoryId, rfqId).first()) return Astro.redirect(`/workspace/rfqs/${rfqId}/`);
				const newStatus = {
					approve: "completed",
					reject: "rejected",
					rework: "rework_required"
				}[decision] || "not_started";
				const completedDate = newStatus === "completed" ? todayIST() : null;
				await db.prepare("UPDATE rfq_review_categories SET status = ?, completed_date = ?, remarks = ?, updated_at = datetime('now') WHERE id = ? AND rfq_id = ?").bind(newStatus, completedDate, remarks, categoryId, rfqId).run();
				await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'management_approval', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Management Approval status changed to ${newStatus === "completed" ? "Approved" : newStatus === "rejected" ? "Rejected" : "Rework Required"} by ${user.name}${remarks ? ": " + remarks : ""}`).run();
				await logAudit(db, {
					userId: user.id,
					userEmail: user.email,
					action: "management.approved",
					entityType: "rfq",
					entityId: rfqId,
					newValue: {
						decision,
						remarks
					},
					ipAddress: getClientIp(Astro.request)
				});
				if (rfq.status === "costing") {
					const { categories: allCatsArr, activitiesByCategory: actsByCategory } = await loadCostingReviewData(db, rfqId);
					const { canTransitionToQuoteReady: checkReady } = await import("./costing-workflow_ljfgTgwc.mjs").then((n) => n.a);
					if (checkReady(allCatsArr, actsByCategory).allowed) {
						await db.prepare("UPDATE rfqs SET status = 'quote_ready', updated_at = datetime('now') WHERE id = ?").bind(rfqId).run();
						await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'status_changed', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, "RFQ automatically moved from Costing to Quote Ready after completion of all mandatory reviews and approvals.").run();
						await db.prepare("INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link) VALUES (?, ?, ?, 'quote_ready', 'RFQ Quote Ready', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `${rfq.rfq_number} is now Quote Ready — all mandatory reviews completed.`, `/workspace/rfqs/${rfqId}/`).run();
						if (workflowInstanceId) try {
							const quoteStep = dynamicWorkflowSteps.find((s) => s.screen_key === "quote_preparation");
							if (quoteStep) await db.prepare("UPDATE workflow_instances SET current_step_id = ?, current_sequence = ?, updated_at = datetime('now') WHERE id = ?").bind(quoteStep.id, quoteStep.sequence, workflowInstanceId).run();
						} catch (e) {
							console.error("[management_approval] workflow_instances sync failed", JSON.stringify({
								rfqId,
								error: e?.message || String(e)
							}));
						}
					}
				}
			}
			return Astro.redirect(`/workspace/rfqs/${rfqId}/`);
		}
		if (action === "update_activity_status") {
			const activityId = form.get("activity_id")?.toString();
			const newStatus = form.get("new_status")?.toString();
			if (activityId && newStatus) {
				const actOwnership = await db.prepare("SELECT a.id, a.review_category_id FROM rfq_review_activities a JOIN rfq_review_categories c ON a.review_category_id = c.id WHERE a.id = ? AND c.rfq_id = ?").bind(activityId, rfqId).first();
				if (!actOwnership) return Astro.redirect(`/workspace/rfqs/${rfqId}/`);
				const completedDate = newStatus === "completed" ? todayIST() : null;
				await db.prepare("UPDATE rfq_review_activities SET status = ?, completed_date = ?, updated_at = datetime('now') WHERE id = ?").bind(newStatus, completedDate, activityId).run();
				const act = actOwnership;
				if (act) {
					const { calculateCategoryStatus } = await import("./costing-workflow_ljfgTgwc.mjs").then((n) => n.a);
					const derivedStatus = calculateCategoryStatus((await db.prepare("SELECT id, status FROM rfq_review_activities WHERE review_category_id = ?").bind(act.review_category_id).all()).results);
					const catCompleted = derivedStatus === "completed" ? todayIST() : null;
					await db.prepare("UPDATE rfq_review_categories SET status = ?, completed_date = ?, updated_at = datetime('now') WHERE id = ? AND rfq_id = ?").bind(derivedStatus, catCompleted, act.review_category_id, rfqId).run();
					if (rfq.status === "costing") {
						const { categories: allCatsArr, activitiesByCategory: actsByCategory } = await loadCostingReviewData(db, rfqId);
						const { canTransitionToQuoteReady: checkReady } = await import("./costing-workflow_ljfgTgwc.mjs").then((n) => n.a);
						if (checkReady(allCatsArr, actsByCategory).allowed) {
							await db.prepare("UPDATE rfqs SET status = 'quote_ready', updated_at = datetime('now') WHERE id = ?").bind(rfqId).run();
							await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'status_changed', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, "RFQ automatically moved from Costing to Quote Ready after completion of all mandatory reviews and approvals.").run();
							await db.prepare("INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link) VALUES (?, ?, ?, 'quote_ready', 'RFQ Quote Ready', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `${rfq.rfq_number} is now Quote Ready — all mandatory reviews completed.`, `/workspace/rfqs/${rfqId}/`).run();
							if (workflowInstanceId) try {
								const quoteStep = dynamicWorkflowSteps.find((s) => s.screen_key === "quote_preparation");
								if (quoteStep) await db.prepare("UPDATE workflow_instances SET current_step_id = ?, current_sequence = ?, updated_at = datetime('now') WHERE id = ?").bind(quoteStep.id, quoteStep.sequence, workflowInstanceId).run();
							} catch (e) {
								console.error("[update_activity_status] workflow_instances sync failed", JSON.stringify({
									rfqId,
									error: e?.message || String(e)
								}));
							}
						}
					}
				}
			}
			return Astro.redirect(`/workspace/rfqs/${rfqId}/`);
		}
		if (action === "update_commercial") {
			const quoted_price = parseFloat(form.get("quoted_price")?.toString() || "0") || null;
			const win_probability = parseInt(form.get("win_probability")?.toString() || "") || null;
			const commercial_remarks = form.get("commercial_remarks")?.toString().trim() || null;
			if (quoted_price !== null && quoted_price < 0) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("Quoted Price Per Unit must be non-negative.")}`);
			const componentNames = form.getAll("component_name[]").map((v) => v.toString().trim());
			const componentAmounts = form.getAll("component_amount[]").map((v) => parseFloat(v.toString()) || 0);
			const components = [];
			for (let i = 0; i < componentNames.length; i++) {
				const name = componentNames[i];
				const amount = componentAmounts[i] ?? 0;
				if (!name) continue;
				if (amount < 0) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent(`Component "${name}": amount must be non-negative.`)}`);
				components.push({
					name,
					amount
				});
			}
			const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
			await db.prepare(`UPDATE rfqs SET quoted_price = ?, win_probability = ?, commercial_remarks = ?, updated_at = ? WHERE id = ? AND company_id = ?`).bind(quoted_price, win_probability, commercial_remarks, ts, rfqId, user.company_id).run();
			await db.prepare(`DELETE FROM rfq_quote_components WHERE rfq_id = ? AND company_id = ? AND revision_id IS NULL`).bind(rfqId, user.company_id).run();
			for (let i = 0; i < components.length; i++) {
				const c = components[i];
				await db.prepare(`INSERT INTO rfq_quote_components (id, company_id, rfq_id, revision_id, component_name, amount, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), user.company_id, rfqId, c.name, c.amount, i, ts, ts).run();
			}
			const { results: volumes } = await db.prepare(`SELECT volume FROM rfq_program_volumes WHERE rfq_id = ?`).bind(rfqId).all();
			const totalProgramVolume = (volumes || []).reduce((sum, v) => sum + (v.volume || 0), 0);
			const estimatedTotalProgramValue = (quoted_price || 0) * totalProgramVolume + components.reduce((sum, c) => sum + c.amount, 0);
			if (quoted_price !== null && quoted_price > 0) await db.prepare(`UPDATE rfqs SET total_quote_value = ?, estimated_value = ?, updated_at = ? WHERE id = ? AND company_id = ?`).bind(estimatedTotalProgramValue, estimatedTotalProgramValue, ts, rfqId, user.company_id).run();
			return Astro.redirect(`/workspace/rfqs/${rfqId}?saved=1`);
		}
		if (action === "send_quotation") {
			const missing = [];
			if (!rfq.quoted_price) missing.push("Quoted Price Per Piece");
			if (missing.length > 0) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("Cannot send quotation. Missing: " + missing.join(", "))}`);
			const sendTs = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
			await db.prepare("UPDATE rfqs SET quote_submitted_at = ?, customer_submission_date = ?, updated_at = ? WHERE id = ? AND company_id = ?").bind(sendTs, sendTs, sendTs, rfqId, user.company_id).run();
			await db.prepare("UPDATE rfqs SET status = 'quote_sent', updated_at = datetime('now') WHERE id = ? AND company_id = ?").bind(rfqId, user.company_id).run();
			await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'quote_sent', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, "Quotation sent to customer").run();
			await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'status_changed', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, "RFQ status changed from Quote Ready to Quote Sent").run();
			return Astro.redirect(`/workspace/rfqs/${rfqId}?sent=1`);
		}
		if (action === "assign_departments") {
			const pdAccessType = resolveAccessType(user);
			if (pdAccessType !== "product_development" && pdAccessType !== "admin") return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("Only Product Development or Admin can assign departments.")}`);
			const selectedDeptIds = form.getAll("assign_dept_ids[]").map((v) => v.toString()).filter(Boolean);
			if (selectedDeptIds.length === 0) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent("Please select at least one department.")}`);
			(/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
			const stmts = [];
			for (const deptId of selectedDeptIds) {
				const targetDate = form.get(`assign_dept_target_${deptId}`)?.toString() || "";
				if (!targetDate) continue;
				const dept = await db.prepare("SELECT department_name FROM departments WHERE id = ? AND company_id = ?").bind(deptId, user.company_id).first();
				if (!dept) continue;
				if (await db.prepare("SELECT id FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ? AND department_id = ?").bind(rfqId, user.company_id, deptId).first()) continue;
				stmts.push(db.prepare(`INSERT INTO rfq_department_targets (id, company_id, rfq_id, department_id, department_name, target_date, assigned_to, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'not_started')`).bind(crypto.randomUUID(), user.company_id, rfqId, deptId, dept.department_name, targetDate, null));
			}
			if (stmts.length > 0) {
				await db.batch(stmts);
				await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'field_changed', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Assigned ${stmts.length} department(s) for parallel review`).run();
			}
			return Astro.redirect(`/workspace/rfqs/${rfqId}?success=${encodeURIComponent(`${stmts.length} department(s) assigned successfully.`)}`);
		}
		if (action === "dept_task_action") {
			const taskAction = form.get("task_action")?.toString();
			const taskId = form.get("task_id")?.toString();
			const remarks = form.get("remarks")?.toString().trim() || null;
			const submittedFindings = normalizeFindings({
				feasibility: form.get("feasibility")?.toString() ?? null,
				risk_level: form.get("risk_level")?.toString() ?? null,
				recommendation: form.get("recommendation")?.toString() ?? null
			});
			const feasibility = submittedFindings.feasibility;
			const riskLevel = submittedFindings.risk_level;
			const recommendation = submittedFindings.recommendation;
			const submittedSpecialized = normalizeSpecializedFindings({
				tooling_required: form.get("tooling_required")?.toString() ?? null,
				lead_time_risk: form.get("lead_time_risk")?.toString() ?? null,
				sourcing_cost_risk: form.get("sourcing_cost_risk")?.toString() ?? null
			});
			const toolingRequired = submittedSpecialized.tooling_required;
			const leadTimeRisk = submittedSpecialized.lead_time_risk;
			const sourcingCostRisk = submittedSpecialized.sourcing_cost_risk;
			if (!taskId || !taskAction) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=Invalid task action`);
			const task = await db.prepare("SELECT dt.id, dt.status, dt.rfq_id, dt.department_id, d.department_name FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id WHERE dt.id = ? AND dt.assigned_to = ? AND dt.company_id = ?").bind(taskId, user.id, user.company_id).first();
			if (!task) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=Task not found or not assigned to you`);
			const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
			const stmts = [];
			if (taskAction === "start") {
				if (task.status !== "assigned") return Astro.redirect(`/workspace/rfqs/${rfqId}?error=Task is not in assigned status`);
				stmts.push(db.prepare("UPDATE rfq_department_tasks SET status = 'in_progress', feasibility = COALESCE(?, feasibility), risk_level = COALESCE(?, risk_level), recommendation = COALESCE(?, recommendation), tooling_required = COALESCE(?, tooling_required), lead_time_risk = COALESCE(?, lead_time_risk), sourcing_cost_risk = COALESCE(?, sourcing_cost_risk), updated_at = ? WHERE id = ?").bind(feasibility, riskLevel, recommendation, toolingRequired, leadTimeRisk, sourcingCostRisk, ts, taskId));
				stmts.push(db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'task_started', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Department review started by ${user.name}`));
			} else if (taskAction === "save_findings") {
				if (!["assigned", "in_progress"].includes(task.status)) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=Findings can only be saved on an active task`);
				const nextStatus = task.status === "assigned" ? "in_progress" : task.status;
				stmts.push(db.prepare("UPDATE rfq_department_tasks SET status = ?, feasibility = COALESCE(?, feasibility), risk_level = COALESCE(?, risk_level), recommendation = COALESCE(?, recommendation), tooling_required = COALESCE(?, tooling_required), lead_time_risk = COALESCE(?, lead_time_risk), sourcing_cost_risk = COALESCE(?, sourcing_cost_risk), remarks = COALESCE(?, remarks), updated_at = ? WHERE id = ?").bind(nextStatus, feasibility, riskLevel, recommendation, toolingRequired, leadTimeRisk, sourcingCostRisk, remarks, ts, taskId));
				stmts.push(db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'task_findings_saved', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Review findings saved by ${user.name}`));
			} else if (taskAction === "complete") {
				if (!["assigned", "in_progress"].includes(task.status)) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=Task cannot be completed from current status`);
				const existing = await db.prepare("SELECT feasibility, risk_level, recommendation, tooling_required, lead_time_risk, sourcing_cost_risk FROM rfq_department_tasks WHERE id = ? AND company_id = ?").bind(taskId, user.company_id).first();
				const eff = effectiveFindings(submittedFindings, existing);
				const effFeasibility = eff.feasibility;
				const effRisk = eff.risk_level;
				const effRecommendation = eff.recommendation;
				const effTooling = toolingRequired ?? existing?.tooling_required ?? null;
				const effLeadTime = leadTimeRisk ?? existing?.lead_time_risk ?? null;
				const effSourcing = sourcingCostRisk ?? existing?.sourcing_cost_risk ?? null;
				let stepRequiredFields = null;
				let stepRequireDocument = 1;
				try {
					const stageCfg = await db.prepare("SELECT required_fields, require_document FROM rfq_workflow_stages WHERE company_id = ? AND rfq_id = ? AND owning_department_id = ? ORDER BY stage_sequence LIMIT 1").bind(user.company_id, rfqId, task.department_id).first();
					if (stageCfg) {
						stepRequiredFields = stageCfg.required_fields ?? null;
						stepRequireDocument = (stageCfg.require_document ?? 1) === 0 ? 0 : 1;
					}
				} catch {}
				const completionGate = checkCompletionGate(stepRequiredFields, {
					feasibility: effFeasibility,
					risk_level: effRisk,
					recommendation: effRecommendation,
					tooling_required: effTooling,
					lead_time_risk: effLeadTime,
					sourcing_cost_risk: effSourcing
				});
				if (!completionGate.ok) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent(`Please record your review findings before completing: ${completionGate.missing.join(", ")} required.`)}`);
				const userAt = resolveAccessType(user);
				const DEPT_SOURCE_TYPE_MAP = {
					manufacturing_engineering: {
						source_type: "mfg_review",
						label: "Manufacturing Engineering"
					},
					tool_engineering: {
						source_type: "tool_eng_review",
						label: "Tool Engineering"
					},
					material: {
						source_type: "material_review",
						label: "Material"
					},
					sourcing: {
						source_type: "sourcing_review",
						label: "Sourcing"
					}
				};
				let deptSourceType = null;
				let deptLabel = "";
				if (task.department_name) {
					const taskDeptName = task.department_name;
					const taskDeptAccessType = taskDeptName.toLowerCase().replace(/\s+/g, "_");
					if (DEPT_SOURCE_TYPE_MAP[taskDeptAccessType]) {
						deptSourceType = DEPT_SOURCE_TYPE_MAP[taskDeptAccessType].source_type;
						deptLabel = DEPT_SOURCE_TYPE_MAP[taskDeptAccessType].label;
					} else {
						deptSourceType = taskDeptAccessType + "_review";
						deptLabel = taskDeptName;
					}
				} else if (DEPT_SOURCE_TYPE_MAP[userAt]) {
					deptSourceType = DEPT_SOURCE_TYPE_MAP[userAt].source_type;
					deptLabel = DEPT_SOURCE_TYPE_MAP[userAt].label;
				} else if (await (async () => {
					try {
						return (await getParallelDepartments(db, user.company_id, dynamicWorkflowSteps)).some((d) => toAccessType(d.department_name) === userAt);
					} catch {
						return false;
					}
				})()) {
					deptSourceType = userAt + "_review";
					deptLabel = deptLabelsMap[userAt] || userAt.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
				}
				if (deptSourceType && stepRequireDocument === 1) {
					const deptDocCount = await db.prepare("SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = ?").bind(rfqId, user.company_id, deptSourceType).first();
					if (!deptDocCount || deptDocCount.cnt < 1) return Astro.redirect(`/workspace/rfqs/${rfqId}?error=${encodeURIComponent(`Please upload at least one ${deptLabel} document before submitting your review.`)}`);
				}
				if (deptSourceType) stmts.push(db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = ? AND is_locked = 0").bind(ts, rfqId, user.company_id, deptSourceType));
				stmts.push(db.prepare("UPDATE rfq_department_tasks SET status = 'completed', remarks = ?, feasibility = ?, risk_level = ?, recommendation = ?, tooling_required = ?, lead_time_risk = ?, sourcing_cost_risk = ?, actual_completion_date = ?, updated_at = ? WHERE id = ?").bind(remarks, effFeasibility, effRisk, effRecommendation, effTooling, effLeadTime, effSourcing, ts.slice(0, 10), ts, taskId));
				stmts.push(db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'task_completed', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Department review completed by ${user.name}`));
			} else if (taskAction === "request_clarification") {
				stmts.push(db.prepare("UPDATE rfq_department_tasks SET status = 'clarification_requested', clarification_reason = ?, updated_at = ? WHERE id = ?").bind(remarks || "Clarification needed", ts, taskId));
				stmts.push(db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'clarification_requested', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Clarification requested by ${user.name}: ${remarks || "No details provided"}`));
			} else if (taskAction === "reject") {
				stmts.push(db.prepare("UPDATE rfq_department_tasks SET status = 'rejected', rejection_reason = ?, updated_at = ? WHERE id = ?").bind(remarks || "Rejected", ts, taskId));
				stmts.push(db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'task_rejected', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Department review rejected by ${user.name}: ${remarks || "No reason provided"}`));
			}
			if (stmts.length > 0) {
				await db.batch(stmts);
				console.info("[DeptTaskAction]", JSON.stringify({
					taskId,
					taskAction,
					userId: user.id,
					rfqId
				}));
				if (taskAction === "complete") {
					const { autoAdvanceIfParallelComplete } = await import("./rfq-pipeline_mB9qz-wk.mjs").then((n) => n.i);
					await autoAdvanceIfParallelComplete(db, rfqId, user.company_id, user.id);
				}
			}
			return Astro.redirect(`/workspace/rfqs/${rfqId}?task_updated=1`);
		}
		if (action === "update_step_remarks") {
			const stepDepartment = form.get("step_department")?.toString();
			const stepRemarks = form.get("step_remarks")?.toString().trim() || null;
			if (stepDepartment) try {
				await db.prepare("UPDATE rfqs SET commercial_remarks = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?").bind(stepRemarks, rfqId, user.company_id).run();
			} catch {}
			return Astro.redirect(`/workspace/rfqs/${rfqId}?saved=1`);
		}
	}
	let customers = { results: [] };
	let rfqNotes = { results: [] };
	try {
		customers = await db.prepare("SELECT id, company_name FROM customers WHERE company_id = ? ORDER BY company_name").bind(user.company_id).all();
	} catch (_) {}
	try {
		rfqNotes = await db.prepare("SELECT * FROM notes WHERE rfq_id = ? AND user_id = ? ORDER BY created_at DESC").bind(rfqId, user.id).all();
	} catch (_) {}
	try {
		await db.prepare("SELECT * FROM rfq_attachments WHERE rfq_id = ? ORDER BY created_at DESC").bind(rfqId).all();
	} catch (_) {}
	let reviewCategories = [];
	let reviewActivities = {};
	let quoteReadyCheck = {
		allowed: false,
		blockers: []
	};
	let effectiveStatus = rfq.status;
	if ([
		"won",
		"lost",
		"cancelled",
		"completed"
	].includes(rfq.status)) effectiveStatus = rfq.status;
	else if (workflowCurrentScreenKey) {
		const currentStep = dynamicWorkflowSteps.find((s) => s.id === workflowCurrentStepId);
		if (currentStep && currentStep.is_parallel === 1) effectiveStatus = "parallel_review";
		else {
			const mapped = SCREEN_KEY_TO_LEGACY_STATUS[workflowCurrentScreenKey];
			if (mapped) effectiveStatus = mapped;
			else try {
				effectiveStatus = await resolveEffectiveStatus(db, user.company_id, rfq.status, rfqId);
			} catch {}
		}
	} else try {
		effectiveStatus = await resolveEffectiveStatus(db, user.company_id, rfq.status, rfqId);
	} catch (e) {
		console.error("[RFQ Detail] resolveEffectiveStatus failed", JSON.stringify({
			rfqId,
			status: rfq.status,
			error: e?.message
		}));
	}
	const isHeaderTerminal = [
		"won",
		"lost",
		"cancelled",
		"archived",
		"completed"
	].includes(rfq.status);
	const terminalStageLabel = isHeaderTerminal ? getStageLabel(rfq.status) : null;
	const terminalOwnerLabel = isHeaderTerminal ? "Closed" : null;
	if (effectiveStatus === "costing" || effectiveStatus === "quote_ready") try {
		const costingData = await loadCostingReviewData(db, rfqId);
		reviewCategories = costingData.categories;
		reviewActivities = costingData.activitiesByCategory;
		computeCompletion(reviewCategories);
		quoteReadyCheck = canTransitionToQuoteReady(reviewCategories, reviewActivities);
	} catch (_) {}
	let parallelReviews = [];
	try {
		parallelReviews = (await db.prepare("SELECT pr.*, u.name as reviewer_name FROM rfq_parallel_reviews pr LEFT JOIN users u ON pr.assigned_to = u.id WHERE pr.rfq_id = ? ORDER BY pr.review_type").bind(rfqId).all()).results || [];
	} catch (_) {}
	let deptTasks = [];
	try {
		deptTasks = (await db.prepare(`SELECT dt.*, d.department_name, u.name as assigned_user_name
     FROM rfq_department_tasks dt
     JOIN departments d ON dt.department_id = d.id
     LEFT JOIN users u ON dt.assigned_to = u.id
     WHERE dt.rfq_id = ? AND dt.company_id = ?
     ORDER BY d.sort_order, d.department_name`).bind(rfqId, user.company_id).all()).results || [];
	} catch (_) {}
	let activityLog = [];
	try {
		activityLog = (await db.prepare(`SELECT a.id, a.type, a.description, a.created_at, u.name as user_name FROM activity a LEFT JOIN users u ON a.user_id = u.id WHERE a.entity_type = 'rfq' AND a.entity_id = ? ORDER BY a.created_at DESC LIMIT 50`).bind(rfqId).all()).results || [];
	} catch (_) {}
	if (activityLog.length === 0) try {
		activityLog = ((await db.prepare(`SELECT al.*, u.name as user_name FROM rfq_activity_logs al LEFT JOIN users u ON al.performed_by = u.id WHERE al.rfq_id = ? ORDER BY al.performed_at DESC LIMIT 50`).bind(rfqId).all()).results || []).map((l) => {
			let description = l.action_type;
			if (l.action_type === "reminder.sent") try {
				description = `Reminder sent to ${(l.new_value ? JSON.parse(l.new_value) : {}).recipient || "owner"}${l.user_name ? ` by ${l.user_name}` : ""}`;
			} catch {
				description = "Reminder sent";
			}
			else if (l.action_type === "escalation.sent") try {
				description = `Escalation sent to ${((l.new_value ? JSON.parse(l.new_value) : {}).targets || []).map((t) => t === "backup_user" ? "Backup User" : t === "department_manager" ? "Dept Manager" : "Program Manager").join(", ")}${l.user_name ? ` by ${l.user_name}` : ""}`;
			} catch {
				description = "Escalation sent";
			}
			return {
				...l,
				created_at: l.performed_at,
				description
			};
		});
	} catch (_) {}
	const rfqActivity = { results: activityLog };
	const todayDate = todayIST();
	const deptCompleted = deptTasks.filter((t) => t.status === "completed").length;
	const deptTotal = deptTasks.length || parallelReviews.length || 0;
	const deptProgress = deptTotal > 0 ? Math.round(deptCompleted / deptTotal * 100) : 0;
	const findingsReviews = deptTasks.filter((t) => t.feasibility || t.risk_level || t.recommendation);
	const highRiskDepts = deptTasks.filter((t) => t.risk_level === "high").map((t) => t.department_name);
	const conditionalOrNoFeasibilityDepts = deptTasks.filter((t) => t.feasibility === "no" || t.feasibility === "conditional").map((t) => ({
		name: t.department_name,
		feasibility: t.feasibility
	}));
	const hasOpenFindingIssues = highRiskDepts.length > 0 || conditionalOrNoFeasibilityDepts.length > 0;
	const readinessSummary = {
		completedReviews: deptCompleted,
		totalReviews: deptTotal,
		recordedFindings: findingsReviews.length,
		highRiskDepts,
		conditionalOrNoFeasibilityDepts,
		hasOpenFindingIssues
	};
	let quoteReady = null;
	try {
		const taskByDept = {};
		for (const t of deptTasks) if (t.department_id) taskByDept[t.department_id] = t;
		let stageRows = [];
		try {
			stageRows = (await db.prepare("SELECT stage_name, is_mandatory, required_fields, require_document, owning_department_id FROM rfq_workflow_stages WHERE company_id = ? AND rfq_id = ? ORDER BY stage_sequence").bind(user.company_id, rfqId).all()).results || [];
		} catch {}
		let stageInputs;
		if (stageRows.length > 0) stageInputs = stageRows.map((s) => {
			const t = s.owning_department_id ? taskByDept[s.owning_department_id] : null;
			return {
				stage_name: s.stage_name,
				is_mandatory: s.is_mandatory ?? 1,
				required_fields: s.required_fields ?? null,
				require_document: s.require_document ?? 1,
				task_status: t?.status ?? null,
				findings: t ? {
					feasibility: t.feasibility,
					risk_level: t.risk_level,
					recommendation: t.recommendation,
					tooling_required: t.tooling_required,
					lead_time_risk: t.lead_time_risk,
					sourcing_cost_risk: t.sourcing_cost_risk
				} : {}
			};
		});
		else stageInputs = deptTasks.map((t) => ({
			stage_name: t.department_name,
			is_mandatory: 1,
			required_fields: null,
			require_document: 1,
			task_status: t.status ?? null,
			findings: {
				feasibility: t.feasibility,
				risk_level: t.risk_level,
				recommendation: t.recommendation,
				tooling_required: t.tooling_required,
				lead_time_risk: t.lead_time_risk,
				sourcing_cost_risk: t.sourcing_cost_risk
			}
		}));
		if (stageInputs.length > 0) quoteReady = computeQuoteReady(stageInputs);
	} catch {
		quoteReady = null;
	}
	const FALLBACK_OWNER_MAP = {
		new: "Business Development",
		rfq_received: "Business Development",
		reviewing: "Product Development",
		rfq_preparation: "Product Development",
		parallel_review: "Product Development",
		department_reviews: "Product Development",
		consolidation: "Product Development",
		development_consolidation: "Product Development",
		costing: "Customer Pricing",
		pricing_review: "Customer Pricing",
		management_review: "Management",
		quote_ready: "Customer Pricing",
		quote_sent: "Business Development",
		quote_submitted: "Business Development",
		won: "Business Development",
		lost: "Business Development",
		hold: "Management",
		cancelled: "Management"
	};
	let OWNER_MAP = FALLBACK_OWNER_MAP;
	try {
		OWNER_MAP = await buildOwnerMapFromTemplate(db, user.company_id, dynamicWorkflowSteps);
	} catch {
		OWNER_MAP = FALLBACK_OWNER_MAP;
	}
	const currentOwner = (() => {
		if (isHeaderTerminal) return terminalOwnerLabel;
		if (workflowCurrentStepId) {
			const step = dynamicWorkflowSteps.find((s) => s.id === workflowCurrentStepId);
			if (step) {
				if (step.is_parallel === 1) return "Department Review";
				return step.department_name;
			}
		}
		return OWNER_MAP[rfq.status] || OWNER_MAP[effectiveStatus] || "Unknown";
	})();
	let bottleneck = null;
	let maxOverdue = 0;
	for (const t of deptTasks) if (t.status !== "completed" && t.target_date && t.target_date < todayDate) {
		const overdueDays = Math.floor((new Date(todayDate).getTime() - new Date(t.target_date).getTime()) / 864e5);
		if (overdueDays > maxOverdue) {
			maxOverdue = overdueDays;
			bottleneck = {
				...t,
				overdue_days: overdueDays
			};
		}
	}
	if (!bottleneck && parallelReviews.length > 0) {
		const pending = parallelReviews.find((r) => r.status !== "completed");
		if (pending) bottleneck = {
			department_name: deptLabelsMap[pending.review_type] || pending.review_type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
			assigned_user_name: pending.reviewer_name,
			overdue_days: 0,
			status: pending.status
		};
	}
	const userCanEditHeader = canEditRfqHeader(userAccessType);
	let effectiveAccessType = userAccessType;
	try {
		effectiveAccessType = await resolveEffectiveAccessType(db, user.company_id, userAccessType, dynamicWorkflowSteps);
	} catch {}
	const myDeptTask = deptTasks.find((t) => t.assigned_to === user.id);
	const isDeptReviewer = !!myDeptTask || await (async () => {
		try {
			return (await getParallelDepartments(db, user.company_id, dynamicWorkflowSteps)).some((d) => toAccessType(d.department_name) === userAccessType);
		} catch {}
		const DEPT_REVIEWER_ROLES = [
			"manufacturing_engineering",
			"tool_engineering",
			"material",
			"sourcing"
		];
		try {
			if (((await db.prepare(`SELECT COUNT(*) as cnt FROM workflow_template_steps wts
       JOIN workflow_templates wt ON wts.template_id = wt.id
       WHERE wt.company_id = ? AND wt.is_active = 1 AND wts.is_parallel = 1
         AND LOWER(REPLACE(wts.department_name, ' ', '_')) = ?`).bind(user.company_id, userAccessType).first())?.cnt || 0) > 0) return true;
			return DEPT_REVIEWER_ROLES.includes(userAccessType);
		} catch {
			return DEPT_REVIEWER_ROLES.includes(userAccessType);
		}
	})();
	let userDeptStep = null;
	if (isDeptReviewer) try {
		if (myDeptTask) userDeptStep = {
			department_name: myDeptTask.department_name,
			slug: toDepartmentSlug(myDeptTask.department_name),
			domId: toDepartmentDomId(myDeptTask.department_name)
		};
		if (!userDeptStep) {
			const myDept = (await getParallelDepartments(db, user.company_id, dynamicWorkflowSteps)).find((d) => toAccessType(d.department_name) === userAccessType);
			if (myDept) userDeptStep = {
				department_name: myDept.department_name,
				slug: toDepartmentSlug(myDept.department_name),
				domId: toDepartmentDomId(myDept.department_name)
			};
		}
	} catch {}
	let myStepRequiredFields = [
		"feasibility",
		"risk_level",
		"recommendation"
	];
	let myStepRequireDocument = true;
	if (myDeptTask?.department_id) try {
		const cfgRow = await db.prepare("SELECT required_fields, require_document FROM rfq_workflow_stages WHERE company_id = ? AND rfq_id = ? AND owning_department_id = ? ORDER BY stage_sequence LIMIT 1").bind(user.company_id, rfqId, myDeptTask.department_id).first();
		if (cfgRow) {
			const parsed = parseRequiredFields(cfgRow.required_fields);
			if (parsed.configured) myStepRequiredFields = parsed.fields;
			myStepRequireDocument = (cfgRow.require_document ?? 1) !== 0;
		}
	} catch {}
	const showTooling = myStepRequiredFields.includes("tooling_required");
	const showLeadTime = myStepRequiredFields.includes("lead_time_risk");
	const showSourcingCost = myStepRequiredFields.includes("sourcing_cost_risk");
	const showFeasibility = myStepRequiredFields.includes("feasibility");
	const showRiskLevel = myStepRequiredFields.includes("risk_level");
	const showRecommendation = myStepRequiredFields.includes("recommendation");
	let isCurrentStepOwner = false;
	let currentStepInfo = null;
	if (workflowCurrentStepId && !isDeptReviewer) {
		const currentStep = dynamicWorkflowSteps.find((s) => s.id === workflowCurrentStepId);
		if (currentStep && currentStep.is_parallel === 0) {
			if (userAccessType === toAccessType(currentStep.department_name) || effectiveAccessType === resolveCanonicalAccessType(currentStep.department_name) || userAccessType === "admin") {
				isCurrentStepOwner = true;
				currentStepInfo = {
					department_name: currentStep.department_name,
					screen_key: currentStep.screen_key,
					slug: toDepartmentSlug(currentStep.department_name),
					domId: toDepartmentDomId(currentStep.department_name)
				};
			}
		}
	}
	const MANAGEMENT_DEPT_NAMES = [
		"management",
		"management review",
		"director",
		"gm approval",
		"general manager"
	];
	if (isCurrentStepOwner && currentStepInfo && currentStepInfo.screen_key !== "management_approval") {
		const deptLower = currentStepInfo.department_name.toLowerCase().trim();
		if (MANAGEMENT_DEPT_NAMES.includes(deptLower)) {
			currentStepInfo = {
				...currentStepInfo,
				screen_key: "management_approval"
			};
			if (workflowCurrentScreenKey !== "management_approval") {
				workflowCurrentScreenKey = "management_approval";
				effectiveStatus = "management_review";
			}
		}
	}
	const PRICING_DEPT_NAMES = [
		"commercial",
		"customer pricing",
		"costing",
		"pricing",
		"quotation",
		"quotations"
	];
	if (isCurrentStepOwner && currentStepInfo && currentStepInfo.screen_key === "document_review") {
		const deptLower = currentStepInfo.department_name.toLowerCase().trim();
		if (PRICING_DEPT_NAMES.includes(deptLower)) if (dynamicWorkflowSteps.find((s) => s.sequence < (dynamicWorkflowSteps.find((st) => st.id === workflowCurrentStepId)?.sequence ?? Infinity) && s.is_parallel === 0 && (s.screen_key === "management_approval" || MANAGEMENT_DEPT_NAMES.includes(s.department_name.toLowerCase().trim())))) {
			currentStepInfo = {
				...currentStepInfo,
				screen_key: "quote_preparation"
			};
			if (workflowCurrentScreenKey !== "quote_preparation") {
				workflowCurrentScreenKey = "quote_preparation";
				effectiveStatus = "quote_ready";
			}
		} else {
			currentStepInfo = {
				...currentStepInfo,
				screen_key: "cost_entry"
			};
			if (workflowCurrentScreenKey !== "cost_entry") {
				workflowCurrentScreenKey = "cost_entry";
				effectiveStatus = "costing";
			}
		}
	}
	if (isCurrentStepOwner && currentStepInfo && workflowCurrentScreenKey && currentStepInfo.screen_key !== workflowCurrentScreenKey) currentStepInfo = {
		...currentStepInfo,
		screen_key: workflowCurrentScreenKey
	};
	let workflowActions = [];
	try {
		workflowActions = await getVisibleActionsDynamic(db, {
			rfqId,
			companyId: user.company_id,
			userAccessType,
			userId: user.id
		});
	} catch (e) {
		console.error("[RFQ Detail] Failed to compute workflow actions", JSON.stringify({
			rfqId,
			isDynamic,
			effectiveStatus,
			error: e?.message || String(e)
		}));
		workflowActions = [];
	}
	let filteredWorkflowActions = workflowActions;
	if (effectiveStatus === "costing" && workflowActions.some((a) => a.targetStatus === "management_review")) try {
		if (!(((await db.prepare("SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing'").bind(rfqId, user.company_id).first())?.cnt || 0) >= 1)) filteredWorkflowActions = workflowActions.filter((a) => a.targetStatus !== "management_review");
	} catch {}
	if (effectiveStatus === "management_review" || workflowCurrentScreenKey === "management_approval") filteredWorkflowActions = filteredWorkflowActions.filter((a) => a.style === "success" || a.style === "warning" || a.style === "danger" || [
		"won",
		"lost",
		"cancelled",
		"__advance_next__",
		"__go_back_one__",
		"__go_back_two__"
	].includes(a.targetStatus));
	if (effectiveStatus === "quote_ready" || workflowCurrentScreenKey === "quote_preparation") filteredWorkflowActions = filteredWorkflowActions.filter((a) => a.targetStatus !== "quote_sent" && a.style !== "primary");
	if (effectiveStatus === "quote_sent" || workflowCurrentScreenKey === "submission") filteredWorkflowActions = [];
	function getWorkflowActionDescription(action) {
		if (action.targetStatus === "__advance_next__") return "Approve this RFQ and advance to the next workflow step.";
		if (action.targetStatus === "__go_back_one__") return "Reject and send this RFQ back to the previous step.";
		if (action.targetStatus === "__go_back_two__") return "Request rework and send this RFQ back for corrections.";
		if (action.targetStatus === "parallel_review") return "Send this RFQ for Parallel Department Review.";
		if (action.targetStatus === "completed") return "Complete this workflow.";
		if (action.targetStatus === "won") return "Mark this RFQ as won.";
		if (action.targetStatus === "lost") return "Mark this RFQ as lost.";
		return `Advance this RFQ to the next workflow step.`;
	}
	filteredWorkflowActions.some((a) => a.targetStatus === "parallel_review");
	let waitingOn = currentOwner;
	if (["parallel_review", "department_reviews"].includes(rfq.status)) {
		const pendingTask = deptTasks.find((t) => t.status !== "completed");
		if (pendingTask) waitingOn = pendingTask.department_name;
		else {
			const pendingReview = parallelReviews.find((r) => r.status !== "completed");
			if (pendingReview) waitingOn = deptLabelsMap[pendingReview.review_type] || pendingReview.review_type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
		}
	}
	let revisions = [];
	try {
		revisions = (await db.prepare("SELECT rv.*, u.name as changed_by_name FROM rfq_revisions rv LEFT JOIN users u ON rv.changed_by = u.id WHERE rv.rfq_id = ? ORDER BY rv.revision_number DESC LIMIT 10").bind(rfqId).all()).results || [];
	} catch (_) {}
	const statusColors = {
		new: "bg-blue-500/10 text-blue-400",
		reviewing: "bg-indigo-500/10 text-indigo-400",
		parallel_review: "bg-purple-500/10 text-purple-400",
		consolidation: "bg-violet-500/10 text-violet-400",
		costing: "bg-amber-500/10 text-amber-400",
		management_review: "bg-orange-500/10 text-orange-400",
		quote_ready: "bg-cyan-500/10 text-cyan-400",
		quote_sent: "bg-teal-500/10 text-teal-400",
		won: "bg-success/10 text-success",
		lost: "bg-danger/10 text-danger",
		cancelled: "bg-gray-500/10 text-gray-400",
		archived: "bg-gray-500/10 text-gray-500",
		completed: "bg-success/10 text-success"
	};
	const priorityColors = {
		low: "bg-surface-elevated text-text-muted",
		medium: "bg-warning/10 text-warning",
		high: "bg-orange-500/10 text-orange-400",
		critical: "bg-danger/10 text-danger"
	};
	const createdDate = /* @__PURE__ */ new Date(rfq.created_at + "Z");
	rfq.updated_at + "";
	const rfqAgeDays = Math.floor(((/* @__PURE__ */ new Date()).getTime() - createdDate.getTime()) / 864e5);
	const today = todayIST();
	let daysRemaining = null;
	let isOverdue = false;
	if (rfq.quote_submission_due_date) {
		const dueDate = rfq.quote_submission_due_date.slice(0, 10);
		const diffMs = (/* @__PURE__ */ new Date(dueDate + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime();
		daysRemaining = Math.round(diffMs / 864e5);
		isOverdue = dueDate < today;
	}
	let userCanRemind = false;
	let userCanEscalate2 = false;
	let userCanEscalateManager = false;
	let userCanEscalateMgmt = false;
	let showReminderActions = false;
	let currentStageOwnerEmail = "";
	let currentStageOwnerId = "";
	let currentStageDeptCode = "";
	let reminderHistory = [];
	try {
		calculateReminderStatus(rfq.quote_submission_due_date, rfq.status);
		userCanRemind = canSendReminder(userAccessType);
		userCanEscalate2 = canEscalate(userAccessType);
		userCanEscalateManager = canEscalateToManager(userAccessType);
		userCanEscalateMgmt = canEscalateToManagement(userAccessType);
		showReminderActions = userCanRemind && ![
			"won",
			"lost",
			"cancelled",
			"archived"
		].includes(rfq.status);
		if (showReminderActions) {
			currentStageDeptCode = {
				new: "BD",
				reviewing: "PD",
				rfq_preparation: "PD",
				parallel_review: "PD",
				department_reviews: "PD",
				consolidation: "PD",
				development_consolidation: "PD",
				costing: "PRICING",
				pricing_review: "PRICING",
				management_review: "MGMT",
				quote_ready: "PRICING",
				quote_sent: "BD",
				quote_submitted: "BD"
			}[rfq.status] || "";
			try {
				if (rfq.assigned_to) {
					const ownerRow = await db.prepare(`SELECT id, name, email FROM users WHERE id = ?`).bind(rfq.assigned_to).first();
					if (ownerRow) {
						currentStageOwnerId = ownerRow.id;
						ownerRow.name;
						currentStageOwnerEmail = ownerRow.email;
					}
				}
				if (!currentStageOwnerEmail && rfq.rfq_owner_id) {
					const ownerRow = await db.prepare(`SELECT id, name, email FROM users WHERE id = ?`).bind(rfq.rfq_owner_id).first();
					if (ownerRow) {
						currentStageOwnerId = ownerRow.id;
						ownerRow.name;
						currentStageOwnerEmail = ownerRow.email;
					}
				}
				if (!currentStageOwnerEmail && currentStageDeptCode) {
					const deptUser = await db.prepare(`SELECT u.id, u.name, u.email FROM users u JOIN departments d ON u.department = d.department_name WHERE d.department_code = ? AND u.company_id = ? ORDER BY u.created_at LIMIT 1`).bind(currentStageDeptCode, user.company_id).first();
					if (deptUser) {
						currentStageOwnerId = deptUser.id;
						deptUser.name;
						currentStageOwnerEmail = deptUser.email;
					}
				}
				if (!currentStageOwnerEmail && currentStageDeptCode) {
					const accessType = {
						BD: "business_development",
						PD: "product_development",
						PRICING: "customer_pricing",
						MGMT: "management"
					}[currentStageDeptCode];
					if (accessType) {
						const atUser = await db.prepare(`SELECT id, name, email FROM users WHERE access_type = ? AND company_id = ? ORDER BY created_at LIMIT 1`).bind(accessType, user.company_id).first();
						if (atUser) {
							currentStageOwnerId = atUser.id;
							atUser.name;
							currentStageOwnerEmail = atUser.email;
						}
					}
				}
			} catch (_) {}
			try {
				reminderHistory = await getReminderHistory(db, rfqId, user.company_id);
			} catch (_) {}
		}
	} catch (_) {
		showReminderActions = false;
	}
	const userCanEscalate = userCanEscalate2;
	const isWonLost = ["won", "lost"].includes(rfq.status);
	const isQuoteSent = effectiveStatus === "quote_sent";
	const rfqReceivedDate = rfq.rfq_received_date || "";
	const showSaved = Astro.url.searchParams.get("saved") === "1";
	const reviewsInit = Astro.url.searchParams.get("reviews_init") === "1";
	const showSent = Astro.url.searchParams.get("sent");
	const showErr = Astro.url.searchParams.get("err");
	const showError = Astro.url.searchParams.get("error");
	const costingBlocked = Astro.url.searchParams.get("costing_blocked") === "1";
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": `RFQ ${rfq.rfq_number}`,
		"user": user
	}, { "default": async ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6" id="rfq-page"><!-- Success Notification -->${showSaved && renderTemplate`<div id="save-toast" class="fixed top-4 right-4 z-50 px-4 py-3 bg-success/10 border border-success/30 text-success rounded-lg text-sm font-medium shadow-lg animate-fade-in">✓ RFQ updated successfully.</div>`}${reviewsInit && renderTemplate`<div id="save-toast" class="fixed top-16 right-4 z-50 px-4 py-3 bg-success/10 border border-success/30 text-success rounded-lg text-sm font-medium shadow-lg animate-fade-in">✓ Costing reviews initialized successfully.</div>`}${showSent === "1" && renderTemplate`<div id="save-toast" class="fixed top-4 right-4 z-50 px-4 py-3 bg-success/10 border border-success/30 text-success rounded-lg text-sm font-medium shadow-lg animate-fade-in">✓ Quote emailed to customer successfully.</div>`}${showErr && renderTemplate`<div id="save-toast" class="fixed top-4 right-4 z-50 px-4 py-3 bg-danger/10 border border-danger/30 text-danger rounded-lg text-sm font-medium shadow-lg animate-fade-in">${showErr === "no_email" ? "✗ Customer has no email address." : showErr === "no_key" ? "✗ Email service not configured." : "✗ Failed to send email. Please try again."}</div>`}${showError && renderTemplate`<div id="save-toast" class="fixed top-4 right-4 z-50 max-w-md px-4 py-3 bg-amber-500/10 border border-amber-500/30 text-amber-400 rounded-lg text-sm font-medium shadow-lg animate-fade-in">⚠ ${showError}</div>`}<!-- Header --><div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"><div><a id="rfq-back-link" href="/workspace/rfqs/"${addAttribute(rfqId, "data-rfq-id")} class="text-sm text-text-muted hover:text-primary transition-colors">← Back</a><h1 class="heading-1-workspace mt-1">${rfq.rfq_number}</h1>${rfq.part_name && renderTemplate`<p class="text-sm text-text-muted mt-0.5">${rfq.part_name}</p>`}<div class="flex items-center gap-3 mt-2 flex-wrap"><span${addAttribute(["text-xs px-2.5 py-1 rounded-full capitalize font-medium border", statusColors[rfq.status] || statusColors[effectiveStatus] || ""], "class:list")}>${isHeaderTerminal ? terminalStageLabel : workflowCurrentStepId ? (() => {
		const step = dynamicWorkflowSteps.find((s) => s.id === workflowCurrentStepId);
		if (!step) return getStageLabel(rfq.status);
		if (step.is_parallel === 1) return "Department Review";
		const suffix = {
			intake_form: "Intake",
			document_review: "Review",
			consolidation: "Consolidation",
			cost_entry: "Cost Entry",
			quote_preparation: "Quote Preparation",
			management_approval: "Management Approval",
			submission: "Submission"
		}[step.screen_key];
		return dynamicWorkflowSteps.filter((s) => s.department_name === step.department_name).length > 1 && suffix ? `${step.department_name} (${suffix})` : step.department_name;
	})() : getStageLabel(rfq.status)}</span><span${addAttribute(["text-xs px-2 py-0.5 rounded-full capitalize", priorityColors[rfq.priority] || ""], "class:list")}>${rfq.priority}</span>${(() => {
		const v = formatRfqValue(rfq.status, rfq.total_quote_value || rfq.estimated_value, rfq.currency_code, !!rfq.quote_submitted_at);
		return v.visible ? renderTemplate`<span class="text-xs font-medium"${addAttribute(v.full, "title")}>${v.compact}</span>` : null;
	})()}</div><!-- Workflow Summary Bar --><div class="flex items-center gap-4 mt-3 text-xs text-text-muted flex-wrap">${rfq.company_name && renderTemplate`<span>Customer: <span class="text-text font-medium">${rfq.company_name}</span></span>`}<span>Owner: <span class="text-text font-medium">${currentOwner}</span></span>${waitingOn !== currentOwner && renderTemplate`<span>Waiting: <span class="text-warning font-medium">${waitingOn}</span></span>`}<span>Age: <span class="font-medium">${rfqAgeDays} Days</span></span>${rfq.quote_submission_due_date && renderTemplate`<span>Due: <span${addAttribute([isOverdue ? "text-danger font-medium" : ""], "class:list")}>${(/* @__PURE__ */ new Date(rfq.quote_submission_due_date + "T00:00:00Z")).toLocaleDateString("en-IN", {
		day: "2-digit",
		month: "short",
		year: "numeric"
	})}</span></span>`}${daysRemaining !== null && renderTemplate`<span${addAttribute([isOverdue ? "text-danger font-medium" : daysRemaining <= 3 ? "text-warning font-medium" : "text-green-400 font-medium"], "class:list")}>${isOverdue ? `${Math.abs(daysRemaining)} Days Overdue` : `${daysRemaining} Days Left`}</span>`}</div></div><div class="flex gap-2 flex-wrap" id="header-actions"><div id="view-actions" class="flex gap-2 items-center flex-wrap">${userCanEditHeader && !isQuoteSent && !isWonLost ? renderTemplate`<button type="button" id="btn-edit" class="px-3 py-2 border border-border text-text-muted rounded-lg text-xs hover:bg-surface-elevated transition-colors">Edit RFQ</button>` : null}</div><!-- Edit mode buttons (hidden by default, BD/Admin only) -->${userCanEditHeader && renderTemplate`<div id="edit-actions" class="hidden flex gap-2"><button type="submit" form="edit-form" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors" id="btn-save">Save Changes</button><button type="button" id="btn-cancel" class="px-3 py-2 border border-border text-text-muted rounded-lg text-xs hover:bg-surface-elevated transition-colors">Cancel</button></div>`}</div></div><!-- Quote Sent Warning Banner -->${isQuoteSent && renderTemplate`<div id="quote-sent-banner" class="hidden p-3 bg-warning/10 border border-warning/30 rounded-lg text-sm text-warning">⚠️ Quotation has already been sent. Changes may impact submitted pricing.</div>`}<!-- Due Date Warning Banners -->${isOverdue && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger font-medium">🚨 This RFQ is overdue by ${Math.abs(daysRemaining)} day${Math.abs(daysRemaining) !== 1 ? "s" : ""}.</div>`}${daysRemaining === 0 && !isOverdue && renderTemplate`<div class="p-3 bg-warning/10 border border-warning/30 rounded-lg text-sm text-warning font-medium">⚠️ This RFQ is due today.</div>`}${daysRemaining === 1 && renderTemplate`<div class="p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg text-sm text-blue-400 font-medium">📅 This RFQ is due tomorrow.</div>`}<!-- Content Grid --><div class="grid lg:grid-cols-3 gap-6"><!-- Main Content --><div class="lg:col-span-2 space-y-6">${rfq.management_rejection_reason && ["reviewing", "costing"].includes(effectiveStatus) && renderTemplate`<div class="bg-warning/10 border border-warning/30 rounded-xl p-4"><div class="flex items-start gap-3"><svg class="w-5 h-5 text-warning shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z"></path></svg><div class="flex-1"><h3 class="text-sm font-semibold text-warning">Management Sent Back for Revision</h3><p class="text-xs text-text-primary mt-1">${rfq.management_rejection_reason}</p><p class="text-[10px] text-text-muted mt-2">Please make the required corrections and resubmit directly to Management Review.</p><button type="button" id="btn-resubmit-to-mgmt" class="mt-3 px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-semibold transition-colors">↑ Resubmit to Management Review</button></div></div></div>`}${rfq.management_remarks && ["quote_ready", "quote_sent"].includes(effectiveStatus) && renderTemplate`<div class="bg-success/10 border border-success/30 rounded-xl p-4"><div class="flex items-start gap-3"><svg class="w-5 h-5 text-success shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg><div class="flex-1"><h3 class="text-sm font-semibold text-success">Management Approved</h3><p class="text-xs text-text-primary mt-1">${rfq.management_remarks}</p></div></div></div>`}<!-- RFQ Summary Card - Compact View --><div id="view-details" class="bg-surface-card border border-border rounded-xl p-3"><div class="flex items-center justify-between mb-2"><h2 class="text-xs font-semibold uppercase text-text-muted">RFQ Summary</h2><button type="button" id="btn-view-full-rfq" class="px-2.5 py-1 bg-surface-elevated hover:bg-surface-card border border-border text-text-primary rounded-lg text-[11px] font-medium transition-colors inline-flex items-center gap-1"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"></path></svg>View Complete RFQ Details</button></div><dl class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-3 gap-y-2 text-sm min-w-0"><div class="min-w-0"><dt class="text-text-muted text-xs">RFQ Number</dt><dd class="mt-0.5 font-mono font-medium text-xs">${rfq.rfq_number}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Part / Assembly</dt><dd class="mt-0.5 break-words font-medium text-xs">${rfq.part_name || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Customer</dt><dd class="mt-0.5 break-words text-xs">${rfq.company_name || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">RFQ Type</dt><dd class="mt-0.5 break-words capitalize text-xs">${rfq.rfq_type?.replace("_", " ") || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Mfg. Process</dt><dd class="mt-0.5 break-words capitalize text-xs">${rfq.manufacturing_process?.replace(/_/g, " ") || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Current Stage</dt><dd class="mt-0.5 break-words capitalize text-xs">${isHeaderTerminal ? terminalStageLabel : workflowCurrentStepId ? (() => {
		const step = dynamicWorkflowSteps.find((s) => s.id === workflowCurrentStepId);
		if (!step) return getStageLabel(rfq.status);
		if (step.is_parallel === 1) return "Department Review";
		const suffix = {
			intake_form: "Intake",
			document_review: "Review",
			consolidation: "Consolidation",
			cost_entry: "Cost Entry",
			quote_preparation: "Quote Preparation",
			management_approval: "Management Approval",
			submission: "Submission"
		}[step.screen_key];
		return dynamicWorkflowSteps.filter((s) => s.department_name === step.department_name).length > 1 && suffix ? `${step.department_name} (${suffix})` : step.department_name;
	})() : getStageLabel(rfq.status)}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Current Owner</dt><dd class="mt-0.5 break-words text-xs">${currentOwner}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Priority</dt><dd${addAttribute(["mt-0.5 break-words capitalize font-medium text-xs", rfq.priority === "critical" ? "text-danger" : rfq.priority === "high" ? "text-warning" : ""], "class:list")}>${rfq.priority}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">RFQ Age</dt><dd class="mt-0.5 break-words text-xs">${rfqAgeDays} Days</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Quote Due</dt><dd${addAttribute(["mt-0.5 break-words font-medium text-xs", isOverdue ? "text-danger" : daysRemaining !== null && daysRemaining <= 3 ? "text-warning" : ""], "class:list")}>${rfq.quote_submission_due_date ? new Date(rfq.quote_submission_due_date).toLocaleDateString("en-IN", {
		day: "2-digit",
		month: "short",
		year: "numeric"
	}) : "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Days Left</dt><dd${addAttribute(["mt-0.5 break-words font-medium text-xs", isOverdue ? "text-danger" : daysRemaining !== null && daysRemaining <= 3 ? "text-warning" : "text-green-400"], "class:list")}>${daysRemaining !== null ? isOverdue ? `${Math.abs(daysRemaining)} Overdue` : `${daysRemaining} Days` : "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Revision</dt><dd class="mt-0.5 break-words font-medium text-xs">R${revisions.length > 0 ? revisions[0].revision_number : 0}</dd></div></dl></div><!-- RFQ Full Details Modal --><div id="rfq-full-details-modal" class="hidden fixed inset-0 z-[100] flex items-center justify-center p-4"><div class="absolute inset-0 bg-black/60 backdrop-blur-sm" id="rfq-modal-backdrop"></div><div class="relative bg-surface-card border border-border rounded-2xl w-full max-w-3xl max-h-[85vh] overflow-hidden shadow-2xl flex flex-col"><!-- Modal Header --><div class="flex items-center justify-between p-5 border-b border-border shrink-0"><h2 class="heading-2-workspace">Complete RFQ Details</h2><button type="button" id="btn-close-rfq-modal" class="p-2 hover:bg-surface-elevated rounded-lg transition-colors text-text-muted hover:text-text"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button></div><!-- Modal Body --><div class="p-5 overflow-y-auto"><dl class="grid sm:grid-cols-2 gap-4 text-sm min-w-0"><div class="min-w-0"><dt class="text-text-muted text-xs">Internal RFQ Number</dt><dd class="mt-0.5 font-mono">${rfq.rfq_number}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Internal RFQ Reference</dt><dd class="mt-0.5 break-words">${rfq.internal_rfq_reference || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Customer</dt><dd class="mt-0.5 break-words">${rfq.company_name || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Customer RFQ Number</dt><dd class="mt-0.5 break-words">${rfq.customer_rfq_number || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Customer Drawing Number</dt><dd class="mt-0.5 break-words">${rfq.customer_drawing_number || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Customer Part Number</dt><dd class="mt-0.5 break-words">${rfq.customer_part_number || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Customer Location</dt><dd class="mt-0.5 break-words">${rfq.customer_location || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Industry</dt><dd class="mt-0.5 break-words capitalize">${rfq.industry?.replace(/_/g, " ") || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">RFQ Type</dt><dd class="mt-0.5 break-words capitalize">${rfq.rfq_type?.replace("_", " ") || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Manufacturing Process</dt><dd class="mt-0.5 break-words capitalize">${rfq.manufacturing_process?.replace(/_/g, " ") || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Product Category</dt><dd class="mt-0.5 break-words">${rfq.product_category || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Product Number</dt><dd class="mt-0.5 break-words">${rfq.product_number || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Part / Assembly Name</dt><dd class="mt-0.5 break-words">${rfq.part_name || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Material</dt><dd class="mt-0.5 break-words">${rfq.material || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Thickness</dt><dd class="mt-0.5 break-words">${rfq.thickness ? `${rfq.thickness} mm` : "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Quantity</dt><dd class="mt-0.5 break-words">${rfq.quantity ? `${rfq.quantity.toLocaleString()} ${rfq.quantity_unit || "pieces"}` : "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">RFQ Source</dt><dd class="mt-0.5 break-words capitalize">${rfq.rfq_source?.replace(/_/g, " ") || "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Priority</dt><dd class="mt-0.5 break-words capitalize">${rfq.priority}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Estimated Value</dt><dd class="mt-0.5 break-words">${isRfqValueVisible(rfq.status, !!rfq.quote_submitted_at) && rfq.estimated_value ? formatCurrency(Number(rfq.estimated_value), rfq.currency_code || "INR") : "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">RFQ Received Date</dt><dd class="mt-0.5 break-words">${rfq.rfq_received_date ? new Date(rfq.rfq_received_date).toLocaleDateString("en-IN") : "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Quote Submission Due</dt><dd class="mt-0.5 break-words">${rfq.quote_submission_due_date ? new Date(rfq.quote_submission_due_date).toLocaleDateString("en-IN") : "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">SOP Date</dt><dd class="mt-0.5 break-words">${rfq.sop_date ? new Date(rfq.sop_date).toLocaleDateString("en-IN") : "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Win Probability</dt><dd class="mt-0.5 break-words">${rfq.win_probability != null ? `${rfq.win_probability}%` : "—"}</dd></div><div class="min-w-0"><dt class="text-text-muted text-xs">Project</dt><dd class="mt-0.5 break-words">${rfq.project_name ? renderTemplate`<a${addAttribute(`/workspace/projects/${rfq.project_id}/`, "href")} class="text-primary hover:underline">${rfq.project_name}</a>` : "—"}</dd></div></dl>${rfq.notes && renderTemplate`<div class="mt-4 pt-4 border-t border-border"><dt class="text-text-muted text-xs mb-1">Notes</dt><p class="text-sm whitespace-pre-wrap">${rfq.notes}</p></div>`}${rfq.company_name && renderTemplate`<div class="mt-4 pt-4 border-t border-border"><h3 class="text-xs font-semibold uppercase text-text-muted mb-2">Customer Details</h3><dl class="grid sm:grid-cols-2 gap-3 text-sm"><div class="min-w-0"><dt class="text-text-muted text-xs">Company</dt><dd class="mt-0.5 break-words">${rfq.company_name}</dd></div>${rfq.contact_person && renderTemplate`<div class="min-w-0"><dt class="text-text-muted text-xs">Contact Person</dt><dd class="mt-0.5 break-words">${rfq.contact_person}</dd></div>`}${rfq.customer_email && renderTemplate`<div class="min-w-0"><dt class="text-text-muted text-xs">Email</dt><dd class="mt-0.5 break-words">${rfq.customer_email}</dd></div>`}${rfq.phone && renderTemplate`<div class="min-w-0"><dt class="text-text-muted text-xs">Phone</dt><dd class="mt-0.5 break-words">${rfq.phone}</dd></div>`}</dl></div>`}</div></div></div><!-- Phase 1: Intended Project Driver (suggestion only, NOT authoritative) --><div class="bg-surface-card border border-border rounded-xl p-4" id="intended-project-driver"><div class="flex items-center justify-between flex-wrap gap-2"><div class="flex items-center gap-2"><h2 class="text-xs font-semibold uppercase text-text-muted">Intended Project Lead</h2><span class="text-[11px] font-medium px-2 py-0.5 rounded-full bg-surface-muted text-text-muted border border-border">Suggestion</span></div>${intendedDriver.is_assigned && canEditIntendedDriver && renderTemplate`<div class="flex items-center gap-2"><button type="button" id="idriver-edit-btn" class="text-[11px] px-2 py-0.5 border border-border rounded hover:bg-surface-elevated text-primary transition-colors">Change</button><form method="POST" onsubmit="return confirm('Remove the intended Project Lead from this RFQ?');" class="inline"><input type="hidden" name="action" value="remove_intended_driver"><button type="submit" class="text-[11px] px-2 py-0.5 border border-border rounded hover:bg-danger/10 text-danger transition-colors">Remove</button></form></div>`}</div><div id="idriver-view" class="mt-2">${intendedDriver.is_assigned ? renderTemplate`<div class="flex items-center gap-3"><div><p class="text-sm font-medium">${intendedDriver.user_name || "—"}</p><p class="text-xs text-text-muted">${intendedDriver.role_name || "—"}</p></div></div>` : renderTemplate`<div class="flex items-center gap-2"><p class="text-sm text-text-muted">Not Assigned</p>${canEditIntendedDriver && renderTemplate`<button type="button" id="idriver-assign-btn" class="text-[11px] px-2 py-0.5 border border-border rounded hover:bg-surface-elevated text-primary transition-colors">Assign Project Lead</button>`}</div>`}<p class="text-[11px] text-text-muted mt-2">This is the <strong>intended</strong> Project Lead — a suggestion captured on the RFQ. The authoritative Project Lead is confirmed on the Project when Project Execution starts.</p></div>${canEditIntendedDriver && renderTemplate`<form method="POST" id="idriver-form" class="mt-3 hidden border-t border-border pt-3"><input type="hidden" name="action" value="set_intended_driver"><div class="grid sm:grid-cols-2 gap-3"><div><label for="idriver-role" class="block text-xs font-medium mb-1">Role</label><select id="idriver-role" name="intended_project_driver_role_id" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"><option value="">Select role</option>${driverRoles.map((r) => renderTemplate`<option${addAttribute(r.id, "value")}${addAttribute(r.id === intendedDriver.role_id, "selected")}>${r.name}</option>`)}</select></div><div><label for="idriver-person" class="block text-xs font-medium mb-1">Person</label><select id="idriver-person" name="intended_project_driver_user_id" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"><option value="">Select person</option>${driverPeople.map((p) => renderTemplate`<option${addAttribute(p.user_id, "value")}${addAttribute(p.role_id, "data-role-id")}${addAttribute(p.user_id === intendedDriver.user_id, "selected")}>${p.user_name}</option>`)}</select></div></div><div class="mt-3"><label for="idriver-reason" class="block text-xs font-medium mb-1">Reason <span class="text-text-muted font-normal">(optional)</span></label><input type="text" id="idriver-reason" name="reason" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary" placeholder="e.g. expected PM for this program"></div><div class="mt-3 flex items-center gap-2"><button type="submit" class="px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary-hover transition-colors">Save Intended Lead</button><button type="button" id="idriver-cancel-btn" class="px-3 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-surface-elevated transition-colors">Cancel</button></div></form>`}${intendedDriverHistory.length > 0 && renderTemplate`<details class="mt-3 border-t border-border pt-3"><summary class="text-xs text-text-muted cursor-pointer select-none">Change history (${intendedDriverHistory.length})</summary><ul class="mt-2 space-y-1.5">${intendedDriverHistory.map((h) => renderTemplate`<li class="text-[11px] text-text-muted"><span class="capitalize font-medium text-text-primary">${h.action}</span>${" — "}${h.action === "unassigned" ? renderTemplate`<span>${h.from_user_name || "—"} (${h.from_role_name || "—"}) removed</span>` : renderTemplate`<span>${h.to_user_name || "—"} (${h.to_role_name || "—"})${h.from_user_name ? ` (was ${h.from_user_name})` : ""}</span>`}${" · "}<span>${h.performed_at}</span>${h.reason ? renderTemplate`<span> · ${h.reason}</span>` : ""}</li>`)}</ul></details>`}</div><!-- Workflow Action Buttons — rendered from filteredWorkflowActions -->${filteredWorkflowActions.length > 0 && ![
		"won",
		"lost",
		"cancelled",
		"completed"
	].includes(rfq.status) && workflowCurrentScreenKey !== "management_approval" && effectiveStatus !== "management_review" && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4"><div class="flex items-center justify-between flex-wrap gap-3"><div><h2 class="text-xs font-semibold uppercase text-text-muted">Workflow Action</h2><p class="text-xs text-text-muted mt-0.5">${filteredWorkflowActions[0] ? getWorkflowActionDescription(filteredWorkflowActions[0]) : ""}</p></div><div class="flex items-center gap-2 flex-wrap">${filteredWorkflowActions.map((action) => renderTemplate`<form method="POST"><input type="hidden" name="action" value="advance_status"><input type="hidden" name="new_status"${addAttribute(action.targetStatus, "value")}><input type="hidden" name="expected_status"${addAttribute(rfq.status, "value")}><button type="submit"${addAttribute([
		"px-4 py-2.5 rounded-lg text-xs font-semibold transition-colors",
		action.style === "primary" && "bg-primary hover:bg-primary-hover text-white",
		action.style === "success" && "bg-success hover:bg-success/90 text-white",
		action.style === "warning" && "bg-warning hover:bg-warning/90 text-black",
		action.style === "danger" && "bg-danger hover:bg-danger/90 text-white",
		![
			"primary",
			"success",
			"warning",
			"danger"
		].includes(action.style) && "bg-primary hover:bg-primary-hover text-white"
	], "class:list")}>${action.label}</button></form>`)}</div></div></div>`}<!-- Quote Preparation Section — Unified: Commercial Form + Documents + Validation + Submit -->${(effectiveStatus === "quote_ready" && effectiveAccessType === "customer_pricing" || isCurrentStepOwner && workflowCurrentScreenKey === "quote_preparation") && renderTemplate`<div id="quote-preparation-section" class="space-y-4"${addAttribute(rfqId, "data-rfq-id")} data-can-edit="true"${addAttribute(rfq.status, "data-rfq-status")}><div class="bg-surface-card border border-border rounded-xl"><div><div class="px-4 py-3 border-b border-border flex items-center justify-between"><h2 class="heading-2-workspace flex items-center gap-2">📋 Commercial & Quotation${rfq.quoted_price ? renderTemplate`<span class="text-xs px-2 py-0.5 rounded-full bg-success/10 text-success font-medium">✓ Draft Saved</span>` : renderTemplate`<span class="text-xs px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 font-medium">Pending</span>`}</h2></div><div id="commercial-quotation-form" class="p-4"${addAttribute(rfqId, "data-rfq-id")}${addAttribute(rfq.quantity_unit || "pieces", "data-quantity-unit")}><div class="flex items-center justify-center py-4"><svg class="w-4 h-4 animate-spin text-text-muted" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg><span class="ml-2 text-xs text-text-muted">Loading...</span></div></div></div></div><div class="bg-surface-card border border-border rounded-xl p-4"><h2 class="heading-2-workspace flex items-center gap-2 mb-3"><svg class="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>Customer Pricing Documents</h2><div id="qp-docs-container"><div class="flex items-center justify-center py-6"><svg class="w-5 h-5 animate-spin text-text-muted" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg><span class="ml-2 text-sm text-text-muted">Loading documents...</span></div></div></div><div class="bg-surface-card border border-border rounded-xl p-4"><h2 class="heading-2-workspace flex items-center gap-2 mb-3"><svg class="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>Submission Checklist</h2><div id="qp-checklist"><div class="space-y-2"><div class="flex items-start gap-2 text-text-muted"><span class="mt-0.5">○</span><p class="text-xs">Loading...</p></div></div></div></div><div class="bg-surface-card border border-border rounded-xl p-4"><div id="qp-submit-container"><button type="button" disabled class="w-full px-4 py-2.5 bg-success text-white rounded-lg text-sm font-semibold opacity-50 cursor-not-allowed flex items-center justify-center gap-2"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"></path></svg>Submit Quote</button><p class="text-[10px] text-text-muted text-center mt-2">Complete all validation checks to enable submission.</p></div></div><div id="qp-upload-modal" class="hidden fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"><div class="bg-surface-card border border-border rounded-xl w-full max-w-md shadow-2xl"><div class="p-4 border-b border-border flex items-center justify-between"><h4 class="text-sm font-semibold" id="qp-modal-title">Upload Document</h4><button type="button" id="qp-modal-close" class="p-1.5 hover:bg-surface-elevated rounded-lg transition-colors text-text-muted"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button></div><form id="qp-upload-form" class="p-4 space-y-3"><input type="hidden" id="qp-doc-id"><div><label class="block text-xs font-medium text-text-muted mb-1">Document Name <span class="text-danger">*</span></label><input type="text" id="qp-doc-name" placeholder="e.g. Final Quotation, Cost Sheet, Cost Breakup" required class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"></div><div><label class="block text-xs font-medium text-text-muted mb-1">File <span class="text-danger">*</span></label><div id="qp-drop-zone" class="border-2 border-dashed border-border rounded-lg p-4 text-center hover:border-primary/50 transition-colors cursor-pointer"><svg class="w-6 h-6 mx-auto text-text-muted mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg><p class="text-xs font-medium">Drag & drop or click to browse</p><p class="text-[10px] text-text-muted mt-0.5">PDF, XLSX, DOCX, STEP, DXF, DWG, ZIP, PNG, JPG, CSV (max 50 MB)</p><input type="file" id="qp-file-input" class="hidden" accept=".pdf,.xlsx,.xls,.docx,.doc,.step,.stp,.dxf,.dwg,.zip,.rar,.7z,.png,.jpg,.jpeg,.gif,.bmp,.tif,.tiff,.pptx,.csv"></div><p id="qp-file-selected" class="text-xs text-success mt-1 hidden"></p></div><div><label class="block text-xs font-medium text-text-muted mb-1">Remarks <span class="text-text-muted font-normal">(optional)</span></label><textarea id="qp-remarks" rows="2" placeholder="Any additional notes..." class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none"></textarea></div><div class="flex items-center gap-2 pt-2"><button type="submit" id="qp-submit-upload-btn" class="flex-1 px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed" disabled>Upload Document</button><button type="button" id="qp-cancel-upload-btn" class="px-4 py-2 border border-border text-text-muted rounded-lg text-xs font-medium hover:bg-surface-elevated transition-colors">Cancel</button></div><div id="qp-upload-error" class="hidden text-xs text-danger mt-1"></div></form></div></div></div><script src="/quote-preparation-ui.js" defer><\/script>`}<!-- Commercial & Quotation — Quote Sent/Submitted summary (Customer Pricing) --><!-- Commercial & Quotation — Hidden in quote_sent (replaced by RFQ Closure section) -->${effectiveStatus === "quote_sent" && effectiveAccessType === "customer_pricing" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {})}`}<!-- Commercial & Quotation Section — View-only for BD/Management/Admin on Quote Ready, BD Submission, Won, and Lost -->${(effectiveStatus === "quote_ready" || effectiveStatus === "quote_sent" || effectiveStatus === "won" || effectiveStatus === "lost") && [
		"admin",
		"management",
		"business_development"
	].includes(userAccessType) ? renderTemplate`<div id="commercial-quotation" class="bg-surface-card border border-border rounded-xl"><div class="p-4 border-b border-border flex items-center justify-between"><h2 class="heading-2-workspace flex items-center gap-2">📋 Commercial & Quotation${effectiveStatus === "won" ? renderTemplate`<span class="text-xs px-2 py-0.5 rounded-full bg-success/10 text-success font-medium">✓ Won</span>` : effectiveStatus === "lost" ? renderTemplate`<span class="text-xs px-2 py-0.5 rounded-full bg-danger/10 text-danger font-medium">✗ Lost</span>` : effectiveStatus === "quote_sent" ? renderTemplate`<span class="text-xs px-2 py-0.5 rounded-full bg-success/10 text-success font-medium">✓ Quote Submitted</span>` : rfq.quoted_price ? renderTemplate`<span class="text-xs px-2 py-0.5 rounded-full bg-success/10 text-success font-medium">✓ Draft Saved</span>` : renderTemplate`<span class="text-xs px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 font-medium">Pending</span>`}<span class="text-xs px-2 py-0.5 rounded-full bg-surface-elevated text-text-muted font-medium">View Only</span></h2></div><div class="p-4"><dl class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm"><div><dt class="text-text-muted text-xs">Quoted Price Per Unit</dt><dd class="mt-0.5 font-medium">${rfq.quoted_price ? `₹${Number(rfq.quoted_price).toLocaleString("en-IN")} / ${rfq.quantity_unit === "kg" ? "Kg" : rfq.quantity_unit === "tons" ? "Ton" : "Pc"}` : "—"}</dd></div><div><dt class="text-text-muted text-xs">Win Probability</dt><dd class="mt-0.5">${rfq.win_probability != null ? `${rfq.win_probability}%` : "—"}</dd></div><div><dt class="text-text-muted text-xs">Customer Submission Date</dt><dd class="mt-0.5">${rfq.quote_submitted_at || rfq.customer_submission_date ? new Date(rfq.quote_submitted_at || rfq.customer_submission_date).toLocaleDateString("en-IN", {
		day: "2-digit",
		month: "short",
		year: "numeric",
		hour: "2-digit",
		minute: "2-digit"
	}) : "—"}</dd></div>${rfq.commercial_remarks && renderTemplate`<div class="sm:col-span-2 lg:col-span-3"><dt class="text-text-muted text-xs">Commercial Remarks</dt><dd class="mt-0.5 text-xs whitespace-pre-wrap">${rfq.commercial_remarks}</dd></div>`}</dl><div id="commercial-quotation-view" class="mt-3 pt-3 border-t border-border/50"${addAttribute(rfqId, "data-rfq-id")}></div></div></div>` : null}<!-- RFQ Details Card - Edit Mode (hidden by default, BD/Admin only) -->${userCanEditHeader && renderTemplate`<form id="edit-form" method="POST" class="hidden bg-surface-card border border-border rounded-xl p-5"><input type="hidden" name="action" value="update_rfq"><h2 class="heading-2-workspace mb-4">Edit RFQ</h2><!-- Locked Fields (read-only display) --><div class="grid sm:grid-cols-2 gap-4 mb-6 p-3 bg-surface-elevated rounded-lg border border-border/50"><div><span class="text-xs text-text-muted">Internal RFQ Number</span><p class="text-sm font-mono mt-0.5">${rfq.rfq_number}</p></div><div><span class="text-xs text-text-muted">Created Date</span><p class="text-sm mt-0.5">${createdDate.toLocaleDateString("en-IN")}</p></div></div><div class="grid sm:grid-cols-2 gap-4 text-sm"><!-- Customer Information --><div><label class="block text-xs font-medium mb-1.5">Customer</label><select name="customer_id" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"><option value="">— Select —</option>${customers.results.map((c) => renderTemplate`<option${addAttribute(c.id, "value")}${addAttribute(rfq.customer_id === c.id, "selected")}>${c.company_name}</option>`)}</select></div><div><label class="block text-xs font-medium mb-1.5">Customer RFQ Number</label><input type="text" name="customer_rfq_number"${addAttribute(rfq.customer_rfq_number || "", "value")} class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors" placeholder="TVS/24"></div><div><label class="block text-xs font-medium mb-1.5">Internal RFQ Reference</label><input type="text" name="internal_rfq_reference"${addAttribute(rfq.internal_rfq_reference || "", "value")} class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors" placeholder="SMAE/RFQ/2027/052"></div><div><label class="block text-xs font-medium mb-1.5">Customer Drawing Number</label><input type="text" name="customer_drawing_number"${addAttribute(rfq.customer_drawing_number || "", "value")} class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div><div><label class="block text-xs font-medium mb-1.5">Customer Part Number</label><input type="text" name="customer_part_number"${addAttribute(rfq.customer_part_number || "", "value")} class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div><div><label class="block text-xs font-medium mb-1.5">Customer Location</label><input type="text" name="customer_location"${addAttribute(rfq.customer_location || "", "value")} class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors" placeholder="Hosur"></div><div><label class="block text-xs font-medium mb-1.5">Industry</label><select name="industry" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"><option value="">— Select —</option>${[
		"automotive",
		"consumer_electronics",
		"industrial",
		"aerospace",
		"medical",
		"appliances",
		"other"
	].map((i) => renderTemplate`<option${addAttribute(i, "value")}${addAttribute(rfq.industry === i, "selected")}>${i.replace(/_/g, " ")}</option>`)}</select></div><!-- Product Information --><div><label class="block text-xs font-medium mb-1.5">RFQ Type</label><select name="rfq_type" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors">${[
		"single_part",
		"assembly",
		"multi_part",
		"prototype",
		"repeat_order"
	].map((t) => renderTemplate`<option${addAttribute(t, "value")}${addAttribute(rfq.rfq_type === t, "selected")}>${t.replace(/_/g, " ")}</option>`)}</select></div><div><label class="block text-xs font-medium mb-1.5">Manufacturing Process</label><select name="manufacturing_process" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors">${[
		"press_parts",
		"injection_molding",
		"cnc_machining",
		"sheet_metal",
		"die_casting",
		"forging",
		"fabrication",
		"other"
	].map((m) => renderTemplate`<option${addAttribute(m, "value")}${addAttribute(rfq.manufacturing_process === m, "selected")}>${m.replace(/_/g, " ")}</option>`)}</select></div><div><label class="block text-xs font-medium mb-1.5">Product Category</label><input type="text" name="product_category"${addAttribute(rfq.product_category || "", "value")} class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div><div><label class="block text-xs font-medium mb-1.5">Product Number</label><input type="text" name="product_number"${addAttribute(rfq.product_number || "", "value")} class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div><div><label class="block text-xs font-medium mb-1.5">Part / Assembly Name</label><input type="text" name="part_name"${addAttribute(rfq.part_name || "", "value")} class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div><div class="grid grid-cols-2 gap-2"><div><label class="block text-xs font-medium mb-1.5">Quantity</label><input type="number" name="quantity"${addAttribute(rfq.quantity || "", "value")} min="0" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div><div><label class="block text-xs font-medium mb-1.5">Unit</label><select name="quantity_unit" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors">${[
		"pieces",
		"kg",
		"tons",
		"meters",
		"sets",
		"lots"
	].map((u) => renderTemplate`<option${addAttribute(u, "value")}${addAttribute(rfq.quantity_unit === u, "selected")}>${u}</option>`)}</select></div></div><div><label class="block text-xs font-medium mb-1.5">RFQ Received Date</label><input type="date" name="rfq_received_date"${addAttribute(rfq.rfq_received_date || "", "value")} class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div><div><label class="block text-xs font-medium mb-1.5">Quote Submission Due Date</label><input type="date" name="quote_submission_due_date"${addAttribute(rfq.quote_submission_due_date || "", "value")} class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div><div><label class="block text-xs font-medium mb-1.5">SOP Date</label><input type="date" name="sop_date"${addAttribute(rfq.sop_date || "", "value")} class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div><div><label class="block text-xs font-medium mb-1.5">RFQ Source</label><select name="rfq_source" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"><option value="">— Select —</option>${[
		"email",
		"customer_portal",
		"phone",
		"customer_visit",
		"referral",
		"tender",
		"other"
	].map((s) => renderTemplate`<option${addAttribute(s, "value")}${addAttribute(rfq.rfq_source === s, "selected")}>${s.replace(/_/g, " ")}</option>`)}</select></div><div><label class="block text-xs font-medium mb-1.5">Priority</label><select name="priority" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors">${[
		"low",
		"medium",
		"high",
		"critical"
	].map((p) => renderTemplate`<option${addAttribute(p, "value")}${addAttribute(rfq.priority === p, "selected")}>${p}</option>`)}</select></div><div><label class="block text-xs font-medium mb-1.5">Status</label><select name="status" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors">${[
		"new",
		"reviewing",
		"costing",
		"quote_ready",
		"quote_sent",
		"won",
		"lost"
	].map((s) => {
		const blocked = s === "quote_ready" && rfq.status === "costing" && !quoteReadyCheck.allowed && reviewCategories.length > 0;
		return renderTemplate`<option${addAttribute(s, "value")}${addAttribute(rfq.status === s, "selected")}${addAttribute(blocked, "disabled")}>${s.replace("_", " ")}${blocked ? " (reviews pending)" : ""}</option>`;
	})}</select>${rfq.status === "costing" && !quoteReadyCheck.allowed && reviewCategories.length > 0 && renderTemplate`<p class="text-[11px] text-amber-400 mt-1">Complete all mandatory reviews to unlock Quote Ready.</p>`}</div><div class="grid grid-cols-2 gap-2"><div><label class="block text-xs font-medium mb-1.5">Estimated Value</label><input type="number" name="estimated_value"${addAttribute(rfq.estimated_value || "", "value")} min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div><div><label class="block text-xs font-medium mb-1.5">Currency</label><select name="currency_code" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors">${[
		"INR",
		"USD",
		"EUR",
		"GBP",
		"AED",
		"SAR",
		"AUD",
		"CAD",
		"JPY"
	].map((c) => renderTemplate`<option${addAttribute(c, "value")}${addAttribute(rfq.currency_code === c, "selected")}>${c}</option>`)}</select></div></div><div><label class="block text-xs font-medium mb-1.5">Material</label><input type="text" name="material"${addAttribute(rfq.material || "", "value")} class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div><div><label class="block text-xs font-medium mb-1.5">Thickness (mm)</label><input type="number" name="thickness"${addAttribute(rfq.thickness || "", "value")} min="0" step="0.01" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div><div><label class="block text-xs font-medium mb-1.5">Win Probability (%)</label><input type="number" name="win_probability"${addAttribute(rfq.win_probability ?? "", "value")} min="0" max="100" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors"></div><div class="sm:col-span-2"><label class="block text-xs font-medium mb-1.5">Notes</label><textarea name="notes" rows="3" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors resize-none">${rfq.notes || ""}</textarea></div></div><!-- Department Time Planning --><div class="mt-6 pt-4 border-t border-border"><h3 class="text-sm font-semibold mb-3">Department Time Planning</h3>${deptTargetRows.length > 0 ? renderTemplate`<div class="overflow-x-auto"><table class="w-full text-sm"><thead><tr class="border-b border-border text-left text-text-muted"><th class="pb-2 pr-3 font-medium">Department</th><th class="pb-2 pr-3 font-medium">Owner</th><th class="pb-2 pr-3 font-medium">Target Date</th></tr></thead><tbody>${deptTargetRows.map((row) => renderTemplate`<tr class="border-b border-border/50"><td class="py-2.5 pr-3"><span class="font-medium">${row.department_name}</span><input type="hidden" name="dept_ids[]"${addAttribute(row.department_id, "value")}></td><td class="py-2.5 pr-3"><span${addAttribute(row.assigned_to ? "font-medium text-text-primary" : "text-text-muted italic", "class")}>${row.assigned_to ? ownerNames[row.assigned_to] || "Assigned" : "Unassigned"}</span></td><td class="py-2.5 pr-3"><input type="date"${addAttribute(`dept_target_${row.department_id}`, "name")}${addAttribute(row.target_date || "", "value")} class="px-2 py-1.5 bg-surface-elevated border border-border rounded-lg text-xs focus:outline-none focus:border-primary w-[140px]"></td></tr>`)}${rfq.quote_submission_due_date && renderTemplate`<tr class="bg-primary/5"><td class="py-2.5 pr-3 font-semibold" colspan="2">Quote Submission</td><td class="py-2.5 font-semibold text-primary">${rfq.quote_submission_due_date}</td></tr>`}</tbody></table></div>` : renderTemplate`<p class="text-xs text-text-muted italic">No department time planning configured for this RFQ.</p>`}</div></form>`}<!-- Department Document Handoff (PD only, before parallel review submission) -->${userAccessType === "product_development" && ["reviewing", "rfq_preparation"].includes(rfq.status) && renderTemplate`<div class="bg-surface-card border border-border rounded-xl mb-4 mt-4 overflow-hidden" id="dept-handoff-section"${addAttribute(rfqId, "data-rfq-id")}><!-- Collapsible Header --><button type="button" id="handoff-toggle" class="w-full px-4 py-3 flex items-center justify-between hover:bg-surface-elevated/50 transition-colors"><div class="flex items-center gap-2"><svg id="handoff-chevron" class="w-4 h-4 text-text-muted transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg><svg class="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg><span class="text-sm font-semibold text-text-primary">Department Document Handoff</span></div><div class="flex items-center gap-3"><span id="handoff-header-stats" class="text-[11px] text-text-muted"></span><span id="handoff-header-badge" class="hidden px-2 py-0.5 rounded-full text-[10px] font-semibold"></span></div></button><!-- Collapsed Summary (visible when collapsed) --><div id="handoff-collapsed-summary" class="hidden px-4 pb-3 border-t border-border/50"><div class="flex items-center gap-4 pt-2 text-[11px]"><span id="handoff-cs-status" class="flex items-center gap-1"></span><span id="handoff-cs-progress" class="text-text-muted"></span><span id="handoff-cs-docs" class="text-text-muted"></span></div></div><!-- Expanded Content --><div id="handoff-expanded" class="hidden border-t border-border"><!-- Department Assignment Form (shown when no departments are assigned yet) -->${deptTargetRows.length === 0 && renderTemplate`<div class="m-4 p-4 border border-warning/30 bg-warning/5 rounded-lg"><p class="text-xs text-warning font-medium mb-3 flex items-center gap-1.5"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>No departments assigned. Select departments and set target dates to proceed.</p><form method="POST" class="space-y-3"><input type="hidden" name="action" value="assign_departments"><div class="space-y-2">${companyDepts.filter((d) => !["BD", "PD"].includes(d.department_code || "")).map((dept) => renderTemplate`<div class="flex items-center gap-3 py-1.5"><label class="flex items-center gap-2 flex-1 cursor-pointer text-xs"><input type="checkbox" name="assign_dept_ids[]"${addAttribute(dept.id, "value")} class="w-3.5 h-3.5 rounded border-border text-primary focus:ring-primary"><span class="font-medium">${dept.department_name}</span></label><input type="date"${addAttribute(`assign_dept_target_${dept.id}`, "name")} class="px-2 py-1 bg-surface-elevated border border-border rounded text-xs focus:outline-none focus:border-primary w-[130px]"></div>`)}</div><button type="submit" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-semibold transition-colors">Assign Selected Departments</button></form></div>`}<!-- Department Accordions -->${deptTargetRows.length > 0 && renderTemplate`<div id="handoff-dept-list" class="divide-y divide-border/50"><div class="flex items-center justify-center py-6"><svg class="w-5 h-5 animate-spin text-text-muted" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg><span class="ml-2 text-sm text-text-muted">Loading...</span></div></div>`}<!-- Collapsible Submission Summary --><div id="handoff-summary" class="hidden border-t border-border"><button type="button" id="handoff-summary-toggle" class="w-full px-4 py-2.5 flex items-center justify-between hover:bg-surface-elevated/30 transition-colors"><span class="text-[11px] font-semibold text-text-muted uppercase tracking-wide">Submission Summary</span><svg id="handoff-summary-chevron" class="w-3 h-3 text-text-muted transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg></button><div id="handoff-summary-list" class="hidden px-4 pb-3 space-y-1"></div></div></div><!-- Sticky Footer Status Bar -->${deptTargetRows.length > 0 && renderTemplate`<div id="handoff-sticky-footer" class="hidden border-t border-border bg-surface-elevated/80 px-4 py-2.5 flex items-center justify-between"><div class="flex items-center gap-4 text-[11px]"><span id="handoff-footer-depts" class="text-text-muted"></span><span id="handoff-footer-docs" class="text-text-muted"></span><span id="handoff-footer-status" class="font-medium"></span></div></div>`}<!-- Upload Modal --><div id="handoff-upload-modal" class="hidden fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"><div class="bg-surface-card border border-border rounded-xl w-full max-w-md shadow-2xl"><div class="p-4 border-b border-border flex items-center justify-between"><h4 class="text-sm font-semibold" id="handoff-modal-title">Upload Document</h4><button type="button" id="handoff-modal-close" class="p-1.5 hover:bg-surface-elevated rounded-lg transition-colors text-text-muted"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button></div><form id="handoff-upload-form" class="p-4 space-y-3"><input type="hidden" id="handoff-dept-id"><input type="hidden" id="handoff-doc-id"><div><label class="block text-xs font-medium text-text-muted mb-1">Document Name <span class="text-danger">*</span></label><input type="text" id="handoff-doc-name" placeholder="e.g. Process Flow, Tool Layout" required class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"></div><div><label class="block text-xs font-medium text-text-muted mb-1">File <span class="text-danger">*</span></label><div id="handoff-drop-zone" class="border-2 border-dashed border-border rounded-lg p-4 text-center hover:border-primary/50 transition-colors cursor-pointer"><svg class="w-6 h-6 mx-auto text-text-muted mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg><p class="text-xs font-medium">Drag & drop or click to browse</p><p class="text-[10px] text-text-muted mt-0.5">PDF, XLSX, DOCX, STEP, DXF, DWG, ZIP, PNG, JPG, CSV (max 50 MB)</p><input type="file" id="handoff-file-input" class="hidden" accept=".pdf,.xlsx,.xls,.docx,.doc,.step,.stp,.dxf,.dwg,.zip,.rar,.7z,.png,.jpg,.jpeg,.gif,.bmp,.tif,.tiff,.pptx,.csv"></div><p id="handoff-file-selected" class="text-xs text-success mt-1 hidden"></p></div><div><label class="block text-xs font-medium text-text-muted mb-1">Remarks <span class="text-text-muted font-normal">(optional)</span></label><textarea id="handoff-remarks" rows="2" placeholder="Any additional notes..." class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none"></textarea></div><div class="flex items-center gap-2 pt-2"><button type="submit" id="handoff-submit-btn" class="flex-1 px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed" disabled>Upload Document</button><button type="button" id="handoff-cancel-btn" class="px-4 py-2 border border-border text-text-muted rounded-lg text-xs font-medium hover:bg-surface-elevated transition-colors">Cancel</button></div><div id="handoff-upload-error" class="hidden text-xs text-danger mt-1"></div></form></div></div></div><!-- Department Document Handoff Script --><script src="/handoff-ui.js?v=2" defer><\/script><!-- Parallel Review Readiness Checklist --><div class="bg-surface-card border border-border rounded-xl mb-4 overflow-hidden" id="parallel-review-readiness"${addAttribute(rfqId, "data-rfq-id")}><div class="px-4 py-3 border-b border-border"><h3 class="text-sm font-semibold text-text-primary flex items-center gap-2"><svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>Parallel Review Readiness</h3><p class="text-[10px] text-text-muted mt-0.5">Complete all requirements before sending for department review</p></div><div class="px-4 py-3"><div id="readiness-checklist" class="space-y-0.5"><p class="text-xs text-text-muted">Loading...</p></div><div id="readiness-summary" class="hidden"></div><div id="readiness-status" class="hidden mt-3 pt-3 border-t border-border/50"></div></div></div><script src="/parallel-review-readiness.js" defer><\/script>`}<!-- Dynamic Department Review Documents (replaces 4 hardcoded per-dept sections) -->${isDeptReviewer && userDeptStep && myDeptTask && myDeptTask.status !== "completed" && renderTemplate`<div class="bg-surface-card border border-border rounded-xl mb-4 mt-4 overflow-hidden" data-dept-review-section${addAttribute(rfqId, "data-rfq-id")} data-can-edit="true"${addAttribute(userDeptStep.slug, "data-dept-slug")}${addAttribute(userDeptStep.department_name, "data-dept-name")}${addAttribute(userDeptStep.domId, "data-dept-id")}><!-- Collapsible Header --><button type="button"${addAttribute(`dept-${userDeptStep.domId}-toggle`, "id")} class="w-full px-4 py-3 flex items-center justify-between hover:bg-surface-elevated/50 transition-colors"><div class="flex items-center gap-2"><svg${addAttribute(`dept-${userDeptStep.domId}-chevron`, "id")} class="w-4 h-4 text-text-muted transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg><svg class="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg><span class="text-sm font-semibold text-text-primary">${userDeptStep.department_name} Documents</span></div><div class="flex items-center gap-3"><span${addAttribute(`dept-${userDeptStep.domId}-header-stats`, "id")} class="text-[11px] text-text-muted"></span><span${addAttribute(`dept-${userDeptStep.domId}-header-badge`, "id")} class="hidden px-2 py-0.5 rounded-full text-[10px] font-semibold"></span></div></button><!-- Collapsed Summary --><div${addAttribute(`dept-${userDeptStep.domId}-collapsed-summary`, "id")} class="hidden px-4 pb-3 border-t border-border/50"><div class="flex items-center gap-4 pt-2 text-[11px]"><span${addAttribute(`dept-${userDeptStep.domId}-cs-status`, "id")} class="flex items-center gap-1"></span><span${addAttribute(`dept-${userDeptStep.domId}-cs-docs`, "id")} class="text-text-muted"></span></div></div><!-- Expanded Content --><div${addAttribute(`dept-${userDeptStep.domId}-expanded`, "id")} class="hidden border-t border-border"><div class="px-4 pt-3 pb-2 flex items-center justify-between"><p class="text-xs text-text-muted">Upload your review documents before submitting.</p><button type="button"${addAttribute(`dept-${userDeptStep.domId}-add-btn`, "id")}${addAttribute(`window._deptReviewAddDoc_${userDeptStep.domId}()`, "onclick")} class="px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg text-xs font-medium transition-colors">+ Add Document</button></div><div${addAttribute(`dept-${userDeptStep.domId}-doc-list`, "id")} class="border-t border-border/30"><div class="flex items-center justify-center py-6"><svg class="w-5 h-5 animate-spin text-text-muted" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg><span class="ml-2 text-sm text-text-muted">Loading...</span></div></div><div${addAttribute(`dept-${userDeptStep.domId}-validation-msg`, "id")} class="hidden mx-4 mb-3 p-3 bg-warning/10 border border-warning/30 rounded-lg text-xs text-warning font-medium"></div><div${addAttribute(`dept-${userDeptStep.domId}-summary`, "id")} class="hidden border-t border-border px-4 py-2.5"><div class="flex items-center gap-2"><span class="text-success text-xs">✓</span><span${addAttribute(`dept-${userDeptStep.domId}-summary-text`, "id")} class="text-xs font-medium text-text-primary"></span></div></div></div><!-- Upload Modal --><div${addAttribute(`dept-${userDeptStep.domId}-upload-modal`, "id")} class="hidden fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"><div class="bg-surface-card border border-border rounded-xl w-full max-w-md shadow-2xl"><div class="p-4 border-b border-border flex items-center justify-between"><h4 class="text-sm font-semibold"${addAttribute(`dept-${userDeptStep.domId}-modal-title`, "id")}>Upload Document</h4><button type="button"${addAttribute(`dept-${userDeptStep.domId}-modal-close`, "id")} class="p-1.5 hover:bg-surface-elevated rounded-lg transition-colors text-text-muted"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button></div><form${addAttribute(`dept-${userDeptStep.domId}-upload-form`, "id")} class="p-4 space-y-3"><input type="hidden"${addAttribute(`dept-${userDeptStep.domId}-doc-id`, "id")}><div><label class="block text-xs font-medium text-text-muted mb-1">Document Name <span class="text-danger">*</span></label><input type="text"${addAttribute(`dept-${userDeptStep.domId}-doc-name`, "id")} placeholder="e.g. Feasibility Report, Review Summary" required class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"></div><div><label class="block text-xs font-medium text-text-muted mb-1">File <span class="text-danger">*</span></label><div${addAttribute(`dept-${userDeptStep.domId}-drop-zone`, "id")} class="border-2 border-dashed border-border rounded-lg p-4 text-center hover:border-primary/50 transition-colors cursor-pointer"><svg class="w-6 h-6 mx-auto text-text-muted mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg><p class="text-xs font-medium">Drag & drop or click to browse</p><p class="text-[10px] text-text-muted mt-0.5">PDF, XLSX, DOCX, STEP, DXF, DWG, ZIP, PNG, JPG, CSV (max 50 MB)</p><input type="file"${addAttribute(`dept-${userDeptStep.domId}-file-input`, "id")} class="hidden" accept=".pdf,.xlsx,.xls,.docx,.doc,.step,.stp,.dxf,.dwg,.zip,.rar,.7z,.png,.jpg,.jpeg,.gif,.bmp,.tif,.tiff,.pptx,.csv"></div><p${addAttribute(`dept-${userDeptStep.domId}-file-selected`, "id")} class="text-xs text-success mt-1 hidden"></p></div><div><label class="block text-xs font-medium text-text-muted mb-1">Remarks <span class="text-text-muted font-normal">(optional)</span></label><textarea${addAttribute(`dept-${userDeptStep.domId}-remarks`, "id")} rows="2" placeholder="Any additional notes..." class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none"></textarea></div><div class="flex items-center gap-2 pt-2"><button type="submit"${addAttribute(`dept-${userDeptStep.domId}-submit-upload-btn`, "id")} class="flex-1 px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed" disabled>Upload Document</button><button type="button"${addAttribute(`dept-${userDeptStep.domId}-cancel-btn`, "id")} class="px-4 py-2 border border-border text-text-muted rounded-lg text-xs font-medium hover:bg-surface-elevated transition-colors">Cancel</button></div><div${addAttribute(`dept-${userDeptStep.domId}-upload-error`, "id")} class="hidden text-xs text-danger mt-1"></div></form></div></div></div><script src="/dept-review-ui.js?v=20260720b" defer><\/script>`}<!-- Dynamic Department Review Documents (read-only after submission) -->${isDeptReviewer && userDeptStep && myDeptTask && myDeptTask.status === "completed" && renderTemplate`<div class="bg-surface-card border border-border rounded-xl mb-4 overflow-hidden" data-dept-review-section${addAttribute(rfqId, "data-rfq-id")} data-can-edit="false"${addAttribute(userDeptStep.slug, "data-dept-slug")}${addAttribute(userDeptStep.department_name, "data-dept-name")}${addAttribute(userDeptStep.domId, "data-dept-id")}><button type="button"${addAttribute(`dept-${userDeptStep.domId}-toggle`, "id")} class="w-full px-4 py-3 flex items-center justify-between hover:bg-surface-elevated/50 transition-colors"><div class="flex items-center gap-2"><svg${addAttribute(`dept-${userDeptStep.domId}-chevron`, "id")} class="w-4 h-4 text-text-muted transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg><svg class="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg><span class="text-sm font-semibold text-text-primary">${userDeptStep.department_name} Documents</span></div><div class="flex items-center gap-3"><span${addAttribute(`dept-${userDeptStep.domId}-header-stats`, "id")} class="text-[11px] text-text-muted"></span><span${addAttribute(`dept-${userDeptStep.domId}-header-badge`, "id")} class="hidden px-2 py-0.5 rounded-full text-[10px] font-semibold"></span></div></button><div${addAttribute(`dept-${userDeptStep.domId}-collapsed-summary`, "id")} class="hidden px-4 pb-3 border-t border-border/50"><div class="flex items-center gap-4 pt-2 text-[11px]"><span${addAttribute(`dept-${userDeptStep.domId}-cs-status`, "id")} class="flex items-center gap-1"></span><span${addAttribute(`dept-${userDeptStep.domId}-cs-docs`, "id")} class="text-text-muted"></span></div></div><div${addAttribute(`dept-${userDeptStep.domId}-expanded`, "id")} class="hidden border-t border-border"><div${addAttribute(`dept-${userDeptStep.domId}-doc-list`, "id")} class=""><div class="flex items-center justify-center py-6"><svg class="w-5 h-5 animate-spin text-text-muted" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg><span class="ml-2 text-sm text-text-muted">Loading...</span></div></div></div></div><script src="/dept-review-ui.js?v=20260720b" defer><\/script>`}<!-- My Department Task (shown to assigned department reviewer) -->${isDeptReviewer && myDeptTask && myDeptTask.status !== "completed" && renderTemplate`<div class="bg-surface-card border border-primary/30 rounded-xl p-4 mb-4"><div class="flex items-center justify-between mb-3"><h2 class="text-sm font-semibold flex items-center gap-2"><span class="w-2 h-2 rounded-full bg-primary animate-pulse"></span>My Review Task — ${myDeptTask.department_name}</h2><span${addAttribute(["px-2 py-0.5 rounded text-[10px] font-medium", myDeptTask.status === "assigned" ? "bg-blue-500/15 text-blue-400" : myDeptTask.status === "in_progress" ? "bg-yellow-500/15 text-yellow-400" : myDeptTask.status === "clarification_requested" ? "bg-purple-500/15 text-purple-400" : "bg-gray-500/15 text-gray-400"], "class:list")}>${myDeptTask.status === "assigned" ? "Assigned" : myDeptTask.status === "in_progress" ? "In Progress" : myDeptTask.status.replace(/_/g, " ")}</span></div><div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-4"><div><span class="text-text-muted block">Target Date</span><span class="font-medium">${myDeptTask.target_date ? (/* @__PURE__ */ new Date(myDeptTask.target_date + "T00:00:00Z")).toLocaleDateString("en-IN", {
		day: "2-digit",
		month: "short",
		year: "numeric"
	}) : "—"}</span></div><div><span class="text-text-muted block">Assigned</span><span class="font-medium">${myDeptTask.assigned_date ? new Date(myDeptTask.assigned_date).toLocaleDateString("en-IN", {
		day: "2-digit",
		month: "short"
	}) : "—"}</span></div><div><span class="text-text-muted block">Status</span><span class="font-medium capitalize">${myDeptTask.status.replace(/_/g, " ")}</span></div><div><span class="text-text-muted block">Department</span><span class="font-medium">${myDeptTask.department_name}</span></div></div><form method="POST" class="flex flex-wrap gap-2"><input type="hidden" name="action" value="dept_task_action"><input type="hidden" name="task_id"${addAttribute(myDeptTask.id, "value")}><!-- ─── B5: Review Findings (STEP-DRIVEN — renders only configured fields) ─── --><!-- CORE (feasibility/risk/recommendation) + SPECIALIZED fields are rendered
                 ONLY when the workflow STEP configures them (frozen snapshot required_fields).
                 There is NO department-name hardcoding — a Quality step with no specialized
                 config shows none; a Tool Engineering step configured for tooling_required
                 shows Tooling Required. Prefilled from the task so resumed reviews show prior
                 entries. All configured fields are required to complete (server gate). --><div class="w-full mb-2 p-3 bg-surface-elevated rounded-lg border border-border/60 space-y-3"><h3 class="text-xs font-semibold text-text-primary">Review Findings</h3>${showFeasibility && renderTemplate`<div><label class="block text-[11px] font-medium text-text-muted mb-1">Feasibility <span class="text-danger">*</span></label><div class="flex flex-wrap gap-3">${[
		["yes", "Yes"],
		["conditional", "Conditional"],
		["no", "No"]
	].map(([val, label]) => renderTemplate`<label class="flex items-center gap-1.5 text-xs cursor-pointer"><input type="radio" name="feasibility"${addAttribute(val, "value")}${addAttribute(myDeptTask.feasibility === val, "checked")} class="accent-primary"><span>${label}</span></label>`)}</div></div>`}${showRiskLevel && renderTemplate`<div><label class="block text-[11px] font-medium text-text-muted mb-1">Risk <span class="text-danger">*</span></label><div class="flex flex-wrap gap-3">${[
		["low", "Low"],
		["medium", "Medium"],
		["high", "High"]
	].map(([val, label]) => renderTemplate`<label class="flex items-center gap-1.5 text-xs cursor-pointer"><input type="radio" name="risk_level"${addAttribute(val, "value")}${addAttribute(myDeptTask.risk_level === val, "checked")} class="accent-primary"><span>${label}</span></label>`)}</div></div>`}${showTooling && renderTemplate`<div><label class="block text-[11px] font-medium text-text-muted mb-1">Tooling Required <span class="text-danger">*</span></label><div class="flex flex-wrap gap-3">${[["yes", "Yes"], ["no", "No"]].map(([val, label]) => renderTemplate`<label class="flex items-center gap-1.5 text-xs cursor-pointer"><input type="radio" name="tooling_required"${addAttribute(val, "value")}${addAttribute(myDeptTask.tooling_required === val, "checked")} class="accent-primary"><span>${label}</span></label>`)}</div></div>`}${showLeadTime && renderTemplate`<div><label class="block text-[11px] font-medium text-text-muted mb-1">Lead Time Risk <span class="text-danger">*</span></label><div class="flex flex-wrap gap-3">${[
		["low", "Low"],
		["medium", "Medium"],
		["high", "High"]
	].map(([val, label]) => renderTemplate`<label class="flex items-center gap-1.5 text-xs cursor-pointer"><input type="radio" name="lead_time_risk"${addAttribute(val, "value")}${addAttribute(myDeptTask.lead_time_risk === val, "checked")} class="accent-primary"><span>${label}</span></label>`)}</div></div>`}${showSourcingCost && renderTemplate`<div><label class="block text-[11px] font-medium text-text-muted mb-1">Sourcing Cost Risk <span class="text-danger">*</span></label><div class="flex flex-wrap gap-3">${[
		["low", "Low"],
		["medium", "Medium"],
		["high", "High"]
	].map(([val, label]) => renderTemplate`<label class="flex items-center gap-1.5 text-xs cursor-pointer"><input type="radio" name="sourcing_cost_risk"${addAttribute(val, "value")}${addAttribute(myDeptTask.sourcing_cost_risk === val, "checked")} class="accent-primary"><span>${label}</span></label>`)}</div></div>`}${showRecommendation && renderTemplate`<div><label class="block text-[11px] font-medium text-text-muted mb-1">Recommendation <span class="text-danger">*</span></label><textarea name="recommendation" rows="2" placeholder="Your review conclusion / recommended next step..." class="w-full px-3 py-2 bg-surface-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none">${myDeptTask.recommendation || ""}</textarea></div>`}<p class="text-[10px] text-text-muted">These findings are required to complete your review.${myStepRequireDocument ? " A supporting document is also required and remains your evidence." : ""}</p></div>${myDeptTask.status === "assigned" && renderTemplate`<button type="submit" name="task_action" value="start" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors">▶ Start Review</button>`}${["assigned", "in_progress"].includes(myDeptTask.status) && renderTemplate`<button type="submit" name="task_action" value="save_findings" class="px-4 py-2 bg-surface-card hover:bg-surface-elevated border border-border text-text-primary rounded-lg text-xs font-medium transition-colors">💾 Save Findings</button>`}${["assigned", "in_progress"].includes(myDeptTask.status) && renderTemplate`<button type="submit" name="task_action" value="complete"${addAttribute(userDeptStep ? `dept-${userDeptStep.domId}-submit-btn` : "mfg-review-submit-btn", "id")} class="px-4 py-2 bg-success hover:bg-success/90 text-white rounded-lg text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed">✓ Complete Review</button>`}${["assigned", "in_progress"].includes(myDeptTask.status) && renderTemplate`<button type="button" onclick="document.getElementById('dept-clarification-form').classList.toggle('hidden')" class="px-3 py-2 border border-warning/50 text-warning rounded-lg text-xs hover:bg-warning/10 transition-colors">? Request Clarification</button>`}${["assigned", "in_progress"].includes(myDeptTask.status) && renderTemplate`<button type="button" onclick="document.getElementById('dept-reject-form').classList.toggle('hidden')" class="px-3 py-2 border border-danger/50 text-danger rounded-lg text-xs hover:bg-danger/10 transition-colors">✕ Reject</button>`}</form><!-- Clarification Form (hidden) --><form id="dept-clarification-form" method="POST" class="hidden mt-3 p-3 bg-surface-elevated rounded-lg border border-warning/20"><input type="hidden" name="action" value="dept_task_action"><input type="hidden" name="task_id"${addAttribute(myDeptTask.id, "value")}><input type="hidden" name="task_action" value="request_clarification"><label class="text-xs text-text-muted block mb-1">Clarification Details</label><textarea name="remarks" rows="2" class="w-full p-2 bg-surface-card border border-border rounded-lg text-xs focus:ring-1 focus:ring-primary focus:border-primary" placeholder="What information do you need?"></textarea><button type="submit" class="mt-2 px-3 py-1.5 bg-warning text-black rounded text-xs font-medium hover:bg-warning/90 transition-colors">Submit Clarification Request</button></form><!-- Reject Form (hidden) --><form id="dept-reject-form" method="POST" class="hidden mt-3 p-3 bg-surface-elevated rounded-lg border border-danger/20"><input type="hidden" name="action" value="dept_task_action"><input type="hidden" name="task_id"${addAttribute(myDeptTask.id, "value")}><input type="hidden" name="task_action" value="reject"><label class="text-xs text-text-muted block mb-1">Rejection Reason</label><textarea name="remarks" rows="2" class="w-full p-2 bg-surface-card border border-border rounded-lg text-xs focus:ring-1 focus:ring-primary focus:border-primary" placeholder="Why is this review being rejected?"></textarea><button type="submit" class="mt-2 px-3 py-1.5 bg-danger text-white rounded text-xs font-medium hover:bg-danger/90 transition-colors">Confirm Rejection</button></form></div>`}<!-- Completed Task Badge (show when already completed) -->${isDeptReviewer && myDeptTask && myDeptTask.status === "completed" && renderTemplate`<div class="bg-success/5 border border-success/30 rounded-xl p-4 mb-4"><div class="flex items-center gap-2"><span class="text-success text-lg">✓</span><div><p class="text-sm font-semibold text-success">Review Completed — ${myDeptTask.department_name}</p><p class="text-xs text-text-muted mt-0.5">Completed on ${myDeptTask.actual_completion_date || myDeptTask.updated_at?.slice(0, 10) || "—"}${myDeptTask.remarks ? ` • ${myDeptTask.remarks}` : ""}</p></div></div></div>`}<!-- PD Consolidation Documents (shown to Product Development during consolidation stage) -->${effectiveStatus === "consolidation" && userAccessType === "product_development" && renderTemplate`<div class="bg-surface-card border border-border rounded-xl mb-4 mt-4 overflow-hidden" id="pd-consolidation-docs-section"${addAttribute(rfqId, "data-rfq-id")} data-can-edit="true"><button type="button" id="pd-consolidation-toggle" class="w-full px-4 py-3 flex items-center justify-between hover:bg-surface-elevated/50 transition-colors"><div class="flex items-center gap-2"><svg id="pd-consolidation-chevron" class="w-4 h-4 text-text-muted transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg><svg class="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg><span class="text-sm font-semibold text-text-primary">PD Consolidation Documents</span></div><div class="flex items-center gap-3"><span id="pd-consolidation-header-stats" class="text-[11px] text-text-muted"></span><span id="pd-consolidation-header-badge" class="hidden px-2 py-0.5 rounded-full text-[10px] font-semibold"></span></div></button><div id="pd-consolidation-collapsed-summary" class="hidden px-4 pb-3 border-t border-border/50"><div class="flex items-center gap-4 pt-2 text-[11px]"><span id="pd-consolidation-cs-status" class="flex items-center gap-1"></span><span id="pd-consolidation-cs-docs" class="text-text-muted"></span></div></div><div id="pd-consolidation-expanded" class="hidden border-t border-border"><div class="px-4 pt-3 pb-2 flex items-center justify-between"><p class="text-xs text-text-muted">Upload consolidation documents before sending to Customer Pricing.</p><button type="button" id="pd-consolidation-add-btn" onclick="window._pdConsolidationAddDoc()" class="px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg text-xs font-medium transition-colors">+ Add Document</button></div><div id="pd-consolidation-doc-list" class="border-t border-border/30"><div class="flex items-center justify-center py-6"><svg class="w-5 h-5 animate-spin text-text-muted" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg><span class="ml-2 text-sm text-text-muted">Loading...</span></div></div><div id="pd-consolidation-validation-msg" class="hidden mx-4 mb-3 p-3 bg-warning/10 border border-warning/30 rounded-lg text-xs text-warning font-medium"></div><div id="pd-consolidation-summary" class="hidden border-t border-border px-4 py-2.5"><div class="flex items-center gap-2"><span class="text-success text-xs">✓</span><span id="pd-consolidation-summary-text" class="text-xs font-medium text-text-primary"></span></div></div></div><div id="pd-consolidation-upload-modal" class="hidden fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"><div class="bg-surface-card border border-border rounded-xl w-full max-w-md shadow-2xl"><div class="p-4 border-b border-border flex items-center justify-between"><h4 class="text-sm font-semibold" id="pd-consolidation-modal-title">Upload Document</h4><button type="button" id="pd-consolidation-modal-close" class="p-1.5 hover:bg-surface-elevated rounded-lg transition-colors text-text-muted"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button></div><form id="pd-consolidation-upload-form" class="p-4 space-y-3"><input type="hidden" id="pd-consolidation-doc-id"><div><label class="block text-xs font-medium text-text-muted mb-1">Document Name <span class="text-danger">*</span></label><input type="text" id="pd-consolidation-doc-name" placeholder="e.g. Consolidated Technical Review, Final BOM, Engineering Summary" required class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"></div><div><label class="block text-xs font-medium text-text-muted mb-1">File <span class="text-danger">*</span></label><div id="pd-consolidation-drop-zone" class="border-2 border-dashed border-border rounded-lg p-4 text-center hover:border-primary/50 transition-colors cursor-pointer"><svg class="w-6 h-6 mx-auto text-text-muted mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg><p class="text-xs font-medium">Drag & drop or click to browse</p><p class="text-[10px] text-text-muted mt-0.5">PDF, XLSX, DOCX, STEP, DXF, DWG, ZIP, PNG, JPG, CSV (max 50 MB)</p><input type="file" id="pd-consolidation-file-input" class="hidden" accept=".pdf,.xlsx,.xls,.docx,.doc,.step,.stp,.dxf,.dwg,.zip,.rar,.7z,.png,.jpg,.jpeg,.gif,.bmp,.tif,.tiff,.pptx,.csv"></div><p id="pd-consolidation-file-selected" class="text-xs text-success mt-1 hidden"></p></div><div><label class="block text-xs font-medium text-text-muted mb-1">Remarks <span class="text-text-muted font-normal">(optional)</span></label><textarea id="pd-consolidation-remarks" rows="2" placeholder="Any additional notes..." class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none"></textarea></div><div class="flex items-center gap-2 pt-2"><button type="submit" id="pd-consolidation-submit-upload-btn" class="flex-1 px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed" disabled>Upload Document</button><button type="button" id="pd-consolidation-cancel-btn" class="px-4 py-2 border border-border text-text-muted rounded-lg text-xs font-medium hover:bg-surface-elevated transition-colors">Cancel</button></div><div id="pd-consolidation-upload-error" class="hidden text-xs text-danger mt-1"></div></form></div></div></div><script src="/pd-consolidation-ui.js" defer><\/script>`}<!-- PD Consolidation Documents (read-only after consolidation, visible to PD) -->${effectiveStatus !== "consolidation" && userAccessType === "product_development" && [
		"costing",
		"management_review",
		"quote_ready",
		"quote_sent",
		"won"
	].includes(effectiveStatus) && renderTemplate`<div class="bg-surface-card border border-border rounded-xl mb-4 overflow-hidden" id="pd-consolidation-docs-section"${addAttribute(rfqId, "data-rfq-id")} data-can-edit="false"><button type="button" id="pd-consolidation-toggle" class="w-full px-4 py-3 flex items-center justify-between hover:bg-surface-elevated/50 transition-colors"><div class="flex items-center gap-2"><svg id="pd-consolidation-chevron" class="w-4 h-4 text-text-muted transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg><svg class="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg><span class="text-sm font-semibold text-text-primary">PD Consolidation Documents</span></div><div class="flex items-center gap-3"><span id="pd-consolidation-header-stats" class="text-[11px] text-text-muted"></span><span id="pd-consolidation-header-badge" class="hidden px-2 py-0.5 rounded-full text-[10px] font-semibold"></span></div></button><div id="pd-consolidation-collapsed-summary" class="hidden px-4 pb-3 border-t border-border/50"><div class="flex items-center gap-4 pt-2 text-[11px]"><span id="pd-consolidation-cs-status" class="flex items-center gap-1"></span><span id="pd-consolidation-cs-docs" class="text-text-muted"></span></div></div><div id="pd-consolidation-expanded" class="hidden border-t border-border"><div id="pd-consolidation-doc-list" class=""><div class="flex items-center justify-center py-6"><svg class="w-5 h-5 animate-spin text-text-muted" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg><span class="ml-2 text-sm text-text-muted">Loading...</span></div></div></div></div><script src="/pd-consolidation-ui.js" defer><\/script>`}<!-- Customer Pricing Documents & Quote (shown during costing stage to customer_pricing, or when screen_key is cost_entry and user owns the step) -->${(effectiveStatus === "costing" && effectiveAccessType === "customer_pricing" || isCurrentStepOwner && workflowCurrentScreenKey === "cost_entry") && renderTemplate`<div class="bg-surface-card border border-border rounded-xl mb-4 mt-4 overflow-hidden" id="customer-pricing-docs-section"${addAttribute(rfqId, "data-rfq-id")} data-can-edit="true"><button type="button" id="customer-pricing-toggle" class="w-full px-4 py-3 flex items-center justify-between hover:bg-surface-elevated/50 transition-colors"><div class="flex items-center gap-2"><svg id="customer-pricing-chevron" class="w-4 h-4 text-text-muted transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg><svg class="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg><span class="text-sm font-semibold text-text-primary">Customer Pricing</span></div><div class="flex items-center gap-3"><span id="customer-pricing-header-stats" class="text-[11px] text-text-muted"></span><span id="customer-pricing-header-badge" class="hidden px-2 py-0.5 rounded-full text-[10px] font-semibold"></span></div></button><div id="customer-pricing-collapsed-summary" class="hidden px-4 pb-3 border-t border-border/50"><div class="flex items-center gap-4 pt-2 text-[11px]"><span id="customer-pricing-cs-status" class="flex items-center gap-1"></span><span id="customer-pricing-cs-docs" class="text-text-muted"></span></div></div><div id="customer-pricing-expanded" class="hidden border-t border-border"><!-- Documents Section --><div class="px-4 pt-3 pb-2 flex items-center justify-between"><p class="text-xs text-text-muted">Upload Customer Pricing documents (quotation, cost breakdown, etc.).</p><button type="button" id="customer-pricing-add-btn" onclick="window._customerPricingAddDoc()" class="px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg text-xs font-medium transition-colors">+ Add Document</button></div><div id="customer-pricing-doc-list" class="border-t border-border/30"><div class="flex items-center justify-center py-6"><svg class="w-5 h-5 animate-spin text-text-muted" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg><span class="ml-2 text-sm text-text-muted">Loading...</span></div></div><!-- Validation Message --><div id="customer-pricing-validation-msg" class="hidden mx-4 mb-3 p-3 bg-warning/10 border border-warning/30 rounded-lg text-xs text-warning font-medium"></div><!-- Review Checklist --><div id="customer-pricing-checklist" class="hidden border-t border-border px-4 py-3"><h4 class="text-xs font-semibold text-text-primary mb-2">Review Checklist</h4><div class="space-y-1.5"><div id="customer-pricing-check-pd" data-label="PD Consolidation Completed" class="text-xs text-text-muted"><span class="text-text-muted mr-2">○</span>PD Consolidation Completed</div><div id="customer-pricing-check-doc" data-label="At least one Customer Pricing Document Uploaded" class="text-xs text-text-muted"><span class="text-text-muted mr-2">○</span>At least one Customer Pricing Document Uploaded</div></div></div></div><!-- Upload Modal --><div id="customer-pricing-upload-modal" class="hidden fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"><div class="bg-surface-card border border-border rounded-xl w-full max-w-md shadow-2xl"><div class="p-4 border-b border-border flex items-center justify-between"><h4 class="text-sm font-semibold" id="customer-pricing-modal-title">Upload Document</h4><button type="button" id="customer-pricing-modal-close" class="p-1.5 hover:bg-surface-elevated rounded-lg transition-colors text-text-muted"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button></div><form id="customer-pricing-upload-form" class="p-4 space-y-3"><input type="hidden" id="customer-pricing-doc-id"><div><label class="block text-xs font-medium text-text-muted mb-1">Document Name <span class="text-danger">*</span></label><input type="text" id="customer-pricing-doc-name" placeholder="e.g. Customer Quotation, Price Breakdown, Commercial Proposal" required class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"></div><div><label class="block text-xs font-medium text-text-muted mb-1">File <span class="text-danger">*</span></label><div id="customer-pricing-drop-zone" class="border-2 border-dashed border-border rounded-lg p-4 text-center hover:border-primary/50 transition-colors cursor-pointer"><svg class="w-6 h-6 mx-auto text-text-muted mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg><p class="text-xs font-medium">Drag & drop or click to browse</p><p class="text-[10px] text-text-muted mt-0.5">PDF, XLSX, DOCX, STEP, DXF, DWG, ZIP, PNG, JPG, CSV (max 50 MB)</p><input type="file" id="customer-pricing-file-input" class="hidden" accept=".pdf,.xlsx,.xls,.docx,.doc,.step,.stp,.dxf,.dwg,.zip,.rar,.7z,.png,.jpg,.jpeg,.gif,.bmp,.tif,.tiff,.pptx,.csv"></div><p id="customer-pricing-file-selected" class="text-xs text-success mt-1 hidden"></p></div><div><label class="block text-xs font-medium text-text-muted mb-1">Remarks <span class="text-text-muted font-normal">(optional)</span></label><textarea id="customer-pricing-remarks" rows="2" placeholder="Any additional notes..." class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none"></textarea></div><div class="flex items-center gap-2 pt-2"><button type="submit" id="customer-pricing-submit-upload-btn" class="flex-1 px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed" disabled>Upload Document</button><button type="button" id="customer-pricing-cancel-btn" class="px-4 py-2 border border-border text-text-muted rounded-lg text-xs font-medium hover:bg-surface-elevated transition-colors">Cancel</button></div><div id="customer-pricing-upload-error" class="hidden text-xs text-danger mt-1"></div></form></div></div></div><script src="/customer-pricing-ui.js" defer><\/script>`}<!-- ─── GENERIC ACTIVE STEP WORK AREA (Dynamic Workflow) ──────────────────── --><!-- Renders for the current sequential step owner when no specialized section
             (cost_entry, management_approval, quote_preparation) already rendered.
             This handles Commercial with screen_key='document_review', or any custom
             department that doesn't have a legacy section.
             EXCLUDED when: PD at 'reviewing' status (handled by Department Document Handoff section above). -->${isCurrentStepOwner && currentStepInfo && ![
		"cost_entry",
		"management_approval",
		"quote_preparation",
		"consolidation"
	].includes(currentStepInfo.screen_key) && !(userAccessType === "product_development" && ["reviewing", "rfq_preparation"].includes(rfq.status)) && renderTemplate`<div class="bg-surface-card border border-border rounded-xl mb-4 mt-4 overflow-hidden" id="active-step-docs-section"${addAttribute(rfqId, "data-rfq-id")} data-can-edit="true"${addAttribute(currentStepInfo.slug, "data-dept-slug")}${addAttribute(currentStepInfo.department_name, "data-dept-name")}${addAttribute(`${currentStepInfo.department_name.toLowerCase().replace(/\s+/g, "_")}_step`, "data-source-type")}${addAttribute(currentStepInfo.screen_key, "data-screen-key")}><!-- Collapsible Header --><button type="button" id="active-step-toggle" class="w-full px-4 py-3 flex items-center justify-between hover:bg-surface-elevated/50 transition-colors"><div class="flex items-center gap-2"><svg id="active-step-chevron" class="w-4 h-4 text-text-muted transition-transform rotate-90" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg><svg class="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg><span class="text-sm font-semibold text-text-primary">${currentStepInfo.department_name}</span></div><div class="flex items-center gap-3"><span id="active-step-header-stats" class="text-[11px] text-text-muted"></span><span id="active-step-header-badge" class="hidden px-2 py-0.5 rounded-full text-[10px] font-semibold"></span></div></button><!-- Expanded Content (shown by default since this is the user's active work) --><div id="active-step-expanded" class="border-t border-border"><!-- Documents Section --><div class="px-4 pt-3 pb-2 flex items-center justify-between"><p class="text-xs text-text-muted">Upload required documents for the ${currentStepInfo.department_name} step before advancing the workflow.</p><button type="button" id="active-step-add-btn" class="px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg text-xs font-medium transition-colors">+ Add Document</button></div><div id="active-step-doc-list" class="border-t border-border/30"><div class="flex items-center justify-center py-6"><svg class="w-5 h-5 animate-spin text-text-muted" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg><span class="ml-2 text-sm text-text-muted">Loading documents...</span></div></div><!-- Validation Message --><div id="active-step-validation-msg" class="hidden mx-4 mb-3 p-3 bg-warning/10 border border-warning/30 rounded-lg text-xs text-warning font-medium"></div><!-- Review Checklist --><div id="active-step-checklist" class="border-t border-border px-4 py-3"><h4 class="text-xs font-semibold text-text-primary mb-2">Step Checklist</h4><div class="space-y-1.5"><div id="active-step-check-doc" class="flex items-center gap-2 text-xs text-text-muted"><span id="active-step-check-doc-icon" class="text-text-muted">○</span><span>At least one document uploaded</span></div></div></div><!-- Remarks --><div class="border-t border-border px-4 py-3"><label class="block text-xs font-medium text-text-muted mb-1">${currentStepInfo.department_name} Remarks <span class="text-text-muted font-normal">(optional)</span></label><form method="POST" id="active-step-remarks-form"><input type="hidden" name="action" value="update_step_remarks"><input type="hidden" name="step_department"${addAttribute(currentStepInfo.slug, "value")}><textarea name="step_remarks" rows="2" placeholder="Any notes for this step..." class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors resize-none">${rfq.commercial_remarks || ""}</textarea><div class="flex justify-end mt-2"><button type="submit" class="px-3 py-1.5 bg-surface-elevated hover:bg-surface-card border border-border text-text-primary rounded-lg text-[11px] font-medium transition-colors">Save Remarks</button></div></form></div></div><!-- Upload Modal --><div id="active-step-upload-modal" class="hidden fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"><div class="bg-surface-card border border-border rounded-xl w-full max-w-md shadow-2xl"><div class="p-4 border-b border-border flex items-center justify-between"><h4 class="text-sm font-semibold">Upload Document</h4><button type="button" id="active-step-modal-close" class="p-1.5 hover:bg-surface-elevated rounded-lg transition-colors text-text-muted"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button></div><form id="active-step-upload-form" class="p-4 space-y-3"><input type="hidden" id="active-step-doc-id"><div><label class="block text-xs font-medium text-text-muted mb-1">Document Name <span class="text-danger">*</span></label><input type="text" id="active-step-doc-name" placeholder="e.g. Cost Sheet, Quotation, Review Summary" required class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"></div><div><label class="block text-xs font-medium text-text-muted mb-1">File <span class="text-danger">*</span></label><div id="active-step-drop-zone" class="border-2 border-dashed border-border rounded-lg p-4 text-center hover:border-primary/50 transition-colors cursor-pointer"><svg class="w-6 h-6 mx-auto text-text-muted mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg><p class="text-xs font-medium">Drag & drop or click to browse</p><p class="text-[10px] text-text-muted mt-0.5">PDF, XLSX, DOCX, STEP, DXF, DWG, ZIP, PNG, JPG, CSV (max 50 MB)</p><input type="file" id="active-step-file-input" class="hidden" accept=".pdf,.xlsx,.xls,.docx,.doc,.step,.stp,.dxf,.dwg,.zip,.rar,.7z,.png,.jpg,.jpeg,.gif,.bmp,.tif,.tiff,.pptx,.csv"></div><p id="active-step-file-selected" class="text-xs text-success mt-1 hidden"></p></div><div><label class="block text-xs font-medium text-text-muted mb-1">Remarks <span class="text-text-muted font-normal">(optional)</span></label><textarea id="active-step-remarks" rows="2" placeholder="Any additional notes..." class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none"></textarea></div><div class="flex items-center gap-2 pt-2"><button type="submit" id="active-step-submit-upload-btn" class="flex-1 px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed" disabled>Upload Document</button><button type="button" id="active-step-cancel-btn" class="px-4 py-2 border border-border text-text-muted rounded-lg text-xs font-medium hover:bg-surface-elevated transition-colors">Cancel</button></div><div id="active-step-upload-error" class="hidden text-xs text-danger mt-1"></div></form></div></div></div><script src="/active-step-ui.js" defer><\/script>`}<!-- Customer Pricing Documents (read-only for customer_pricing after costing stage, hidden in quote_sent — moved to archive) -->${effectiveAccessType === "customer_pricing" && effectiveStatus !== "costing" && ["management_review", "won"].includes(effectiveStatus) && renderTemplate`<div class="bg-surface-card border border-border rounded-xl mb-4 overflow-hidden" id="customer-pricing-docs-section"${addAttribute(rfqId, "data-rfq-id")} data-can-edit="false"><button type="button" id="customer-pricing-toggle" class="w-full px-4 py-3 flex items-center justify-between hover:bg-surface-elevated/50 transition-colors"><div class="flex items-center gap-2"><svg id="customer-pricing-chevron" class="w-4 h-4 text-text-muted transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg><svg class="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg><span class="text-sm font-semibold text-text-primary">Customer Pricing</span></div><div class="flex items-center gap-3"><span id="customer-pricing-header-stats" class="text-[11px] text-text-muted"></span><span id="customer-pricing-header-badge" class="hidden px-2 py-0.5 rounded-full text-[10px] font-semibold"></span></div></button><div id="customer-pricing-collapsed-summary" class="hidden px-4 pb-3 border-t border-border/50"><div class="flex items-center gap-4 pt-2 text-[11px]"><span id="customer-pricing-cs-status" class="flex items-center gap-1"></span><span id="customer-pricing-cs-docs" class="text-text-muted"></span></div></div><div id="customer-pricing-expanded" class="hidden border-t border-border"><div id="customer-pricing-doc-list" class=""><div class="flex items-center justify-center py-6"><svg class="w-5 h-5 animate-spin text-text-muted" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg><span class="ml-2 text-sm text-text-muted">Loading...</span></div></div></div></div><script src="/customer-pricing-ui.js" defer><\/script>`}${(["management_review"].includes(effectiveStatus) || isCurrentStepOwner && workflowCurrentScreenKey === "management_approval") && renderTemplate`<div class="bg-surface-card border border-border rounded-xl mb-4 overflow-hidden" id="management-review-docs-section"${addAttribute(rfqId, "data-rfq-id")}${addAttribute((userAccessType === "management" || userAccessType === "admin") && effectiveStatus === "management_review" ? "true" : "false", "data-can-edit")}${addAttribute(effectiveStatus, "data-rfq-status")}${addAttribute(effectiveStatus, "data-effective-status")}><button type="button" id="management-review-toggle" class="w-full px-4 py-3 flex items-center justify-between hover:bg-surface-elevated/50 transition-colors"><div class="flex items-center gap-2"><svg id="management-review-chevron" class="w-4 h-4 text-text-muted transition-transform" style="transform: rotate(90deg)" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg><svg class="w-4 h-4 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path></svg><span class="text-sm font-semibold text-text-primary">Management Review</span></div><div class="flex items-center gap-3"><span id="management-review-header-stats" class="text-[11px] text-text-muted"></span><span id="management-review-header-badge" class="hidden px-2 py-0.5 rounded-full text-[10px] font-semibold"></span></div></button><div id="management-review-collapsed-summary" class="hidden px-4 pb-3 border-t border-border/50"><div class="flex items-center gap-4 pt-2 text-[11px]"><span id="management-review-cs-status" class="flex items-center gap-1"></span><span id="management-review-cs-docs" class="text-text-muted"></span></div></div><div id="management-review-expanded" class="border-t border-border"><div id="management-review-content" class=""><div class="flex items-center justify-center py-6"><svg class="w-5 h-5 animate-spin text-text-muted" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg><span class="ml-2 text-sm text-text-muted">Loading...</span></div></div></div></div><script src="/management-review-ui.js" defer><\/script>`}${[
		"quote_ready",
		"won",
		"lost"
	].includes(effectiveStatus) && !(effectiveStatus === "quote_ready" && effectiveAccessType === "customer_pricing") && !(isCurrentStepOwner && workflowCurrentScreenKey === "quote_preparation") && renderTemplate`<div class="bg-surface-card border border-border rounded-xl mb-4 overflow-hidden" id="quote-ready-docs-section"${addAttribute(rfqId, "data-rfq-id")}${addAttribute((userAccessType === "customer_pricing" || userAccessType === "admin") && effectiveStatus === "quote_ready" ? "true" : "false", "data-can-edit")}${addAttribute(rfq.status, "data-rfq-status")}><button type="button" id="quote-ready-toggle" class="w-full px-4 py-3 flex items-center justify-between hover:bg-surface-elevated/50 transition-colors"><div class="flex items-center gap-2"><svg id="quote-ready-chevron" class="w-4 h-4 text-text-muted transition-transform" style="transform: rotate(90deg)" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg><svg class="w-4 h-4 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg><span class="text-sm font-semibold text-text-primary">Quote Ready</span></div><div class="flex items-center gap-3"><span id="quote-ready-header-stats" class="text-[11px] text-text-muted"></span><span id="quote-ready-header-badge" class="hidden px-2 py-0.5 rounded-full text-[10px] font-semibold"></span></div></button><div id="quote-ready-collapsed-summary" class="hidden px-4 pb-3 border-t border-border/50"><div class="flex items-center gap-4 pt-2 text-[11px]"><span id="quote-ready-cs-status" class="flex items-center gap-1"></span></div></div><div id="quote-ready-expanded" class="border-t border-border"><div id="quote-ready-content"><div class="flex items-center justify-center py-6"><svg class="w-5 h-5 animate-spin text-text-muted" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg><span class="ml-2 text-sm text-text-muted">Loading...</span></div></div></div><!-- Upload Modal --><div id="qr-upload-modal" class="hidden fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"><div class="bg-surface-card border border-border rounded-xl w-full max-w-md shadow-2xl"><div class="p-4 border-b border-border flex items-center justify-between"><h4 class="text-sm font-semibold" id="qr-modal-title">Upload Document</h4><button type="button" id="qr-modal-close" class="p-1.5 hover:bg-surface-elevated rounded-lg transition-colors text-text-muted"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button></div><form id="qr-upload-form" class="p-4 space-y-3"><input type="hidden" id="qr-doc-id"><div><label class="block text-xs font-medium text-text-muted mb-1">Document Name <span class="text-danger">*</span></label><input type="text" id="qr-doc-name" placeholder="e.g. Final Customer Quote, Revised Commercial Offer" required class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"></div><div><label class="block text-xs font-medium text-text-muted mb-1">File <span class="text-danger">*</span></label><div id="qr-drop-zone" class="border-2 border-dashed border-border rounded-lg p-4 text-center hover:border-primary/50 transition-colors cursor-pointer"><svg class="w-6 h-6 mx-auto text-text-muted mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg><p class="text-xs font-medium">Drag & drop or click to browse</p><p class="text-[10px] text-text-muted mt-0.5">PDF, XLSX, DOCX, STEP, DXF, DWG, ZIP, PNG, JPG, CSV (max 50 MB)</p><input type="file" id="qr-file-input" class="hidden" accept=".pdf,.xlsx,.xls,.docx,.doc,.step,.stp,.dxf,.dwg,.zip,.rar,.7z,.png,.jpg,.jpeg,.gif,.bmp,.tif,.tiff,.pptx,.csv"></div><p id="qr-file-selected" class="text-xs text-success mt-1 hidden"></p></div><div><label class="block text-xs font-medium text-text-muted mb-1">Remarks <span class="text-text-muted font-normal">(optional)</span></label><textarea id="qr-remarks" rows="2" placeholder="Any additional notes..." class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none"></textarea></div><div class="flex items-center gap-2 pt-2"><button type="submit" id="qr-submit-upload-btn" class="flex-1 px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed" disabled>Upload Document</button><button type="button" id="qr-cancel-btn" class="px-4 py-2 border border-border text-text-muted rounded-lg text-xs font-medium hover:bg-surface-elevated transition-colors">Cancel</button></div><div id="qr-upload-error" class="hidden text-xs text-danger mt-1"></div></form></div></div></div><script src="/quote-ready-ui.js" defer><\/script>`}<!-- Workflow Progress (Dynamic with actual departments) --><div class="bg-surface-card border border-border rounded-xl p-3 mb-4"><h2 class="text-xs font-semibold uppercase text-text-muted mb-2">Workflow Progress</h2><!-- Sequential stages with parallel department block --><div class="space-y-0.5">${dynamicWorkflowSteps.length > 0 ? (() => {
		const seqGroups = [];
		const seqSet = /* @__PURE__ */ new Set();
		for (const step of dynamicWorkflowSteps) if (!seqSet.has(step.sequence)) {
			seqSet.add(step.sequence);
			const stepsAtSeq = dynamicWorkflowSteps.filter((s) => s.sequence === step.sequence);
			seqGroups.push({
				sequence: step.sequence,
				steps: stepsAtSeq,
				isParallel: stepsAtSeq[0].is_parallel === 1
			});
		}
		const normalizedStatus = rfq.status?.toLowerCase().replace(/\s+/g, "_") || "";
		let currentSeq = -1;
		if (workflowCurrentSequence !== null && workflowCurrentSequence > 0) currentSeq = workflowCurrentSequence;
		else if (currentSeq === -1) {
			const legacyMap = {
				"new": 1,
				"rfq_received": 1,
				"reviewing": 2,
				"rfq_preparation": 2,
				"parallel_review": dynamicWorkflowSteps.find((s) => s.is_parallel === 1)?.sequence || 3,
				"department_reviews": dynamicWorkflowSteps.find((s) => s.is_parallel === 1)?.sequence || 3
			};
			const parallelSeqs = dynamicWorkflowSteps.filter((s) => s.is_parallel === 1).map((s) => s.sequence);
			const maxParallelSeq = parallelSeqs.length > 0 ? Math.max(...parallelSeqs) : 2;
			const seqAfterParallel = dynamicWorkflowSteps.filter((s) => s.is_parallel === 0 && s.sequence > maxParallelSeq);
			legacyMap["consolidation"] = seqAfterParallel[0]?.sequence || maxParallelSeq + 1;
			legacyMap["development_consolidation"] = legacyMap["consolidation"];
			legacyMap["costing"] = seqAfterParallel[1]?.sequence || seqAfterParallel[0]?.sequence || maxParallelSeq + 2;
			legacyMap["pricing_review"] = legacyMap["costing"];
			legacyMap["management_review"] = seqAfterParallel[2]?.sequence || seqAfterParallel[seqAfterParallel.length - 1]?.sequence || maxParallelSeq + 3;
			legacyMap["quote_ready"] = seqAfterParallel[3]?.sequence || seqAfterParallel[seqAfterParallel.length - 1]?.sequence || maxParallelSeq + 4;
			legacyMap["quote_sent"] = seqAfterParallel[4]?.sequence || Math.max(...dynamicWorkflowSteps.map((s) => s.sequence));
			legacyMap["quote_submitted"] = legacyMap["quote_sent"];
			currentSeq = legacyMap[normalizedStatus] || -1;
		}
		const isTerminal = [
			"won",
			"lost",
			"cancelled",
			"completed"
		].includes(normalizedStatus);
		const getGroupStatus = (seq) => {
			if (isTerminal) return "done";
			if (currentSeq === -1) return "pending";
			if (seq < currentSeq) return "done";
			if (seq === currentSeq) return "current";
			return "pending";
		};
		return renderTemplate`<div>${seqGroups.map((group) => {
			const st = getGroupStatus(group.sequence);
			if (group.isParallel) return renderTemplate`<div${addAttribute(["ml-2 border-l-2 pl-3 py-1 my-0.5", st === "current" ? "border-primary bg-primary/5 rounded-r-lg" : st === "done" ? "border-green-500" : "border-border"], "class:list")}><div class="flex items-center justify-between"><span${addAttribute(["text-xs font-medium", st === "current" ? "text-primary" : st === "done" ? "text-green-400" : "text-text-muted"], "class:list")}>Parallel Reviews ${st === "current" && "← Current"}</span>${deptTotal > 0 && renderTemplate`<span class="text-[10px] text-text-muted">${deptCompleted}/${deptTotal}</span>`}</div>${deptTasks.length > 0 ? deptTasks.map((t) => renderTemplate`<div class="flex items-center gap-1.5 py-0.5 text-[11px]"><span${addAttribute([t.status === "completed" ? "text-green-400" : t.status === "in_progress" ? "text-primary" : "text-text-muted"], "class:list")}>${t.status === "completed" ? "✓" : t.status === "in_progress" ? "●" : "○"}</span><span${addAttribute(["flex-1", t.status === "completed" ? "text-green-400" : t.status === "in_progress" ? "text-text" : "text-text-muted"], "class:list")}>${t.department_name}</span></div>`) : renderTemplate`<div>${group.steps.map((step) => renderTemplate`<div class="flex items-center gap-1.5 py-0.5 text-[11px]"><span${addAttribute([st === "done" ? "text-green-400" : "text-text-muted"], "class:list")}>${st === "done" ? "✓" : "○"}</span><span${addAttribute(["flex-1", st === "done" ? "text-green-400" : "text-text-muted"], "class:list")}>${step.department_name}</span></div>`)}</div>`}</div>`;
			else {
				const step = group.steps[0];
				return renderTemplate`<div class="flex items-center gap-2 py-1"><div${addAttribute(["w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-bold shrink-0", st === "done" ? "bg-green-500 text-white" : st === "current" ? "bg-primary text-white ring-2 ring-primary/30" : "bg-surface border border-border text-text-muted"], "class:list")}>${st === "done" ? "✓" : st === "current" ? "●" : ""}</div><span${addAttribute(["text-xs flex-1", st === "current" ? "text-primary font-medium" : st === "done" ? "text-green-400" : "text-text-muted"], "class:list")}>${step.department_name}${st === "current" && " ← Current"}</span></div>`;
			}
		})}${isTerminal && renderTemplate`<div class="flex items-center gap-2 py-1"><div${addAttribute(["w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-bold shrink-0", normalizedStatus === "won" ? "bg-green-500 text-white" : normalizedStatus === "lost" ? "bg-red-500 text-white" : "bg-gray-500 text-white"], "class:list")}>${normalizedStatus === "won" ? "✓" : normalizedStatus === "lost" ? "✗" : "—"}</div><span${addAttribute(["text-xs font-medium", normalizedStatus === "won" ? "text-green-400" : normalizedStatus === "lost" ? "text-danger" : "text-text-muted"], "class:list")}>${normalizedStatus === "won" ? "Won" : normalizedStatus === "lost" ? "Lost" : normalizedStatus === "cancelled" ? "Cancelled" : "Completed"}</span></div>`}</div>`;
	})() : (() => {
		const stageOrder = [
			"new",
			"reviewing",
			"parallel_review",
			"consolidation",
			"costing",
			"management_review",
			"quote_ready",
			"quote_sent",
			"won"
		];
		const currentIdx = stageOrder.indexOf(rfq.status);
		const seqStages = [{
			key: "new",
			label: OWNER_MAP["new"] || "Business Development",
			owner: OWNER_MAP["new"] || "Business Development"
		}, {
			key: "reviewing",
			label: OWNER_MAP["reviewing"] || "Product Development",
			owner: OWNER_MAP["reviewing"] || "Product Development"
		}];
		const postParallel = [
			{
				key: "consolidation",
				label: (OWNER_MAP["reviewing"] || "PD") + " Consolidation",
				owner: OWNER_MAP["consolidation"] || "Product Development"
			},
			{
				key: "costing",
				label: OWNER_MAP["costing"] || "Customer Pricing",
				owner: OWNER_MAP["costing"] || "Customer Pricing"
			},
			{
				key: "management_review",
				label: (OWNER_MAP["management_review"] || "Management") + " Review",
				owner: OWNER_MAP["management_review"] || "Management"
			},
			{
				key: "quote_ready",
				label: "Quote Ready",
				owner: OWNER_MAP["quote_ready"] || "Customer Pricing"
			},
			{
				key: "quote_sent",
				label: "Quote Submitted",
				owner: OWNER_MAP["quote_sent"] || "Customer Pricing"
			},
			{
				key: "won",
				label: rfq.status === "lost" ? "Lost" : "Won",
				owner: OWNER_MAP["won"] || "Business Development"
			}
		];
		const getStatus = (key) => {
			const idx = stageOrder.indexOf(key);
			if (rfq.status === "won" || idx < currentIdx) return "done";
			if (rfq.status === "lost" && key === "won") return "lost";
			if (idx === currentIdx) return "current";
			return "pending";
		};
		const renderStage = (s) => {
			const st = getStatus(s.key);
			return renderTemplate`<div><div class="flex items-center gap-2 py-1"><div${addAttribute(["w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-bold shrink-0", st === "done" ? "bg-green-500 text-white" : st === "current" ? "bg-primary text-white ring-2 ring-primary/30" : st === "lost" ? "bg-red-500 text-white" : "bg-surface border border-border text-text-muted"], "class:list")}>${st === "done" ? "✓" : st === "current" ? "●" : st === "lost" ? "✗" : ""}</div><span${addAttribute(["text-xs flex-1", st === "current" ? "text-primary font-medium" : st === "done" ? "text-green-400" : "text-text-muted"], "class:list")}>${s.label}${st === "current" && " ← Current"}</span></div></div>`;
		};
		return renderTemplate`<div>${seqStages.map((s) => renderStage(s))}<div${addAttribute(["ml-2 border-l-2 pl-3 py-1 my-0.5", getStatus("parallel_review") === "current" ? "border-primary bg-primary/5 rounded-r-lg" : getStatus("parallel_review") === "done" ? "border-green-500" : "border-border"], "class:list")}><div class="flex items-center justify-between"><span${addAttribute(["text-xs font-medium", getStatus("parallel_review") === "current" ? "text-primary" : getStatus("parallel_review") === "done" ? "text-green-400" : "text-text-muted"], "class:list")}>Parallel Reviews ${getStatus("parallel_review") === "current" && "← Current"}</span>${deptTotal > 0 && renderTemplate`<span class="text-[10px] text-text-muted">${deptCompleted}/${deptTotal}</span>`}</div>${deptTasks.length > 0 ? deptTasks.map((t) => renderTemplate`<div class="flex items-center gap-1.5 py-0.5 text-[11px]"><span${addAttribute([t.status === "completed" ? "text-green-400" : t.status === "in_progress" ? "text-primary" : "text-text-muted"], "class:list")}>${t.status === "completed" ? "✓" : t.status === "in_progress" ? "●" : "○"}</span><span${addAttribute(["flex-1", t.status === "completed" ? "text-green-400" : t.status === "in_progress" ? "text-text" : "text-text-muted"], "class:list")}>${t.department_name}</span></div>`) : parallelReviews.length > 0 ? parallelReviews.map((r) => {
			return renderTemplate`<div class="flex items-center gap-1.5 py-0.5 text-[11px]"><span${addAttribute([r.status === "completed" ? "text-green-400" : "text-text-muted"], "class:list")}>${r.status === "completed" ? "✓" : "○"}</span><span${addAttribute(["flex-1", r.status === "completed" ? "text-green-400" : "text-text-muted"], "class:list")}>${deptLabelsMap[r.review_type] || r.review_type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}</span></div>`;
		}) : renderTemplate`<p class="text-[10px] text-text-muted italic">No departments assigned yet</p>`}</div>${postParallel.map((s) => renderStage(s))}</div>`;
	})()}</div></div>${showReminderActions && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4 mb-4"><h2 class="text-xs font-semibold uppercase text-text-muted mb-3">Communication</h2><div class="flex flex-wrap gap-2 mb-3"><button type="button" id="btn-send-reminder" class="px-3 py-1.5 text-xs font-medium bg-primary/10 text-primary border border-primary/20 rounded-lg hover:bg-primary/20 transition-colors inline-flex items-center gap-1.5"><svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"></path></svg>Send Reminder</button>${userCanEscalateManager && renderTemplate`<button type="button" id="btn-escalate-manager" class="px-3 py-1.5 text-xs font-medium bg-warning/10 text-warning border border-warning/20 rounded-lg hover:bg-warning/20 transition-colors inline-flex items-center gap-1.5"><svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"></path></svg>Escalate to Manager</button>`}${userCanEscalateMgmt && renderTemplate`<button type="button" id="btn-escalate-management" class="px-3 py-1.5 text-xs font-medium bg-danger/10 text-danger border border-danger/20 rounded-lg hover:bg-danger/20 transition-colors inline-flex items-center gap-1.5"><svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z"></path></svg>Escalate to Management</button>`}</div><div id="communication-history" class="hidden"><h3 class="text-[11px] font-semibold uppercase text-text-muted mb-2 mt-1">Recent History</h3><div id="comm-history-list" class="space-y-2 max-h-[200px] overflow-y-auto text-[11px]"></div></div></div>`}${showReminderActions && reminderHistory.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-3 mb-4"><h2 class="text-xs font-semibold uppercase text-text-muted mb-2">Reminder History</h2><div class="space-y-2 max-h-[200px] overflow-y-auto">${reminderHistory.slice(0, 10).map((entry) => {
		const ts = /* @__PURE__ */ new Date(entry.created_at + "Z");
		return renderTemplate`<div class="flex gap-2 text-[11px] border-b border-border pb-2 last:border-0"><div class="flex flex-col items-center"><div${addAttribute(["w-1.5 h-1.5 rounded-full shrink-0 mt-1.5", entry.reminder_type === "escalation" ? "bg-danger" : "bg-primary"], "class:list")}></div><div class="w-px h-full bg-border mt-1"></div></div><div class="flex-1 min-w-0"><p class="text-text font-medium">${entry.reminder_type === "escalation" ? "⚡ Escalated" : "📧 Reminder Sent"}</p><p class="text-text-muted text-[10px] mt-0.5">By ${entry.sent_by_name || "Unknown"} · ${ts.toLocaleDateString("en-IN", {
			day: "2-digit",
			month: "short",
			timeZone: "Asia/Kolkata"
		})} ${ts.toLocaleTimeString("en-IN", {
			hour: "2-digit",
			minute: "2-digit",
			timeZone: "Asia/Kolkata"
		})}</p>${entry.reminder_type === "escalation" && entry.escalation_targets && renderTemplate`<p class="text-[10px] text-text-muted mt-0.5">To: ${JSON.parse(entry.escalation_targets).map((t) => t === "backup_user" ? "Backup User" : t === "department_manager" ? "Dept Manager" : "Program Manager").join(", ")}</p>`}</div></div>`;
	})}</div></div>`}<!-- Quote-Ready Management Roll-up (B5 — deterministic decision surface) -->${quoteReady && deptTasks.length > 0 && renderTemplate`<div${addAttribute(["border rounded-xl mb-4 p-4", quoteReady.ready ? "bg-green-500/5 border-green-500/30" : "bg-yellow-500/5 border-yellow-500/30"], "class:list")}><div class="flex items-center justify-between mb-3"><h2 class="text-sm font-semibold flex items-center gap-2"><span${addAttribute(["w-2.5 h-2.5 rounded-full", quoteReady.ready ? "bg-green-500" : "bg-yellow-500"], "class:list")}></span>Quote Readiness</h2><span${addAttribute(["px-2 py-0.5 rounded-full text-[11px] font-semibold", quoteReady.ready ? "bg-green-500/15 text-green-400" : "bg-yellow-500/15 text-yellow-400"], "class:list")}>${quoteReady.ready ? "READY FOR QUOTATION" : "NOT READY"}</span></div>${quoteReady.ready ? renderTemplate`<ul class="space-y-1 text-xs text-text-muted">${quoteReady.confirmations.map((c) => renderTemplate`<li class="flex items-center gap-2"><span class="text-green-400">✓</span><span>${c}</span></li>`)}</ul>` : renderTemplate`<div><p class="text-[11px] text-text-muted mb-2">Blocking reasons — resolve before quoting:</p><ul class="space-y-1 text-xs">${quoteReady.reasons.map((r) => renderTemplate`<li class="flex items-start gap-2"><span class="text-yellow-400 mt-0.5">•</span><span>${r}</span></li>`)}</ul></div>`}<p class="mt-3 text-[10px] text-text-muted">Informational readiness roll-up. It does not change the quotation approval workflow.</p></div>`}<!-- Readiness / Risk Summary (B4 — informational only) -->${deptTasks.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl mb-4 p-4"><div class="flex items-center justify-between mb-3"><h2 class="text-sm font-semibold flex items-center gap-2"><span${addAttribute(["w-2 h-2 rounded-full", readinessSummary.hasOpenFindingIssues ? "bg-yellow-500" : "bg-green-500"], "class:list")}></span>Readiness / Risk</h2><span class="text-xs text-text-muted">${readinessSummary.completedReviews} / ${readinessSummary.totalReviews} reviews complete · ${readinessSummary.recordedFindings} findings recorded</span></div><div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"><div class="p-2.5 bg-surface-elevated rounded-lg"><span class="text-text-muted block mb-1">Completed Reviews</span><span class="font-semibold text-sm">${readinessSummary.completedReviews} / ${readinessSummary.totalReviews}</span></div><div class="p-2.5 bg-surface-elevated rounded-lg"><span class="text-text-muted block mb-1">High Risk Departments</span>${readinessSummary.highRiskDepts.length > 0 ? renderTemplate`<span class="font-semibold text-sm text-red-400">${readinessSummary.highRiskDepts.join(", ")}</span>` : renderTemplate`<span class="font-semibold text-sm text-green-400">None</span>`}</div><div class="p-2.5 bg-surface-elevated rounded-lg"><span class="text-text-muted block mb-1">Conditional / No Feasibility</span>${readinessSummary.conditionalOrNoFeasibilityDepts.length > 0 ? renderTemplate`<span class="font-semibold text-sm text-yellow-400">${readinessSummary.conditionalOrNoFeasibilityDepts.map((d) => `${d.name} (${d.feasibility})`).join(", ")}</span>` : renderTemplate`<span class="font-semibold text-sm text-green-400">None</span>`}</div></div><p${addAttribute(["mt-3 text-[11px]", readinessSummary.hasOpenFindingIssues ? "text-yellow-400" : "text-text-muted"], "class:list")}>${readinessSummary.hasOpenFindingIssues ? "⚠ Open finding-related issues present — review high-risk / non-feasible departments before proceeding." : "No open finding-related risk or feasibility issues recorded so far."}</p></div>`}<!-- Department Status Matrix -->${(deptTasks.length > 0 || parallelReviews.length > 0) && renderTemplate`<div class="bg-surface-card border border-border rounded-xl mb-4 overflow-x-auto"><div class="p-4 border-b border-border flex items-center justify-between"><h2 class="text-sm font-semibold">Department Status Matrix</h2>${deptTotal > 0 && renderTemplate`<span class="text-xs text-text-muted">${deptCompleted} / ${deptTotal} Complete (${deptProgress}%)</span>`}</div><table class="w-full text-xs"><thead><tr class="border-b border-border text-left text-text-muted"><th class="px-4 py-2 font-medium">Department</th><th class="px-4 py-2 font-medium">Assigned</th><th class="px-4 py-2 font-medium">Target</th><th class="px-4 py-2 font-medium">Completed</th><th class="px-4 py-2 font-medium">Remaining</th><th class="px-4 py-2 font-medium">Delay</th><th class="px-4 py-2 font-medium">Status</th><th class="px-4 py-2 font-medium">Feasibility</th><th class="px-4 py-2 font-medium">Risk</th><th class="px-4 py-2 font-medium">Finding</th><th class="px-4 py-2 font-medium">Owner</th></tr></thead><tbody class="divide-y divide-border">${deptTasks.length > 0 ? deptTasks.map((t) => {
		const aDate = t.assigned_date ? t.assigned_date.slice(0, 10) : "";
		const tDate = t.target_date ? t.target_date.slice(0, 10) : "";
		const cDate = t.actual_completion_date ? t.actual_completion_date.slice(0, 10) : "";
		const remaining = t.status !== "completed" && tDate ? Math.floor(((/* @__PURE__ */ new Date(tDate + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(todayDate + "T00:00:00Z")).getTime()) / 864e5) : null;
		const delay = t.status !== "completed" && tDate && tDate < todayDate ? Math.floor(((/* @__PURE__ */ new Date(todayDate + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(tDate + "T00:00:00Z")).getTime()) / 864e5) : 0;
		return renderTemplate`<tr class="hover:bg-surface/50"><td class="px-4 py-2 font-medium flex items-center gap-2"><span${addAttribute(["w-2 h-2 rounded-full shrink-0", t.status === "completed" ? "bg-green-500" : delay > 0 ? "bg-red-500" : remaining === null || remaining > 2 ? "bg-green-500" : "bg-yellow-500"], "class:list")}></span>${t.department_name}</td><td class="px-4 py-2 text-text-muted">${aDate ? (/* @__PURE__ */ new Date(aDate + "T00:00:00Z")).toLocaleDateString("en-IN", {
			day: "2-digit",
			month: "short"
		}) : "—"}</td><td class="px-4 py-2 text-text-muted">${tDate ? (/* @__PURE__ */ new Date(tDate + "T00:00:00Z")).toLocaleDateString("en-IN", {
			day: "2-digit",
			month: "short"
		}) : "—"}</td><td class="px-4 py-2 text-text-muted">${cDate ? (/* @__PURE__ */ new Date(cDate + "T00:00:00Z")).toLocaleDateString("en-IN", {
			day: "2-digit",
			month: "short"
		}) : "—"}</td><td${addAttribute(["px-4 py-2 font-medium", t.status === "completed" ? "text-green-400" : remaining !== null && remaining < 1 ? "text-danger" : remaining !== null && remaining < 3 ? "text-warning" : "text-text-muted"], "class:list")}>${t.status === "completed" ? "Done" : remaining !== null ? remaining > 0 ? `${remaining} Days` : "Due" : "—"}</td><td${addAttribute(["px-4 py-2 font-medium", delay > 0 ? "text-danger" : "text-text-muted"], "class:list")}>${delay > 0 ? `${delay} Days` : "0"}</td><td class="px-4 py-2"><span${addAttribute(["capitalize font-medium", t.status === "completed" ? "text-green-400" : t.status === "in_progress" ? "text-blue-400" : t.status === "assigned" ? "text-indigo-400" : "text-yellow-400"], "class:list")}>${t.status.replace("_", " ")}</span></td><td class="px-4 py-2">${t.feasibility ? renderTemplate`<span${addAttribute(["px-1.5 py-0.5 rounded text-[10px] font-semibold capitalize", t.feasibility === "yes" ? "bg-green-500/15 text-green-400" : t.feasibility === "conditional" ? "bg-yellow-500/15 text-yellow-400" : "bg-red-500/15 text-red-400"], "class:list")}>${t.feasibility}</span>` : renderTemplate`<span class="text-text-muted">—</span>`}</td><td class="px-4 py-2">${t.risk_level ? renderTemplate`<span${addAttribute(["px-1.5 py-0.5 rounded text-[10px] font-semibold capitalize", t.risk_level === "low" ? "bg-green-500/15 text-green-400" : t.risk_level === "medium" ? "bg-yellow-500/15 text-yellow-400" : "bg-red-500/15 text-red-400"], "class:list")}>${t.risk_level}</span>` : renderTemplate`<span class="text-text-muted">—</span>`}</td><td class="px-4 py-2 text-text-muted max-w-[240px]">${(t.tooling_required || t.lead_time_risk || t.sourcing_cost_risk) && renderTemplate`<div class="flex flex-wrap gap-1 mb-0.5">${t.tooling_required && renderTemplate`<span class="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-primary/15 text-primary capitalize" title="Tooling Required">Tooling: ${t.tooling_required}</span>`}${t.lead_time_risk && renderTemplate`<span${addAttribute(["px-1.5 py-0.5 rounded text-[9px] font-semibold capitalize", t.lead_time_risk === "low" ? "bg-green-500/15 text-green-400" : t.lead_time_risk === "medium" ? "bg-yellow-500/15 text-yellow-400" : "bg-red-500/15 text-red-400"], "class:list")} title="Lead Time Risk">Lead: ${t.lead_time_risk}</span>`}${t.sourcing_cost_risk && renderTemplate`<span${addAttribute(["px-1.5 py-0.5 rounded text-[9px] font-semibold capitalize", t.sourcing_cost_risk === "low" ? "bg-green-500/15 text-green-400" : t.sourcing_cost_risk === "medium" ? "bg-yellow-500/15 text-yellow-400" : "bg-red-500/15 text-red-400"], "class:list")} title="Sourcing Cost Risk">Cost: ${t.sourcing_cost_risk}</span>`}</div>`}${t.recommendation ? renderTemplate`<span class="block truncate"${addAttribute(t.recommendation, "title")}>${t.recommendation}</span>` : !(t.tooling_required || t.lead_time_risk || t.sourcing_cost_risk) ? renderTemplate`<span>—</span>` : null}</td><td class="px-4 py-2 text-text-muted">${t.assigned_user_name || "—"}</td></tr>`;
	}) : parallelReviews.map((r) => {
		return renderTemplate`<tr class="hover:bg-surface/50"><td class="px-4 py-2 font-medium flex items-center gap-2"><span${addAttribute(["w-2 h-2 rounded-full shrink-0", r.status === "completed" ? "bg-green-500" : "bg-yellow-500"], "class:list")}></span>${deptLabelsMap[r.review_type] || r.review_type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}</td><td class="px-4 py-2 text-text-muted">${r.created_at ? new Date(r.created_at).toLocaleDateString("en-IN", {
			day: "2-digit",
			month: "short"
		}) : "—"}</td><td class="px-4 py-2 text-text-muted">—</td><td class="px-4 py-2 text-text-muted">${r.completed_at ? new Date(r.completed_at).toLocaleDateString("en-IN", {
			day: "2-digit",
			month: "short"
		}) : "—"}</td><td class="px-4 py-2 text-text-muted">—</td><td class="px-4 py-2 text-text-muted">0</td><td class="px-4 py-2"><span${addAttribute(["capitalize font-medium", r.status === "completed" ? "text-green-400" : "text-blue-400"], "class:list")}>${r.status.replace("_", " ")}</span></td><td class="px-4 py-2 text-text-muted">—</td><td class="px-4 py-2 text-text-muted">—</td><td class="px-4 py-2 text-text-muted">—</td><td class="px-4 py-2 text-text-muted">${r.reviewer_name || "—"}</td></tr>`;
	})}</tbody></table></div>`}<!-- Current Bottleneck -->${bottleneck && bottleneck.overdue_days > 0 && renderTemplate`<div class="bg-red-500/5 border border-red-500/30 rounded-xl p-4 mb-4"><div class="flex items-center gap-2 mb-3"><span class="w-3 h-3 rounded-full bg-red-500 animate-pulse"></span><h3 class="text-sm font-bold text-danger uppercase">Current Bottleneck</h3></div><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 text-xs"><div><span class="text-text-muted block">Department</span><span class="font-bold text-sm">${bottleneck.department_name}</span></div><div><span class="text-text-muted block">Owner</span><span class="font-medium">${bottleneck.assigned_user_name || "—"}</span></div><div><span class="text-text-muted block">Target Date</span><span class="font-medium">${bottleneck.target_date ? (/* @__PURE__ */ new Date(bottleneck.target_date.slice(0, 10) + "T00:00:00Z")).toLocaleDateString("en-IN", {
		day: "2-digit",
		month: "short",
		year: "numeric"
	}) : "—"}</span></div><div><span class="text-text-muted block">Days Overdue</span><span class="font-bold text-danger text-sm">${bottleneck.overdue_days}</span></div><div><span class="text-text-muted block">Impact</span><span class="font-medium text-warning">Product Development Consolidation blocked</span></div></div></div>`}<!-- Activity Timeline (hidden in quote_sent — replaced by quote-submitted-ui.js timeline) -->${activityLog.length > 0 && effectiveStatus !== "quote_sent" && renderTemplate`<div class="bg-surface-card border border-border rounded-xl mb-4"><div class="p-4 border-b border-border"><h2 class="text-sm font-semibold">RFQ Timeline</h2></div><div class="p-4 space-y-3 max-h-[400px] overflow-y-auto">${activityLog.slice(0, 20).map((a) => {
		const ts = a.created_at || a.performed_at;
		const date = ts ? new Date(ts.includes("Z") || ts.includes("+") ? ts : ts + "Z") : null;
		return renderTemplate`<div class="flex gap-3"><div class="flex flex-col items-center"><div class="w-2 h-2 rounded-full bg-primary mt-1.5"></div><div class="w-0.5 flex-1 bg-border"></div></div><div class="pb-3"><p class="text-xs">${a.description || a.action_type || "Activity"}</p><p class="text-[11px] text-text-muted mt-0.5">${a.user_name || "System"}${date && ` · ${date.toLocaleDateString("en-IN", {
			day: "2-digit",
			month: "short",
			timeZone: "Asia/Kolkata"
		})} ${date.toLocaleTimeString("en-IN", {
			hour: "2-digit",
			minute: "2-digit",
			hour12: true,
			timeZone: "Asia/Kolkata"
		})}`}</p></div></div>`;
	})}</div></div>`}<!-- Parallel Reviews Panel -->${parallelReviews.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl mb-4"><div class="p-4 border-b border-border flex items-center justify-between"><h2 class="heading-2-workspace">Parallel Reviews</h2><span class="text-xs px-2 py-0.5 bg-purple-500/10 text-purple-400 rounded-full">${parallelReviews.filter((r) => r.status === "completed").length}/${parallelReviews.length} Complete</span></div><div class="grid sm:grid-cols-2 gap-3 p-4">${parallelReviews.map((review) => {
		return renderTemplate`<div class="border border-border rounded-lg p-3"><div class="flex items-center justify-between mb-2"><span class="text-sm font-medium">${deptLabelsMap[review.review_type] || review.review_type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}</span><span${addAttribute(["text-[11px] px-2 py-0.5 rounded-full font-medium capitalize", {
			pending: "bg-gray-500/10 text-gray-400",
			in_progress: "bg-blue-500/10 text-blue-400",
			completed: "bg-success/10 text-success",
			rejected: "bg-danger/10 text-danger"
		}[review.status] || "bg-gray-500/10 text-gray-400"], "class:list")}>${review.status.replace("_", " ")}</span></div><p class="text-xs text-text-muted">${review.reviewer_name ? `Assigned: ${review.reviewer_name}` : "Unassigned"}</p>${review.remarks && renderTemplate`<p class="text-xs text-text-muted mt-1 italic">${review.remarks}</p>`}${review.completed_at && renderTemplate`<p class="text-xs text-success mt-1">Completed ${new Date(review.completed_at).toLocaleDateString("en-IN")}</p>`}</div>`;
	})}</div></div>`}<!-- Revision History -->${revisions.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl mb-4"><div class="p-4 border-b border-border"><h2 class="heading-2-workspace">Revision History</h2></div><div class="divide-y divide-border">${revisions.map((rev) => renderTemplate`<div class="p-3 px-4 flex items-center justify-between"><div><span class="text-sm font-medium">Rev. ${rev.revision_number}</span><span class="text-xs text-text-muted ml-2">by ${rev.changed_by_name || "Unknown"}</span><p class="text-xs text-text-muted mt-0.5">${rev.change_reason}</p></div><span class="text-xs text-text-muted">${new Date(rev.created_at).toLocaleDateString("en-IN")}</span></div>`)}</div></div>`}<!-- Notes & Updates Timeline (hidden in quote_sent — replaced by quote-submitted-ui.js) -->${effectiveStatus !== "quote_sent" && renderTemplate`<div class="bg-surface-card border border-border rounded-xl"><div class="p-4 border-b border-border flex items-center justify-between"><h2 class="heading-2-workspace">Notes & Updates</h2></div><div class="p-4 space-y-4"><!-- Add Note Form --><form method="POST" class="pb-4 border-b border-border"><input type="hidden" name="action" value="add_note"><textarea name="content" rows="2" required placeholder="Add a note..." class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none mb-2"></textarea><button type="submit" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors">Add Note</button></form><!-- Notes Timeline -->${rfqNotes.results.length === 0 ? renderTemplate`<p class="text-sm text-text-muted py-2">No notes yet.</p>` : renderTemplate`<div class="space-y-3">${rfqNotes.results.map((n) => renderTemplate`<div class="group p-3 bg-surface-elevated rounded-lg relative"${addAttribute(n.id, "data-note-id")}><div class="note-view"><p class="text-sm whitespace-pre-wrap pr-16">${n.content}</p><div class="flex items-center justify-between mt-2"><p class="text-xs text-text-muted">${user.name} · ${(/* @__PURE__ */ new Date(n.created_at + "Z")).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} ${(/* @__PURE__ */ new Date(n.created_at + "Z")).toLocaleTimeString("en-IN", {
		hour: "2-digit",
		minute: "2-digit",
		timeZone: "Asia/Kolkata"
	})}${n.updated_at !== n.created_at && renderTemplate`<span class="italic"> (edited)</span>`}</p><div class="hidden group-hover:flex gap-1"><button type="button" class="note-edit-btn text-xs text-primary hover:underline">Edit</button><form method="POST" class="inline" onsubmit="return confirm('Delete this note?')"><input type="hidden" name="action" value="delete_note"><input type="hidden" name="note_id"${addAttribute(n.id, "value")}><button type="submit" class="text-xs text-danger hover:underline ml-2">Delete</button></form></div></div></div><form method="POST" class="note-edit-form hidden"><input type="hidden" name="action" value="edit_note"><input type="hidden" name="note_id"${addAttribute(n.id, "value")}><textarea name="content" rows="2" class="w-full px-3 py-2 bg-surface-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary transition-colors resize-none mb-2">${n.content}</textarea><div class="flex gap-2"><button type="submit" class="px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium">Save</button><button type="button" class="note-cancel-btn px-3 py-1.5 border border-border rounded-lg text-xs text-text-muted">Cancel</button></div></form></div>`)}</div>`}</div></div>`}<!-- RFQ Closure (Won/Lost) — Business Development Commercial Follow-up --><!-- Visibility: BD=full, Admin=full, Management=read-only, all other departments=hidden -->${(effectiveStatus === "quote_sent" || rfq.status === "completed") && [
		"business_development",
		"admin",
		"management"
	].includes(resolveAccessType(user)) && renderTemplate`<div id="quote-submitted-docs-section"${addAttribute(rfqId, "data-rfq-id")}${addAttribute(String(resolveAccessType(user) === "business_development" || resolveAccessType(user) === "admin"), "data-can-upload")}${addAttribute(resolveAccessType(user) === "management" ? "read_only" : "full", "data-access-level")}${addAttribute(rfq.rfq_number, "data-rfq-number")}${addAttribute(rfq.company_name || "", "data-customer-name")}${addAttribute(rfq.project_name || "", "data-project-name")}${addAttribute(rfq.part_name || "", "data-part-name")}${addAttribute(rfq.status, "data-rfq-status")}${addAttribute(rfq.total_quote_value || rfq.estimated_value || "", "data-quote-value")}${addAttribute(rfq.currency_code || "INR", "data-currency")}${addAttribute(rfq.quote_submitted_at || "", "data-quote-submitted-at")}${addAttribute(rfq.win_probability || "", "data-win-probability")}${addAttribute(rfq.expected_award_date || "", "data-expected-award-date")}${addAttribute(currentOwner || "", "data-current-owner")}${addAttribute(user.name || user.email, "data-user-name")}${addAttribute(resolveAccessType(user), "data-user-dept")}><!-- Entire UI rendered by quote-submitted-ui.js --><div class="flex items-center justify-center py-12"><svg class="w-5 h-5 animate-spin text-text-muted" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg><span class="ml-2 text-sm text-text-muted">Loading RFQ Closure...</span></div></div><script src="/quote-submitted-ui.js" defer><\/script>`}<!-- Complete RFQ Archive — Visible to ALL departments when status is quote_sent --><!-- Read-only: view, preview, download only. No upload/edit/delete. -->${effectiveStatus === "quote_sent" && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden" id="rfq-archive-section"${addAttribute(rfqId, "data-rfq-id")} data-can-upload="false"><div class="px-4 py-3 flex items-center justify-between border-b border-border"><div class="flex items-center gap-2"><svg class="w-4 h-4 text-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"></path></svg><span class="text-sm font-semibold text-text-primary">Complete RFQ Archive</span><span class="px-2 py-0.5 rounded-full text-[10px] font-medium bg-surface-elevated text-text-muted">🔒 Read-Only</span></div></div><div id="rfq-archive-content"><div class="flex items-center justify-center py-6"><svg class="w-5 h-5 animate-spin text-text-muted" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg><span class="ml-2 text-sm text-text-muted">Loading archive...</span></div></div></div><script src="/rfq-archive-readonly.js" defer><\/script>`}<!-- RFQ Documents (shown for all statuses except quote_sent) -->${effectiveStatus !== "quote_sent" && renderTemplate`<div id="rfq-documents-section"${addAttribute(rfqId, "data-rfq-id")}${addAttribute(user.id, "data-user-id")}${addAttribute(userAccessType, "data-access-type")}><!-- Section Header with Download All --><div class="flex items-center justify-between mb-4"><h2 class="heading-2-workspace">RFQ Documents</h2><button type="button" id="download-all-btn" class="px-3 py-1.5 bg-surface-elevated hover:bg-surface-card border border-border text-text-primary rounded-lg text-xs font-medium transition-colors inline-flex items-center gap-1.5" title="Download all documents as ZIP"><svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"></path></svg>Download All</button></div><!-- Customer Documents Card --><div class="bg-surface-card border border-border rounded-xl mb-4"><div class="p-4 border-b border-border flex items-center justify-between"><h3 class="text-sm font-semibold text-text-primary">Customer Documents</h3>${["business_development", "admin"].includes(userAccessType) && renderTemplate`<button type="button" id="doc-upload-toggle" class="px-3 py-1.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors inline-flex items-center gap-1.5"><svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg>Upload</button>`}</div><div class="p-4 space-y-4"><!-- Upload Area (BD/Admin only, hidden by default) -->${["business_development", "admin"].includes(userAccessType) && renderTemplate`<div id="doc-upload-area" class="hidden"><div class="mb-3"><label class="block text-xs font-medium text-text-muted mb-1">Category</label><select id="doc-category" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><option value="customer_rfq">Customer RFQ</option><option value="rfq_revision">RFQ Revision</option><option value="2d_drawing">2D Drawing</option><option value="3d_drawing">3D Drawing</option><option value="step_file">STEP File</option><option value="dxf_file">DXF File</option><option value="customer_specification">Customer Specification</option><option value="images">Images</option><option value="other">Other Documents</option></select></div><div id="doc-drop-zone" class="border-2 border-dashed border-border rounded-lg p-6 text-center hover:border-primary/50 transition-colors cursor-pointer"><svg class="w-8 h-8 mx-auto text-text-muted mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg><p class="text-sm font-medium mb-1">Drag & drop files here</p><p class="text-xs text-text-muted mb-2">or click to browse · Multiple files supported</p><p class="text-xs text-text-muted">PDF, XLSX, DOCX, STEP, STP, DXF, DWG, ZIP, PNG, JPG, CSV</p><input type="file" id="doc-file-input" multiple class="hidden" accept=".pdf,.xlsx,.xls,.docx,.doc,.step,.stp,.dxf,.dwg,.zip,.rar,.7z,.png,.jpg,.jpeg,.gif,.bmp,.tif,.tiff,.pptx,.csv"></div><!-- Upload queue --><div id="doc-upload-queue" class="hidden mt-3 space-y-2"></div></div>`}<!-- Customer Documents List --><div id="customer-docs-list"><div class="flex items-center justify-center py-6"><svg class="w-5 h-5 animate-spin text-text-muted" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg><span class="ml-2 text-sm text-text-muted">Loading documents...</span></div></div></div></div><!-- Department Documents Card --><div class="bg-surface-card border border-border rounded-xl"><div class="p-4 border-b border-border"><h3 class="text-sm font-semibold text-text-primary">Documents Sent for Review</h3><p class="text-xs text-text-muted mt-0.5">Documents prepared by Product Development and assigned to departments</p></div><div class="p-4" id="dept-docs-container"><div id="dept-docs-list" class="space-y-3"></div></div></div><!-- Department Produced Documents Card --><div class="bg-surface-card border border-border rounded-xl mt-4" id="dept-produced-card" style="display:none"><div class="p-4 border-b border-border"><h3 class="text-sm font-semibold text-text-primary">Department Documents Produced</h3><p class="text-xs text-text-muted mt-0.5">Documents created by departments during their review</p></div><div class="p-4"><div id="dept-produced-list" class="space-y-3"></div></div></div></div><!-- RFQ Documents Script --><script>(function(){${defineScriptVars({
		rfqId,
		userAccessType,
		userId: user.id
	})}
        (function() {
          const API_BASE = \`/workspace/rfqs/\${rfqId}/documents\`;
          const ALLOWED_EXT = new Set(['pdf','xlsx','xls','docx','doc','step','stp','dxf','dwg','zip','rar','7z','png','jpg','jpeg','gif','bmp','tif','tiff','pptx','csv']);
          const CATEGORY_LABELS = { customer_rfq:'Customer RFQ', rfq_revision:'RFQ Revision', '2d_drawing':'2D Drawing', '3d_drawing':'3D Drawing', step_file:'STEP File', dxf_file:'DXF File', customer_specification:'Customer Specification', images:'Images', other:'Other Documents' };
          const DEPT_ORDER = ['Product Development','Manufacturing Engineering','Tool Engineering','Material','Sourcing','Quality','Customer Pricing','Management'];
          const canUpload = userAccessType === 'business_development' || userAccessType === 'admin';

          // Map access_type to department name for determining delete/replace eligibility
          const ACCESS_TYPE_TO_DEPT = {
            business_development: 'Business Development',
            product_development: 'Product Development',
            manufacturing_engineering: 'Manufacturing Engineering',
            tool_engineering: 'Tool Engineering',
            material: 'Material',
            sourcing: 'Sourcing',
            customer_pricing: 'Customer Pricing',
            management: 'Management',
          };
          const userDeptName = ACCESS_TYPE_TO_DEPT[userAccessType] || '';

          // --- Load documents ---
          async function loadDocuments() {
            try {
              const res = await fetch(API_BASE);
              if (!res.ok) throw new Error('Failed to load documents');
              const data = await res.json();
              renderCustomerDocs(data.customer_documents || []);
              renderDeptDocs(data.department_documents || {});
            } catch (e) {
              document.getElementById('customer-docs-list').innerHTML = '<p class="text-sm text-danger">Failed to load documents.</p>';
            }
          }

          function formatSize(bytes) {
            if (bytes < 1024) return bytes + ' B';
            if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
            return (bytes / 1048576).toFixed(1) + ' MB';
          }

          function formatDate(dt) {
            if (!dt) return '';
            const d = new Date(dt.includes('Z') ? dt : dt + 'Z');
            return d.toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric', timeZone:'Asia/Kolkata' });
          }

          // --- Render Customer Documents ---
          function renderCustomerDocs(docs) {
            const container = document.getElementById('customer-docs-list');
            if (docs.length === 0) {
              container.innerHTML = '<p class="text-sm text-text-muted py-2">No customer documents uploaded yet.</p>';
              return;
            }
            let html = '<div class="overflow-x-auto"><table class="w-full text-sm"><thead><tr class="border-b border-border text-left">';
            html += '<th class="pb-2 pr-3 text-xs font-medium text-text-muted">File Name</th>';
            html += '<th class="pb-2 pr-3 text-xs font-medium text-text-muted">Category</th>';
            html += '<th class="pb-2 pr-3 text-xs font-medium text-text-muted">Ver</th>';
            html += '<th class="pb-2 pr-3 text-xs font-medium text-text-muted">Uploaded By</th>';
            html += '<th class="pb-2 pr-3 text-xs font-medium text-text-muted">Date</th>';
            html += '<th class="pb-2 pr-3 text-xs font-medium text-text-muted">Size</th>';
            html += '<th class="pb-2 text-xs font-medium text-text-muted text-right">Actions</th>';
            html += '</tr></thead><tbody>';
            for (const doc of docs) {
              html += \`<tr class="border-b border-border/50 group hover:bg-surface-elevated/50">\`;
              html += \`<td class="py-2.5 pr-3"><span class="font-medium truncate block max-w-[200px]" title="\${esc(doc.original_name)}">\${esc(doc.original_name)}</span></td>\`;
              html += \`<td class="py-2.5 pr-3 text-text-muted text-xs">\${CATEGORY_LABELS[doc.category] || doc.category}</td>\`;
              html += \`<td class="py-2.5 pr-3 text-text-muted">v\${doc.current_version}</td>\`;
              html += \`<td class="py-2.5 pr-3 text-text-muted text-xs">\${esc(doc.uploader_name || 'Unknown')}</td>\`;
              html += \`<td class="py-2.5 pr-3 text-text-muted text-xs">\${formatDate(doc.created_at)}</td>\`;
              html += \`<td class="py-2.5 pr-3 text-text-muted text-xs">\${formatSize(doc.file_size)}</td>\`;
              html += \`<td class="py-2.5 text-right whitespace-nowrap">\`;
              html += \`<a href="\${API_BASE}/\${doc.id}" target="_blank" class="text-xs text-primary hover:underline mr-2">Preview</a>\`;
              html += \`<a href="\${API_BASE}/\${doc.id}?download=1" class="text-xs text-primary hover:underline mr-2">Download</a>\`;
              // Delete: only the uploading department (BD/admin for customer docs) can delete, and only before lock
              const canDeleteCustomerDoc = !doc.is_locked && (userAccessType === 'business_development' || userAccessType === 'admin');
              if (canDeleteCustomerDoc) {
                html += \`<button onclick="window._deleteDoc('\${doc.id}')" class="text-xs text-danger hover:underline">Delete</button>\`;
              }
              html += \`</td></tr>\`;
            }
            html += '</tbody></table></div>';
            container.innerHTML = html;
          }

          // --- Render Department Documents (split by ownership) ---
          function renderDeptDocs(deptDocs) {
            const sentContainer = document.getElementById('dept-docs-list');
            const producedCard = document.getElementById('dept-produced-card');
            const producedContainer = document.getElementById('dept-produced-list');

            // Separate: handoff docs (sent by PD) vs produced docs (created by dept)
            const sentByPD = {};
            const producedByDept = {};

            // Build dynamic dept list: known order first, then any additional departments from data
            const KNOWN_DEPT_ORDER = ['Product Development','Manufacturing Engineering','Tool Engineering','Material','Sourcing','Quality','Customer Pricing','Management'];
            const allDepts = Object.keys(deptDocs);
            const dynamicDeptOrder = [...KNOWN_DEPT_ORDER.filter(d => allDepts.includes(d)), ...allDepts.filter(d => !KNOWN_DEPT_ORDER.includes(d))];

            for (const dept of dynamicDeptOrder) {
              const docs = deptDocs[dept] || [];
              for (const doc of docs) {
                if (doc.source_type === 'department_handoff') {
                  if (!sentByPD[dept]) sentByPD[dept] = [];
                  sentByPD[dept].push(doc);
                } else {
                  if (!producedByDept[dept]) producedByDept[dept] = [];
                  producedByDept[dept].push(doc);
                }
              }
            }

            // Render "Documents Sent for Review" (PD handoff)
            const sentDepts = dynamicDeptOrder.filter(d => (sentByPD[d] || []).length > 0);
            if (sentDepts.length === 0) {
              sentContainer.innerHTML = '<p class="text-xs text-text-muted py-3 text-center">No documents sent for review yet.</p>';
            } else {
              let html = '';
              for (const dept of sentDepts) {
                const docs = sentByPD[dept];
                html += \`<details class="border border-border/50 rounded-lg overflow-hidden group/dept">\`;
                html += \`<summary class="px-3 py-2.5 bg-surface-elevated flex items-center justify-between cursor-pointer list-none select-none hover:bg-surface-elevated/80 transition-colors">\`;
                html += \`<span class="text-xs font-medium text-text-primary flex items-center gap-2">\`;
                html += \`<svg class="w-3 h-3 text-text-muted transition-transform group-open/dept:rotate-90" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>\`;
                html += \`\${esc(dept)}</span>\`;
                html += \`<span class="text-[10px] text-text-muted">\${docs.length} doc\${docs.length !== 1 ? 's' : ''} · Sent by Product Development</span>\`;
                html += \`</summary>\`;
                html += '<div class="divide-y divide-border/30">';
                for (const doc of docs) {
                  html += \`<div class="px-3 py-2 flex items-center justify-between hover:bg-surface-elevated/30 transition-colors">\`;
                  html += \`<div class="min-w-0 mr-3"><p class="text-xs font-medium truncate">\${esc(doc.document_name || doc.original_name)}</p>\`;
                  html += \`<p class="text-[10px] text-text-muted">Uploaded by: <span class="font-medium">Product Development</span> · Assigned to: <span class="font-medium">\${esc(dept)}</span> · \${formatDate(doc.created_at)}\${doc.remarks ? ' · ' + esc(doc.remarks) : ''}</p></div>\`;
                  html += \`<div class="flex items-center gap-2 shrink-0">\`;
                  html += \`<a href="\${API_BASE}/\${doc.id}" target="_blank" class="text-xs text-primary hover:underline">Preview</a>\`;
                  html += \`<a href="\${API_BASE}/\${doc.id}?download=1" class="text-xs text-primary hover:underline">Download</a>\`;
                  html += \`</div></div>\`;
                }
                html += '</div></details>';
              }
              sentContainer.innerHTML = html;
            }

            // Render "Department Documents Produced"
            const prodDepts = dynamicDeptOrder.filter(d => (producedByDept[d] || []).length > 0);
            if (prodDepts.length === 0) {
              producedCard.style.display = 'none';
            } else {
              producedCard.style.display = '';
              let html = '';
              for (const dept of prodDepts) {
                const docs = producedByDept[dept];
                html += \`<details class="border border-border/50 rounded-lg overflow-hidden group/dept">\`;
                html += \`<summary class="px-3 py-2.5 bg-surface-elevated flex items-center justify-between cursor-pointer list-none select-none hover:bg-surface-elevated/80 transition-colors">\`;
                html += \`<span class="text-xs font-medium text-text-primary flex items-center gap-2">\`;
                html += \`<svg class="w-3 h-3 text-text-muted transition-transform group-open/dept:rotate-90" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>\`;
                html += \`\${esc(dept)} — Documents Produced</span>\`;
                html += \`<span class="text-[10px] text-text-muted">\${docs.length}</span>\`;
                html += \`</summary>\`;
                html += '<div class="divide-y divide-border/30">';
                for (const doc of docs) {
                  html += \`<div class="px-3 py-2 flex items-center justify-between hover:bg-surface-elevated/30 transition-colors">\`;
                  html += \`<div class="min-w-0 mr-3"><p class="text-xs font-medium truncate">\${esc(doc.original_name)}</p>\`;
                  html += \`<p class="text-[10px] text-text-muted">Uploaded by: <span class="font-medium">\${esc(doc.uploader_name || dept)}</span> · \${formatDate(doc.created_at)}</p></div>\`;
                  html += \`<div class="flex items-center gap-2 shrink-0">\`;
                  html += \`<a href="\${API_BASE}/\${doc.id}" target="_blank" class="text-xs text-primary hover:underline">Preview</a>\`;
                  html += \`<a href="\${API_BASE}/\${doc.id}?download=1" class="text-xs text-primary hover:underline">Download</a>\`;
                  // Delete: only the owning department can delete, and only before lock
                  const canDeleteDeptDoc = !doc.is_locked && (userDeptName === dept || userAccessType === 'admin');
                  if (canDeleteDeptDoc) {
                    html += \`<button onclick="window._deleteDoc('\${doc.id}')" class="text-xs text-danger hover:underline">Delete</button>\`;
                  }
                  html += \`</div></div>\`;
                }
                html += '</div></details>';
              }
              producedContainer.innerHTML = html;
            }
          }

          function esc(s) { const d = document.createElement('div'); d.textContent = s || ''; return d.innerHTML; }

          // --- Delete document ---
          window._deleteDoc = async function(docId) {
            if (!confirm('Delete this document? This cannot be undone.')) return;
            try {
              const res = await fetch(API_BASE, { method:'DELETE', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ document_id: docId }) });
              if (!res.ok) { const e = await res.json(); alert(e.error || 'Delete failed'); return; }
              loadDocuments();
            } catch { alert('Delete failed'); }
          };

          // --- Upload logic ---
          if (canUpload) {
            const toggleBtn = document.getElementById('doc-upload-toggle');
            const uploadArea = document.getElementById('doc-upload-area');
            const dropZone = document.getElementById('doc-drop-zone');
            const fileInput = document.getElementById('doc-file-input');
            const uploadQueue = document.getElementById('doc-upload-queue');

            toggleBtn.addEventListener('click', () => uploadArea.classList.toggle('hidden'));
            dropZone.addEventListener('click', () => fileInput.click());
            dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('border-primary','bg-primary/5'); });
            dropZone.addEventListener('dragleave', () => { dropZone.classList.remove('border-primary','bg-primary/5'); });
            dropZone.addEventListener('drop', (e) => {
              e.preventDefault();
              dropZone.classList.remove('border-primary','bg-primary/5');
              if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
            });
            fileInput.addEventListener('change', () => { if (fileInput.files?.length) handleFiles(fileInput.files); fileInput.value = ''; });

            function handleFiles(files) {
              const category = document.getElementById('doc-category').value;
              uploadQueue.classList.remove('hidden');
              for (const file of files) {
                const ext = file.name.split('.').pop()?.toLowerCase() || '';
                if (!ALLOWED_EXT.has(ext)) { addQueueItem(file.name, 'error', \`Unsupported file type: .\${ext}\`); continue; }
                uploadFile(file, category);
              }
            }

            async function uploadFile(file, category) {
              const itemId = addQueueItem(file.name, 'uploading', '');
              const form = new FormData();
              form.append('file', file);
              form.append('category', category);
              form.append('source_type', 'customer');
              try {
                const res = await fetch(API_BASE, { method:'POST', body: form });
                if (!res.ok) { const e = await res.json(); updateQueueItem(itemId, 'error', e.error || 'Upload failed'); return; }
                updateQueueItem(itemId, 'success', 'Uploaded');
                loadDocuments();
              } catch { updateQueueItem(itemId, 'error', 'Network error'); }
            }

            let queueCounter = 0;
            function addQueueItem(name, status, msg) {
              const id = 'uq-' + (++queueCounter);
              const colors = { uploading:'text-text-muted', success:'text-success', error:'text-danger' };
              const icons = { uploading:'<svg class="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg>', success:'<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>', error:'<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>' };
              const el = document.createElement('div');
              el.id = id;
              el.className = 'flex items-center gap-2 p-2 bg-surface-elevated rounded-lg text-xs';
              el.innerHTML = \`<span class="\${colors[status]}">\${icons[status]}</span><span class="truncate flex-1">\${esc(name)}</span><span class="\${colors[status]} shrink-0">\${msg || (status === 'uploading' ? 'Uploading...' : '')}</span>\`;
              uploadQueue.appendChild(el);
              return id;
            }

            function updateQueueItem(id, status, msg) {
              const el = document.getElementById(id);
              if (!el) return;
              const colors = { uploading:'text-text-muted', success:'text-success', error:'text-danger' };
              const icons = { uploading:'...', success:'<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>', error:'<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>' };
              el.innerHTML = \`<span class="\${colors[status]}">\${icons[status]}</span><span class="truncate flex-1">\${el.querySelector('.flex-1')?.textContent || ''}</span><span class="\${colors[status]} shrink-0">\${msg}</span>\`;
              if (status !== 'uploading') setTimeout(() => el.remove(), 5000);
              if (!uploadQueue.children.length) uploadQueue.classList.add('hidden');
            }
          }

          // --- Download All ---
          document.getElementById('download-all-btn').addEventListener('click', () => {
            window.location.href = \`\${API_BASE}/download-all\`;
          });

          // --- Init ---
          loadDocuments();
        })();
        })();<\/script>`}</div><!-- Sidebar --><div class="space-y-6"><!-- Customer Info (Compact) --><div class="bg-surface-card border border-border rounded-xl p-4 overflow-hidden"><h2 class="text-xs font-semibold uppercase text-text-muted mb-2">Customer</h2>${rfq.company_name ? renderTemplate`<div class="text-sm space-y-0.5 min-w-0"><p class="font-medium break-words">${rfq.company_name}</p>${rfq.contact_person && renderTemplate`<p class="text-text-muted text-xs break-words">${rfq.contact_person}</p>`}${rfq.customer_email && renderTemplate`<p class="text-text-muted text-xs break-words">${rfq.customer_email}</p>`}</div>` : renderTemplate`<p class="text-xs text-text-muted">No customer linked.</p>`}</div><!-- Activity Trail (Limited to 5 most recent) --><div class="bg-surface-card border border-border rounded-xl p-4" id="sidebar-activity-trail"><h2 class="text-xs font-semibold uppercase text-text-muted mb-2">Activity Trail</h2>${rfqActivity.results.length === 0 ? renderTemplate`<p class="text-xs text-text-muted">No activity yet.</p>` : renderTemplate`<div><div class="space-y-2">${rfqActivity.results.slice(0, 5).map((a) => renderTemplate`<div class="flex gap-2 text-xs"><div class="flex flex-col items-center"><div${addAttribute(["w-1.5 h-1.5 rounded-full shrink-0 mt-1.5", a.type === "field_changed" ? "bg-warning" : a.type === "note_added" ? "bg-cyan-400" : a.type === "attachment_uploaded" || a.type === "attachment_deleted" ? "bg-purple-400" : "bg-primary"], "class:list")}></div><div class="w-px h-full bg-border mt-1"></div></div><div class="pb-2"><p class="text-text leading-relaxed text-[11px]">${a.description}</p><p class="text-text-muted text-[10px] mt-0.5">${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} ${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleTimeString("en-IN", {
		hour: "2-digit",
		minute: "2-digit",
		timeZone: "Asia/Kolkata"
	})}</p></div></div>`)}</div>${rfqActivity.results.length > 5 && renderTemplate`<button type="button" id="btn-view-full-timeline" class="mt-3 w-full px-3 py-2 bg-surface-elevated hover:bg-surface-card border border-border text-text-muted rounded-lg text-xs font-medium transition-colors text-center">View Full Timeline (${rfqActivity.results.length} entries)</button>`}</div>`}</div><!-- Full Timeline Modal --><div id="timeline-modal" class="hidden fixed inset-0 z-[100] flex items-center justify-center p-4"><div class="absolute inset-0 bg-black/60 backdrop-blur-sm" id="timeline-modal-backdrop"></div><div class="relative bg-surface-card border border-border rounded-2xl w-full max-w-lg max-h-[80vh] overflow-hidden shadow-2xl flex flex-col"><div class="flex items-center justify-between p-4 border-b border-border shrink-0"><h2 class="text-sm font-semibold">Full Activity Timeline</h2><button type="button" id="btn-close-timeline-modal" class="p-1.5 hover:bg-surface-elevated rounded-lg transition-colors text-text-muted hover:text-text"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button></div><div class="p-4 overflow-y-auto"><div class="space-y-3">${rfqActivity.results.map((a) => renderTemplate`<div class="flex gap-3 text-xs"><div class="flex flex-col items-center"><div${addAttribute(["w-2 h-2 rounded-full shrink-0 mt-1", a.type === "field_changed" ? "bg-warning" : a.type === "note_added" ? "bg-cyan-400" : a.type === "attachment_uploaded" || a.type === "attachment_deleted" ? "bg-purple-400" : "bg-primary"], "class:list")}></div><div class="w-px h-full bg-border mt-1"></div></div><div class="pb-3"><p class="text-text leading-relaxed">${a.description}</p><p class="text-text-muted mt-0.5">${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} ${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleTimeString("en-IN", {
		hour: "2-digit",
		minute: "2-digit",
		timeZone: "Asia/Kolkata"
	})}</p></div></div>`)}</div></div></div></div></div></div></div>${showReminderActions && renderTemplate`<div id="composer-modal" class="hidden fixed inset-0 z-[100] flex items-center justify-center p-4"${addAttribute(rfq.id, "data-rfq-id")}><div class="absolute inset-0 bg-black/60 backdrop-blur-sm" id="composer-modal-backdrop"></div><div class="relative bg-surface-card border border-border rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl max-h-[90vh] flex flex-col"><div class="flex items-center justify-between p-4 border-b border-border shrink-0"><h2 id="composer-title" class="text-sm font-semibold">Send Reminder</h2><button type="button" id="btn-composer-close" class="p-1.5 hover:bg-surface-elevated rounded-lg transition-colors text-text-muted hover:text-text"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button></div><div class="p-4 space-y-3 overflow-y-auto flex-1"><div id="composer-warning" class="hidden text-xs text-warning bg-warning/10 border border-warning/30 rounded-lg p-2"></div><div><label class="text-xs text-text-muted block mb-1.5">TO</label><div id="composer-to-chips" class="flex flex-wrap gap-1.5 min-h-[32px] p-1.5 bg-surface-elevated border border-border rounded-lg"></div><button type="button" id="btn-add-to" class="mt-1.5 text-[11px] text-primary hover:text-primary-hover font-medium inline-flex items-center gap-1"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg>Add Recipient</button></div><div><label class="text-xs text-text-muted block mb-1.5">CC</label><div id="composer-cc-chips" class="flex flex-wrap gap-1.5 min-h-[32px] p-1.5 bg-surface-elevated border border-border rounded-lg"></div><button type="button" id="btn-add-cc" class="mt-1.5 text-[11px] text-primary hover:text-primary-hover font-medium inline-flex items-center gap-1"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg>Add Recipient</button></div><div><label class="text-xs text-text-muted block mb-1">Subject</label><input type="text" id="composer-subject" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"></div><div><label class="text-xs text-text-muted block mb-1">Message</label><textarea id="composer-message" rows="6" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none"></textarea></div><div id="composer-error" class="hidden text-xs text-danger bg-danger/10 border border-danger/30 rounded-lg p-2"></div><div id="composer-success" class="hidden text-xs text-success bg-success/10 border border-success/30 rounded-lg p-2">✓ Sent successfully.</div></div><div class="flex justify-end gap-2 p-4 border-t border-border shrink-0"><button type="button" id="btn-composer-cancel" class="px-4 py-2 border border-border text-text-muted rounded-lg text-xs font-medium hover:bg-surface-elevated transition-colors">Cancel</button><button type="button" id="btn-composer-send" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors">Send</button></div></div></div>`}${showReminderActions && renderTemplate`<div id="recipient-picker-modal" class="hidden fixed inset-0 z-[110] flex items-center justify-center p-4"><div class="absolute inset-0 bg-black/40" id="recipient-picker-backdrop"></div><div class="relative bg-surface-card border border-border rounded-2xl w-full max-w-md overflow-hidden shadow-2xl max-h-[80vh] flex flex-col"><div class="flex items-center justify-between p-3 border-b border-border shrink-0"><h3 id="recipient-picker-title" class="text-xs font-semibold">Add Recipient</h3><button type="button" id="btn-picker-close" class="p-1 hover:bg-surface-elevated rounded-lg transition-colors text-text-muted hover:text-text"><svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button></div><div class="overflow-y-auto flex-1 p-3 space-y-3"><div id="picker-participants-section"><h4 class="text-[11px] font-semibold uppercase text-text-muted mb-2">RFQ / Workflow Participants</h4><div id="picker-participants-list" class="space-y-1"><p class="text-[11px] text-text-muted italic">Loading...</p></div></div><div class="border-t border-border"></div><div id="picker-company-section"><h4 class="text-[11px] font-semibold uppercase text-text-muted mb-2">Other Company Users</h4><input type="text" id="picker-company-search" placeholder="Search name, department or email..." class="w-full px-2.5 py-1.5 bg-surface-elevated border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors mb-2"><div id="picker-company-results" class="space-y-1 max-h-[150px] overflow-y-auto"></div></div><div class="border-t border-border"></div><div id="picker-manual-section"><h4 class="text-[11px] font-semibold uppercase text-text-muted mb-2">External / Manual</h4><div class="flex gap-2"><input type="email" id="picker-manual-email" placeholder="Enter email address" class="flex-1 px-2.5 py-1.5 bg-surface-elevated border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><button type="button" id="btn-picker-add-manual" class="px-3 py-1.5 bg-primary/10 text-primary border border-primary/20 rounded-lg text-xs font-medium hover:bg-primary/20 transition-colors whitespace-nowrap">+ Add</button></div></div></div></div></div>`}${showReminderActions && renderTemplate`<script>(function(){${defineScriptVars({ rfqId: rfq.id })}
      window.__rfqCommData = { rfqId: rfqId };
    })();<\/script>`}${showReminderActions && renderTemplate`<script src="/js/rfq-communication-composer.js" defer><\/script>`}<script src="/commercial-quotation-ui.js" defer><\/script><script>(function(){${defineScriptVars({
		isWonLost,
		isQuoteSent,
		rfqReceivedDate,
		costingBlocked,
		rfqId: rfq.id,
		showReminderActions,
		currentStageOwnerEmail,
		currentStageOwnerId,
		currentStageDeptCode,
		rfqNumber: rfq.rfq_number,
		userCanEscalate,
		userCanEscalateManager,
		userCanEscalateMgmt
	})}
    // Auto-scroll to costing dashboard when redirected from list
    if (costingBlocked) {
      setTimeout(() => {
        const el = document.getElementById('costing-dashboard');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 200);
    }

    // RFQ Full Details Modal
    const rfqModal = document.getElementById('rfq-full-details-modal');
    const btnViewFull = document.getElementById('btn-view-full-rfq');
    const btnCloseRfqModal = document.getElementById('btn-close-rfq-modal');
    const rfqModalBackdrop = document.getElementById('rfq-modal-backdrop');

    function openRfqModal() { rfqModal?.classList.remove('hidden'); document.body.style.overflow = 'hidden'; }
    function closeRfqModal() { rfqModal?.classList.add('hidden'); document.body.style.overflow = ''; }

    btnViewFull?.addEventListener('click', openRfqModal);
    btnCloseRfqModal?.addEventListener('click', closeRfqModal);
    rfqModalBackdrop?.addEventListener('click', closeRfqModal);

    // Timeline Modal
    const timelineModal = document.getElementById('timeline-modal');
    const btnViewTimeline = document.getElementById('btn-view-full-timeline');
    const btnCloseTimeline = document.getElementById('btn-close-timeline-modal');
    const timelineBackdrop = document.getElementById('timeline-modal-backdrop');

    function openTimelineModal() { timelineModal?.classList.remove('hidden'); document.body.style.overflow = 'hidden'; }
    function closeTimelineModal() { timelineModal?.classList.add('hidden'); document.body.style.overflow = ''; }

    btnViewTimeline?.addEventListener('click', openTimelineModal);
    btnCloseTimeline?.addEventListener('click', closeTimelineModal);
    timelineBackdrop?.addEventListener('click', closeTimelineModal);

    // Close modals on Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!rfqModal?.classList.contains('hidden')) closeRfqModal();
        if (!timelineModal?.classList.contains('hidden')) closeTimelineModal();
      }
    });


    // Edit Mode Toggle
    const viewDetails = document.getElementById('view-details');
    const editForm = document.getElementById('edit-form');
    const viewActions = document.getElementById('view-actions');
    const editActions = document.getElementById('edit-actions');
    const btnEdit = document.getElementById('btn-edit');
    const btnCancel = document.getElementById('btn-cancel');
    const quoteBanner = document.getElementById('quote-sent-banner');

    let isDirty = false;

    function enterEditMode() {
      viewDetails?.classList.add('hidden');
      editForm?.classList.remove('hidden');
      viewActions?.classList.add('hidden');
      editActions?.classList.remove('hidden');
      if (isQuoteSent && quoteBanner) quoteBanner.classList.remove('hidden');
      isDirty = false;
    }

    function exitEditMode() {
      viewDetails?.classList.remove('hidden');
      editForm?.classList.add('hidden');
      viewActions?.classList.remove('hidden');
      editActions?.classList.add('hidden');
      if (quoteBanner) quoteBanner.classList.add('hidden');
      isDirty = false;
    }

    btnEdit?.addEventListener('click', enterEditMode);
    btnCancel?.addEventListener('click', () => {
      if (isDirty && !confirm('You have unsaved changes. Discard?')) return;
      exitEditMode();
    });

    // Track form changes for unsaved protection
    editForm?.addEventListener('input', () => { isDirty = true; });
    editForm?.addEventListener('change', () => { isDirty = true; });

    // Unsaved changes protection
    window.addEventListener('beforeunload', (e) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
      }
    });

    // Clear dirty flag on form submit
    editForm?.addEventListener('submit', () => { isDirty = false; });

    // Resubmit to Management after send-back
    const btnResubmitMgmt = document.getElementById('btn-resubmit-to-mgmt');
    if (btnResubmitMgmt) {
      btnResubmitMgmt.addEventListener('click', async () => {
        if (!confirm('Resubmit this RFQ to Management Review? This will send it directly for management approval.')) return;
        btnResubmitMgmt.disabled = true;
        btnResubmitMgmt.textContent = 'Resubmitting...';
        try {
          const res = await fetch(window.location.pathname + 'workflow', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'resubmit_to_mgmt' }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed');
          btnResubmitMgmt.textContent = '✓ Resubmitted';
          setTimeout(() => window.location.reload(), 1000);
        } catch (e) {
          alert(e.message || 'Failed to resubmit');
          btnResubmitMgmt.disabled = false;
          btnResubmitMgmt.textContent = '↑ Resubmit to Management Review';
        }
      });
    }

    // Notes edit/cancel
    document.querySelectorAll('.note-edit-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const container = btn.closest('[data-note-id]');
        container?.querySelector('.note-view')?.classList.add('hidden');
        container?.querySelector('.note-edit-form')?.classList.remove('hidden');
      });
    });
    document.querySelectorAll('.note-cancel-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const container = btn.closest('[data-note-id]');
        container?.querySelector('.note-view')?.classList.remove('hidden');
        container?.querySelector('.note-edit-form')?.classList.add('hidden');
      });
    });

    // Commercial section Edit/Cancel toggle
    const btnEditCommercial = document.getElementById('btn-edit-commercial');
    const btnCancelCommercial = document.getElementById('btn-cancel-commercial');
    const commercialSummary = document.getElementById('commercial-summary');
    const commercialEditForm = document.getElementById('commercial-edit-form');

    btnEditCommercial?.addEventListener('click', () => {
      commercialSummary?.classList.add('hidden');
      commercialEditForm?.classList.remove('hidden');
    });
    btnCancelCommercial?.addEventListener('click', () => {
      commercialEditForm?.classList.add('hidden');
      commercialSummary?.classList.remove('hidden');
    });

    // Commercial QP section Edit/Cancel toggle
    const btnEditCommercialQP = document.getElementById('btn-edit-commercial-qp');
    const btnCancelCommercialQP = document.getElementById('btn-cancel-commercial-qp');
    const commercialSummaryQP = document.getElementById('commercial-summary-qp');
    const commercialEditFormQP = document.getElementById('commercial-edit-form-qp');

    btnEditCommercialQP?.addEventListener('click', () => {
      commercialSummaryQP?.classList.add('hidden');
      commercialEditFormQP?.classList.remove('hidden');
    });
    btnCancelCommercialQP?.addEventListener('click', () => {
      commercialEditFormQP?.classList.add('hidden');
      commercialSummaryQP?.classList.remove('hidden');
    });

    // ============================================================
    // CLIENT-SIDE DATE VALIDATION: Commercial Quote Preparation
    // Prevents form submission if dates are chronologically impossible.
    // Server-side validation is the authoritative check — this is UX only.
    // ============================================================
    function validateCommercialDatesClient(form) {
      const submissionInput = form.querySelector('input[name="customer_submission_date"]');
      const awardInput = form.querySelector('input[name="expected_award_date"]');
      const submissionDate = submissionInput?.value || '';
      const awardDate = awardInput?.value || '';
      const errors = [];

      // Clear previous error styling
      [submissionInput, awardInput].forEach(el => {
        if (el) { el.classList.remove('border-danger'); el.classList.add('border-border'); }
      });
      // Remove any previous error messages
      form.querySelectorAll('.date-validation-error').forEach(el => el.remove());

      // Rule 1: Customer Submission Date >= RFQ Received Date
      if (submissionDate && rfqReceivedDate && submissionDate < rfqReceivedDate) {
        errors.push({ input: submissionInput, message: 'Customer Submission Date cannot be before RFQ Received Date.' });
      }

      // Rule 2: Expected Award Date >= Customer Submission Date
      if (awardDate && submissionDate && awardDate < submissionDate) {
        errors.push({ input: awardInput, message: 'Expected Award Date cannot be before Customer Submission Date.' });
      }

      // Rule 3: Expected Award Date >= RFQ Received Date
      if (awardDate && rfqReceivedDate && awardDate < rfqReceivedDate) {
        errors.push({ input: awardInput, message: 'Expected Award Date cannot be before RFQ Received Date.' });
      }

      if (errors.length > 0) {
        errors.forEach(({ input, message }) => {
          if (input) {
            input.classList.remove('border-border');
            input.classList.add('border-danger');
            const errEl = document.createElement('p');
            errEl.className = 'date-validation-error text-xs text-danger mt-1';
            errEl.textContent = message;
            input.parentElement?.appendChild(errEl);
          }
        });
        return false;
      }
      return true;
    }

    // Attach validation to all forms that submit update_commercial
    document.querySelectorAll('form').forEach(form => {
      const actionInput = form.querySelector('input[name="action"][value="update_commercial"]');
      if (actionInput) {
        form.addEventListener('submit', (e) => {
          if (!validateCommercialDatesClient(form)) {
            e.preventDefault();
          }
        });

        // Also validate on change for real-time feedback
        const submissionInput = form.querySelector('input[name="customer_submission_date"]');
        const awardInput = form.querySelector('input[name="expected_award_date"]');
        [submissionInput, awardInput].forEach(input => {
          input?.addEventListener('change', () => validateCommercialDatesClient(form));
        });
      }
    });
    // ============================================================

    // Auto-dismiss save toast
    const toast = document.getElementById('save-toast');
    if (toast) {
      setTimeout(() => { toast.style.opacity = '0'; toast.style.transition = 'opacity 0.3s'; }, 3000);
      setTimeout(() => toast.remove(), 3300);
      // Clean URL
      history.replaceState(null, '', window.location.pathname);
    }

    // Loading state on save
    const btnSave = document.getElementById('btn-save');
    editForm?.addEventListener('submit', (e) => {
      // Timeline validation
      const dueInput = document.getElementById('edit_due_date');
      const errDue = document.getElementById('err_edit_due_date');
      let valid = true;

      if (errDue) { errDue.textContent = ''; errDue.classList.add('hidden'); dueInput?.classList.remove('border-danger'); dueInput?.classList.add('border-border'); }

      const dueVal = dueInput?.value || '';

      if (rfqReceivedDate) {
        if (dueVal && dueVal < rfqReceivedDate) {
          errDue.textContent = 'Due Date cannot be before RFQ Received Date.'; errDue.classList.remove('hidden'); dueInput.classList.add('border-danger'); dueInput.classList.remove('border-border'); valid = false;
        }
      }

      if (!valid) { e.preventDefault(); return; }

      if (btnSave) {
        btnSave.textContent = 'Saving...';
        btnSave.setAttribute('disabled', 'true');
        btnSave.classList.add('opacity-60');
      }
    });

    // ============================================================
    // COMMUNICATION COMPOSER — Data initialization done via inline script above
    // ============================================================
  })();<\/script>${renderScript($$result, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/index.astro?astro&type=script&index=0&lang.ts")}` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/index.astro";
var $$url = "/workspace/rfqs/[id]/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/index@_@astro
var page = () => _id__exports;
//#endregion
export { page };
