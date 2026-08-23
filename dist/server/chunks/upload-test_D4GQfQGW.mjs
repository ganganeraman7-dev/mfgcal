globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { n as getClientIp, r as logAudit } from "./audit_BpYC0cKo.mjs";
import { r as IMPORT_FILE_LIMITS } from "./types_Cy2r8sKf.mjs";
import { n as createImportJob } from "./import-job-service_B8L_T1Sb.mjs";
import { t as detectFormat } from "./format-detection-service_CZhVTZZ4.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/upload-test.ts
var upload_test_exports = /* @__PURE__ */ __exportAll({
	POST: () => POST,
	prerender: () => false
});
var json = (data, status = 200) => new Response(JSON.stringify(data), {
	status,
	headers: { "Content-Type": "application/json" }
});
var TPI_ALLOWED_EXTENSIONS = [
	".xlsx",
	".xls",
	".xml",
	".mpp"
];
function extractExtension(fileName) {
	const lastDot = fileName.lastIndexOf(".");
	if (lastDot === -1) return "";
	return fileName.slice(lastDot).toLowerCase();
}
function generateStorageKey(companyId, projectId, importId, fileName) {
	const ext = extractExtension(fileName);
	return `timeplan-imports/${companyId}/${projectId}/${importId}_${Date.now()}${ext}`;
}
function generateId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
function getFormatDisplayName(format) {
	switch (format) {
		case "excel": return "Excel";
		case "microsoft_project_xml": return "Microsoft Project XML";
		case "microsoft_project_mpp": return "Microsoft Project";
		default: return format;
	}
}
var POST = async ({ locals, request }) => {
	try {
		const user = locals.user;
		if (!user) return json({ error: "Unauthorized" }, 401);
		if (!user.company_id) return json({ error: "No workspace" }, 403);
		const can = locals.can;
		if (!can || !can("timeplan_import", "create")) return json({ error: "Forbidden. Insufficient permissions to create imports." }, 403);
		const db = env.DB;
		const companyId = user.company_id;
		const clientIp = getClientIp(request);
		if (!(request.headers.get("content-type") || "").includes("multipart/form-data")) return json({ error: "Expected multipart/form-data" }, 400);
		const formData = await request.formData();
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
		if (!extension || !TPI_ALLOWED_EXTENSIONS.includes(extension)) return json({ error: `Unsupported file type: ${extension || "none"}. Supported: .xlsx, .xls, .xml, .mpp` }, 415);
		if (!await db.prepare(`SELECT id, project_name FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first()) return json({ error: "Project not found or access denied" }, 404);
		let fileBuffer;
		try {
			fileBuffer = await file.arrayBuffer();
		} catch (readErr) {
			return json({ error: "Failed to read uploaded file." }, 400);
		}
		const formatResult = await detectFormat(fileName, fileBuffer);
		if (!formatResult.success) return json({ error: formatResult.error }, 422);
		const detectedFormat = formatResult.data.format;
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
			console.error("[TPI] R2 storage put failed:", storageErr);
			return json({ error: "Failed to store uploaded file. Please try again." }, 503);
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
			console.error("[TPI] createImportJob failed:", dbErr);
			try {
				await env.STORAGE.delete(storageKey);
			} catch (_) {}
			return json({ error: "Failed to create import record. Please try again." }, 503);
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
		} catch (_) {}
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
	} catch (err) {
		console.error("[TPI] Upload endpoint fatal error:", err?.message, err?.stack);
		return json({ error: `Upload failed: ${err?.message || "Unknown error"}` }, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/upload-test@_@ts
var page = () => upload_test_exports;
//#endregion
export { page };
