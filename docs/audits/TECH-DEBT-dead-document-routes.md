# Tech Debt: Dead document routes in `src/pages/workspace/documents/index.astro`

**Status:** Open — documented during the document-infrastructure incident audit (2026-08-30).
**Severity:** Low. NOT part of the RFQ/Project document infrastructure incident. Do NOT fix as part of that incident.

## Summary

The standalone page `src/pages/workspace/documents/index.astro` is stale. It references
API routes and database columns that do not exist, so its upload form, download links,
and lock button are non-functional (they would 404 or error). It is separate from — and
unused by — the working RFQ and Project document flows.

## Evidence

### 1. References API routes that do not exist
The page points at:
- `POST /workspace/api/documents/upload` (upload form `action`)
- `GET  /workspace/api/documents/{id}/download` (Download link)
- `POST /workspace/api/documents/{id}/lock` (Lock button)

None of these route files exist. `glob src/pages/workspace/api/documents/**` returns
nothing. The only real document API endpoints are:
- `src/pages/workspace/api/documents.ts`        → `?action=download&id=…`, upload via `POST` multipart
- `src/pages/workspace/api/project-documents.ts` → `?action=download&document_id=…`, upload via `POST`

### 2. Queries columns that do not exist on the `documents` table
The page's inline SQL selects/filters on `d.filename`, `d.version`, `d.status`.
The actual `documents` table columns are `file_name`, `current_version`, `approval_status`
(verified against production `sqlite_master`). The list query would therefore error at runtime.

### 3. Reachability
The page is linked once, from `src/components/PdDashboard.astro` (a "Upload Documents"
quick-link → `/workspace/documents/`). It is reachable, but every action on it is broken.

## Confirmation it is unused by the working flows

- RFQ documents use `api/documents.ts` (+ `src/lib/documents/service.ts`).
- Project documents use `api/project-documents.ts` (+ the same service).
- Both were verified end-to-end during the incident audit (upload → metadata → R2 →
  list → preview → download → audit) and neither imports nor calls this page or its
  missing routes.

## Suggested fix (separate task — not in scope here)

Pick one:
1. **Remove** the page (and the `PdDashboard.astro` quick-link) if the shared RFQ/Project
   document UIs cover the need; or
2. **Rebuild** it against the real endpoints/columns:
   - upload → `POST /workspace/api/documents` (multipart)
   - download → `/workspace/api/documents?action=download&id={id}`
   - use columns `file_name`, `current_version`, `approval_status`
   - add a real lock endpoint or reuse the service `lockRfqDocuments`/`unlockDocument`.

No production data or the six repaired document tables are affected by this item.
