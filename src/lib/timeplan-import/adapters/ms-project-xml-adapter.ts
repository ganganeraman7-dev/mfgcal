/**
 * TPI-4: Microsoft Project XML Adapter
 *
 * Parses Microsoft Project XML (.xml) files into CanonicalTimeplan.
 * Implements the TimeplanImportAdapter interface.
 *
 * Architecture:
 *   Microsoft Project XML (.xml)
 *       ↓
 *   Secure XML Parser (custom, no external dependencies)
 *       ↓
 *   MS Project Structure Extraction
 *       ↓
 *   Task/Dependency/Resource Mapping
 *       ↓
 *   CanonicalTimeplan
 *
 * XML Parser Security:
 *   - No external entity resolution (XXE prevention)
 *   - No DTD processing
 *   - No external resource fetching
 *   - No network access
 *   - Size limits enforced
 *   - Depth limits enforced
 *   - Operates entirely on provided file buffer
 *
 * Responsibilities:
 *   - Parse MS Project XML into CanonicalTimeplan
 *   - Verify Project namespace (http://schemas.microsoft.com/project)
 *   - Map tasks, dependencies, resources, calendars, metadata
 *   - Generate deterministic external IDs (xml-uid-{UID})
 *   - Normalize dates, durations, priorities, constraints
 *   - Reconstruct hierarchy from OutlineLevel/OutlineNumber
 *
 * Does NOT:
 *   - Access the database
 *   - Create project_tasks
 *   - Write to any external service
 *   - Implement scheduling or dependency calculation
 *   - Parse .mpp binary files
 *   - Modify any TPI-2 generic services
 *
 * Cloudflare Workers Compatible:
 *   - No Node.js-specific APIs used
 *   - No filesystem access
 *   - No network access
 *   - Pure JavaScript/TypeScript computation
 */

import type { ServiceResult } from '../../project/types';
import type {
  CanonicalTimeplan,
  CanonicalTimeplanItem,
  CanonicalTimeplanDependency,
  CanonicalTimeplanResource,
  CanonicalSourceMetadata,
  CanonicalTimeplanProject,
  CanonicalCalendarInfo,
  CanonicalCalendarException,
  CanonicalResourceAssignment,
  CanonicalItemType,
  CanonicalPriority,
  CanonicalTaskStatus,
  ImportSourceFormat,
  CanonicalTimeplanBaseline,
} from '../types';
import type {
  TimeplanImportAdapter,
  AdapterParseInput,
  DetectedColumns,
} from './adapter-registry';
import type { DependencyType } from '../../dependency/types';
import type { ConstraintType } from '../../scheduling/constraint-types';

// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS & LIMITS
// ═══════════════════════════════════════════════════════════════════════════════

/** MS Project XML namespace */
const MS_PROJECT_NAMESPACE = 'http://schemas.microsoft.com/project';

/**
 * Adapter-level limits to prevent unbounded resource consumption.
 */
const XML_ADAPTER_LIMITS = {
  /** Maximum XML file size in bytes (50 MB — matches global limit) */
  MAX_FILE_SIZE_BYTES: 50 * 1024 * 1024,
  /** Maximum number of tasks */
  MAX_TASKS: 10_000,
  /** Maximum number of dependencies (across all tasks) */
  MAX_DEPENDENCIES: 50_000,
  /** Maximum number of resources */
  MAX_RESOURCES: 5_000,
  /** Maximum number of assignments */
  MAX_ASSIGNMENTS: 50_000,
  /** Maximum number of calendars */
  MAX_CALENDARS: 100,
  /** Maximum XML nesting depth (prevents pathological structures) */
  MAX_NESTING_DEPTH: 100,
  /** Maximum element count for DoS prevention */
  MAX_ELEMENT_COUNT: 500_000,
} as const;

// ═══════════════════════════════════════════════════════════════════════════════
// ADAPTER ERROR CODES
// ═══════════════════════════════════════════════════════════════════════════════

const ADAPTER_ERRORS = {
  INVALID_PROJECT_XML: 'INVALID_PROJECT_XML',
  INVALID_XML_STRUCTURE: 'INVALID_XML_STRUCTURE',
  PROJECT_NAMESPACE_MISSING: 'PROJECT_NAMESPACE_MISSING',
  PROJECT_ROOT_MISSING: 'PROJECT_ROOT_MISSING',
  TASK_DATA_INVALID: 'TASK_DATA_INVALID',
  TASK_UID_MISSING: 'TASK_UID_MISSING',
  INVALID_DATE: 'INVALID_DATE',
  INVALID_DURATION: 'INVALID_DURATION',
  INVALID_PREDECESSOR: 'INVALID_PREDECESSOR',
  INVALID_DEPENDENCY_TYPE: 'INVALID_DEPENDENCY_TYPE',
  INVALID_LINK_LAG: 'INVALID_LINK_LAG',
  UNSUPPORTED_PROJECT_FEATURE: 'UNSUPPORTED_PROJECT_FEATURE',
  XML_SIZE_LIMIT_EXCEEDED: 'XML_SIZE_LIMIT_EXCEEDED',
  XML_DEPTH_EXCEEDED: 'XML_DEPTH_EXCEEDED',
  XML_ELEMENT_LIMIT_EXCEEDED: 'XML_ELEMENT_LIMIT_EXCEEDED',
  XXE_DETECTED: 'XXE_DETECTED',
} as const;

// ═══════════════════════════════════════════════════════════════════════════════
// MS PROJECT XML RAW STRUCTURES (internal to adapter)
// ═══════════════════════════════════════════════════════════════════════════════

/** Raw task from MS Project XML */
interface MsProjectTask {
  uid: string | undefined;
  id: string | undefined;
  name: string | undefined;
  outlineNumber: string | undefined;
  outlineLevel: number | undefined;
  wbs: string | undefined;
  isSummary: boolean;
  isMilestone: boolean;
  start: string | undefined;
  finish: string | undefined;
  duration: string | undefined;
  percentComplete: number | undefined;
  priority: number | undefined;
  notes: string | undefined;
  constraintType: number | undefined;
  constraintDate: string | undefined;
  predecessorLinks: MsProjectPredecessorLink[];
  calendarUID: string | undefined;
  /** 1-based position in the file's task list */
  sourcePosition: number;
}

/** Raw predecessor link from MS Project XML */
interface MsProjectPredecessorLink {
  predecessorUID: string | undefined;
  type: number | undefined;
  linkLag: number | undefined;
  lagFormat: number | undefined;
}

/** Raw resource from MS Project XML */
interface MsProjectResource {
  uid: string | undefined;
  id: string | undefined;
  name: string | undefined;
  type: number | undefined;
  group: string | undefined;
  emailAddress: string | undefined;
}

/** Raw assignment from MS Project XML */
interface MsProjectAssignment {
  uid: string | undefined;
  taskUID: string | undefined;
  resourceUID: string | undefined;
  units: number | undefined;
}

/** Raw calendar from MS Project XML */
interface MsProjectCalendar {
  uid: string | undefined;
  name: string | undefined;
  isBaseCalendar: boolean;
  weekDays: MsProjectWeekDay[];
  exceptions: MsProjectCalendarException[];
}

interface MsProjectWeekDay {
  dayType: number | undefined;
  dayWorking: boolean;
}

interface MsProjectCalendarException {
  name: string | undefined;
  fromDate: string | undefined;
  toDate: string | undefined;
  working: boolean;
}

/** Raw project metadata from MS Project XML */
interface MsProjectMetadata {
  name: string | undefined;
  title: string | undefined;
  startDate: string | undefined;
  finishDate: string | undefined;
  company: string | undefined;
  manager: string | undefined;
  author: string | undefined;
  subject: string | undefined;
  calendarUID: string | undefined;
  saveVersion: string | undefined;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECURE XML PARSER (custom, minimal, XXE-safe)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Lightweight XML element representation.
 * No entity expansion, no DTD, no external references.
 */
interface XmlElement {
  tag: string;
  attributes: Record<string, string>;
  children: XmlElement[];
  text: string;
}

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
function parseXmlSecure(
  xml: string,
  maxDepth: number = XML_ADAPTER_LIMITS.MAX_NESTING_DEPTH,
  maxElements: number = XML_ADAPTER_LIMITS.MAX_ELEMENT_COUNT
): ServiceResult<XmlElement> {
  // ─── Security: Reject DOCTYPE declarations (XXE prevention) ─────────────
  if (/<!DOCTYPE/i.test(xml)) {
    return {
      success: false,
      error: `${ADAPTER_ERRORS.XXE_DETECTED}: XML contains DOCTYPE declaration. External entity references are not allowed.`,
    };
  }

  // ─── Security: Reject entity declarations ───────────────────────────────
  if (/<!ENTITY/i.test(xml)) {
    return {
      success: false,
      error: `${ADAPTER_ERRORS.XXE_DETECTED}: XML contains ENTITY declarations. Custom entities are not allowed.`,
    };
  }

  // ─── Security: Reject CDATA with suspicious content ─────────────────────
  // (CDATA is allowed but we check for extreme size)
  const cdataMatches = xml.match(/<!\[CDATA\[/g);
  if (cdataMatches && cdataMatches.length > 1000) {
    return {
      success: false,
      error: `${ADAPTER_ERRORS.XML_ELEMENT_LIMIT_EXCEEDED}: Excessive CDATA sections detected.`,
    };
  }

  // Strip XML declaration
  let content = xml.replace(/<\?xml[^?]*\?>/g, '');
  // Strip processing instructions
  content = content.replace(/<\?[^?]*\?>/g, '');
  // Strip comments
  content = content.replace(/<!--[\s\S]*?-->/g, '');

  let elementCount = 0;
  let pos = 0;

  function skipWhitespace(): void {
    while (pos < content.length && /\s/.test(content[pos])) pos++;
  }

  function parseElement(depth: number): XmlElement | null {
    if (depth > maxDepth) {
      throw new Error(`${ADAPTER_ERRORS.XML_DEPTH_EXCEEDED}: XML nesting exceeds maximum depth of ${maxDepth}`);
    }

    elementCount++;
    if (elementCount > maxElements) {
      throw new Error(`${ADAPTER_ERRORS.XML_ELEMENT_LIMIT_EXCEEDED}: XML contains more than ${maxElements} elements`);
    }

    skipWhitespace();

    if (pos >= content.length || content[pos] !== '<') return null;

    // Skip CDATA if encountered at element level
    if (content.startsWith('<![CDATA[', pos)) {
      return null;
    }

    pos++; // skip '<'

    // Read tag name
    let tag = '';
    while (pos < content.length && !/[\s/>]/.test(content[pos])) {
      tag += content[pos++];
    }

    if (!tag) return null;

    // Strip namespace prefix for simpler matching
    const colonIdx = tag.indexOf(':');
    const localTag = colonIdx >= 0 ? tag.substring(colonIdx + 1) : tag;

    // Read attributes
    const attributes: Record<string, string> = {};
    while (pos < content.length && content[pos] !== '>' && content[pos] !== '/') {
      skipWhitespace();
      if (content[pos] === '>' || content[pos] === '/') break;

      let attrName = '';
      while (pos < content.length && !/[\s=/>]/.test(content[pos])) {
        attrName += content[pos++];
      }

      skipWhitespace();

      if (content[pos] === '=') {
        pos++; // skip '='
        skipWhitespace();

        let attrValue = '';
        const quote = content[pos];
        if (quote === '"' || quote === "'") {
          pos++; // skip opening quote
          while (pos < content.length && content[pos] !== quote) {
            attrValue += content[pos++];
          }
          pos++; // skip closing quote
        } else {
          while (pos < content.length && !/[\s>]/.test(content[pos])) {
            attrValue += content[pos++];
          }
        }

        attributes[attrName] = decodeXmlEntities(attrValue);
      }
    }

    // Self-closing tag
    if (content[pos] === '/') {
      pos++; // skip '/'
      if (content[pos] === '>') pos++; // skip '>'
      return { tag: localTag, attributes, children: [], text: '' };
    }

    pos++; // skip '>'

    // Read children and text content
    const children: XmlElement[] = [];
    let text = '';

    while (pos < content.length) {
      // Check for closing tag
      if (content[pos] === '<' && content[pos + 1] === '/') {
        // Skip closing tag
        pos += 2;
        while (pos < content.length && content[pos] !== '>') pos++;
        pos++; // skip '>'
        break;
      }

      // CDATA section
      if (content.startsWith('<![CDATA[', pos)) {
        pos += 9; // skip '<![CDATA['
        const cdataEnd = content.indexOf(']]>', pos);
        if (cdataEnd >= 0) {
          text += content.substring(pos, cdataEnd);
          pos = cdataEnd + 3;
        } else {
          // Malformed CDATA — take rest
          text += content.substring(pos);
          pos = content.length;
        }
        continue;
      }

      // Child element
      if (content[pos] === '<') {
        const child = parseElement(depth + 1);
        if (child) {
          children.push(child);
        }
      } else {
        // Text content
        while (pos < content.length && content[pos] !== '<') {
          text += content[pos++];
        }
      }
    }

    return {
      tag: localTag,
      attributes,
      children,
      text: decodeXmlEntities(text.trim()),
    };
  }

  try {
    skipWhitespace();
    // Find root element
    while (pos < content.length && content[pos] !== '<') pos++;

    const root = parseElement(0);
    if (!root) {
      return {
        success: false,
        error: `${ADAPTER_ERRORS.INVALID_XML_STRUCTURE}: Could not find root XML element`,
      };
    }

    return { success: true, data: root };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || `${ADAPTER_ERRORS.INVALID_XML_STRUCTURE}: XML parsing failed`,
    };
  }
}

/**
 * Decode standard XML entities.
 * Only handles the 5 predefined XML entities (safe — no custom entity expansion).
 */
function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return code > 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return code > 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : '';
    });
}

// ═══════════════════════════════════════════════════════════════════════════════
// XML ELEMENT HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

/** Get a direct child element by tag name (first match) */
function getChild(element: XmlElement, tag: string): XmlElement | undefined {
  return element.children.find(c => c.tag === tag);
}

/** Get all direct children with a given tag */
function getChildren(element: XmlElement, tag: string): XmlElement[] {
  return element.children.filter(c => c.tag === tag);
}

/** Get text content of a direct child element */
function getChildText(element: XmlElement, tag: string): string | undefined {
  const child = getChild(element, tag);
  if (!child) return undefined;
  // If it has text content, return it. If it only has children, return undefined
  const text = child.text.trim();
  return text.length > 0 ? text : undefined;
}

/** Get text content as number (integer) */
function getChildInt(element: XmlElement, tag: string): number | undefined {
  const text = getChildText(element, tag);
  if (!text) return undefined;
  const num = parseInt(text, 10);
  return isNaN(num) ? undefined : num;
}

/** Get text content as float */
function getChildFloat(element: XmlElement, tag: string): number | undefined {
  const text = getChildText(element, tag);
  if (!text) return undefined;
  const num = parseFloat(text);
  return isNaN(num) ? undefined : num;
}

/** Get text content as boolean (1/0 or true/false) */
function getChildBool(element: XmlElement, tag: string): boolean {
  const text = getChildText(element, tag);
  if (!text) return false;
  return text === '1' || text.toLowerCase() === 'true';
}

// ═══════════════════════════════════════════════════════════════════════════════
// MS PROJECT XML EXTRACTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Extract project metadata from the root Project element.
 */
function extractMetadata(root: XmlElement): MsProjectMetadata {
  return {
    name: getChildText(root, 'Name'),
    title: getChildText(root, 'Title'),
    startDate: getChildText(root, 'StartDate'),
    finishDate: getChildText(root, 'FinishDate'),
    company: getChildText(root, 'Company'),
    manager: getChildText(root, 'Manager'),
    author: getChildText(root, 'Author'),
    subject: getChildText(root, 'Subject'),
    calendarUID: getChildText(root, 'CalendarUID'),
    saveVersion: getChildText(root, 'SaveVersion'),
  };
}

/**
 * Extract tasks from the Tasks element.
 */
function extractTasks(root: XmlElement): MsProjectTask[] {
  const tasksElement = getChild(root, 'Tasks');
  if (!tasksElement) return [];

  const taskElements = getChildren(tasksElement, 'Task');
  const tasks: MsProjectTask[] = [];

  for (let i = 0; i < taskElements.length; i++) {
    if (tasks.length >= XML_ADAPTER_LIMITS.MAX_TASKS) break;

    const el = taskElements[i];
    const task: MsProjectTask = {
      uid: getChildText(el, 'UID'),
      id: getChildText(el, 'ID'),
      name: getChildText(el, 'Name'),
      outlineNumber: getChildText(el, 'OutlineNumber'),
      outlineLevel: getChildInt(el, 'OutlineLevel'),
      wbs: getChildText(el, 'WBS'),
      isSummary: getChildBool(el, 'Summary'),
      isMilestone: getChildBool(el, 'Milestone'),
      start: getChildText(el, 'Start'),
      finish: getChildText(el, 'Finish'),
      duration: getChildText(el, 'Duration'),
      percentComplete: getChildInt(el, 'PercentComplete'),
      priority: getChildInt(el, 'Priority'),
      notes: getChildText(el, 'Notes'),
      constraintType: getChildInt(el, 'ConstraintType'),
      constraintDate: getChildText(el, 'ConstraintDate'),
      predecessorLinks: extractPredecessorLinks(el),
      calendarUID: getChildText(el, 'CalendarUID'),
      sourcePosition: i + 1,
    };

    tasks.push(task);
  }

  return tasks;
}

/**
 * Extract predecessor links from a task element.
 */
function extractPredecessorLinks(taskElement: XmlElement): MsProjectPredecessorLink[] {
  const links: MsProjectPredecessorLink[] = [];
  const linkElements = getChildren(taskElement, 'PredecessorLink');

  for (const el of linkElements) {
    links.push({
      predecessorUID: getChildText(el, 'PredecessorUID'),
      type: getChildInt(el, 'Type'),
      linkLag: getChildInt(el, 'LinkLag'),
      lagFormat: getChildInt(el, 'LagFormat'),
    });
  }

  return links;
}

/**
 * Extract resources from the Resources element.
 */
function extractResources(root: XmlElement): MsProjectResource[] {
  const resourcesElement = getChild(root, 'Resources');
  if (!resourcesElement) return [];

  const resourceElements = getChildren(resourcesElement, 'Resource');
  const resources: MsProjectResource[] = [];

  for (const el of resourceElements) {
    if (resources.length >= XML_ADAPTER_LIMITS.MAX_RESOURCES) break;

    resources.push({
      uid: getChildText(el, 'UID'),
      id: getChildText(el, 'ID'),
      name: getChildText(el, 'Name'),
      type: getChildInt(el, 'Type'),
      group: getChildText(el, 'Group'),
      emailAddress: getChildText(el, 'EmailAddress'),
    });
  }

  return resources;
}

/**
 * Extract assignments from the Assignments element.
 */
function extractAssignments(root: XmlElement): MsProjectAssignment[] {
  const assignmentsElement = getChild(root, 'Assignments');
  if (!assignmentsElement) return [];

  const assignmentElements = getChildren(assignmentsElement, 'Assignment');
  const assignments: MsProjectAssignment[] = [];

  for (const el of assignmentElements) {
    if (assignments.length >= XML_ADAPTER_LIMITS.MAX_ASSIGNMENTS) break;

    assignments.push({
      uid: getChildText(el, 'UID'),
      taskUID: getChildText(el, 'TaskUID'),
      resourceUID: getChildText(el, 'ResourceUID'),
      units: getChildFloat(el, 'Units'),
    });
  }

  return assignments;
}

/**
 * Extract calendars from the Calendars element.
 */
function extractCalendars(root: XmlElement): MsProjectCalendar[] {
  const calendarsElement = getChild(root, 'Calendars');
  if (!calendarsElement) return [];

  const calendarElements = getChildren(calendarsElement, 'Calendar');
  const calendars: MsProjectCalendar[] = [];

  for (const el of calendarElements) {
    if (calendars.length >= XML_ADAPTER_LIMITS.MAX_CALENDARS) break;

    const weekDaysEl = getChild(el, 'WeekDays');
    const weekDays: MsProjectWeekDay[] = [];
    if (weekDaysEl) {
      for (const wd of getChildren(weekDaysEl, 'WeekDay')) {
        weekDays.push({
          dayType: getChildInt(wd, 'DayType'),
          dayWorking: getChildBool(wd, 'DayWorking'),
        });
      }
    }

    const exceptionsEl = getChild(el, 'Exceptions');
    const exceptions: MsProjectCalendarException[] = [];
    if (exceptionsEl) {
      for (const exc of getChildren(exceptionsEl, 'Exception')) {
        const timePeriod = getChild(exc, 'TimePeriod');
        exceptions.push({
          name: getChildText(exc, 'Name'),
          fromDate: timePeriod ? getChildText(timePeriod, 'FromDate') : getChildText(exc, 'FromDate'),
          toDate: timePeriod ? getChildText(timePeriod, 'ToDate') : getChildText(exc, 'ToDate'),
          working: getChildBool(exc, 'DayWorking'),
        });
      }
    }

    calendars.push({
      uid: getChildText(el, 'UID'),
      name: getChildText(el, 'Name'),
      isBaseCalendar: getChildBool(el, 'IsBaseCalendar'),
      weekDays,
      exceptions,
    });
  }

  return calendars;
}

// ═══════════════════════════════════════════════════════════════════════════════
// NORMALIZATION HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Normalize MS Project date/time string to ISO 8601 date-only (YYYY-MM-DD).
 *
 * MS Project XML dates are typically: "2026-09-01T08:00:00"
 * We extract only the date portion to match canonical model's date-only scheduling.
 */
function normalizeProjectDate(dateStr: string | undefined): string | undefined {
  if (!dateStr || dateStr.trim() === '') return undefined;

  const trimmed = dateStr.trim();

  // ISO format with time: "2026-09-01T08:00:00" or "2026-09-01T08:00:00+05:30"
  const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) {
    const dateOnly = isoMatch[1];
    if (isValidCalendarDate(dateOnly)) return dateOnly;
  }

  // Pure date: "2026-09-01"
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    if (isValidCalendarDate(trimmed)) return trimmed;
  }

  return undefined;
}

/**
 * Validate that an ISO date string represents a real calendar date.
 */
function isValidCalendarDate(dateStr: string): boolean {
  const parts = dateStr.split('-');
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
function parseMsProjectDuration(durationStr: string | undefined): number | undefined {
  if (!durationStr || durationStr.trim() === '') return undefined;

  const trimmed = durationStr.trim();

  // Match ISO 8601 duration: PT{hours}H{minutes}M{seconds}S
  const ptMatch = trimmed.match(/^PT(\d+)H(\d+)M(\d+)S$/);
  if (ptMatch) {
    const hours = parseInt(ptMatch[1], 10);
    const minutes = parseInt(ptMatch[2], 10);
    const seconds = parseInt(ptMatch[3], 10);
    const totalHours = hours + minutes / 60 + seconds / 3600;
    // Convert hours to working days (8 hours per day)
    return Math.round((totalHours / 8) * 100) / 100;
  }

  // Match P{days}D format
  const pdMatch = trimmed.match(/^P(\d+)D$/);
  if (pdMatch) {
    return parseInt(pdMatch[1], 10);
  }

  // More complex ISO 8601 duration: P{years}Y{months}M{days}DT{hours}H{minutes}M{seconds}S
  const fullMatch = trimmed.match(/^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (fullMatch) {
    const years = parseInt(fullMatch[1] || '0', 10);
    const months = parseInt(fullMatch[2] || '0', 10);
    const days = parseInt(fullMatch[3] || '0', 10);
    const hours = parseInt(fullMatch[4] || '0', 10);
    const minutes = parseInt(fullMatch[5] || '0', 10);
    const seconds = parseInt(fullMatch[6] || '0', 10);

    // Convert to working days:
    // Years: ~250 working days
    // Months: ~20 working days
    // Days: assume working days
    // Hours: /8
    let totalDays = years * 250 + months * 20 + days;
    totalDays += (hours + minutes / 60 + seconds / 3600) / 8;

    return Math.round(totalDays * 100) / 100;
  }

  return undefined;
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
function normalizeProjectPriority(priority: number | undefined): CanonicalPriority | undefined {
  if (priority === undefined) return undefined;

  if (priority <= 200) return 'low';
  if (priority <= 600) return 'medium';
  if (priority <= 800) return 'high';
  return 'critical';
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
function normalizeProjectConstraint(constraintType: number | undefined): ConstraintType | undefined {
  if (constraintType === undefined) return undefined;

  switch (constraintType) {
    case 0: return 'none'; // ASAP
    case 1: return 'none'; // ALAP — no direct MfgCal equivalent, treat as none
    case 2: return 'MSO';
    case 3: return 'MFO';
    case 4: return 'SNET';
    case 7: return 'FNLT';
    // Types 5 and 6 don't have direct MfgCal equivalents
    case 5: return 'SNET'; // Best approximation: Start No Later Than → SNET
    case 6: return 'FNLT'; // Best approximation: Finish No Earlier Than → FNLT
    default: return undefined;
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
function normalizeProjectDependencyType(type: number | undefined): DependencyType | undefined {
  switch (type) {
    case 0: return 'FF';
    case 1: return 'FS';
    case 2: return 'SF';
    case 3: return 'SS';
    default: return undefined;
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
function normalizeLinkLag(linkLag: number | undefined): number {
  if (linkLag === undefined || linkLag === 0) return 0;
  // linkLag is in tenths of a minute
  // Convert: tenths-of-minutes → minutes → hours → working days
  return Math.round((linkLag / 4800) * 100) / 100;
}

/**
 * Map MS Project resource type to canonical resource type.
 *
 * MS Project ResourceType:
 *   0 = Material
 *   1 = Work
 *   2 = Cost (not in canonical model, map to 'cost')
 */
function normalizeResourceType(type: number | undefined): 'work' | 'material' | 'cost' | undefined {
  switch (type) {
    case 0: return 'material';
    case 1: return 'work';
    case 2: return 'cost';
    default: return undefined;
  }
}

/**
 * Derive status from percent complete.
 * MS Project doesn't have a separate status field per se;
 * status is derived from % complete and actual dates.
 */
function deriveStatus(percentComplete: number | undefined): CanonicalTaskStatus | undefined {
  if (percentComplete === undefined) return undefined;
  if (percentComplete === 0) return 'not_started';
  if (percentComplete >= 100) return 'completed';
  return 'in_progress';
}

// ═══════════════════════════════════════════════════════════════════════════════
// MS PROJECT XML ADAPTER IMPLEMENTATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * MsProjectXmlAdapter — Implements TimeplanImportAdapter for MS Project XML.
 *
 * Stateless: no stored references to DB or services.
 * Deterministic: same input produces the same output.
 * Pure: no side effects, no network/DB/FS access.
 */
export class MsProjectXmlAdapter implements TimeplanImportAdapter {
  readonly supportedExtensions: readonly string[] = ['.xml'];
  readonly formatName: string = 'Microsoft Project XML';
  readonly sourceFormat: ImportSourceFormat = 'microsoft_project_xml';

  // ─── canParse ──────────────────────────────────────────────────────────────

  /**
   * Quick validation that the file is a valid MS Project XML file.
   * Checks for Project root element and MS Project namespace.
   */
  async canParse(fileBuffer: ArrayBuffer, fileName: string): Promise<boolean> {
    // Check extension
    const ext = fileName.lastIndexOf('.') >= 0
      ? fileName.slice(fileName.lastIndexOf('.')).toLowerCase()
      : '';
    if (ext !== '.xml') return false;

    // Check minimum size
    if (fileBuffer.byteLength < 50) return false;

    // Check file size limit
    if (fileBuffer.byteLength > XML_ADAPTER_LIMITS.MAX_FILE_SIZE_BYTES) return false;

    // Read first 4096 bytes for namespace/root check
    const slice = fileBuffer.slice(0, 4096);
    const text = new TextDecoder('utf-8', { fatal: false }).decode(slice);
    const content = text.replace(/^\uFEFF/, '');

    return content.includes('<Project') && content.includes(MS_PROJECT_NAMESPACE);
  }

  // ─── detectColumns (not applicable for XML) ─────────────────────────────────

  /**
   * Not applicable for MS Project XML (structured format, no column mapping needed).
   */
  async detectColumns(_fileBuffer: ArrayBuffer): Promise<ServiceResult<DetectedColumns | null>> {
    return { success: true, data: null };
  }

  // ─── parse ─────────────────────────────────────────────────────────────────

  /**
   * Parse MS Project XML into CanonicalTimeplan.
   */
  async parse(input: AdapterParseInput): Promise<ServiceResult<CanonicalTimeplan>> {
    const { fileBuffer, fileName, importId } = input;

    // ─── Step 1: Size validation ────────────────────────────────────────────

    if (fileBuffer.byteLength > XML_ADAPTER_LIMITS.MAX_FILE_SIZE_BYTES) {
      return {
        success: false,
        error: `${ADAPTER_ERRORS.XML_SIZE_LIMIT_EXCEEDED}: File size (${Math.round(fileBuffer.byteLength / 1024 / 1024)}MB) exceeds maximum of ${XML_ADAPTER_LIMITS.MAX_FILE_SIZE_BYTES / 1024 / 1024}MB`,
      };
    }

    if (fileBuffer.byteLength === 0) {
      return {
        success: false,
        error: `${ADAPTER_ERRORS.INVALID_PROJECT_XML}: File is empty`,
      };
    }

    // ─── Step 2: Decode to text ─────────────────────────────────────────────

    let xmlText: string;
    try {
      xmlText = new TextDecoder('utf-8', { fatal: true }).decode(fileBuffer);
    } catch {
      // Try with non-fatal fallback
      xmlText = new TextDecoder('utf-8', { fatal: false }).decode(fileBuffer);
    }

    // Strip BOM
    if (xmlText.charCodeAt(0) === 0xFEFF) {
      xmlText = xmlText.substring(1);
    }

    // ─── Step 3: Verify MS Project XML ──────────────────────────────────────

    if (!xmlText.includes('<Project')) {
      return {
        success: false,
        error: `${ADAPTER_ERRORS.PROJECT_ROOT_MISSING}: XML does not contain a <Project> root element`,
      };
    }

    if (!xmlText.includes(MS_PROJECT_NAMESPACE)) {
      return {
        success: false,
        error: `${ADAPTER_ERRORS.PROJECT_NAMESPACE_MISSING}: XML does not contain the Microsoft Project namespace (${MS_PROJECT_NAMESPACE})`,
      };
    }

    // ─── Step 4: Parse XML securely ─────────────────────────────────────────

    const parseResult = parseXmlSecure(xmlText);
    if (!parseResult.success) {
      return { success: false, error: parseResult.error };
    }

    const root = parseResult.data!;

    // Verify root tag is 'Project'
    if (root.tag !== 'Project') {
      return {
        success: false,
        error: `${ADAPTER_ERRORS.PROJECT_ROOT_MISSING}: Root element is <${root.tag}>, expected <Project>`,
      };
    }

    // Verify namespace in attributes
    const xmlns = root.attributes['xmlns'] || root.attributes['xmlns:msproject'] || '';
    if (!xmlns.includes('schemas.microsoft.com/project') && !xmlText.includes(MS_PROJECT_NAMESPACE)) {
      return {
        success: false,
        error: `${ADAPTER_ERRORS.PROJECT_NAMESPACE_MISSING}: Root element lacks Microsoft Project namespace`,
      };
    }

    // ─── Step 5: Extract raw structures ─────────────────────────────────────

    const metadata = extractMetadata(root);
    const rawTasks = extractTasks(root);
    const rawResources = extractResources(root);
    const rawAssignments = extractAssignments(root);
    const rawCalendars = extractCalendars(root);

    // ─── Step 6: Enforce task limit ─────────────────────────────────────────

    if (rawTasks.length > XML_ADAPTER_LIMITS.MAX_TASKS) {
      return {
        success: false,
        error: `${ADAPTER_ERRORS.XML_SIZE_LIMIT_EXCEEDED}: Project contains ${rawTasks.length} tasks (maximum: ${XML_ADAPTER_LIMITS.MAX_TASKS})`,
      };
    }

    // ─── Step 7: Filter project summary task (UID=0) ────────────────────────

    // MS Project XML typically includes a project summary task with UID=0.
    // This represents the project itself, not an importable task.
    const importableTasks = rawTasks.filter(t => t.uid !== '0');

    // ─── Step 8: Map tasks to CanonicalTimeplanItems ────────────────────────

    const items: CanonicalTimeplanItem[] = [];
    const warnings: string[] = [];
    const uidToCanonicalId = new Map<string, string>();

    for (let i = 0; i < importableTasks.length; i++) {
      const task = importableTasks[i];

      // Validate UID presence
      if (!task.uid) {
        warnings.push(`Task at position ${task.sourcePosition}: Missing UID. Skipped.`);
        continue;
      }

      // Generate deterministic external ID
      const externalTaskId = `xml-uid-${task.uid}`;
      const canonicalId = externalTaskId;

      // Determine item type
      let itemType: CanonicalItemType;
      if (task.isMilestone) {
        itemType = 'MILESTONE';
      } else if (task.isSummary) {
        itemType = 'SUMMARY_TASK';
      } else {
        itemType = 'TASK';
      }

      // Parse dates
      const startDate = normalizeProjectDate(task.start);
      const finishDate = normalizeProjectDate(task.finish);

      // Parse duration
      const durationDays = parseMsProjectDuration(task.duration);

      // Parse outline level (default to 1 if missing)
      const outlineLevel = task.outlineLevel ?? 1;

      // Parse priority
      const priority = normalizeProjectPriority(task.priority);

      // Parse constraint
      const constraintType = normalizeProjectConstraint(task.constraintType);
      const constraintDate = normalizeProjectDate(task.constraintDate);

      // Derive status from percent complete
      const status = deriveStatus(task.percentComplete);

      // Build the canonical item
      const item: CanonicalTimeplanItem = {
        canonicalId,
        externalTaskId,
        externalTaskIdSecondary: task.id,
        externalSource: 'microsoft_project_xml',
        wbs: task.wbs || task.outlineNumber || undefined,
        outlineLevel,
        parentCanonicalId: null, // Resolved in hierarchy pass
        itemType,
        name: task.name || `Task ${task.uid}`,
        description: task.notes || undefined,
        startDate,
        finishDate,
        durationDays,
        durationUnit: durationDays !== undefined ? 'days' : undefined,
        percentComplete: task.percentComplete,
        priority,
        status,
        constraintType,
        constraintDate,
        sourceRow: task.sourcePosition,
      };

      items.push(item);
      uidToCanonicalId.set(task.uid, canonicalId);
    }

    // ─── Step 9: Resolve hierarchy ──────────────────────────────────────────

    resolveHierarchyFromOutlineLevel(items);

    // ─── Step 10: Map dependencies ──────────────────────────────────────────

    const dependencies: CanonicalTimeplanDependency[] = [];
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

        // Map dependency type (default to FS if missing)
        const depType = normalizeProjectDependencyType(link.type);
        if (!depType && link.type !== undefined) {
          warnings.push(`Task UID ${task.uid}: Invalid dependency type ${link.type}. Using FS.`);
        }

        // Convert LinkLag
        const lagDays = normalizeLinkLag(link.linkLag);

        dependencies.push({
          predecessorCanonicalId,
          successorCanonicalId,
          type: depType || 'FS',
          lagDays,
        });

        totalDependencyCount++;
      }
    }

    // ─── Step 11: Map resources ─────────────────────────────────────────────

    const resources: CanonicalTimeplanResource[] = [];
    const resourceUidToName = new Map<string, string>();

    for (const res of rawResources) {
      // Skip the "Unassigned" resource (usually UID=0)
      if (res.uid === '0' || !res.name) continue;

      resourceUidToName.set(res.uid || '', res.name);

      resources.push({
        externalResourceId: res.uid ? `xml-res-${res.uid}` : `xml-res-unknown`,
        name: res.name,
        type: normalizeResourceType(res.type),
        group: res.group || undefined,
        email: res.emailAddress || undefined,
      });
    }

    // ─── Step 12: Map resource assignments to tasks ─────────────────────────

    for (const assignment of rawAssignments) {
      if (!assignment.taskUID || !assignment.resourceUID) continue;

      const canonicalId = uidToCanonicalId.get(assignment.taskUID);
      if (!canonicalId) continue;

      const resourceName = resourceUidToName.get(assignment.resourceUID);
      if (!resourceName) continue;

      const item = items.find(i => i.canonicalId === canonicalId);
      if (!item) continue;

      const assignmentEntry: CanonicalResourceAssignment = {
        externalResourceId: `xml-res-${assignment.resourceUID}`,
        resourceName,
        units: assignment.units !== undefined ? Math.round(assignment.units * 100) : undefined,
      };

      // Add to item's resource assignments
      if (!item.resourceAssignments) {
        (item as any).resourceAssignments = [assignmentEntry];
      } else {
        (item as any).resourceAssignments.push(assignmentEntry);
      }

      // Set ownerRaw to first assigned resource
      if (!item.ownerRaw) {
        (item as any).ownerRaw = resourceName;
      }
    }

    // ─── Step 13: Map calendar ──────────────────────────────────────────────

    let calendar: CanonicalCalendarInfo | undefined;
    const projectCalendarUID = metadata.calendarUID;

    if (rawCalendars.length > 0) {
      // Find the project's base calendar
      const baseCal = projectCalendarUID
        ? rawCalendars.find(c => c.uid === projectCalendarUID)
        : rawCalendars.find(c => c.isBaseCalendar);

      if (baseCal) {
        // Map working days
        const workingDays: number[] = [];
        for (const wd of baseCal.weekDays) {
          if (wd.dayWorking && wd.dayType !== undefined) {
            // MS Project DayType: 1=Sunday, 2=Monday, ..., 7=Saturday
            // Canonical: 0=Sunday, 1=Monday, ..., 6=Saturday
            workingDays.push(wd.dayType - 1);
          }
        }

        // Map exceptions
        const exceptions: CanonicalCalendarException[] = [];
        for (const exc of baseCal.exceptions) {
          if (exc.fromDate) {
            const date = normalizeProjectDate(exc.fromDate);
            if (date) {
              exceptions.push({
                date,
                name: exc.name || undefined,
                isWorking: exc.working,
              });
            }
          }
        }

        calendar = {
          name: baseCal.name || undefined,
          workingDays: workingDays.length > 0 ? workingDays : undefined,
          exceptions: exceptions.length > 0 ? exceptions : undefined,
        };
      }
    }

    // ─── Step 14: Build project metadata ────────────────────────────────────

    const projectStart = normalizeProjectDate(metadata.startDate);
    const projectFinish = normalizeProjectDate(metadata.finishDate);

    const properties: Record<string, string> = {};
    if (metadata.company) properties['company'] = metadata.company;
    if (metadata.author) properties['author'] = metadata.author;
    if (metadata.subject) properties['subject'] = metadata.subject;
    if (metadata.saveVersion) properties['saveVersion'] = metadata.saveVersion;

    const project: CanonicalTimeplanProject = {
      externalSource: 'microsoft_project_xml',
      externalProjectId: metadata.name || metadata.title || undefined,
      projectName: metadata.title || metadata.name || undefined,
      projectStart,
      projectFinish,
      manager: metadata.manager || undefined,
      calendarName: rawCalendars.find(c => c.uid === projectCalendarUID)?.name || undefined,
      properties: Object.keys(properties).length > 0 ? properties : undefined,
    };

    // ─── Step 15: Build source metadata ─────────────────────────────────────

    const source: CanonicalSourceMetadata = {
      format: 'microsoft_project_xml',
      fileName,
      fileSize: fileBuffer.byteLength,
      importId,
      sourceApplication: metadata.saveVersion
        ? `Microsoft Project (SaveVersion ${metadata.saveVersion})`
        : 'Microsoft Project',
      rawRecordCount: importableTasks.length,
    };

    // ─── Step 16: Assemble canonical timeplan ───────────────────────────────

    const timeplan: CanonicalTimeplan = {
      source,
      project,
      items,
      dependencies,
      resources,
      calendar,
    };

    return { success: true, data: timeplan };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// HIERARCHY RESOLUTION
// ═══════════════════════════════════════════════════════════════════════════════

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
function resolveHierarchyFromOutlineLevel(items: CanonicalTimeplanItem[]): void {
  if (items.length === 0) return;

  // Check if there's any hierarchy
  const hasHierarchy = items.some(item => item.outlineLevel > 1);
  if (!hasHierarchy) return;

  // Build parent stack: parentStack[level] = canonicalId of most recent item at that level
  const parentStack: (string | null)[] = new Array(Math.max(...items.map(i => i.outlineLevel)) + 2).fill(null);

  for (const item of items) {
    const level = item.outlineLevel;

    // The parent is the most recent item at level - 1
    const parentLevel = level - 1;
    const parentId = parentLevel >= 1 ? parentStack[parentLevel] : null;

    // Set parent reference
    (item as any).parentCanonicalId = parentId;

    // Update the parent stack
    parentStack[level] = item.canonicalId;

    // Clear deeper levels
    for (let l = level + 1; l < parentStack.length; l++) {
      parentStack[l] = null;
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

/** Singleton instance for registration */
export const msProjectXmlAdapter = new MsProjectXmlAdapter();

/**
 * Exported for testing: internal helpers and constants
 */
export const _xmlTesting = {
  parseXmlSecure,
  normalizeProjectDate,
  parseMsProjectDuration,
  normalizeProjectPriority,
  normalizeProjectConstraint,
  normalizeProjectDependencyType,
  normalizeLinkLag,
  normalizeResourceType,
  deriveStatus,
  resolveHierarchyFromOutlineLevel,
  extractMetadata,
  extractTasks,
  extractResources,
  extractAssignments,
  extractCalendars,
  isValidCalendarDate,
  XML_ADAPTER_LIMITS,
  ADAPTER_ERRORS,
  MS_PROJECT_NAMESPACE,
  getChild,
  getChildren,
  getChildText,
  getChildInt,
  getChildFloat,
  getChildBool,
};
