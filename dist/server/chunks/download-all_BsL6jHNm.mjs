globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { f as resolveAccessType } from "./rbac_Q9gMpFWR.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/zip-builder.ts
var ZipBuilder = class {
	entries = [];
	/** Add a file to the archive. `name` supports folder paths using '/'. */
	addFile(name, data) {
		const uint8 = data instanceof Uint8Array ? data : new Uint8Array(data);
		this.entries.push({
			name,
			data: uint8
		});
	}
	/** Build the complete ZIP file and return as ArrayBuffer. */
	build() {
		const encoder = new TextEncoder();
		const localHeaders = [];
		const centralHeaders = [];
		let localOffset = 0;
		for (const entry of this.entries) {
			const nameBytes = encoder.encode(entry.name);
			const crc = crc32(entry.data);
			const fileSize = entry.data.length;
			const localHeader = new ArrayBuffer(30 + nameBytes.length);
			const lv = new DataView(localHeader);
			lv.setUint32(0, 67324752, true);
			lv.setUint16(4, 20, true);
			lv.setUint16(6, 0, true);
			lv.setUint16(8, 0, true);
			lv.setUint16(10, 0, true);
			lv.setUint16(12, 0, true);
			lv.setUint32(14, crc, true);
			lv.setUint32(18, fileSize, true);
			lv.setUint32(22, fileSize, true);
			lv.setUint16(26, nameBytes.length, true);
			lv.setUint16(28, 0, true);
			new Uint8Array(localHeader).set(nameBytes, 30);
			localHeaders.push(new Uint8Array(localHeader));
			localHeaders.push(entry.data);
			const centralHeader = new ArrayBuffer(46 + nameBytes.length);
			const cv = new DataView(centralHeader);
			cv.setUint32(0, 33639248, true);
			cv.setUint16(4, 20, true);
			cv.setUint16(6, 20, true);
			cv.setUint16(8, 0, true);
			cv.setUint16(10, 0, true);
			cv.setUint16(12, 0, true);
			cv.setUint16(14, 0, true);
			cv.setUint32(16, crc, true);
			cv.setUint32(20, fileSize, true);
			cv.setUint32(24, fileSize, true);
			cv.setUint16(28, nameBytes.length, true);
			cv.setUint16(30, 0, true);
			cv.setUint16(32, 0, true);
			cv.setUint16(34, 0, true);
			cv.setUint16(36, 0, true);
			cv.setUint32(38, 0, true);
			cv.setUint32(42, localOffset, true);
			new Uint8Array(centralHeader).set(nameBytes, 46);
			centralHeaders.push(new Uint8Array(centralHeader));
			localOffset += 30 + nameBytes.length + fileSize;
		}
		const centralDirOffset = localOffset;
		let centralDirSize = 0;
		for (const ch of centralHeaders) centralDirSize += ch.length;
		const eocd = /* @__PURE__ */ new ArrayBuffer(22);
		const ev = new DataView(eocd);
		ev.setUint32(0, 101010256, true);
		ev.setUint16(4, 0, true);
		ev.setUint16(6, 0, true);
		ev.setUint16(8, this.entries.length, true);
		ev.setUint16(10, this.entries.length, true);
		ev.setUint32(12, centralDirSize, true);
		ev.setUint32(16, centralDirOffset, true);
		ev.setUint16(20, 0, true);
		const totalSize = localOffset + centralDirSize + 22;
		const result = new Uint8Array(totalSize);
		let offset = 0;
		for (const lh of localHeaders) {
			result.set(lh, offset);
			offset += lh.length;
		}
		for (const ch of centralHeaders) {
			result.set(ch, offset);
			offset += ch.length;
		}
		result.set(new Uint8Array(eocd), offset);
		return result.buffer;
	}
};
/**
* CRC-32 implementation (standard polynomial 0xEDB88320).
*/
function crc32(data) {
	let crc = 4294967295;
	for (let i = 0; i < data.length; i++) {
		crc ^= data[i];
		for (let j = 0; j < 8; j++) crc = crc >>> 1 ^ (crc & 1 ? 3988292384 : 0);
	}
	return (crc ^ 4294967295) >>> 0;
}
//#endregion
//#region src/pages/workspace/rfqs/[id]/documents/download-all.ts
var download_all_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	prerender: () => false
});
/** Map department_code to folder name in the ZIP */
var DEPT_CODE_TO_FOLDER = {
	PD: "Product Development",
	MFG_ENG: "Manufacturing Engineering",
	TOOL_ENG: "Tool Engineering",
	MATERIAL: "Material",
	SOURCING: "Sourcing",
	PRICING: "Customer Pricing",
	MGMT: "Management"
};
var GET = async ({ params, locals }) => {
	const db = env.DB;
	const storage = env.STORAGE;
	const user = locals.user;
	if (!user) return new Response("Unauthorized", { status: 401 });
	const rfqId = params.id;
	if (!rfqId) return new Response("Missing RFQ ID", { status: 400 });
	const companyId = user.company_id;
	if (!companyId) return new Response("No company context", { status: 403 });
	const userAccessType = resolveAccessType(user);
	let isWorkflowParticipant = [
		"admin",
		"management",
		"business_development",
		"product_development",
		"customer_pricing"
	].includes(userAccessType);
	if (!isWorkflowParticipant) {
		const DEPT_REVIEWER_ROLES = [
			"manufacturing_engineering",
			"tool_engineering",
			"material",
			"sourcing"
		];
		try {
			isWorkflowParticipant = ((await db.prepare(`SELECT COUNT(*) as cnt FROM workflow_template_steps wts
         JOIN workflow_templates wt ON wts.template_id = wt.id
         JOIN departments d ON wts.department_id = d.id
         WHERE wt.company_id = ? AND wt.is_active = 1
           AND LOWER(REPLACE(d.department_name, ' ', '_')) = ?`).bind(companyId, userAccessType).first())?.cnt || 0) > 0 || DEPT_REVIEWER_ROLES.includes(userAccessType);
		} catch {
			isWorkflowParticipant = DEPT_REVIEWER_ROLES.includes(userAccessType);
		}
	}
	if (!isWorkflowParticipant) return new Response("Forbidden: You do not have access to download documents", { status: 403 });
	const rfq = await db.prepare("SELECT id, rfq_number FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq) return new Response("RFQ not found", { status: 404 });
	const { results: docs } = await db.prepare(`SELECT d.*, dept.department_code, dept.department_name
     FROM documents d
     LEFT JOIN departments dept ON d.department_id = dept.id
     WHERE d.rfq_id = ? AND d.company_id = ?
     ORDER BY d.source_type, dept.sort_order, d.created_at`).bind(rfqId, companyId).all();
	if (!docs || docs.length === 0) return new Response("No documents found for this RFQ", { status: 404 });
	const zip = new ZipBuilder();
	const folderFileNames = {};
	for (const doc of docs) {
		let folder;
		if (doc.source_type === "customer") folder = "Customer Documents";
		else if (doc.department_code && DEPT_CODE_TO_FOLDER[doc.department_code]) folder = DEPT_CODE_TO_FOLDER[doc.department_code];
		else if (doc.department_name) folder = doc.department_name;
		else folder = "Other";
		if (!folderFileNames[folder]) folderFileNames[folder] = /* @__PURE__ */ new Set();
		let fileName = doc.original_name || doc.file_name;
		if (folderFileNames[folder].has(fileName)) {
			const dotIdx = fileName.lastIndexOf(".");
			const base = dotIdx > 0 ? fileName.slice(0, dotIdx) : fileName;
			const extPart = dotIdx > 0 ? fileName.slice(dotIdx) : "";
			let counter = 2;
			while (folderFileNames[folder].has(`${base}_${counter}${extPart}`)) counter++;
			fileName = `${base}_${counter}${extPart}`;
		}
		folderFileNames[folder].add(fileName);
		const object = await storage.get(doc.storage_path);
		if (!object) continue;
		const data = new Uint8Array(await object.arrayBuffer());
		zip.addFile(`${folder}/${fileName}`, data);
	}
	const zipBuffer = zip.build();
	const rfqNumber = rfq.rfq_number || rfqId.slice(0, 8);
	return new Response(zipBuffer, { headers: {
		"Content-Type": "application/zip",
		"Content-Disposition": `attachment; filename="RFQ_${rfqNumber}_documents.zip"`,
		"Content-Length": String(zipBuffer.byteLength),
		"Cache-Control": "no-store"
	} });
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/download-all@_@ts
var page = () => download_all_exports;
//#endregion
export { page };
