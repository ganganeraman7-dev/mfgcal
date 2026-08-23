globalThis.process ??= {};
globalThis.process.env ??= {};
import { t as adapterRegistry } from "./adapter-registry_DOKko4Wv.mjs";
//#region src/lib/timeplan-import/adapters/ms-project-xml-adapter.ts
/** MS Project XML namespace */
var MS_PROJECT_NAMESPACE = "http://schemas.microsoft.com/project";
/**
* Adapter-level limits to prevent unbounded resource consumption.
*/
var XML_ADAPTER_LIMITS = {
	/** Maximum XML file size in bytes (50 MB — matches global limit) */
	MAX_FILE_SIZE_BYTES: 50 * 1024 * 1024,
	/** Maximum number of tasks */
	MAX_TASKS: 1e4,
	/** Maximum number of dependencies (across all tasks) */
	MAX_DEPENDENCIES: 5e4,
	/** Maximum number of resources */
	MAX_RESOURCES: 5e3,
	/** Maximum number of assignments */
	MAX_ASSIGNMENTS: 5e4,
	/** Maximum number of calendars */
	MAX_CALENDARS: 100,
	/** Maximum XML nesting depth (prevents pathological structures) */
	MAX_NESTING_DEPTH: 100,
	/** Maximum element count for DoS prevention */
	MAX_ELEMENT_COUNT: 5e5
};
var ADAPTER_ERRORS = {
	INVALID_PROJECT_XML: "INVALID_PROJECT_XML",
	INVALID_XML_STRUCTURE: "INVALID_XML_STRUCTURE",
	PROJECT_NAMESPACE_MISSING: "PROJECT_NAMESPACE_MISSING",
	PROJECT_ROOT_MISSING: "PROJECT_ROOT_MISSING",
	TASK_DATA_INVALID: "TASK_DATA_INVALID",
	TASK_UID_MISSING: "TASK_UID_MISSING",
	INVALID_DATE: "INVALID_DATE",
	INVALID_DURATION: "INVALID_DURATION",
	INVALID_PREDECESSOR: "INVALID_PREDECESSOR",
	INVALID_DEPENDENCY_TYPE: "INVALID_DEPENDENCY_TYPE",
	INVALID_LINK_LAG: "INVALID_LINK_LAG",
	UNSUPPORTED_PROJECT_FEATURE: "UNSUPPORTED_PROJECT_FEATURE",
	XML_SIZE_LIMIT_EXCEEDED: "XML_SIZE_LIMIT_EXCEEDED",
	XML_DEPTH_EXCEEDED: "XML_DEPTH_EXCEEDED",
	XML_ELEMENT_LIMIT_EXCEEDED: "XML_ELEMENT_LIMIT_EXCEEDED",
	XXE_DETECTED: "XXE_DETECTED"
};
/**
* Parse XML string into a tree of XmlElements.
*
* Security features:
*   - Rejects DOCTYPE declarations (prevents XXE)
*   - No entity expansion (beyond &lt; &gt; &amp; &apos; &quot;)
*   - Enforces maximum depth
*   - Enforces maximum element count
*   - No external resource loading
*   - Strips processing instructions
*   - Strips comments
*/
function parseXmlSecure(xml, maxDepth = XML_ADAPTER_LIMITS.MAX_NESTING_DEPTH, maxElements = XML_ADAPTER_LIMITS.MAX_ELEMENT_COUNT) {
	if (/<!DOCTYPE/i.test(xml)) return {
		success: false,
		error: `${ADAPTER_ERRORS.XXE_DETECTED}: XML contains DOCTYPE declaration. External entity references are not allowed.`
	};
	if (/<!ENTITY/i.test(xml)) return {
		success: false,
		error: `${ADAPTER_ERRORS.XXE_DETECTED}: XML contains ENTITY declarations. Custom entities are not allowed.`
	};
	const cdataMatches = xml.match(/<!\[CDATA\[/g);
	if (cdataMatches && cdataMatches.length > 1e3) return {
		success: false,
		error: `${ADAPTER_ERRORS.XML_ELEMENT_LIMIT_EXCEEDED}: Excessive CDATA sections detected.`
	};
	let content = xml.replace(/<\?xml[^?]*\?>/g, "");
	content = content.replace(/<\?[^?]*\?>/g, "");
	content = content.replace(/<!--[\s\S]*?-->/g, "");
	let elementCount = 0;
	let pos = 0;
	function skipWhitespace() {
		while (pos < content.length && /\s/.test(content[pos])) pos++;
	}
	function parseElement(depth) {
		if (depth > maxDepth) throw new Error(`${ADAPTER_ERRORS.XML_DEPTH_EXCEEDED}: XML nesting exceeds maximum depth of ${maxDepth}`);
		elementCount++;
		if (elementCount > maxElements) throw new Error(`${ADAPTER_ERRORS.XML_ELEMENT_LIMIT_EXCEEDED}: XML contains more than ${maxElements} elements`);
		skipWhitespace();
		if (pos >= content.length || content[pos] !== "<") return null;
		if (content.startsWith("<![CDATA[", pos)) return null;
		pos++;
		let tag = "";
		while (pos < content.length && !/[\s/>]/.test(content[pos])) tag += content[pos++];
		if (!tag) return null;
		const colonIdx = tag.indexOf(":");
		const localTag = colonIdx >= 0 ? tag.substring(colonIdx + 1) : tag;
		const attributes = {};
		while (pos < content.length && content[pos] !== ">" && content[pos] !== "/") {
			skipWhitespace();
			if (content[pos] === ">" || content[pos] === "/") break;
			let attrName = "";
			while (pos < content.length && !/[\s=/>]/.test(content[pos])) attrName += content[pos++];
			skipWhitespace();
			if (content[pos] === "=") {
				pos++;
				skipWhitespace();
				let attrValue = "";
				const quote = content[pos];
				if (quote === "\"" || quote === "'") {
					pos++;
					while (pos < content.length && content[pos] !== quote) attrValue += content[pos++];
					pos++;
				} else while (pos < content.length && !/[\s>]/.test(content[pos])) attrValue += content[pos++];
				attributes[attrName] = decodeXmlEntities(attrValue);
			}
		}
		if (content[pos] === "/") {
			pos++;
			if (content[pos] === ">") pos++;
			return {
				tag: localTag,
				attributes,
				children: [],
				text: ""
			};
		}
		pos++;
		const children = [];
		let text = "";
		while (pos < content.length) {
			if (content[pos] === "<" && content[pos + 1] === "/") {
				pos += 2;
				while (pos < content.length && content[pos] !== ">") pos++;
				pos++;
				break;
			}
			if (content.startsWith("<![CDATA[", pos)) {
				pos += 9;
				const cdataEnd = content.indexOf("]]>", pos);
				if (cdataEnd >= 0) {
					text += content.substring(pos, cdataEnd);
					pos = cdataEnd + 3;
				} else {
					text += content.substring(pos);
					pos = content.length;
				}
				continue;
			}
			if (content[pos] === "<") {
				const child = parseElement(depth + 1);
				if (child) children.push(child);
			} else while (pos < content.length && content[pos] !== "<") text += content[pos++];
		}
		return {
			tag: localTag,
			attributes,
			children,
			text: decodeXmlEntities(text.trim())
		};
	}
	try {
		skipWhitespace();
		while (pos < content.length && content[pos] !== "<") pos++;
		const root = parseElement(0);
		if (!root) return {
			success: false,
			error: `${ADAPTER_ERRORS.INVALID_XML_STRUCTURE}: Could not find root XML element`
		};
		return {
			success: true,
			data: root
		};
	} catch (err) {
		return {
			success: false,
			error: err.message || `${ADAPTER_ERRORS.INVALID_XML_STRUCTURE}: XML parsing failed`
		};
	}
}
/**
* Decode standard XML entities.
* Only handles the 5 predefined XML entities (safe — no custom entity expansion).
*/
function decodeXmlEntities(text) {
	return text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&apos;/g, "'").replace(/&quot;/g, "\"").replace(/&#(\d+);/g, (_, dec) => {
		const code = parseInt(dec, 10);
		return code > 0 && code <= 1114111 ? String.fromCodePoint(code) : "";
	}).replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
		const code = parseInt(hex, 16);
		return code > 0 && code <= 1114111 ? String.fromCodePoint(code) : "";
	});
}
/** Get a direct child element by tag name (first match) */
function getChild(element, tag) {
	return element.children.find((c) => c.tag === tag);
}
/** Get all direct children with a given tag */
function getChildren(element, tag) {
	return element.children.filter((c) => c.tag === tag);
}
/** Get text content of a direct child element */
function getChildText(element, tag) {
	const child = getChild(element, tag);
	if (!child) return void 0;
	const text = child.text.trim();
	return text.length > 0 ? text : void 0;
}
/** Get text content as number (integer) */
function getChildInt(element, tag) {
	const text = getChildText(element, tag);
	if (!text) return void 0;
	const num = parseInt(text, 10);
	return isNaN(num) ? void 0 : num;
}
/** Get text content as float */
function getChildFloat(element, tag) {
	const text = getChildText(element, tag);
	if (!text) return void 0;
	const num = parseFloat(text);
	return isNaN(num) ? void 0 : num;
}
/** Get text content as boolean (1/0 or true/false) */
function getChildBool(element, tag) {
	const text = getChildText(element, tag);
	if (!text) return false;
	return text === "1" || text.toLowerCase() === "true";
}
/**
* Extract project metadata from the root Project element.
*/
function extractMetadata(root) {
	return {
		name: getChildText(root, "Name"),
		title: getChildText(root, "Title"),
		startDate: getChildText(root, "StartDate"),
		finishDate: getChildText(root, "FinishDate"),
		company: getChildText(root, "Company"),
		manager: getChildText(root, "Manager"),
		author: getChildText(root, "Author"),
		subject: getChildText(root, "Subject"),
		calendarUID: getChildText(root, "CalendarUID"),
		saveVersion: getChildText(root, "SaveVersion")
	};
}
/**
* Extract tasks from the Tasks element.
*/
function extractTasks(root) {
	const tasksElement = getChild(root, "Tasks");
	if (!tasksElement) return [];
	const taskElements = getChildren(tasksElement, "Task");
	const tasks = [];
	for (let i = 0; i < taskElements.length; i++) {
		if (tasks.length >= XML_ADAPTER_LIMITS.MAX_TASKS) break;
		const el = taskElements[i];
		const task = {
			uid: getChildText(el, "UID"),
			id: getChildText(el, "ID"),
			name: getChildText(el, "Name"),
			outlineNumber: getChildText(el, "OutlineNumber"),
			outlineLevel: getChildInt(el, "OutlineLevel"),
			wbs: getChildText(el, "WBS"),
			isSummary: getChildBool(el, "Summary"),
			isMilestone: getChildBool(el, "Milestone"),
			start: getChildText(el, "Start"),
			finish: getChildText(el, "Finish"),
			duration: getChildText(el, "Duration"),
			percentComplete: getChildInt(el, "PercentComplete"),
			priority: getChildInt(el, "Priority"),
			notes: getChildText(el, "Notes"),
			constraintType: getChildInt(el, "ConstraintType"),
			constraintDate: getChildText(el, "ConstraintDate"),
			predecessorLinks: extractPredecessorLinks(el),
			calendarUID: getChildText(el, "CalendarUID"),
			sourcePosition: i + 1
		};
		tasks.push(task);
	}
	return tasks;
}
/**
* Extract predecessor links from a task element.
*/
function extractPredecessorLinks(taskElement) {
	const links = [];
	const linkElements = getChildren(taskElement, "PredecessorLink");
	for (const el of linkElements) links.push({
		predecessorUID: getChildText(el, "PredecessorUID"),
		type: getChildInt(el, "Type"),
		linkLag: getChildInt(el, "LinkLag"),
		lagFormat: getChildInt(el, "LagFormat")
	});
	return links;
}
/**
* Extract resources from the Resources element.
*/
function extractResources(root) {
	const resourcesElement = getChild(root, "Resources");
	if (!resourcesElement) return [];
	const resourceElements = getChildren(resourcesElement, "Resource");
	const resources = [];
	for (const el of resourceElements) {
		if (resources.length >= XML_ADAPTER_LIMITS.MAX_RESOURCES) break;
		resources.push({
			uid: getChildText(el, "UID"),
			id: getChildText(el, "ID"),
			name: getChildText(el, "Name"),
			type: getChildInt(el, "Type"),
			group: getChildText(el, "Group"),
			emailAddress: getChildText(el, "EmailAddress")
		});
	}
	return resources;
}
/**
* Extract assignments from the Assignments element.
*/
function extractAssignments(root) {
	const assignmentsElement = getChild(root, "Assignments");
	if (!assignmentsElement) return [];
	const assignmentElements = getChildren(assignmentsElement, "Assignment");
	const assignments = [];
	for (const el of assignmentElements) {
		if (assignments.length >= XML_ADAPTER_LIMITS.MAX_ASSIGNMENTS) break;
		assignments.push({
			uid: getChildText(el, "UID"),
			taskUID: getChildText(el, "TaskUID"),
			resourceUID: getChildText(el, "ResourceUID"),
			units: getChildFloat(el, "Units")
		});
	}
	return assignments;
}
/**
* Extract calendars from the Calendars element.
*/
function extractCalendars(root) {
	const calendarsElement = getChild(root, "Calendars");
	if (!calendarsElement) return [];
	const calendarElements = getChildren(calendarsElement, "Calendar");
	const calendars = [];
	for (const el of calendarElements) {
		if (calendars.length >= XML_ADAPTER_LIMITS.MAX_CALENDARS) break;
		const weekDaysEl = getChild(el, "WeekDays");
		const weekDays = [];
		if (weekDaysEl) for (const wd of getChildren(weekDaysEl, "WeekDay")) weekDays.push({
			dayType: getChildInt(wd, "DayType"),
			dayWorking: getChildBool(wd, "DayWorking")
		});
		const exceptionsEl = getChild(el, "Exceptions");
		const exceptions = [];
		if (exceptionsEl) for (const exc of getChildren(exceptionsEl, "Exception")) {
			const timePeriod = getChild(exc, "TimePeriod");
			exceptions.push({
				name: getChildText(exc, "Name"),
				fromDate: timePeriod ? getChildText(timePeriod, "FromDate") : getChildText(exc, "FromDate"),
				toDate: timePeriod ? getChildText(timePeriod, "ToDate") : getChildText(exc, "ToDate"),
				working: getChildBool(exc, "DayWorking")
			});
		}
		calendars.push({
			uid: getChildText(el, "UID"),
			name: getChildText(el, "Name"),
			isBaseCalendar: getChildBool(el, "IsBaseCalendar"),
			weekDays,
			exceptions
		});
	}
	return calendars;
}
/**
* Normalize MS Project date/time string to ISO 8601 date-only (YYYY-MM-DD).
*
* MS Project XML dates are typically: "2026-09-01T08:00:00"
* We extract only the date portion to match canonical model's date-only scheduling.
*/
function normalizeProjectDate(dateStr) {
	if (!dateStr || dateStr.trim() === "") return void 0;
	const trimmed = dateStr.trim();
	const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
	if (isoMatch) {
		const dateOnly = isoMatch[1];
		if (isValidCalendarDate(dateOnly)) return dateOnly;
	}
	if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
		if (isValidCalendarDate(trimmed)) return trimmed;
	}
}
/**
* Validate that an ISO date string represents a real calendar date.
*/
function isValidCalendarDate(dateStr) {
	const parts = dateStr.split("-");
	if (parts.length !== 3) return false;
	const year = parseInt(parts[0], 10);
	const month = parseInt(parts[1], 10);
	const day = parseInt(parts[2], 10);
	if (month < 1 || month > 12) return false;
	if (day < 1 || day > 31) return false;
	const date = new Date(year, month - 1, day);
	return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}
/**
* Parse MS Project XML duration string to working days.
*
* MS Project XML durations use ISO 8601 duration format:
*   PT80H0M0S = 80 hours = 10 working days (8h/day)
*   PT8H0M0S = 8 hours = 1 working day
*   PT0H0M0S = 0 hours = 0 days (milestone)
*   P5D = 5 days (rarely used in Project XML)
*
* The canonical model uses working days.
* Conversion: hours / 8 = working days
*/
function parseMsProjectDuration(durationStr) {
	if (!durationStr || durationStr.trim() === "") return void 0;
	const trimmed = durationStr.trim();
	const ptMatch = trimmed.match(/^PT(\d+)H(\d+)M(\d+)S$/);
	if (ptMatch) {
		const hours = parseInt(ptMatch[1], 10);
		const minutes = parseInt(ptMatch[2], 10);
		const seconds = parseInt(ptMatch[3], 10);
		const totalHours = hours + minutes / 60 + seconds / 3600;
		return Math.round(totalHours / 8 * 100) / 100;
	}
	const pdMatch = trimmed.match(/^P(\d+)D$/);
	if (pdMatch) return parseInt(pdMatch[1], 10);
	const fullMatch = trimmed.match(/^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
	if (fullMatch) {
		const years = parseInt(fullMatch[1] || "0", 10);
		const months = parseInt(fullMatch[2] || "0", 10);
		const days = parseInt(fullMatch[3] || "0", 10);
		const hours = parseInt(fullMatch[4] || "0", 10);
		const minutes = parseInt(fullMatch[5] || "0", 10);
		const seconds = parseInt(fullMatch[6] || "0", 10);
		let totalDays = years * 250 + months * 20 + days;
		totalDays += (hours + minutes / 60 + seconds / 3600) / 8;
		return Math.round(totalDays * 100) / 100;
	}
}
/**
* Map MS Project priority (0–1000) to canonical priority.
*
* MS Project priority scale:
*   0–100: Low
*   101–400: Low-Medium
*   401–600: Medium (500 = normal/default)
*   601–800: High
*   801–1000: Critical
*/
function normalizeProjectPriority(priority) {
	if (priority === void 0) return void 0;
	if (priority <= 200) return "low";
	if (priority <= 600) return "medium";
	if (priority <= 800) return "high";
	return "critical";
}
/**
* Map MS Project constraint type to canonical constraint type.
*
* MS Project ConstraintType values:
*   0 = As Soon As Possible (ASAP)
*   1 = As Late As Possible (ALAP)
*   2 = Must Start On (MSO)
*   3 = Must Finish On (MFO)
*   4 = Start No Earlier Than (SNET)
*   5 = Start No Later Than
*   6 = Finish No Earlier Than
*   7 = Finish No Later Than (FNLT)
*/
function normalizeProjectConstraint(constraintType) {
	if (constraintType === void 0) return void 0;
	switch (constraintType) {
		case 0: return "none";
		case 1: return "none";
		case 2: return "MSO";
		case 3: return "MFO";
		case 4: return "SNET";
		case 7: return "FNLT";
		case 5: return "SNET";
		case 6: return "FNLT";
		default: return;
	}
}
/**
* Map MS Project dependency type to canonical dependency type.
*
* MS Project PredecessorLink Type values:
*   0 = FF (Finish-to-Finish)
*   1 = FS (Finish-to-Start) — most common, default
*   2 = SF (Start-to-Finish)
*   3 = SS (Start-to-Start)
*/
function normalizeProjectDependencyType(type) {
	switch (type) {
		case 0: return "FF";
		case 1: return "FS";
		case 2: return "SF";
		case 3: return "SS";
		default: return;
	}
}
/**
* Convert MS Project LinkLag to working days.
*
* LinkLag in MS Project XML is stored in tenths of a minute.
* Convert to working days: (lagInTenthsOfMinute / 10) / 60 / 8
*
* Formula: lagDays = linkLag / 4800
*   (10 tenths/minute × 60 minutes/hour × 8 hours/day = 4800)
*/
function normalizeLinkLag(linkLag) {
	if (linkLag === void 0 || linkLag === 0) return 0;
	return Math.round(linkLag / 4800 * 100) / 100;
}
/**
* Map MS Project resource type to canonical resource type.
*
* MS Project ResourceType:
*   0 = Material
*   1 = Work
*   2 = Cost (not in canonical model, map to 'cost')
*/
function normalizeResourceType(type) {
	switch (type) {
		case 0: return "material";
		case 1: return "work";
		case 2: return "cost";
		default: return;
	}
}
/**
* Derive status from percent complete.
* MS Project doesn't have a separate status field per se;
* status is derived from % complete and actual dates.
*/
function deriveStatus(percentComplete) {
	if (percentComplete === void 0) return void 0;
	if (percentComplete === 0) return "not_started";
	if (percentComplete >= 100) return "completed";
	return "in_progress";
}
/**
* MsProjectXmlAdapter — Implements TimeplanImportAdapter for MS Project XML.
*
* Stateless: no stored references to DB or services.
* Deterministic: same input produces the same output.
* Pure: no side effects, no network/DB/FS access.
*/
var MsProjectXmlAdapter = class {
	supportedExtensions = [".xml"];
	formatName = "Microsoft Project XML";
	sourceFormat = "microsoft_project_xml";
	/**
	* Quick validation that the file is a valid MS Project XML file.
	* Checks for Project root element and MS Project namespace.
	*/
	async canParse(fileBuffer, fileName) {
		if ((fileName.lastIndexOf(".") >= 0 ? fileName.slice(fileName.lastIndexOf(".")).toLowerCase() : "") !== ".xml") return false;
		if (fileBuffer.byteLength < 50) return false;
		if (fileBuffer.byteLength > XML_ADAPTER_LIMITS.MAX_FILE_SIZE_BYTES) return false;
		const slice = fileBuffer.slice(0, 4096);
		const content = new TextDecoder("utf-8", { fatal: false }).decode(slice).replace(/^\uFEFF/, "");
		return content.includes("<Project") && content.includes(MS_PROJECT_NAMESPACE);
	}
	/**
	* Not applicable for MS Project XML (structured format, no column mapping needed).
	*/
	async detectColumns(_fileBuffer) {
		return {
			success: true,
			data: null
		};
	}
	/**
	* Parse MS Project XML into CanonicalTimeplan.
	*/
	async parse(input) {
		const { fileBuffer, fileName, importId } = input;
		if (fileBuffer.byteLength > XML_ADAPTER_LIMITS.MAX_FILE_SIZE_BYTES) return {
			success: false,
			error: `${ADAPTER_ERRORS.XML_SIZE_LIMIT_EXCEEDED}: File size (${Math.round(fileBuffer.byteLength / 1024 / 1024)}MB) exceeds maximum of ${XML_ADAPTER_LIMITS.MAX_FILE_SIZE_BYTES / 1024 / 1024}MB`
		};
		if (fileBuffer.byteLength === 0) return {
			success: false,
			error: `${ADAPTER_ERRORS.INVALID_PROJECT_XML}: File is empty`
		};
		let xmlText;
		try {
			xmlText = new TextDecoder("utf-8", { fatal: true }).decode(fileBuffer);
		} catch {
			xmlText = new TextDecoder("utf-8", { fatal: false }).decode(fileBuffer);
		}
		if (xmlText.charCodeAt(0) === 65279) xmlText = xmlText.substring(1);
		if (!xmlText.includes("<Project")) return {
			success: false,
			error: `${ADAPTER_ERRORS.PROJECT_ROOT_MISSING}: XML does not contain a <Project> root element`
		};
		if (!xmlText.includes(MS_PROJECT_NAMESPACE)) return {
			success: false,
			error: `${ADAPTER_ERRORS.PROJECT_NAMESPACE_MISSING}: XML does not contain the Microsoft Project namespace (${MS_PROJECT_NAMESPACE})`
		};
		const parseResult = parseXmlSecure(xmlText);
		if (!parseResult.success) return {
			success: false,
			error: parseResult.error
		};
		const root = parseResult.data;
		if (root.tag !== "Project") return {
			success: false,
			error: `${ADAPTER_ERRORS.PROJECT_ROOT_MISSING}: Root element is <${root.tag}>, expected <Project>`
		};
		if (!(root.attributes["xmlns"] || root.attributes["xmlns:msproject"] || "").includes("schemas.microsoft.com/project") && !xmlText.includes(MS_PROJECT_NAMESPACE)) return {
			success: false,
			error: `${ADAPTER_ERRORS.PROJECT_NAMESPACE_MISSING}: Root element lacks Microsoft Project namespace`
		};
		const metadata = extractMetadata(root);
		const rawTasks = extractTasks(root);
		const rawResources = extractResources(root);
		const rawAssignments = extractAssignments(root);
		const rawCalendars = extractCalendars(root);
		if (rawTasks.length > XML_ADAPTER_LIMITS.MAX_TASKS) return {
			success: false,
			error: `${ADAPTER_ERRORS.XML_SIZE_LIMIT_EXCEEDED}: Project contains ${rawTasks.length} tasks (maximum: ${XML_ADAPTER_LIMITS.MAX_TASKS})`
		};
		const importableTasks = rawTasks.filter((t) => t.uid !== "0");
		const items = [];
		const warnings = [];
		const uidToCanonicalId = /* @__PURE__ */ new Map();
		for (let i = 0; i < importableTasks.length; i++) {
			const task = importableTasks[i];
			if (!task.uid) {
				warnings.push(`Task at position ${task.sourcePosition}: Missing UID. Skipped.`);
				continue;
			}
			const externalTaskId = `xml-uid-${task.uid}`;
			const canonicalId = externalTaskId;
			let itemType;
			if (task.isMilestone) itemType = "MILESTONE";
			else if (task.isSummary) itemType = "SUMMARY_TASK";
			else itemType = "TASK";
			const startDate = normalizeProjectDate(task.start);
			const finishDate = normalizeProjectDate(task.finish);
			const durationDays = parseMsProjectDuration(task.duration);
			const outlineLevel = task.outlineLevel ?? 1;
			const priority = normalizeProjectPriority(task.priority);
			const constraintType = normalizeProjectConstraint(task.constraintType);
			const constraintDate = normalizeProjectDate(task.constraintDate);
			const status = deriveStatus(task.percentComplete);
			const item = {
				canonicalId,
				externalTaskId,
				externalTaskIdSecondary: task.id,
				externalSource: "microsoft_project_xml",
				wbs: task.wbs || task.outlineNumber || void 0,
				outlineLevel,
				parentCanonicalId: null,
				itemType,
				name: task.name || `Task ${task.uid}`,
				description: task.notes || void 0,
				startDate,
				finishDate,
				durationDays,
				durationUnit: durationDays !== void 0 ? "days" : void 0,
				percentComplete: task.percentComplete,
				priority,
				status,
				constraintType,
				constraintDate,
				sourceRow: task.sourcePosition
			};
			items.push(item);
			uidToCanonicalId.set(task.uid, canonicalId);
		}
		resolveHierarchyFromOutlineLevel(items);
		const dependencies = [];
		let totalDependencyCount = 0;
		for (const task of importableTasks) {
			if (!task.uid) continue;
			const successorCanonicalId = uidToCanonicalId.get(task.uid);
			if (!successorCanonicalId) continue;
			for (const link of task.predecessorLinks) {
				if (totalDependencyCount >= XML_ADAPTER_LIMITS.MAX_DEPENDENCIES) {
					warnings.push(`Dependency limit reached (${XML_ADAPTER_LIMITS.MAX_DEPENDENCIES}). Some dependencies were not imported.`);
					break;
				}
				if (!link.predecessorUID) {
					warnings.push(`Task UID ${task.uid}: PredecessorLink missing PredecessorUID. Skipped.`);
					continue;
				}
				const predecessorCanonicalId = uidToCanonicalId.get(link.predecessorUID);
				if (!predecessorCanonicalId) {
					warnings.push(`Task UID ${task.uid}: Predecessor UID ${link.predecessorUID} not found. Skipped.`);
					continue;
				}
				const depType = normalizeProjectDependencyType(link.type);
				if (!depType && link.type !== void 0) warnings.push(`Task UID ${task.uid}: Invalid dependency type ${link.type}. Using FS.`);
				const lagDays = normalizeLinkLag(link.linkLag);
				dependencies.push({
					predecessorCanonicalId,
					successorCanonicalId,
					type: depType || "FS",
					lagDays
				});
				totalDependencyCount++;
			}
		}
		const resources = [];
		const resourceUidToName = /* @__PURE__ */ new Map();
		for (const res of rawResources) {
			if (res.uid === "0" || !res.name) continue;
			resourceUidToName.set(res.uid || "", res.name);
			resources.push({
				externalResourceId: res.uid ? `xml-res-${res.uid}` : `xml-res-unknown`,
				name: res.name,
				type: normalizeResourceType(res.type),
				group: res.group || void 0,
				email: res.emailAddress || void 0
			});
		}
		for (const assignment of rawAssignments) {
			if (!assignment.taskUID || !assignment.resourceUID) continue;
			const canonicalId = uidToCanonicalId.get(assignment.taskUID);
			if (!canonicalId) continue;
			const resourceName = resourceUidToName.get(assignment.resourceUID);
			if (!resourceName) continue;
			const item = items.find((i) => i.canonicalId === canonicalId);
			if (!item) continue;
			const assignmentEntry = {
				externalResourceId: `xml-res-${assignment.resourceUID}`,
				resourceName,
				units: assignment.units !== void 0 ? Math.round(assignment.units * 100) : void 0
			};
			if (!item.resourceAssignments) item.resourceAssignments = [assignmentEntry];
			else item.resourceAssignments.push(assignmentEntry);
			if (!item.ownerRaw) item.ownerRaw = resourceName;
		}
		let calendar;
		const projectCalendarUID = metadata.calendarUID;
		if (rawCalendars.length > 0) {
			const baseCal = projectCalendarUID ? rawCalendars.find((c) => c.uid === projectCalendarUID) : rawCalendars.find((c) => c.isBaseCalendar);
			if (baseCal) {
				const workingDays = [];
				for (const wd of baseCal.weekDays) if (wd.dayWorking && wd.dayType !== void 0) workingDays.push(wd.dayType - 1);
				const exceptions = [];
				for (const exc of baseCal.exceptions) if (exc.fromDate) {
					const date = normalizeProjectDate(exc.fromDate);
					if (date) exceptions.push({
						date,
						name: exc.name || void 0,
						isWorking: exc.working
					});
				}
				calendar = {
					name: baseCal.name || void 0,
					workingDays: workingDays.length > 0 ? workingDays : void 0,
					exceptions: exceptions.length > 0 ? exceptions : void 0
				};
			}
		}
		const projectStart = normalizeProjectDate(metadata.startDate);
		const projectFinish = normalizeProjectDate(metadata.finishDate);
		const properties = {};
		if (metadata.company) properties["company"] = metadata.company;
		if (metadata.author) properties["author"] = metadata.author;
		if (metadata.subject) properties["subject"] = metadata.subject;
		if (metadata.saveVersion) properties["saveVersion"] = metadata.saveVersion;
		const project = {
			externalSource: "microsoft_project_xml",
			externalProjectId: metadata.name || metadata.title || void 0,
			projectName: metadata.title || metadata.name || void 0,
			projectStart,
			projectFinish,
			manager: metadata.manager || void 0,
			calendarName: rawCalendars.find((c) => c.uid === projectCalendarUID)?.name || void 0,
			properties: Object.keys(properties).length > 0 ? properties : void 0
		};
		return {
			success: true,
			data: {
				source: {
					format: "microsoft_project_xml",
					fileName,
					fileSize: fileBuffer.byteLength,
					importId,
					sourceApplication: metadata.saveVersion ? `Microsoft Project (SaveVersion ${metadata.saveVersion})` : "Microsoft Project",
					rawRecordCount: importableTasks.length
				},
				project,
				items,
				dependencies,
				resources,
				calendar
			}
		};
	}
};
/**
* Resolve hierarchy from outline levels.
*
* MS Project XML hierarchy is determined by OutlineLevel:
*   Level 1 = top-level
*   Level 2 = child of nearest preceding level 1
*   Level N = child of nearest preceding level N-1
*
* This is the same algorithm used by MS Project's outline view
* and is identical to the Excel adapter's resolveHierarchy.
*/
function resolveHierarchyFromOutlineLevel(items) {
	if (items.length === 0) return;
	if (!items.some((item) => item.outlineLevel > 1)) return;
	const parentStack = new Array(Math.max(...items.map((i) => i.outlineLevel)) + 2).fill(null);
	for (const item of items) {
		const level = item.outlineLevel;
		const parentLevel = level - 1;
		item.parentCanonicalId = parentLevel >= 1 ? parentStack[parentLevel] : null;
		parentStack[level] = item.canonicalId;
		for (let l = level + 1; l < parentStack.length; l++) parentStack[l] = null;
	}
}
/** Singleton instance for registration */
var msProjectXmlAdapter = new MsProjectXmlAdapter();
//#endregion
//#region src/lib/timeplan-import/adapters/register-ms-project-xml-adapter.ts
/**
* TPI-4: MS Project XML Adapter Registration
*
* Registers the MS Project XML adapter with the global AdapterRegistry.
* Import this module to make the adapter available for use.
*
* Registration is side-effect-based: importing this module registers
* the adapter. This follows the same pattern as register-excel-adapter.ts.
*
* Usage:
*   import './adapters/register-ms-project-xml-adapter';
*   // MS Project XML adapter is now available via adapterRegistry.getAdapter('microsoft_project_xml')
*/
adapterRegistry.register(msProjectXmlAdapter);
//#endregion
export {};
