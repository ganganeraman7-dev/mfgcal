globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as renderScript } from "./script_DzCPLj4K.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_0OIamtv0.mjs";
import { n as getClientIp, r as logAudit } from "./audit_BpYC0cKo.mjs";
import { n as generateRfqNumber } from "./rfq-pipeline_CGcsoR_6.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/rfqs/new.astro
var new_exports = /* @__PURE__ */ __exportAll({
	default: () => $$New,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$New = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$New;
	let pageError = "";
	let user = {};
	let customers = { results: [] };
	let projects = { results: [] };
	let error = "";
	let errors = {};
	let defaultCurrency = "INR";
	const currencySymbols = {
		INR: "₹",
		USD: "$",
		EUR: "€",
		GBP: "£",
		AED: "د.إ",
		SAR: "﷼",
		AUD: "A$",
		CAD: "C$",
		JPY: "¥"
	};
	const urlProjectId = new URL(Astro.request.url).searchParams.get("project_id") || "";
	try {
		user = Astro.locals.user || {};
		const canFn = Astro.locals.can;
		if (!user?.id || !canFn) return Astro.redirect("/workspace/login/");
		if (!canFn("rfqs", "create")) return Astro.redirect("/workspace/403/");
		const db = env.DB;
		(env.BREVO_API_KEY || "").trim();
		if (!db) error = "Database connection unavailable";
		try {
			if (db) customers = await db.prepare("SELECT id, company_name FROM customers WHERE company_id = ? AND health_status = 'active' ORDER BY company_name").bind(user.company_id).all();
		} catch {
			try {
				if (db) customers = await db.prepare("SELECT id, company_name FROM customers WHERE user_id = ? ORDER BY company_name").bind(user.id).all();
			} catch {}
		}
		try {
			if (db) projects = await db.prepare("SELECT id, project_name, customer_id, company_id FROM projects WHERE company_id = ? AND status NOT IN ('archived','cancelled') ORDER BY project_name").bind(user.company_id).all();
		} catch {
			try {
				if (db) projects = await db.prepare("SELECT id, project_name, customer_id, company_id FROM projects WHERE company_id = ? ORDER BY project_name").bind(user.company_id).all();
			} catch {}
		}
		try {
			if (db) (await db.prepare("SELECT id, department_name, default_sla_days FROM departments WHERE company_id = ? AND is_active = 1 ORDER BY sort_order, department_name").bind(user.company_id).all()).results;
		} catch {}
		try {
			if (db) (await db.prepare("SELECT id, name, manufacturing_process FROM workflow_templates WHERE company_id = ? AND is_active = 1 ORDER BY is_default DESC, name").bind(user.company_id).all()).results;
		} catch {}
		try {
			if (db) defaultCurrency = (await db.prepare("SELECT default_currency FROM user_settings WHERE user_id = ?").bind(user.id).first())?.default_currency || "INR";
		} catch {}
		currencySymbols[defaultCurrency];
		if (Astro.request.method === "POST") try {
			const form = await Astro.request.formData();
			const isDraft = form.get("action") === "draft";
			const customer_id = form.get("customer_id")?.toString() || null;
			const customer_rfq_number = form.get("customer_rfq_number")?.toString().trim() || null;
			const internal_rfq_reference = form.get("internal_rfq_reference")?.toString().trim() || null;
			const customer_location = form.get("customer_location")?.toString().trim() || null;
			const customer_drawing_number = form.get("customer_drawing_number")?.toString().trim() || null;
			const customer_part_number = form.get("customer_part_number")?.toString().trim() || null;
			const industry = form.get("industry")?.toString().trim() || null;
			const rfq_type = form.get("rfq_type")?.toString() || "single_part";
			const manufacturing_process = form.get("manufacturing_process")?.toString() || "press_parts";
			const rfq_source = form.get("rfq_source")?.toString() || null;
			const project_id = form.get("project_id")?.toString() || null;
			const part_name = form.get("part_name")?.toString().trim() || null;
			const quantity = parseInt(form.get("quantity")?.toString() || "0") || null;
			const quantity_unit = form.get("quantity_unit")?.toString() || "pieces";
			const priority = form.get("priority")?.toString() || "medium";
			const status = form.get("status")?.toString() || "new";
			const currency_code = form.get("currency_code")?.toString() || "INR";
			const material = rfq_type === "single_part" ? form.get("material")?.toString().trim() || null : null;
			const thickness = rfq_type === "single_part" ? parseFloat(form.get("thickness")?.toString() || "0") || null : null;
			const product_category = form.get("product_category")?.toString().trim() || null;
			const product_number = form.get("product_number")?.toString().trim() || null;
			const rfq_received_date = form.get("rfq_received_date")?.toString() || null;
			const quote_submission_due_date = form.get("quote_submission_due_date")?.toString() || null;
			const customer_decision_date = form.get("customer_decision_date")?.toString() || null;
			const sop_date = form.get("sop_date")?.toString() || null;
			const drawing_2d_available = form.get("drawing_2d_available") ? 1 : 0;
			const drawing_3d_available = form.get("drawing_3d_available") ? 1 : 0;
			const step_file_available = form.get("step_file_available") ? 1 : 0;
			const dxf_file_available = form.get("dxf_file_available") ? 1 : 0;
			const notes = form.get("notes")?.toString().trim() || null;
			if (!isDraft) {
				if (!project_id) errors.project_id = "Project is required. Every RFQ must belong to a Project.";
				if (!customer_id) errors.customer_id = "Customer is required";
			}
			if (project_id && customer_id) {
				const proj = projects.results.find((p) => p.id === project_id);
				if (proj?.customer_id && proj.customer_id !== customer_id) errors.customer_id = "Customer does not match the selected project";
			}
			if (rfq_received_date) {
				if (quote_submission_due_date && quote_submission_due_date < rfq_received_date) errors.quote_submission_due_date = "Quote Submission Due Date cannot be before RFQ Received Date.";
			}
			if (quote_submission_due_date && customer_decision_date && customer_decision_date < quote_submission_due_date) errors.customer_decision_date = "Customer Decision Date cannot be earlier than Quote Submission Due Date.";
			if (customer_decision_date && sop_date && sop_date < customer_decision_date) errors.sop_date = "SOP Date cannot be earlier than Customer Decision Date.";
			if (!isDraft) {
				if (form.getAll("timeline_dept_id[]").length === 0) errors.timeline_template_id = "Department planning is required. Please select a Project with team mapping configured and set a Target Quote Submission Date.";
			}
			if (Object.keys(errors).length === 0) {
				const id = crypto.randomUUID();
				const is_draft = isDraft ? 1 : 0;
				const generatedRfqNumber = await generateRfqNumber(db, user.company_id);
				const finalStatus = isDraft ? "new" : status === "new" ? "reviewing" : status;
				const autoAssignedToPd = !isDraft && status === "new" && finalStatus === "reviewing";
				try {
					await db.prepare(`INSERT INTO rfqs (id, user_id, company_id, project_id, customer_id, rfq_number, customer_rfq_number, internal_rfq_reference, rfq_type, manufacturing_process, rfq_source, part_name, quantity, quantity_unit, priority, status, currency_code, material, thickness, notes, is_draft, customer_location, product_category, product_number, rfq_received_date, quote_submission_due_date, customer_decision_date, sop_date, drawing_2d_available, drawing_3d_available, step_file_available, dxf_file_available, customer_drawing_number, customer_part_number, industry) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, user.id, user.company_id, project_id, customer_id, generatedRfqNumber, customer_rfq_number, internal_rfq_reference, rfq_type, manufacturing_process, rfq_source, part_name, quantity, quantity_unit, priority, finalStatus, currency_code, material, thickness, notes, is_draft, customer_location, product_category, product_number, rfq_received_date, quote_submission_due_date, customer_decision_date, sop_date, drawing_2d_available, drawing_3d_available, step_file_available, dxf_file_available, customer_drawing_number, customer_part_number, industry).run();
				} catch (_) {
					await db.prepare(`INSERT INTO rfqs (id, user_id, company_id, project_id, customer_id, rfq_number, customer_rfq_number, internal_rfq_reference, rfq_type, rfq_source, part_name, quantity, quantity_unit, priority, status, currency_code, material, thickness, notes, is_draft, customer_location, product_category, product_number, rfq_received_date, quote_submission_due_date, customer_decision_date, sop_date, drawing_2d_available, drawing_3d_available, step_file_available, dxf_file_available, customer_drawing_number, customer_part_number, industry) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, user.id, user.company_id, project_id, customer_id, generatedRfqNumber, customer_rfq_number, internal_rfq_reference, rfq_type, rfq_source, part_name, quantity, quantity_unit, priority, finalStatus, currency_code, material, thickness, notes, is_draft, customer_location, product_category, product_number, rfq_received_date, quote_submission_due_date, customer_decision_date, sop_date, drawing_2d_available, drawing_3d_available, step_file_available, dxf_file_available, customer_drawing_number, customer_part_number, industry).run();
				}
				if (rfq_type === "assembly") {
					const childNames = form.getAll("child_part_name[]");
					form.getAll("child_part_number[]");
					form.getAll("child_drawing_number[]");
					form.getAll("child_revision[]");
					const childMaterials = form.getAll("child_material[]");
					const childThicknesses = form.getAll("child_thickness[]");
					const childQuantities = form.getAll("child_quantity[]");
					const childUnits = form.getAll("child_quantity_unit[]");
					const childNotes = form.getAll("child_notes[]");
					const childPartIds = [];
					for (let i = 0; i < childNames.length; i++) {
						const cpName = childNames[i]?.toString().trim();
						if (!cpName) {
							childPartIds.push("");
							continue;
						}
						const cpId = crypto.randomUUID();
						childPartIds.push(cpId);
						await db.prepare(`INSERT INTO rfq_child_parts (id, rfq_id, part_name, material, thickness, quantity, quantity_unit, notes, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(cpId, id, cpName, childMaterials[i]?.toString().trim() || null, parseFloat(childThicknesses[i]?.toString() || "0") || null, parseInt(childQuantities[i]?.toString() || "0") || null, childUnits[i]?.toString() || "pieces", childNotes[i]?.toString().trim() || null, i).run();
					}
					const storage = env.STORAGE;
					const cpIp = getClientIp(Astro.request);
					const cpTs = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
					for (const [key, value] of form.entries()) {
						if (!key.startsWith("cp_doc_file_") || !(value instanceof File) || value.size === 0) continue;
						const parts = key.replace("cp_doc_file_", "").split("_");
						const partIdx = parseInt(parts[0]) - 1;
						const docIdx = parts[1];
						const docNameKey = `cp_doc_name_${parts[0]}_${docIdx}`;
						const docName = form.get(docNameKey)?.toString()?.trim() || value.name;
						const childPartId = childPartIds[partIdx] || null;
						if (!childPartId) continue;
						const file = value;
						const ext = file.name.split(".").pop()?.toLowerCase() || "";
						const docId = crypto.randomUUID();
						const versionId = crypto.randomUUID();
						const storagePath = `docs/${user.company_id}/${id}/${docId}_v1.${ext}`;
						try {
							const arrayBuf = await file.arrayBuffer();
							const hashBuf = await crypto.subtle.digest("SHA-256", arrayBuf);
							const checksum = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
							await storage.put(storagePath, arrayBuf, { httpMetadata: { contentType: file.type || "application/octet-stream" } });
							await db.batch([
								db.prepare(`INSERT INTO documents (id, company_id, rfq_id, child_part_id, department_id, category, file_name, original_name, file_extension, mime_type, file_size, checksum, storage_path, current_version, source_type, uploaded_by, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, 'customer_rfq', ?, ?, ?, ?, ?, ?, ?, 1, 'customer', ?, ?, ?)`).bind(docId, user.company_id, id, childPartId, null, docName, file.name, ext, file.type || "application/octet-stream", file.size, checksum, storagePath, user.id, cpTs, cpTs),
								db.prepare(`INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at)
               VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`).bind(versionId, docId, user.company_id, file.size, checksum, storagePath, user.id, null, null, cpTs),
								db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
               VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?)`).bind(crypto.randomUUID(), user.company_id, docId, JSON.stringify({
									document_name: docName,
									child_part_id: childPartId,
									source_type: "customer",
									size: file.size,
									rfq_id: id
								}), user.id, cpIp, cpTs)
							]);
						} catch (cpDocErr) {
							console.error("[RFQ Create] Child part document upload failed:", cpDocErr?.message, {
								docName,
								childPartId,
								rfqId: id
							});
						}
					}
				}
				const pvYears = form.getAll("pv_year[]");
				const pvVolumes = form.getAll("pv_volume[]");
				for (let i = 0; i < pvYears.length; i++) {
					const yr = parseInt(pvYears[i]?.toString() || "0");
					const vol = parseInt(pvVolumes[i]?.toString() || "0");
					if (yr && vol) await db.prepare(`INSERT INTO rfq_program_volumes (id, rfq_id, year, volume) VALUES (?, ?, ?, ?)`).bind(crypto.randomUUID(), id, yr, vol).run();
				}
				try {
					await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, ?, 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, isDraft ? "drafted" : "created", id, `${isDraft ? "Drafted" : "Created"} RFQ "${generatedRfqNumber}"`).run();
				} catch {}
				try {
					await logAudit(db, {
						userId: user.id,
						userEmail: user.email,
						action: "rfq.created",
						entityType: "rfq",
						entityId: id,
						newValue: {
							rfq_number: generatedRfqNumber,
							part_name,
							status: finalStatus,
							created_by_department: user.access_type || user.department || "business_development",
							creation_source: "ui"
						},
						ipAddress: getClientIp(Astro.request)
					});
				} catch {}
				if (autoAssignedToPd) {
					const handoffTs = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
					try {
						const { initializeWorkflow, advanceWorkflowStep } = await import("./engine_D1RefexD.mjs").then((n) => n.n);
						await initializeWorkflow(db, id, user.company_id);
						await advanceWorkflowStep(db, id, user.company_id, user.id);
						await db.prepare("UPDATE rfqs SET status = 'reviewing' WHERE id = ? AND company_id = ?").bind(id, user.company_id).run();
					} catch (wfErr) {
						console.error("[RFQ Create] Workflow initialization failed:", wfErr?.message, { rfqId: id });
					}
					try {
						await db.prepare("INSERT INTO rfq_status_history (id, company_id, rfq_id, old_status, new_status, changed_by, change_reason, changed_at) VALUES (?, ?, ?, 'new', 'reviewing', ?, ?, ?)").bind(crypto.randomUUID(), user.company_id, id, user.id, "RFQ created and assigned to Product Development", handoffTs).run();
					} catch {}
					try {
						await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'status_changed', 'rfq', ?, ?, ?)").bind(crypto.randomUUID(), user.id, id, "Workflow: Business Development → Product Development", JSON.stringify({
							from: "new",
							to: "reviewing",
							owner: "Product Development"
						})).run();
					} catch {}
					try {
						let pdOwnerId = null;
						let pdOwnerEmail = null;
						let pdOwnerName = null;
						if (project_id) {
							const pdDept = await db.prepare("SELECT id FROM departments WHERE company_id = ? AND department_code = 'PD' AND is_active = 1").bind(user.company_id).first();
							if (pdDept) {
								const ptm = await db.prepare(`SELECT ptm.primary_owner_id, ptm.backup_owner_id
               FROM project_team_mappings ptm WHERE ptm.project_id = ? AND ptm.department_id = ? AND ptm.company_id = ?`).bind(project_id, pdDept.id, user.company_id).first();
								if (ptm) {
									const primary = await db.prepare("SELECT id, email, name FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.primary_owner_id).first();
									if (primary) {
										pdOwnerId = primary.id;
										pdOwnerEmail = primary.email;
										pdOwnerName = primary.name;
									} else if (ptm.backup_owner_id) {
										const backup = await db.prepare("SELECT id, email, name FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.backup_owner_id).first();
										if (backup) {
											pdOwnerId = backup.id;
											pdOwnerEmail = backup.email;
											pdOwnerName = backup.name;
										}
									}
								}
							}
						}
						if (!pdOwnerId) {
							const fallback = await db.prepare("SELECT id, email, name FROM users WHERE company_id = ? AND (status IS NULL OR status = 'active') AND (access_type = 'product_development' OR department LIKE '%Product Development%') ORDER BY created_at LIMIT 1").bind(user.company_id).first();
							if (fallback) {
								pdOwnerId = fallback.id;
								pdOwnerEmail = fallback.email;
								pdOwnerName = fallback.name;
							}
						}
						if (pdOwnerId) await db.prepare("INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link, is_read, created_at) VALUES (?, ?, ?, 'rfq_assigned', ?, ?, ?, 0, ?)").bind(crypto.randomUUID(), pdOwnerId, id, "New RFQ Assigned to Product Development", `${generatedRfqNumber} is ready for Product Development review.`, `/workspace/rfqs/${id}/`, handoffTs).run();
						if (pdOwnerEmail) {
							const subject = `[MfgCal] New RFQ Assigned: ${generatedRfqNumber}`;
							const html = `<p>Hi ${pdOwnerName || "Team"},</p><p>A new RFQ <strong>${generatedRfqNumber}</strong> has been created and assigned to Product Development for review.</p><p><a href="https://mfgcal.com/workspace/rfqs/${id}">Open RFQ →</a></p><p>— MfgCal Workflow</p>`;
							await db.prepare("INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, body_html) VALUES (?, ?, ?, ?, 'rfq_assigned', ?, 'pending', ?, ?)").bind(crypto.randomUUID(), user.company_id, id, pdOwnerEmail, subject, handoffTs, html).run();
						}
					} catch {}
				}
				form.get("timeline_template_id")?.toString();
				const timelineDeptIds = form.getAll("timeline_dept_id[]");
				const timelineDeptNames = form.getAll("timeline_dept_name[]");
				const timelineDates = form.getAll("timeline_target_date[]");
				form.getAll("timeline_duration[]");
				form.getAll("timeline_sequence[]");
				const timelineUsers = form.getAll("timeline_assigned_user[]");
				const timelineIsParallel = form.getAll("timeline_is_parallel[]");
				if (timelineDeptIds.length > 0) {
					const stmts = [];
					for (let i = 0; i < timelineDeptIds.length; i++) {
						const deptId = timelineDeptIds[i]?.toString();
						const deptName = timelineDeptNames[i]?.toString() || "";
						const targetDate = timelineDates[i]?.toString() || "";
						const assignedUser = timelineUsers[i]?.toString() || null;
						const isParallel = timelineIsParallel[i]?.toString() === "1";
						if (!deptId || !targetDate) continue;
						if (!isParallel) continue;
						stmts.push(db.prepare(`INSERT INTO rfq_department_targets (id, company_id, rfq_id, department_id, department_name, target_date, assigned_to, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'not_started')`).bind(crypto.randomUUID(), user.company_id, id, deptId, deptName, targetDate, assignedUser));
					}
					if (stmts.length > 0) try {
						await db.batch(stmts);
					} catch {}
				}
				const storage = env.STORAGE;
				const ip = getClientIp(Astro.request);
				const uploadTs = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
				for (const [key, value] of form.entries()) {
					if (!key.startsWith("doc_file_") || !(value instanceof File) || value.size === 0) continue;
					const idx = key.replace("doc_file_", "");
					const docName = form.get(`doc_name_${idx}`)?.toString()?.trim() || value.name;
					const remarks = form.get(`doc_remarks_${idx}`)?.toString()?.trim() || null;
					const file = value;
					const ext = file.name.split(".").pop()?.toLowerCase() || "";
					const docId = crypto.randomUUID();
					const versionId = crypto.randomUUID();
					const storagePath = `docs/${user.company_id}/${id}/${docId}_v1.${ext}`;
					try {
						const arrayBuf = await file.arrayBuffer();
						const hashBuf = await crypto.subtle.digest("SHA-256", arrayBuf);
						const checksum = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
						await storage.put(storagePath, arrayBuf, { httpMetadata: { contentType: file.type || "application/octet-stream" } });
						await db.batch([
							db.prepare(`INSERT INTO documents (id, company_id, rfq_id, department_id, category, file_name, original_name, file_extension, mime_type, file_size, checksum, storage_path, current_version, source_type, uploaded_by, created_at, updated_at)
             VALUES (?, ?, ?, ?, 'customer_rfq', ?, ?, ?, ?, ?, ?, ?, 1, 'customer', ?, ?, ?)`).bind(docId, user.company_id, id, null, docName, file.name, ext, file.type || "application/octet-stream", file.size, checksum, storagePath, user.id, uploadTs, uploadTs),
							db.prepare(`INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at)
             VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`).bind(versionId, docId, user.company_id, file.size, checksum, storagePath, user.id, remarks, null, uploadTs),
							db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
             VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?)`).bind(crypto.randomUUID(), user.company_id, docId, JSON.stringify({
								document_name: docName,
								category: "customer_rfq",
								source_type: "customer",
								size: file.size,
								rfq_id: id
							}), user.id, ip, uploadTs)
						]);
					} catch (docErr) {
						console.error("[RFQ Create] Document upload failed:", docErr?.message, {
							docName,
							rfqId: id
						});
					}
				}
				return Astro.redirect(isDraft ? "/workspace/rfqs" : `/workspace/rfqs/${id}/`);
			}
		} catch (e) {
			error = `Save failed: ${e?.message || "Unknown error"}`;
		}
	} catch (e) {
		pageError = e?.message || "Page load error";
	}
	const inputClass = "w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors";
	const labelClass = "block text-sm font-medium mb-1.5";
	const errorInputClass = "w-full px-3 py-2.5 bg-surface-elevated border border-danger rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors";
	const checkboxClass = "w-4 h-4 rounded border-border text-primary focus:ring-primary";
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "New RFQ",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-4xl"><div class="mb-6"><a href="/workspace/rfqs/" class="text-sm text-text-muted hover:text-primary transition-colors">← Back to RFQs</a><h1 class="heading-1-workspace mt-2">New RFQ</h1></div>${pageError && renderTemplate`<div class="mb-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">Debug: ${pageError}</div>`}${error && renderTemplate`<div class="mb-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`}${Object.keys(errors).length > 0 && renderTemplate`<div class="mb-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">Please fix the highlighted errors below.</div>`}<form method="POST" id="rfq-form" class="space-y-4" enctype="multipart/form-data"><input type="hidden" name="currency_code"${addAttribute(defaultCurrency, "value")}><!-- 1. RFQ Information --><details class="group bg-surface-card border border-border rounded-xl" open data-section="1"><summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"><div class="flex items-center gap-2"><span>1. RFQ Information</span><span class="section-status hidden text-xs font-medium px-2 py-0.5 rounded-full"></span></div><svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg></summary><div class="px-6 pb-6 space-y-4 border-t border-border pt-4"><div class="grid sm:grid-cols-3 gap-4"><div><label for="rfq_type"${addAttribute(labelClass, "class")}>RFQ Type *</label><select id="rfq_type" name="rfq_type" required${addAttribute(inputClass, "class")}><option value="single_part" selected>Single Part</option><option value="assembly">Assembly</option></select></div><div><label for="manufacturing_process"${addAttribute(labelClass, "class")}>Manufacturing Process *</label><select id="manufacturing_process" name="manufacturing_process" required${addAttribute(inputClass, "class")}><option value="press_parts">Press Parts / Sheet Metal</option><option value="injection_molding">Injection Molding</option><option value="machining">Machining</option><option value="fabrication">Fabrication</option><option value="casting">Casting</option><option value="tool_manufacturing">Tool Manufacturing</option><option value="assembly">Assembly</option><option value="other">Other</option></select></div><div><label${addAttribute(labelClass, "class")}>Internal RFQ Number</label><div class="px-3 py-2.5 bg-surface border border-border rounded-lg text-sm text-text-muted italic">Auto-generated on save (RFQ-YYYY-MM-XXXX)</div></div><div><label for="internal_rfq_reference"${addAttribute(labelClass, "class")}>Internal RFQ Reference</label><input type="text" id="internal_rfq_reference" name="internal_rfq_reference"${addAttribute(inputClass, "class")} placeholder="SMAE/RFQ/2027/052"></div><div><label for="rfq_source"${addAttribute(labelClass, "class")}>RFQ Source</label><select id="rfq_source" name="rfq_source"${addAttribute(inputClass, "class")}><option value="">Select source</option><option value="email">Email</option><option value="customer_portal">Customer Portal</option><option value="phone">Phone</option><option value="customer_visit">Customer Visit</option><option value="referral">Referral</option><option value="other">Other</option></select></div></div><div class="grid sm:grid-cols-3 gap-4"><div><label for="priority"${addAttribute(labelClass, "class")}>Priority</label><select id="priority" name="priority"${addAttribute(inputClass, "class")}><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option><option value="critical">Critical</option></select></div><div><label for="status"${addAttribute(labelClass, "class")}>Status</label><select id="status" name="status"${addAttribute(inputClass, "class")}><option value="new" selected>RFQ Creation</option><option value="reviewing">Product Development</option><option value="parallel_review">Department Review</option><option value="consolidation">Consolidation</option><option value="costing">Customer Pricing</option><option value="management_review">Management Review</option><option value="quote_ready">Quote Ready</option><option value="quote_sent">Quote Sent</option><option value="won">Won</option><option value="lost">Lost</option></select></div><div><label for="project_id"${addAttribute(labelClass, "class")}>Project *</label><select id="project_id" name="project_id" required${addAttribute(inputClass, "class")}><option value="">Select project</option>${projects.results.map((p) => renderTemplate`<option${addAttribute(p.id, "value")}${addAttribute(p.id === urlProjectId, "selected")}${addAttribute(p.customer_id || "", "data-customer-id")}>${p.project_name}</option>`)}</select><p class="text-xs text-text-muted mt-1">Every RFQ must belong to a Project. <a href="/workspace/projects/new/" class="text-primary hover:underline">Create a Project</a></p></div></div></div></details><!-- 2. Customer Information --><details class="group bg-surface-card border border-border rounded-xl" open data-section="2"><summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"><div class="flex items-center gap-2"><span>2. Customer Information</span><span class="section-status hidden text-xs font-medium px-2 py-0.5 rounded-full"></span></div><svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg></summary><div class="px-6 pb-6 space-y-4 border-t border-border pt-4"><div class="grid sm:grid-cols-3 gap-4"><div><label for="customer_id"${addAttribute(labelClass, "class")}>Customer Name *</label><select id="customer_id" name="customer_id" required${addAttribute(errors.customer_id ? errorInputClass : inputClass, "class")}><option value="">Select customer</option>${customers.results.map((c) => renderTemplate`<option${addAttribute(c.id, "value")}>${c.company_name}</option>`)}</select>${errors.customer_id && renderTemplate`<p class="text-xs text-danger mt-1">${errors.customer_id}</p>`}<p id="customer-auto-msg" class="text-xs text-primary mt-1 hidden">Auto-selected from project</p><p id="customer-mismatch-msg" class="text-xs text-danger mt-1 hidden">Customer does not match the selected project</p></div><div><label for="customer_rfq_number"${addAttribute(labelClass, "class")}>Customer RFQ Number</label><input type="text" id="customer_rfq_number" name="customer_rfq_number"${addAttribute(inputClass, "class")} placeholder="TVS/24"></div><div><label for="customer_location"${addAttribute(labelClass, "class")}>Customer Location</label><input type="text" id="customer_location" name="customer_location"${addAttribute(inputClass, "class")} placeholder="Hosur"></div></div><div class="grid sm:grid-cols-3 gap-4"><div><label for="customer_drawing_number"${addAttribute(labelClass, "class")}>Customer Drawing Number</label><input type="text" id="customer_drawing_number" name="customer_drawing_number"${addAttribute(inputClass, "class")} placeholder="DWG-001-A"></div><div><label for="customer_part_number"${addAttribute(labelClass, "class")}>Customer Part Number</label><input type="text" id="customer_part_number" name="customer_part_number"${addAttribute(inputClass, "class")} placeholder="PART-001"></div><div><label for="industry"${addAttribute(labelClass, "class")}>Industry</label><select id="industry" name="industry"${addAttribute(inputClass, "class")}><option value="">Select industry</option><option value="automotive">Automotive</option><option value="aerospace">Aerospace</option><option value="medical">Medical</option><option value="electronics">Electronics</option><option value="industrial">Industrial</option><option value="consumer">Consumer</option><option value="defense">Defense</option><option value="energy">Energy</option><option value="other">Other</option></select></div></div></div></details><!-- 3. Product Information --><details class="group bg-surface-card border border-border rounded-xl" open data-section="3"><summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"><div class="flex items-center gap-2"><span>3. Product Information</span><span class="section-status hidden text-xs font-medium px-2 py-0.5 rounded-full"></span></div><svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg></summary><div class="px-6 pb-6 space-y-4 border-t border-border pt-4"><div class="grid sm:grid-cols-3 gap-4"><div><label for="product_category"${addAttribute(labelClass, "class")}>Product Category</label><input type="text" id="product_category" name="product_category"${addAttribute(inputClass, "class")} placeholder="Rear Frame Assembly"></div><div><label for="product_number"${addAttribute(labelClass, "class")}>Product Number</label><input type="text" id="product_number" name="product_number"${addAttribute(inputClass, "class")} placeholder="H100"></div><div><label for="part_name"${addAttribute(labelClass, "class")}><span id="part_name_label">Part Name</span></label><input type="text" id="part_name" name="part_name"${addAttribute(inputClass, "class")} placeholder="Bracket Assembly"></div></div><!-- Single Part only: Material, Thickness, Quantity --><div id="single-part-fields" class="grid sm:grid-cols-3 gap-4"><div><label for="material"${addAttribute(labelClass, "class")}>Material</label><input type="text" id="material" name="material"${addAttribute(inputClass, "class")} placeholder="SS304"></div><div><label for="thickness"${addAttribute(labelClass, "class")}>Thickness (mm)</label><input type="number" id="thickness" name="thickness" step="0.01" min="0"${addAttribute(inputClass, "class")} placeholder="1.5"></div><div><label for="quantity"${addAttribute(labelClass, "class")}>Quantity</label><div class="flex gap-2"><input type="number" id="quantity" name="quantity" min="1"${addAttribute(`${inputClass} flex-1`, "class")} placeholder="1000"><select id="quantity_unit" name="quantity_unit" class="w-24 px-2 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"><option value="pieces" selected>Pcs</option><option value="sets">Sets</option><option value="pairs">Pairs</option><option value="kg">Kg</option><option value="tons">Tons</option></select></div></div></div><!-- Assembly only: Quantity (no material/thickness at top level) --><div id="assembly-quantity-field" class="hidden grid sm:grid-cols-3 gap-4"><div><label${addAttribute(labelClass, "class")}>Quantity</label><div class="flex gap-2"><input type="number" id="assembly_quantity" min="1"${addAttribute(`${inputClass} flex-1`, "class")} placeholder="1000"><select id="assembly_quantity_unit" class="w-24 px-2 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"><option value="pieces" selected>Pcs</option><option value="sets">Sets</option><option value="pairs">Pairs</option><option value="kg">Kg</option><option value="tons">Tons</option></select></div></div></div></div></details><!-- 4. Program Information --><details class="group bg-surface-card border border-border rounded-xl" data-section="4"><summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"><div class="flex items-center gap-2"><span>4. Program Information</span><span class="section-status hidden text-xs font-medium px-2 py-0.5 rounded-full"></span></div><svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg></summary><div class="px-6 pb-6 border-t border-border pt-4"><p class="text-sm text-text-muted mb-3">Yearly volume planning</p><div id="program-volumes" class="space-y-2"><div class="grid grid-cols-[1fr_1fr_auto] gap-2 items-end text-sm font-medium text-text-muted"><span>Year</span><span>Volume</span><span class="w-8"></span></div></div><button type="button" id="add-volume-btn" class="mt-3 px-3 py-1.5 text-sm border border-border rounded-lg hover:bg-surface-elevated transition-colors">+ Add Year</button></div></details><!-- 5. Timeline Information --><details class="group bg-surface-card border border-border rounded-xl" data-section="5"><summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"><div class="flex items-center gap-2"><span>5. Timeline Information</span><span class="section-status hidden text-xs font-medium px-2 py-0.5 rounded-full"></span></div><svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg></summary><div class="px-6 pb-6 space-y-4 border-t border-border pt-4"><div class="grid sm:grid-cols-3 gap-4"><div><label for="rfq_received_date"${addAttribute(labelClass, "class")}>RFQ Received Date</label><input type="date" id="rfq_received_date" name="rfq_received_date"${addAttribute(errors.rfq_received_date ? errorInputClass : inputClass, "class")}>${errors.rfq_received_date && renderTemplate`<p class="text-xs text-danger mt-1">${errors.rfq_received_date}</p>`}<p id="err_rfq_received_date" class="text-xs text-danger mt-1 hidden"></p></div><div><label for="customer_decision_date"${addAttribute(labelClass, "class")}>Customer Decision Date</label><input type="date" id="customer_decision_date" name="customer_decision_date"${addAttribute(errors.customer_decision_date ? errorInputClass : inputClass, "class")}>${errors.customer_decision_date && renderTemplate`<p class="text-xs text-danger mt-1">${errors.customer_decision_date}</p>`}<p id="err_customer_decision_date" class="text-xs text-danger mt-1 hidden"></p></div><div><label for="sop_date"${addAttribute(labelClass, "class")}>SOP Date</label><input type="date" id="sop_date" name="sop_date"${addAttribute(errors.sop_date ? errorInputClass : inputClass, "class")}>${errors.sop_date && renderTemplate`<p class="text-xs text-danger mt-1">${errors.sop_date}</p>`}<p id="err_sop_date" class="text-xs text-danger mt-1 hidden"></p></div></div><!-- Auto-suggestion banner --><div id="date-suggestions" class="hidden p-3 bg-primary/5 border border-primary/20 rounded-lg text-sm"><p class="font-medium text-primary mb-2">Suggested timeline based on RFQ Received Date:</p><div class="flex flex-wrap gap-3" id="suggestion-buttons"></div></div></div></details><!-- 6. RFQ Timeline Planning --><details class="group bg-surface-card border border-border rounded-xl" id="timeline-section" data-section="6"><summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"><div class="flex items-center gap-2"><span>6. RFQ Time Planning</span><span class="section-status hidden text-xs font-medium px-2 py-0.5 rounded-full"></span></div><svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg></summary><div class="px-6 pb-6 space-y-4 border-t border-border pt-4"><div class="grid sm:grid-cols-2 gap-4"><div><label for="timeline_submission_date"${addAttribute(labelClass, "class")}>Target Quote Submission Date *</label><input type="date" id="timeline_submission_date" name="quote_submission_due_date"${addAttribute(inputClass, "class")}></div></div><div class="flex items-start gap-2 mt-2"><svg class="w-3.5 h-3.5 text-text-muted shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg><p class="text-[11px] text-text-muted">Department owners and planning are automatically loaded from the selected Project Team Mapping. You can change owners if required.</p></div>${errors.timeline_template_id && renderTemplate`<p class="text-xs text-danger mt-2">${errors.timeline_template_id}</p>`}<!-- Auto-generated time planning grid --><div id="timeline-grid" class="hidden"><div class="flex items-center justify-between mb-3"><h4 class="text-sm font-semibold">Department Time Planning</h4><span id="timeline-warning" class="hidden text-xs text-warning font-medium"></span></div><div class="overflow-x-auto"><table class="w-full text-sm"><thead><tr class="border-b border-border text-left text-text-muted"><th class="pb-2 pr-3 font-medium">Department</th><th class="pb-2 pr-3 font-medium">Owner</th><th class="pb-2 pr-3 font-medium">Target Date</th><th class="pb-2 font-medium"></th></tr></thead><tbody id="timeline-tbody"></tbody></table></div></div><!-- Change Owner Modal --><div id="owner-modal" class="fixed inset-0 z-50 hidden items-center justify-center bg-black/50"><div class="bg-surface-card border border-border rounded-xl w-full max-w-md mx-4 p-6"><div class="flex justify-between items-center mb-4"><h3 class="font-semibold">Change Owner</h3><button type="button" id="owner-modal-close" class="text-text-muted hover:text-text-primary">✕</button></div><p class="text-xs text-text-muted mb-1">Department: <span id="modal-dept-name" class="font-medium text-text-primary"></span></p><p class="text-xs text-text-muted mb-4">Current: <span id="modal-current-owner" class="font-medium text-text-primary"></span></p><div id="modal-users-list" class="space-y-2 max-h-60 overflow-y-auto mb-4"></div><div class="mb-4"><label class="text-xs text-text-muted block mb-1">Reason (optional)</label><input type="text" id="modal-reason" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm" placeholder="e.g. Owner on leave"></div><div class="flex gap-2 justify-end"><button type="button" id="owner-modal-cancel" class="px-4 py-2 text-sm border border-border rounded-lg hover:bg-surface-elevated">Cancel</button><button type="button" id="owner-modal-confirm" class="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-primary-hover">Confirm</button></div></div></div><!-- No template warning --><div id="no-template-msg" class="hidden p-3 bg-warning/10 border border-warning/30 rounded-lg"><p class="text-sm text-warning">⚠ No workflow template found. Create one in Settings → Workflow Templates.</p></div></div></details><!-- 8. Technical Information --><details class="group bg-surface-card border border-border rounded-xl" data-section="7"><summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"><div class="flex items-center gap-2"><span>7. Technical Information</span><span class="section-status hidden text-xs font-medium px-2 py-0.5 rounded-full"></span></div><svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg></summary><div class="px-6 pb-6 border-t border-border pt-4"><div class="grid sm:grid-cols-2 gap-4"><label class="flex items-center gap-3 cursor-pointer"><input type="checkbox" name="drawing_2d_available" value="1"${addAttribute(checkboxClass, "class")}><span class="text-sm">2D Drawing Available</span></label><label class="flex items-center gap-3 cursor-pointer"><input type="checkbox" name="drawing_3d_available" value="1"${addAttribute(checkboxClass, "class")}><span class="text-sm">3D CAD Available</span></label><label class="flex items-center gap-3 cursor-pointer"><input type="checkbox" name="step_file_available" value="1"${addAttribute(checkboxClass, "class")}><span class="text-sm">STEP File Available</span></label><label class="flex items-center gap-3 cursor-pointer"><input type="checkbox" name="dxf_file_available" value="1"${addAttribute(checkboxClass, "class")}><span class="text-sm">DXF File Available</span></label></div></div></details><!-- 7. Child Parts (Assembly only) --><details id="child-parts-section" class="group bg-surface-card border border-border rounded-xl hidden"><summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"><span>7. Child Parts</span><svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg></summary><div class="px-6 pb-6 border-t border-border pt-4"><div id="child-parts-list" class="space-y-3"></div><button type="button" id="add-child-part-btn" class="mt-3 px-3 py-1.5 text-sm border border-border rounded-lg hover:bg-surface-elevated transition-colors">+ Add Child Part</button></div></details><!-- 8. Customer Documents --><details class="group bg-surface-card border border-border rounded-xl" open data-section="8"><summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"><div class="flex items-center gap-2"><span>8. Customer Documents <span class="text-danger text-xs ml-1">*</span></span><span class="section-status hidden text-xs font-medium px-2 py-0.5 rounded-full"></span></div><svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg></summary><div class="px-6 pb-6 border-t border-border pt-4 space-y-4"><p class="text-xs text-text-muted">Upload all customer-provided documents. At least one document is required.</p><div id="doc-rows" class="space-y-3"></div><button type="button" id="add-doc-row" class="inline-flex items-center gap-1.5 px-3 py-1.5 border border-border hover:bg-surface-elevated rounded-lg text-xs font-medium transition-colors"><svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg>Add Another Document</button><div id="doc-validation-msg" class="hidden p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">Please upload at least one customer document before creating the RFQ.</div></div></details><!-- 9. Notes --><details class="group bg-surface-card border border-border rounded-xl"><summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"><span>9. Notes</span><svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg></summary><div class="px-6 pb-6 border-t border-border pt-4"><textarea id="notes" name="notes" rows="4"${addAttribute(`${inputClass} resize-none`, "class")} placeholder="Additional details, special requirements, surface finish, tolerances..."></textarea></div></details><!-- Actions --><div class="flex flex-wrap gap-3 pt-2"><button type="submit" name="action" value="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Create RFQ</button><button type="submit" name="action" value="draft" class="px-5 py-2.5 border border-border hover:bg-surface-elevated rounded-lg text-sm font-medium transition-colors">Save Draft</button><a href="/workspace/rfqs/" class="px-5 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Cancel</a></div></form></div>` })}${renderScript($$result, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/new.astro?astro&type=script&index=0&lang.ts")}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/new.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/new.astro";
var $$url = "/workspace/rfqs/new/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/new@_@astro
var page = () => new_exports;
//#endregion
export { page };
