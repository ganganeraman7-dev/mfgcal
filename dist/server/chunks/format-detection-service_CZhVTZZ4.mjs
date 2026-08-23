globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as ALL_ALLOWED_EXTENSIONS, t as ALLOWED_EXTENSIONS } from "./types_Cy2r8sKf.mjs";
//#region src/lib/timeplan-import/format-detection-service.ts
/** MS Project XML namespace that must appear in the root element */
var MS_PROJECT_XML_NAMESPACE = "http://schemas.microsoft.com/project";
/** MS Project XML root element tag */
var MS_PROJECT_XML_ROOT_TAG = "<Project";
/** ZIP magic bytes (Excel .xlsx is a ZIP archive) */
var ZIP_MAGIC = new Uint8Array([
	80,
	75,
	3,
	4
]);
/** OLE2 Compound Document magic bytes (.xls, .mpp) */
var OLE2_MAGIC = new Uint8Array([
	208,
	207,
	17,
	224,
	161,
	177,
	26,
	225
]);
/**
* Detect the import source format from file name and optional content.
*
* @param fileName - Original file name (used for extension detection)
* @param fileBuffer - Optional file content (used for XML disambiguation)
* @returns ServiceResult with the detected format or an error
*/
async function detectFormat(fileName, fileBuffer) {
	const extension = extractExtension(fileName);
	if (!extension) return {
		success: false,
		error: "File has no extension"
	};
	if (!ALL_ALLOWED_EXTENSIONS.includes(extension)) return {
		success: false,
		error: `Unsupported file extension: ${extension}. Allowed: ${ALL_ALLOWED_EXTENSIONS.join(", ")}`
	};
	const format = getFormatFromExtension(extension);
	if (!format) return {
		success: false,
		error: `Cannot determine format for extension: ${extension}`
	};
	if (extension === ".xml") {
		if (!fileBuffer) return {
			success: true,
			data: {
				format: "microsoft_project_xml",
				extension,
				contentVerified: false,
				confidence: "medium"
			}
		};
		if (!await verifyMsProjectXml(fileBuffer)) return {
			success: false,
			error: "XML file is not a valid Microsoft Project XML file. Expected root element <Project> with Microsoft Project namespace."
		};
		return {
			success: true,
			data: {
				format: "microsoft_project_xml",
				extension,
				contentVerified: true,
				confidence: "high"
			}
		};
	}
	let contentVerified = false;
	if (fileBuffer) contentVerified = verifyMagicBytes(extension, fileBuffer);
	return {
		success: true,
		data: {
			format,
			extension,
			contentVerified,
			confidence: contentVerified ? "high" : "medium"
		}
	};
}
/**
* Extract the file extension (lowercase, with leading dot).
*/
function extractExtension(fileName) {
	const lastDot = fileName.lastIndexOf(".");
	if (lastDot === -1 || lastDot === fileName.length - 1) return null;
	return fileName.slice(lastDot).toLowerCase();
}
/**
* Map a file extension to its ImportSourceFormat.
*/
function getFormatFromExtension(extension) {
	for (const [format, extensions] of Object.entries(ALLOWED_EXTENSIONS)) if (extensions.includes(extension)) return format;
	return null;
}
/**
* Verify that an XML file is Microsoft Project XML by checking
* the root element and namespace declaration.
*
* Reads the first ~4KB of the file to find the root element.
* Does NOT fully parse the XML.
*/
async function verifyMsProjectXml(fileBuffer) {
	const slice = fileBuffer.slice(0, 4096);
	const content = new TextDecoder("utf-8", { fatal: false }).decode(slice).replace(/^\uFEFF/, "");
	const hasRootTag = content.includes(MS_PROJECT_XML_ROOT_TAG);
	const hasNamespace = content.includes(MS_PROJECT_XML_NAMESPACE);
	return hasRootTag && hasNamespace;
}
/**
* Verify file magic bytes match expected format.
* Used for confidence boosting (not required for detection).
*/
function verifyMagicBytes(extension, fileBuffer) {
	if (fileBuffer.byteLength < 8) return false;
	const header = new Uint8Array(fileBuffer.slice(0, 8));
	switch (extension) {
		case ".xlsx": return matchesMagic(header, ZIP_MAGIC);
		case ".xls": return matchesMagic(header, OLE2_MAGIC);
		case ".mpp": return matchesMagic(header, OLE2_MAGIC);
		default: return false;
	}
}
/**
* Check if file header starts with expected magic bytes.
*/
function matchesMagic(header, magic) {
	if (header.length < magic.length) return false;
	for (let i = 0; i < magic.length; i++) if (header[i] !== magic[i]) return false;
	return true;
}
//#endregion
export { detectFormat as t };
