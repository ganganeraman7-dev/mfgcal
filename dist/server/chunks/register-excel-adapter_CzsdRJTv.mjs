globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as utils, t as readSync } from "./xlsx_DynDGmc_.mjs";
import { t as adapterRegistry } from "./adapter-registry_DOKko4Wv.mjs";
//#region src/lib/timeplan-import/adapters/excel-adapter.ts
/**
* TPI-3: Excel Timeplan Import Adapter
*
* Parses .xlsx and .xls files into CanonicalTimeplan.
* Implements the TimeplanImportAdapter interface from TPI-2.
*
* Architecture:
*   Excel File (.xlsx/.xls)
*       ↓
*   Workbook Reading (SheetJS)
*       ↓
*   Header Detection (deterministic rules)
*       ↓
*   Column Detection (alias matching)
*       ↓
*   Row Normalization
*       ↓
*   CanonicalTimeplan
*
* Responsibilities:
*   - Parse Excel files into CanonicalTimeplan
*   - Detect header rows deterministically
*   - Map columns to canonical fields
*   - Normalize dates, durations, priorities, statuses
*   - Generate deterministic external IDs
*   - Detect hierarchy from outline levels/WBS/indentation
*   - Detect milestones from explicit flags or zero duration
*   - Parse dependencies from predecessor columns
*   - Handle multiple worksheets deterministically
*
* Does NOT:
*   - Access the database
*   - Create project_tasks
*   - Write to any external service
*   - Implement scheduling or dependency calculation
*   - Modify any TPI-2 generic services
*
* Library: xlsx@0.18.5 (SheetJS Community Edition)
*   - Supports .xlsx (ZIP-based) and .xls (OLE2 binary)
*   - Pure JavaScript, runs in Cloudflare Workers
*   - MIT licensed
*/
/**
* Adapter-level limits to prevent unbounded resource consumption.
* These are in addition to the global IMPORT_FILE_LIMITS from types.ts.
*/
var EXCEL_ADAPTER_LIMITS = {
	/** Maximum number of worksheets to inspect */
	MAX_WORKSHEETS: 50,
	/** Maximum rows to process per worksheet */
	MAX_ROWS: 1e4,
	/** Maximum columns to process */
	MAX_COLUMNS: 100,
	/** Maximum cells total (rows × columns) to guard against memory exhaustion */
	MAX_CELLS: 5e5,
	/** Maximum rows to scan for header detection */
	MAX_HEADER_SCAN_ROWS: 20,
	/** Number of sample rows for column detection preview */
	SAMPLE_ROW_COUNT: 5
};
/**
* Header Detection Strategy (Deterministic):
*
* 1. Scan the first MAX_HEADER_SCAN_ROWS rows of the active worksheet.
* 2. For each row, count how many cells match known timeplan column aliases.
* 3. The row with the highest match count (minimum 3 matches) is the header.
* 4. If no row meets the threshold, return HEADER_NOT_FOUND error.
*
* This handles:
*   - Title rows above the header (company name, report title)
*   - Blank rows before the header
*   - Metadata rows (date generated, author, etc.)
*   - The header is NOT assumed to be row 1.
*
* Known aliases are case-insensitive and trimmed.
*/
/**
* Maps canonical field names to known Excel column header aliases.
* Used for both header detection (does this row look like a header?)
* and column mapping (which canonical field does this column map to?).
*/
var COLUMN_ALIASES = {
	name: [
		"task",
		"task name",
		"task_name",
		"taskname",
		"activity",
		"activity name",
		"activity_name",
		"activityname",
		"description",
		"item",
		"item name",
		"work item",
		"name",
		"title",
		"subject"
	],
	startDate: [
		"start",
		"start date",
		"start_date",
		"startdate",
		"begin",
		"begin date",
		"begin_date",
		"planned start",
		"planned_start",
		"from",
		"from date"
	],
	finishDate: [
		"finish",
		"finish date",
		"finish_date",
		"finishdate",
		"end",
		"end date",
		"end_date",
		"enddate",
		"due",
		"due date",
		"due_date",
		"duedate",
		"planned finish",
		"planned_finish",
		"to",
		"to date",
		"complete by"
	],
	durationDays: [
		"duration",
		"duration (days)",
		"duration days",
		"duration_days",
		"dur",
		"dur.",
		"days",
		"effort",
		"work days",
		"estimated duration"
	],
	predecessors: [
		"predecessor",
		"predecessors",
		"predecessor id",
		"pred",
		"preds",
		"depends on",
		"dependencies",
		"dependency",
		"after",
		"follows"
	],
	departmentRaw: [
		"department",
		"dept",
		"dept.",
		"team",
		"group",
		"section",
		"division",
		"area",
		"function"
	],
	ownerRaw: [
		"owner",
		"assigned to",
		"assigned",
		"assignee",
		"resource",
		"resource name",
		"resource_name",
		"responsible",
		"lead",
		"person",
		"who"
	],
	priority: [
		"priority",
		"prio",
		"urgency",
		"importance",
		"level"
	],
	status: [
		"status",
		"state",
		"progress",
		"task status",
		"condition"
	],
	percentComplete: [
		"% complete",
		"%complete",
		"percent complete",
		"percent_complete",
		"completion",
		"% done",
		"progress %",
		"complete %",
		"pct complete",
		"pct"
	],
	outlineLevel: [
		"outline level",
		"outline_level",
		"level",
		"indent",
		"indent level",
		"depth",
		"hierarchy level"
	],
	wbs: [
		"wbs",
		"wbs code",
		"wbs_code",
		"outline number",
		"outline_number",
		"id",
		"task id",
		"task_id",
		"number",
		"no",
		"no.",
		"#",
		"seq"
	],
	notes: [
		"notes",
		"note",
		"comments",
		"comment",
		"remarks",
		"remark",
		"memo",
		"details"
	],
	milestone: [
		"milestone",
		"is milestone",
		"is_milestone",
		"milestones",
		"type",
		"task type"
	],
	category: [
		"category",
		"phase",
		"stage",
		"work package",
		"work_package",
		"package"
	],
	constraintType: [
		"constraint",
		"constraint type",
		"constraint_type",
		"scheduling constraint"
	],
	constraintDate: [
		"constraint date",
		"constraint_date",
		"deadline"
	],
	parentId: [
		"parent",
		"parent id",
		"parent_id",
		"parent task",
		"summary task",
		"belongs to"
	]
};
/**
* All known aliases flattened into a Set for quick header row detection.
*/
var ALL_KNOWN_ALIASES = new Set(Object.values(COLUMN_ALIASES).flat().map((a) => a.toLowerCase().trim()));
/**
* Minimum number of recognized column headers to consider a row as the header row.
* Lower threshold = more flexible but higher false-positive risk.
*/
var MIN_HEADER_MATCHES = 3;
/**
* Priority normalization map (case-insensitive).
*/
var PRIORITY_MAP = {
	"critical": "critical",
	"crit": "critical",
	"urgent": "critical",
	"p1": "critical",
	"1": "critical",
	"highest": "critical",
	"high": "high",
	"h": "high",
	"p2": "high",
	"2": "high",
	"important": "high",
	"medium": "medium",
	"med": "medium",
	"m": "medium",
	"normal": "medium",
	"p3": "medium",
	"3": "medium",
	"moderate": "medium",
	"standard": "medium",
	"low": "low",
	"l": "low",
	"p4": "low",
	"4": "low",
	"minor": "low",
	"lowest": "low",
	"p5": "low",
	"5": "low"
};
/**
* Status normalization map (case-insensitive).
*/
var STATUS_MAP = {
	"not started": "not_started",
	"not_started": "not_started",
	"pending": "not_started",
	"open": "not_started",
	"new": "not_started",
	"todo": "not_started",
	"to do": "not_started",
	"planned": "not_started",
	"queued": "not_started",
	"future": "not_started",
	"not begun": "not_started",
	"ready": "not_started",
	"in progress": "in_progress",
	"in_progress": "in_progress",
	"active": "in_progress",
	"started": "in_progress",
	"ongoing": "in_progress",
	"wip": "in_progress",
	"working": "in_progress",
	"in work": "in_progress",
	"underway": "in_progress",
	"completed": "completed",
	"complete": "completed",
	"done": "completed",
	"finished": "completed",
	"closed": "completed",
	"100%": "completed",
	"delivered": "completed",
	"skipped": "skipped",
	"skip": "skipped",
	"cancelled": "skipped",
	"canceled": "skipped",
	"deferred": "skipped",
	"n/a": "skipped",
	"na": "skipped",
	"not applicable": "skipped",
	"removed": "skipped",
	"blocked": "blocked",
	"on hold": "blocked",
	"on_hold": "blocked",
	"hold": "blocked",
	"waiting": "blocked",
	"stuck": "blocked",
	"impediment": "blocked",
	"paused": "blocked"
};
var CONSTRAINT_MAP = {
	"none": "none",
	"asap": "none",
	"as soon as possible": "none",
	"mso": "MSO",
	"must start on": "MSO",
	"mfo": "MFO",
	"must finish on": "MFO",
	"snet": "SNET",
	"start no earlier than": "SNET",
	"fnlt": "FNLT",
	"finish no later than": "FNLT"
};
/**
* Structured error codes for the Excel adapter.
* These provide machine-readable error identification without
* creating a competing error model — they are used within
* ServiceResult.error strings.
*/
var ADAPTER_ERRORS = {
	INVALID_EXCEL_FILE: "INVALID_EXCEL_FILE",
	EMPTY_WORKBOOK: "EMPTY_WORKBOOK",
	NO_USABLE_SHEET: "NO_USABLE_SHEET",
	HEADER_NOT_FOUND: "HEADER_NOT_FOUND",
	REQUIRED_COLUMN_MISSING: "REQUIRED_COLUMN_MISSING",
	INVALID_DATE: "INVALID_DATE",
	INVALID_TASK_ROW: "INVALID_TASK_ROW",
	INVALID_DEPENDENCY_REFERENCE: "INVALID_DEPENDENCY_REFERENCE",
	DUPLICATE_EXTERNAL_ID: "DUPLICATE_EXTERNAL_ID",
	EXCEEDS_LIMITS: "EXCEEDS_LIMITS"
};
/**
* ExcelAdapter — Implements TimeplanImportAdapter for .xlsx and .xls files.
*
* Stateless: no stored references to DB or services.
* Deterministic: same input produces the same output.
* Pure: no side effects, no network/DB/FS access.
*/
var ExcelAdapter = class {
	supportedExtensions = [".xlsx", ".xls"];
	formatName = "Microsoft Excel";
	sourceFormat = "excel";
	/**
	* Quick validation that the file is a valid Excel workbook.
	* Checks magic bytes and attempts minimal parse.
	*/
	async canParse(fileBuffer, fileName) {
		const ext = fileName.lastIndexOf(".") >= 0 ? fileName.slice(fileName.lastIndexOf(".")).toLowerCase() : "";
		if (!this.supportedExtensions.includes(ext)) return false;
		if (fileBuffer.byteLength < 100) return false;
		const header = new Uint8Array(fileBuffer.slice(0, 8));
		const isZip = header[0] === 80 && header[1] === 75 && header[2] === 3 && header[3] === 4;
		const isOLE2 = header[0] === 208 && header[1] === 207 && header[2] === 17 && header[3] === 224;
		if (ext === ".xlsx" && !isZip) return false;
		if (ext === ".xls" && !isOLE2) return false;
		try {
			return readSync(fileBuffer, {
				type: "array",
				bookSheets: true
			}).SheetNames.length > 0;
		} catch {
			return false;
		}
	}
	/**
	* Detect column headers from the Excel file.
	* Returns available columns for the mapping UI.
	*/
	async detectColumns(fileBuffer) {
		let workbook;
		try {
			workbook = readSync(fileBuffer, {
				type: "array",
				cellDates: true
			});
		} catch (e) {
			return {
				success: false,
				error: `${ADAPTER_ERRORS.INVALID_EXCEL_FILE}: Failed to parse Excel file: ${e.message || "unknown error"}`
			};
		}
		if (!workbook.SheetNames || workbook.SheetNames.length === 0) return {
			success: false,
			error: `${ADAPTER_ERRORS.EMPTY_WORKBOOK}: Workbook contains no worksheets`
		};
		const sheetName = selectBestSheet(workbook);
		if (!sheetName) return {
			success: false,
			error: `${ADAPTER_ERRORS.NO_USABLE_SHEET}: No usable worksheet found`
		};
		const sheet = workbook.Sheets[sheetName];
		const rows = sheetToRows(sheet);
		if (rows.length === 0) return {
			success: false,
			error: `${ADAPTER_ERRORS.NO_USABLE_SHEET}: Selected worksheet is empty`
		};
		const headerResult = detectHeaderRow(rows);
		if (!headerResult) return {
			success: false,
			error: `${ADAPTER_ERRORS.HEADER_NOT_FOUND}: Could not identify a header row in the first ${EXCEL_ADAPTER_LIMITS.MAX_HEADER_SCAN_ROWS} rows`
		};
		const { rowIndex: headerRow, headers } = headerResult;
		const dataStartRow = headerRow + 1;
		const sampleRows = [];
		for (let i = dataStartRow; i < Math.min(dataStartRow + EXCEL_ADAPTER_LIMITS.SAMPLE_ROW_COUNT, rows.length); i++) {
			const row = rows[i];
			if (!row || isEmptyRow(row)) continue;
			const record = {};
			for (let col = 0; col < headers.length; col++) {
				const header = headers[col];
				if (header) record[header] = cellToString(row[col]);
			}
			sampleRows.push(record);
		}
		let totalRows = 0;
		for (let i = dataStartRow; i < rows.length; i++) if (rows[i] && !isEmptyRow(rows[i])) totalRows++;
		return {
			success: true,
			data: {
				headerRow,
				columns: headers.filter((h) => h.length > 0),
				sampleRows,
				totalRows
			}
		};
	}
	/**
	* Parse the Excel file into a CanonicalTimeplan.
	*
	* If columnMapping is provided, uses it directly.
	* If not provided, performs automatic column detection using aliases.
	*/
	async parse(input) {
		const { fileBuffer, fileName, importId, columnMapping } = input;
		let workbook;
		try {
			workbook = readSync(fileBuffer, {
				type: "array",
				cellDates: true
			});
		} catch (e) {
			return {
				success: false,
				error: `${ADAPTER_ERRORS.INVALID_EXCEL_FILE}: Failed to parse Excel file: ${e.message || "unknown error"}`
			};
		}
		if (!workbook.SheetNames || workbook.SheetNames.length === 0) return {
			success: false,
			error: `${ADAPTER_ERRORS.EMPTY_WORKBOOK}: Workbook contains no worksheets`
		};
		const sheetName = selectBestSheet(workbook);
		if (!sheetName) return {
			success: false,
			error: `${ADAPTER_ERRORS.NO_USABLE_SHEET}: No usable worksheet found in workbook`
		};
		const sheet = workbook.Sheets[sheetName];
		if (sheet["!ref"]) {
			const range = utils.decode_range(sheet["!ref"]);
			const actualRows = range.e.r - range.s.r + 1;
			const actualCols = range.e.c - range.s.c + 1;
			if (actualRows > EXCEL_ADAPTER_LIMITS.MAX_ROWS) return {
				success: false,
				error: `${ADAPTER_ERRORS.EXCEEDS_LIMITS}: Worksheet has ${actualRows} rows (maximum: ${EXCEL_ADAPTER_LIMITS.MAX_ROWS})`
			};
			if (actualCols > EXCEL_ADAPTER_LIMITS.MAX_COLUMNS) return {
				success: false,
				error: `${ADAPTER_ERRORS.EXCEEDS_LIMITS}: Worksheet has ${actualCols} columns (maximum: ${EXCEL_ADAPTER_LIMITS.MAX_COLUMNS})`
			};
			const totalCells = actualRows * actualCols;
			if (totalCells > EXCEL_ADAPTER_LIMITS.MAX_CELLS) return {
				success: false,
				error: `${ADAPTER_ERRORS.EXCEEDS_LIMITS}: Worksheet has approximately ${totalCells} cells (maximum: ${EXCEL_ADAPTER_LIMITS.MAX_CELLS})`
			};
		}
		const rows = sheetToRows(sheet);
		if (rows.length === 0) return {
			success: false,
			error: `${ADAPTER_ERRORS.NO_USABLE_SHEET}: Selected worksheet "${sheetName}" is empty`
		};
		let headerRow;
		let dataStartRow;
		let fieldMap;
		let headers;
		if (columnMapping) {
			headerRow = columnMapping.headerRow;
			dataStartRow = columnMapping.dataStartRow;
			headers = rows[headerRow]?.map((c) => cellToString(c).trim()) ?? [];
			fieldMap = columnMapping.fieldMappings;
		} else {
			const headerResult = detectHeaderRow(rows);
			if (!headerResult) return {
				success: false,
				error: `${ADAPTER_ERRORS.HEADER_NOT_FOUND}: Could not identify a header row in the first ${EXCEL_ADAPTER_LIMITS.MAX_HEADER_SCAN_ROWS} rows. Provide explicit column mapping.`
			};
			headerRow = headerResult.rowIndex;
			dataStartRow = headerRow + 1;
			headers = headerResult.headers;
			fieldMap = autoMapColumns(headers);
		}
		if (!findMappedColumn(fieldMap, "name")) return {
			success: false,
			error: `${ADAPTER_ERRORS.REQUIRED_COLUMN_MISSING}: No column mapped to "name" (task name). This is required. Available columns: [${headers.filter((h) => h).join(", ")}]`
		};
		const items = [];
		const dependencies = [];
		const parseWarnings = [];
		const idColumn = columnMapping?.idColumn ? findSourceColumnIndex(headers, columnMapping.idColumn) : findMappedColumnIndex(headers, fieldMap, "externalTaskId") ?? findMappedColumnIndex(headers, fieldMap, "wbs");
		const useRowBasedIds = idColumn === void 0 || idColumn === null;
		const rowToCanonicalId = /* @__PURE__ */ new Map();
		const externalIdToCanonicalId = /* @__PURE__ */ new Map();
		let dataRowCount = 0;
		for (let rowIdx = dataStartRow; rowIdx < rows.length; rowIdx++) {
			const row = rows[rowIdx];
			if (!row || isEmptyRow(row)) continue;
			dataRowCount++;
			const sourceRow = rowIdx + 1;
			const cellValues = extractCellValues(row, headers, fieldMap);
			const taskName = cellValues.name?.trim();
			if (!taskName) {
				parseWarnings.push(`Row ${sourceRow}: Skipped — no task name`);
				continue;
			}
			const dataIndex = dataRowCount;
			let externalTaskId;
			if (!useRowBasedIds && cellValues.externalTaskId) externalTaskId = `excel-id-${cellValues.externalTaskId.trim()}`;
			else if (!useRowBasedIds && cellValues.wbs) externalTaskId = `excel-id-${cellValues.wbs.trim()}`;
			else externalTaskId = `excel-row-${dataIndex}`;
			const canonicalId = externalTaskId;
			const itemType = detectItemType(cellValues);
			const startDate = normalizeDate(cellValues.startDate);
			const finishDate = normalizeDate(cellValues.finishDate);
			const durationDays = parseDuration(cellValues.durationDays);
			const outlineLevel = parseOutlineLevel(cellValues.outlineLevel, cellValues.wbs);
			const priority = normalizePriority(cellValues.priority);
			const status = normalizeStatus(cellValues.status);
			const percentComplete = parsePercentComplete(cellValues.percentComplete);
			const constraintType = normalizeConstraint(cellValues.constraintType);
			const constraintDate = normalizeDate(cellValues.constraintDate);
			const item = {
				canonicalId,
				externalTaskId,
				externalSource: "excel",
				outlineLevel: outlineLevel ?? 1,
				parentCanonicalId: null,
				itemType,
				name: taskName,
				description: cellValues.notes || void 0,
				category: cellValues.category || void 0,
				startDate: startDate ?? void 0,
				finishDate: finishDate ?? void 0,
				durationDays: durationDays ?? void 0,
				durationUnit: durationDays !== void 0 ? "days" : void 0,
				percentComplete: percentComplete ?? void 0,
				priority: priority ?? void 0,
				status: status ?? void 0,
				constraintType: constraintType ?? void 0,
				constraintDate: constraintDate ?? void 0,
				departmentRaw: cellValues.departmentRaw || void 0,
				ownerRaw: cellValues.ownerRaw || void 0,
				wbs: cellValues.wbs || void 0,
				sourceRow,
				customFields: void 0
			};
			items.push(item);
			rowToCanonicalId.set(sourceRow, canonicalId);
			externalIdToCanonicalId.set(externalTaskId, canonicalId);
		}
		resolveHierarchy(items);
		if (findMappedColumn(fieldMap, "predecessors")) for (let rowIdx = dataStartRow; rowIdx < rows.length; rowIdx++) {
			const row = rows[rowIdx];
			if (!row || isEmptyRow(row)) continue;
			const cellValues = extractCellValues(row, headers, fieldMap);
			if (!cellValues.name?.trim()) continue;
			const predecessorStr = cellValues.predecessors?.trim();
			if (!predecessorStr) continue;
			const sourceRow = rowIdx + 1;
			const successorId = rowToCanonicalId.get(sourceRow);
			if (!successorId) continue;
			const parsedDeps = parsePredecessors(predecessorStr, items, useRowBasedIds);
			for (const dep of parsedDeps) if (dep.predecessorCanonicalId) dependencies.push({
				predecessorCanonicalId: dep.predecessorCanonicalId,
				successorCanonicalId: successorId,
				type: dep.type,
				lagDays: dep.lagDays
			});
		}
		return {
			success: true,
			data: {
				source: {
					format: "excel",
					fileName,
					fileSize: fileBuffer.byteLength,
					importId,
					rawRecordCount: dataRowCount
				},
				project: {
					externalSource: "excel",
					externalProjectId: void 0,
					projectName: void 0
				},
				items,
				dependencies,
				resources: []
			}
		};
	}
};
/**
* Multiple Worksheet Strategy (Deterministic):
*
* 1. If only one sheet exists, use it.
* 2. Filter out sheets with timeplan-related names preferentially.
* 3. Among candidates, select the sheet with the most rows that
*    also has a detectable header row.
* 4. If no timeplan-named sheet is found, use the first sheet
*    that has a detectable header row.
* 5. If no sheet has a header, fall back to the first sheet.
*
* Timeplan-related sheet names (case-insensitive):
*   - schedule, timeplan, timeline, plan, tasks, project plan,
*   - gantt, wbs, work breakdown, milestones, activities
*
* This avoids silently merging unrelated worksheets.
*/
var TIMEPLAN_SHEET_KEYWORDS = [
	"schedule",
	"timeplan",
	"timeline",
	"plan",
	"tasks",
	"task",
	"project plan",
	"gantt",
	"wbs",
	"work breakdown",
	"milestones",
	"activities",
	"activity",
	"project"
];
function selectBestSheet(workbook) {
	const sheetNames = workbook.SheetNames;
	if (!sheetNames || sheetNames.length === 0) return null;
	if (sheetNames.length === 1) return sheetNames[0];
	const sheetsToInspect = sheetNames.slice(0, EXCEL_ADAPTER_LIMITS.MAX_WORKSHEETS);
	const scores = [];
	for (const name of sheetsToInspect) {
		const nameLower = name.toLowerCase().trim();
		const keywordMatch = TIMEPLAN_SHEET_KEYWORDS.some((kw) => nameLower.includes(kw) || nameLower === kw);
		const sheet = workbook.Sheets[name];
		const rows = sheetToRows(sheet);
		const rowCount = rows.length;
		const hasHeader = rows.length > 0 ? detectHeaderRow(rows) !== null : false;
		scores.push({
			name,
			keywordMatch,
			hasHeader,
			rowCount
		});
	}
	const keywordWithHeader = scores.filter((s) => s.keywordMatch && s.hasHeader).sort((a, b) => b.rowCount - a.rowCount);
	if (keywordWithHeader.length > 0) return keywordWithHeader[0].name;
	const keywordOnly = scores.filter((s) => s.keywordMatch).sort((a, b) => b.rowCount - a.rowCount);
	if (keywordOnly.length > 0) return keywordOnly[0].name;
	const withHeader = scores.filter((s) => s.hasHeader).sort((a, b) => b.rowCount - a.rowCount);
	if (withHeader.length > 0) return withHeader[0].name;
	const withData = scores.filter((s) => s.rowCount > 0).sort((a, b) => b.rowCount - a.rowCount);
	if (withData.length > 0) return withData[0].name;
	return sheetNames[0];
}
/**
* Convert a XLSX worksheet to a 2D array of cell values.
* Preserves row ordering and handles sparse cells.
*/
function sheetToRows(sheet) {
	if (!sheet || !sheet["!ref"]) return [];
	const range = utils.decode_range(sheet["!ref"]);
	const rows = [];
	const maxCol = Math.min(range.e.c, EXCEL_ADAPTER_LIMITS.MAX_COLUMNS - 1);
	const maxRow = Math.min(range.e.r, EXCEL_ADAPTER_LIMITS.MAX_ROWS - 1);
	for (let r = range.s.r; r <= maxRow; r++) {
		const row = [];
		for (let c = range.s.c; c <= maxCol; c++) {
			const cell = sheet[utils.encode_cell({
				r,
				c
			})];
			row.push(cell ? cell.v : void 0);
		}
		rows.push(row);
	}
	return rows;
}
/**
* Check if a row is completely empty (all cells undefined/null/empty string).
*/
function isEmptyRow(row) {
	if (!row) return true;
	return row.every((cell) => cell === void 0 || cell === null || String(cell).trim() === "");
}
/**
* Convert any cell value to a trimmed string.
*/
function cellToString(value) {
	if (value === void 0 || value === null) return "";
	if (value instanceof Date) return formatDateToISO(value);
	return String(value).trim();
}
/**
* Detect the header row by scanning for rows with the most known alias matches.
*/
function detectHeaderRow(rows) {
	const maxScan = Math.min(rows.length, EXCEL_ADAPTER_LIMITS.MAX_HEADER_SCAN_ROWS);
	let bestResult = null;
	for (let i = 0; i < maxScan; i++) {
		const row = rows[i];
		if (!row || isEmptyRow(row)) continue;
		const headers = row.map((c) => cellToString(c).trim());
		let matchCount = 0;
		for (const header of headers) if (header && ALL_KNOWN_ALIASES.has(header.toLowerCase())) matchCount++;
		if (matchCount >= MIN_HEADER_MATCHES) {
			if (!bestResult || matchCount > bestResult.matchCount) bestResult = {
				rowIndex: i,
				headers,
				matchCount
			};
		}
	}
	return bestResult;
}
/**
* Auto-map detected column headers to canonical fields using aliases.
* Returns a map of source column name → canonical field name.
*/
function autoMapColumns(headers) {
	const fieldMap = {};
	const usedFields = /* @__PURE__ */ new Set();
	for (const header of headers) {
		if (!header) continue;
		const normalized = header.toLowerCase().trim();
		for (const [canonicalField, aliases] of Object.entries(COLUMN_ALIASES)) {
			if (usedFields.has(canonicalField)) continue;
			if (aliases.some((alias) => alias === normalized)) {
				fieldMap[header] = canonicalField;
				usedFields.add(canonicalField);
				break;
			}
		}
	}
	return fieldMap;
}
/**
* Find the source column name that maps to a specific canonical field.
*/
function findMappedColumn(fieldMap, canonicalField) {
	for (const [source, target] of Object.entries(fieldMap)) if (target === canonicalField) return source;
	return null;
}
/**
* Find the index of a source column by name (case-insensitive).
*/
function findSourceColumnIndex(headers, columnName) {
	const normalized = columnName.toLowerCase().trim();
	const idx = headers.findIndex((h) => h.toLowerCase().trim() === normalized);
	return idx >= 0 ? idx : null;
}
/**
* Find the index of a mapped column.
*/
function findMappedColumnIndex(headers, fieldMap, canonicalField) {
	const sourceColumn = findMappedColumn(fieldMap, canonicalField);
	if (!sourceColumn) return null;
	return findSourceColumnIndex(headers, sourceColumn);
}
/**
* Extract cell values from a row based on the field mapping.
* Returns a record of canonical field name → raw cell string value.
*/
function extractCellValues(row, headers, fieldMap) {
	const values = {};
	for (let col = 0; col < headers.length; col++) {
		const header = headers[col];
		if (!header) continue;
		const canonicalField = fieldMap[header];
		if (!canonicalField) continue;
		const rawValue = row[col];
		values[canonicalField] = cellToString(rawValue);
	}
	return values;
}
/**
* Date Handling Strategy:
*
* Excel dates may appear as:
*   1. JavaScript Date objects (when cellDates: true and SheetJS recognizes them)
*   2. Excel serial numbers (days since 1900-01-01 or 1904-01-01)
*   3. ISO 8601 strings ("2026-09-01")
*   4. Various locale strings ("01/09/2026", "Sep 1, 2026", etc.)
*
* Normalization Rules:
*   - Date objects → ISO 8601 (YYYY-MM-DD) in UTC
*   - Excel serial numbers (numeric 1–2958465 range) → Date → ISO
*   - ISO strings (YYYY-MM-DD) → pass through
*   - Common format strings → parsed
*   - Invalid/ambiguous → returns null (handled as warning by validation)
*
* Timezone Behavior:
*   - All dates are treated as DATE-ONLY (no time component)
*   - Timezone is irrelevant for date-only values
*   - Output is always YYYY-MM-DD
*
* Ambiguity:
*   - "01/02/2026" is ambiguous (Jan 2 vs Feb 1)
*   - We do NOT guess — if format is ambiguous and we cannot resolve,
*     we attempt common patterns but return null if truly ambiguous.
*   - Preference: MM/DD/YYYY (US format) as SheetJS default
*/
/**
* Normalize any date representation to ISO 8601 YYYY-MM-DD or null.
*/
function normalizeDate(value) {
	if (!value || value.trim() === "") return null;
	const trimmed = value.trim();
	if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return isValidCalendarDate(trimmed) ? trimmed : null;
	if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
		const dateOnly = trimmed.slice(0, 10);
		return isValidCalendarDate(dateOnly) ? dateOnly : null;
	}
	const numVal = Number(trimmed);
	if (!isNaN(numVal) && numVal >= 1 && numVal <= 2958465) return excelSerialToISO(numVal);
	const parsed = parseCommonDateFormats(trimmed);
	if (parsed) return parsed;
	return null;
}
/**
* Convert an Excel serial date number to ISO 8601 date string.
*
* Excel serial dates: days since January 1, 1900 (with the Lotus 1-2-3 bug
* that treats 1900 as a leap year, making day 60 = Feb 29, 1900).
*
* Formula: date = epoch + (serial - 1) days, adjusted for the leap year bug.
*/
function excelSerialToISO(serial) {
	if (serial < 1 || serial > 2958465) return null;
	let adjustedSerial = serial;
	if (serial > 60) adjustedSerial = serial - 1;
	const ms = new Date(Date.UTC(1900, 0, 1)).getTime() + (adjustedSerial - 1) * 24 * 60 * 60 * 1e3;
	const date = new Date(ms);
	const result = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
	return isValidCalendarDate(result) ? result : null;
}
/**
* Parse common date string formats.
* Handles: MM/DD/YYYY, DD/MM/YYYY (heuristic), DD-Mon-YYYY, etc.
*/
function parseCommonDateFormats(str) {
	const slashMatch = str.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
	if (slashMatch) {
		const [, a, b, year] = slashMatch;
		const numA = parseInt(a, 10);
		const numB = parseInt(b, 10);
		if (numA > 12 && numB <= 12) {
			const result = `${year}-${String(numB).padStart(2, "0")}-${String(numA).padStart(2, "0")}`;
			return isValidCalendarDate(result) ? result : null;
		}
		if (numB > 12 && numA <= 12) {
			const result = `${year}-${String(numA).padStart(2, "0")}-${String(numB).padStart(2, "0")}`;
			return isValidCalendarDate(result) ? result : null;
		}
		if (numA <= 12 && numB <= 12) {
			const result = `${year}-${String(numA).padStart(2, "0")}-${String(numB).padStart(2, "0")}`;
			return isValidCalendarDate(result) ? result : null;
		}
		return null;
	}
	const ymdMatch = str.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
	if (ymdMatch) {
		const [, year, month, day] = ymdMatch;
		const result = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
		return isValidCalendarDate(result) ? result : null;
	}
	const monthNameMatch = str.match(/^(\d{1,2})[\s\-.]?(\w+)[\s\-.]?(\d{4})$/);
	if (monthNameMatch) {
		const [, dayStr, monthName, yearStr] = monthNameMatch;
		const month = parseMonthName(monthName);
		if (month !== null) {
			const result = `${yearStr}-${String(month).padStart(2, "0")}-${dayStr.padStart(2, "0")}`;
			return isValidCalendarDate(result) ? result : null;
		}
	}
	const monthFirstMatch = str.match(/^(\w+)\s+(\d{1,2}),?\s*(\d{4})$/);
	if (monthFirstMatch) {
		const [, monthName, dayStr, yearStr] = monthFirstMatch;
		const month = parseMonthName(monthName);
		if (month !== null) {
			const result = `${yearStr}-${String(month).padStart(2, "0")}-${dayStr.padStart(2, "0")}`;
			return isValidCalendarDate(result) ? result : null;
		}
	}
	return null;
}
/**
* Parse month name to number (1-12).
*/
function parseMonthName(name) {
	return {
		jan: 1,
		january: 1,
		feb: 2,
		february: 2,
		mar: 3,
		march: 3,
		apr: 4,
		april: 4,
		may: 5,
		jun: 6,
		june: 6,
		jul: 7,
		july: 7,
		aug: 8,
		august: 8,
		sep: 9,
		september: 9,
		oct: 10,
		october: 10,
		nov: 11,
		november: 11,
		dec: 12,
		december: 12
	}[name.toLowerCase()] ?? null;
}
/**
* Format a Date object to ISO 8601 date-only string.
*/
function formatDateToISO(date) {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
/**
* Validate that an ISO date string represents a real calendar date.
*/
function isValidCalendarDate(dateStr) {
	const [yearStr, monthStr, dayStr] = dateStr.split("-");
	const year = parseInt(yearStr, 10);
	const month = parseInt(monthStr, 10);
	const day = parseInt(dayStr, 10);
	if (month < 1 || month > 12) return false;
	if (day < 1 || day > 31) return false;
	const date = new Date(year, month - 1, day);
	return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}
/**
* Parse a duration value to working days.
*
* Supported formats:
*   - Numeric: 5, 5.0 → 5
*   - With unit: "5 days", "5d", "2 weeks", "2w" → converted to days
*   - "1 week" → 5 working days
*   - "1 month" → 20 working days
*   - Invalid/empty → null
*/
function parseDuration(value) {
	if (!value || value.trim() === "") return null;
	const trimmed = value.trim().toLowerCase();
	const numVal = Number(trimmed);
	if (!isNaN(numVal) && numVal >= 0) return Math.round(numVal * 100) / 100;
	const unitMatch = trimmed.match(/^([\d.]+)\s*(d|day|days|w|wk|week|weeks|m|mo|month|months|h|hr|hrs|hour|hours)\.?$/);
	if (unitMatch) {
		const num = parseFloat(unitMatch[1]);
		if (isNaN(num) || num < 0) return null;
		switch (unitMatch[2]) {
			case "d":
			case "day":
			case "days": return Math.round(num * 100) / 100;
			case "w":
			case "wk":
			case "week":
			case "weeks": return Math.round(num * 5 * 100) / 100;
			case "m":
			case "mo":
			case "month":
			case "months": return Math.round(num * 20 * 100) / 100;
			case "h":
			case "hr":
			case "hrs":
			case "hour":
			case "hours": return Math.round(num / 8 * 100) / 100;
			default: return null;
		}
	}
	return null;
}
/**
* Parse outline level from explicit column or derive from WBS.
*
* - Numeric column value → direct use (clamped to 1-10)
* - WBS code (e.g., "1.2.3") → count dots + 1
* - If neither available → returns null (defaults to 1)
*/
function parseOutlineLevel(levelValue, wbs) {
	if (levelValue && levelValue.trim()) {
		const num = parseInt(levelValue.trim(), 10);
		if (!isNaN(num) && num >= 1 && num <= 10) return num;
	}
	if (wbs && wbs.trim()) {
		const segments = wbs.trim().split(/[.\-\/]/).filter((s) => s.length > 0);
		if (segments.length >= 1 && segments.length <= 10) return segments.length;
	}
	return null;
}
/**
* Hierarchy Resolution Strategy:
*
* After all items are created with their outlineLevel, resolve
* parentCanonicalId by walking the list in source order.
*
* Rules:
*   1. Items at outlineLevel 1 are root items (parentCanonicalId = null)
*   2. An item at level N has its parent as the nearest preceding item at level N-1
*   3. If an explicit parentId column is mapped and resolves, use that instead
*   4. If outlineLevel is not available (all items level 1), no hierarchy
*
* The "nearest preceding item at level N-1" rule is the standard
* approach used by Microsoft Project when displaying tasks in outline view.
*/
function resolveHierarchy(items) {
	if (items.length === 0) return;
	if (!items.some((item) => item.outlineLevel > 1)) return;
	const parentStack = new Array(11).fill(null);
	for (const item of items) {
		const level = item.outlineLevel;
		const parentLevel = level - 1;
		item.parentCanonicalId = parentLevel >= 1 ? parentStack[parentLevel] : null;
		parentStack[level] = item.canonicalId;
		for (let l = level + 1; l <= 10; l++) parentStack[l] = null;
	}
	const parentIds = new Set(items.map((i) => i.parentCanonicalId).filter(Boolean));
	for (const item of items) if (parentIds.has(item.canonicalId) && item.itemType === "TASK") item.itemType = "SUMMARY_TASK";
}
/**
* Milestone Detection Strategy:
*
* An item is classified as MILESTONE if ANY of:
*   1. Explicit milestone column = true/yes/1/x
*   2. Duration is explicitly "0" or "0 days"
*   3. Item type/task type column says "milestone"
*
* Rationale for zero-duration rule:
*   The TPI-1 canonical model defines milestones as zero-duration markers.
*   In MS Project, milestones are tasks with 0 duration. This is the
*   industry standard. The spec allows this detection.
*
* Items default to TASK. SUMMARY_TASK is determined during hierarchy
* resolution (items that are parents of others).
*/
function detectItemType(cellValues) {
	const milestoneVal = cellValues.milestone?.toLowerCase().trim();
	if (milestoneVal) {
		if ([
			"true",
			"yes",
			"1",
			"x",
			"y",
			"milestone"
		].includes(milestoneVal)) return "MILESTONE";
	}
	const durationVal = cellValues.durationDays?.trim();
	if (durationVal === "0" || durationVal === "0d" || durationVal === "0 days") return "MILESTONE";
	return "TASK";
}
function normalizePriority(value) {
	if (!value || value.trim() === "") return null;
	return PRIORITY_MAP[value.trim().toLowerCase()] ?? null;
}
function normalizeStatus(value) {
	if (!value || value.trim() === "") return null;
	return STATUS_MAP[value.trim().toLowerCase()] ?? null;
}
function normalizeConstraint(value) {
	if (!value || value.trim() === "") return null;
	return CONSTRAINT_MAP[value.trim().toLowerCase()] ?? null;
}
/**
* Parse percent complete value.
*
* Handles:
*   - "50" → 50
*   - "50%" → 50
*   - "0.5" (decimal ≤ 1) → 50 (interpreted as fraction)
*   - Invalid → null
*/
function parsePercentComplete(value) {
	if (!value || value.trim() === "") return null;
	let trimmed = value.trim();
	trimmed = trimmed.replace(/%$/, "").trim();
	const num = parseFloat(trimmed);
	if (isNaN(num)) return null;
	if (num > 0 && num < 1) return Math.round(num * 100);
	if (num < 0 || num > 100) return null;
	return Math.round(num);
}
function parsePredecessors(predecessorStr, items, useRowBasedIds) {
	const results = [];
	const refs = predecessorStr.split(/[,;]/).map((s) => s.trim()).filter((s) => s.length > 0);
	for (const ref of refs) {
		const parsed = parseSinglePredecessor(ref, items, useRowBasedIds);
		if (parsed) results.push(parsed);
	}
	return results;
}
/**
* Parse a single predecessor reference.
*
* Pattern: {id}{type?}{lag?}
*   - id: numeric or alphanumeric identifier
*   - type: FS, SS, FF, SF (case-insensitive)
*   - lag: +Nd, -Nd, +N, -N (days)
*
* Examples: "3", "3FS", "3FS+2d", "3FF-1d", "3+2", "WBS1.2FS"
*/
function parseSinglePredecessor(ref, items, useRowBasedIds) {
	const match = ref.match(/^([^FSfs+-]+?)?(FS|SS|FF|SF|fs|ss|ff|sf)?([+-]\s*\d+\.?\d*\s*d?(?:ays?)?)?$/i);
	if (!match) {
		const simpleNum = parseInt(ref, 10);
		if (!isNaN(simpleNum)) return {
			predecessorCanonicalId: resolvePredecessorId(String(simpleNum), items, useRowBasedIds),
			type: "FS",
			lagDays: 0
		};
		return null;
	}
	const [, idPart, typePart, lagPart] = match;
	if (!idPart || idPart.trim() === "") return null;
	const type = typePart ? typePart.toUpperCase() : "FS";
	let lagDays = 0;
	if (lagPart) {
		const lagStr = lagPart.replace(/[dD](?:ays?)?$/, "").replace(/\s/g, "");
		lagDays = parseFloat(lagStr) || 0;
	}
	return {
		predecessorCanonicalId: resolvePredecessorId(idPart.trim(), items, useRowBasedIds),
		type,
		lagDays
	};
}
/**
* Resolve a predecessor reference to a canonicalId.
*
* If using row-based IDs: numeric reference → "excel-row-{N}"
* If using mapped IDs: look up by external ID or WBS
*/
function resolvePredecessorId(reference, items, useRowBasedIds) {
	const num = parseInt(reference, 10);
	if (!isNaN(num)) if (useRowBasedIds) {
		const targetId = `excel-row-${num}`;
		return items.find((i) => i.canonicalId === targetId) ? targetId : null;
	} else {
		const targetId = `excel-id-${reference}`;
		const found = items.find((i) => i.canonicalId === targetId || i.externalTaskId === targetId);
		if (found) return found.canonicalId;
		const rowTarget = `excel-row-${num}`;
		return items.find((i) => i.canonicalId === rowTarget) ? rowTarget : null;
	}
	const idTarget = `excel-id-${reference}`;
	const found = items.find((i) => i.canonicalId === idTarget || i.wbs === reference || i.externalTaskId === idTarget);
	return found ? found.canonicalId : null;
}
/** Singleton instance for registration */
var excelAdapter = new ExcelAdapter();
//#endregion
//#region src/lib/timeplan-import/adapters/register-excel-adapter.ts
/**
* TPI-3: Excel Adapter Registration
*
* Registers the Excel adapter with the global AdapterRegistry.
* Import this module to make the Excel adapter available for use.
*
* Registration is side-effect-based: importing this module registers
* the adapter. This follows the pattern described in adapter-registry.ts.
*
* Usage:
*   import './adapters/register-excel-adapter';
*   // Excel adapter is now available via adapterRegistry.getAdapter('excel')
*/
adapterRegistry.register(excelAdapter);
//#endregion
export {};
