# TPI-4: Microsoft Project XML Adapter

## Overview

The Microsoft Project XML adapter enables import of project schedules exported from Microsoft Project (`.xml` format) into the system's canonical timeplan model. It is a pure transformation layer: XML in, `CanonicalTimeplan` out.

All XML parsing logic is isolated in `ms-project-xml-adapter.ts`. No XML logic exists in validation, preview, execution, scheduling, or dependency engines.

---

## Supported XML Structure

The adapter targets **Microsoft Project XML** files with namespace:

```
http://schemas.microsoft.com/project
```

### Supported Elements

| Parent Element | Child Elements |
|---|---|
| `Project` | `Tasks`, `Resources`, `Assignments`, `Calendars` |
| `Tasks` | `Task` |
| `Task` | `UID`, `ID`, `Name`, `OutlineLevel`, `OutlineNumber`, `WBS`, `Summary`, `Milestone`, `Start`, `Finish`, `Duration`, `PercentComplete`, `Priority`, `Notes`, `ConstraintType`, `ConstraintDate`, `PredecessorLink` |
| `PredecessorLink` | `PredecessorUID`, `Type`, `LinkLag` |
| `Resources` | `Resource` |
| `Assignments` | `Assignment` |
| `Calendars` | `Calendar` |

---

## XML → CanonicalTimeplan Mapping

### Task Field Mapping

| MS Project XML | Canonical Field | Transformation |
|---|---|---|
| `Task.UID` | `externalTaskId` | Format: `xml-uid-{UID}` |
| `Task.Name` | `name` | Direct copy |
| `Task.Start` | `startDate` | Normalized to `YYYY-MM-DD` |
| `Task.Finish` | `finishDate` | Normalized to `YYYY-MM-DD` |
| `Task.Duration` | `durationDays` | ISO 8601 duration (PT format), hours ÷ 8 |
| `Task.Summary` | `itemType` | `1` → `SUMMARY_TASK` |
| `Task.Milestone` | `itemType` | `1` → `MILESTONE` |
| `Task.OutlineLevel` | `outlineLevel` | Direct integer |
| `Task.PercentComplete` | `percentComplete` | Direct integer (0–100) |
| `Task.Priority` | `priority` | Mapped via threshold (see below) |
| `Task.ConstraintType` | `constraintType` | Code mapping (see below) |
| `Task.Notes` | `description` | Direct copy |

### Priority Mapping

MS Project uses a 0–1000 scale. The adapter maps to categorical priorities:

| MS Project Range | Canonical Priority |
|---|---|
| 0–200 | `low` |
| 201–600 | `medium` |
| 601–800 | `high` |
| 801–1000 | `critical` |

### Constraint Type Mapping

| MS Project Code | Canonical Constraint |
|---|---|
| 0 | `none` (As Soon As Possible) |
| 2 | `MSO` (Must Start On) |
| 3 | `MFO` (Must Finish On) |
| 4 | `SNET` (Start No Earlier Than) |
| 7 | `FNLT` (Finish No Later Than) |

### Dependency Mapping

Dependencies are extracted from `PredecessorLink` elements within each `Task`.

| XML Field | Canonical Field | Notes |
|---|---|---|
| `PredecessorLink.PredecessorUID` | `predecessor` | Resolved to `xml-uid-{UID}` |
| `PredecessorLink.Type` | `type` | See type codes below |
| `PredecessorLink.LinkLag` | `lagDays` | Converted via `/4800` formula |

#### Dependency Type Codes

| Code | Type | Description |
|---|---|---|
| 0 | `FF` | Finish-to-Finish |
| 1 | `FS` | Finish-to-Start (default) |
| 2 | `SF` | Start-to-Finish |
| 3 | `SS` | Start-to-Start |

---

## LinkLag Conversion

MS Project stores `LinkLag` as **tenths of a minute**. The formula to convert to working days:

```
lagDays = linkLag / 4800
```

Derivation:

```
10 tenths/minute × 60 minutes/hour × 8 hours/day = 4,800 tenths per working day
```

**Example:** A `LinkLag` value of `9600` = 2 working days of lag.

---

## UID Identity Strategy

- Uses `Task.UID` from the XML as the stable identifier
- Format: `xml-uid-{UID}` (e.g., `xml-uid-42`)
- **Deterministic**: the same file always produces the same IDs
- `UID=0` (the project summary task) is **filtered out** — it is never included in the canonical output

This enables re-import to detect which items already exist and reconcile changes.

---

## Hierarchy Strategy

The parent–child hierarchy is reconstructed from `OutlineLevel`:

1. Level 1 = root-level items (no parent)
2. Each item's parent is the **nearest preceding item** at level `N-1`
3. This replicates the same algorithm as MS Project's outline view

```
OutlineLevel 1: Phase A          → parent: null
OutlineLevel 2:   Design         → parent: Phase A
OutlineLevel 3:     Wireframes   → parent: Design
OutlineLevel 2:   Build          → parent: Phase A
OutlineLevel 1: Phase B          → parent: null
```

---

## Calendar Handling

The adapter extracts:

- Base calendar working days
- Calendar exceptions (holidays, non-working days)

These map to `CanonicalCalendarInfo`, which is **advisory in V1**. The adapter does NOT build a second calendar engine — calendar data is passed through for downstream consumers to interpret.

---

## Resource & Assignment Handling

| XML Source | Canonical Target |
|---|---|
| `Resource` elements | `CanonicalTimeplanResource` |
| `Assignment` elements | `resourceAssignments` on items |
| First assigned resource | `ownerRaw` field |

The adapter does NOT create a resource management subsystem. It extracts and maps resource data for informational purposes.

---

## Security Controls

The adapter uses a **custom XML parser** with no external dependencies. It is designed to run in Cloudflare Workers (no Node.js APIs).

### XXE Prevention

```typescript
// Rejected patterns:
// <!DOCTYPE ...>
// <!ENTITY ...>
// No external entity resolution
// No network access during parsing
```

### Resource Limits

| Limit | Value |
|---|---|
| Maximum file size | 50 MB |
| Maximum nesting depth | 100 |
| Maximum element count | 500,000 |
| Maximum tasks | 10,000 |
| Maximum dependencies | 50,000 |

These limits prevent denial-of-service through crafted XML payloads.

---

## Error Handling

The adapter uses the `ServiceResult` pattern. All errors return structured error codes:

| Error Code | Trigger |
|---|---|
| `INVALID_PROJECT_XML` | File is not valid XML |
| `INVALID_XML_STRUCTURE` | XML is valid but not well-formed Project XML |
| `PROJECT_NAMESPACE_MISSING` | Missing `http://schemas.microsoft.com/project` namespace |
| `PROJECT_ROOT_MISSING` | No `<Project>` root element |
| `TASK_DATA_INVALID` | Task element has invalid or corrupt data |
| `TASK_UID_MISSING` | Task lacks a UID element |
| `INVALID_DATE` | Start/Finish date cannot be parsed |
| `INVALID_DURATION` | Duration string is not valid ISO 8601 PT format |
| `INVALID_PREDECESSOR` | PredecessorUID references a non-existent task |
| `INVALID_DEPENDENCY_TYPE` | Type code is not 0, 1, 2, or 3 |
| `INVALID_LINK_LAG` | LinkLag is not a valid number |
| `UNSUPPORTED_PROJECT_FEATURE` | Recognized but unsupported XML construct |
| `XML_SIZE_LIMIT_EXCEEDED` | File or element count exceeds limits |
| `XXE_DETECTED` | DOCTYPE or ENTITY declaration found |

---

## Adapter Registration

The adapter uses a **side-effect import** registration pattern:

```typescript
// register-ms-project-xml-adapter.ts
import { adapterRegistry } from './adapter-registry';
import { MsProjectXmlAdapter } from './ms-project-xml-adapter';

adapterRegistry.register('microsoft_project_xml', new MsProjectXmlAdapter());
```

**Usage:**

```typescript
import './register-ms-project-xml-adapter'; // side-effect registration

const adapter = adapterRegistry.getAdapter('microsoft_project_xml');
const result = adapter.parse(xmlString);
// result: ServiceResult<CanonicalTimeplan>
```

---

## Architecture Boundary

```
┌─────────────────────────────────────────────────────────────┐
│                    Import Pipeline                            │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  XML File                                                    │
│    │                                                         │
│    ▼                                                         │
│  ┌──────────────────────────────┐                           │
│  │  ms-project-xml-adapter.ts   │  ◄── ALL XML logic here  │
│  │  (custom parser + mapping)   │                           │
│  └──────────────┬───────────────┘                           │
│                 │                                             │
│                 ▼                                             │
│         CanonicalTimeplan                                    │
│                 │                                             │
│    ┌────────────┼────────────┐                              │
│    ▼            ▼            ▼                               │
│  Validation  Preview   Execution                            │
│  Engine      Engine    Engine                                │
│                                                              │
│  (No XML knowledge in any downstream component)             │
└─────────────────────────────────────────────────────────────┘
```

The adapter is the **only** component that understands Microsoft Project XML. Downstream engines operate exclusively on the `CanonicalTimeplan` model.

---

## TPI-2 Hardening (Applied to Import Pipeline)

The following hardening measures from TPI-2 apply to the import execution path:

| Concern | Implementation |
|---|---|
| Timeline event | Fixed to `timeplan_imported` |
| Transaction safety | `db.batch()` for atomicity |
| State transitions | Optimistic concurrency control |
| Audit trail | Audit events emitted on import |

---

## Unsupported Features (Documented Limitations)

The following MS Project features are **not supported** in TPI-4:

| Feature | Reason |
|---|---|
| Custom fields (beyond Notes/Category) | Not mapped to canonical model |
| Extended attributes | Complexity vs. value trade-off |
| Resource pools / leveling | Out of scope for import adapter |
| Multiple baselines | Only first baseline supported |
| Task splits | Not representable in canonical model |
| Earned value fields | Not in canonical model |
| `.mpp` binary format | Not in TPI-4 scope (XML only) |

---

## Test Coverage

**54+ tests** in `timeplan-import-ms-project-xml-adapter.test.ts` covering:

- XML parsing (valid and malformed inputs)
- Validation (namespace, structure, required fields)
- Security (XXE detection, size limits, nesting limits)
- Field mapping (all canonical fields)
- Hierarchy reconstruction (outline levels)
- Dependency mapping (all type codes, lag conversion)
- Format detection (content sniffing)
- Adapter registry integration

---

## File Manifest

| File | Purpose |
|---|---|
| `ms-project-xml-adapter.ts` | Core adapter: parser + mapper |
| `register-ms-project-xml-adapter.ts` | Side-effect registration |
| `timeplan-import-ms-project-xml-adapter.test.ts` | Test suite (54+ tests) |

---

## Related Documents

- TPI-2: Import pipeline hardening
- Canonical Timeplan model specification
- Adapter Registry architecture
- Import validation engine
