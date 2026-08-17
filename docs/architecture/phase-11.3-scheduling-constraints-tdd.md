# Phase 11.3 — Scheduling Constraints & Baseline Architecture: Technical Design Document

**Status:** Architecture / TDD Only — Implementation NOT Started  
**Date:** 2026-08-10  
**Author:** Raman Gangane  
**Phase:** 11.3 — Scheduling Constraints & Baseline  
**Prerequisites:** Phase 11.1 (FROZEN), Phase 11.2 (FROZEN), Phase 10.8 (FROZEN), Phase 9 (FROZEN)

---

## 1. Problem Statement

Phase 11.2 established that user-entered dates during activity creation are **NOT permanent scheduling constraints**. The `exclude_task_ids` mechanism preserves dates only during the immediate create/edit recalculation cycle. Any subsequent recalculation will overwrite those dates according to CPM rules.

This creates a gap in the manufacturing project management workflow:

1. **Project Engineers** cannot lock activity dates that must be honored regardless of dependency changes
2. **Procurement activities** with confirmed vendor delivery dates get moved by CPM recalculation
3. There is no way to distinguish "engine calculated this date" from "user committed to this date"
4. No baseline exists to compare "what we planned" vs "where we are now"
5. Constraint violations (impossible schedules) are not detected or reported

**Current ambiguity:** The Add Activity form's Start Date / Finish Date fields have no defined semantic meaning — they could be constraints, proposals, or engine inputs.

---

## 2. Goals

1. Define canonical semantics for every date field in the system
2. Introduce a scheduling constraint model that allows users to lock dates
3. Define how the CPM engine respects constraints during forward/backward passes
4. Detect and report infeasible schedules (constraint violations)
5. Introduce baseline architecture for plan-vs-actual comparison
6. Maintain backward compatibility with all frozen phases
7. Preserve scheduling engine performance characteristics
8. Respect existing RBAC and authorization boundaries

---

## 3. Non-Goals

1. ❌ Resource leveling or capacity planning
2. ❌ Multi-calendar per-task scheduling
3. ❌ What-if scenario analysis UI
4. ❌ Earned value management calculations
5. ❌ Multiple concurrent baselines (v1 supports single baseline)
6. ❌ Constraint inheritance from templates
7. ❌ Automatic constraint suggestion
8. ❌ Modifying Phase 9 status machine
9. ❌ Modifying Phase 10.8 notification logic
10. ❌ Modifying Phase 11.1 CPM engine internals (extend, not modify)
11. ❌ Modifying Phase 11.2 scheduling triggers

---

## 4. Existing Architecture

### Date Fields (Current Schema — project_tasks)

| Field | Type | Set By | Semantics |
|-------|------|--------|-----------|
| `planned_start` | TEXT | Scheduling Engine | CPM-calculated earliest start |
| `planned_finish` | TEXT | Scheduling Engine | CPM-calculated earliest finish |
| `actual_start` | TEXT | Execution Service | When work actually began |
| `actual_finish` | TEXT | Execution Service | When work actually completed |
| `estimated_duration_days` | INTEGER | Template/Manual | Working days for the activity |
| `is_critical` | INTEGER | Scheduling Engine | On critical path (float=0) |
| `total_float` | INTEGER | Scheduling Engine | Days of slack |
| `free_float` | INTEGER | Scheduling Engine | Days before affecting successor |
| `early_start_offset` | INTEGER | Scheduling Engine | Working-day offset from project start |
| `early_finish_offset` | INTEGER | Scheduling Engine | Working-day offset from project start |
| `late_start_offset` | INTEGER | Scheduling Engine | Backward pass offset |
| `late_finish_offset` | INTEGER | Scheduling Engine | Backward pass offset |

### Date Fields (Current Schema — projects)

| Field | Type | Set By | Semantics |
|-------|------|--------|-----------|
| `planned_start_date` | TEXT | Scheduling Engine | Min of all task starts |
| `planned_end_date` | TEXT | Scheduling Engine | Max of all task finishes |
| `deadline` | TEXT | User (manual) | Target completion — never moved by engine |
| `schedule_version` | INTEGER | Scheduling Engine | Incremented on recalc |

### Current exclude_task_ids Behavior

Used in exactly 2 places:
1. `editActivitySchedule()` — always excludes the edited task
2. `createManualActivity()` — excludes only when user provides dates

**Critical limitation:** This is a one-shot mechanism. The next recalculation triggered by ANY other event will overwrite the previously-protected dates.

### CPM Engine Behavior (Phase 11.1 — FROZEN)

- Forward pass: ES = max(predecessor constraints)
- Backward pass: LF = min(successor constraints) or project_duration
- All 4 dependency types: FS, SS, FF, SF with lag/lead
- Float = LS - ES; Critical = (float === 0)
- Pure function: same inputs → same outputs

---

## 5. Date Semantics (Resolved)

### Canonical Field Meanings (Post Phase 11.3)

| Field | Canonical Meaning | Set By | Overwritten By Engine? |
|-------|------------------|--------|----------------------|
| `planned_start` | Engine-calculated earliest start date | Scheduling Engine | **YES** — always |
| `planned_finish` | Engine-calculated earliest finish date | Scheduling Engine | **YES** — always |
| `actual_start` | Execution fact: when work began | Execution Service | **NEVER** |
| `actual_finish` | Execution fact: when work completed | Execution Service | **NEVER** |
| `constraint_date` | User-declared scheduling constraint date | User (PM/PE) | **NEVER** by engine |
| `constraint_type` | Type of constraint applied | User (PM/PE) | **NEVER** by engine |
| `baseline_start` | Approved plan start date (snapshot) | Baseline operation | **NEVER** by engine |
| `baseline_finish` | Approved plan finish date (snapshot) | Baseline operation | **NEVER** by engine |
| `deadline` (project) | Project target completion | User (PM/PE/Admin) | **NEVER** by engine |

### Resolution of Add Activity Form Ambiguity

**Decision:** Start Date and Finish Date in the Add Activity form are **initial schedule proposals** (Option B).

Behavior:
- If the user enters dates, they are stored in `planned_start`/`planned_finish` and protected during the creation recalculation via `exclude_task_ids` (existing behavior)
- They are **NOT** automatically converted to constraints
- The user must explicitly set a constraint via a separate action ("Lock Date" / "Set Constraint")
- This preserves backward compatibility with Phase 11.2

### Why NOT auto-constraint on date entry?

Manufacturing workflow reality:
- BD creates activities with estimated dates from customer discussions
- These are tentative; the PM/PE adjusts them during planning
- Only after schedule review does the PM/PE commit to fixed dates
- Auto-constraining would create rigid schedules that resist legitimate CPM optimization

---

## 6. Constraint Model

### Supported Constraint Types

| Constraint Type | Code | Meaning | Minimum Feature Set? |
|----------------|------|---------|---------------------|
| No Constraint | `none` | Engine calculates freely | ✅ (default) |
| Must Start On | `MSO` | ES = constraint_date, LS = constraint_date | ✅ |
| Must Finish On | `MFO` | EF = constraint_date, LF = constraint_date | ✅ |
| Start No Earlier Than | `SNET` | ES ≥ constraint_date | ✅ |
| Start No Later Than | `SNLT` | LS ≤ constraint_date | ❌ Phase 11.4+ |
| Finish No Earlier Than | `FNET` | EF ≥ constraint_date | ❌ Phase 11.4+ |
| Finish No Later Than | `FNLT` | LF ≤ constraint_date | ✅ |

### Minimum Useful Manufacturing Feature Set (Phase 11.3)

1. **`none`** — Default. Activity scheduled purely by CPM.
2. **`MSO` (Must Start On)** — Vendor delivery date, external milestone, customer-specified date.
3. **`MFO` (Must Finish On)** — Hard deadline for a specific activity.
4. **`SNET` (Start No Earlier Than)** — "Don't start this before material arrives" — soft lower bound.
5. **`FNLT` (Finish No Later Than)** — "Must be done by this date" — soft upper bound.

**Rationale:** These 4 active constraint types cover 95%+ of manufacturing scheduling needs. SNLT and FNET are rarely needed and can be added later without schema changes.

### Schedule Mode

Each activity operates in one of two modes:

| Mode | Behavior |
|------|----------|
| `auto` | Engine calculates dates freely (respects constraints if set) |
| `manual` | User controls dates; engine does NOT overwrite them but DOES read them |

**Default:** `auto`

**Manual mode — precise semantics:**

1. **Date ownership:** The activity's `planned_start` and `planned_finish` are set by the user, not the engine.
2. **Persistence behavior:** Recalculation skips the UPDATE statement for this task's date columns (permanent exclude).
3. **Dependency graph participation:** The manual task remains FULLY in the dependency graph. Its fixed ES/EF values are used by successor forward-pass calculations. Its fixed LS/LF values are used by predecessor backward-pass calculations.
4. **Float:** Total float = 0 for manual tasks (LS = ES, LF = EF, since dates are locked by definition).
5. **Critical path:** Manual tasks are always critical (float = 0).
6. **Successors:** A successor of a manual task calculates ES from the manual task's fixed EF + lag, exactly as if the engine had calculated those dates.
7. **Predecessors:** A predecessor's backward-pass LF is constrained by the manual task's fixed LS - lag, exactly as normal.

**Mode transitions:**

| Transition | Effect |
|------------|--------|
| `auto → manual` | Current `planned_start` and `planned_finish` become the fixed manual dates. No recalculation needed (dates don't change). |
| `manual → auto` | Task is no longer excluded. Triggers full CPM recalculation. Engine may move the task's dates. If a `constraint_type` was set while in manual mode, the constraint now becomes active in CPM. |

**Manual mode + constraint_type interaction:**
- A task can be `manual` AND have `constraint_type != 'none'` simultaneously.
- While in manual mode, the constraint_type is **stored but inert** (manual mode bypasses constraint logic entirely).
- When switched back to auto, the constraint_type becomes active.

---

## 7. Constraint Types — Detailed CPM Behavior

### 7.1 No Constraint (`none`)

- Forward pass: ES = max(all predecessor forward constraints)
- Backward pass: LF = min(all successor backward constraints) or project_duration
- Float = LS - ES
- Critical = (float === 0)
- No change from Phase 11.1 behavior.

### 7.2 Must Start On (`MSO`)

**Conflict Precedence: DEPENDENCY WINS over constraint.**

Dependencies represent physical reality (you cannot assemble before fabrication). Constraints represent user desires. When they conflict, the schedule respects physics and reports the constraint violation.

**Forward pass:**
- ES = max(es_from_deps, constraint_date_offset)
- If es_from_deps > constraint_date_offset → **CONFLICT** flagged (constraint cannot be met)
  - planned_start uses es_from_deps (dependency honored)
  - constraint_date remains stored as the user's request
  - constraint_conflict_status = 'conflict'
- If es_from_deps <= constraint_date_offset → ES = constraint_date_offset (constraint satisfied normally)
- EF = ES + duration

**Backward pass:**
- If constraint satisfied: LS = constraint_date_offset, LF = LS + duration
- If constraint in conflict: LS/LF from normal backward pass (constraint is informational only)

**Float:**
- If constraint satisfied: Total float = 0 (MSO tasks are critical by definition when constraint is active)
- If constraint in conflict: Float calculated normally from the dependency-driven dates

**Critical path:** Critical when constraint is satisfied (float=0). May or may not be critical when in conflict (depends on network).

**Infeasible detection:** es_from_deps > constraint_date_offset → conflict flag set with violation_days.

**Concrete example (conflict):**
```
Project start: 2026-09-01 (Monday)
Task A: duration=10, no constraint → ES=0, EF=10 (Sep 01 → Sep 12)
Task B: duration=5, MSO=day 8, FS dependency on A
  - es_from_deps = A.EF + 0 = 10
  - constraint_date_offset = 8
  - ES = max(10, 8) = 10 (DEPENDENCY WINS)
  - EF = 10 + 5 = 15
  - CONFLICT: constraint says 8, schedule says 10. Violation = 2 days.
  - planned_start = day 10. constraint_date = day 8. conflict_status = 'conflict'.
```

**Concrete example (satisfied):**
```
Task A: duration=3, no constraint → ES=0, EF=3
Task B: duration=5, MSO=day 10, FS dependency on A
  - es_from_deps = 3
  - constraint_date_offset = 10
  - ES = max(3, 10) = 10 (constraint wins — it's later)
  - No conflict. Constraint satisfied.
```

### 7.3 Must Finish On (`MFO`)

**Conflict Precedence: DEPENDENCY WINS over constraint.**

**Forward pass:**
- desired_ES = constraint_date_offset - duration
- ES = max(es_from_deps, desired_ES)
- EF = ES + duration
- If EF > constraint_date_offset → **CONFLICT** flagged (dependency forces later finish)
  - planned_finish uses the dependency-driven EF (dependency honored)
  - constraint_date remains stored as the user's request
  - constraint_conflict_status = 'conflict'
- If EF <= constraint_date_offset → EF = constraint_date_offset, ES = EF - duration (constraint satisfied; task pushed to finish exactly on constraint date)

**Backward pass:**
- If constraint satisfied: LF = constraint_date_offset (locked), LS = LF - duration
- If constraint in conflict: LF/LS from normal backward pass

**Float:** 
- If constraint satisfied: Total float = 0 (always critical)
- If constraint in conflict: Float calculated normally from dependency-driven dates

**Critical path:** Critical when satisfied. Network-dependent when in conflict.

**Infeasible detection:** EF (from dependency-driven forward pass) > constraint_date_offset → conflict.

**Concrete example (conflict):**
```
Project start: 2026-09-01 (Monday)
Task A: duration=15, no constraint → ES=0, EF=15
Task B: duration=5, MFO=day 18, FS dependency on A
  - es_from_deps = 15
  - desired_ES = 18 - 5 = 13
  - ES = max(15, 13) = 15 (dependency wins)
  - EF = 15 + 5 = 20
  - CONFLICT: MFO says finish by day 18, but schedule says day 20. Violation = 2 days.
```

**Concrete example (satisfied):**
```
Task A: duration=5, no constraint → ES=0, EF=5
Task B: duration=3, MFO=day 15, FS dependency on A
  - es_from_deps = 5
  - desired_ES = 15 - 3 = 12
  - ES = max(5, 12) = 12 (constraint pushes start later to hit finish exactly)
  - EF = 12 + 3 = 15 = constraint_date. Constraint satisfied.
```

### 7.4 Start No Earlier Than (`SNET`)

**Forward pass:**
- ES = max(predecessor_constraint, constraint_date_offset)
- This is a one-sided constraint — it RAISES the floor but doesn't cap the ceiling
- EF = ES + duration

**Backward pass:**
- Normal backward pass (no modification)
- LF = min(successor backward constraints)

**Float:** Normal calculation. May have positive float.

**Critical path:** Determined by normal float = 0 rule.

**Infeasible detection:** SNET cannot create infeasibility on its own (it only raises ES).

**Concrete example:**
```
Project start: 2026-09-01 (Monday)
Task A: duration=3, no constraint → ES=0, EF=3 (Sep 01 → Sep 03)
Task B: duration=5, SNET=day 10 (Sep 12), FS dependency on A
  - Predecessor says: B.ES >= A.EF + 0 = 3
  - SNET says: B.ES >= 10
  - Result: B.ES = max(3, 10) = 10. No conflict. SNET raised the floor.
  - B.EF = 10 + 5 = 15
```

### 7.5 Finish No Later Than (`FNLT`)

**Forward pass:**
- Normal forward pass (ES from predecessors)
- EF = ES + duration

**Backward pass:**
- LF = min(successor_backward_constraint, constraint_date_offset)
- LS = LF - duration

**Float:** May be negative if EF > constraint_date → **CONFLICT**.

**Critical path:** If float ≤ 0, activity is critical.

**Infeasible detection:** If EF (from forward pass) > constraint_date_offset → conflict. Negative float signals infeasibility.

**Concrete example:**
```
Project start: 2026-09-01 (Monday), Project duration = 20 days
Task A: duration=12, no constraint → ES=0, EF=12 (Sep 01 → Sep 16)
Task B: duration=5, FNLT=day 15 (Sep 19), FS dependency on A
  Forward pass: B.ES = 12, B.EF = 17
  Backward pass: B.LF = min(20, 15) = 15. B.LS = 15 - 5 = 10.
  Float = LS - ES = 10 - 12 = -2 (NEGATIVE → CONFLICT)
  FNLT violated: EF=17 > FNLT=15, violation = 2 days
```

### 7.6 Dependency Interaction with Constraints

**Key Principle: Dependencies ALWAYS win over constraints in the schedule.**

When a constraint and dependency agree (constraint is later than dependency requires), the constraint effectively acts like an additional predecessor — raising ES. When they conflict (dependency requires later than constraint), the dependency-driven date is used and a conflict is flagged.

| Scenario | Schedule Behavior | Conflict? |
|----------|-------------------|-----------|
| FS dep says ES=5, MSO=10 | ES=10 (constraint wins, both agree) | No |
| FS dep says ES=20, MSO=10 | ES=20 (dependency wins) | Yes: violation=10 days |
| FS dep says ES=5, SNET=10 | ES=10 (constraint raises floor) | No (SNET never conflicts) |
| FS dep says ES=20, SNET=10 | ES=20 (dependency already higher) | No |
| FS dep says ES=5, MFO=20 | ES=max(5, 20-dur) (constraint pushes) | No (if EF <= 20) |
| FS dep says ES=18, MFO=20 (dur=5) | ES=18, EF=23 > 20 | Yes: violation=3 days |
| FS dep says ES=5, FNLT=20 | ES=5, EF=5+dur (normal) | No (if EF <= 20) |
| FS dep says ES=18, FNLT=20 (dur=5) | ES=18, EF=23 > 20 | Yes: violation=3 days |

**Successor of constrained predecessor:** When a predecessor has an MSO constraint that is satisfied, the successor uses the predecessor's constrained EF as its dependency input — same as any other predecessor.

### 7.7 Lag/Lead with Constraints

Lag and lead operate on the dependency edge. The constraint comparison uses the same dependency-driven value:

```
es_from_deps = max(all predecessor forward constraints including lag/lead)
effective_ES = max(es_from_deps, constraint_date_offset)  // if MSO or SNET
// If es_from_deps > constraint_date_offset → conflict flagged
```

---

## 8. CPM Integration Model

### Engine Extension Strategy

The existing `forwardSchedule()` function will be extended (not replaced) to accept constraint data:

```typescript
interface ConstrainedScheduleTaskInput extends ScheduleTaskInput {
  constraint_type: 'none' | 'MSO' | 'MFO' | 'SNET' | 'FNLT';
  constraint_date_offset?: number;  // Working-day offset from project start
  schedule_mode: 'auto' | 'manual';
}
```

### Modified Forward Pass (Pseudocode)

```
for each task in topological_order:
  if task.schedule_mode === 'manual':
    // Manual mode: use the persisted manual dates as fixed CPM values.
    // These dates are NOT recalculated, but ARE visible to successors.
    // Manual mode intentionally allows dependency violation (user takes responsibility).
    node.early_start = task.manual_start_offset
    node.early_finish = task.manual_finish_offset
    // Successors will use node.early_finish + lag for FS dependencies,
    // node.early_start + lag for SS dependencies, etc. — exactly like auto tasks.
  else:
    // Normal CPM: ES from predecessors
    es_from_deps = max(all predecessor forward constraints)
    
    // Apply constraint (DEPENDENCY ALWAYS WINS when conflict exists)
    if task.constraint_type === 'MSO':
      node.early_start = max(es_from_deps, task.constraint_date_offset)
      if es_from_deps > task.constraint_date_offset:
        mark_conflict(task.id, 'MSO_violated', es_from_deps - task.constraint_date_offset)
    elif task.constraint_type === 'SNET':
      node.early_start = max(es_from_deps, task.constraint_date_offset)
      // SNET can never conflict (same direction as dependencies)
    elif task.constraint_type === 'MFO':
      desired_ES = task.constraint_date_offset - task.duration
      node.early_start = max(es_from_deps, desired_ES)
      node.early_finish = node.early_start + task.duration
      if node.early_finish > task.constraint_date_offset:
        mark_conflict(task.id, 'MFO_violated', node.early_finish - task.constraint_date_offset)
    else:
      node.early_start = es_from_deps
    
    node.early_finish = node.early_start + task.duration
    
    // FNLT conflict detection (does not modify forward pass dates)
    if task.constraint_type === 'FNLT':
      if node.early_finish > task.constraint_date_offset:
        mark_conflict(task.id, 'FNLT_violated', node.early_finish - task.constraint_date_offset)
```
```

### Modified Backward Pass (Pseudocode)

```
for each task in reverse_topological_order:
  if task.schedule_mode === 'manual':
    // Manual mode: dates are locked. Float = 0 by definition.
    // Predecessors see this task's fixed LS for backward constraints.
    node.late_start = node.early_start
    node.late_finish = node.early_finish
    node.total_float = 0
    node.is_critical = true
  else:
    lf_from_succs = min(all successor backward constraints)
    
    if task.constraint_type === 'MSO' AND constraint_satisfied:
      // Constraint met: lock backward pass dates
      node.late_start = task.constraint_date_offset
      node.late_finish = task.constraint_date_offset + task.duration
    elif task.constraint_type === 'MFO' AND constraint_satisfied:
      node.late_finish = task.constraint_date_offset
      node.late_start = node.late_finish - task.duration
    elif task.constraint_type === 'FNLT':
      node.late_finish = min(lf_from_succs, task.constraint_date_offset)
      node.late_start = node.late_finish - task.duration
    else:
      // No constraint, or constraint in conflict (use normal backward pass)
      node.late_finish = lf_from_succs
      node.late_start = node.late_finish - task.duration
    
    node.total_float = node.late_start - node.early_start
    node.is_critical = (node.total_float <= 0)
```

### Performance Impact

- Constraint data loaded in bulk with tasks (no additional queries)
- Constraint resolution is O(1) per task (single comparison)
- No new database queries during CPM calculation
- Calendar context caching (Phase 11.2) unchanged
- Total performance impact: negligible (~1 comparison per task per pass)


---

## 9. Dependency Interaction

### Scenario Matrix

| Scenario | Behavior |
|----------|----------|
| User fixed-start conflicts with predecessor finish | **Conflict detected.** MSO date is honored but predecessor chain flags violation. |
| User fixed-finish conflicts with successor start | **Conflict detected.** Successor may get negative float. |
| Constrained activity causes downstream to miss deadline | Schedule health changes to `at_risk` or `critical`. Conflict recorded. |
| Constraint removed from activity | Next recalculation treats activity as `none`. CPM calculates freely. |
| Dependency added after constraint exists | Constraint remains. New dependency evaluated against constraint. Conflict possible. |
| Dependency deleted after constraint exists | Constraint remains. Recalculation may resolve previous conflicts. |
| Predecessor of MSO task completes late | Conflict remains until user acknowledges or adjusts constraint. |
| Successor of MSO task has its own MSO | Both constraints honored. Gap or overlap accepted. |

### Dependency + Constraint Conflict Resolution Rules

1. **Constraints NEVER automatically adjust** — they represent user commitments
2. **Conflicts are REPORTED, not resolved** — the system informs, user decides
3. **CPM still calculates** — even with conflicts, the engine produces dates
4. **Conflict flag is per-task** — stored alongside constraint data
5. **Removing a constraint clears its conflict** — next recalculation re-evaluates
6. **Constraint set/change/removal triggers recalculation** — same as any scheduling mutation
7. **Manual→auto transition triggers recalculation** — task re-enters CPM calculation
8. **Constraint while manual is stored but inert** — becomes active on mode switch to auto

---

## 10. Calendar Interaction

### Constraint Date + Calendar Rules

| Scenario | Behavior |
|----------|----------|
| MSO date falls on weekend | **Constraint honored as-is.** The constraint_date is stored as the exact date the user specified. If it's a non-working day, the engine snaps to the next working day and reports a warning. |
| MSO date falls on holiday | Same as weekend — snap to next working day with warning. |
| SNET date falls on non-working day | Snap to next working day (forward direction). |
| FNLT date falls on non-working day | Snap to previous working day (backward direction). |
| Calendar exception added after constraint set | Next recalculation re-evaluates. If constraint_date is now non-working, snap + warn. |
| Lag crosses calendar exception | Lag is in working days — exceptions already handled by calendar engine. |
| Milestone with MSO | Milestone ES = EF = constraint_date (snapped to working day). |

### Constraint Date Offset Calculation

Constraint dates are stored as calendar dates (YYYY-MM-DD) in the database. During scheduling, they are converted to working-day offsets:

1. **Stored value:** `constraint_date` — the exact date the user entered (e.g., "2026-09-14" which is a Saturday)
2. **Effective scheduling date:** The stored date snapped to the nearest valid working day:
   - For MSO/SNET: snap FORWARD to next working day (e.g., Saturday → Monday)
   - For MFO/FNLT: snap BACKWARD to previous working day (e.g., Saturday → Friday)
3. **Offset calculation:** `constraint_date_offset = countWorkingDays(project_start, effective_date)`

This means the user sees their original entered date in the UI, but the engine uses the snapped date for calculations. If the date was on a non-working day, a warning is shown.

This reuses the existing calendar engine — no new calendar logic required.

---

## 11. Infeasible Schedule Handling

### Definition

A schedule is **infeasible** when a constraint cannot be satisfied given the dependency network:

- MSO/MFO: predecessor chain mathematically requires a later date than the constraint
- FNLT: forward pass calculates EF beyond the constraint date

### Detection

During the modified forward pass, after applying constraints:

```typescript
interface ConstraintConflict {
  task_id: string;
  constraint_type: string;
  constraint_date: string;
  calculated_date: string;     // What CPM would calculate without constraint
  violation_days: number;      // How many working days the constraint is violated
  severity: 'warning' | 'conflict';
}
```

**Severity levels:**
- `warning` — SNET/FNLT where the engine can still calculate valid dates but float is reduced
- `conflict` — MSO/MFO where dependency chain forces dates beyond constraint

### Persistence

Conflicts are stored in `project_task_schedule_constraints` table (see Section 15):
- `conflict_status`: `none` | `warning` | `conflict`
- `conflict_details`: JSON with calculated_date, violation_days
- Updated on every recalculation

### Gantt Visualization

- **No conflict:** Normal bar rendering
- **Warning:** Yellow/amber indicator icon on the task bar
- **Conflict:** Red indicator icon + dashed constraint marker

### User Acknowledgment

Conflicts persist until:
1. User adjusts the constraint (changes date or removes it)
2. User adjusts predecessors (changes duration, removes dependency)
3. Recalculation resolves the conflict naturally (e.g., predecessor completed early)

**No explicit "acknowledge" action required** — the conflict clears when the math works.

### Project-Level Impact

- Conflicts increment a `constraint_conflicts_count` on the project schedule summary
- If any task has `conflict` severity → schedule_health includes constraint violation indicator
- Schedule health remains `healthy`/`at_risk`/`critical` based on deadline (Phase 11.2 rules unchanged)
- Constraint conflicts are a SEPARATE indicator from deadline-based health

---

## 12. Deadline Interaction

### Activity-Level Deadline vs Project-Level Deadline

Currently, `deadline` exists only at the project level. Phase 11.3 introduces activity-level constraints (FNLT serves as an activity deadline).

**Relationship:**
- Project `deadline` → drives backward pass for all tasks (existing Phase 11.1 behavior)
- Activity `FNLT` → drives backward pass constraint for that specific task
- Both can coexist. The more restrictive one wins for backward pass:

```
task.late_finish = min(
  project_deadline_driven_LF,
  successor_backward_constraints,
  task.FNLT_constraint_date_offset  // if FNLT set
)
```

### Conflict Scenarios

| Scenario | Outcome |
|----------|---------|
| Activity FNLT < project deadline | FNLT is more restrictive — respected |
| Activity FNLT > project deadline | Project deadline is more restrictive — FNLT has no effect |
| Activity MSO causes project to exceed deadline | Schedule health degrades; constraint conflict NOT set (deadline violation is separate from constraint violation) |
| Activity completes before FNLT | Normal — no conflict (FNLT is upper bound) |

---

## 13. Skip / Complete / Blocked Interaction

### Completed Activities

- **Constraint preserved but inactive:** A completed activity's constraint is not evaluated during CPM
- **Actual dates used:** Completed activities contribute their `actual_finish` to successor calculations (existing behavior)
- **Baseline comparison:** Baseline dates remain for comparison against actuals

### Skipped Activities

- **Duration = 0 for CPM** (existing Phase 11.2 behavior — PRESERVED)
- **Constraint becomes moot:** A skipped activity with a constraint effectively has no impact (0 duration, constraint ignored)
- **Conflict cleared on skip:** If the activity had a constraint conflict, skipping resolves it

### Blocked Activities

- **Remain scheduled normally:** Blocked status is an execution concern, not a scheduling concern
- **Constraint still active:** A blocked activity with MSO still constrains the schedule
- **Schedule health unchanged:** Blocked does not affect CPM calculation
- **Successors remain constrained:** Blocking does not free successors (that requires skip or completion)

### Reopened Activities

- **Constraint reactivated:** If a completed activity is reopened, its constraint (if any) becomes active again
- **Recalculation triggered:** Reopening already triggers recalculation (existing behavior)
- **Conflict may reappear:** If the constraint was previously in conflict, reopening may resurface it


---

## 14. Baseline Architecture

### Purpose

Baseline represents: **"What did we originally plan/promise?"**

It is a point-in-time snapshot of the schedule that:
- Is NEVER overwritten by recalculation
- Enables plan-vs-actual comparison
- Provides a reference for schedule variance analysis
- Supports customer commitment tracking

### Design: Single Immutable Baseline (v1)

**Decision:** Phase 11.3 implements a single baseline per project. Multiple baselines (versioned history) deferred to future phase.

**Rationale:**
- Manufacturing projects at MfgCal scale typically have one approved plan
- Re-baselining is rare (major scope change)
- Multiple baselines add UI complexity without proportional value for v1
- Single baseline is simpler to persist, query, and display

### Baseline Data (Per Task)

| Field | Type | Source |
|-------|------|--------|
| `baseline_start` | TEXT (YYYY-MM-DD) | Copied from `planned_start` at baseline time |
| `baseline_finish` | TEXT (YYYY-MM-DD) | Copied from `planned_finish` at baseline time |
| `baseline_duration` | INTEGER | Copied from `estimated_duration_days` at baseline time |

### Baseline Data (Per Project)

| Field | Type | Source |
|-------|------|--------|
| `baseline_set_at` | TEXT (ISO timestamp) | When baseline was created |
| `baseline_set_by` | TEXT (user ID) | Who created the baseline |
| `has_baseline` | INTEGER (0/1) | Quick-check flag |

### Baseline Operations

| Operation | Who Can Do It | Effect |
|-----------|--------------|--------|
| Set Baseline | PM, PE, Admin | Copies current planned dates to baseline fields |
| Clear Baseline | Admin only | Nulls all baseline fields (requires confirmation) |
| View Baseline | Anyone with project view | Read-only comparison |

### Baseline + Recalculation

- Recalculation **NEVER** touches baseline fields
- Baseline shows what was planned; planned_start/planned_finish show current schedule
- Variance = planned_start - baseline_start (positive = delayed, negative = ahead)

### Why NOT a separate baseline table?

- Single baseline means 3 columns on `project_tasks` is sufficient
- No version history needed in v1
- Fewer JOINs for Gantt rendering (baseline bar rendered alongside planned bar)
- If multiple baselines are needed later, a `project_task_baselines` table can be added without breaking v1 columns

---

## 15. Data Model

### Option A: Columns on `project_tasks` (RECOMMENDED for v1)

```sql
-- New columns on project_tasks
ALTER TABLE project_tasks ADD COLUMN constraint_type TEXT NOT NULL DEFAULT 'none'
  CHECK(constraint_type IN ('none', 'MSO', 'MFO', 'SNET', 'FNLT'));
ALTER TABLE project_tasks ADD COLUMN constraint_date TEXT;  -- YYYY-MM-DD, NULL if no constraint
ALTER TABLE project_tasks ADD COLUMN schedule_mode TEXT NOT NULL DEFAULT 'auto'
  CHECK(schedule_mode IN ('auto', 'manual'));
ALTER TABLE project_tasks ADD COLUMN constraint_conflict_status TEXT NOT NULL DEFAULT 'none'
  CHECK(constraint_conflict_status IN ('none', 'warning', 'conflict'));
ALTER TABLE project_tasks ADD COLUMN constraint_conflict_details TEXT;  -- JSON or NULL
ALTER TABLE project_tasks ADD COLUMN baseline_start TEXT;   -- YYYY-MM-DD, NULL if no baseline
ALTER TABLE project_tasks ADD COLUMN baseline_finish TEXT;  -- YYYY-MM-DD, NULL if no baseline
ALTER TABLE project_tasks ADD COLUMN baseline_duration INTEGER;  -- NULL if no baseline

-- New columns on projects
ALTER TABLE projects ADD COLUMN baseline_set_at TEXT;
ALTER TABLE projects ADD COLUMN baseline_set_by TEXT;
ALTER TABLE projects ADD COLUMN has_baseline INTEGER NOT NULL DEFAULT 0;
ALTER TABLE projects ADD COLUMN constraint_conflicts_count INTEGER NOT NULL DEFAULT 0;
```

### Why Columns on project_tasks (Not a Separate Table)?

| Factor | Columns on project_tasks | Separate constraint table |
|--------|--------------------------|--------------------------|
| Query performance | No JOIN needed | Requires JOIN for every schedule load |
| Bulk load for CPM | Single query loads tasks + constraints | Two queries or JOIN |
| Gantt rendering | All data in one row | Additional fetch |
| Schema complexity | 8 new columns | New table + FK + indexes |
| Constraint history | Not supported | Could support history |
| Multiple constraints per task | Not supported | Could support |

**Decision:** Columns on `project_tasks` because:
1. Each task has at most ONE active constraint (manufacturing reality)
2. Performance: CPM loads tasks in bulk — adding columns is free
3. Gantt needs constraint + baseline data inline — avoids JOIN
4. History tracked via timeline events (existing audit mechanism)

### Indexes

```sql
-- Constraint queries (find all constrained tasks in a project)
CREATE INDEX IF NOT EXISTS idx_project_tasks_constraint
  ON project_tasks(project_id, constraint_type)
  WHERE constraint_type != 'none';

-- Conflict queries (find all tasks with conflicts)
CREATE INDEX IF NOT EXISTS idx_project_tasks_conflicts
  ON project_tasks(project_id, constraint_conflict_status)
  WHERE constraint_conflict_status != 'none';

-- Baseline queries (find tasks with baseline set)
CREATE INDEX IF NOT EXISTS idx_project_tasks_baseline
  ON project_tasks(project_id, baseline_start)
  WHERE baseline_start IS NOT NULL;
```

### Company Isolation

All existing `company_id` scoping on `project_tasks` applies to constraint columns automatically. No additional isolation needed.

### Audit Trail

Constraint changes are recorded via the existing `project_timeline_events` mechanism:
- Event types: `constraint_set`, `constraint_changed`, `constraint_removed`, `baseline_set`, `baseline_cleared`
- No new audit table required

---

## 16. API Model

### Constraint APIs (Future Implementation)

```
POST /workspace/api/project-scheduling
  action: "set_constraint"
  body: {
    task_id: string,
    constraint_type: 'MSO' | 'MFO' | 'SNET' | 'FNLT',
    constraint_date: string,  // YYYY-MM-DD
  }
  → Sets constraint, triggers recalculation, returns updated schedule

POST /workspace/api/project-scheduling
  action: "remove_constraint"
  body: { task_id: string }
  → Removes constraint, triggers recalculation

POST /workspace/api/project-scheduling
  action: "set_schedule_mode"
  body: {
    task_id: string,
    schedule_mode: 'auto' | 'manual',
    planned_start?: string,   // Required if mode = manual
    planned_finish?: string,  // Required if mode = manual
  }
  → Sets schedule mode, triggers recalculation

POST /workspace/api/project-scheduling
  action: "set_baseline"
  body: { project_id: string }
  → Copies current planned dates to baseline fields for all tasks

POST /workspace/api/project-scheduling
  action: "clear_baseline"
  body: { project_id: string }
  → Nulls all baseline fields (Admin only)
```

### Extended GET Responses

```
GET /workspace/api/project-scheduling?timeline_data=true
  → TimelineData now includes per-task:
    - constraint_type
    - constraint_date
    - constraint_conflict_status
    - baseline_start
    - baseline_finish
    - schedule_mode

GET /workspace/api/project-scheduling?schedule_summary=true
  → ProjectScheduleSummary now includes:
    - constraint_conflicts_count
    - has_baseline
    - constrained_tasks_count
    - manual_tasks_count
```

---

## 17. Authorization Model

### Who Can Set Constraints?

| Role | Set/Change Constraint | Remove Constraint | Set Mode | Set Baseline | Clear Baseline |
|------|:--------------------:|:-----------------:|:--------:|:------------:|:--------------:|
| Admin | ✅ | ✅ | ✅ | ✅ | ✅ |
| Project Manager | ✅ | ✅ | ✅ | ✅ | ❌ |
| Project Engineer | ✅ | ✅ | ✅ | ✅ | ❌ |
| Management | ❌ | ❌ | ❌ | ❌ | ❌ |
| BD | ❌ | ❌ | ❌ | ❌ | ❌ |
| Department User | ❌ | ❌ | ❌ | ❌ | ❌ |

### Key Principles

1. **Department users CANNOT modify project-wide schedule constraints** — they execute activities only
2. **Only PM/PE/Admin can lock dates** — prevents department users from blocking schedule optimization
3. **Baseline is a project-level commitment** — requires PM/PE authority to set
4. **Clear baseline is destructive** — Admin only (safety net)
5. **Existing RBAC unchanged** — constraint operations use `can('projects', 'edit')` same as recalculate

### Activity-Level Authorization Preserved

Phase 9 activity authorization (who can start/complete/skip an activity) is **NOT modified**:
- Activity assignees execute their activities
- Constraints don't affect who can execute
- Constraints affect WHEN the engine says execution should happen

---

## 18. UI / Gantt Model

### Gantt Visual Elements (Future Implementation)

| Element | Representation | When Shown |
|---------|---------------|------------|
| Planned bar | Solid colored bar | Always (existing) |
| Baseline bar | Thin gray bar below planned bar | When baseline exists |
| Actual bar | Green solid bar | When actual_start exists |
| Constraint marker | Diamond/pin icon at constraint date | When constraint != 'none' |
| Conflict indicator | Red triangle on task label | When conflict_status = 'conflict' |
| Warning indicator | Amber triangle on task label | When conflict_status = 'warning' |
| Manual mode icon | Lock icon on task label | When schedule_mode = 'manual' |
| Critical path | Red bar color | When is_critical = 1 (existing) |

### Activity Detail Drawer (Extended)

Current drawer shows: dates, duration, dependencies, status.

Add section:
```
┌─ Scheduling ──────────────────────────────┐
│ Schedule Mode: [Auto ▾] / [Manual ▾]      │
│ Constraint:    [None ▾]                    │
│ Constraint Date: [____-__-__]              │
│                                            │
│ ⚠ Conflict: Predecessor chain requires    │
│   start by Oct 3, but constraint is Sep 25│
└────────────────────────────────────────────┘
```

### Baseline Comparison View

Toggle in Gantt header: "Show Baseline"
- Renders thin gray bars below each planned bar
- Shows variance (days early/late) in tooltip
- Baseline bar positions use `baseline_start` / `baseline_finish` data attributes

### Data Attributes (Extended)

```html
<div class="gantt-row"
     data-start="{planned_start}"
     data-finish="{planned_finish}"
     data-baseline-start="{baseline_start}"
     data-baseline-finish="{baseline_finish}"
     data-constraint-type="{constraint_type}"
     data-constraint-date="{constraint_date}"
     data-conflict-status="{constraint_conflict_status}"
     data-schedule-mode="{schedule_mode}"
     data-critical="{is_critical}"
     data-status="{status}">
</div>
```

---

## 19. Audit / History

### Timeline Events (Using Existing Infrastructure)

| Event Type | Trigger | Recorded Data |
|------------|---------|---------------|
| `constraint_set` | User sets a new constraint | task_id, constraint_type, constraint_date, set_by |
| `constraint_changed` | User modifies constraint type or date | task_id, old_type, new_type, old_date, new_date |
| `constraint_removed` | User removes constraint | task_id, previous_type, previous_date |
| `schedule_mode_changed` | User switches auto↔manual | task_id, old_mode, new_mode |
| `baseline_set` | PM/PE sets project baseline | project_id, tasks_count, set_by |
| `baseline_cleared` | Admin clears baseline | project_id, cleared_by |
| `constraint_conflict_detected` | Recalculation detects new conflict | task_id, constraint_type, violation_days |
| `constraint_conflict_resolved` | Recalculation resolves previous conflict | task_id, resolution_reason |

### Integration with Existing Timeline

All events use `recordTimelineEvent()` from `project-timeline-service.ts` (existing).
Event descriptions are human-readable for the project activity feed.

No new audit tables. No new audit mechanisms.


---

## 20. Notifications

### Constraint Conflict Notifications

**Decision:** Yes — scheduling conflicts should trigger notifications.

| Event | Who Receives | Channel | Priority |
|-------|-------------|---------|----------|
| New constraint conflict detected | Task assignee + PM/PE | In-app | Normal |
| Conflict resolved | Task assignee | In-app | Low |
| Baseline variance > 5 days | PM/PE | In-app + Email | High |

### Reuse of Phase 10.8 Infrastructure

- Uses existing `activity_communications` table for in-app notifications
- Uses existing `email_queue` for email notifications
- Same notification deduplication rules (idempotency by task_id + event_type + date)
- Non-blocking execution (notification failure never rolls back constraint operation)

### Implementation Note

Notification dispatch happens AFTER recalculation completes, not during.
This follows the same pattern as dependency-ready notifications (Phase 10.8).

---

## 21. Performance

### Constraint Loading

Constraints are columns on `project_tasks` — loaded in the same bulk query that already loads tasks for CPM:

```sql
SELECT id, task_name, estimated_duration_days, is_milestone, status,
       constraint_type, constraint_date, schedule_mode, planned_start, planned_finish
FROM project_tasks WHERE project_id = ? AND company_id = ?
```

**No additional queries.** Zero performance regression for constraint loading.

### CPM Calculation Overhead

- 1 additional comparison per task in forward pass (constraint check)
- 1 additional comparison per task in backward pass (constraint check)
- O(1) per task — total overhead: O(n) where n = task count
- For 1000 tasks: ~1000 additional comparisons ≈ negligible (<1ms)

### Conflict Detection Overhead

- Conflicts detected during forward pass (no separate pass needed)
- Conflict status stored on the task — no separate query to check
- Conflict count aggregated during batch write (single counter update)

### Baseline Operations

- Set baseline: single UPDATE query with subquery (O(n) tasks)
- Clear baseline: single UPDATE query (O(n) tasks)
- No ongoing performance cost — baseline fields are static after set

### Performance Guarantees Preserved

| Metric | Phase 11.2 | Phase 11.3 (projected) |
|--------|------------|----------------------|
| 100 tasks recalc | < 500ms | < 500ms |
| 500 tasks recalc | < 2s | < 2s |
| 1000 tasks recalc | < 5s | < 5s |
| Tasks query | 1 query | 1 query (same, +columns) |
| Dependencies query | 1 query | 1 query (unchanged) |
| Calendar context | 1 bulk load | 1 bulk load (unchanged) |

---

## 22. Migration Strategy

### Migration File (NOT created yet — architecture only)

Proposed: `XXX_scheduling_constraints_baseline.sql`

```sql
-- Phase 11.3: Scheduling Constraints & Baseline
-- Adds constraint and baseline columns to project_tasks and projects

-- 1. Constraint columns on project_tasks
ALTER TABLE project_tasks ADD COLUMN constraint_type TEXT NOT NULL DEFAULT 'none';
ALTER TABLE project_tasks ADD COLUMN constraint_date TEXT;
ALTER TABLE project_tasks ADD COLUMN schedule_mode TEXT NOT NULL DEFAULT 'auto';
ALTER TABLE project_tasks ADD COLUMN constraint_conflict_status TEXT NOT NULL DEFAULT 'none';
ALTER TABLE project_tasks ADD COLUMN constraint_conflict_details TEXT;

-- 2. Baseline columns on project_tasks
ALTER TABLE project_tasks ADD COLUMN baseline_start TEXT;
ALTER TABLE project_tasks ADD COLUMN baseline_finish TEXT;
ALTER TABLE project_tasks ADD COLUMN baseline_duration INTEGER;

-- 3. Project-level baseline and conflict tracking
ALTER TABLE projects ADD COLUMN baseline_set_at TEXT;
ALTER TABLE projects ADD COLUMN baseline_set_by TEXT;
ALTER TABLE projects ADD COLUMN has_baseline INTEGER NOT NULL DEFAULT 0;
ALTER TABLE projects ADD COLUMN constraint_conflicts_count INTEGER NOT NULL DEFAULT 0;

-- 4. Indexes (partial indexes for performance)
CREATE INDEX IF NOT EXISTS idx_project_tasks_constraint
  ON project_tasks(project_id, constraint_type)
  WHERE constraint_type != 'none';

CREATE INDEX IF NOT EXISTS idx_project_tasks_conflicts
  ON project_tasks(project_id, constraint_conflict_status)
  WHERE constraint_conflict_status != 'none';

CREATE INDEX IF NOT EXISTS idx_project_tasks_baseline
  ON project_tasks(project_id, baseline_start)
  WHERE baseline_start IS NOT NULL;
```

### Rollout Safety

1. All new columns have defaults → existing data unaffected
2. `constraint_type = 'none'` means existing tasks behave identically
3. `schedule_mode = 'auto'` means engine calculates as before
4. `baseline_*` = NULL means no baseline (existing behavior)
5. No data backfill required
6. No schema change to existing columns

---

## 23. Backward Compatibility

### Guarantees

| System | Impact | Explanation |
|--------|--------|-------------|
| Phase 9 status machine | ✅ None | Status transitions unchanged |
| Phase 10.8 notifications | ✅ None | Dependency-ready logic unchanged |
| Phase 11.1 CPM engine | ✅ Extended only | New input fields; existing behavior preserved when constraint_type = 'none' |
| Phase 11.2 scheduling | ✅ None | Triggers, health rules, concurrency unchanged |
| Gantt chart | ✅ None (initially) | New data-attributes added; rendering unchanged until UI phase |
| Work Queue | ✅ None | Reads status, not constraints |
| Activity Execution | ✅ None | Execution authorization unchanged |
| Project Dashboard | ✅ None | Reads schedule summary; new fields additive |
| exclude_task_ids | ✅ Preserved | Still works for edit_schedule and create_activity |

### Behavioral Equivalence

When `constraint_type = 'none'` AND `schedule_mode = 'auto'` (which is the default for ALL existing tasks):
- Forward pass: identical to Phase 11.1
- Backward pass: identical to Phase 11.1
- Float calculation: identical
- Critical path: identical
- Date output: identical
- Performance: identical

This means: **deploying Phase 11.3 schema changes without any UI changes produces zero behavioral difference.**

---

## 24. Test Strategy

### Test Matrix

| Category | Test Cases | Priority |
|----------|-----------|----------|
| No constraint (regression) | All existing CPM tests pass unchanged | P0 |
| MSO constraint | Single task, chain, parallel, with lag | P0 |
| MFO constraint | Single task, chain, parallel, with lag | P0 |
| SNET constraint | Floor enforcement, predecessor interaction | P0 |
| FNLT constraint | Ceiling enforcement, successor interaction | P0 |
| FS + constraints | All constraint types with FS dependency | P0 |
| SS + constraints | All constraint types with SS dependency | P1 |
| FF + constraints | All constraint types with FF dependency | P1 |
| SF + constraints | All constraint types with SF dependency | P1 |
| Lag/lead + constraints | Positive lag, negative lead, constraint interaction | P1 |
| Milestones + constraints | MSO on milestone, FNLT on milestone | P1 |
| Skipped + constraint | Constraint becomes moot (duration=0) | P1 |
| Blocked + constraint | Constraint remains active | P1 |
| Completed + constraint | Constraint inactive, actuals used | P1 |
| Calendar + constraint | Non-working day snap, holiday interaction | P1 |
| Deadline + FNLT | Most restrictive wins | P1 |
| Infeasible detection | MSO violated by predecessors | P0 |
| Conflict persistence | Conflict survives recalculation | P0 |
| Conflict resolution | Predecessor change resolves conflict | P0 |
| Manual mode | Task excluded from recalculation permanently | P0 |
| Baseline set | All tasks get baseline snapshot | P0 |
| Baseline preserved | Recalculation doesn't touch baseline | P0 |
| Baseline clear | All baseline fields nulled | P1 |
| Multiple constrained tasks | 2+ constraints in same chain | P0 |
| Remove constraint | Task reverts to auto-calculated | P0 |
| Authorization | PM can set, dept user cannot | P0 |
| Company isolation | Constraints scoped by company_id | P0 |
| Performance | 1000 tasks with 100 constraints < 5s | P1 |
| Dependency add after constraint | New dep evaluated against existing constraint | P1 |
| Dependency remove after constraint | Recalculation may resolve conflict | P1 |

### Test File Structure

```
tests/
├── phase-11.3-constraint-architecture.test.ts    ← TDD validation (this phase)
├── phase-11.3-constraint-cpm.test.ts             ← CPM + constraint integration (impl phase)
├── phase-11.3-baseline.test.ts                   ← Baseline operations (impl phase)
├── phase-11.3-infeasible-schedule.test.ts        ← Conflict detection (impl phase)
└── phase-11.3-constraint-authorization.test.ts   ← RBAC tests (impl phase)
```

---

## 25. Rollout Strategy

### Phase 11.3.1 — Architecture & TDD (THIS DOCUMENT)
- Architecture document ✅
- Validation tests for architectural decisions ✅
- No production code

### Phase 11.3.2 — Schema & Engine Extension
- Migration file
- Extend `ScheduleTaskInput` with constraint fields
- Extend forward/backward pass with constraint logic
- Conflict detection in CPM
- Unit tests for all constraint types + dependency combinations

### Phase 11.3.3 — Service Layer
- Constraint CRUD in project-scheduling-service
- Baseline set/clear operations
- Recalculation trigger integration
- Timeline event recording
- Authorization enforcement

### Phase 11.3.4 — API & UI
- REST API endpoints for constraint operations
- Gantt constraint markers
- Baseline bar rendering
- Constraint conflict indicators
- Activity drawer scheduling section

### Phase 11.3.5 — Notifications & Polish
- Conflict notifications
- Baseline variance notifications
- Schedule summary updates
- Documentation

---

## 26. Future Extensions

| Extension | Prerequisite | Estimated Effort |
|-----------|-------------|-----------------|
| SNLT (Start No Later Than) | Schema supports it (same column) | 1 day |
| FNET (Finish No Earlier Than) | Schema supports it (same column) | 1 day |
| Multiple baselines (versioned) | New `project_task_baselines` table | 3-5 days |
| Constraint templates | Constraint data on template milestones | 2-3 days |
| Resource constraints | New resource model | 2-3 weeks |
| What-if analysis | Clone schedule in memory, don't persist | 1 week |
| Earned value (BCWP/BCWS/ACWP) | Baseline + actuals + cost data | 2 weeks |
| Constraint import from MS Project | XML/MPP parser | 1 week |
| Per-task calendar | calendar_id on project_tasks | 1 week |

---

## Appendix A: Architectural Decisions Summary

| # | Decision | Choice | Rationale |
|---|----------|--------|-----------|
| 1 | Date field semantics | planned_* = engine output always | Eliminates ambiguity; constraints stored separately |
| 2 | Add Activity date meaning | Initial proposal, NOT constraint | Backward compat; matches Phase 11.2 explicit comment |
| 3 | Auto-constraint on date entry | NO | PM must explicitly commit; prevents rigid schedules |
| 4 | Constraint storage | Columns on project_tasks | Performance; single-query load; at most 1 constraint/task |
| 5 | Minimum constraint set | MSO, MFO, SNET, FNLT | Covers 95%+ manufacturing needs |
| 6 | Manual mode | Fixed dates, still in dependency graph | User controls dates; successors/predecessors still use them; float=0 |
| 7 | Infeasible handling | Detect + report; never auto-fix | User makes the decision; system informs |
| 8 | Baseline | Single per project, on project_tasks | Simple; sufficient for v1; extensible |
| 9 | Baseline clear | Admin only | Destructive operation; safety net |
| 10 | Conflict persistence | Per-task field, updated on recalc | No separate table; fast read; auto-resolves |
| 11 | Calendar + constraint | Snap to working day + warn | Honors user intent while respecting calendar |
| 12 | Notification | Reuse Phase 10.8 infrastructure | No new notification system |

---

## Appendix B: Decisions Requiring Product Approval

| # | Decision | Options | Recommendation | Impact if Different |
|---|----------|---------|---------------|-------------------|
| 1 | Should department users see constraint indicators? | Yes (view) / No (hide) | Yes — transparency | UI complexity |
| 2 | Should constraint conflicts block activity start? | Yes (hard gate) / No (warning only) | No — warning only | Execution flexibility vs safety |
| 3 | Should baseline set require all tasks to be scheduled? | Yes / No (partial baseline OK) | Yes — ensures meaningful comparison | Edge case handling |
| 4 | Email notification for constraint conflicts? | Yes / In-app only | In-app only for v1 | User notification burden |
| 5 | Allow constraint on completed activities? | Yes (for record) / No | No — constraint is forward-looking | Data model simplicity |

---

## Appendix C: Relationship to Frozen Phases

| Phase | Relationship | Modification Required? |
|-------|-------------|----------------------|
| Phase 9 | Status machine drives skip/complete/blocked | ❌ NO — Phase 11.3 reads status, doesn't modify transitions |
| Phase 10.8 | Dependency-ready notifications | ❌ NO — notifications check predecessor STATUS not constraints |
| Phase 11.1 | CPM algorithm (forward/backward pass) | ⚠️ EXTENDED — new constraint logic added to passes; existing behavior preserved when constraint=none |
| Phase 11.2 | Scheduling triggers, health, concurrency | ❌ NO — all triggers still fire; health logic additive; concurrency unchanged |

**Extension of Phase 11.1 is explicitly allowed** because:
1. The TDD states "New dependency types — Add to forward/backward constraint functions" as an extension point
2. Constraint logic is additive — the existing engine is not modified, only extended
3. When constraint_type = 'none', the code path is identical to Phase 11.1

---

**END OF PHASE 11.3 TDD**

**Architecture Status:** COMPLETE — Awaiting Implementation Approval  
**Implementation Status:** NOT STARTED  
**Production Code Modified:** NONE  
**Migrations Created:** NONE  
**Frozen Phases Modified:** NONE
