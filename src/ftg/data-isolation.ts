// FTG Data Isolation — Enforces vendor-scoped access at query level
import { isVendorRole, type FtgRole } from './rbac';

export interface FtgUser {
  id: string;
  company_id: string;
  ftg_role: FtgRole;
  vendor_id?: string | null;
}

// Returns SQL WHERE clause + params that enforce data isolation
export function projectAccessFilter(user: FtgUser): { where: string; params: any[] } {
  if (isVendorRole(user.ftg_role)) {
    // Vendor users can only see projects that have FTGs assigned to their vendor
    return {
      where: 'p.id IN (SELECT f.project_id FROM ftgs f WHERE f.vendor_id = ?)',
      params: [user.vendor_id],
    };
  }
  // Internal users see all company projects
  return { where: 'p.company_id = ?', params: [user.company_id] };
}

export function ftgAccessFilter(user: FtgUser): { where: string; params: any[] } {
  if (isVendorRole(user.ftg_role)) {
    // Vendor users only see FTGs assigned to their vendor
    return { where: 'f.vendor_id = ?', params: [user.vendor_id] };
  }
  return { where: 'f.company_id = ?', params: [user.company_id] };
}

export function documentAccessFilter(user: FtgUser): { where: string; params: any[] } {
  if (isVendorRole(user.ftg_role)) {
    // Vendor users only see documents attached to their assigned FTG activities
    return {
      where: `d.id IN (
        SELECT ad.document_id FROM ftg_activity_documents ad
        JOIN ftg_activities a ON a.id = ad.activity_id
        JOIN ftgs f ON f.id = a.ftg_id
        WHERE f.vendor_id = ?
      ) OR d.uploaded_by = ?`,
      params: [user.vendor_id, user.id],
    };
  }
  return { where: 'd.company_id = ?', params: [user.company_id] };
}

export function vendorAccessFilter(user: FtgUser): { where: string; params: any[] } {
  if (isVendorRole(user.ftg_role)) {
    // Vendor users only see their own vendor
    return { where: 'v.id = ?', params: [user.vendor_id] };
  }
  return { where: 'v.company_id = ?', params: [user.company_id] };
}

// Verify a specific entity belongs to user's access scope
export async function verifyProjectAccess(db: D1Database, user: FtgUser, projectId: string): Promise<boolean> {
  if (isVendorRole(user.ftg_role)) {
    const row = await db.prepare(
      'SELECT 1 FROM ftgs WHERE project_id = ? AND vendor_id = ? LIMIT 1'
    ).bind(projectId, user.vendor_id).first();
    return !!row;
  }
  const row = await db.prepare(
    'SELECT 1 FROM ftg_projects WHERE id = ? AND company_id = ? LIMIT 1'
  ).bind(projectId, user.company_id).first();
  return !!row;
}

export async function verifyFtgAccess(db: D1Database, user: FtgUser, ftgId: string): Promise<boolean> {
  if (isVendorRole(user.ftg_role)) {
    const row = await db.prepare(
      'SELECT 1 FROM ftgs WHERE id = ? AND vendor_id = ? LIMIT 1'
    ).bind(ftgId, user.vendor_id).first();
    return !!row;
  }
  const row = await db.prepare(
    'SELECT 1 FROM ftgs WHERE id = ? AND company_id = ? LIMIT 1'
  ).bind(ftgId, user.company_id).first();
  return !!row;
}

export async function verifyDocumentAccess(db: D1Database, user: FtgUser, documentId: string): Promise<boolean> {
  if (isVendorRole(user.ftg_role)) {
    const row = await db.prepare(
      `SELECT 1 FROM ftg_documents d WHERE d.id = ? AND (
        d.uploaded_by = ? OR d.id IN (
          SELECT ad.document_id FROM ftg_activity_documents ad
          JOIN ftg_activities a ON a.id = ad.activity_id
          JOIN ftgs f ON f.id = a.ftg_id WHERE f.vendor_id = ?
        )
      ) LIMIT 1`
    ).bind(documentId, user.id, user.vendor_id).first();
    return !!row;
  }
  const row = await db.prepare(
    'SELECT 1 FROM ftg_documents WHERE id = ? AND company_id = ? LIMIT 1'
  ).bind(documentId, user.company_id).first();
  return !!row;
}
