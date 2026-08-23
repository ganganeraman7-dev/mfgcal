# TPI-8A: Microsoft Project MPP Binary Adapter Architecture

**Status:** Complete
**Date:** 2026-08-20
**Phase:** TPI-8A (extends TPI-4 adapter framework)
**Author:** MfgCal Engineering

---

## 1. Parser/Library Selected

**Custom OLE2/CFB parser** — pure JavaScript implementation of the OLE2 Compound File Binary container format (documented in [MS-CFB] specification), combined with reverse-engineered MPP internal stream parsing.

No external MPP parsing library is used. The adapter implements:
- OLE2 container parsing (FAT, DIFAT, directory entries, stream reading)
- MPP version detection (Props9/Props12/Props14 streams)
- Task/resource/assignment/calendar extraction from binary streams
- OLE2 property set parsing (SummaryInformation, DocumentSummaryInformation)

## 2. Why Selected

| Criterion | Decision |
|-----------|----------|
| **Cloudflare Workers compatibility** | ✅ Pure JavaScript — no Node.js APIs, no filesystem, no network |
| **No external dependencies** | ✅ Zero new npm packages required (existing `xlsx` transitive dep provides `cfb` if needed as fallback) |
| **No Java runtime** | ✅ MPXJ (only production-proven MPP library) requires Java — incompatible |
| **Browser/Workers safe** | ✅ ArrayBuffer-based, no native modules |
| **Package size** | ✅ ~60KB source (compiled into existing bundle) |
| **Security** | ✅ No shell commands, no file system access, no network calls |
| **Licensing** | ✅ Custom implementation — no license concerns |
| **Binary parsing** | ✅ DataView + Uint8Array — standard Web APIs |

### Alternatives Evaluated

| Library | Verdict | Reason |
|---------|---------|--------|
| MPXJ (Java) | ❌ Rejected | Requires JVM — incompatible with Cloudflare Workers |
| MPXJ.Net (.NET) | ❌ Rejected | Requires .NET runtime |
| cfb (npm) | ℹ️ Available | Can read OLE2 container but NOT MPP internal structures |
| GraalVM WASM | ❌ Rejected | MPXJ → WASM would exceed Workers module size limits |
| No parser | ❌ Rejected | Spec requires real MPP parsing, not a stub |

## 3. Runtime Compatibility

| Environment | Compatible | Notes |
|-------------|-----------|-------|
| Cloudflare Workers | ✅ Yes | Pure JS, no native deps |
| Node.js | ✅ Yes | Standard APIs only |
| Browser | ✅ Yes | ArrayBuffer/DataView |
| Deno | ✅ Yes | Web-standard APIs |

## 4. Licensing

- **Adapter code:** Proprietary (MfgCal)
- **OLE2 format:** Documented by Microsoft in [MS-CFB] Open Specification
- **MPP internal format:** Reverse-engineered (no proprietary code used)
- **No third-party library licenses** introduced by TPI-8A

## 5. Security

### Input Validation
- OLE2 magic byte verification (8 bytes)
- File size limits: min 512 bytes, max 50 MB
- Task count limit: 10,000
- Dependency count limit: 50,000
- Resource count limit: 5,000
- FAT chain length limits (prevents infinite loops)
- Directory traversal depth limits

### Threat Mitigation
| Threat | Mitigation |
|--------|-----------|
| Malicious OLE2 | Magic byte + structure validation before parsing |
| Embedded VBA/macros | Not executed — binary data only extracted |
| Zip bomb equivalent | FAT chain length limits, sector count bounds |
| Buffer overflow | DataView bounds checking, size validation |
| Path traversal | No filesystem access — operates on ArrayBuffer only |
| DoS via complexity | Task/dependency/resource count limits enforced |
| Information disclosure | No stack traces, paths, or internals in error messages |
| Embedded OLE objects | Ignored — only task/resource/calendar streams read |

### Security Architecture
- Reuses existing RBAC (timeplan_import:create permission)
- Reuses existing company isolation (all operations scoped by companyId)
- Reuses existing project ownership verification
- Reuses existing file size validation (50MB max at API layer)
- No new attack surface introduced

## 6. MPP Structures Supported

### Format Versions
| Version | MS Project | Support |
|---------|-----------|---------|
| MPP8 | Project 98 | ❌ Not supported (legacy format) |
| MPP9 | Project 2000-2003 | ✅ Supported |
| MPP12 | Project 2007 | ✅ Supported |
| MPP14 | Project 2010-2019 | ✅ Supported |

### Data Extracted
- **Project metadata:** name, title, author, manager, company, start/finish dates, calendar reference, GUID
- **Tasks:** UID, ID, name, outline level, outline number, WBS, dates, duration, percent complete, priority, constraint type/date, milestone flag, summary flag, notes, baseline data
- **Dependencies:** predecessor UID, successor UID, type (FF/FS/SF/SS), lag
- **Resources:** UID, ID, name, type (work/material/cost), group, email
- **Assignments:** task UID → resource UID with units
- **Calendars:** UID, name, working days, exceptions

## 7. CanonicalTimeplan Mapping

```
MPP Binary File
    ↓
OLE2 Container Parse (CFB)
    ↓
MPP Version Detection (Props stream)
    ↓
Stream Extraction (task/resource/assignment/calendar)
    ↓
Binary Record Parsing (fixed + variable data)
    ↓
CanonicalTimeplan (identical structure to XML adapter output)
    ↓
TPI-5 Transformation Engine (existing, format-neutral)
    ↓
TPI-5 Validation Engine (existing)
    ↓
TPI-5 Preview Engine (existing)
    ↓
TPI-6 Execution Service (existing)
    ↓
TPI-7 Reconciliation (existing, uses external_source + external_task_id)
```

### Field Mapping

| MPP Field | Canonical Field | Conversion |
|-----------|----------------|------------|
| Task UID | externalTaskId | `mpp-uid-{UID}` |
| Task Name | name | UTF-16LE decode, trim |
| OutlineLevel | outlineLevel | Direct (1-based) |
| Start (FILETIME) | startDate | → ISO 8601 YYYY-MM-DD |
| Finish (FILETIME) | finishDate | → ISO 8601 YYYY-MM-DD |
| Duration (tenths/min) | durationDays | ÷ 4800 (8h/day) |
| PercentComplete | percentComplete | Clamp 0-100, round |
| Priority (0-1000) | priority | 0-300→low, 301-600→medium, 601-800→high, 801+→critical |
| ConstraintType (0-7) | constraintType | 0,1→none, 2→MSO, 3→MFO, 4→SNET, 7→FNLT |
| IsMilestone flag | itemType | → 'MILESTONE' |
| IsSummary flag | itemType | → 'SUMMARY_TASK' |
| Resource UID | externalResourceId | `mpp-res-{UID}` |

## 8. Identity Strategy

### Primary: Task UID

```
Format: mpp-uid-{UID}
Example: mpp-uid-42
```

- **Source:** MPP native Task UID (stable across file saves)
- **Deterministic:** Same file → same UIDs → same external_task_ids
- **Reconciliation-safe:** Second import produces identical identity keys

### Secondary: Task ID

```
Format: mpp-id-{ID}
Field: externalTaskIdSecondary
```

### Why UID, not ID:
- Task UID is immutable in MS Project (survives cut/paste, reorder, delete/re-add)
- Task ID changes when tasks are reordered
- UID is the stable identifier that MPXJ and MS Project APIs use as the primary key

### Reconciliation Compatibility
```
external_source = 'microsoft_project_mpp'
external_task_id = 'mpp-uid-{UID}'
```

This matches the TPI-7 reconciliation engine's identity strategy: `external_source + external_task_id` as the matching key.

## 9. Hierarchy Strategy

**Algorithm:** Outline-level based (same as XML adapter)

1. Tasks are sorted by source position (file order)
2. For each task at outline level N > 1:
   - Find the nearest preceding task at level N-1
   - That task becomes the parent
3. Top-level tasks (level 1) have `parentCanonicalId = null`

### Properties
- ✅ Deterministic output
- ✅ No circular hierarchy possible (strictly ordered by level)
- ✅ No self-parenting
- ✅ No database lookups required
- ✅ Consistent with XML adapter behavior

## 10. Dependency Strategy

### Mapping
| MPP Type | Canonical Type |
|----------|---------------|
| 0 | FF (Finish-to-Finish) |
| 1 | FS (Finish-to-Start) |
| 2 | SF (Start-to-Finish) |
| 3 | SS (Start-to-Start) |

### Lag Conversion
```
MPP lag (tenths of minutes) ÷ 4800 = working days
```
Same formula as XML adapter's LinkLag conversion.

### Error Handling
- Self-dependencies → warning, skipped
- Invalid predecessor UID → warning, skipped
- Dependency to non-existent task → warning, skipped
- Invalid dependency type → defaults to FS

## 11. Calendar Strategy

### What's Extracted
- Project calendar name
- Working days (7 booleans → day numbers 0-6)
- Calendar exceptions (non-working days, special working days)

### What's NOT Done
- Calendar is **advisory only** — MfgCal's scheduling engine remains authoritative
- No calendar creation in the database
- No override of existing project calendars
- No task-specific calendar assignment
- Follows same pattern as XML adapter (V1)

## 12. Unsupported Features

| Feature | Status | Handling |
|---------|--------|----------|
| Custom fields | Partial | Standard text/number fields only |
| Multiple baselines | Partial | Only Baseline 0 extracted |
| Resource leveling | ❌ | Data not extracted |
| Task splits | ❌ | Not represented in canonical model |
| Recurring tasks | Partial | Treated as regular tasks |
| Earned value data | ❌ | Not extracted |
| Task-specific calendars | ❌ | Detected but not individually mapped |
| Advanced constraints (SNLT, FNET) | Partial | Mapped to nearest equivalent (SNET, FNLT) |
| Resource pools | ❌ | Cross-project references not followed |
| Visual/formatting data | ❌ | Not relevant to schedule data |
| VBA macros | ❌ | Ignored (security) |
| Embedded OLE objects | ❌ | Ignored (security) |
| Sub-projects | ❌ | Not expanded |

## 13. Security Limits

| Limit | Value | Purpose |
|-------|-------|---------|
| Max file size | 50 MB | Prevents memory exhaustion |
| Min file size | 512 bytes | Rejects trivially invalid files |
| Max tasks | 10,000 | Prevents runaway processing |
| Max dependencies | 50,000 | Prevents combinatorial explosion |
| Max resources | 5,000 | Reasonable bound |
| Max assignments | 50,000 | Reasonable bound |
| Max calendars | 100 | Reasonable bound |
| Max FAT chain | 100,000 sectors | Prevents infinite loops |
| Max directory sectors | 1,000 | Prevents pathological structures |

## 14. Known Limitations

1. **Synthetic fixture limitation:** The OLE2/CFB format is complex; test fixtures create minimal valid structures but may not exercise all real-world MPP variants. Testing with actual Microsoft Project files (2000-2019) is recommended for production validation.

2. **MPP format reverse-engineering:** The internal MPP stream structure is not officially documented. The parser is based on community-documented offsets and MPXJ's open-source implementation. Edge cases in unusual MPP files may produce incomplete or missing data.

3. **MPP8 (Project 98):** Not supported due to fundamentally different internal structure.

4. **Very large files:** Files approaching the 50MB limit with 10,000+ tasks may have longer parse times but are within acceptable bounds for the import workflow.

5. **Encrypted MPP files:** Not supported. Files with document protection will fail with a parse error.

6. **MPP templates (.mpt):** Not tested. May work but not guaranteed.

## 15. Future Improvements (TPI-8B/C Scope)

1. **Real MPP fixture validation** — Test with actual MS Project output files
2. **MPP8 support** — Extend to Project 98 format if demand exists
3. **Enhanced custom field extraction** — Map enterprise custom fields
4. **Calendar auto-creation** — Create MfgCal calendar exceptions from imported calendar data
5. **Sub-project expansion** — Follow external project references
6. **WASM acceleration** — If MPXJ becomes available as WASM, use it as an alternative parser
7. **Streaming parse** — For very large files, parse in chunks to reduce memory pressure

## 16. Relationship to TPI-4 through TPI-7

### TPI-4 (Import Upload & API)
- MPP adapter registers through the same AdapterRegistry
- Same upload flow (`/workspace/api/timeplan-import` POST upload action)
- Same format detection (extension-based → `microsoft_project_mpp`)
- Same file storage (R2 via existing pipeline)
- UI updated: `.mpp` in accept, validation, format badges

### TPI-5 (Transformation + Validation + Preview)
- MPP adapter produces identical CanonicalTimeplan structure
- Same transformation engine normalizes MPP output
- Same validation engine validates MPP output
- Same preview engine renders MPP data
- **No MPP-specific logic** in any TPI-5 engine

### TPI-6 (Execution)
- MPP data flows through identical execution path
- Same `executeTimeplanImport()` entry point
- Same atomic `db.batch()` writes
- Same task code generation (IMP-001, etc.)
- **No MPP-specific execution logic**

### TPI-7 (Reconciliation)
- MPP identity strategy (`mpp-uid-{UID}`) enables deterministic reconciliation
- Same `external_source + external_task_id` matching key
- Same three-way comparison algorithm
- Same atomic apply service
- **No MPP-specific reconciliation logic**

---

## Architecture Compliance Verification

| Requirement | Status |
|------------|--------|
| Implements TimeplanImportAdapter interface | ✅ |
| Registered through AdapterRegistry | ✅ |
| No database access in adapter | ✅ |
| No scheduling logic in adapter | ✅ |
| No MPP logic in transformation engine | ✅ |
| No MPP logic in validation engine | ✅ |
| No MPP logic in preview engine | ✅ |
| No MPP logic in execution service | ✅ |
| No MPP logic in reconciliation engine | ✅ |
| Pure function (stateless) | ✅ |
| Deterministic output | ✅ |
| Cloudflare Workers compatible | ✅ |
| RBAC preserved | ✅ |
| Company isolation preserved | ✅ |
| Existing adapters unaffected | ✅ |
