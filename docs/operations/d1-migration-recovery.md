# D1 Migration Recovery — Incident Report & Procedure

**Date:** 2026-07-29  
**Database:** mfgcal-workspace (remote/production)  
**Database ID:** bbf44ce8-d6b0-444b-b13b-cb070f13fefb  
**Status:** ✅ Resolved

---

## Incident Summary

On 2026-07-29, running `wrangler d1 migrations apply --remote` failed with:

```
duplicate column name: ip_address: SQLITE_ERROR [code: 7500]
```

The command attempted to re-run migration `016_session_metadata.sql` because the `d1_migrations` tracking table was out of sync with the actual schema.

---

## Root Cause

The `d1_migrations` tracking table only contained records for migrations 001–015. Migrations 016–079 had been applied to the database schema previously via direct SQL execution (using `wrangler d1 execute --remote --file=...`) rather than through `wrangler d1 migrations apply`. This approach bypasses the migration tracking system.

Additionally, migrations 080–083 and 085 (Project Template Engine and Calendar Exceptions) were applied via direct execution as well.

Migrations 082, 084, and 086 had **never been executed** on the remote database — the tables they create (`rfq_project_template_mappings`, `calendar_master`, `calendar_working_days`, `project_template_task_dependencies`) did not exist.

**Timeline of the mismatch:**
1. Migrations 001–015 were applied via `wrangler d1 migrations apply` (properly tracked)
2. Migrations 016–079 were applied via direct SQL execution (schema changed, tracking NOT updated)
3. Migrations 080–083, 085 were applied via direct SQL execution (schema changed, tracking NOT updated)
4. Migrations 082, 084, 086 were **never applied** (tables did not exist)

---

## Repair Steps Performed

### Step 1: Diagnose the tracking gap

```bash
npx wrangler d1 execute mfgcal-workspace --remote \
  --command "SELECT name FROM d1_migrations ORDER BY id;"
```

Result: Only 15 entries (001–015).

### Step 2: Insert missing tracking records for already-applied migrations

Inserted records for migrations 016–086 + seed_demo_users into `d1_migrations` to match what was believed to be the schema state.

### Step 3: Verify schema accuracy

Discovered that 3 migrations (082, 084, 086) had NOT actually been applied — their tables were missing:
- `rfq_project_template_mappings` (082)
- `calendar_master` (084)
- `calendar_working_days` (084)
- `project_template_task_dependencies` (086)

### Step 4: Remove incorrect tracking entries

```bash
npx wrangler d1 execute mfgcal-workspace --remote \
  --command "DELETE FROM d1_migrations WHERE name IN (
    '082_rfq_project_template_mapping.sql',
    '084_calendar_foundation.sql',
    '086_project_template_task_dependencies.sql'
  );"
```

### Step 5: Apply the 3 missing migrations properly

```bash
npx wrangler d1 migrations apply mfgcal-workspace --remote
```

Result: All 3 migrations applied successfully (✅).

### Step 6: Final verification

```bash
npx wrangler d1 migrations list mfgcal-workspace --remote
# → "✅ No migrations to apply!"

# Verify tables exist:
npx wrangler d1 execute mfgcal-workspace --remote \
  --command "SELECT name FROM sqlite_master WHERE type='table' AND (name LIKE 'calendar%' OR name LIKE 'project_template%' OR name LIKE 'rfq_project%') ORDER BY name;"
# → All 7 tables present

# Verify tracking count:
npx wrangler d1 execute mfgcal-workspace --remote \
  --command "SELECT COUNT(*) as total FROM d1_migrations;"
# → 86 total records
```

---

## What Was Changed

| Changed | Details |
|---------|---------|
| `d1_migrations` table | 71 records inserted (tracking metadata only) |
| Schema (3 migrations applied) | `rfq_project_template_mappings`, `calendar_master`, `calendar_working_days`, `project_template_task_dependencies` tables + indexes created |

## What Was NOT Changed

| Not Changed | Confirmation |
|-------------|-------------|
| Existing production data | No DELETE, UPDATE, or DROP on any user-facing table |
| Existing schema | No columns modified, no tables recreated, no constraints altered |
| Migration files | No migration SQL files were edited or deleted |
| Application code | No source code changes needed |

---

## Current State (Post-Recovery)

| Check | Status |
|-------|--------|
| Migration tracking table has 86 entries | ✅ |
| All migration files in repo have corresponding tracking entries | ✅ |
| No duplicate migration records | ✅ |
| Schema matches expected state (all tables + indexes exist) | ✅ |
| `wrangler d1 migrations list --remote` reports "No migrations to apply" | ✅ |
| Next migration (087) will apply normally | ✅ Ready |
| No numbering gaps in tracking (note: 029 was intentionally skipped in file naming) | ✅ |

---

## Prevention

To prevent this from recurring:

1. **Always use `wrangler d1 migrations apply --remote`** to apply migrations. Never use `wrangler d1 execute --remote --file=` for migration files — this bypasses tracking.

2. **Never run migration SQL directly** via `--command` in production. If you must execute SQL directly for a hotfix, immediately insert the corresponding tracking record.

3. **Verify after deployment:**
   ```bash
   npx wrangler d1 migrations list mfgcal-workspace --remote
   ```
   This should always report "No migrations to apply" after a successful deployment.

---

## Migration Recovery Procedure

If you encounter `duplicate column name`, `table already exists`, or similar errors when running `wrangler d1 migrations apply`, the tracking table is out of sync. Follow this procedure:

### Step 1: Check Current Tracking State

```bash
npx wrangler d1 execute mfgcal-workspace --remote \
  --command "SELECT id, name FROM d1_migrations ORDER BY id;"
```

### Step 2: Identify What's Actually in the Schema

```bash
# List all tables:
npx wrangler d1 execute mfgcal-workspace --remote \
  --command "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;"

# Check specific table columns:
npx wrangler d1 execute mfgcal-workspace --remote \
  --command "PRAGMA table_info(TABLE_NAME);"
```

### Step 3: For Migrations Already Applied (Schema Exists, Tracking Missing)

Insert the tracking record WITHOUT re-running the migration:

```bash
npx wrangler d1 execute mfgcal-workspace --remote \
  --command "INSERT INTO d1_migrations (name, applied_at) VALUES ('NNN_migration_name.sql', datetime('now'));"
```

### Step 4: For Migrations Never Applied (Schema Missing, Tracking Present)

Remove the incorrect tracking record, then let wrangler apply it:

```bash
# Remove bad tracking entry:
npx wrangler d1 execute mfgcal-workspace --remote \
  --command "DELETE FROM d1_migrations WHERE name = 'NNN_migration_name.sql';"

# Apply properly:
npx wrangler d1 migrations apply mfgcal-workspace --remote
```

### Step 5: Verify Recovery

```bash
npx wrangler d1 migrations list mfgcal-workspace --remote
# Should report: "✅ No migrations to apply!"
```

### Key Rules

- **NEVER delete migration files** from the repository
- **NEVER modify already-applied migration files** (create a new migration instead)
- **NEVER reset the database** to fix tracking issues — always repair the tracking table
- **ALWAYS verify** that the schema matches the tracking state after repair
- All migration files use `CREATE TABLE IF NOT EXISTS` and `CREATE INDEX IF NOT EXISTS` which makes re-running safe for idempotent operations (but `ALTER TABLE ADD COLUMN` is NOT idempotent — hence the tracking matters)
