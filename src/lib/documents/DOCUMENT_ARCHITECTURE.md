# MfgCal — Document Management & Engineering Data Control Architecture v1.0

## 1. Document Architecture

```
┌──────────────────────────────────────────────────────────┐
│                  UPLOAD REQUEST                            │
│  (file + metadata: rfq_id, category, department)          │
└──────────────────────────┬───────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────┐
│              DOCUMENT SERVICE                              │
│  1. Check canUpload(role)                                 │
│  2. Compute SHA-256 checksum                              │
│  3. Check if new version of existing file                 │
│  4. Store in R2 (unique path, never overwrite)            │
│  5. Create/update document record                         │
│  6. Create version record                                 │
│  7. Log activity                                          │
└──────────────────────────┬───────────────────────────────┘
                           │
              ┌────────────┼────────────────┐
              ▼            ▼                ▼
      ┌───────────┐ ┌────────────┐ ┌──────────────────┐
      │ R2 Bucket │ │ D1: docs   │ │ D1: activity_log │
      │ (storage) │ │ + versions │ │ (audit trail)    │
      └───────────┘ └────────────┘ └──────────────────┘
```

```
┌──────────────────────────────────────────────────────────┐
│                 DOWNLOAD REQUEST                           │
│  (document_id + user_role)                                │
└──────────────────────────┬───────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────┐
│              SECURITY GATE                                 │
│  canDownload(role) → Management/Admin ONLY                │
│  All others → DENIED (see metadata only)                  │
└──────────────────────────┬───────────────────────────────┘
                           │ (if allowed)
                           ▼
┌──────────────────────────────────────────────────────────┐
│  1. Fetch file from R2                                    │
│  2. Log download (who, when, IP, version)                 │
│  3. Stream to client                                      │
└──────────────────────────────────────────────────────────┘
```

## 2. Storage Architecture (Cloudflare R2)

### Path Convention
```
docs/{company_id}/{rfq_id}/{document_id}_v{version}.{ext}
docs/{company_id}/_general/{document_id}_v{version}.{ext}
```

### Rules
- Bucket: `mfgcal-attachments` (private, NO public access)
- No custom domain configured
- All access mediated by Worker (signed URL pattern)
- Each version stored as separate object (never overwritten)
- Content-Type set on upload via `httpMetadata`

### Storage Lifecycle
| Retention | R2 Lifecycle Rule |
|-----------|-------------------|
| Keep Forever | No rule (default) |
| 1 Year | `expirationDays: 365` |
| 3 Years | `expirationDays: 1095` |
| 5 Years | `expirationDays: 1825` |
| 10 Years | `expirationDays: 3650` |

Admin configurable per company via `company_settings.retention_policy`.

## 3. Security Model

### Download Permission Matrix
| Role | Upload | Preview Metadata | Preview Content | Download |
|------|--------|-----------------|-----------------|----------|
| Business Development | ✅ | ✅ | ❌ | ❌ |
| Development | ✅ | ✅ | ❌ | ❌ |
| Manufacturing Eng | ✅ | ✅ | ❌ | ❌ |
| Tool Engineering | ✅ | ✅ | ❌ | ❌ |
| Material | ✅ | ✅ | ❌ | ❌ |
| Sourcing | ✅ | ✅ | ❌ | ❌ |
| Customer Pricing | ✅ | ✅ | ❌ | ❌ |
| Management | ✅ | ✅ | ✅ | ✅ |
| Admin | ✅ | ✅ | ✅ | ✅ |

### Metadata Visible to All (non-download roles)
- File name, extension, size
- Category, version number
- Uploaded by, upload date
- Linked RFQ revision
- Version history (dates/uploaders only, no file access)

### File Locking
- When RFQ status → won/lost/cancelled: all RFQ documents locked
- Locked documents: no new versions, no modifications
- Admin can unlock individual documents (logged as admin_override)

## 4. Versioning Engine

### Never-Overwrite Rule
Every upload creates a **new R2 object** with unique path:
```
{document_id}_v1.pdf
{document_id}_v2.pdf
{document_id}_v3.pdf
```

### Auto-Version Detection
When uploading to an RFQ, if a file with the **same original name** exists:
- System auto-increments version number
- Previous version preserved
- New version becomes `current_version`

### Version Record Fields
| Field | Purpose |
|-------|---------|
| version_number | Sequential (1, 2, 3...) |
| file_size | Size of this version |
| checksum | SHA-256 for integrity verification |
| storage_path | R2 key for this specific version |
| uploaded_by | Who uploaded this version |
| upload_reason | Why this version was created |
| linked_rfq_revision_id | Which customer revision triggered this |

## 5. Revision Mapping Engine

### RFQ Revision ↔ Document Version Linkage
```
RFQ Revision R0 (L1) ──→ Drawing_v1.pdf
                     ──→ STEP_v1.stp

RFQ Revision R1 (L2) ──→ Drawing_v2.pdf  (updated for L2)
                     ──→ STEP_v1.stp      (unchanged, no new version)
                     ──→ Feasibility_v1.pdf (new document)

RFQ Revision R2 (L3) ──→ Drawing_v3.pdf  (updated for L3)
                     ──→ STEP_v2.stp      (updated)
```

### Implementation
- `document_versions.linked_rfq_revision_id` links version to RFQ revision
- Query: "show me all documents as of revision R1" → get latest version where `linked_rfq_revision_id` ≤ R1

## 6. Search Engine

### Searchable Fields
| Field | Index |
|-------|-------|
| file_name | `idx_documents_name` |
| original_name | LIKE search |
| RFQ number | JOIN rfqs |
| Customer | JOIN rfqs → customers |
| Part number | JOIN rfqs |
| Drawing number | JOIN rfqs |
| Category | `idx_documents_category` |
| Uploader | JOIN users |
| Tags | `idx_doc_tags_search` |

### Search API
```
GET /api/documents?search=bracket&category=2d_drawing&rfq_id=X&page=1
```

## 7. Audit Architecture

### Tracked Actions
| Action | Trigger | Data Logged |
|--------|---------|-------------|
| uploaded | New document created | category, size, checksum |
| version_created | New version of existing | version number, reason |
| downloaded | File downloaded | user, role, IP, version |
| previewed | File content viewed | user, version |
| deleted | Document removed (admin) | file details |
| renamed | File renamed | old_name → new_name |
| locked | RFQ closed, files locked | rfq_id |
| unlocked | Admin override unlock | admin_override flag |
| approval_submitted | Sent for review | submitted_by |
| approval_completed | Review done | reviewer, status |
| tag_added | Tag applied | tag_type, tag_value |
| tag_removed | Tag removed | tag_type, tag_value |

### Compliance Requirements (ISO 9001 / IATF 16949)
- Complete traceability: who uploaded what, when, why
- Revision linkage to customer revisions
- Download log for controlled document access
- Version history with reason for change
- Locked state after RFQ closure (no post-submission changes)


---

## 8. Database Schema Summary

| Table | Purpose | Records |
|-------|---------|---------|
| documents | Master file registry | 1 per unique document |
| document_versions | Every version of every file | N per document |
| document_downloads | Audit: every download | 1 per download event |
| document_approvals | Approval workflow for cost sheets/quotations | 1 per approval cycle |
| document_tags | Searchable tags (customer, project, dept, etc.) | N per document |
| document_activity_logs | Complete audit trail | N per document |

### Key Constraints
- `document_versions(document_id, version_number)` UNIQUE
- `document_tags(document_id, tag_type, tag_value)` UNIQUE
- All tables have `company_id` for multi-tenancy

## 9. API Specifications

| Method | Endpoint | Purpose | Auth |
|--------|----------|---------|------|
| POST | /api/documents/upload | Upload file(s) | All (except viewer) |
| GET | /api/documents | List/search documents | All |
| GET | /api/documents/:id | Document metadata + versions | All |
| GET | /api/documents/:id/download | Download file | Management/Admin only |
| GET | /api/documents/:id/download?v=2 | Download specific version | Management/Admin only |
| GET | /api/documents/:id/versions | Version history | All |
| DELETE | /api/documents/:id | Delete document | Admin only |
| POST | /api/documents/:id/lock | Lock document | System/Admin |
| POST | /api/documents/:id/unlock | Unlock document | Admin only |
| POST | /api/documents/:id/approve | Submit for approval | Uploader |
| PUT | /api/documents/:id/approve | Review approval | Management/Admin |
| POST | /api/documents/:id/tags | Add tag | All (except viewer) |
| DELETE | /api/documents/:id/tags/:tagId | Remove tag | Owner/Admin |
| GET | /api/documents/metrics | Dashboard metrics | All |

### Upload Request (multipart/form-data)
```
file: File (binary)
rfq_id: string (optional)
category: FileCategory (required)
department_id: string (optional)
revision_id: string (optional)
upload_reason: string (optional)
linked_rfq_revision_id: string (optional)
```

### Upload Response
```json
{ "document_id": "uuid", "version": 1, "storage_path": "docs/..." }
```

## 10. Cloudflare R2 Integration

### Wrangler Config
```toml
[[r2_buckets]]
binding = "STORAGE"
bucket_name = "mfgcal-attachments"
# NO public access. All access via Worker.
```

### Upload Flow
```typescript
await storage.put(storagePath, arrayBuffer, {
  httpMetadata: { contentType: file.type }
});
```

### Download Flow
```typescript
const obj = await storage.get(storagePath);
return new Response(obj.body, {
  headers: {
    'Content-Type': mimeType,
    'Content-Disposition': `attachment; filename="${fileName}"`,
  }
});
```

### No Public URLs
- R2 bucket has no custom domain
- No `r2.dev` subdomain enabled
- All file access requires authenticated Worker request
- Download endpoint checks role before serving

## 11. UI Wireframes

### Documents Tab (in RFQ Detail)
```
┌──────────────────────────────────────────────────────────┐
│ Documents (14 files)            [Upload ↑] [Filter ▼]    │
├──────────────────────────────────────────────────────────┤
│ CATEGORY TABS                                             │
│ [All][Drawings][CAD][Feasibility][Quotation][Other]      │
├──────────────────────────────────────────────────────────┤
│ ┌────────────────────────────────────────────────────┐   │
│ │ 📄 Front_Bracket_Drawing.pdf        v3   2D Drawing│   │
│ │    Uploaded: Priya • 18 Jun • 1.2 MB • Rev L2     │   │
│ │    [View Versions]  [🔒 Mgmt Only]                 │   │
│ ├────────────────────────────────────────────────────┤   │
│ │ 📐 Bracket_Assembly.stp             v2   STEP File │   │
│ │    Uploaded: Amit • 16 Jun • 4.8 MB • Rev L1      │   │
│ │    [View Versions]  [🔒 Mgmt Only]                 │   │
│ ├────────────────────────────────────────────────────┤   │
│ │ 📊 Mfg_Feasibility.pdf              v1   Mfg Feas.│   │
│ │    Uploaded: Suresh • 19 Jun • 890 KB              │   │
│ │    [View Versions]  [🔒 Mgmt Only]                 │   │
│ └────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────┘
```

### Version History View
```
┌──────────────────────────────────────────────────────────┐
│ Front_Bracket_Drawing.pdf — Version History               │
├──────────────────────────────────────────────────────────┤
│ v3  │ 18 Jun │ Priya  │ 1.2 MB │ Rev L2 update │ [⬇]  │
│ v2  │ 15 Jun │ Priya  │ 1.1 MB │ Rev L1 correction │[⬇]│
│ v1  │ 10 Jun │ Priya  │ 980 KB │ Initial upload │ [⬇] │
├──────────────────────────────────────────────────────────┤
│ ⬇ = Download (Management/Admin only)                     │
│ All roles see version list but cannot download            │
└──────────────────────────────────────────────────────────┘
```

### Document Dashboard
```
┌──────────────────────────────────────────────────────────┐
│ Document Dashboard                                        │
├──────────────────────────────────────────────────────────┤
│ [Total: 847] [Storage: 2.3 GB] [This Week: 23] [Locked: 12]│
├──────────────────────────────────────────────────────────┤
│ RECENT UPLOADS              │ BY CATEGORY                │
│ Drawing_v3.pdf  • 2m ago    │ ████████ Drawings (320)    │
│ STEP_v2.stp    • 1h ago    │ ██████   CAD (210)         │
│ Quote_v1.pdf   • 3h ago    │ ████     Feasibility (140) │
│                              │ ███      Quotations (95)   │
└──────────────────────────────────────────────────────────┘
```

## 12. Document Approval Workflow

### States
```
Draft → Under Review → Approved → Obsolete
```

### Applicable Categories
- Cost Sheets
- Customer Quotations
- Technical Reports

### Flow
1. Uploader submits for review (`status = 'under_review'`)
2. Management/Admin reviews
3. Approved → document marked as official
4. If updated later → previous approved version marked `obsolete`

---

## File Manifest

| File | Lines | Purpose |
|---|---|---|
| `migrations/033_document_management.sql` | 110 | Schema: 6 tables with indexes |
| `src/lib/documents/service.ts` | 271 | Upload, download, versioning, search, lock, metrics |
| `src/lib/documents/DOCUMENT_ARCHITECTURE.md` | — | This document |
