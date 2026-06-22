To completely remove FTG Development Portal and revert to RFQ-only, delete these files/folders:

1. src/ftg/ (entire folder)
2. src/pages/workspace/ftg/ (entire folder)
3. prisma/schema.prisma
4. prisma/ folder if empty
5. migrations/022_ftg_portal.sql

Then edit src/lib/workspaces.ts:
- Remove: import { ftgWorkspace } from '../ftg/workspace';
- Change: export const workspaces: Workspace[] = [rfqWorkspace, ftgWorkspace];
- To: export const workspaces: Workspace[] = [rfqWorkspace];

Uninstall Prisma:
- npm uninstall prisma @prisma/client @prisma/adapter-d1

Drop FTG tables from D1:
DROP TABLE IF EXISTS ftg_activity_history;
DROP TABLE IF EXISTS ftg_activity_documents;
DROP TABLE IF EXISTS ftg_activities;
DROP TABLE IF EXISTS ftg_documents;
DROP TABLE IF EXISTS ftgs;
DROP TABLE IF EXISTS vendor_users;
DROP TABLE IF EXISTS vendors;
DROP TABLE IF EXISTS ftg_projects;
