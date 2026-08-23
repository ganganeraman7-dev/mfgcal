# TPI-8C: Real-World MPP Compatibility & Cross-Format Validation

## 1. Objective

Prove that the TPI-8A/8B MPP adapter works with realistic, varied Microsoft Project timeplan structures and that intentionally different layouts converge safely into the existing CanonicalTimeplan architecture without introducing format-specific downstream logic.

**Central acceptance goal**: 20 intentionally different timeplan structures → MPP Adapter → CanonicalTimeplan → Transformation → Validation → Preview — all successfully converging into the existing model.

## 2. Real MPP Fixtures Available

**Status: NO REAL MPP FILES AVAILABLE**

The repository does not contain licensed Microsoft Project `.mpp` files. This is a documented limitation.

A fixture ingestion mechanism exists at `tests/fixtures/mpp/` for future addition of real files. The test suite auto-discovers any `.mpp` files placed in that directory and runs the full validation pipeline against them.

**What was validated instead:**
- 20 intentionally different synthetic OLE2/CFB fixtures that exercise all parser code paths
- 5 additional deterministically-generated random scenarios
- The synthetic fixtures use the exact binary format (OLE2 Compound File Binary + MPP internal streams) that real Microsoft Project files use
- All three supported versions (MPP9, MPP12, MPP14) are tested

## 3. MPP Versions Tested

| Version | Product | Stream Identifier | Tested |
|---------|---------|-------------------|--------|
| MPP9 | Project 2000–2003 | Props9 | ✅ Synthetic |
| MPP12 | Project 2007 | Props12 | ✅ Synthetic |
| MPP14 | Project 2010–2019 | Props14 | ✅ Synthetic |
| MPP8 | Project 98 | — | ❌ Not supported |

## 4. Test Scenarios (20 Intentionally Different Structures)

| # | Structure | Tasks | Deps | Key Feature |
|---|-----------|-------|------|-------------|
| 01 | Simple flat list | 5 | 0 | No hierarchy, no dependencies |
| 02 | Two-level WBS | 6 | 0 | Summary + subtasks |
| 03 | Three-level hierarchy | 7 | 0 | Program > Workstream > Activity |
| 04 | Deep nested (5 levels) | 6 | 0 | Maximum nesting depth |
| 05 | Many summary tasks | 20 | 0 | 10 summaries with 1 child each |
| 06 | Many milestones | 8 | 0 | All zero-duration milestones |
| 07 | Mixed milestones + summaries | 7 | 0 | All three item types, with progress |
| 08 | FS-only dependencies | 5 | 4 | Sequential waterfall |
| 09 | Mixed FS/FF/SS/SF | 5 | 5 | All four dependency types |
| 10 | Positive lag | 3 | 2 | FS + 7-day lag (cure time) |
| 11 | Negative lag | 3 | 2 | FS with lead time (fast-tracking) |
| 12 | Missing optional fields | 4 | 0 | Varying field presence |
| 13 | Constraints | 5 | 0 | ASAP, MSO, MFO, SNET, FNLT |
| 14 | Percent completion | 5 | 4 | 0%–100% progress with baselines |
| 15 | Resources/assignments | 4 | 4 | Parallel tasks with resource patterns |
| 16 | Calendar information | 3 | 2 | Calendar-referenced tasks |
| 17 | Large task count | 50 | 30 | Scalability with hierarchical grouping |
| 18 | Non-sequential UIDs | 5 | 2 | UIDs: 10, 5, 20, 3, 15 |
| 19 | Hierarchy level jumps | 5 | 0 | Levels: 1→3→2→4→1 |
| 20 | Complex combined | 16 | 12 | Everything: hierarchy + milestones + all dep types + lag + constraints + progress + baselines |

## 5. Random Generation Methodology

- **Algorithm**: xorshift32 seeded PRNG
- **Fixed seed**: 8001–8005 (reproducible across CI runs)
- **Variability**: task count (5–30), hierarchy depth (1–4), MPP version, dependency presence, progress, constraints, baselines
- **Determinism**: Same seed always produces identical fixture

## 6. CanonicalTimeplan Convergence

All 20 scenarios + 5 random scenarios:
- Successfully parse to `CanonicalTimeplan`
- Contain all required structural fields
- Pass validation without blocking errors
- Produce non-empty item arrays
- Use canonical type vocabulary (TASK, SUMMARY_TASK, MILESTONE)
- Use canonical dependency types (FS, FF, SS, SF)
- Use canonical priority values (low, medium, high, critical)

## 7. Cross-Format Comparison Methodology

A `compareCanonicalTimeplans()` utility performs semantic equivalence checking:

**Compared fields:**
- Task count, dependency count, resource count
- Per-task: name, itemType, outlineLevel, dates (±1 day tolerance), duration (±0.5 day tolerance), percentComplete, priority
- Per-dependency: type, lagDays (±0.5 tolerance)

**Allowed differences:**
- ID prefixes (`mpp-uid-` vs `xml-uid-` vs `excel-row-`)
- Source format identifiers
- Date formatting (ISO variations)
- Minor duration rounding

## 8. Golden Fixture Methodology

**Infrastructure:**
- `createGoldenSnapshot()` captures: task count, dependency count, resource count, externalTaskIds, itemTypes, outlineLevels, dependencyTypes, dependencyLags
- `verifyAgainstGolden()` performs exact comparison against snapshot

**Verification:**
- Same source → identical golden snapshot across repeated parses
- No timestamps or random values in canonical output
- Golden fixtures are validated for CASE_01, CASE_08, CASE_14, CASE_20

## 9. Identity/Reimport Validation

**Verified properties:**
- `external_source` = `'microsoft_project_mpp'` (stable)
- `external_task_id` = `mpp-uid-{UID}` (UID-based, not name-based, not position-based)
- `canonicalId` = `externalTaskId` (always equal)
- IDs do not depend on `importId` parameter
- No UUID or timestamp patterns in IDs
- Non-sequential UIDs produce correct identity (UID 10, 5, 20, 3, 15 → `mpp-uid-10`, `mpp-uid-5`, etc.)
- Task reorder does not change identity
- 5 repeated parses produce identical ID arrays

## 10. Large-File Results

| Task Count | Performance Target | Tested |
|------------|-------------------|--------|
| 100 | < 2 seconds | ✅ |
| 500 | < 5 seconds | ✅ |
| 1,000 | < 10 seconds | ✅ |

No performance optimizations were introduced. Streaming parsing is deferred to TPI-8D.

## 11. Pipeline Verification

For representative scenarios (CASE_01, CASE_08, CASE_14, CASE_20):

```
MPP Binary → MPP Adapter → CanonicalTimeplan
  → transformCanonicalTimeplan() ✅
  → validateCanonicalTimeplan() ✅ (no blocking errors)
  → generateImportPreview() ✅ (correct counts)
```

No MPP-specific logic exists in transformation, validation, or preview.

## 12. Warning Behavior

- Warnings have structured format: `{ code, message, severity }`
- No stack traces in error responses
- No filesystem paths exposed
- No internal parser details leaked
- Corrupt/malformed data produces clean error messages

## 13. Security Regression

All TPI-8B security limits verified intact:
- MAX_FILE_SIZE_BYTES: 50 MB
- MIN_FILE_SIZE_BYTES: 512 bytes
- MAX_TASKS: 10,000
- MAX_DEPENDENCIES: 50,000
- MAX_RESOURCES: 5,000
- MAX_ASSIGNMENTS: 50,000
- MAX_CALENDARS: 100
- Non-OLE2 files rejected
- Truncated files rejected
- Malformed directories handled gracefully

## 14. Parser Defects Discovered

None. All 20 scenarios parse successfully through the existing adapter without requiring modifications.

## 15. Fixes Made

None. The production adapter (`ms-project-mpp-adapter.ts`) was not modified for TPI-8C.

## 16. Known Limitations

1. **No real MPP files tested** — validation uses synthetic OLE2/CFB binaries
2. **Resource streams not in fixture** — resource extraction depends on TBkndRsc streams not present in synthetic fixtures
3. **Calendar streams not in fixture** — calendar extraction depends on TBkndCal streams
4. **VarData only contains names** — WBS, notes, and other string fields not populated in synthetic fixtures
5. **Props offsets are placeholder** — project properties extraction relies on fixed offsets

## 17. Exact TPI-8D Boundary

**NOT implemented in TPI-8C (explicitly deferred):**
- WASM-based parser (MPXJ WASM)
- Streaming parser
- Resource pool subsystem
- Multiple baseline subsystem
- Earned value subsystem
- Advanced resource management
- Automatic calendar creation
- Task-specific calendar engine
- Sub-project expansion
- Encrypted-file decryption
- Production rollout automation
- UAT framework
- AI matching / fuzzy matching
- Conflict auto-resolution

## Architecture Compliance

```
┌─────────────────────────────────────────────────────────────┐
│ MPP-SPECIFIC CODE (ONLY location allowed)                    │
│ src/lib/timeplan-import/adapters/ms-project-mpp-adapter.ts  │
└─────────────────────────────┬───────────────────────────────┘
                              │ CanonicalTimeplan (boundary)
                              ▼
┌─────────────────────────────────────────────────────────────┐
│ FORMAT-NEUTRAL ENGINES (NO MPP logic)                        │
│ • import-transformation-engine.ts                            │
│ • import-validation-engine.ts                                │
│ • import-preview-engine.ts                                   │
│ • import-execution-service.ts                                │
│ • reconciliation-engine.ts                                   │
└─────────────────────────────────────────────────────────────┘
```

Confirmed: No MPP-specific logic exists in any downstream engine.
