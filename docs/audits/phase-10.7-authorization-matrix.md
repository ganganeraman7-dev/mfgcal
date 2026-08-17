# Phase 10.7 — Activity Execution Authorization Matrix

**Date:** 2026-08-08  
**Bug:** Department-tier users (role=engineering) blocked from accessing Activity Execution Workspace  
**Root Cause:** Middleware DEPT_BLOCKED_ROUTES matches `/workspace/projects` prefix which includes `/workspace/projects/{id}/activities/{activityId}/`  
**Fix:** Assignment-based exemption in middleware for Activity Workspace paths  

---

## Authorization Matrix

### Legend

| Symbol | Meaning |
|--------|---------|
| ✅ | Authorized |
| ❌ | Blocked (403/redirect) |
| 🔒 | Requires specific condition (see notes) |
| N/A | Not applicable |

---

### Page Access

| Role/User Type | Tier | Project List | Project Detail | Activity Workspace (own) | Activity Workspace (other's) |
|---|---|---|---|---|---|
| Admin | admin | ✅ | ✅ | ✅ | ✅ |
| Business Development | admin | ✅ | ✅ | ✅ | ✅ |
| Management | management | ✅ | ✅ | ✅ | ✅ |
| Project Manager (admin) | admin | ✅ | ✅ | ✅ | ✅ |
| Project Engineer (engineering) | department | ❌ | ❌ | ✅ (assignee) | ❌ |
| Activity Assignee (any dept role) | department | ❌ | ❌ | ✅ (assignee) | ❌ |
| Project Owner (dept tier) | department | ❌ | ❌ | ✅ (owner) | ✅ (owner of project) |
| Same-department non-assignee | department | ❌ | ❌ | ❌ | ❌ |
| Different-department user | department | ❌ | ❌ | ❌ | ❌ |
| User from another company | N/A | ❌ | ❌ | ❌ | ❌ |
| Unauthenticated | N/A | → login | → login | → login | → login |

---

### Activity Execution Actions (API Layer)

All API endpoints are at `/workspace/api/*` — NOT blocked by DEPT_BLOCKED_ROUTES.  
Authorization is via `can('projects', 'edit')` which resolves through RBAC.

| Role/User Type | Start | Complete | Submit | Block | Revert | Skip |
|---|---|---|---|---|---|---|
| Admin | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Business Development | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Management | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Product Development (engineering) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Manufacturing Engineering | ❌¹ | ❌¹ | ❌¹ | ❌¹ | ❌¹ | ❌¹ |
| Tool Engineering | ❌¹ | ❌¹ | ❌¹ | ❌¹ | ❌¹ | ❌¹ |
| Material | ❌¹ | ❌¹ | ❌¹ | ❌¹ | ❌¹ | ❌¹ |
| Sourcing | ❌¹ | ❌¹ | ❌¹ | ❌¹ | ❌¹ | ❌¹ |
| Dynamic Department | ✅² | ✅² | ✅² | ✅² | ✅² | ✅² |
| Unauthenticated | 401 | 401 | 401 | 401 | 401 | 401 |
| Cross-company | 404³ | 404³ | 404³ | 404³ | 404³ | 404³ |

¹ These roles resolve to access types that only have `['view']` on projects — no `edit`. They cannot perform mutations.  
  **NOTE:** If these roles are assigned activities (which is a legitimate scenario for manufacturing, tooling, etc.), the RBAC matrix may need extension in a future phase. The current fix addresses the Product Development/engineering case reported in the bug.  
² Dynamic departments get `['view', 'edit']` on projects via DYNAMIC_DEPT_PERMISSIONS.  
³ company_id scoping prevents cross-company access — returns 404 (activity not found).

---

### Document & Evidence Actions

| Role/User Type | Upload Doc | Link Evidence | Unlink Evidence | Download Doc |
|---|---|---|---|---|
| Admin | ✅ | ✅ | ✅ | ✅ |
| Business Development | ✅ | ✅ | ✅ | ✅ |
| Management | ✅ | ✅ | ✅ | ✅ |
| Product Development | ✅ | ✅ | ✅ | ✅ |
| Manufacturing Engineering | ❌¹ | ❌¹ | ❌¹ | ✅ (view) |
| Dynamic Department | ✅ | ✅ | ✅ | ✅ |

---

### Approval Actions

| Role/User Type | Approve | Reject | View History |
|---|---|---|---|
| Admin | ✅ | ✅ | ✅ |
| Designated Approver | ✅ (canUserApprove) | ✅ (canUserApprove) | ✅ |
| Activity Assignee (non-approver) | ❌ | ❌ | ✅ |
| Same Department | 🔒 (only if designated) | 🔒 (only if designated) | ✅ |
| Cross-company | ❌ | ❌ | ❌ |

---

### Reassignment Actions

| Role/User Type | Reassign Activity | Change Assignment |
|---|---|---|
| Admin / Owner / BD | ✅ | ✅ |
| Management | ❌ | ❌ |
| Department users | ❌ | ❌ |

Reassignment requires `isOwnerOrAdmin()` — only admin-tier roles.

---

## Security Invariants

1. **Authentication mandatory** — All workspace routes require valid session cookie
2. **company_id from session** — Never from client request body/params
3. **Company isolation** — All DB queries scoped by `company_id`
4. **Server-side authoritative** — UI visibility is NOT authorization
5. **Assignment check server-side** — The middleware verifies `assigned_user_id` or `project_owner` via DB query
6. **Phase 9 services frozen** — No changes to activity-execution-service, activity-approval-service, or activity-evidence-service
7. **Project RBAC unchanged** — Project list and detail pages remain blocked for department-tier users
8. **Minimum privilege** — Activity workspace access grants ONLY activity execution, not full project access
9. **Defense in depth** — Middleware check + API RBAC check + service-level business logic all remain active

---

## Change Summary

| File | Change |
|------|--------|
| `src/middleware.ts` | Added `ACTIVITY_WORKSPACE_PATTERN` regex + `isAuthorizedForActivityWorkspace()` function + exemption logic before 403 redirect |

No other files were modified. No Phase 9 services were touched. No RBAC matrix was altered.
