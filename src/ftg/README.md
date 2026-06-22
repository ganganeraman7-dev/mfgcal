# FTG Development Portal

Self-contained module. To remove FTG and revert to RFQ-only:

1. Delete this folder (`src/ftg/`)
2. Delete `src/pages/workspace/ftg/`
3. Delete `prisma/schema.prisma`
4. Delete `migrations/022_ftg_portal.sql`
5. Remove `ftgWorkspace` import from `src/lib/workspaces.ts`

Shared modules (auth, settings, notifications) remain unaffected.
