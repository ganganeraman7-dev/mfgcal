# Phase 2.1 — Architecture Reuse Assessment

**Date:** 2026-07-27  
**Purpose:** Analyse the existing RFQ Workflow Template implementation and determine what can be reused, extended, or must be built new for the Project Template Foundation.

---

## 1. Existing RFQ Template Architecture Summary

### Database Layer
| Aspect | Implementation |
|--------|---------------|
| Database | Cloudflare D1 (SQLite) |
| Primary Keys | `TEXT` using `crypto.randomUUID()` |
| Timestamps | `TEXT DEFAULT (datetime('now'))` — ISO format |
| Booleans | `INTEGER` (0/1) |
| Company Scoping | `company_id TEXT NOT NULL` + index |
| Foreign Keys | `REFERENCES ... ON DELETE CASCADE` |
| Uniqueness | `UNIQUE(company_id, name)` for templates |
| Soft Delete | NOT used on templates (hard DELETE + CASCADE) |
| Migrations | Sequential numbered files: `migrations/NNN_description.sql` |

### Service Layer
| Aspect | Implementation |
|--------|---------------|
| Pattern | Pure exported async functions (no classes) |
| Signature | `(db: D1Database, companyId: string, ...)` |
| Queries | Raw SQL via `db.prepare().bind().first/all/run` |
| ORM | None — hand-written SQL |
| ID generation | `crypto.randomUUID()` via `id()` helper |
| Timestamps | `new Date().toISOString()` via `now()` helper |
| Types | Interfaces in separate `types.ts` or co-located |
| Feature Flags | `useDynamicWorkflow(db, companyId)` pattern |
| File location | `src/lib/workflow/template-service.ts` |

### API Layer
| Aspect | Implementation |
|--------|---------------|
| Framework | Astro API routes (`export const POST: APIRoute`) |
| Routing | `src/pages/workspace/api/*.ts` |
| Dispatch | Single POST endpoint, `action` field in JSON body |
| Auth | `Astro.locals.user` (set by middleware) |
| Permissions | Inline `can()`, `isOwnerOrAdmin()`, `requirePermission()` |
| Response helper | `const json = (d, s) => new Response(JSON.stringify(d), ...)` |
| Error format | `{ error: string }` with HTTP status code |
| Validation | Before calling service, validate + return 400 |

### Admin UI Layer
| Aspect | Implementation |
|--------|---------------|
| Pages | Astro SSR `.astro` files at `/workspace/settings/` |
| Layout | `<WorkspaceLayout title="..." user={user}>` wrapper |
| Auth guard | `if (!isOwnerOrAdmin(user.role)) return Astro.redirect('/workspace/403/')` |
| Form handling | `Astro.request.method === 'POST'` → `formData()` parsing |
| Success/Error | PRG pattern: redirect with `?msg=` or `?err=` query params |
| Styling | Tailwind CSS with design tokens (bg-surface-card, text-text-muted, etc.) |
| Cards | `bg-surface-card border border-border rounded-xl p-5` |
| Tables | `w-full text-sm` with `thead`/`tbody`, divide-y pattern |
| Inputs | Inline class string: `w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm` |
| Buttons | Primary: `px-6 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium` |
| Pagination | Client-side `<Pagination />` component OR server-side LIMIT/OFFSET |
| Confirmation | `onsubmit="return confirm('...')"` for destructive actions |

### Permission Model
| Aspect | Implementation |
|--------|---------------|
| RBAC | Matrix: `Resource × AccessType → Permission[]` |
| Settings access | `settings` resource → only `admin` has `['view','edit','create','delete']` |
| Guard function | `isOwnerOrAdmin(user.role)` for settings pages |
| API guard | `requirePermission(role, resource, permission)` → returns 403 Response or null |

### Audit
| Aspect | Implementation |
|--------|---------------|
| Module | `src/lib/audit.ts` |
| Function | `logAudit(db, entry)` |
| Actions | Type-safe union: `'rfq.created' | 'rfq.updated' | ...` |
| Fields | userId, userEmail, action, entityType, entityId, oldValue (JSON), newValue (JSON), ipAddress |
| IP helper | `getClientIp(request)` |

---

## 2. Components That Can Be Reused Directly

These require ZERO modification:

| Component | Location | Usage in Project Template |
|-----------|----------|--------------------------|
| `crypto.randomUUID()` ID pattern | Throughout | Primary key generation |
| `WorkspaceLayout` | `src/layouts/WorkspaceLayout.astro` | Page wrapper |
| `Pagination` component | `src/components/Pagination.astro` | Template list pagination |
| `logAudit()` | `src/lib/audit.ts` | Template CRUD audit trail |
| `getClientIp()` | `src/lib/audit.ts` | IP tracking for audit |
| `isOwnerOrAdmin()` | `src/lib/rbac.ts` | Settings page guard |
| `can()` | `src/lib/rbac.ts` | Permission check |
| `requirePermission()` | `src/lib/rbac.ts` | API permission guard |
| Middleware auth | `src/middleware.ts` | `Astro.locals.user` populated |
| Tailwind design tokens | Global CSS | All UI styling |
| PRG redirect pattern | Settings pages | Form success/error feedback |
| `json()` response helper | API files | API responses |
| D1 database binding | `env.DB` | Database access |

---

## 3. Components That Require Extension

These exist but need additions for the Project Template module:

| Component | Current State | Extension Needed |
|-----------|--------------|-----------------|
| `AuditAction` type union | Only covers rfq/customer/file/auth actions | Add `'project_template.created'`, `'project_template.updated'`, `'project_template.deleted'` |
| RBAC `Resource` type | Includes `'settings'` (covers admin pages) | No new resource needed — project templates are settings-level admin functionality. Use existing `'settings'` resource. |
| RBAC `MATRIX` | `settings` already grants admin full CRUD | Reuse as-is for template management access |
| Middleware route blocking | Blocks department users from `/workspace/settings` | Already blocks correctly — no change needed |
| Settings navigation | `/workspace/settings/index.astro` has link section | Add link to "Project Templates" page |

---

## 4. Components That Should NOT Be Reused

| Component | Reason |
|-----------|--------|
| `workflow/template-service.ts` functions directly | This service is RFQ-workflow-specific (parallel groups, screen_keys, legacy status mapping, KPI profiles, canonical access types). The Project Template service has different domain logic (milestones, durations, ordering). However, the **pattern** (pure functions, raw SQL, same signature shape) should be followed. |
| `workflow/validation.ts` | Domain-specific to RFQ pipeline transitions. Project Template validation has different rules (name uniqueness, valid departments, field completeness). But the **interface** (`{ allowed: boolean, errors: string[] }`) should be reused. |
| `workflow/types.ts` | RFQ status/transition types. Not applicable to project templates. |
| Costing template CRUD pattern | User-scoped (`user_id`), not company-scoped. Project templates must be company-scoped. |
| Feature flag gating (`useDynamicWorkflow`) | Not needed for Phase 2.1 — project templates are a new module without legacy fallback. May be needed later for phased rollout. |

---

## 5. Inconsistencies Found in Current RFQ Template Implementation

| # | Inconsistency | Impact | Recommendation |
|---|---------------|--------|----------------|
| 1 | **No audit logging on workflow template CRUD** | Template create/delete/set-default are untracked admin actions | Project Template MUST include audit logging from day one. Consider backporting to workflow templates later. |
| 2 | **Hard delete on templates** (no soft delete) | Deleted templates lose history. If an RFQ was created from a deleted template, the reference is lost. | Project Templates should use soft delete (`is_active = 0` or `deleted_at`) since projects will reference them. Decision: Use `is_active` toggle (matches departments pattern) — not hard delete. |
| 3 | **SQL inline in page files** | `workflow-templates.astro` contains raw INSERT/UPDATE/DELETE SQL directly in the page frontmatter | Project Template should keep SQL in the service layer, called from the page. Cleaner separation. |
| 4 | **No `updated_at` column on `workflow_templates`** | Cannot track when a template was last modified | Project Templates should include `updated_at TEXT` column. |
| 5 | **Inconsistent success/error query param names** | `workflow-templates.astro` uses `?msg=`/`?err=`; `departments.astro` uses `?success=`/`?error=` | Project Template should use `?success=`/`?error=` (longer, clearer — matches departments pattern). |
| 6 | **No description limit validation** | Template name/description have no length validation | Project Template should validate max lengths (name: 100, description: 500). |

---

## 6. Recommendations for Architectural Consistency

### Follow these patterns (proven, reuse directly):

1. **Service layer pattern:** Pure async functions, `(db: D1Database, companyId: string, ...)` signature, raw SQL queries via `db.prepare().bind()`.
2. **File structure:** `src/lib/project/template-engine.ts` for service, `src/lib/project/types.ts` for types.
3. **Database conventions:** TEXT IDs, TEXT timestamps, INTEGER booleans, company_id scoping, snake_case columns.
4. **UI pattern:** Astro SSR page at `/workspace/settings/project-templates.astro`, PRG redirect, Tailwind design tokens.
5. **Permission:** Use `isOwnerOrAdmin()` guard (same as workflow templates and departments).
6. **Test file:** `tests/project-template-service.test.ts` (flat in tests directory).

### Improve over existing patterns (fix inconsistencies):

1. **Audit logging:** Call `logAudit()` on every create/update/delete. Don't skip it like workflow templates did.
2. **Service separation:** Keep all SQL in `template-engine.ts` — don't put queries in `.astro` page files.
3. **Soft delete:** Use `is_active INTEGER DEFAULT 1` instead of hard DELETE (matches departments pattern).
4. **Include `updated_at`:** Add `updated_at TEXT` column, update on every modification.
5. **Input validation:** Validate name length, description length, required fields in the service layer.
6. **Consistent query params:** Use `?success=` / `?error=` for redirect messages.

### Do NOT introduce:

1. ❌ New ORM or query builder (the project uses raw SQL everywhere)
2. ❌ Class-based services (project uses pure functions)
3. ❌ New component libraries (project uses native HTML + Tailwind)
4. ❌ New routing patterns (keep action-based dispatch or direct page POST)
5. ❌ External validation libraries (keep custom validation returning `{ allowed, errors }`)
6. ❌ New state management (keep Astro SSR + PRG pattern)

---

## Summary Decision Matrix

| Decision | Choice | Justification |
|----------|--------|---------------|
| Service pattern | Pure functions (reuse) | Proven across 5+ services in this codebase |
| Database access | Raw SQL (reuse) | No ORM exists; consistent with all modules |
| ID generation | crypto.randomUUID() (reuse) | Universal pattern |
| Permission model | isOwnerOrAdmin() + RBAC matrix (reuse) | Already covers settings resource |
| Audit logging | logAudit() (extend) | Add new action types, call from service |
| UI framework | Astro SSR + Tailwind (reuse) | No alternative exists |
| Soft delete | is_active pattern (extend from departments) | Safer than hard delete for referenced entities |
| Validation | Custom `{ allowed, errors }` (extend) | Proven pattern, no library needed |
| API pattern | Page-level POST + service call (reuse) | Simplest for CRUD admin pages |
| Pagination | Client-side Pagination.astro (reuse) | Sufficient for admin template lists |

---

## Phase 2.1 Implementation Approach

Based on this assessment, Phase 2.1 will:

1. Create `src/lib/project/template-engine.ts` following the pure-function pattern
2. Create `src/lib/project/types.ts` for interfaces
3. Create migration `080_project_templates.sql` following existing conventions
4. Create admin page at `/workspace/settings/project-templates.astro`
5. Add audit action types for project template CRUD
6. Reuse existing `Pagination.astro`, `WorkspaceLayout`, RBAC, and audit infrastructure
7. Apply improvements: service separation, soft delete, updated_at, input validation, audit logging

No new architectural patterns will be introduced.
