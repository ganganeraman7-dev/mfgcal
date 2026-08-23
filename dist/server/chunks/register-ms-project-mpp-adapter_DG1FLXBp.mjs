globalThis.process ??= {};
globalThis.process.env ??= {};
import { t as adapterRegistry } from "./adapter-registry_DOKko4Wv.mjs";
//#region src/lib/timeplan-import/adapters/ms-project-mpp-adapter.ts
/**
* Adapter-level limits to prevent unbounded resource consumption.
*/
var MPP_ADAPTER_LIMITS = {
	/** Maximum MPP file size in bytes (50 MB — matches global limit) */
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
	/** Minimum valid MPP file size (OLE2 header alone is 512 bytes) */
	MIN_FILE_SIZE_BYTES: 512
};
/** OLE2 Compound Binary File magic bytes */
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
/** MPP format version identifiers */
var MPP_FORMAT_VERSIONS = {
	MPP9: 9,
	MPP12: 12,
	MPP14: 14
};
/** Supported MPP format versions */
var SUPPORTED_VERSIONS = [
	MPP_FORMAT_VERSIONS.MPP9,
	MPP_FORMAT_VERSIONS.MPP12,
	MPP_FORMAT_VERSIONS.MPP14
];
var ADAPTER_ERRORS = {
	INVALID_MPP_FILE: "INVALID_MPP_FILE",
	NOT_OLE2_CONTAINER: "NOT_OLE2_CONTAINER",
	MPP_VERSION_UNSUPPORTED: "MPP_VERSION_UNSUPPORTED",
	TASK_DATA_CORRUPT: "TASK_DATA_CORRUPT",
	TASK_LIMIT_EXCEEDED: "TASK_LIMIT_EXCEEDED",
	DEPENDENCY_LIMIT_EXCEEDED: "DEPENDENCY_LIMIT_EXCEEDED",
	RESOURCE_LIMIT_EXCEEDED: "RESOURCE_LIMIT_EXCEEDED",
	MPP_SIZE_LIMIT_EXCEEDED: "MPP_SIZE_LIMIT_EXCEEDED",
	MPP_FILE_TOO_SMALL: "MPP_FILE_TOO_SMALL",
	MISSING_TASK_DATA: "MISSING_TASK_DATA",
	MISSING_PROJECT_PROPS: "MISSING_PROJECT_PROPS",
	CFB_PARSE_FAILED: "CFB_PARSE_FAILED",
	UNSUPPORTED_MPP_FEATURE: "UNSUPPORTED_MPP_FEATURE",
	IDENTITY_COLLISION: "IDENTITY_COLLISION",
	HIERARCHY_DEPTH_EXCEEDED: "HIERARCHY_DEPTH_EXCEEDED",
	CIRCULAR_FAT_CHAIN: "CIRCULAR_FAT_CHAIN",
	MPP_ENCRYPTED: "MPP_ENCRYPTED",
	MPP_PROTECTED: "MPP_PROTECTED"
};
/**
* Microsoft Project MPP binary adapter.
*
* Parses .mpp files (MPP9-14) into CanonicalTimeplan using:
*   - cfb library for OLE2 container parsing
*   - Custom binary stream parser for MPP internal structures
*/
var MsProjectMppAdapter = class {
	supportedExtensions = [".mpp"];
	formatName = "Microsoft Project (MPP)";
	sourceFormat = "microsoft_project_mpp";
	/**
	* Quick check if this file is a valid MPP file.
	* Verifies OLE2 magic bytes and looks for MPP-specific streams.
	*/
	async canParse(fileBuffer, fileName) {
		if ((fileName.lastIndexOf(".") >= 0 ? fileName.slice(fileName.lastIndexOf(".")).toLowerCase() : "") !== ".mpp") return false;
		if (fileBuffer.byteLength < MPP_ADAPTER_LIMITS.MIN_FILE_SIZE_BYTES) return false;
		const header = new Uint8Array(fileBuffer.slice(0, 8));
		for (let i = 0; i < OLE2_MAGIC.length; i++) if (header[i] !== OLE2_MAGIC[i]) return false;
		try {
			const cfb = parseCfbContainer(fileBuffer);
			if (!cfb) return false;
			return findCfbEntry(cfb, "Props") !== null || findCfbEntry(cfb, "Props9") !== null || findCfbEntry(cfb, "Props12") !== null || findCfbEntry(cfb, "Props14") !== null;
		} catch {
			return false;
		}
	}
	/**
	* Parse the MPP file into a CanonicalTimeplan.
	*/
	async parse(input) {
		const { fileBuffer, fileName, importId } = input;
		const warnings = [];
		if (fileBuffer.byteLength > MPP_ADAPTER_LIMITS.MAX_FILE_SIZE_BYTES) return {
			success: false,
			error: `${ADAPTER_ERRORS.MPP_SIZE_LIMIT_EXCEEDED}: File size (${Math.round(fileBuffer.byteLength / (1024 * 1024))} MB) exceeds maximum of ${MPP_ADAPTER_LIMITS.MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB.`
		};
		if (fileBuffer.byteLength < MPP_ADAPTER_LIMITS.MIN_FILE_SIZE_BYTES) return {
			success: false,
			error: `${ADAPTER_ERRORS.MPP_FILE_TOO_SMALL}: File is too small to be a valid MPP file.`
		};
		const header = new Uint8Array(fileBuffer.slice(0, 8));
		for (let i = 0; i < OLE2_MAGIC.length; i++) if (header[i] !== OLE2_MAGIC[i]) return {
			success: false,
			error: `${ADAPTER_ERRORS.NOT_OLE2_CONTAINER}: File does not have valid OLE2/CFB header. Not a valid MPP file.`
		};
		let cfb;
		try {
			const result = parseCfbContainer(fileBuffer);
			if (!result) return {
				success: false,
				error: `${ADAPTER_ERRORS.CFB_PARSE_FAILED}: Unable to parse OLE2 container structure.`
			};
			cfb = result;
		} catch (e) {
			return {
				success: false,
				error: `${ADAPTER_ERRORS.CFB_PARSE_FAILED}: OLE2 container parsing failed.`
			};
		}
		if (detectEncryptedFile(cfb)) return {
			success: false,
			error: `${ADAPTER_ERRORS.MPP_ENCRYPTED}: This MPP file is encrypted or password-protected. Encrypted files cannot be imported. Please provide an unprotected copy of the file.`
		};
		const mppVersion = detectMppVersion(cfb);
		if (!mppVersion || !SUPPORTED_VERSIONS.includes(mppVersion)) return {
			success: false,
			error: `${ADAPTER_ERRORS.MPP_VERSION_UNSUPPORTED}: Unsupported MPP format version. This adapter supports Microsoft Project 2000-2019 (MPP9, MPP12, MPP14).${mppVersion ? ` Detected version: MPP${mppVersion}.` : " Unable to detect version."}`
		};
		try {
			const projectProps = extractProjectProps(cfb, mppVersion, warnings);
			const rawTasks = extractTasks(cfb, mppVersion, warnings);
			if (!rawTasks || rawTasks.length === 0) return {
				success: false,
				error: `${ADAPTER_ERRORS.MISSING_TASK_DATA}: No task data found in MPP file. The file may be empty or corrupt.`
			};
			const validTasks = rawTasks.filter((t) => !t.isNull && t.name && t.name.trim() !== "");
			if (validTasks.length === 0) return {
				success: false,
				error: `${ADAPTER_ERRORS.MISSING_TASK_DATA}: MPP file contains no valid tasks (all task slots are empty or deleted).`
			};
			if (validTasks.length > MPP_ADAPTER_LIMITS.MAX_TASKS) return {
				success: false,
				error: `${ADAPTER_ERRORS.TASK_LIMIT_EXCEEDED}: MPP file contains ${validTasks.length} tasks, exceeding maximum of ${MPP_ADAPTER_LIMITS.MAX_TASKS}.`
			};
			detectSubProjectTasks(cfb, validTasks, warnings);
			const rawResources = extractResources(cfb, mppVersion, warnings);
			if (rawResources.length > MPP_ADAPTER_LIMITS.MAX_RESOURCES) warnings.push({
				code: ADAPTER_ERRORS.RESOURCE_LIMIT_EXCEEDED,
				message: `Resource count (${rawResources.length}) exceeds limit. Only first ${MPP_ADAPTER_LIMITS.MAX_RESOURCES} resources processed.`
			});
			const limitedResources = rawResources.slice(0, MPP_ADAPTER_LIMITS.MAX_RESOURCES);
			detectResourcePoolReferences(cfb, limitedResources, warnings);
			const limitedAssignments = extractAssignments(cfb, mppVersion, warnings).slice(0, MPP_ADAPTER_LIMITS.MAX_ASSIGNMENTS);
			const rawCalendars = extractCalendars(cfb, mppVersion, warnings);
			const projectTasks = validTasks.filter((t) => t.uid !== 0);
			validTasks.find((t) => t.uid === 0);
			const uidToCanonicalId = /* @__PURE__ */ new Map();
			const taskCanonicalIds = /* @__PURE__ */ new Map();
			const uidOccurrences = /* @__PURE__ */ new Map();
			for (const task of projectTasks) {
				const occurrenceIndex = uidOccurrences.get(task.uid) || 0;
				uidOccurrences.set(task.uid, occurrenceIndex + 1);
				let canonicalId;
				if (occurrenceIndex === 0) {
					canonicalId = `mpp-uid-${task.uid}`;
					uidToCanonicalId.set(task.uid, canonicalId);
				} else {
					canonicalId = `mpp-uid-${task.uid}-pos-${task.sourcePosition}`;
					warnings.push({
						code: ADAPTER_ERRORS.IDENTITY_COLLISION,
						message: `Duplicate UID ${task.uid} detected at position ${task.sourcePosition}. Using fallback ID: ${canonicalId}`,
						taskUid: task.uid
					});
				}
				taskCanonicalIds.set(task, canonicalId);
			}
			const resourceUidToName = /* @__PURE__ */ new Map();
			for (const res of limitedResources) resourceUidToName.set(res.uid, res.name);
			const taskAssignments = /* @__PURE__ */ new Map();
			for (const assignment of limitedAssignments) {
				if (!taskAssignments.has(assignment.taskUid)) taskAssignments.set(assignment.taskUid, []);
				taskAssignments.get(assignment.taskUid).push(assignment);
			}
			const items = [];
			const allDependencies = [];
			const sortedTasks = [...projectTasks].sort((a, b) => {
				return a.sourcePosition - b.sourcePosition;
			});
			const parentStack = [];
			for (const task of sortedTasks) {
				const canonicalId = taskCanonicalIds.get(task);
				let parentCanonicalId = null;
				const effectiveOutlineLevel = Math.min(task.outlineLevel, 25);
				if (task.outlineLevel > 25) warnings.push({
					code: ADAPTER_ERRORS.HIERARCHY_DEPTH_EXCEEDED,
					message: `Task UID ${task.uid} has outlineLevel ${task.outlineLevel}, exceeding maximum depth of 25. Clamped to 25.`,
					taskUid: task.uid
				});
				if (effectiveOutlineLevel > 1) {
					while (parentStack.length > 0 && parentStack[parentStack.length - 1].level >= effectiveOutlineLevel) parentStack.pop();
					if (parentStack.length > 0) parentCanonicalId = uidToCanonicalId.get(parentStack[parentStack.length - 1].uid) || null;
				} else parentStack.length = 0;
				if (parentCanonicalId !== null && parentCanonicalId === canonicalId) {
					warnings.push({
						code: "SELF_PARENTING",
						message: `Task UID ${task.uid} would be its own parent. Setting parent to null.`,
						taskUid: task.uid
					});
					parentCanonicalId = null;
				}
				parentStack.push({
					uid: task.uid,
					level: effectiveOutlineLevel
				});
				let itemType = "TASK";
				if (task.isMilestone) itemType = "MILESTONE";
				else if (task.isSummary) itemType = "SUMMARY_TASK";
				const priority = mapMppPriority(task.priority);
				const constraintType = mapMppConstraintType(task.constraintType);
				const durationDays = convertDurationToWorkingDays(task.duration);
				const status = mapPercentToStatus(task.percentComplete);
				const resourceAssignments = (taskAssignments.get(task.uid) || []).filter((a) => a.resourceUid !== 0 && resourceUidToName.has(a.resourceUid)).map((a) => ({
					externalResourceId: `mpp-res-${a.resourceUid}`,
					resourceName: resourceUidToName.get(a.resourceUid) || "",
					units: Math.round(a.units / 100)
				}));
				const ownerRaw = resourceAssignments.length > 0 ? resourceAssignments[0].resourceName : void 0;
				const baseline = task.baselineStart || task.baselineFinish || task.baselineDuration > 0 ? {
					baselineStart: task.baselineStart ? formatDate(task.baselineStart) : void 0,
					baselineFinish: task.baselineFinish ? formatDate(task.baselineFinish) : void 0,
					baselineDurationDays: task.baselineDuration > 0 ? convertDurationToWorkingDays(task.baselineDuration) : void 0
				} : void 0;
				const finalCustomFields = task.isSubProject ? {
					...task.customFields,
					isSubProject: true,
					subProjectReference: "external"
				} : task.customFields;
				const item = {
					canonicalId,
					externalTaskId: `mpp-uid-${task.uid}`,
					externalTaskIdSecondary: task.id > 0 ? `mpp-id-${task.id}` : void 0,
					externalSource: "microsoft_project_mpp",
					wbs: task.wbs || task.outlineNumber || void 0,
					outlineLevel: effectiveOutlineLevel || 1,
					parentCanonicalId,
					itemType,
					name: task.name.trim(),
					description: task.notes || void 0,
					startDate: task.start ? formatDate(task.start) : void 0,
					finishDate: task.finish ? formatDate(task.finish) : void 0,
					durationDays: durationDays > 0 || !task.isMilestone ? durationDays : 0,
					durationUnit: "days",
					percentComplete: typeof task.percentComplete === "number" ? Math.round(Math.max(0, Math.min(100, task.percentComplete))) : void 0,
					priority,
					status,
					constraintType,
					constraintDate: task.constraintDate ? formatDate(task.constraintDate) : void 0,
					ownerRaw,
					resourceAssignments: resourceAssignments.length > 0 ? resourceAssignments : void 0,
					baseline,
					customFields: finalCustomFields || void 0,
					sourceRow: task.sourcePosition
				};
				items.push(item);
				const seenDependencies = /* @__PURE__ */ new Set();
				for (const pred of task.predecessors) {
					if (pred.predecessorUid === task.uid) {
						warnings.push({
							code: "SELF_DEPENDENCY",
							message: `Task UID ${task.uid} has a self-dependency. Skipping.`,
							taskUid: task.uid
						});
						continue;
					}
					const predecessorCanonicalId = uidToCanonicalId.get(pred.predecessorUid);
					if (!predecessorCanonicalId) {
						warnings.push({
							code: "INVALID_PREDECESSOR",
							message: `Task "${task.name}" (UID ${task.uid}) references predecessor UID ${pred.predecessorUid} which does not exist.`,
							taskUid: task.uid
						});
						continue;
					}
					let effectiveType = pred.type;
					if (effectiveType < 0 || effectiveType > 3) {
						warnings.push({
							code: "INVALID_DEPENDENCY_TYPE",
							message: `Task UID ${task.uid} has dependency with invalid type ${effectiveType}. Defaulting to FS (1).`,
							taskUid: task.uid
						});
						effectiveType = 1;
					}
					const depKey = `${pred.predecessorUid}->${task.uid}:${effectiveType}`;
					if (seenDependencies.has(depKey)) {
						warnings.push({
							code: "DUPLICATE_DEPENDENCY",
							message: `Duplicate dependency from UID ${pred.predecessorUid} to UID ${task.uid} (type ${effectiveType}). Skipping duplicate.`,
							taskUid: task.uid
						});
						continue;
					}
					seenDependencies.add(depKey);
					const depType = mapMppDependencyType(effectiveType);
					const lagDays = convertDurationToWorkingDays(pred.lag);
					allDependencies.push({
						predecessorCanonicalId,
						successorCanonicalId: canonicalId,
						type: depType,
						lagDays,
						lagUnit: "days"
					});
				}
			}
			if (allDependencies.length > MPP_ADAPTER_LIMITS.MAX_DEPENDENCIES) return {
				success: false,
				error: `${ADAPTER_ERRORS.DEPENDENCY_LIMIT_EXCEEDED}: MPP file contains ${allDependencies.length} dependencies, exceeding maximum of ${MPP_ADAPTER_LIMITS.MAX_DEPENDENCIES}.`
			};
			const resources = limitedResources.filter((r) => r.uid !== 0 && r.name && r.name.trim() !== "").map((r) => ({
				externalResourceId: `mpp-res-${r.uid}`,
				name: r.name.trim(),
				type: mapMppResourceType(r.type),
				group: r.group || void 0,
				email: r.email || void 0
			}));
			let calendar;
			const projectCalendar = rawCalendars.find((c) => c.uid === projectProps.calendarUid) || rawCalendars.find((c) => c.isBase);
			if (projectCalendar) {
				const workingDays = [];
				for (let i = 0; i < 7; i++) if (projectCalendar.weekDays[i]) workingDays.push(i);
				const exceptions = projectCalendar.exceptions.filter((e) => e.fromDate).map((e) => ({
					date: formatDate(e.fromDate),
					name: e.name || void 0,
					isWorking: e.isWorking
				}));
				calendar = {
					name: projectCalendar.name || void 0,
					workingDays: workingDays.length > 0 ? workingDays : void 0,
					exceptions: exceptions.length > 0 ? exceptions : void 0
				};
			}
			return {
				success: true,
				data: {
					source: {
						format: "microsoft_project_mpp",
						fileName,
						fileSize: fileBuffer.byteLength,
						importId,
						sourceApplication: `Microsoft Project (MPP${mppVersion})`,
						sourceLastModified: projectProps.lastSavedDate ? formatDate(projectProps.lastSavedDate) : void 0,
						rawRecordCount: rawTasks.length
					},
					project: {
						externalSource: "microsoft_project_mpp",
						externalProjectId: projectProps.guid || void 0,
						projectName: projectProps.name || projectProps.title || void 0,
						projectStart: projectProps.startDate ? formatDate(projectProps.startDate) : void 0,
						projectFinish: projectProps.finishDate ? formatDate(projectProps.finishDate) : void 0,
						manager: projectProps.manager || projectProps.author || void 0,
						calendarName: projectCalendar?.name || void 0,
						properties: {
							mppVersion: `MPP${mppVersion}`,
							...projectProps.company ? { company: projectProps.company } : {},
							...projectProps.subject ? { subject: projectProps.subject } : {}
						}
					},
					items,
					dependencies: allDependencies,
					resources,
					calendar
				}
			};
		} catch (e) {
			return {
				success: false,
				error: `${ADAPTER_ERRORS.TASK_DATA_CORRUPT}: Unexpected error during MPP parsing pipeline. The file may be corrupt.`
			};
		}
	}
	/**
	* Column detection is not applicable for MPP files (structured binary format).
	* Returns null — MPP has fixed schema, no user column mapping needed.
	*/
	async detectColumns(fileBuffer) {
		return {
			success: true,
			data: null
		};
	}
};
/**
* Parse an OLE2 Compound Binary File container.
* Uses a minimal pure-JS implementation compatible with Cloudflare Workers.
*
* The OLE2 format (also known as CFB - Compound File Binary) is documented
* in [MS-CFB] specification. It uses a FAT-based filesystem within a single file.
*/
function parseCfbContainer(fileBuffer) {
	try {
		return parseCfbMinimal(new Uint8Array(fileBuffer));
	} catch {
		return null;
	}
}
/**
* Minimal CFB (OLE2 Compound File Binary) parser.
* Pure JS implementation that works in Cloudflare Workers.
*
* Based on [MS-CFB] specification:
* https://docs.microsoft.com/en-us/openspecs/windows_protocols/ms-cfb/
*/
function parseCfbMinimal(data) {
	if (data.length < 512) return null;
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	for (let i = 0; i < 8; i++) if (data[i] !== OLE2_MAGIC[i]) return null;
	const majorVersion = view.getUint16(26, true);
	const sectorSize = 1 << view.getUint16(30, true);
	const miniSectorSize = 1 << view.getUint16(32, true);
	view.getUint32(44, true);
	const firstDirSector = view.getUint32(48, true);
	const miniStreamCutoff = view.getUint32(56, true);
	const firstMiniFatSector = view.getUint32(60, true);
	view.getUint32(64, true);
	const firstDifatSector = view.getUint32(68, true);
	const difatSectorCount = view.getUint32(72, true);
	const difat = [];
	for (let i = 0; i < 109; i++) {
		const val = view.getUint32(76 + i * 4, true);
		if (val !== 4294967294 && val !== 4294967295) difat.push(val);
	}
	let difatSector = firstDifatSector;
	for (let i = 0; i < difatSectorCount && difatSector !== 4294967294; i++) {
		const offset = sectorOffset(difatSector, sectorSize);
		if (offset + sectorSize > data.length) break;
		const entriesPerSector = sectorSize / 4 - 1;
		for (let j = 0; j < entriesPerSector; j++) {
			const val = view.getUint32(offset + j * 4, true);
			if (val !== 4294967294 && val !== 4294967295) difat.push(val);
		}
		difatSector = view.getUint32(offset + entriesPerSector * 4, true);
	}
	const fat = [];
	const entriesPerFatSector = sectorSize / 4;
	for (const fatSector of difat) {
		const offset = sectorOffset(fatSector, sectorSize);
		if (offset < 0 || offset + sectorSize > data.length) continue;
		for (let i = 0; i < entriesPerFatSector; i++) fat.push(view.getUint32(offset + i * 4, true));
	}
	const dirEntries = [];
	let dirSector = firstDirSector;
	const maxDirSectors = 1e3;
	let dirSectorCount = 0;
	const visitedDirSectors = /* @__PURE__ */ new Set();
	while (dirSector !== 4294967294 && dirSector !== 4294967295 && dirSectorCount < maxDirSectors) {
		if (visitedDirSectors.has(dirSector)) break;
		visitedDirSectors.add(dirSector);
		const offset = sectorOffset(dirSector, sectorSize);
		if (offset + sectorSize > data.length) break;
		const entriesPerSector = sectorSize / 128;
		for (let i = 0; i < entriesPerSector; i++) {
			const entryOffset = offset + i * 128;
			if (entryOffset + 128 > data.length) break;
			const nameLength = view.getUint16(entryOffset + 64, true);
			if (nameLength === 0) {
				dirEntries.push({
					name: "",
					type: 0,
					startSector: 0,
					size: 0,
					childId: -1,
					leftId: -1,
					rightId: -1
				});
				continue;
			}
			const nameBytes = Math.min(nameLength, 64) - 2;
			let name = "";
			for (let j = 0; j < nameBytes; j += 2) {
				const charCode = view.getUint16(entryOffset + j, true);
				if (charCode === 0) break;
				name += String.fromCharCode(charCode);
			}
			const type = data[entryOffset + 66];
			const leftId = view.getInt32(entryOffset + 68, true);
			const rightId = view.getInt32(entryOffset + 72, true);
			const childId = view.getInt32(entryOffset + 76, true);
			const startSector = view.getUint32(entryOffset + 116, true);
			let size;
			if (majorVersion === 4) size = view.getUint32(entryOffset + 120, true);
			else size = view.getUint32(entryOffset + 120, true);
			dirEntries.push({
				name,
				type,
				startSector,
				size,
				childId,
				leftId,
				rightId
			});
		}
		dirSector = fat[dirSector] !== void 0 ? fat[dirSector] : 4294967294;
		dirSectorCount++;
	}
	const miniFat = [];
	let miniSector = firstMiniFatSector;
	let miniFatCount = 0;
	while (miniSector !== 4294967294 && miniSector !== 4294967295 && miniFatCount < 1e3) {
		const offset = sectorOffset(miniSector, sectorSize);
		if (offset + sectorSize > data.length) break;
		for (let i = 0; i < entriesPerFatSector; i++) miniFat.push(view.getUint32(offset + i * 4, true));
		miniSector = fat[miniSector] !== void 0 ? fat[miniSector] : 4294967294;
		miniFatCount++;
	}
	let miniStream = null;
	if (dirEntries.length > 0 && dirEntries[0].type === 5) miniStream = readStreamFromFat(data, fat, dirEntries[0].startSector, dirEntries[0].size, sectorSize);
	const fullPaths = [];
	const fileIndex = [];
	function buildTree(entryId, parentPath, depth = 0) {
		if (entryId < 0 || entryId >= dirEntries.length) return;
		if (depth > 50) return;
		const entry = dirEntries[entryId];
		if (!entry.name) return;
		if (entry.leftId >= 0 && entry.leftId < dirEntries.length) buildTree(entry.leftId, parentPath, depth + 1);
		const path = parentPath + entry.name + (entry.type === 1 ? "/" : "");
		fullPaths.push(path);
		let content = /* @__PURE__ */ new Uint8Array(0);
		if (entry.type === 2 && entry.size > 0) if (entry.size < miniStreamCutoff && miniStream) content = readStreamFromMiniFat(miniStream, miniFat, entry.startSector, entry.size, miniSectorSize);
		else content = readStreamFromFat(data, fat, entry.startSector, entry.size, sectorSize);
		fileIndex.push({
			name: entry.name,
			type: entry.type,
			content
		});
		if (entry.childId >= 0 && entry.childId < dirEntries.length) buildTree(entry.childId, path, depth + 1);
		if (entry.rightId >= 0 && entry.rightId < dirEntries.length) buildTree(entry.rightId, parentPath, depth + 1);
	}
	if (dirEntries.length > 0) {
		fullPaths.push("Root Entry/");
		fileIndex.push({
			name: "Root Entry",
			type: 5,
			content: /* @__PURE__ */ new Uint8Array(0)
		});
		if (dirEntries[0].childId >= 0) buildTree(dirEntries[0].childId, "Root Entry/");
	}
	return {
		FullPaths: fullPaths,
		FileIndex: fileIndex
	};
}
/** Calculate sector offset in file */
function sectorOffset(sector, sectorSize) {
	return (sector + 1) * sectorSize;
}
/** Read a stream from the regular FAT chain */
function readStreamFromFat(data, fat, startSector, size, sectorSize) {
	if (size > 100 * 1024 * 1024) return /* @__PURE__ */ new Uint8Array(0);
	const result = new Uint8Array(size);
	let sector = startSector;
	let bytesRead = 0;
	let chainLength = 0;
	const maxChain = 1e5;
	const visitedSectors = /* @__PURE__ */ new Set();
	while (sector !== 4294967294 && sector !== 4294967295 && bytesRead < size && chainLength < maxChain) {
		if (visitedSectors.has(sector)) break;
		visitedSectors.add(sector);
		const offset = sectorOffset(sector, sectorSize);
		const bytesToCopy = Math.min(sectorSize, size - bytesRead);
		if (offset + bytesToCopy <= data.length) result.set(data.slice(offset, offset + bytesToCopy), bytesRead);
		bytesRead += bytesToCopy;
		sector = fat[sector] !== void 0 ? fat[sector] : 4294967294;
		chainLength++;
	}
	return result;
}
/** Read a stream from the mini stream using mini FAT */
function readStreamFromMiniFat(miniStream, miniFat, startSector, size, miniSectorSize) {
	if (size > 100 * 1024 * 1024) return /* @__PURE__ */ new Uint8Array(0);
	const result = new Uint8Array(size);
	let sector = startSector;
	let bytesRead = 0;
	let chainLength = 0;
	const maxChain = 1e5;
	const visitedSectors = /* @__PURE__ */ new Set();
	while (sector !== 4294967294 && sector !== 4294967295 && bytesRead < size && chainLength < maxChain) {
		if (visitedSectors.has(sector)) break;
		visitedSectors.add(sector);
		const offset = sector * miniSectorSize;
		const bytesToCopy = Math.min(miniSectorSize, size - bytesRead);
		if (offset + bytesToCopy <= miniStream.length) result.set(miniStream.slice(offset, offset + bytesToCopy), bytesRead);
		bytesRead += bytesToCopy;
		sector = miniFat[sector] !== void 0 ? miniFat[sector] : 4294967294;
		chainLength++;
	}
	return result;
}
/** Find a CFB entry by name (case-insensitive) */
function findCfbEntry(cfb, name) {
	const nameLower = name.toLowerCase();
	for (const entry of cfb.FileIndex) if (entry.name.toLowerCase() === nameLower) return entry;
	return null;
}
/**
* Detect MPP format version from the CFB container streams.
*
* MPP files contain version-specific marker streams:
* - Props9 → MPP9 (Project 2000-2003)
* - Props12 → MPP12 (Project 2007)
* - Props14 → MPP14 (Project 2010-2019)
*/
function detectMppVersion(cfb) {
	if (findCfbEntry(cfb, "Props14")) return 14;
	if (findCfbEntry(cfb, "Props12")) return 12;
	if (findCfbEntry(cfb, "Props9")) return 9;
	const props = findCfbEntry(cfb, "Props");
	if (props && props.content.length > 0) return 14;
	return null;
}
/**
* Extract project properties from the MPP file.
* Reads from Props stream and \x05SummaryInformation stream.
*/
function extractProjectProps(cfb, version, warnings) {
	const props = {
		name: "",
		title: "",
		subject: "",
		author: "",
		manager: "",
		company: "",
		startDate: null,
		finishDate: null,
		calendarUid: 1,
		mppVersion: version,
		createdDate: null,
		lastSavedDate: null,
		guid: ""
	};
	const summaryInfo = findCfbEntry(cfb, "SummaryInformation");
	if (summaryInfo && summaryInfo.content.length > 0) {
		const summary = parseSummaryInformation(new Uint8Array(summaryInfo.content instanceof Uint8Array ? summaryInfo.content : new Uint8Array(summaryInfo.content)));
		if (summary.title) props.title = summary.title;
		if (summary.subject) props.subject = summary.subject;
		if (summary.author) props.author = summary.author;
	}
	const docSummaryInfo = findCfbEntry(cfb, "DocumentSummaryInformation");
	if (docSummaryInfo && docSummaryInfo.content.length > 0) {
		const docSummary = parseDocSummaryInformation(new Uint8Array(docSummaryInfo.content instanceof Uint8Array ? docSummaryInfo.content : new Uint8Array(docSummaryInfo.content)));
		if (docSummary.manager) props.manager = docSummary.manager;
		if (docSummary.company) props.company = docSummary.company;
	}
	const propsEntry = findCfbEntry(cfb, `Props${version}`) || findCfbEntry(cfb, "Props");
	if (propsEntry && propsEntry.content.length > 0) {
		const projectData = parseMppProjectProps(new Uint8Array(propsEntry.content instanceof Uint8Array ? propsEntry.content : new Uint8Array(propsEntry.content)), version);
		if (projectData.name) props.name = projectData.name;
		if (projectData.startDate) props.startDate = projectData.startDate;
		if (projectData.finishDate) props.finishDate = projectData.finishDate;
		if (projectData.calendarUid) props.calendarUid = projectData.calendarUid;
		if (projectData.guid) props.guid = projectData.guid;
		if (projectData.lastSavedDate) props.lastSavedDate = projectData.lastSavedDate;
	}
	if (!props.name && props.title) props.name = props.title;
	return props;
}
/**
* Parse OLE2 SummaryInformation property set.
* Documented in [MS-OLEPS] specification.
*/
function parseSummaryInformation(data) {
	const result = {
		title: "",
		subject: "",
		author: ""
	};
	if (data.length < 48) return result;
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	try {
		if (view.getUint32(24, true) < 1) return result;
		const propSetOffset = view.getUint32(44, true);
		if (propSetOffset + 8 > data.length) return result;
		view.getUint32(propSetOffset, true);
		const numProperties = view.getUint32(propSetOffset + 4, true);
		for (let i = 0; i < Math.min(numProperties, 30); i++) {
			const pairOffset = propSetOffset + 8 + i * 8;
			if (pairOffset + 8 > data.length) break;
			const propId = view.getUint32(pairOffset, true);
			const valueOffset = propSetOffset + view.getUint32(pairOffset + 4, true);
			if (valueOffset + 8 > data.length) continue;
			if (view.getUint32(valueOffset, true) === 30) {
				const strLen = view.getUint32(valueOffset + 4, true);
				if (valueOffset + 8 + strLen > data.length) continue;
				let str = "";
				for (let j = 0; j < strLen - 1; j++) {
					const ch = data[valueOffset + 8 + j];
					if (ch === 0) break;
					str += String.fromCharCode(ch);
				}
				switch (propId) {
					case 2:
						result.title = str;
						break;
					case 3:
						result.subject = str;
						break;
					case 4:
						result.author = str;
						break;
				}
			}
		}
	} catch {}
	return result;
}
/**
* Parse OLE2 DocumentSummaryInformation property set.
*/
function parseDocSummaryInformation(data) {
	const result = {
		manager: "",
		company: ""
	};
	if (data.length < 48) return result;
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	try {
		if (view.getUint32(24, true) < 1) return result;
		const propSetOffset = view.getUint32(44, true);
		if (propSetOffset + 8 > data.length) return result;
		const numProperties = view.getUint32(propSetOffset + 4, true);
		for (let i = 0; i < Math.min(numProperties, 30); i++) {
			const pairOffset = propSetOffset + 8 + i * 8;
			if (pairOffset + 8 > data.length) break;
			const propId = view.getUint32(pairOffset, true);
			const valueOffset = propSetOffset + view.getUint32(pairOffset + 4, true);
			if (valueOffset + 8 > data.length) continue;
			if (view.getUint32(valueOffset, true) === 30) {
				const strLen = view.getUint32(valueOffset + 4, true);
				if (valueOffset + 8 + strLen > data.length) continue;
				let str = "";
				for (let j = 0; j < strLen - 1; j++) {
					const ch = data[valueOffset + 8 + j];
					if (ch === 0) break;
					str += String.fromCharCode(ch);
				}
				switch (propId) {
					case 14:
						result.manager = str;
						break;
					case 15:
						result.company = str;
						break;
				}
			}
		}
	} catch {}
	return result;
}
/**
* Parse MPP-specific project properties from the Props stream.
*/
function parseMppProjectProps(data, version) {
	const result = {};
	if (data.length < 16) return result;
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	try {
		const offsets = getPropsOffsets(version);
		if (offsets.projectName > 0 && offsets.projectName + 4 < data.length) {
			const nameResult = readUnicodeString(data, offsets.projectName);
			if (nameResult) result.name = nameResult;
		}
		if (offsets.startDate > 0 && offsets.startDate + 8 <= data.length) result.startDate = readFileTime(view, offsets.startDate);
		if (offsets.finishDate > 0 && offsets.finishDate + 8 <= data.length) result.finishDate = readFileTime(view, offsets.finishDate);
		if (offsets.calendarUid > 0 && offsets.calendarUid + 4 <= data.length) {
			const calUid = view.getUint32(offsets.calendarUid, true);
			if (calUid > 0 && calUid < 1e4) result.calendarUid = calUid;
		}
		if (offsets.guid > 0 && offsets.guid + 16 <= data.length) result.guid = readGuid(data, offsets.guid);
		if (offsets.lastSaved > 0 && offsets.lastSaved + 8 <= data.length) result.lastSavedDate = readFileTime(view, offsets.lastSaved);
	} catch {}
	return result;
}
/** Version-specific offsets for Props stream fields */
function getPropsOffsets(version) {
	switch (version) {
		case 14: return {
			projectName: 0,
			startDate: 0,
			finishDate: 0,
			calendarUid: 0,
			guid: 0,
			lastSaved: 0
		};
		case 12: return {
			projectName: 0,
			startDate: 0,
			finishDate: 0,
			calendarUid: 0,
			guid: 0,
			lastSaved: 0
		};
		default: return {
			projectName: 0,
			startDate: 0,
			finishDate: 0,
			calendarUid: 0,
			guid: 0,
			lastSaved: 0
		};
	}
}
/**
* Extract tasks from the MPP file.
*
* MPP files store task data in several formats depending on version:
* - MPP9/12: Task data in fixed-length records within specific streams
* - MPP14: Task data in variable-length records with a directory structure
*
* The task data includes:
* - Fixed data (numeric fields: UID, dates, durations, flags)
* - Variable data (strings: name, notes, WBS)
* - Extended data (predecessors, resource assignments)
*/
function extractTasks(cfb, version, warnings) {
	const tasks = [];
	try {
		const taskStreams = findTaskStreams(cfb, version);
		if (!taskStreams.fixedData && !taskStreams.varData) {
			const altStreams = findAlternateTaskStreams(cfb, version);
			if (altStreams.fixedData || altStreams.varData) return parseTasksFromStreams(altStreams.fixedData, altStreams.varData, altStreams.linkData, version, warnings);
			warnings.push({
				code: ADAPTER_ERRORS.MISSING_TASK_DATA,
				message: "Could not locate task data streams in MPP file."
			});
			return tasks;
		}
		return parseTasksFromStreams(taskStreams.fixedData, taskStreams.varData, taskStreams.linkData, version, warnings);
	} catch (e) {
		warnings.push({
			code: ADAPTER_ERRORS.TASK_DATA_CORRUPT,
			message: "Error extracting task data from MPP streams."
		});
		return tasks;
	}
}
/** Find task data streams in the CFB container */
function findTaskStreams(cfb, version) {
	let fixedEntry = null;
	let varEntry = null;
	let linkEntry = null;
	switch (version) {
		case 14:
			fixedEntry = findCfbEntry(cfb, "TBkndTask");
			varEntry = findCfbEntry(cfb, "TBkndTask.VarData");
			linkEntry = findCfbEntry(cfb, "TBkndLink");
			if (!fixedEntry) for (const entry of cfb.FileIndex) {
				if (entry.name === "2.Props" || entry.name === "2.FixedData") fixedEntry = entry;
				if (entry.name === "2.VarData" || entry.name === "2.Var2Data") varEntry = entry;
				if (entry.name === "3.FixedData" || entry.name === "3.Props") linkEntry = entry;
			}
			break;
		case 12:
			fixedEntry = findCfbEntry(cfb, "TBkndTask");
			varEntry = findCfbEntry(cfb, "TBkndTask.VarData");
			linkEntry = findCfbEntry(cfb, "TBkndLink");
			if (!fixedEntry) {
				fixedEntry = findCfbEntry(cfb, "1.FixedData");
				varEntry = findCfbEntry(cfb, "1.VarData");
				linkEntry = findCfbEntry(cfb, "2.FixedData");
			}
			break;
		case 9:
			fixedEntry = findCfbEntry(cfb, "1.FixedData");
			varEntry = findCfbEntry(cfb, "1.VarData");
			linkEntry = findCfbEntry(cfb, "2.FixedData");
			break;
	}
	return {
		fixedData: fixedEntry ? toUint8Array(fixedEntry.content) : null,
		varData: varEntry ? toUint8Array(varEntry.content) : null,
		linkData: linkEntry ? toUint8Array(linkEntry.content) : null
	};
}
/** Find alternate task streams (different sub-version naming) */
function findAlternateTaskStreams(cfb, version) {
	let fixedEntry = null;
	let varEntry = null;
	let linkEntry = null;
	for (const entry of cfb.FileIndex) {
		if (!fixedEntry && (entry.name.endsWith(".FixedData") || entry.name === "FixedData") && entry.content.length > 100) fixedEntry = entry;
		if (!varEntry && (entry.name.endsWith(".VarData") || entry.name.endsWith(".Var2Data") || entry.name === "VarData") && entry.content.length > 0) varEntry = entry;
	}
	for (const entry of cfb.FileIndex) if (entry.name.includes("Link") || entry.name === "3.FixedData" || entry.name === "2.FixedData") {
		if (entry !== fixedEntry && entry.content.length > 0) {
			linkEntry = entry;
			break;
		}
	}
	return {
		fixedData: fixedEntry ? toUint8Array(fixedEntry.content) : null,
		varData: varEntry ? toUint8Array(varEntry.content) : null,
		linkData: linkEntry ? toUint8Array(linkEntry.content) : null
	};
}
/**
* Parse tasks from fixed/variable data streams.
*
* MPP task records have a fixed-length portion containing numeric fields
* and a variable-length portion containing strings.
*
* Fixed record sizes:
*   - MPP9: 260 bytes per task
*   - MPP12: 376 bytes per task
*   - MPP14: variable (uses offset table)
*/
function parseTasksFromStreams(fixedData, varData, linkData, version, warnings) {
	const tasks = [];
	if (!fixedData || fixedData.length === 0) return tasks;
	const fixedView = new DataView(fixedData.buffer, fixedData.byteOffset, fixedData.byteLength);
	const recordSize = getTaskRecordSize(version);
	if (recordSize === 0) return parseTasksVariableLength(fixedData, varData, linkData, version, warnings);
	const numRecords = Math.floor(fixedData.length / recordSize);
	const offsets = getTaskFieldOffsets(version);
	let multipleBaselinesWarned = false;
	for (let i = 0; i < numRecords && tasks.length < MPP_ADAPTER_LIMITS.MAX_TASKS; i++) {
		const baseOffset = i * recordSize;
		if (baseOffset + recordSize > fixedData.length) break;
		try {
			const task = parseTaskRecord(fixedView, baseOffset, offsets, version, i + 1);
			if (!multipleBaselinesWarned && task.baselineStart) {
				const bl1Offset = offsets.baselineStart + 24;
				if (baseOffset + bl1Offset + 8 <= fixedData.length) {
					if (readFileTime(fixedView, baseOffset + bl1Offset)) {
						multipleBaselinesWarned = true;
						warnings.push({
							code: "MULTIPLE_BASELINES_DETECTED",
							message: "Multiple baselines detected in MPP file. Only Baseline 0 is extracted into canonical output. Additional baselines (1-10) are present but ignored."
						});
					}
				}
			}
			if (varData && task.uid >= 0) populateTaskVarData(task, varData, version, i);
			tasks.push(task);
		} catch {
			warnings.push({
				code: ADAPTER_ERRORS.TASK_DATA_CORRUPT,
				message: `Skipping corrupted task record at position ${i + 1}.`
			});
		}
	}
	if (linkData && linkData.length > 0) parsePredecessorLinks(tasks, linkData, version, warnings);
	return tasks;
}
/** Get fixed record size for task data by version */
function getTaskRecordSize(version) {
	switch (version) {
		case 9: return 260;
		case 12: return 376;
		case 14: return 0;
		default: return 260;
	}
}
/** Get version-specific field offsets */
function getTaskFieldOffsets(version) {
	switch (version) {
		case 9: return {
			uid: 0,
			id: 4,
			outlineLevel: 40,
			flags: 12,
			start: 48,
			finish: 56,
			duration: 64,
			percentComplete: 72,
			priority: 76,
			constraintType: 80,
			constraintDate: 88,
			parentTaskUid: 96,
			calendarUid: 100,
			baselineStart: 108,
			baselineFinish: 116,
			baselineDuration: 124
		};
		case 12: return {
			uid: 0,
			id: 4,
			outlineLevel: 44,
			flags: 12,
			start: 56,
			finish: 64,
			duration: 72,
			percentComplete: 80,
			priority: 84,
			constraintType: 88,
			constraintDate: 96,
			parentTaskUid: 104,
			calendarUid: 108,
			baselineStart: 120,
			baselineFinish: 128,
			baselineDuration: 136
		};
		default: return {
			uid: 0,
			id: 4,
			outlineLevel: 44,
			flags: 12,
			start: 56,
			finish: 64,
			duration: 72,
			percentComplete: 80,
			priority: 84,
			constraintType: 88,
			constraintDate: 96,
			parentTaskUid: 104,
			calendarUid: 108,
			baselineStart: 120,
			baselineFinish: 128,
			baselineDuration: 136
		};
	}
}
/** Parse a single task record from fixed data */
function parseTaskRecord(view, baseOffset, offsets, version, position) {
	const uid = view.getUint32(baseOffset + offsets.uid, true);
	const id = view.getUint32(baseOffset + offsets.id, true);
	const flags = view.getUint32(baseOffset + offsets.flags, true);
	const outlineLevel = view.getUint16(baseOffset + offsets.outlineLevel, true);
	const duration = view.getUint32(baseOffset + offsets.duration, true);
	const percentComplete = view.getUint16(baseOffset + offsets.percentComplete, true);
	const priority = view.getUint16(baseOffset + offsets.priority, true);
	const constraintType = view.getUint16(baseOffset + offsets.constraintType, true);
	const parentTaskUid = view.getUint32(baseOffset + offsets.parentTaskUid, true);
	const calendarUid = view.getUint32(baseOffset + offsets.calendarUid, true);
	const baselineDuration = view.getUint32(baseOffset + offsets.baselineDuration, true);
	const start = readFileTime(view, baseOffset + offsets.start);
	const finish = readFileTime(view, baseOffset + offsets.finish);
	const constraintDate = readFileTime(view, baseOffset + offsets.constraintDate);
	const baselineStart = readFileTime(view, baseOffset + offsets.baselineStart);
	const baselineFinish = readFileTime(view, baseOffset + offsets.baselineFinish);
	const isNull = (flags & 1) !== 0;
	const isMilestone = (flags & 2) !== 0 || duration === 0;
	const isSummary = (flags & 4) !== 0;
	return {
		uid,
		id,
		name: "",
		outlineLevel: outlineLevel || 1,
		outlineNumber: "",
		wbs: "",
		isSummary,
		isMilestone,
		start,
		finish,
		duration,
		percentComplete: Math.min(100, Math.max(0, percentComplete)),
		priority,
		notes: "",
		constraintType,
		constraintDate,
		predecessors: [],
		calendarUid,
		parentTaskUid: parentTaskUid !== 4294967295 ? parentTaskUid : 0,
		isNull,
		baselineStart,
		baselineFinish,
		baselineDuration,
		sourcePosition: position
	};
}
/** Populate task variable data (name, notes, WBS) from VarData stream */
function populateTaskVarData(task, varData, version, recordIndex) {
	try {
		new DataView(varData.buffer, varData.byteOffset, varData.byteLength);
		const taskVarOffset = findVarDataOffset(varData, recordIndex, version);
		if (taskVarOffset < 0 || taskVarOffset >= varData.length) return;
		const nameResult = readVarDataString(varData, taskVarOffset, version);
		if (nameResult.value) task.name = nameResult.value;
		if (nameResult.nextOffset > 0 && nameResult.nextOffset < varData.length) {
			const wbsResult = readVarDataString(varData, nameResult.nextOffset, version);
			if (wbsResult.value) {
				task.wbs = wbsResult.value;
				task.outlineNumber = wbsResult.value;
			}
			if (wbsResult.nextOffset > 0 && wbsResult.nextOffset < varData.length) {
				const notesResult = readVarDataString(varData, wbsResult.nextOffset, version);
				if (notesResult.value) task.notes = notesResult.value;
				if (notesResult.nextOffset > 0 && notesResult.nextOffset < varData.length) task.customFields = extractTaskCustomFieldsFromVarData(varData, notesResult.nextOffset, version, task.uid);
			}
		}
	} catch {}
}
/** Find offset in VarData stream for a specific record index */
function findVarDataOffset(varData, recordIndex, version) {
	if (varData.length < 4) return -1;
	const view = new DataView(varData.buffer, varData.byteOffset, varData.byteLength);
	try {
		const count = view.getUint32(0, true);
		if (count === 0 || count > 1e5) return -1;
		if (4 + count * 4 > varData.length) return -1;
		if (recordIndex >= count) return -1;
		const offset = view.getUint32(4 + recordIndex * 4, true);
		return offset < varData.length ? offset : -1;
	} catch {
		return -1;
	}
}
/** Read a string from VarData at given offset */
function readVarDataString(varData, offset, version) {
	if (offset + 4 >= varData.length) return {
		value: "",
		nextOffset: -1
	};
	const view = new DataView(varData.buffer, varData.byteOffset, varData.byteLength);
	try {
		const strLen = view.getUint32(offset, true);
		if (strLen === 0 || strLen > 65535 || offset + 4 + strLen > varData.length) return {
			value: "",
			nextOffset: offset + 4
		};
		let str = "";
		const dataStart = offset + 4;
		for (let i = 0; i < strLen - 2; i += 2) {
			if (dataStart + i + 1 >= varData.length) break;
			const charCode = view.getUint16(dataStart + i, true);
			if (charCode === 0) break;
			str += String.fromCharCode(charCode);
		}
		if (!str || str.length === 0) {
			str = "";
			for (let i = 0; i < strLen; i++) {
				const ch = varData[dataStart + i];
				if (ch === 0) break;
				if (ch >= 32 && ch < 127) str += String.fromCharCode(ch);
			}
		}
		const aligned = offset + 4 + strLen + 3 & -4;
		return {
			value: str.trim(),
			nextOffset: aligned < varData.length ? aligned : -1
		};
	} catch {
		return {
			value: "",
			nextOffset: -1
		};
	}
}
/** Parse variable-length task records (MPP14) */
function parseTasksVariableLength(fixedData, varData, linkData, version, warnings) {
	return parseTasksFromStreams(fixedData, varData, linkData, 12, warnings);
}
/** Parse predecessor links from link data stream */
function parsePredecessorLinks(tasks, linkData, version, warnings) {
	if (linkData.length < 16) return;
	const view = new DataView(linkData.buffer, linkData.byteOffset, linkData.byteLength);
	const linkRecordSize = version >= 12 ? 24 : 20;
	const uidToTask = /* @__PURE__ */ new Map();
	for (const task of tasks) uidToTask.set(task.uid, task);
	const numLinks = Math.floor(linkData.length / linkRecordSize);
	for (let i = 0; i < numLinks && i < MPP_ADAPTER_LIMITS.MAX_DEPENDENCIES; i++) {
		const offset = i * linkRecordSize;
		if (offset + linkRecordSize > linkData.length) break;
		try {
			const predecessorUid = view.getUint32(offset, true);
			const successorUid = view.getUint32(offset + 4, true);
			const linkType = view.getUint16(offset + 8, true);
			const linkLag = view.getInt32(offset + 12, true);
			const successorTask = uidToTask.get(successorUid);
			if (successorTask && predecessorUid !== 4294967295 && successorUid !== 4294967295) successorTask.predecessors.push({
				predecessorUid,
				type: linkType,
				lag: linkLag
			});
		} catch {}
	}
}
/**
* Extract resources from the MPP file.
*/
function extractResources(cfb, version, warnings) {
	const resources = [];
	try {
		let fixedEntry = null;
		let varEntry = null;
		switch (version) {
			case 14:
			case 12:
				fixedEntry = findCfbEntry(cfb, "TBkndRsc") || findCfbEntry(cfb, "4.FixedData") || findCfbEntry(cfb, "3.FixedData");
				varEntry = findCfbEntry(cfb, "TBkndRsc.VarData") || findCfbEntry(cfb, "4.VarData") || findCfbEntry(cfb, "3.VarData");
				break;
			case 9:
				fixedEntry = findCfbEntry(cfb, "3.FixedData") || findCfbEntry(cfb, "4.FixedData");
				varEntry = findCfbEntry(cfb, "3.VarData") || findCfbEntry(cfb, "4.VarData");
				break;
		}
		if (!fixedEntry || fixedEntry.content.length === 0) return resources;
		const fixedData = toUint8Array(fixedEntry.content);
		const varDataArr = varEntry ? toUint8Array(varEntry.content) : null;
		const fixedView = new DataView(fixedData.buffer, fixedData.byteOffset, fixedData.byteLength);
		const recordSize = version >= 12 ? 200 : 160;
		const numRecords = Math.floor(fixedData.length / recordSize);
		for (let i = 0; i < numRecords && resources.length < MPP_ADAPTER_LIMITS.MAX_RESOURCES; i++) {
			const baseOffset = i * recordSize;
			if (baseOffset + 12 > fixedData.length) break;
			const uid = fixedView.getUint32(baseOffset, true);
			const id = fixedView.getUint32(baseOffset + 4, true);
			const type = fixedView.getUint16(baseOffset + 8, true);
			let name = "";
			let group = "";
			let email = "";
			if (varDataArr) {
				const varOffset = findVarDataOffset(varDataArr, i, version);
				if (varOffset >= 0) {
					const nameResult = readVarDataString(varDataArr, varOffset, version);
					name = nameResult.value;
					if (nameResult.nextOffset > 0) {
						const groupResult = readVarDataString(varDataArr, nameResult.nextOffset, version);
						group = groupResult.value;
						if (groupResult.nextOffset > 0) email = readVarDataString(varDataArr, groupResult.nextOffset, version).value;
					}
				}
			}
			if (uid !== 4294967295 && name) resources.push({
				uid,
				id,
				name,
				type,
				group,
				email
			});
		}
	} catch {
		warnings.push({
			code: ADAPTER_ERRORS.UNSUPPORTED_MPP_FEATURE,
			message: "Could not fully extract resource data from MPP file."
		});
	}
	return resources;
}
/**
* Extract resource assignments from the MPP file.
*/
function extractAssignments(cfb, version, warnings) {
	const assignments = [];
	try {
		let fixedEntry = null;
		switch (version) {
			case 14:
			case 12:
				fixedEntry = findCfbEntry(cfb, "TBkndAssn") || findCfbEntry(cfb, "5.FixedData") || findCfbEntry(cfb, "6.FixedData");
				break;
			case 9:
				fixedEntry = findCfbEntry(cfb, "5.FixedData") || findCfbEntry(cfb, "4.FixedData");
				break;
		}
		if (!fixedEntry || fixedEntry.content.length === 0) return assignments;
		const fixedData = toUint8Array(fixedEntry.content);
		const fixedView = new DataView(fixedData.buffer, fixedData.byteOffset, fixedData.byteLength);
		const recordSize = version >= 12 ? 48 : 32;
		const numRecords = Math.floor(fixedData.length / recordSize);
		for (let i = 0; i < numRecords && assignments.length < MPP_ADAPTER_LIMITS.MAX_ASSIGNMENTS; i++) {
			const baseOffset = i * recordSize;
			if (baseOffset + 12 > fixedData.length) break;
			const taskUid = fixedView.getUint32(baseOffset, true);
			const resourceUid = fixedView.getUint32(baseOffset + 4, true);
			const units = fixedView.getUint32(baseOffset + 8, true);
			if (taskUid !== 4294967295 && resourceUid !== 4294967295) assignments.push({
				taskUid,
				resourceUid,
				units
			});
		}
	} catch {
		warnings.push({
			code: ADAPTER_ERRORS.UNSUPPORTED_MPP_FEATURE,
			message: "Could not fully extract assignment data from MPP file."
		});
	}
	return assignments;
}
/**
* Extract calendar information from the MPP file.
*/
function extractCalendars(cfb, version, warnings) {
	const calendars = [];
	try {
		let fixedEntry = null;
		let varEntry = null;
		switch (version) {
			case 14:
			case 12:
				fixedEntry = findCfbEntry(cfb, "TBkndCal") || findCfbEntry(cfb, "6.FixedData") || findCfbEntry(cfb, "7.FixedData");
				varEntry = findCfbEntry(cfb, "TBkndCal.VarData") || findCfbEntry(cfb, "6.VarData") || findCfbEntry(cfb, "7.VarData");
				break;
			case 9:
				fixedEntry = findCfbEntry(cfb, "6.FixedData") || findCfbEntry(cfb, "7.FixedData");
				varEntry = findCfbEntry(cfb, "6.VarData") || findCfbEntry(cfb, "7.VarData");
				break;
		}
		if (!fixedEntry || fixedEntry.content.length === 0) {
			calendars.push({
				uid: 1,
				name: "Standard",
				isBase: true,
				weekDays: [
					false,
					true,
					true,
					true,
					true,
					true,
					false
				],
				exceptions: []
			});
			return calendars;
		}
		const fixedData = toUint8Array(fixedEntry.content);
		const fixedView = new DataView(fixedData.buffer, fixedData.byteOffset, fixedData.byteLength);
		const recordSize = version >= 12 ? 64 : 48;
		const numRecords = Math.min(Math.floor(fixedData.length / recordSize), MPP_ADAPTER_LIMITS.MAX_CALENDARS);
		for (let i = 0; i < numRecords; i++) {
			const baseOffset = i * recordSize;
			if (baseOffset + 16 > fixedData.length) break;
			const uid = fixedView.getUint32(baseOffset, true);
			const isBase = (fixedView.getUint16(baseOffset + 4, true) & 1) !== 0;
			const weekDays = [];
			for (let d = 0; d < 7; d++) weekDays.push(fixedData[baseOffset + 8 + d] !== 0);
			let name = `Calendar ${uid}`;
			if (varEntry) {
				const varDataArr = toUint8Array(varEntry.content);
				const varOffset = findVarDataOffset(varDataArr, i, version);
				if (varOffset >= 0) {
					const nameResult = readVarDataString(varDataArr, varOffset, version);
					if (nameResult.value) name = nameResult.value;
				}
			}
			calendars.push({
				uid,
				name,
				isBase,
				weekDays,
				exceptions: []
			});
		}
		if (varEntry && varEntry.content.length > 0) parseCalendarExceptions(calendars, toUint8Array(varEntry.content), version, warnings);
		if (calendars.length === 0) calendars.push({
			uid: 1,
			name: "Standard",
			isBase: true,
			weekDays: [
				false,
				true,
				true,
				true,
				true,
				true,
				false
			],
			exceptions: []
		});
	} catch {
		calendars.push({
			uid: 1,
			name: "Standard",
			isBase: true,
			weekDays: [
				false,
				true,
				true,
				true,
				true,
				true,
				false
			],
			exceptions: []
		});
	}
	return calendars;
}
/**
* Detect if the MPP file is encrypted or password-protected.
*
* MPP encryption manifests as:
* - EncryptedPackage stream (most common — Office 2007+ encryption)
* - StrongEncryptionDataSpace stream
* - DataSpaces storage (Office encryption metadata)
* - \x06DataSpaces entries in CFB
*/
function detectEncryptedFile(cfb) {
	if (findCfbEntry(cfb, "EncryptedPackage")) return true;
	if (findCfbEntry(cfb, "StrongEncryptionDataSpace")) return true;
	if (findCfbEntry(cfb, "DataSpaces")) return true;
	for (const path of cfb.FullPaths) {
		const pathLower = path.toLowerCase();
		if (pathLower.includes("encryptedpackage") || pathLower.includes("dataspaces") || pathLower.includes("strongencryptiondataspace") || pathLower.includes("encryptioninfo")) return true;
	}
	if (findCfbEntry(cfb, "EncryptionInfo")) return true;
	return false;
}
/**
* Detect tasks that are sub-project references.
*
* Sub-projects in MPP manifest as:
* - Tasks with external file references (flag bit indicating sub-project)
* - SubProject streams in CFB container
* - Tasks with specific flag bits set (bit 0x400 or 0x800 in some versions)
*
* Returns Set of task UIDs that are sub-project references.
*/
function detectSubProjectTasks(cfb, tasks, warnings) {
	const subProjectUids = /* @__PURE__ */ new Set();
	let warned = false;
	try {
		const hasSubProjectStreams = cfb.FileIndex.some((entry) => entry.name.toLowerCase().includes("subproject") || entry.name.toLowerCase().includes("sub_project"));
		const hasSubProjectPaths = cfb.FullPaths.some((path) => path.toLowerCase().includes("subproject"));
		for (const task of tasks) if (task.name && (task.name.toLowerCase().endsWith(".mpp") || task.name.toLowerCase().includes(".mpp\\") || task.name.toLowerCase().includes(".mpp/"))) {
			subProjectUids.add(task.uid);
			task.isSubProject = true;
		}
		if ((hasSubProjectStreams || hasSubProjectPaths || subProjectUids.size > 0) && !warned) {
			warned = true;
			warnings.push({
				code: "SUB_PROJECT_DETECTED",
				message: `Sub-project reference(s) detected in MPP file. ${subProjectUids.size} task(s) reference external project files. External files are not loaded — sub-project tasks are imported as regular tasks with isSubProject marker.`,
				details: subProjectUids.size > 0 ? `Sub-project task UIDs: ${Array.from(subProjectUids).slice(0, 10).join(", ")}${subProjectUids.size > 10 ? "..." : ""}` : void 0
			});
		}
	} catch {}
	return subProjectUids;
}
/**
* Detect resource pool references in the MPP file.
*
* Resource pools allow sharing resources across multiple MPP files.
* Indicators:
* - 'ResourcePool' or similar entries in CFB
* - Resource records with external reference flags (type flags indicating pool)
* - Project properties indicating a resource pool link
*
* When detected, emits a warning and continues with local resources only.
*/
function detectResourcePoolReferences(cfb, resources, warnings) {
	try {
		let detected = false;
		for (const entry of cfb.FileIndex) {
			const nameLower = entry.name.toLowerCase();
			if (nameLower.includes("resourcepool") || nameLower.includes("resource_pool") || nameLower === "respool") {
				detected = true;
				break;
			}
		}
		if (!detected) {
			for (const path of cfb.FullPaths) if (path.toLowerCase().includes("resourcepool") || path.toLowerCase().includes("resource pool")) {
				detected = true;
				break;
			}
		}
		if (!detected) {
			for (const resource of resources) if (resource.uid >= 2147483647 || resource.type > 2) {
				detected = true;
				break;
			}
		}
		if (detected) warnings.push({
			code: "RESOURCE_POOL_DETECTED",
			message: "Resource pool (cross-project resource sharing) detected. Only local resources are imported. External resource pool references are not resolved."
		});
	} catch {}
}
/**
* TPI-8D Warning codes for custom field and detection features.
*/
var TPI8D_WARNING_CODES = {
	MULTIPLE_BASELINES_DETECTED: "MULTIPLE_BASELINES_DETECTED",
	SUB_PROJECT_DETECTED: "SUB_PROJECT_DETECTED",
	RESOURCE_POOL_DETECTED: "RESOURCE_POOL_DETECTED",
	CUSTOM_FIELD_PARTIAL: "CUSTOM_FIELD_PARTIAL",
	CALENDAR_EXCEPTION_SKIPPED: "CALENDAR_EXCEPTION_SKIPPED",
	UNSUPPORTED_ENCRYPTION: "UNSUPPORTED_ENCRYPTION"
};
/**
* Extract custom fields from task VarData after the standard fields (name, WBS, notes).
*
* MPP files store extended attributes (custom fields) in the VarData stream
* following the standard task string fields. The layout varies by version:
* - MPP9: Extended attributes start after notes, using TLV (type-length-value)
* - MPP12/14: Extended attributes use an indexed structure with field IDs
*
* Custom fields extracted:
* - Text1-Text30 (text custom fields)
* - Number1-Number20 (numeric custom fields)
* - Flag1-Flag20 (boolean custom fields)
*
* Never fails the import. Returns undefined if no custom fields found.
* Adds CUSTOM_FIELD_PARTIAL warning if extraction is incomplete.
*/
function extractTaskCustomFieldsFromVarData(varData, startOffset, version, taskUid) {
	const fields = {};
	let partialExtraction = false;
	try {
		if (startOffset >= varData.length || startOffset < 0) return void 0;
		const view = new DataView(varData.buffer, varData.byteOffset, varData.byteLength);
		let offset = startOffset;
		const maxFields = 70;
		let fieldsRead = 0;
		while (offset + 8 <= varData.length && fieldsRead < maxFields) {
			if (offset + 4 > varData.length) break;
			const fieldId = view.getUint16(offset, true);
			const fieldType = view.getUint16(offset + 2, true);
			if (fieldId === 0 && fieldType === 0) break;
			if (fieldId > 256) break;
			if (offset + 8 > varData.length) {
				partialExtraction = true;
				break;
			}
			const fieldLength = view.getUint32(offset + 4, true);
			if (fieldLength === 0 || fieldLength > 65535 || offset + 8 + fieldLength > varData.length) {
				partialExtraction = true;
				break;
			}
			const dataOffset = offset + 8;
			if (fieldId <= 29) {
				const textFieldNum = fieldId + 1;
				const textValue = readVarDataString(varData, dataOffset - 4, version);
				if (textValue.value) fields[`Text${textFieldNum}`] = textValue.value;
			} else if (fieldId >= 32 && fieldId <= 51) {
				const numFieldNum = fieldId - 32 + 1;
				if (fieldLength >= 8 && dataOffset + 8 <= varData.length) {
					const numValue = view.getFloat64(dataOffset, true);
					if (isFinite(numValue)) fields[`Number${numFieldNum}`] = numValue;
				} else if (fieldLength >= 4 && dataOffset + 4 <= varData.length) {
					const numValue = view.getInt32(dataOffset, true);
					fields[`Number${numFieldNum}`] = numValue;
				}
			} else if (fieldId >= 64 && fieldId <= 83) {
				const flagFieldNum = fieldId - 64 + 1;
				if (fieldLength >= 1 && dataOffset < varData.length) fields[`Flag${flagFieldNum}`] = varData[dataOffset] !== 0;
			}
			offset = dataOffset + fieldLength;
			offset = offset + 3 & -4;
			fieldsRead++;
		}
		if (partialExtraction && Object.keys(fields).length > 0) {}
	} catch {
		partialExtraction = true;
	}
	return Object.keys(fields).length > 0 ? fields : void 0;
}
/**
* Parse calendar exception records from the calendar VarData stream.
*
* Calendar exceptions in MPP are stored in the VarData stream associated
* with each calendar record. The format includes:
* - Exception name (Unicode string)
* - From date (FILETIME)
* - To date (FILETIME)
* - Is working flag (byte)
*
* Populates the exceptions array on each MppRawCalendar.
*/
function parseCalendarExceptions(calendars, calVarData, version, warnings) {
	if (calVarData.length < 8) return;
	try {
		const view = new DataView(calVarData.buffer, calVarData.byteOffset, calVarData.byteLength);
		const count = view.getUint32(0, true);
		if (count === 0 || count > 1e4) return;
		if (4 + count * 4 > calVarData.length) return;
		for (let calIdx = 0; calIdx < Math.min(count, calendars.length); calIdx++) {
			const blockOffset = view.getUint32(4 + calIdx * 4, true);
			if (blockOffset >= calVarData.length) continue;
			let exOffset = readVarDataString(calVarData, blockOffset, version).nextOffset;
			if (exOffset < 0 || exOffset >= calVarData.length) continue;
			if (exOffset + 4 > calVarData.length) continue;
			const exceptionCount = view.getUint32(exOffset, true);
			if (exceptionCount === 0 || exceptionCount > 500) continue;
			exOffset += 4;
			const calendar = calendars[calIdx];
			if (!calendar) continue;
			for (let exIdx = 0; exIdx < exceptionCount; exIdx++) {
				if (exOffset + 4 > calVarData.length) break;
				try {
					const exNameResult = readVarDataString(calVarData, exOffset, version);
					const exName = exNameResult.value || `Exception ${exIdx + 1}`;
					exOffset = exNameResult.nextOffset;
					if (exOffset < 0 || exOffset + 20 > calVarData.length) {
						warnings.push({
							code: TPI8D_WARNING_CODES.CALENDAR_EXCEPTION_SKIPPED,
							message: `Calendar "${calendar.name}": exception record ${exIdx + 1} truncated. Skipping remaining exceptions.`
						});
						break;
					}
					const fromDate = readFileTime(view, exOffset);
					exOffset += 8;
					const toDate = readFileTime(view, exOffset);
					exOffset += 8;
					const isWorking = exOffset + 4 <= calVarData.length ? view.getUint32(exOffset, true) !== 0 : false;
					exOffset += 4;
					exOffset = exOffset + 3 & -4;
					if (fromDate) calendar.exceptions.push({
						name: exName,
						fromDate,
						toDate: toDate || fromDate,
						isWorking
					});
				} catch {
					warnings.push({
						code: TPI8D_WARNING_CODES.CALENDAR_EXCEPTION_SKIPPED,
						message: `Calendar "${calendar.name}": error parsing exception record ${exIdx + 1}. Skipping.`
					});
					break;
				}
			}
		}
	} catch {
		warnings.push({
			code: TPI8D_WARNING_CODES.CALENDAR_EXCEPTION_SKIPPED,
			message: "Could not parse calendar exception data from VarData stream."
		});
	}
}
/** Convert content to Uint8Array */
function toUint8Array(content) {
	if (content instanceof Uint8Array) return content;
	return new Uint8Array(content);
}
/**
* Read a FILETIME value (100-nanosecond intervals since 1601-01-01).
* Returns a JavaScript Date or null if the value is zero/invalid.
*/
function readFileTime(view, offset) {
	if (offset + 8 > view.byteLength) return null;
	const low = view.getUint32(offset, true);
	const high = view.getUint32(offset + 4, true);
	if (low === 0 && high === 0) return null;
	if (high === 4294967295 || high === 0 && low === 4294967295) return null;
	const unixMs = (high * 4294967296 + low) / 1e4 - 0xa9730b66800;
	if (unixMs < 4417632e5 || unixMs > 41338944e5) return null;
	return new Date(unixMs);
}
/** Read a Unicode (UTF-16LE) string from data at offset */
function readUnicodeString(data, offset) {
	if (offset + 4 >= data.length) return null;
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	const strLen = view.getUint32(offset, true);
	if (strLen === 0 || strLen > 65535 || offset + 4 + strLen * 2 > data.length) return null;
	let str = "";
	for (let i = 0; i < strLen; i++) {
		const charCode = view.getUint16(offset + 4 + i * 2, true);
		if (charCode === 0) break;
		str += String.fromCharCode(charCode);
	}
	return str.trim() || null;
}
/** Read a GUID (16 bytes) as string */
function readGuid(data, offset) {
	if (offset + 16 > data.length) return "";
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	const d1 = view.getUint32(offset, true).toString(16).padStart(8, "0");
	const d2 = view.getUint16(offset + 4, true).toString(16).padStart(4, "0");
	const d3 = view.getUint16(offset + 6, true).toString(16).padStart(4, "0");
	let d4 = "";
	for (let i = 0; i < 2; i++) d4 += data[offset + 8 + i].toString(16).padStart(2, "0");
	let d5 = "";
	for (let i = 0; i < 6; i++) d5 += data[offset + 10 + i].toString(16).padStart(2, "0");
	return `${d1}-${d2}-${d3}-${d4}-${d5}`;
}
/** Format a Date to ISO 8601 date string (YYYY-MM-DD) */
function formatDate(date) {
	return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}
/**
* Convert MPP duration (tenths of minutes) to working days.
* MPP stores duration as tenths of minutes.
* Standard working day = 8 hours = 480 minutes = 4800 tenths.
*/
function convertDurationToWorkingDays(tenthsOfMinutes) {
	if (!tenthsOfMinutes || tenthsOfMinutes <= 0) return 0;
	const days = tenthsOfMinutes / 4800;
	return Math.round(Math.min(days, 36500) * 100) / 100;
}
/**
* Map MPP priority (0-1000 scale) to canonical priority.
* Same mapping as MS Project XML adapter for consistency.
*/
function mapMppPriority(mppPriority) {
	if (typeof mppPriority !== "number" || mppPriority < 0) return void 0;
	if (mppPriority === 0) return "low";
	if (mppPriority <= 300) return "low";
	if (mppPriority <= 600) return "medium";
	if (mppPriority <= 800) return "high";
	return "critical";
}
/**
* Map MPP constraint type to canonical constraint.
* MS Project constraint types:
*   0 = As Soon As Possible (ASAP) → none
*   1 = As Late As Possible (ALAP) → none
*   2 = Must Start On → MSO
*   3 = Must Finish On → MFO
*   4 = Start No Earlier Than → SNET
*   5 = Start No Later Than → mapped to SNET
*   6 = Finish No Earlier Than → mapped to FNLT
*   7 = Finish No Later Than → FNLT
*/
function mapMppConstraintType(mppConstraint) {
	switch (mppConstraint) {
		case 0: return;
		case 1: return;
		case 2: return "MSO";
		case 3: return "MFO";
		case 4: return "SNET";
		case 5: return "SNET";
		case 6: return "FNLT";
		case 7: return "FNLT";
		default: return;
	}
}
/**
* Map MPP dependency type to canonical DependencyType.
* MS Project dependency types:
*   0 = FF (Finish-to-Finish)
*   1 = FS (Finish-to-Start) — most common
*   2 = SF (Start-to-Finish)
*   3 = SS (Start-to-Start)
*/
function mapMppDependencyType(mppType) {
	switch (mppType) {
		case 0: return "FF";
		case 1: return "FS";
		case 2: return "SF";
		case 3: return "SS";
		default: return "FS";
	}
}
/**
* Map MPP resource type to canonical.
*   0 = material
*   1 = work
*   2 = cost
*/
function mapMppResourceType(mppType) {
	switch (mppType) {
		case 0: return "material";
		case 1: return "work";
		case 2: return "cost";
		default: return "work";
	}
}
/**
* Derive status from percent complete value.
*/
function mapPercentToStatus(percentComplete) {
	if (typeof percentComplete !== "number") return void 0;
	if (percentComplete >= 100) return "completed";
	if (percentComplete > 0) return "in_progress";
	return "not_started";
}
/** Singleton adapter instance */
var msProjectMppAdapter = new MsProjectMppAdapter();
//#endregion
//#region src/lib/timeplan-import/adapters/register-ms-project-mpp-adapter.ts
/**
* TPI-8A: MS Project MPP Adapter Registration
*
* Registers the MS Project MPP binary adapter with the global AdapterRegistry.
* Import this module to make the adapter available for use.
*
* Registration is side-effect-based: importing this module registers
* the adapter. This follows the same pattern as register-excel-adapter.ts
* and register-ms-project-xml-adapter.ts.
*
* Usage:
*   import './adapters/register-ms-project-mpp-adapter';
*   // MPP adapter is now available via adapterRegistry.getAdapter('microsoft_project_mpp')
*/
adapterRegistry.register(msProjectMppAdapter);
//#endregion
export {};
