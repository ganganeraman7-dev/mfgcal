# FTG Security Architecture

## Authentication

- **Password hashing**: Argon2id via Web Crypto (existing auth module)
- **Password policy**: Min 10 chars, uppercase, lowercase, number, special character
- **Account lockout**: 5 failed attempts → 15-minute lockout
- **Session timeout**: 60 minutes of inactivity
- **Secure cookies**: HttpOnly, Secure, SameSite=Strict
- **Password reset**: Cryptographic tokens with expiry, single-use

## Authorization (RBAC)

| Role | Scope |
|------|-------|
| Super Admin | Full system access |
| Admin | Full company access |
| Project Engineer | Create/edit projects & FTGs |
| Tooling Engineer | Edit FTGs, upload documents |
| Management | View all, approve only |
| Vendor Admin | Own vendor's assigned projects/FTGs |
| Vendor User | View & upload on assigned FTGs |

**Enforcement**: Every API endpoint verifies authentication → organization access → role permission. No frontend-only checks.

Module: `src/ftg/rbac.ts`

## Data Isolation

Vendor users are restricted at the **database query level**:
- Can only see FTGs assigned to their `vendor_id`
- Can only see projects containing their assigned FTGs
- Can only access documents attached to their FTG activities
- Cannot see other vendors, internal data, or unassigned projects

Module: `src/ftg/data-isolation.ts`

## Audit Logging

Every tracked action creates a log entry:

| Category | Actions |
|----------|---------|
| Auth | login, logout, login_failed, password_reset |
| Projects | created, updated, deleted, archived |
| FTGs | created, updated, deleted, status_changed |
| Activities | created, updated, completed |
| Vendors | created, updated, deleted |
| Files | uploaded, downloaded, deleted |
| Users | invited, role_changed, removed |

Fields: user_id, action, resource, resource_id, details (JSON), ip_address, timestamp

Module: `src/ftg/audit.ts`

## Security Headers

Applied to all responses:
- `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`
- `Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; ...`
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `X-XSS-Protection: 1; mode=block`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`

Module: `src/ftg/security.ts`

## File Security

- **Allowed types**: PDF, Office docs, images, CAD (DWG/DXF/STEP/STL), archives
- **Validation**: Extension whitelist + MIME type check + magic byte verification
- **Size limit**: 25 MB per file
- **Filename sanitization**: Strip dangerous characters, limit length
- **Storage**: Secure keys with company-scoped paths in R2 (no public access)

Module: `src/ftg/file-security.ts`

## Data Protection

- **Soft deletes**: `deleted_at` column on all FTG tables — records are never permanently destroyed
- **Activity history**: `ftg_activity_history` table tracks all changes with user attribution
- **Version tracking**: Audit logs store old/new values for change detection
- **Database backups**: D1 automatic point-in-time recovery

## Notification Security

- Password reset tokens: Cryptographically random, single-use, 1-hour expiry
- Email tokens: Never exposed in frontend code
- Session tokens: UUID-based, stored server-side only

## Environment Security

- Secrets in Cloudflare Workers environment variables (not in code)
- Database credentials: D1 binding (not connection strings)
- R2 bucket: No public access, all file access mediated through Workers
- Frontend never sees API keys, database credentials, or internal tokens

## Database Schema

```
login_attempts     — tracks failed logins for lockout
ftg_audit_logs     — comprehensive action audit trail
users.ftg_role     — FTG-specific role per user
users.vendor_id    — links vendor users to their vendor
*.deleted_at       — soft delete on all FTG tables
```

Migration: `migrations/024_ftg_security.sql`
