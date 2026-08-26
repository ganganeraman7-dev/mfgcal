globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { n as getClientIp, r as logAudit } from "./audit_BpYC0cKo.mjs";
import { r as IMPORT_FILE_LIMITS } from "./types_Cy2r8sKf.mjs";
import { a as storeCanonicalSnapshot, c as storeValidationResult, i as listImportJobs, l as transitionImportStatus, n as createImportJob, o as storeMappingState, r as getImportJob, s as storeTransformedSnapshot, t as cancelImportJob, u as updateAnalysisResults } from "./import-job-service_B8L_T1Sb.mjs";
import { t as detectFormat } from "./format-detection-service_CZhVTZZ4.mjs";
import { n as resolveAdapter, t as adapterRegistry } from "./adapter-registry_DOKko4Wv.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/timeplan-import/import-profile-service.ts
var VALID_TARGET_FIELDS = [
	"name",
	"description",
	"category",
	"startDate",
	"finishDate",
	"durationDays",
	"percentComplete",
	"priority",
	"status",
	"constraintType",
	"constraintDate",
	"departmentRaw",
	"ownerRaw",
	"wbs",
	"outlineLevel",
	"externalTaskId",
	"notes"
];
function generateId$1() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
function nowISO() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
/**
* Create a new mapping profile with its field mappings.
*/
async function createProfile(db, companyId, userId, input) {
	if (await db.prepare(`SELECT id FROM timeplan_import_profiles WHERE company_id = ? AND profile_name = ?`).bind(companyId, input.profile_name).first()) return {
		success: false,
		error: `Profile name already exists: ${input.profile_name}`
	};
	if (!input.mappings || input.mappings.length === 0) return {
		success: false,
		error: "At least one mapping is required"
	};
	for (const mapping of input.mappings) if (!VALID_TARGET_FIELDS.includes(mapping.target_field)) return {
		success: false,
		error: `Invalid target field: ${mapping.target_field}. Valid fields: ${VALID_TARGET_FIELDS.join(", ")}`
	};
	const sourceColumns = input.mappings.map((m) => m.source_column);
	if (new Set(sourceColumns).size !== sourceColumns.length) return {
		success: false,
		error: "Duplicate source columns in mapping"
	};
	const profileId = generateId$1();
	const now = nowISO();
	if (input.is_default) await db.prepare(`
      UPDATE timeplan_import_profiles SET is_default = 0, updated_at = ?
      WHERE company_id = ? AND source_format = ? AND is_default = 1
    `).bind(now, companyId, input.source_format).run();
	await db.prepare(`
    INSERT INTO timeplan_import_profiles (
      id, company_id, profile_name, description, source_format,
      is_default, is_active, version, scope_type, scope_id,
      created_by, updated_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?, ?, ?)
  `).bind(profileId, companyId, input.profile_name, input.description || null, input.source_format, input.is_default ? 1 : 0, input.scope_type || "company", input.scope_id || null, userId, userId, now, now).run();
	const mappingRecords = [];
	for (let i = 0; i < input.mappings.length; i++) {
		const m = input.mappings[i];
		const record = {
			id: generateId$1(),
			profile_id: profileId,
			source_column: m.source_column,
			target_field: m.target_field,
			transformation: m.transformation ? JSON.stringify(m.transformation) : null,
			is_required: m.is_required ? 1 : 0,
			sort_order: m.sort_order ?? i,
			created_at: now,
			updated_at: now
		};
		mappingRecords.push(record);
		await db.prepare(`
      INSERT INTO timeplan_import_profile_mappings (
        id, profile_id, source_column, target_field, transformation,
        is_required, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(record.id, record.profile_id, record.source_column, record.target_field, record.transformation, record.is_required, record.sort_order, record.created_at, record.updated_at).run();
	}
	return {
		success: true,
		data: {
			profile: {
				id: profileId,
				company_id: companyId,
				profile_name: input.profile_name,
				description: input.description || null,
				source_format: input.source_format,
				is_default: input.is_default ? 1 : 0,
				is_active: 1,
				version: 1,
				scope_type: input.scope_type || "company",
				scope_id: input.scope_id || null,
				created_by: userId,
				updated_by: userId,
				created_at: now,
				updated_at: now
			},
			mappings: mappingRecords
		}
	};
}
/**
* Get a profile by ID with its mappings (company-scoped).
*/
async function getProfile(db, companyId, profileId) {
	const profile = await db.prepare(`SELECT * FROM timeplan_import_profiles WHERE id = ? AND company_id = ?`).bind(profileId, companyId).first();
	if (!profile) return {
		success: false,
		error: "Profile not found"
	};
	return {
		success: true,
		data: {
			profile,
			mappings: (await db.prepare(`SELECT * FROM timeplan_import_profile_mappings WHERE profile_id = ? ORDER BY sort_order ASC`).bind(profileId).all()).results || []
		}
	};
}
/**
* List profiles for a company (with optional filters).
*/
async function listProfiles(db, companyId, options = {}) {
	let query = `SELECT * FROM timeplan_import_profiles WHERE company_id = ?`;
	const params = [companyId];
	if (options.source_format) {
		query += ` AND source_format = ?`;
		params.push(options.source_format);
	}
	if (options.scope_type) {
		query += ` AND scope_type = ?`;
		params.push(options.scope_type);
	}
	if (options.scope_id) {
		query += ` AND scope_id = ?`;
		params.push(options.scope_id);
	}
	if (options.is_active !== void 0) {
		query += ` AND is_active = ?`;
		params.push(options.is_active ? 1 : 0);
	}
	query += ` ORDER BY is_default DESC, profile_name ASC`;
	return {
		success: true,
		data: (await db.prepare(query).bind(...params).all()).results || []
	};
}
//#endregion
//#region src/pages/workspace/api/timeplan-import.ts
/**
* TPI-4: Timeplan Import — REST API Endpoint
*
* Orchestrates the timeplan import workflow:
*   Upload file → Create job → Detect format → Resolve adapter → Parse → Return status
*
* GET Endpoints:
*   ?import_id=<id>                           — Get import job status/detail
*   ?project_id=<id>                          — List import jobs for project
*   ?import_id=<id>&mapping=true              — Get detected columns for mapping UI
*   ?project_id=<id>&profiles=true            — List available import profiles
*
* POST Endpoints (action-based):
*   { action: "upload" }                      — Upload file + create import job (multipart)
*   { action: "analyze" }                     — Detect format + parse file
*   { action: "submit_mapping" }              — Submit user column mapping
*   { action: "save_profile" }                — Save mapping as reusable profile
*   { action: "cancel" }                      — Cancel import job
*
* Security:
*   - Authentication required (session-based)
*   - timeplan_import:create permission for mutations
*   - timeplan_import:view permission for reads
*   - Company isolation enforced on all operations
*   - Project ownership verified against company
*   - File size limit: 50 MB
*   - Allowed extensions: .xlsx, .xls, .xml, .mpp
*/
var timeplan_import_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	POST: () => POST,
	prerender: () => false
});
var _transformCanonicalTimeplan = null;
var _validateCanonicalTimeplan = null;
var _generateFullImportPreview = null;
var _determineValidationStatus = null;
var _executeTimeplanImport = null;
var _runReconciliation = null;
var _getReconciliation = null;
var _confirmReconciliation = null;
var _applyConfirmedReconciliation = null;
async function loadTransformationModules() {
	if (!_transformCanonicalTimeplan) _transformCanonicalTimeplan = (await import("./import-transformation-engine_CbgnSErB.mjs")).transformCanonicalTimeplan;
	if (!_validateCanonicalTimeplan) _validateCanonicalTimeplan = (await import("./import-validation-engine_W6nGHuaV.mjs")).validateCanonicalTimeplan;
	if (!_generateFullImportPreview) {
		const mod = await import("./import-preview-engine_yr6nPONk.mjs");
		_generateFullImportPreview = mod.generateFullImportPreview;
		_determineValidationStatus = mod.determineValidationStatus;
	}
}
async function loadExecutionModules() {
	if (!_executeTimeplanImport) _executeTimeplanImport = (await import("./import-execution-service_Bc4nnZoT.mjs")).executeTimeplanImport;
}
async function loadReconciliationModules() {
	if (!_runReconciliation) {
		const mod = await import("./reconciliation-service_I0ockZPE.mjs");
		_runReconciliation = mod.runReconciliation;
		_getReconciliation = mod.getReconciliation;
		_confirmReconciliation = mod.confirmReconciliation;
		_applyConfirmedReconciliation = mod.applyConfirmedReconciliation;
	}
}
async function loadAdapters() {
	if (!adapterRegistry.hasAdapter("excel")) {
		await import("./register-excel-adapter_CzsdRJTv.mjs");
		await import("./register-ms-project-xml-adapter_C_737zxE.mjs");
		await import("./register-ms-project-mpp-adapter_DG1FLXBp.mjs");
	}
}
var json = (data, status = 200) => new Response(JSON.stringify(data), {
	status,
	headers: { "Content-Type": "application/json" }
});
/** TPI-8A: Allowed extensions (extends TPI-4 to include .mpp) */
var TPI4_ALLOWED_EXTENSIONS = [
	".xlsx",
	".xls",
	".xml",
	".mpp"
];
/** Extract file extension (lowercase, with dot) */
function extractExtension(fileName) {
	const lastDot = fileName.lastIndexOf(".");
	if (lastDot === -1) return "";
	return fileName.slice(lastDot).toLowerCase();
}
/** Generate secure storage key */
function generateStorageKey(companyId, projectId, importId, fileName) {
	const ext = extractExtension(fileName);
	return `timeplan-imports/${companyId}/${projectId}/${importId}_${Date.now()}${ext}`;
}
/** User-friendly format names */
function getFormatDisplayName(format) {
	switch (format) {
		case "excel": return "Excel";
		case "microsoft_project_xml": return "Microsoft Project XML";
		case "microsoft_project_mpp": return "Microsoft Project";
		default: return format;
	}
}
var GET = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const can = locals.can;
	if (!can("timeplan_import", "view")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	try {
		const importId = url.searchParams.get("import_id");
		const projectId = url.searchParams.get("project_id");
		const wantMapping = url.searchParams.get("mapping") === "true";
		const wantProfiles = url.searchParams.get("profiles") === "true";
		if (importId && !wantMapping) {
			const result = await getImportJob(db, companyId, importId);
			if (!result.success) return json({ error: result.error }, 404);
			const job = result.data;
			return json({
				success: true,
				data: {
					id: job.id,
					project_id: job.project_id,
					import_number: job.import_number,
					status: job.status,
					source_format: job.source_format,
					format_display_name: getFormatDisplayName(job.source_format),
					original_file_name: job.original_file_name,
					original_file_size: job.original_file_size,
					uploaded_at: job.uploaded_at,
					tasks_detected: job.tasks_detected,
					milestones_detected: job.milestones_detected,
					dependencies_detected: job.dependencies_detected,
					records_detected: job.records_detected,
					warning_count: job.warning_count,
					error_count: job.error_count,
					failure_reason: job.failure_reason,
					completed_at: job.completed_at,
					mapping_state: job.mapping_state ? JSON.parse(job.mapping_state) : null,
					profile_id: job.profile_id
				}
			});
		}
		if (importId && wantMapping) {
			const jobResult = await getImportJob(db, companyId, importId);
			if (!jobResult.success) return json({ error: jobResult.error }, 404);
			const job = jobResult.data;
			if (job.source_format !== "excel") return json({
				success: true,
				data: {
					mapping_required: false,
					message: `${getFormatDisplayName(job.source_format)} uses a fixed schema and does not require column mapping.`
				}
			});
			const file = await env.STORAGE.get(job.storage_key);
			if (!file) return json({ error: "Import file not found in storage" }, 404);
			const fileBuffer = await file.arrayBuffer();
			const adapterResult = resolveAdapter(job.source_format);
			if (!adapterResult.success) return json({ error: adapterResult.error }, 500);
			const adapter = adapterResult.data;
			if (!adapter.detectColumns) return json({
				success: true,
				data: {
					mapping_required: false,
					message: "Adapter does not support column detection."
				}
			});
			const columnsResult = await adapter.detectColumns(fileBuffer);
			if (!columnsResult.success) return json({ error: `Column detection failed: ${columnsResult.error}` }, 422);
			const existingMapping = job.mapping_state ? JSON.parse(job.mapping_state) : null;
			return json({
				success: true,
				data: {
					mapping_required: true,
					columns: columnsResult.data,
					existing_mapping: existingMapping
				}
			});
		}
		if (projectId && wantProfiles) {
			const profilesResult = await listProfiles(db, companyId, {
				source_format: url.searchParams.get("format") || void 0,
				is_active: true
			});
			if (!profilesResult.success) return json({ error: profilesResult.error }, 500);
			return json({
				success: true,
				data: profilesResult.data
			});
		}
		if (projectId) {
			const page = parseInt(url.searchParams.get("page") || "1");
			const perPage = parseInt(url.searchParams.get("per_page") || "20");
			const result = await listImportJobs(db, companyId, {
				project_id: projectId,
				status: url.searchParams.get("status") || void 0,
				page,
				per_page: perPage
			});
			if (!result.success) return json({ error: result.error }, 500);
			return json({
				success: true,
				data: result.data.items.map((job) => ({
					id: job.id,
					import_number: job.import_number,
					status: job.status,
					source_format: job.source_format,
					format_display_name: getFormatDisplayName(job.source_format),
					original_file_name: job.original_file_name,
					original_file_size: job.original_file_size,
					uploaded_at: job.uploaded_at,
					tasks_detected: job.tasks_detected,
					milestones_detected: job.milestones_detected,
					dependencies_detected: job.dependencies_detected,
					failure_reason: job.failure_reason
				})),
				total: result.data.total
			});
		}
		return json({ error: "Missing required parameter: import_id or project_id" }, 400);
	} catch (err) {
		console.error("[TPI-4] GET error:", err);
		return json({ error: "Internal server error" }, 500);
	}
};
var POST = async ({ locals, request }) => {
	try {
		const user = locals.user;
		if (!user) return json({ error: "Unauthorized" }, 401);
		if (!user.company_id) return json({ error: "No workspace" }, 403);
		const can = locals.can;
		if (!can) return json({ error: "Authorization not initialized" }, 500);
		const db = env.DB;
		if (!db) return json({ error: "Database binding not available" }, 503);
		const companyId = user.company_id;
		const clientIp = getClientIp(request);
		try {
			if ((request.headers.get("content-type") || "").includes("multipart/form-data")) {
				if (!can("timeplan_import", "create")) return json({ error: "Forbidden. Insufficient permissions to create imports." }, 403);
				let formData;
				try {
					formData = await request.formData();
				} catch (formErr) {
					console.error("[TPI-4] FormData parse failed:", formErr?.message || formErr);
					return json({ error: `Failed to parse upload: ${formErr?.message || "Unknown parsing error"}. Please try again.` }, 400);
				}
				const action = formData.get("action");
				if (action !== "upload") return json({ error: `Unknown multipart action: ${action}` }, 400);
				return handleUpload(db, companyId, user, formData, clientIp);
			}
			const body = await request.json();
			const action = body.action;
			switch (action) {
				case "analyze":
					if (!can("timeplan_import", "create")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
					return handleAnalyze(db, companyId, user, body, clientIp);
				case "submit_mapping":
					if (!can("timeplan_import", "create")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
					return handleSubmitMapping(db, companyId, user, body, clientIp);
				case "save_profile":
					if (!can("timeplan_import", "create")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
					return handleSaveProfile(db, companyId, user, body);
				case "validate":
					if (!can("timeplan_import", "create")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
					return handleValidate(db, companyId, user, body, clientIp);
				case "get_preview":
					if (!can("timeplan_import", "view")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
					return handleGetPreview(db, companyId, user, body);
				case "confirm_ready":
					if (!can("timeplan_import", "create")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
					return handleConfirmReady(db, companyId, user, body, clientIp);
				case "execute":
					if (!can("timeplan_import", "create")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
					return handleExecute(db, companyId, user, body, clientIp);
				case "cancel":
					if (!can("timeplan_import", "create")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
					return handleCancel(db, companyId, user, body, clientIp);
				case "reconcile":
					if (!can("timeplan_import", "create")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
					return handleReconcile(db, companyId, user, body, clientIp);
				case "get_reconciliation":
					if (!can("timeplan_import", "view")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
					return handleGetReconciliation(db, companyId, user, body);
				case "confirm_reconciliation":
					if (!can("timeplan_import", "create")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
					return handleConfirmReconciliation(db, companyId, user, body, clientIp);
				case "apply_reconciliation":
					if (!can("timeplan_import", "create")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
					return handleApplyReconciliation(db, companyId, user, body, clientIp);
				default: return json({ error: `Unknown action: ${action}` }, 400);
			}
		} catch (err) {
			console.error("[TPI-4] POST error:", err);
			const message = err?.message || "";
			if (message.includes("D1") || message.includes("database") || message.includes("SQL")) return json({ error: "Database operation failed. Please try again in a moment." }, 503);
			if (message.includes("R2") || message.includes("storage") || message.includes("put")) return json({ error: "File storage service unavailable. Please try again." }, 503);
			if (message.includes("timeout") || message.includes("Timeout")) return json({ error: "Server processing timed out. Try uploading a smaller file." }, 504);
			return json({ error: "Internal server error. Please try again or contact support if this persists." }, 500);
		}
	} catch (outerErr) {
		console.error("[TPI-4] FATAL unhandled POST error:", outerErr?.message || outerErr, outerErr?.stack);
		return json({ error: `Server error: ${outerErr?.message || "Unknown error"}. Please try again.` }, 500);
	}
};
/**
* Handle file upload: validate → store → create import job → detect format → analyze.
*
* This is the primary entry point for the import workflow.
* After upload, it immediately runs format detection and parsing.
*/
async function handleUpload(db, companyId, user, formData, clientIp) {
	await loadAdapters();
	const file = formData.get("file");
	const projectId = formData.get("project_id");
	const profileId = formData.get("profile_id");
	if (!file) return json({ error: "No file provided" }, 400);
	if (!projectId) return json({ error: "project_id is required" }, 400);
	const fileName = file.name;
	const fileSize = file.size;
	if (fileSize > IMPORT_FILE_LIMITS.MAX_FILE_SIZE_BYTES) return json({ error: `File too large. Maximum size is ${IMPORT_FILE_LIMITS.MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB.` }, 413);
	if (fileSize === 0) return json({ error: "File is empty" }, 400);
	const extension = extractExtension(fileName);
	if (!extension) return json({ error: "File has no extension" }, 400);
	if (!TPI4_ALLOWED_EXTENSIONS.includes(extension)) return json({ error: `Unsupported file type: ${extension}. Supported formats: .xlsx, .xls, .xml, .mpp` }, 415);
	if (!await db.prepare(`SELECT id, project_name FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first()) return json({ error: "Project not found or access denied" }, 404);
	let fileBuffer;
	try {
		fileBuffer = await file.arrayBuffer();
	} catch (readErr) {
		console.error("[TPI-4] Failed to read uploaded file buffer:", readErr);
		return json({ error: "Failed to read uploaded file. The file may be corrupted or the upload was interrupted." }, 400);
	}
	const formatResult = await detectFormat(fileName, fileBuffer);
	if (!formatResult.success) return json({ error: formatResult.error }, 422);
	const detectedFormat = formatResult.data.format;
	if (!resolveAdapter(detectedFormat).success) return json({ error: `No adapter available for format: ${getFormatDisplayName(detectedFormat)}` }, 422);
	const importId = generateId();
	const storageKey = generateStorageKey(companyId, projectId, importId, fileName);
	try {
		await env.STORAGE.put(storageKey, fileBuffer, { customMetadata: {
			company_id: companyId,
			project_id: projectId,
			import_id: importId,
			original_name: fileName,
			uploaded_by: user.id
		} });
	} catch (storageErr) {
		console.error("[TPI-4] R2 storage put failed:", storageErr);
		return json({
			error: "Failed to store uploaded file. Please try again in a moment.",
			detail: "Storage service temporarily unavailable."
		}, 503);
	}
	const createInput = {
		project_id: projectId,
		source_format: detectedFormat,
		original_file_name: fileName,
		original_file_size: fileSize,
		storage_key: storageKey,
		profile_id: profileId || void 0,
		uploaded_by: user.id
	};
	let jobResult;
	try {
		jobResult = await createImportJob(db, companyId, createInput);
	} catch (dbErr) {
		console.error("[TPI-4] D1 createImportJob crashed:", dbErr);
		try {
			await env.STORAGE.delete(storageKey);
		} catch (_) {}
		return json({
			error: "Failed to create import record. Please try again.",
			detail: "Database temporarily unavailable."
		}, 503);
	}
	if (!jobResult.success) {
		try {
			await env.STORAGE.delete(storageKey);
		} catch (_) {}
		return json({ error: jobResult.error }, 500);
	}
	const job = jobResult.data;
	try {
		await logAudit(db, {
			userId: user.id,
			userEmail: user.email,
			action: "timeplan_import.uploaded",
			entityType: "timeplan_import",
			entityId: job.id,
			newValue: {
				project_id: projectId,
				file_name: fileName,
				file_size: fileSize,
				format: detectedFormat
			},
			ipAddress: clientIp
		});
	} catch (auditErr) {
		console.error("[TPI-4] Audit log failed (non-fatal):", auditErr.message);
	}
	return json({
		success: true,
		data: {
			id: job.id,
			status: "uploaded",
			source_format: detectedFormat,
			format_display_name: getFormatDisplayName(detectedFormat),
			original_file_name: fileName,
			original_file_size: fileSize,
			profile_id: profileId || null,
			message: "File uploaded successfully. Analyzing..."
		}
	});
}
/**
* Handle analyze action — re-parse an existing uploaded file.
* Used when mapping changes or profile is selected after upload.
*/
async function handleAnalyze(db, companyId, user, body, clientIp) {
	await loadAdapters();
	const { import_id, profile_id } = body;
	if (!import_id) return json({ error: "import_id is required" }, 400);
	const jobResult = await getImportJob(db, companyId, import_id);
	if (!jobResult.success) return json({ error: jobResult.error }, 404);
	const job = jobResult.data;
	if (![
		"uploaded",
		"mapping_required",
		"analyzing"
	].includes(job.status)) return json({ error: `Cannot analyze import in state: ${job.status}` }, 409);
	if (job.status === "uploaded") await transitionImportStatus(db, companyId, import_id, "analyzing");
	const file = await env.STORAGE.get(job.storage_key);
	if (!file) return json({ error: "Import file not found in storage" }, 404);
	const fileBuffer = await file.arrayBuffer();
	const adapterResult = resolveAdapter(job.source_format);
	if (!adapterResult.success) return json({ error: adapterResult.error }, 500);
	const adapter = adapterResult.data;
	let columnMapping;
	if (profile_id) {
		const profileResult = await getProfile(db, companyId, profile_id);
		if (profileResult.success && profileResult.data) {
			const fieldMappings = {};
			for (const m of profileResult.data.mappings) fieldMappings[m.source_column] = m.target_field;
			columnMapping = {
				fieldMappings,
				headerRow: 0,
				dataStartRow: 1
			};
		}
	}
	if (job.source_format === "excel" && !columnMapping && adapter.detectColumns) {
		const columnsResult = await adapter.detectColumns(fileBuffer);
		if (columnsResult.success && columnsResult.data) {
			const detected = columnsResult.data;
			await storeMappingState(db, companyId, job.id, {
				detected_columns: detected,
				auto_mapped: false,
				needs_user_input: true
			});
			const autoMapping = attemptAutoMapping(detected.columns);
			if (autoMapping && Object.keys(autoMapping.fieldMappings).length >= 3) {
				columnMapping = {
					...autoMapping,
					headerRow: detected.headerRow,
					dataStartRow: detected.headerRow + 1
				};
				await storeMappingState(db, companyId, job.id, {
					detected_columns: detected,
					auto_mapped: true,
					auto_mapping: autoMapping.fieldMappings,
					needs_user_input: false
				});
			} else {
				await transitionImportStatus(db, companyId, job.id, "mapping_required");
				return json({
					success: true,
					data: {
						id: job.id,
						status: "mapping_required",
						source_format: job.source_format,
						format_display_name: getFormatDisplayName(job.source_format),
						original_file_name: job.original_file_name,
						message: "Column mapping required. Please map your spreadsheet columns to timeplan fields.",
						detected_columns: detected
					}
				});
			}
		}
	}
	const parseResult = await adapter.parse({
		fileBuffer,
		fileName: job.original_file_name,
		importId: job.id,
		columnMapping
	});
	if (!parseResult.success) {
		await transitionImportStatus(db, companyId, job.id, "failed", parseResult.error);
		return json({
			success: false,
			error: `Parse failed: ${parseResult.error}`,
			data: {
				id: job.id,
				status: "failed"
			}
		}, 422);
	}
	const canonical = parseResult.data;
	const taskCount = canonical.items.filter((i) => i.itemType === "TASK" || i.itemType === "SUMMARY_TASK").length;
	const milestoneCount = canonical.items.filter((i) => i.itemType === "MILESTONE").length;
	const depCount = canonical.dependencies.length;
	await updateAnalysisResults(db, companyId, job.id, {
		records_detected: canonical.items.length,
		tasks_detected: taskCount,
		milestones_detected: milestoneCount,
		dependencies_detected: depCount
	});
	await storeCanonicalSnapshot(db, companyId, job.id, canonical);
	if (job.status === "mapping_required") await transitionImportStatus(db, companyId, job.id, "transforming");
	else await transitionImportStatus(db, companyId, job.id, "transforming");
	const finalJob = await getImportJob(db, companyId, job.id);
	return json({
		success: true,
		data: {
			id: job.id,
			status: finalJob.success ? finalJob.data.status : "transforming",
			source_format: job.source_format,
			format_display_name: getFormatDisplayName(job.source_format),
			tasks_detected: taskCount,
			milestones_detected: milestoneCount,
			dependencies_detected: depCount,
			records_detected: canonical.items.length,
			message: "File re-analyzed successfully. Ready for validation."
		}
	});
}
/**
* Handle submit_mapping — user provides column mapping for Excel files.
*/
async function handleSubmitMapping(db, companyId, user, body, clientIp) {
	const { import_id, field_mappings, header_row, data_start_row } = body;
	if (!import_id) return json({ error: "import_id is required" }, 400);
	if (!field_mappings || typeof field_mappings !== "object") return json({ error: "field_mappings is required (object: source_column → target_field)" }, 400);
	if (!Object.values(field_mappings).includes("name")) return json({ error: "Task name mapping is required. Please map at least one column to \"name\"." }, 400);
	const jobResult = await getImportJob(db, companyId, import_id);
	if (!jobResult.success) return json({ error: jobResult.error }, 404);
	const job = jobResult.data;
	if (job.status !== "mapping_required") return json({ error: `Cannot submit mapping for import in state: ${job.status}` }, 409);
	const columnMapping = {
		fieldMappings: field_mappings,
		headerRow: header_row ?? 0,
		dataStartRow: data_start_row ?? (header_row ?? 0) + 1
	};
	await storeMappingState(db, companyId, job.id, {
		user_mapping: field_mappings,
		header_row: columnMapping.headerRow,
		data_start_row: columnMapping.dataStartRow,
		submitted_at: (/* @__PURE__ */ new Date()).toISOString()
	});
	await logAudit(db, {
		userId: user.id,
		userEmail: user.email,
		action: "timeplan_import.mapping_submitted",
		entityType: "timeplan_import",
		entityId: job.id,
		newValue: {
			field_mappings,
			header_row: columnMapping.headerRow
		},
		ipAddress: clientIp
	});
	const file = await env.STORAGE.get(job.storage_key);
	if (!file) return json({ error: "Import file not found in storage" }, 404);
	const fileBuffer = await file.arrayBuffer();
	const adapterResult = resolveAdapter(job.source_format);
	if (!adapterResult.success) return json({ error: adapterResult.error }, 500);
	const parseResult = await adapterResult.data.parse({
		fileBuffer,
		fileName: job.original_file_name,
		importId: job.id,
		columnMapping
	});
	if (!parseResult.success) {
		await transitionImportStatus(db, companyId, job.id, "failed", parseResult.error);
		return json({
			success: false,
			error: `Parse failed with provided mapping: ${parseResult.error}`,
			data: {
				id: job.id,
				status: "failed"
			}
		}, 422);
	}
	const canonical = parseResult.data;
	const taskCount = canonical.items.filter((i) => i.itemType === "TASK" || i.itemType === "SUMMARY_TASK").length;
	const milestoneCount = canonical.items.filter((i) => i.itemType === "MILESTONE").length;
	const depCount = canonical.dependencies.length;
	await updateAnalysisResults(db, companyId, job.id, {
		records_detected: canonical.items.length,
		tasks_detected: taskCount,
		milestones_detected: milestoneCount,
		dependencies_detected: depCount
	});
	await storeCanonicalSnapshot(db, companyId, job.id, canonical);
	await transitionImportStatus(db, companyId, job.id, "transforming");
	return json({
		success: true,
		data: {
			id: job.id,
			status: "transforming",
			tasks_detected: taskCount,
			milestones_detected: milestoneCount,
			dependencies_detected: depCount,
			records_detected: canonical.items.length,
			message: "Mapping applied successfully. Ready for validation."
		}
	});
}
/**
* Handle save_profile — save current mapping as a reusable profile.
*/
async function handleSaveProfile(db, companyId, user, body) {
	const { import_id, profile_name, description } = body;
	if (!import_id) return json({ error: "import_id is required" }, 400);
	if (!profile_name || typeof profile_name !== "string" || profile_name.trim().length === 0) return json({ error: "profile_name is required" }, 400);
	const jobResult = await getImportJob(db, companyId, import_id);
	if (!jobResult.success) return json({ error: jobResult.error }, 404);
	const job = jobResult.data;
	if (!job.mapping_state) return json({ error: "No mapping state available to save as profile" }, 400);
	const mappingState = JSON.parse(job.mapping_state);
	const fieldMappings = mappingState.user_mapping || mappingState.auto_mapping;
	if (!fieldMappings || Object.keys(fieldMappings).length === 0) return json({ error: "No field mappings to save" }, 400);
	const createInput = {
		profile_name: profile_name.trim(),
		description: description || `Auto-saved from import of ${job.original_file_name}`,
		source_format: job.source_format,
		mappings: Object.entries(fieldMappings).map(([source, target], i) => ({
			source_column: source,
			target_field: target,
			sort_order: i
		}))
	};
	const profileResult = await createProfile(db, companyId, user.id, createInput);
	if (!profileResult.success) return json({ error: profileResult.error }, 409);
	await logAudit(db, {
		userId: user.id,
		userEmail: user.email,
		action: "timeplan_import.profile_created",
		entityType: "timeplan_import_profile",
		entityId: profileResult.data.profile.id,
		newValue: {
			profile_name: profile_name.trim(),
			source_format: job.source_format
		}
	});
	return json({
		success: true,
		data: {
			profile_id: profileResult.data.profile.id,
			profile_name: profileResult.data.profile.profile_name,
			message: "Import profile saved successfully."
		}
	});
}
/**
* TPI-6: Handle execute — execute the confirmed import.
* This is the production entry point for timeplan execution.
*
* Preconditions enforced:
* - Import exists and belongs to company
* - Import is in 'ready' state
* - transformed_snapshot exists and is valid
* - Project exists and belongs to company
* - Atomic state transition prevents concurrent execution
*/
async function handleExecute(db, companyId, user, body, clientIp) {
	await loadExecutionModules();
	const { import_id, project_id } = body;
	if (!import_id) return json({ error: "import_id is required" }, 400);
	if (!project_id) return json({ error: "project_id is required" }, 400);
	const result = await _executeTimeplanImport(db, {
		importId: import_id,
		companyId,
		projectId: project_id,
		userId: user.id,
		userEmail: user.email,
		ipAddress: clientIp
	});
	if (!result.success) return json({
		success: false,
		error: result.error
	}, 409);
	return json({
		success: true,
		data: {
			id: import_id,
			status: "completed",
			execution_summary: result.data,
			message: `Timeplan imported successfully: ${result.data.tasksCreated} tasks, ${result.data.dependenciesCreated} dependencies, ${result.data.milestonesCreated} milestones created.`
		}
	});
}
/**
* Handle cancel — cancel an active import job.
*/
async function handleCancel(db, companyId, user, body, clientIp) {
	const { import_id } = body;
	if (!import_id) return json({ error: "import_id is required" }, 400);
	const result = await cancelImportJob(db, companyId, import_id, "Cancelled by user");
	if (!result.success) return json({ error: result.error }, 409);
	await logAudit(db, {
		userId: user.id,
		userEmail: user.email,
		action: "timeplan_import.cancelled",
		entityType: "timeplan_import",
		entityId: import_id,
		ipAddress: clientIp
	});
	return json({
		success: true,
		data: {
			id: import_id,
			status: "failed",
			message: "Import cancelled."
		}
	});
}
/**
* TPI-5: Handle validate — run transformation + validation pipeline.
* Transitions: transforming → validating → preview_ready (or failed)
*
* This is the core TPI-5 pipeline:
*   canonical_snapshot → transform → validate → store results → preview_ready
*/
async function handleValidate(db, companyId, user, body, clientIp) {
	await loadTransformationModules();
	const { import_id } = body;
	if (!import_id) return json({ error: "import_id is required" }, 400);
	const jobResult = await getImportJob(db, companyId, import_id);
	if (!jobResult.success) return json({ error: jobResult.error }, 404);
	const job = jobResult.data;
	if (![
		"transforming",
		"mapping_required",
		"analyzing"
	].includes(job.status)) return json({ error: `Cannot validate import in state: ${job.status}. Expected: transforming, mapping_required, or analyzing.` }, 409);
	if (!job.canonical_snapshot) return json({ error: "No canonical snapshot available. File must be parsed first." }, 400);
	let canonical;
	try {
		canonical = JSON.parse(job.canonical_snapshot);
	} catch (err) {
		return json({ error: "Failed to parse canonical snapshot. File may need to be re-uploaded." }, 500);
	}
	if (job.status === "mapping_required" || job.status === "analyzing") {
		const transResult = await transitionImportStatus(db, companyId, import_id, "transforming");
		if (!transResult.success) return json({ error: `State transition failed: ${transResult.error}` }, 409);
	}
	const transformResult = _transformCanonicalTimeplan(canonical);
	if (!transformResult.success) {
		await transitionImportStatus(db, companyId, import_id, "failed", transformResult.error);
		return json({
			success: false,
			error: `Transformation failed: ${transformResult.error}`,
			data: {
				id: import_id,
				status: "failed"
			}
		}, 422);
	}
	await storeTransformedSnapshot(db, companyId, import_id, transformResult.timeplan);
	await logAudit(db, {
		userId: user.id,
		userEmail: user.email,
		action: "timeplan_import.transformation_completed",
		entityType: "timeplan_import",
		entityId: import_id,
		newValue: {
			items_normalized: transformResult.summary.itemsNormalized,
			duplicates_removed: transformResult.summary.duplicateDependenciesRemoved,
			warnings: transformResult.warnings.length
		},
		ipAddress: clientIp
	});
	await transitionImportStatus(db, companyId, import_id, "validating");
	const validationResult = _validateCanonicalTimeplan(transformResult.timeplan);
	await storeValidationResult(db, companyId, import_id, {
		valid: validationResult.valid,
		errors: validationResult.errors,
		warnings: validationResult.warnings,
		summary: validationResult.summary
	});
	await db.prepare(`
    UPDATE timeplan_imports SET error_count = ?, warning_count = ?, updated_at = ?
    WHERE id = ? AND company_id = ?
  `).bind(validationResult.errors.length, validationResult.warnings.length, (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19), import_id, companyId).run();
	const validationStatus = _determineValidationStatus(validationResult);
	if (validationStatus === "INVALID") {
		await transitionImportStatus(db, companyId, import_id, "failed", `Validation failed: ${validationResult.errors.length} blocking error(s)`);
		await logAudit(db, {
			userId: user.id,
			userEmail: user.email,
			action: "timeplan_import.validation_failed",
			entityType: "timeplan_import",
			entityId: import_id,
			newValue: {
				error_count: validationResult.errors.length,
				warning_count: validationResult.warnings.length,
				top_errors: validationResult.errors.slice(0, 5).map((e) => e.code)
			},
			ipAddress: clientIp
		});
		return json({
			success: true,
			data: {
				id: import_id,
				status: "failed",
				validation_status: validationStatus,
				preview: _generateFullImportPreview(transformResult.timeplan, validationResult, transformResult),
				message: `Validation failed with ${validationResult.errors.length} error(s). Please fix the issues and re-import.`
			}
		});
	}
	await transitionImportStatus(db, companyId, import_id, "preview_ready");
	await logAudit(db, {
		userId: user.id,
		userEmail: user.email,
		action: "timeplan_import.validation_completed",
		entityType: "timeplan_import",
		entityId: import_id,
		newValue: {
			validation_status: validationStatus,
			error_count: 0,
			warning_count: validationResult.warnings.length
		},
		ipAddress: clientIp
	});
	const preview = _generateFullImportPreview(transformResult.timeplan, validationResult, transformResult);
	await logAudit(db, {
		userId: user.id,
		userEmail: user.email,
		action: "timeplan_import.preview_generated",
		entityType: "timeplan_import",
		entityId: import_id,
		newValue: {
			total_tasks: preview.summary.totalItems,
			total_dependencies: preview.summary.dependencyCount
		},
		ipAddress: clientIp
	});
	return json({
		success: true,
		data: {
			id: import_id,
			status: "preview_ready",
			validation_status: validationStatus,
			preview,
			message: validationStatus === "VALID" ? "Validation successful. Review the preview and confirm when ready." : `Validation passed with ${validationResult.warnings.length} warning(s). Review and confirm.`
		}
	});
}
/**
* TPI-5: Handle get_preview — retrieve the preview for an import job.
* Reads from stored transformed_snapshot and validation_result.
*/
async function handleGetPreview(db, companyId, user, body) {
	await loadTransformationModules();
	const { import_id } = body;
	if (!import_id) return json({ error: "import_id is required" }, 400);
	const jobResult = await getImportJob(db, companyId, import_id);
	if (!jobResult.success) return json({ error: jobResult.error }, 404);
	const job = jobResult.data;
	if (![
		"preview_ready",
		"ready",
		"failed"
	].includes(job.status)) return json({ error: `Preview not available in state: ${job.status}. Run validation first.` }, 409);
	const snapshotStr = job.transformed_snapshot || job.canonical_snapshot;
	if (!snapshotStr) return json({ error: "No data snapshot available." }, 400);
	let timeplan;
	try {
		timeplan = JSON.parse(snapshotStr);
	} catch (err) {
		return json({ error: "Failed to parse data snapshot." }, 500);
	}
	let validationResult;
	if (job.validation_result) try {
		validationResult = JSON.parse(job.validation_result);
	} catch {
		validationResult = {
			valid: true,
			errors: [],
			warnings: [],
			summary: {
				totalItems: timeplan.items.length,
				validItems: timeplan.items.length,
				errorCount: 0,
				warningCount: 0
			}
		};
	}
	else validationResult = _validateCanonicalTimeplan(timeplan);
	const preview = _generateFullImportPreview(timeplan, validationResult);
	return json({
		success: true,
		data: {
			id: import_id,
			status: job.status,
			validation_status: preview.validationStatus,
			preview
		}
	});
}
/**
* TPI-5: Handle confirm_ready — user confirms the preview and moves to ready state.
* This is the final TPI-5 gate before TPI-6 execution.
*
* HARD BOUNDARY: This does NOT execute the import. It only marks it as ready.
* Actual execution belongs exclusively to TPI-6.
*/
async function handleConfirmReady(db, companyId, user, body, clientIp) {
	const { import_id } = body;
	if (!import_id) return json({ error: "import_id is required" }, 400);
	const jobResult = await getImportJob(db, companyId, import_id);
	if (!jobResult.success) return json({ error: jobResult.error }, 404);
	const job = jobResult.data;
	if (job.status !== "preview_ready") return json({ error: `Cannot confirm import in state: ${job.status}. Expected: preview_ready.` }, 409);
	const transResult = await transitionImportStatus(db, companyId, import_id, "ready");
	if (!transResult.success) return json({ error: `State transition failed: ${transResult.error}` }, 409);
	await logAudit(db, {
		userId: user.id,
		userEmail: user.email,
		action: "timeplan_import.ready_for_execution",
		entityType: "timeplan_import",
		entityId: import_id,
		newValue: {
			confirmed_by: user.email,
			tasks_detected: job.tasks_detected,
			dependencies_detected: job.dependencies_detected
		},
		ipAddress: clientIp
	});
	return json({
		success: true,
		data: {
			id: import_id,
			status: "ready",
			message: "Import confirmed and ready for execution. The timeplan will be imported when you proceed."
		}
	});
}
function generateId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
/**
* Attempt to auto-map common column name patterns to canonical fields.
* Returns a partial mapping if common patterns are found.
*/
function attemptAutoMapping(columns) {
	const mappings = {};
	const lowerColumns = columns.map((c) => c.toLowerCase().trim());
	for (const { target, patterns: pats } of [
		{
			target: "name",
			patterns: [
				"task name",
				"task_name",
				"name",
				"activity",
				"activity name",
				"description",
				"title",
				"work item"
			]
		},
		{
			target: "startDate",
			patterns: [
				"start",
				"start date",
				"start_date",
				"begin",
				"begin date",
				"planned start"
			]
		},
		{
			target: "finishDate",
			patterns: [
				"finish",
				"finish date",
				"finish_date",
				"end",
				"end date",
				"due date",
				"planned finish"
			]
		},
		{
			target: "durationDays",
			patterns: [
				"duration",
				"duration (days)",
				"days",
				"effort"
			]
		},
		{
			target: "percentComplete",
			patterns: [
				"% complete",
				"%complete",
				"percent complete",
				"progress",
				"completion"
			]
		},
		{
			target: "priority",
			patterns: ["priority", "prio"]
		},
		{
			target: "status",
			patterns: ["status", "state"]
		},
		{
			target: "ownerRaw",
			patterns: [
				"owner",
				"resource",
				"assigned to",
				"assignee",
				"resource names",
				"responsible"
			]
		},
		{
			target: "wbs",
			patterns: [
				"wbs",
				"wbs code",
				"outline number"
			]
		},
		{
			target: "outlineLevel",
			patterns: [
				"outline level",
				"level",
				"indent",
				"hierarchy"
			]
		},
		{
			target: "notes",
			patterns: [
				"notes",
				"comments",
				"remarks"
			]
		},
		{
			target: "category",
			patterns: [
				"category",
				"type",
				"task type"
			]
		},
		{
			target: "externalTaskId",
			patterns: [
				"id",
				"task id",
				"uid",
				"unique id"
			]
		},
		{
			target: "departmentRaw",
			patterns: [
				"department",
				"dept",
				"team",
				"group"
			]
		},
		{
			target: "constraintType",
			patterns: ["constraint", "constraint type"]
		},
		{
			target: "constraintDate",
			patterns: ["constraint date", "deadline"]
		}
	]) for (let i = 0; i < lowerColumns.length; i++) if (pats.includes(lowerColumns[i]) && !Object.values(mappings).includes(target)) {
		mappings[columns[i]] = target;
		break;
	}
	if (Object.keys(mappings).length === 0) return null;
	return { fieldMappings: mappings };
}
/**
* TPI-7: Handle reconcile — run reconciliation against existing project tasks.
*
* Prerequisites:
* - Import must be in 'completed' or 'reconciliation_ready' or 'update_failed' state
* - Import must have a transformed_snapshot
* - Project must have existing tasks
*/
async function handleReconcile(db, companyId, user, body, clientIp) {
	await loadReconciliationModules();
	const { import_id, project_id } = body;
	if (!import_id) return json({ error: "import_id is required" }, 400);
	if (!project_id) return json({ error: "project_id is required" }, 400);
	const result = await _runReconciliation(db, {
		importId: import_id,
		projectId: project_id,
		companyId,
		userId: user.id,
		userEmail: user.email,
		ipAddress: clientIp
	});
	if (!result.success) return json({
		success: false,
		error: result.error
	}, 409);
	return json({
		success: true,
		data: {
			id: import_id,
			status: "reconciliation_ready",
			reconciliation: result.data,
			message: `Reconciliation complete: ${result.data.summary.newTasks} new, ${result.data.summary.modifiedTasks} modified, ${result.data.summary.unchangedTasks} unchanged, ${result.data.summary.removedCandidates} removed, ${result.data.summary.conflicts} conflicts.`
		}
	});
}
/**
* TPI-7: Handle get_reconciliation — retrieve stored reconciliation result.
*/
async function handleGetReconciliation(db, companyId, user, body) {
	await loadReconciliationModules();
	const { import_id } = body;
	if (!import_id) return json({ error: "import_id is required" }, 400);
	const result = await _getReconciliation(db, companyId, import_id);
	if (!result.success) return json({
		success: false,
		error: result.error
	}, 404);
	return json({
		success: true,
		data: {
			id: import_id,
			reconciliation: result.data
		}
	});
}
/**
* TPI-7: Handle confirm_reconciliation — user confirms the proposed changes.
* Blocks if there are unresolved conflicts.
*/
async function handleConfirmReconciliation(db, companyId, user, body, clientIp) {
	await loadReconciliationModules();
	const { import_id } = body;
	if (!import_id) return json({ error: "import_id is required" }, 400);
	const result = await _confirmReconciliation(db, {
		importId: import_id,
		companyId,
		userId: user.id,
		userEmail: user.email,
		ipAddress: clientIp
	});
	if (!result.success) return json({
		success: false,
		error: result.error
	}, 409);
	return json({
		success: true,
		data: {
			id: import_id,
			status: "reconciliation_confirmed",
			message: "Reconciliation confirmed. Ready to apply changes."
		}
	});
}
/**
* TPI-7: Handle apply_reconciliation — atomically apply the confirmed changes.
*
* Concurrency: Only one apply request can succeed (state transition guard).
* Idempotency: Returns error if already applied.
*/
async function handleApplyReconciliation(db, companyId, user, body, clientIp) {
	await loadReconciliationModules();
	const { import_id, project_id } = body;
	if (!import_id) return json({ error: "import_id is required" }, 400);
	if (!project_id) return json({ error: "project_id is required" }, 400);
	const result = await _applyConfirmedReconciliation(db, {
		importId: import_id,
		projectId: project_id,
		companyId,
		userId: user.id,
		userEmail: user.email,
		ipAddress: clientIp
	});
	if (!result.success) return json({
		success: false,
		error: result.error
	}, 409);
	return json({
		success: true,
		data: {
			id: import_id,
			status: "update_completed",
			apply_result: result.data,
			message: `Reconciliation applied successfully: ${result.data.tasksCreated} created, ${result.data.tasksUpdated} updated, ${result.data.tasksRemoved} removed.`
		}
	});
}
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/timeplan-import@_@ts
var page = () => timeplan_import_exports;
//#endregion
export { page };
