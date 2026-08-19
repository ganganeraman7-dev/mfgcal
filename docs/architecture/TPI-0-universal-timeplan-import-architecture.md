# TPI-0: Universal Timeplan Import — Architecture Specification

**Status:** Draft  
**Date:** 2026-08-19  
**Author:** Architecture Assessment  
**Module:** Project Execution → Timeplan Import  
**Prerequisites:** Project Execution Phase 12 (Risk Engine) Complete  
**Architecture Version:** 0.1

---

## A. Architecture Assessment

### What Already Exists (Reusable)

| Capability | Location | Reusable For TPI? |
|---|---|---|
| `project_tasks` table | Migration 087+ | ✅ YES — Stores imported tasks directly |
| `project_task_dependencies` table | Migration 087+ | ✅ YES — Stores imported dependencies directly |
| `project_milestones` table | Migration 087 | ✅ YES — Stores imported milestone markers |
| Task hierarchy (`parent_task_id`) | Migration 094 | ✅ YES — Summary tasks / WBS hierarchy |
| `is_milestone` flag | Migration 087 | ✅ YES — Milestone detection |
| Dependency types (FS/SS/FF/SF + lag) | Migration 087 | ✅ YES — Full dependency modeling |
| Scheduling Engine (CPM) | `project-scheduling-service.ts` | ✅ YES — Post-import schedule calculation |
| Working Calendar Engine | `src/lib/calendar/` | ✅ YES — Business day calculations |
| Dependency Engine (cycle detection) | `src/lib/dependency/` | ✅ YES — Validate imported dependencies |
| Baseline support | Migration 106 | ✅ YES — Import baseline dates |
| Constraint support (MSO/MFO/SNET/FNLT) | Migration 105 | ✅ YES — Import constraints |
| `ServiceResult<T>` pattern | All services | ✅ YES — Consistent API responses |
| `logAudit()` function | `src/lib/audit.ts` | ✅ YES — Import audit logging |
| R2 storage (signed URLs) | `src/lib/storage.ts` | ✅ YES — Store uploaded source files |
| RBAC permission matrix | `src/lib/rbac.ts` | ✅ YES — Import permission checks |
| Company isolation (`company_id`) | All tables | ✅ YES — Tenant-scoped imports |
| `project_timeline_events` | Migration 093 | ✅ YES — Record import events |
| Project number generation | `project_number_sequences` | ✅ YES — If creating new projects from import |
| `activity_source` field (`template`\|`manual`) | Migration 094 | ✅ EXTEND — Add `imported` value |
| Priority levels (low/medium/high/critical) | Migration 088 | ✅ YES — Map imported priorities |
| Status machine (not_started/in_progress/completed/skipped/blocked) | project_tasks | ✅ YES — Map imported statuses |
| Vitest test infrastructure | `tests/` | ✅ YES — Test all import components |

### What Needs Extension (Existing tables/code modified)

| Item | Change Required |
|---|---|
| `project_tasks.activity_source` | Add `'imported'` to CHECK constraint |
| `project_tasks` | Add columns: `external_source`, `external_task_id`, `import_id` |
| `projects` | Add columns: `external_source`, `external_project_id`, `import_id` |
| `project_timeline_events.event_type` | Add import-related event types |
| RBAC permission matrix | Add `timeplan_import` resource with appropriate permissions |
| `AuditAction` type | Add import-related audit actions |

### What Needs New Architecture (Genuinely new)

| Component | Reason |
|---|---|
| `timeplan_imports` table | Import job tracking (no equivalent exists) |
| `timeplan_import_errors` table | Per-item error/warning records |
| `timeplan_import_profiles` table | Reusable column mapping profiles |
| `timeplan_import_profile_mappings` table | Individual field mappings within a profile |
| Format Detection Service | Detect file type from extension + content inspection |
| Excel Adapter | Parse .xlsx/.xls → canonical model |
| MPP Adapter | Parse .mpp → canonical model |
| Project XML Adapter | Parse MS Project XML → canonical model |
| Canonical Timeplan Model | TypeScript interfaces for intermediate representation |
| Mapping Service | Column mapping / field resolution |
| Transformation Service | Date/status/department normalization |
| Import Validation Engine | Validate canonical model (separate from template validation) |
| Import Preview Engine | Generate preview from canonical model (separate from template preview) |
| Import Execution Service | Apply validated import to project |
| Import API routes | New Astro API endpoints |

---

## B. Canonical Timeplan Model

The canonical model is the single intermediate representation that ALL three format adapters produce. The rest of the system operates exclusively on this model.

### TypeScript Interfaces

```typescript
// ═══════════════════════════════════════════════════════════════
// CANONICAL TIMEPLAN MODEL
// ═══════════════════════════════════════════════════════════════

/** Source format identifier */
type ImportSourceFormat = 'excel' | 'microsoft_project_mpp' | 'microsoft_project_xml';

/** The top-level canonical timeplan produced by any adapter */
interface CanonicalTimeplan {
  /** Metadata about the source */
  source: CanonicalSourceMetadata;
  /** Project-level information (if available from source) */
  project: CanonicalProjectInfo;
  /** All tasks in flat list (hierarchy expressed via parent references) */
  tasks: CanonicalTask[];
  /** All dependencies between tasks */
  dependencies: CanonicalDependency[];
  /** Resources/owners referenced in the source */
  resources: CanonicalResource[];
  /** Calendar information from source (MPP/XML only, best-effort) */
  calendar?: CanonicalCalendarInfo;
}

/** Metadata about the import source */
interface CanonicalSourceMetadata {
  format: ImportSourceFormat;
  file_name: string;
  file_size: number;
  /** Format-specific version info (e.g., "Microsoft Project 2021") */
  source_application?: string;
  /** When the source file was last modified */
  source_last_modified?: string;
  /** Raw record count before any filtering */
  raw_record_count: number;
}

/** Project-level information extracted from source */
interface CanonicalProjectInfo {
  /** External project identifier (from source) */
  external_project_id?: string;
  /** Project name/title from source */
  name?: string;
  /** Project start date (ISO 8601) */
  start_date?: string;
  /** Project finish date (ISO 8601) */
  finish_date?: string;
  /** Project manager / author */
  manager?: string;
  /** Any additional project metadata */
  properties?: Record<string, string>;
}

/** A single task in the canonical model */
interface CanonicalTask {
  /** Unique identifier within this canonical model (adapter-assigned) */
  canonical_id: string;
  /** External task identifier from source (Excel row ID, MPP UID, XML UID) */
  external_task_id: string;
  /** Secondary ID (e.g., MPP ID vs UID) */
  external_task_id_secondary?: string;
  /** WBS code if available */
  wbs?: string;
  /** Outline level (1 = top-level, 2 = child of level 1, etc.) */
  outline_level: number;
  /** Reference to parent task's canonical_id (null = top-level) */
  parent_canonical_id: string | null;
  /** Task name / description */
  name: string;
  /** Is this a summary (parent) task? */
  is_summary: boolean;
  /** Is this a milestone (zero duration)? */
  is_milestone: boolean;
  /** Planned start date (ISO 8601: YYYY-MM-DD) */
  start_date?: string;
  /** Planned finish date (ISO 8601: YYYY-MM-DD) */
  finish_date?: string;
  /** Duration in working days */
  duration_days?: number;
  /** Baseline start date (ISO 8601) */
  baseline_start?: string;
  /** Baseline finish date (ISO 8601) */
  baseline_finish?: string;
  /** Baseline duration in working days */
  baseline_duration_days?: number;
  /** Percent complete (0-100) */
  percent_complete?: number;
  /** Priority (normalized to: low, medium, high, critical) */
  priority?: 'low' | 'medium' | 'high' | 'critical';
  /** Status (normalized to MfgCal values) */
  status?: 'not_started' | 'in_progress' | 'completed' | 'skipped' | 'blocked';
  /** Constraint type (normalized to MfgCal values) */
  constraint_type?: 'none' | 'MSO' | 'MFO' | 'SNET' | 'FNLT';
  /** Constraint date (ISO 8601) */
  constraint_date?: string;
  /** Department name (raw from source, resolved during mapping) */
  department_raw?: string;
  /** Owner/resource name (raw from source, resolved during mapping) */
  owner_raw?: string;
  /** Resource assignments (from MPP/XML) */
  resource_assignments?: CanonicalResourceAssignment[];
  /** Notes/description */
  notes?: string;
  /** Category/group */
  category?: string;
  /** Original row/position in source (for error reporting) */
  source_row?: number;
  /** Additional source-specific properties not mapped to standard fields */
  custom_fields?: Record<string, unknown>;
}

/** A dependency between two tasks */
interface CanonicalDependency {
  /** canonical_id of predecessor task */
  predecessor_canonical_id: string;
  /** canonical_id of successor task */
  successor_canonical_id: string;
  /** Dependency type */
  type: 'FS' | 'SS' | 'FF' | 'SF';
  /** Lag in working days (positive = delay, negative = lead) */
  lag_days: number;
}

/** A resource/person referenced in the source */
interface CanonicalResource {
  /** External resource ID from source */
  external_resource_id: string;
  /** Resource name */
  name: string;
  /** Resource type */
  type?: 'work' | 'material' | 'cost';
  /** Department/group the resource belongs to */
  group?: string;
  /** Email (if available) */
  email?: string;
}

/** Resource assignment to a task */
interface CanonicalResourceAssignment {
  /** External resource ID */
  external_resource_id: string;
  /** Resource name (denormalized for convenience) */
  resource_name: string;
  /** Assignment percentage (0-100) */
  units?: number;
}

/** Calendar information from source (best-effort, MPP/XML only) */
interface CanonicalCalendarInfo {
  /** Calendar name */
  name?: string;
  /** Working days (0=Sun, 6=Sat) */
  working_days?: number[];
  /** Exception dates (holidays) */
  exceptions?: Array<{
    date: string;
    name?: string;
    is_working: boolean;
  }>;
}
```

### Relationship to Existing Project Tracking Tables

```
CanonicalTimeplan
    │
    ├── project (CanonicalProjectInfo)
    │     → projects table (project_name, planned_start_date, planned_end_date)
    │     → projects.external_source, projects.external_project_id (NEW columns)
    │
    ├── tasks[] (CanonicalTask)
    │     → project_tasks table (task_name, planned_start, planned_finish, 
    │       estimated_duration_days, is_milestone, parent_task_id, status,
    │       priority, baseline_start, baseline_finish, baseline_duration,
    │       constraint_type, constraint_date, category, sequence_no, sort_order)
    │     → project_tasks.external_source, .external_task_id, .import_id (NEW columns)
    │     → project_tasks.activity_source = 'imported' (EXTENDED CHECK)
    │     → project_milestones table (for tasks where is_milestone = true)
    │
    ├── dependencies[] (CanonicalDependency)
    │     → project_task_dependencies table (dependency_type, lag_days)
    │
    ├── resources[] (CanonicalResource)
    │     → Resolved to departments/users via mapping service
    │     → project_tasks.assigned_department_id, .assigned_user_id
    │
    └── calendar (CanonicalCalendarInfo)
          → Advisory only in v1 (use project's assigned MfgCal calendar)
          → Future: auto-create calendar exceptions from imported data
```

---

## C. Import Architecture

### Full Pipeline

```
┌─────────────────────────────────────────────────────────────────┐
│  UI: Import Timeplan Page                                        │
│  Choose File → Upload → Map (if Excel) → Preview → Confirm      │
└────────────────────────┬────────────────────────────────────────┘
                         │ POST /api/workspace/projects/{id}/timeplan/import
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│  Import Job Service                                              │
│  Create import record → Track state → Record results             │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│  Format Detection Service                                        │
│  Extension check + content sniffing (XML: check for MSProject)   │
└────────────────────────┬────────────────────────────────────────┘
                         │ Detected: excel | mpp | microsoft_project_xml
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│  Format Adapter (one of three)                                   │
│  ┌───────────────┐ ┌───────────────┐ ┌────────────────────────┐ │
│  │ Excel Adapter │ │  MPP Adapter  │ │ Project XML Adapter    │ │
│  │ .xlsx / .xls  │ │    .mpp       │ │ MS Project .xml        │ │
│  └───────┬───────┘ └───────┬───────┘ └───────────┬────────────┘ │
│          └─────────────────┼──────────────────────┘              │
└────────────────────────────┼────────────────────────────────────┘
                             │ CanonicalTimeplan
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│  Mapping Service (Excel: interactive; MPP/XML: automatic)        │
│  Apply profile OR user-defined column map → Resolve fields       │
└────────────────────────┬────────────────────────────────────────┘
                         │ CanonicalTimeplan (fields resolved)
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│  Transformation Service                                          │
│  Date normalization, status mapping, dept resolution, etc.       │
└────────────────────────┬────────────────────────────────────────┘
                         │ CanonicalTimeplan (normalized)
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│  Import Validation Engine                                        │
│  Blocking errors + Warnings → structured error/warning list      │
└────────────────────────┬────────────────────────────────────────┘
                         │ ImportValidationResult
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│  Import Preview Engine                                           │
│  Generate preview: new/updated/skipped tasks, deps, milestones   │
└────────────────────────┬────────────────────────────────────────┘
                         │ ImportPreview → returned to UI
                         │
                         │ [User reviews and confirms]
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│  Import Execution Service                                        │
│  Create/update project_tasks, dependencies, milestones           │
│  Set activity_source = 'imported', external identity columns     │
│  Trigger schedule recalculation                                  │
│  Record timeline events + audit log                              │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│  Existing Project Execution Services                             │
│  Scheduling Engine → Dependency Engine → Calendar Engine          │
│  (Recalculate planned dates, critical path, float)               │
└─────────────────────────────────────────────────────────────────┘
```

### State Machine: Import Job

```
     ┌──────────┐
     │ uploaded │ ← File received, stored in R2
     └────┬─────┘
          │ Start analysis
          ▼
     ┌──────────────┐
     │  analyzing   │ ← Format detection + initial parse
     └────┬─────────┘
          │
          ├─── Format detected, requires column mapping (Excel)
          │         ▼
          │    ┌─────────────────┐
          │    │ mapping_required│ ← Waiting for user column mapping
          │    └────┬────────────┘
          │         │ User submits mapping
          │         ▼
          ├────────────────────────────────────────────┐
          │ (MPP/XML: auto-mapped, skip mapping step)  │
          ▼                                            ▼
     ┌──────────────┐
     │  validating  │ ← Running validation rules
     └────┬─────────┘
          │
          ├─── Has blocking errors
          │         ▼
          │    ┌────────┐
          │    │ failed │ ← Cannot proceed (errors logged)
          │    └────────┘
          │
          ├─── Valid (possibly with warnings)
          ▼
     ┌─────────┐
     │  ready  │ ← Preview available, waiting for user confirmation
     └────┬────┘
          │ User confirms
          ▼
     ┌──────────────┐
     │  importing   │ ← Writing to project_tasks
     └────┬─────────┘
          │
          ├─── Success
          │         ▼
          │    ┌───────────┐
          │    │ completed │ ← All records written successfully
          │    └───────────┘
          │
          ├─── Failure during write
          │         ▼
          │    ┌────────────┐
          │    │   failed   │ ← Partial write (import_id preserved for cleanup)
          │    └────────────┘
          │
          └─── Rolled back (future TPI-10)
                    ▼
               ┌─────────────┐
               │ rolled_back │
               └─────────────┘
```

---

## D. Database Changes

### Migration: `111_timeplan_import_foundation.sql`

#### New Tables

**1. `timeplan_imports`** — Import job records

```sql
CREATE TABLE IF NOT EXISTS timeplan_imports (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  import_number INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'uploaded' 
    CHECK(status IN ('uploaded','analyzing','mapping_required','validating','ready','importing','completed','failed','rolled_back')),
  source_format TEXT NOT NULL 
    CHECK(source_format IN ('excel','microsoft_project_mpp','microsoft_project_xml')),
  original_file_name TEXT NOT NULL,
  original_file_size INTEGER NOT NULL,
  storage_key TEXT NOT NULL,
  profile_id TEXT,
  uploaded_by TEXT NOT NULL,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
  
  -- Analysis results
  records_detected INTEGER NOT NULL DEFAULT 0,
  tasks_detected INTEGER NOT NULL DEFAULT 0,
  milestones_detected INTEGER NOT NULL DEFAULT 0,
  dependencies_detected INTEGER NOT NULL DEFAULT 0,
  
  -- Import results
  records_created INTEGER NOT NULL DEFAULT 0,
  records_updated INTEGER NOT NULL DEFAULT 0,
  records_skipped INTEGER NOT NULL DEFAULT 0,
  warning_count INTEGER NOT NULL DEFAULT 0,
  error_count INTEGER NOT NULL DEFAULT 0,
  
  -- Completion
  completed_at TEXT,
  failure_reason TEXT,
  
  -- Canonical model snapshot (JSON, for preview regeneration)
  canonical_snapshot TEXT,
  -- Mapping state (JSON, for Excel column mapping persistence)
  mapping_state TEXT,
  
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_timeplan_imports_company ON timeplan_imports(company_id);
CREATE INDEX idx_timeplan_imports_project ON timeplan_imports(project_id);
CREATE INDEX idx_timeplan_imports_status ON timeplan_imports(company_id, status);
CREATE INDEX idx_timeplan_imports_uploaded_by ON timeplan_imports(uploaded_by);
CREATE UNIQUE INDEX idx_timeplan_imports_project_number ON timeplan_imports(project_id, import_number);
```

**2. `timeplan_import_errors`** — Per-item errors and warnings

```sql
CREATE TABLE IF NOT EXISTS timeplan_import_errors (
  id TEXT PRIMARY KEY,
  import_id TEXT NOT NULL REFERENCES timeplan_imports(id) ON DELETE CASCADE,
  severity TEXT NOT NULL CHECK(severity IN ('error','warning')),
  error_code TEXT NOT NULL,
  source_row INTEGER,
  source_task_id TEXT,
  field TEXT,
  message TEXT NOT NULL,
  context TEXT,  -- JSON: additional error context
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_import_errors_import ON timeplan_import_errors(import_id);
CREATE INDEX idx_import_errors_severity ON timeplan_import_errors(import_id, severity);
```

**3. `timeplan_import_profiles`** — Reusable column mapping profiles

```sql
CREATE TABLE IF NOT EXISTS timeplan_import_profiles (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  profile_name TEXT NOT NULL,
  description TEXT,
  source_format TEXT NOT NULL 
    CHECK(source_format IN ('excel','microsoft_project_mpp','microsoft_project_xml')),
  is_default INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1,
  -- Scope
  scope_type TEXT NOT NULL DEFAULT 'company' CHECK(scope_type IN ('company','project','customer')),
  scope_id TEXT,  -- project_id or customer_id if scoped
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_import_profiles_company ON timeplan_import_profiles(company_id);
CREATE INDEX idx_import_profiles_format ON timeplan_import_profiles(company_id, source_format);
CREATE INDEX idx_import_profiles_default ON timeplan_import_profiles(company_id, source_format, is_default) 
  WHERE is_default = 1;
CREATE UNIQUE INDEX idx_import_profiles_name ON timeplan_import_profiles(company_id, profile_name);
```

**4. `timeplan_import_profile_mappings`** — Field mappings within a profile

```sql
CREATE TABLE IF NOT EXISTS timeplan_import_profile_mappings (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES timeplan_import_profiles(id) ON DELETE CASCADE,
  source_column TEXT NOT NULL,  -- Header text or column index from source
  target_field TEXT NOT NULL,   -- Canonical field name
  transformation TEXT,          -- Transformation rule (JSON)
  is_required INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_profile_mappings_profile ON timeplan_import_profile_mappings(profile_id);
CREATE UNIQUE INDEX idx_profile_mappings_unique ON timeplan_import_profile_mappings(profile_id, source_column);
```

#### Column Additions to Existing Tables

**`project_tasks`** — External identity

```sql
ALTER TABLE project_tasks ADD COLUMN external_source TEXT;
ALTER TABLE project_tasks ADD COLUMN external_task_id TEXT;
ALTER TABLE project_tasks ADD COLUMN import_id TEXT REFERENCES timeplan_imports(id) ON DELETE SET NULL;

CREATE INDEX idx_project_tasks_external ON project_tasks(company_id, external_source, external_task_id) 
  WHERE external_source IS NOT NULL;
CREATE INDEX idx_project_tasks_import ON project_tasks(import_id) WHERE import_id IS NOT NULL;
```

**`projects`** — External identity

```sql
ALTER TABLE projects ADD COLUMN external_source TEXT;
ALTER TABLE projects ADD COLUMN external_project_id TEXT;
ALTER TABLE projects ADD COLUMN import_id TEXT REFERENCES timeplan_imports(id) ON DELETE SET NULL;

CREATE INDEX idx_projects_external ON projects(company_id, external_source, external_project_id) 
  WHERE external_source IS NOT NULL;
CREATE INDEX idx_projects_import ON projects(import_id) WHERE import_id IS NOT NULL;
```

**`project_tasks.activity_source`** — Extend CHECK constraint

```sql
-- Drop and recreate the column constraint (SQLite limitation: must recreate)
-- Handled via trigger or application-level validation
-- New allowed values: 'template' | 'manual' | 'imported'
```

**`project_timeline_events.event_type`** — Add import events

```sql
-- New event types to add to CHECK constraint:
-- 'timeplan_imported', 'timeplan_import_failed', 'timeplan_import_rolled_back'
```

---

## E. Service Boundaries

### New Services

```
src/lib/timeplan-import/
├── types.ts                          # All TPI type definitions
├── format-detection-service.ts       # Detect file format from extension + content
├── import-job-service.ts             # CRUD for timeplan_imports, state transitions
├── import-profile-service.ts         # CRUD for mapping profiles
├── adapters/
│   ├── adapter-interface.ts          # TimeplanImportAdapter contract
│   ├── excel-adapter.ts             # .xlsx/.xls → CanonicalTimeplan
│   ├── mpp-adapter.ts              # .mpp → CanonicalTimeplan
│   └── project-xml-adapter.ts      # MS Project XML → CanonicalTimeplan
├── mapping-service.ts               # Apply column mapping (Excel), resolve fields
├── transformation-service.ts        # Date/status/dept/priority normalization
├── import-validation-engine.ts      # Validate canonical model (errors + warnings)
├── import-preview-engine.ts         # Generate preview from validated canonical model
└── import-execution-service.ts      # Write canonical model → project_tasks
```

### Adapter Interface Contract

```typescript
/**
 * Contract that all format adapters must implement.
 * Each adapter converts its source format into a CanonicalTimeplan.
 */
interface TimeplanImportAdapter {
  /** Supported file extensions */
  readonly supportedExtensions: string[];
  
  /** Human-readable format name */
  readonly formatName: string;
  
  /** Source format identifier */
  readonly sourceFormat: ImportSourceFormat;
  
  /**
   * Parse the source file into a CanonicalTimeplan.
   * Must NOT access database or external services.
   * Pure data transformation only.
   */
  parse(input: AdapterParseInput): Promise<ServiceResult<CanonicalTimeplan>>;
  
  /**
   * Quick validation that the file is valid for this adapter.
   * Used during format detection phase.
   */
  canParse(fileBuffer: ArrayBuffer, fileName: string): Promise<boolean>;
  
  /**
   * Detect column headers (Excel only — returns available columns for mapping).
   * Returns null for MPP/XML (structured formats don't need mapping).
   */
  detectColumns?(fileBuffer: ArrayBuffer): Promise<DetectedColumns | null>;
}

interface AdapterParseInput {
  /** Raw file content */
  fileBuffer: ArrayBuffer;
  /** Original file name */
  fileName: string;
  /** Column mapping (Excel only, null for MPP/XML) */
  columnMapping?: ColumnMapping;
}

interface DetectedColumns {
  /** Header row index (0-based) */
  headerRow: number;
  /** Detected column names in order */
  columns: string[];
  /** Sample data rows (first 5) for preview */
  sampleRows: Record<string, string>[];
  /** Total data rows detected */
  totalRows: number;
}

interface ColumnMapping {
  /** Maps source column name → canonical field name */
  fieldMappings: Record<string, string>;
  /** Header row index (0-based) */
  headerRow: number;
  /** First data row index (0-based) */
  dataStartRow: number;
}
```

### Service Interactions

```
Import Job Service
  ├── Calls: Format Detection Service
  ├── Calls: Appropriate Adapter (via format)
  ├── Calls: Mapping Service (if Excel)
  ├── Calls: Transformation Service
  ├── Calls: Import Validation Engine
  ├── Calls: Import Preview Engine
  ├── Calls: Import Execution Service (on confirmation)
  └── Records: Audit Log + Timeline Events

Import Execution Service
  ├── Writes: project_tasks (INSERT/UPDATE)
  ├── Writes: project_task_dependencies (INSERT)
  ├── Writes: project_milestones (INSERT)
  ├── Calls: Project Scheduling Service (recalculate)
  ├── Calls: Project Timeline Service (record events)
  └── Calls: Audit Service (logAudit)
```

---

## F. API Boundaries

### New API Routes

```
src/pages/workspace/api/projects/[projectId]/timeplan/
├── import.ts                    # POST: Upload file, start import
├── import/[importId].ts         # GET: Import status/preview; DELETE: Cancel
├── import/[importId]/mapping.ts # POST: Submit column mapping (Excel)
├── import/[importId]/confirm.ts # POST: Confirm import (execute)
├── import/[importId]/errors.ts  # GET: List errors/warnings
└── profiles/
    ├── index.ts                 # GET: List profiles; POST: Create profile
    └── [profileId].ts           # GET/PUT/DELETE: Profile CRUD
```

### API Endpoint Details

| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/api/workspace/projects/{projectId}/timeplan/import` | Upload file, create import job |
| `GET` | `/api/workspace/projects/{projectId}/timeplan/import/{importId}` | Get import status + preview |
| `DELETE` | `/api/workspace/projects/{projectId}/timeplan/import/{importId}` | Cancel import |
| `POST` | `/api/workspace/projects/{projectId}/timeplan/import/{importId}/mapping` | Submit Excel column mapping |
| `POST` | `/api/workspace/projects/{projectId}/timeplan/import/{importId}/confirm` | Execute confirmed import |
| `GET` | `/api/workspace/projects/{projectId}/timeplan/import/{importId}/errors` | List errors + warnings |
| `GET` | `/api/workspace/projects/{projectId}/timeplan/profiles` | List mapping profiles |
| `POST` | `/api/workspace/projects/{projectId}/timeplan/profiles` | Create mapping profile |
| `GET` | `/api/workspace/projects/{projectId}/timeplan/profiles/{profileId}` | Get profile detail |
| `PUT` | `/api/workspace/projects/{projectId}/timeplan/profiles/{profileId}` | Update profile |
| `DELETE` | `/api/workspace/projects/{projectId}/timeplan/profiles/{profileId}` | Delete profile |

### Request/Response Shapes

```typescript
// POST /import — Upload
interface ImportUploadRequest {
  file: File;              // Multipart form data
  profile_id?: string;     // Optional: use existing mapping profile
}

interface ImportUploadResponse {
  import_id: string;
  status: ImportStatus;
  source_format: ImportSourceFormat;
  records_detected: number;
  // If Excel and no profile: requires_mapping = true
  requires_mapping: boolean;
  // If structured format: preview available immediately
  preview?: ImportPreview;
  // Detected columns (for Excel mapping UI)
  detected_columns?: DetectedColumns;
}

// POST /import/{id}/mapping — Submit mapping
interface ImportMappingRequest {
  column_mapping: ColumnMapping;
  save_as_profile?: {
    name: string;
    is_default?: boolean;
  };
}

// GET /import/{id} — Status + Preview
interface ImportStatusResponse {
  import_id: string;
  status: ImportStatus;
  source_format: ImportSourceFormat;
  preview?: ImportPreview;
  errors: ImportError[];
  warnings: ImportError[];
  results?: ImportResults;  // Only when status = 'completed'
}

// POST /import/{id}/confirm — Execute
interface ImportConfirmRequest {
  /** Acknowledge warnings */
  acknowledge_warnings?: boolean;
}

interface ImportConfirmResponse {
  import_id: string;
  status: 'importing' | 'completed' | 'failed';
  results?: ImportResults;
}
```

---

## G. Security Model

### Permission Integration

Import operations require the following RBAC permissions:

| Operation | Required Permission | Allowed Access Types |
|-----------|-------------------|---------------------|
| Upload file | `timeplan_import.create` | admin, management, product_development |
| View import status | `timeplan_import.view` | admin, management, product_development |
| Confirm import | `timeplan_import.create` | admin, management, product_development |
| Cancel import | `timeplan_import.delete` | admin, management |
| Manage profiles | `timeplan_import.create` | admin, management, product_development |
| Delete profiles | `timeplan_import.delete` | admin |

### Company Isolation

All import operations enforce company isolation:

1. **Upload:** `timeplan_imports.company_id` = authenticated user's `company_id`
2. **Project access:** Verify `projects.company_id` matches before allowing import
3. **Profile access:** `timeplan_import_profiles.company_id` scoping
4. **File access:** Source files stored with company-scoped R2 keys: `imports/{company_id}/{import_id}/{filename}`
5. **Query scoping:** All queries include `WHERE company_id = ?`

### File Security

| Rule | Implementation |
|------|----------------|
| Allowed extensions | `.xlsx`, `.xls`, `.mpp`, `.xml` |
| Max file size | 50 MB (configurable) |
| XML validation | Verify root element is `<Project xmlns="http://schemas.microsoft.com/project">` |
| No public access | Source files stored in private R2 bucket, accessed via signed URLs only |
| Virus/malware | Not in v1 scope (Cloudflare's edge security handles basic protections) |
| Content-type validation | Verify MIME type matches extension |

### Audit Trail

Every import action is logged via existing `logAudit()`:

```typescript
// New audit actions:
'timeplan_import.uploaded'
'timeplan_import.mapping_submitted'
'timeplan_import.confirmed'
'timeplan_import.completed'
'timeplan_import.failed'
'timeplan_import.cancelled'
'timeplan_import.rolled_back'
'timeplan_import.profile_created'
'timeplan_import.profile_updated'
'timeplan_import.profile_deleted'
```

Each audit entry records: who, what file, which project, when, source format, record counts, result.

---

## H. Testing Strategy

### Test File Structure

```
tests/
├── timeplan-import-format-detection.test.ts     # Format detection unit tests
├── timeplan-import-excel-adapter.test.ts        # Excel parsing unit tests
├── timeplan-import-mpp-adapter.test.ts          # MPP parsing unit tests
├── timeplan-import-project-xml-adapter.test.ts  # Project XML parsing unit tests
├── timeplan-import-canonical-model.test.ts      # Canonical model validation
├── timeplan-import-mapping.test.ts              # Column mapping + profiles
├── timeplan-import-transformation.test.ts       # Data transformation rules
├── timeplan-import-validation.test.ts           # Import validation engine
├── timeplan-import-preview.test.ts              # Preview generation
├── timeplan-import-execution.test.ts            # Import execution (DB writes)
├── timeplan-import-e2e.test.ts                  # Full pipeline: upload → import
├── timeplan-import-reconciliation.test.ts       # Future: update/reconciliation
└── timeplan-import-security.test.ts             # Permission + isolation tests
```

### Coverage Areas

**Unit Tests (per adapter):**
- Valid file parsing (happy path)
- Malformed file handling (graceful error)
- Header detection (Excel)
- Hierarchy parsing (outline levels → parent references)
- Milestone detection (zero-duration tasks)
- Summary task detection
- Dependency parsing (predecessor strings, link types, lag)
- Date parsing (multiple formats → ISO 8601)
- Duration parsing (various representations)
- Resource assignment extraction
- WBS code extraction
- Empty/blank row handling
- Unicode/special character handling

**Integration Tests:**
- Upload → Detect → Parse → Map → Validate → Preview → Import (all three formats)
- Profile creation → reuse on subsequent import
- Import into existing project with manual tasks (coexistence)
- Import with warnings acknowledged → successful completion
- Import with blocking errors → rejection
- Schedule recalculation after import
- Dependency cycle detection on import

**Security Tests:**
- Unauthorized user cannot import
- Wrong company cannot access import
- Invalid file extension rejected
- Oversized file rejected
- `.xml` that is not MS Project XML rejected
- Tampered signed URL rejected
- Cross-tenant import isolation

**Regression Tests:**
- Existing project tasks unaffected by import
- Existing dependencies preserved
- Existing scheduling behavior unchanged
- All existing project execution tests pass
- Template creation/instantiation unaffected

---

## I. TPI-1 Implementation Plan

### TPI-1: Foundation + Excel Adapter

**Scope:** Database migration, canonical model types, format detection, Excel adapter (basic), import job service, import validation.

**Tasks (in order):**

1. **Create migration `111_timeplan_import_foundation.sql`**
   - Create `timeplan_imports` table
   - Create `timeplan_import_errors` table
   - Create `timeplan_import_profiles` table
   - Create `timeplan_import_profile_mappings` table
   - Add external identity columns to `project_tasks`
   - Add external identity columns to `projects`
   - Add `'imported'` to `activity_source` allowed values

2. **Create `src/lib/timeplan-import/types.ts`**
   - All TypeScript interfaces from Section B (Canonical Timeplan Model)
   - Import job types, status enum, error types
   - Preview types, profile types
   - Adapter interface

3. **Create `src/lib/timeplan-import/format-detection-service.ts`**
   - Detect format from file extension
   - For `.xml`: verify MS Project XML root element
   - Return `ImportSourceFormat` or error

4. **Create `src/lib/timeplan-import/import-job-service.ts`**
   - Create import job (upload file to R2, create DB record)
   - Status transitions (state machine enforcement)
   - Get import status
   - Cancel import
   - List imports for a project
   - Update import results on completion

5. **Create `src/lib/timeplan-import/adapters/adapter-interface.ts`**
   - `TimeplanImportAdapter` interface
   - Adapter registry (format → adapter instance)

6. **Create `src/lib/timeplan-import/adapters/excel-adapter.ts`**
   - Parse `.xlsx` / `.xls` using appropriate library (e.g., SheetJS/xlsx)
   - Header detection (find header row)
   - Column detection (list available columns)
   - Apply column mapping → produce `CanonicalTimeplan`
   - Handle: dates, numbers, text, empty cells
   - Detect hierarchy from indentation or outline column (if available)

7. **Create `src/lib/timeplan-import/mapping-service.ts`**
   - Apply `ColumnMapping` to parsed Excel data
   - Auto-detect mappings (common header names → canonical fields)
   - Profile CRUD (create, read, update, delete)
   - Save mapping as profile

8. **Create `src/lib/timeplan-import/transformation-service.ts`**
   - Date normalization (DD/MM/YYYY, MM/DD/YYYY, YYYY-MM-DD → ISO 8601)
   - Status normalization (Completed/Done/Finished → 'completed', etc.)
   - Priority normalization (High/H/1 → 'high', etc.)
   - Duration normalization ("5 days"/"5d"/5 → 5)
   - Department name resolution (raw text → department_id via fuzzy match)
   - Percentage normalization (50%/0.5/50 → 50)

9. **Create `src/lib/timeplan-import/import-validation-engine.ts`**
   - Validate `CanonicalTimeplan` structure
   - Blocking errors: missing task name, invalid dates, finish < start, circular deps, duplicate external IDs
   - Warnings: unknown department, unknown owner, missing duration, unmapped columns
   - Return structured `ImportValidationResult`

10. **Create `src/lib/timeplan-import/import-preview-engine.ts`**
    - Generate `ImportPreview` from validated canonical model
    - Count: total, valid, errors, warnings, new tasks, milestones, summary tasks, dependencies
    - For future reconciliation: identify new/changed/deleted/unchanged

11. **Create `src/lib/timeplan-import/import-execution-service.ts`**
    - Write canonical tasks → `project_tasks` (batch INSERT)
    - Write canonical dependencies → `project_task_dependencies`
    - Write milestone markers → `project_milestones`
    - Set `activity_source = 'imported'`, `external_source`, `external_task_id`, `import_id`
    - Trigger scheduling recalculation
    - Record timeline events + audit log
    - Update import job status → completed

12. **Create API routes**
    - `POST /api/workspace/projects/{projectId}/timeplan/import`
    - `GET /api/workspace/projects/{projectId}/timeplan/import/{importId}`
    - `POST /api/workspace/projects/{projectId}/timeplan/import/{importId}/mapping`
    - `POST /api/workspace/projects/{projectId}/timeplan/import/{importId}/confirm`
    - `GET /api/workspace/projects/{projectId}/timeplan/import/{importId}/errors`

13. **Write tests**
    - `timeplan-import-format-detection.test.ts`
    - `timeplan-import-excel-adapter.test.ts`
    - `timeplan-import-mapping.test.ts`
    - `timeplan-import-transformation.test.ts`
    - `timeplan-import-validation.test.ts`
    - `timeplan-import-preview.test.ts`
    - `timeplan-import-execution.test.ts`
    - `timeplan-import-security.test.ts`

14. **Add RBAC entries**
    - Add `timeplan_import` resource to permission matrix
    - Add allowed access types

---

### Subsequent TPI Phases (Summary)

| Phase | Scope |
|-------|-------|
| TPI-2 | MPP Adapter (library selection, implementation, tests) |
| TPI-3 | Microsoft Project XML Adapter |
| TPI-4 | Import UI (file upload, mapping wizard, preview, confirmation) |
| TPI-5 | Import Profile management UI |
| TPI-6 | Advanced Excel features (hierarchy detection, multi-sheet) |
| TPI-7 | Department/resource resolution improvements |
| TPI-8 | Import history + re-import UI |
| TPI-9 | Rollback architecture |
| TPI-10 | Reconciliation (update existing tasks from re-import) |

---

## Critical Constraints Verified

- ✅ No CSV, P6, or generic XML support
- ✅ No format-specific task tables (all formats → project_tasks)
- ✅ No replacement of existing Project Execution architecture
- ✅ Canonical model is the single boundary between adapters and services
- ✅ Excel column mapping is position-independent
- ✅ MPP and Project XML produce equivalent canonical output
- ✅ External identity preserved for future reconciliation
- ✅ Import is never automatic (always requires user confirmation)
- ✅ Existing project_tasks table reused (extended, not replaced)
- ✅ Existing scheduling/dependency/calendar engines reused
- ✅ Existing audit/RBAC/storage patterns reused
- ✅ Company isolation enforced on all new tables
- ✅ Deterministic, configurable, auditable architecture
