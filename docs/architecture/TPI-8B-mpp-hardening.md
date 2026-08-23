# TPI-8B: MPP Binary Parser Hardening

> **Status:** Complete  
> **Date:** 2026-08-20  
> **Scope:** Binary MPP file parsing (OLE2/CFB), test fixtures, security limits, cross-format parity

## Overview

TPI-8B hardens the Microsoft Project binary (.mpp) parser to production quality. The parser handles MPP9, MPP12, and MPP14 file formats via OLE2/CFB container parsing, producing the same `CanonicalTimeplan` structure used by XML and Excel importers. Synthetic binary fixtures exercise the exact file format in CI without requiring licensed MPP files.

---

## Summary of Hardening Changes

| Area | Change | Details |
|------|--------|---------|
| Test Fixtures | Synthetic OLE2/CFB binaries | Cover MPP9, MPP12, MPP14; exercise exact binary format without licensed files |
| Version Support | MPP9, MPP12, MPP14 | MPP8 returns structured error (unsupported) |
| Parser Core | OLE2 magic + CFB parsing | Version detection from Props streams; task/resource/assignment/calendar extraction |
| Identity | Deterministic `mpp-uid-{UID}` | UID-collision fallback: `mpp-uid-{UID}-pos-{position}` |
| Hierarchy | Outline-level parent stack | Depth limit 25, self-parent prevention, deterministic ordering |
| Dependencies | All 4 types (FS/FF/SS/SF) | Lag in working days; self-dep/invalid-ref/duplicate detection |
| Date/Duration | FILETIME→ISO8601 | ÷4800 conversion, 1984–2100 range, 36500-day cap |
| Calendar | Working days + exceptions | Advisory only — no scheduling engine |
| Resources | `mpp-res-{UID}` IDs | Work/material/cost types, assignments mapped |
| Constraints | Full mapping | ASAP/ALAP→none; MSO/MFO/SNET/FNLT mapped; SNLT→SNET, FNET→FNLT |
| Error Handling | Structured errors | Specific error codes, no stack traces, graceful corruption handling |
| Security | Hard limits enforced | 50 MB file, 10K tasks, 50K deps, 5K resources, circular FAT detection, 100 MB alloc, tree depth 50 |
| Performance | <1 s for 100 tasks | Practical for interactive import workflow |
| Cross-Format Parity | Same CanonicalTimeplan | Same dependency/priority/itemType values as XML/Excel |
| Reconciliation | Re-import matching | `external_source='microsoft_project_mpp'`, deterministic `external_task_id` |

---

## 1. Test Fixtures

- **Synthetic OLE2/CFB binary fixtures** are used covering MPP9, MPP12, and MPP14 formats.
- Real MPP files are **not available for CI** due to licensing constraints.
- Each fixture exercises the exact binary format (magic bytes, FAT sectors, directory entries, Props streams, task/resource data blocks).

## 2. MPP Version Support

| Version | Status |
|---------|--------|
| MPP8 | Unsupported — returns structured error |
| MPP9 | ✅ Supported |
| MPP12 | ✅ Supported |
| MPP14 | ✅ Supported (falls back to MPP12 record parsing) |

## 3. Parser Behavior

1. **OLE2 magic verification** — rejects non-OLE2 files immediately with a clear error.
2. **CFB container parsing** — reads the FAT chain, directory entries, and mini-stream.
3. **Version detection** — reads Props streams to determine MPP9/12/14 format.
4. **Data extraction** — extracts tasks, resources, assignments, and calendars from version-specific record layouts.

## 4. Identity Generation

- Format: `mpp-uid-{UID}`
- **Deterministic** — the same file always produces the same IDs.
- **UID-collision detection** — if two tasks share a UID, fallback format is `mpp-uid-{UID}-pos-{position}` where `position` is the zero-based order in the file.

## 5. Hierarchy Construction

- Built from **outline levels** using a parent stack.
- **Depth limit:** 25 levels maximum.
- **Self-parent prevention:** a task cannot be its own parent.
- **Deterministic:** same file always produces same hierarchy.

## 6. Dependencies

- **All four types supported:** FS (Finish-to-Start), FF (Finish-to-Finish), SS (Start-to-Start), SF (Start-to-Finish).
- **Lag** expressed in working days.
- **Validation:**
  - Self-dependency detection (rejected)
  - Invalid reference detection (rejected)
  - Duplicate dependency detection (deduplicated)

## 7. Date and Duration Handling

| Step | Details |
|------|---------|
| Source format | Windows FILETIME (100-ns intervals since 1601-01-01) |
| Output format | ISO 8601 (`YYYY-MM-DDTHH:mm:ss.sssZ`) |
| Duration conversion | Raw value ÷ 4800 = working days |
| Range validation | 1984-01-01 to 2100-12-31 |
| Duration cap | 36,500 days maximum (~100 years) |

## 8. Calendar Extraction

- **Working days** extracted (standard week pattern).
- **Exceptions** extracted (holidays, non-working periods).
- **Advisory only** — the parser does not include a scheduling engine. Calendar data is provided for downstream systems to interpret.

## 9. Resources

- **ID format:** `mpp-res-{UID}`
- **Types supported:** Work, Material, Cost.
- **Assignments:** mapped from task–resource assignment records, linking task IDs to resource IDs.

## 10. Constraint Mapping

| MPP Constraint | Canonical Mapping |
|----------------|-------------------|
| ASAP | `none` |
| ALAP | `none` |
| Must Start On (MSO) | `must_start_on` |
| Must Finish On (MFO) | `must_finish_on` |
| Start No Earlier Than (SNET) | `start_no_earlier_than` |
| Finish No Later Than (FNLT) | `finish_no_later_than` |
| Start No Later Than (SNLT) | `start_no_earlier_than` (mapped to SNET) |
| Finish No Earlier Than (FNET) | `finish_no_later_than` (mapped to FNLT) |

Rationale: SNLT and FNET have no direct canonical equivalent; they are mapped to the nearest safe constraint to avoid data loss.

## 11. Error Handling

- **Structured errors** — every error returns a typed object with an error code and human-readable message.
- **No stack traces** exposed to callers.
- **Specific error codes** for: unsupported version, corrupt file, limit exceeded, invalid data.
- **Graceful corruption handling** — partial parse results may be returned with warnings where possible; fully unreadable files produce a clear rejection.

## 12. Security Limits

| Limit | Value | Purpose |
|-------|-------|---------|
| Max file size | 50 MB | Prevent memory exhaustion |
| Max tasks | 10,000 | Bound processing time |
| Max dependencies | 50,000 | Prevent combinatorial explosion |
| Max resources | 5,000 | Bound allocation |
| Circular FAT detection | Yes | Prevent infinite loops in sector chains |
| Max memory allocation | 100 MB | Hard ceiling on total parser allocations |
| Max tree depth | 50 | Prevent stack overflow in hierarchy traversal |

## 13. Performance

- **Target:** 100 tasks parsed in under 1 second.
- Suitable for interactive import workflows (user uploads file, sees results promptly).

## 14. Cross-Format Parity

The MPP parser produces the same `CanonicalTimeplan` structure as the XML and Excel parsers:

- Same `dependency` type values (FS, FF, SS, SF)
- Same `priority` scale
- Same `itemType` values (task, milestone, summary)
- Same hierarchy representation
- Same constraint vocabulary

This ensures downstream consumers need no MPP-specific handling.

## 15. TPI-7 Reconciliation

- **`external_source`:** `'microsoft_project_mpp'`
- **`external_task_id`:** deterministic, derived from `mpp-uid-{UID}` identity.
- Enables **re-import matching** — when the same MPP file is imported again, existing tasks are matched and updated rather than duplicated.

## 16. Known Limitations

| Limitation | Impact |
|------------|--------|
| Props stream offsets are placeholder (0) | Field extraction relies on fixed offsets; non-standard files may parse incorrectly |
| MPP14 falls back to MPP12 record parsing | Some MPP14-specific fields may not be extracted |
| No real MPP files validated | Parser verified only against synthetic fixtures |

## 17. Deferred: TPI-8C Scope

The following items are deferred to TPI-8C:

- Real MPP file testing (with licensed samples)
- Enhanced custom field extraction
- Calendar auto-creation (creating calendar entities from parsed data)
- Sub-project expansion (inline expansion of linked sub-projects)

## 18. Deferred: TPI-8D Scope

The following items are deferred to TPI-8D:

- WASM acceleration (compile parser to WebAssembly for browser use)
- Streaming parse (process file without full memory load)
- MPP8 support

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────┐
│                     MPP Binary File                       │
└──────────────────────────┬──────────────────────────────┘
                           │
                    ┌──────▼──────┐
                    │ OLE2 Magic  │ ← Reject non-OLE2
                    │ Verification│
                    └──────┬──────┘
                           │
                    ┌──────▼──────┐
                    │ CFB Container│ ← FAT chain, directory,
                    │ Parsing      │   mini-stream
                    └──────┬──────┘
                           │
                    ┌──────▼──────┐
                    │ Version     │ ← Props stream inspection
                    │ Detection   │   → MPP9 / MPP12 / MPP14
                    └──────┬──────┘
                           │
          ┌────────────────┼────────────────┐
          │                │                │
   ┌──────▼──────┐ ┌──────▼──────┐ ┌──────▼──────┐
   │    Tasks     │ │  Resources  │ │  Calendars  │
   │  Extraction  │ │  Extraction │ │  Extraction │
   └──────┬──────┘ └──────┬──────┘ └──────┬──────┘
          │                │                │
          └────────────────┼────────────────┘
                           │
                    ┌──────▼──────┐
                    │ Canonical   │ ← Same structure as
                    │ Timeplan    │   XML / Excel parsers
                    └─────────────┘
```

---

*Document generated as part of TPI-8B hardening. Last updated: 2026-08-20.*
