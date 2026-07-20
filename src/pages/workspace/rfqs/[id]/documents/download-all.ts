import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { resolveAccessType } from '../../../../../lib/rbac';
import { ZipBuilder } from '../../../../../lib/zip-builder';

/** Map department_code to folder name in the ZIP */
const DEPT_CODE_TO_FOLDER: Record<string, string> = {
  PD: 'Product Development',
  MFG_ENG: 'Manufacturing Engineering',
  TOOL_ENG: 'Tool Engineering',
  MATERIAL: 'Material',
  SOURCING: 'Sourcing',
  PRICING: 'Customer Pricing',
  MGMT: 'Management',
};

export const GET: APIRoute = async ({ params, locals }) => {
  const db = env.DB;
  const storage = env.STORAGE;
  const user = locals.user;

  if (!user) return new Response('Unauthorized', { status: 401 });

  const rfqId = params.id;
  if (!rfqId) return new Response('Missing RFQ ID', { status: 400 });

  const companyId = user.company_id;
  if (!companyId) return new Response('No company context', { status: 403 });

  const userAccessType = resolveAccessType(user);

  // All RFQ workflow participants can download all documents.
  // System roles + any department configured in the active workflow template.
  const SYSTEM_PARTICIPANT_TYPES = ['admin', 'management', 'business_development', 'product_development', 'customer_pricing'];
  let isWorkflowParticipant = SYSTEM_PARTICIPANT_TYPES.includes(userAccessType);
  if (!isWorkflowParticipant) {
    const DEPT_REVIEWER_ROLES = ['manufacturing_engineering', 'tool_engineering', 'material', 'sourcing'];
    try {
      // NOTE: workflow_template_steps.department_id is NOT a FK to departments.id.
      // Resolution goes through wts.department_name directly.
      const r = await db.prepare(
        `SELECT COUNT(*) as cnt FROM workflow_template_steps wts
         JOIN workflow_templates wt ON wts.template_id = wt.id
         WHERE wt.company_id = ? AND wt.is_active = 1
           AND LOWER(REPLACE(wts.department_name, ' ', '_')) = ?`
      ).bind(companyId, userAccessType).first<{ cnt: number }>();
      isWorkflowParticipant = (r?.cnt || 0) > 0 || DEPT_REVIEWER_ROLES.includes(userAccessType);
    } catch {
      isWorkflowParticipant = DEPT_REVIEWER_ROLES.includes(userAccessType);
    }
  }

  if (!isWorkflowParticipant) {
    return new Response('Forbidden: You do not have access to download documents', { status: 403 });
  }

  // Verify RFQ belongs to company and get RFQ number
  const rfq = await db.prepare(
    'SELECT id, rfq_number FROM rfqs WHERE id = ? AND company_id = ?'
  ).bind(rfqId, companyId).first<{ id: string; rfq_number: string }>();

  if (!rfq) return new Response('RFQ not found', { status: 404 });

  // Fetch all documents for this RFQ with department info
  const { results: docs } = await db.prepare(
    `SELECT d.*, dept.department_code, dept.department_name
     FROM documents d
     LEFT JOIN departments dept ON d.department_id = dept.id
     WHERE d.rfq_id = ? AND d.company_id = ?
     ORDER BY d.source_type, dept.sort_order, d.created_at`
  ).bind(rfqId, companyId).all<any>();

  if (!docs || docs.length === 0) {
    return new Response('No documents found for this RFQ', { status: 404 });
  }

  // Build ZIP
  const zip = new ZipBuilder();

  // Track file names per folder to handle duplicates
  const folderFileNames: Record<string, Set<string>> = {};

  for (const doc of docs) {
    // Determine folder
    let folder: string;
    if (doc.source_type === 'customer') {
      folder = 'Customer Documents';
    } else if (doc.department_code && DEPT_CODE_TO_FOLDER[doc.department_code]) {
      folder = DEPT_CODE_TO_FOLDER[doc.department_code];
    } else if (doc.department_name) {
      folder = doc.department_name;
    } else {
      folder = 'Other';
    }

    // Handle duplicate file names within the same folder
    if (!folderFileNames[folder]) folderFileNames[folder] = new Set();
    let fileName = doc.original_name || doc.file_name;
    if (folderFileNames[folder].has(fileName)) {
      const dotIdx = fileName.lastIndexOf('.');
      const base = dotIdx > 0 ? fileName.slice(0, dotIdx) : fileName;
      const extPart = dotIdx > 0 ? fileName.slice(dotIdx) : '';
      let counter = 2;
      while (folderFileNames[folder].has(`${base}_${counter}${extPart}`)) counter++;
      fileName = `${base}_${counter}${extPart}`;
    }
    folderFileNames[folder].add(fileName);

    // Fetch from R2
    const object = await storage.get(doc.storage_path);
    if (!object) continue; // Skip missing files

    const data = new Uint8Array(await object.arrayBuffer());
    zip.addFile(`${folder}/${fileName}`, data);
  }

  const zipBuffer = zip.build();
  const rfqNumber = rfq.rfq_number || rfqId.slice(0, 8);

  return new Response(zipBuffer, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="RFQ_${rfqNumber}_documents.zip"`,
      'Content-Length': String(zipBuffer.byteLength),
      'Cache-Control': 'no-store',
    },
  });
};
