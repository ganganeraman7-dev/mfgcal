# Security Verification Report

**Date:** 2026-06-17  
**Scope:** All uploaded file storage and download paths  
**Status:** ✅ SECURED

---

## Executive Summary

All uploaded files (drawings, RFQ attachments, quotations, costing documents) are now protected with private storage, signed URLs, ownership verification, and workspace validation. No public URLs exist for any stored file.

---

## Protected File Types

| File Type | Storage Path Pattern | Endpoint |
|-----------|---------------------|----------|
| Drawings (.dwg, .dxf, .step, .stp) | `rfq/{rfqId}/{uuid}-{filename}` | `/workspace/rfqs/[id]/attachments/[attachmentId]` |
| RFQ Attachments (.pdf, .xlsx, .docx, .zip) | `rfq/{rfqId}/{uuid}-{filename}` | `/workspace/rfqs/[id]/attachments/[attachmentId]` |
| Quotations | `rfq/{rfqId}/{uuid}-{filename}` | `/workspace/rfqs/[id]/attachments/[attachmentId]` |
| Costing Documents (review files) | `rfq/{rfqId}/{uuid}-{filename}` | `/workspace/rfqs/[id]/review-files/[fileId]` |

---

## Security Controls Implemented

### 1. Private Storage Only ✅
- **R2 bucket:** `mfgcal-attachments` has no public access domain configured
- **No custom domain** bound to the bucket
- **No public URL** exists — bucket is only accessible through Workers bindings
- **wrangler.toml** documents this restriction explicitly

### 2. Signed URLs ✅
- HMAC-SHA256 signed tokens with 5-minute expiry
- Token includes: storage key, attachment ID, user ID, expiry timestamp
- Two-step flow: ownership check → signed redirect → token-validated streaming
- Token is validated for signature integrity AND expiry before file access

### 3. Ownership Verification ✅
- **RFQ Attachments:** SQL JOIN validates `rfq_attachments.rfq_id → rfqs.user_id = current_user`
- **Review Attachments:** SQL JOIN validates `rfq_review_attachments → rfq_review_categories → rfqs.user_id = current_user`
- User A cannot download User B's files even with a valid session

### 4. Workspace Validation ✅
- All queries filter through the RFQ ownership chain to the workspace owner
- No direct access to R2 objects without passing through the ownership chain
- Both `rfq_id` and `user_id` must match simultaneously

### 5. RBAC Integration ✅
- `can(user.role, 'attachments', 'download')` checked before any file access
- Only roles with `download` permission on `attachments` resource can access files
- `viewer` role has download permission; roles without it are blocked

---

## Security Headers Applied

All file download responses include:

```
Cache-Control: no-store, no-cache, must-revalidate, private
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Content-Security-Policy: default-src 'none'
```

Additionally, Cloudflare Pages `_headers` file enforces:
- No caching on all `/workspace/rfqs/*/attachments/*` routes
- No caching on all `/workspace/rfqs/*/review-files/*` routes

---

## Attack Vector Mitigation

| Attack | Mitigation |
|--------|-----------|
| Direct R2 URL access | Bucket has no public URL; only accessible via Worker binding |
| URL sharing/leaking | Signed tokens expire in 5 minutes |
| Token replay by different user | Token is bound to `userId`; verified against session |
| Token tampering | HMAC-SHA256 signature verification |
| IDOR (Insecure Direct Object Reference) | Ownership JOIN ensures user can only access their own RFQ files |
| Cross-workspace access | All queries filter through `rfqs.user_id = ?` |
| Browser caching sensitive files | `no-store` cache headers prevent disk/memory caching |
| Clickjacking | `X-Frame-Options: DENY` prevents embedding |
| MIME sniffing | `X-Content-Type-Options: nosniff` prevents type confusion |

---

## Files Modified

| File | Change |
|------|--------|
| `src/lib/storage.ts` | New — signed URL generation, token verification, ownership queries |
| `src/pages/workspace/rfqs/[id]/attachments/[attachmentId].ts` | Rewritten — signed URL flow replaces direct R2 streaming |
| `src/pages/workspace/rfqs/[id]/review-files/[fileId].ts` | New — secure review/costing file downloads |
| `wrangler.toml` | Added public access prevention documentation |
| `public/_headers` | Added no-cache headers for file routes |

---

## Verification Checklist

- [x] R2 bucket has no public access URL
- [x] All file downloads require authenticated session
- [x] All file downloads require RBAC permission check
- [x] All file downloads verify RFQ ownership (user_id match)
- [x] Signed tokens expire after 5 minutes
- [x] Token signature uses HMAC-SHA256
- [x] Token is bound to specific user, file, and storage key
- [x] Security headers prevent caching and framing
- [x] Audit logging tracks all file downloads
- [x] Review/costing attachments follow same security model as RFQ attachments
