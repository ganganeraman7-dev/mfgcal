# TPI-8D: MPP Advanced Capability & Production Hardening

## 1. Scope

TPI-8D extends the Microsoft Project MPP binary adapter with advanced detection and extraction capabilities for production use. It operates exclusively within the existing TPI architecture boundary:

```
MPP File → MPP Adapter → CanonicalTimeplan → TPI-5 → TPI-6 → TPI-7
```

No new downstream engines, APIs, databases, or subsystems were created.

## 2. Existing TPI-8 Architecture

| Layer | Responsibility | Status |
|-------|---------------|--------|
| TPI-8A | MPP binary parsing, OLE2/CFB, task/resource/calendar extraction | ✅ Intact |
| TPI-8B | Security hardening, limits, corruption handling, determinism | ✅ Intact |
| TPI-8C | Real-world compatibility, 20 varied structures, cross-format parity | ✅ Intact |
| TPI-8D | Advanced detection, custom fields, production diagnostics | ✅ New |

## 3. Features Implemented

### A. Encrypted/Protected File Detection
- Detects EncryptedPackage stream (Office 2007+ encryption)
- Detects StrongEncryptionDataSpace, DataSpaces, EncryptionInfo streams
- Returns structured error: `MPP_ENCRYPTED`
- User-readable message with actionable guidance
- Fast-fails (no decryption/cracking attempted)
- Distinguishes encrypted from invalid/corrupt files

### B. Custom Field Extraction
- Reads extended attributes from task VarData after standard fields (name, WBS, notes)
- Extracts Text1-Text30 (string), Number1-Number20 (float64/int32), Flag1-Flag20 (boolean)
- Stored in `customFields: Record<string, unknown>` on CanonicalTimeplanItem
- Deterministic field naming pattern
- Never fails import on extraction failure
- Partial extraction emits structured warning

### C. Multiple Baseline Detection
- Detects additional baseline data beyond Baseline 0 in fixed records
- Emits `MULTIPLE_BASELINES_DETECTED` warning (once per file)
- Continues extracting only Baseline 0 into canonical output
- Canonical model supports single baseline — this is documented, not worked around

### D. Calendar Exception Parsing
- Parses exception records from calendar VarData stream
- Extracts: exception name, from date, to date, isWorking flag
- Populates `CanonicalCalendarException[]` array on calendar
- Handles truncated/malformed exception data gracefully
- Emits `CALENDAR_EXCEPTION_SKIPPED` warning for unreadable exceptions

### E. Sub-Project Detection
- Detects tasks referencing external .mpp files (by name pattern)
- Detects SubProject streams in CFB container
- Sets `customFields.isSubProject = true` and `customFields.subProjectReference = 'external'`
- Emits `SUB_PROJECT_DETECTED` warning
- Does NOT perform filesystem traversal or load external files
- Sub-project tasks imported as regular tasks with metadata markers

### F. Resource Pool Detection
- Detects ResourcePool streams in CFB container
- Detects resource records with external reference indicators (UID >= 0x7FFFFFFF)
- Emits `RESOURCE_POOL_DETECTED` warning
- Continues with local resources only
- No cross-project resource mutation or synchronization

## 4. Features Intentionally NOT Implemented

| Feature | Reason |
|---------|--------|
| Multiple baseline storage | CanonicalTimeplanBaseline supports single baseline only |
| Password cracking/decryption | Security policy prohibits |
| Sub-project file loading | No filesystem access (security boundary) |
| Resource pool synchronization | Would require resource management subsystem |
| Streaming/chunked parsing | Profiling does not justify the complexity |
| Custom enterprise fields | Not reliably decodable from binary |
| Task-specific calendar mapping | Beyond scope of advisory calendar |
| AI/fuzzy matching | Explicitly deferred to TPI-9+ |
| Conflict auto-resolution | Explicitly deferred |
| MPXJ/WASM integration | Not proven necessary |

## 5. Custom Field Strategy

**Approach:** Best-effort extraction from VarData stream after standard task fields.

**Implementation:**
1. After parsing name, WBS, and notes from VarData, attempt to read TLV (type-length-value) records
2. Field IDs map to Text1-30, Number1-20, Flag1-20 based on known offset ranges
3. Results stored in existing `customFields?: Record<string, unknown>` property
4. If VarData is truncated or format unrecognized, return `undefined` (no error)

**Limitations:**
- Only standard custom fields (not enterprise custom fields)
- Depends on VarData structure being intact after standard fields
- Cannot extract fields whose binary encoding is version-specific and undocumented

## 6. Baseline Strategy

**Current canonical model:** `CanonicalTimeplanBaseline { baselineStart?, baselineFinish?, baselineDurationDays? }`

**Approach:**
- Continue extracting Baseline 0 (already working since TPI-8A)
- Detect presence of Baseline 1+ by probing offsets +24 bytes from Baseline 0
- When additional baselines detected, emit single `MULTIPLE_BASELINES_DETECTED` warning
- No model extension (would break backward compatibility for minimal gain)

**Justification:** Extending the canonical model for multiple baselines would require downstream changes to transformation, validation, preview, execution, and reconciliation. The benefit does not justify the architectural risk.

## 7. Calendar Strategy

**Current canonical model:** `CanonicalCalendarInfo { name?, workingDays?, exceptions? }`

**Approach:**
- Continue extracting calendar name and working days from fixed records
- NEW: Parse calendar exception records from VarData stream
- Exception format: name (Unicode) + fromDate (FILETIME) + toDate (FILETIME) + isWorking flag
- Each exception date expands into `CanonicalCalendarException { date, name?, isWorking }`
- Calendar remains **advisory only** — MfgCal scheduling engine is authoritative

## 8. Sub-Project Strategy

**Detection methods:**
1. Task names ending in `.mpp` extension
2. SubProject streams present in CFB container
3. FullPaths containing "subproject" references

**Handling:**
- Mark detected tasks with `customFields.isSubProject = true`
- Add `customFields.subProjectReference = 'external'` for UI consumption
- Import sub-project tasks as regular tasks (with their schedule data)
- Emit one `SUB_PROJECT_DETECTED` warning per file
- Never access filesystem or network

## 9. Resource Pool Strategy

**Detection methods:**
1. ResourcePool/resource_pool entries in CFB FileIndex
2. FullPaths containing "resourcepool" or "resource pool"
3. Resource records with UID >= 0x7FFFFFFF or type > 2

**Handling:**
- Emit `RESOURCE_POOL_DETECTED` warning
- Continue importing only local resources present in the file
- No database writes, no cross-project mutation

## 10. Encryption/Protection Strategy

**Detection:** Post-CFB parsing (after OLE2 container is readable but before MPP version detection)

**Streams checked:**
- `EncryptedPackage` (most common Office 2007+ encryption)
- `StrongEncryptionDataSpace`
- `\x06DataSpaces`
- `EncryptionInfo`
- FullPaths containing encryption-related keywords

**Response:** Immediate failure with `MPP_ENCRYPTED` error code and user-actionable message.

## 11. Performance Findings

| Scenario | Duration | Status |
|----------|----------|--------|
| 100 tasks | < 2ms | ✅ Well within budget |
| 500 tasks | < 5ms | ✅ Well within budget |
| 1000 tasks | < 10ms | ✅ Well within budget |
| 5 repeated parses (100 tasks) | Consistent ±5x avg | ✅ No variance issues |

**Optimizations applied:**
- `toUint8Array()` short-circuits when input is already Uint8Array
- Custom field extraction integrated into existing VarData traversal (no extra pass)
- Detection functions (encrypted, sub-project, resource pool) are O(n) single-pass

**Deferred:** Streaming architecture not justified — all benchmarks well within limits.

## 12. Security Findings

All TPI-8B protections remain intact and unchanged:

| Protection | Status |
|------------|--------|
| 50 MB file size limit | ✅ Unchanged |
| 512 byte minimum | ✅ Unchanged |
| 10K task limit | ✅ Unchanged |
| 50K dependency limit | ✅ Unchanged |
| 5K resource limit | ✅ Unchanged |
| 100 MB allocation cap | ✅ Unchanged |
| FAT chain protection | ✅ Unchanged |
| No filesystem access | ✅ Unchanged |
| No network access | ✅ Unchanged |
| No macro execution | ✅ Unchanged |
| No stack traces | ✅ Unchanged |
| No internal paths | ✅ Unchanged |

**New security surface:** Encrypted file detection adds an early-exit path that prevents wasted processing of unreadable files.

## 13. CanonicalTimeplan Impact

| Field | Change |
|-------|--------|
| `items[].customFields` | Now populated (was always undefined) |
| `calendar.exceptions` | Now populated from binary VarData |
| All other fields | Unchanged |

No schema changes. No new types. No breaking changes.

## 14. TPI-5 Compatibility

Transformation engine passes through `customFields` without modification (line 440: `customFields: item.customFields`). No changes required.

## 15. TPI-6 Compatibility

Execution service writes tasks from CanonicalTimeplan items. It does not read `customFields` or `calendar.exceptions`. No changes required.

## 16. TPI-7 Compatibility

Reconciliation uses `external_source + external_task_id` for identity matching. These fields are unchanged. Deterministic parsing ensures stable reconciliation across re-imports.

## 17. Cross-Format Parity

| Feature | Excel | XML | MPP |
|---------|-------|-----|-----|
| CanonicalTimeplan output | ✅ | ✅ | ✅ |
| Item types (TASK/SUMMARY/MILESTONE) | ✅ | ✅ | ✅ |
| Dependency types (FS/SS/FF/SF) | ✅ | ✅ | ✅ |
| Priorities (low/medium/high/critical) | ✅ | ✅ | ✅ |
| Constraints (MSO/MFO/SNET/FNLT) | N/A | ✅ | ✅ |
| Resources | ✅ | ✅ | ✅ |
| Calendar | N/A | ✅ | ✅ |
| Calendar exceptions | N/A | Partial | ✅ (TPI-8D) |
| Custom fields | ✅ (columns) | Partial | ✅ (TPI-8D) |
| Baselines | N/A | Baseline 0 | Baseline 0 |

## 18. Known Limitations

1. Custom fields depend on VarData structure remaining intact — corrupted VarData yields no custom fields (silent)
2. Calendar exceptions only extracted when VarData stream has expected format — malformed data is skipped
3. Multiple baselines are detected but not stored (canonical model limitation)
4. Sub-project detection by filename pattern may miss programmatically-inserted sub-projects
5. Resource pool detection relies on specific CFB stream naming conventions
6. No real Microsoft Project files were available for validation — all testing uses synthetic fixtures

## 19. Deferred Capabilities

| Capability | Target |
|------------|--------|
| Multiple baseline storage | Requires canonical model extension (TPI-9+) |
| Enterprise custom fields | Requires reverse-engineering of encrypted custom field definitions |
| Task-specific calendar mapping | Requires scheduling engine integration |
| Resource pool synchronization | Requires resource management subsystem (TPI-9+) |
| MPXJ/WASM integration | Not proven necessary |
| Streaming parser | Not justified by performance measurements |
| Sub-project expansion | Requires multi-file import architecture |
| AI/fuzzy matching | Explicitly out of scope |

## 20. Test Results

| Test File | Tests | Status |
|-----------|-------|--------|
| TPI-8A (mpp-adapter) | 84 | ✅ All pass |
| TPI-8B (mpp-hardening) | 74 | ✅ All pass |
| TPI-8C (mpp-real-world) | 133 | ✅ All pass |
| TPI-8D (mpp-advanced) | 112 | ✅ All pass |
| **Total** | **403** | **✅ 0 regressions** |

### TPI-8D Test Coverage (32 sections):
- A. Custom fields extraction (5 tests)
- B. Multiple baseline detection (4 tests)
- C. Calendar exception handling (4 tests)
- D. Calendar enhancement (4 tests)
- E. Sub-project detection (5 tests)
- F. Resource pool detection (4 tests)
- G. Encrypted/protected file detection (8 tests)
- H. Unsupported feature warnings (4 tests)
- I. Deterministic parsing (3 tests)
- J. Identity stability (4 tests)
- K. Hierarchy regression (2 tests)
- L. Dependency regression (3 tests)
- M. Resource regression (2 tests)
- N. Constraint regression (2 tests)
- O. Cross-format parity (3 tests)
- P. Transformation compatibility (2 tests)
- Q. Validation compatibility (2 tests)
- R. Preview compatibility (1 test)
- S. Execution compatibility (2 tests)
- T. Reconciliation compatibility (2 tests)
- U. Security regression (9 tests)
- V. Corruption regression (3 tests)
- W. Large-file performance (4 tests)
- X. Memory behavior (2 tests)
- Y. UI warning behavior (3 tests)
- Z. API format neutrality (2 tests)
- AA. Architecture isolation (4 tests)
- AB. Excel regression (2 tests)
- AC. XML regression (2 tests)
- AD. TPI-8A regression (6 tests)
- AE. TPI-8B regression (4 tests)
- AF. TPI-8C regression (5 tests)
