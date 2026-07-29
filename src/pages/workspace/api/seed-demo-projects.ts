/**
 * Seed Demo Projects — API Endpoint
 *
 * Creates demo project instances from the MAHINDRA template using the
 * legitimate createProjectFromTemplate flow. Requires that migration 089
 * has been run (calendar + template milestones + dependencies exist).
 *
 * POST /workspace/api/seed-demo-projects
 * Body: { action: 'seed' }
 *
 * Admin-only. Idempotent — skips creation if projects already exist.
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { isOwnerOrAdmin } from '../../../lib/rbac';
import { createProjectFromTemplate } from '../../../lib/project-instance/project-instance-service';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/** Demo projects to seed — realistic automotive manufacturing projects */
const DEMO_PROJECTS = [
  { name: 'Chassis Bracket Assembly — XUV700', description: 'EV chassis mounting brackets for Mahindra XUV700 platform', start_date: '2026-06-02' },
  { name: 'Engine Mount Bracket — Thar', description: 'Heavy-duty engine mounting components for next-gen Thar', start_date: '2026-06-16' },
  { name: 'Battery Tray — XEV 9e', description: 'Electric vehicle battery enclosure tray for Born Electric platform', start_date: '2026-05-12' },
  { name: 'Door Hinge Assembly — Scorpio N', description: 'Upper and lower door hinge assemblies', start_date: '2026-07-01' },
  { name: 'Cross Member — Bolero Neo', description: 'Front cross member structural component', start_date: '2026-04-14' },
  { name: 'Seat Frame Bracket — XUV 3XO', description: 'Front seat frame mounting brackets', start_date: '2026-07-14' },
  { name: 'Suspension Tower — XUV400 EV', description: 'Front suspension strut tower assembly', start_date: '2026-05-26' },
  { name: 'Steering Column Bracket — Thar Roxx', description: 'Steering column support bracket', start_date: '2026-08-04' },
];

export const POST: APIRoute = async ({ locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;
  const userId = user.id;
  const userEmail = user.email || '';

  // Check if projects already exist (idempotent)
  const existing = await db.prepare(
    `SELECT COUNT(*) as count FROM projects WHERE company_id = ?`
  ).bind(companyId).first<{ count: number }>();

  if (existing && existing.count > 0) {
    return json({
      success: true,
      message: `${existing.count} projects already exist. Skipping seed.`,
      projects_created: 0,
      projects_existing: existing.count,
    });
  }

  // Verify prerequisites: calendar exists
  const calendar = await db.prepare(
    `SELECT id FROM calendar_master WHERE company_id = ? AND is_default = 1 AND is_active = 1 LIMIT 1`
  ).bind(companyId).first<{ id: string }>();

  if (!calendar) {
    return json({ success: false, error: 'No default calendar found. Run migration 089 first.' }, 422);
  }

  // Verify prerequisites: template has milestones
  const template = await db.prepare(
    `SELECT id FROM project_templates WHERE company_id = ? AND is_active = 1 LIMIT 1`
  ).bind(companyId).first<{ id: string }>();

  if (!template) {
    return json({ success: false, error: 'No active project template found.' }, 422);
  }

  const milestoneCount = await db.prepare(
    `SELECT COUNT(*) as count FROM project_template_milestones WHERE project_template_id = ? AND company_id = ? AND is_active = 1`
  ).bind(template.id, companyId).first<{ count: number }>();

  if (!milestoneCount || milestoneCount.count === 0) {
    return json({ success: false, error: 'Template has no milestones. Run migration 089 first.' }, 422);
  }

  // Create projects
  const results: { name: string; success: boolean; project_number?: string; error?: string }[] = [];

  for (const project of DEMO_PROJECTS) {
    const result = await createProjectFromTemplate(db, companyId, userId, userEmail, {
      template_id: template.id,
      project_name: project.name,
      description: project.description,
      calendar_id: calendar.id,
      start_date: project.start_date,
      deadline: null,
    });

    if (result.success) {
      results.push({
        name: project.name,
        success: true,
        project_number: result.data?.project?.project_number,
      });
    } else {
      results.push({
        name: project.name,
        success: false,
        error: result.error,
      });
    }
  }

  const created = results.filter(r => r.success).length;
  const failed = results.filter(r => !r.success).length;

  return json({
    success: failed === 0,
    message: `Created ${created} projects${failed > 0 ? `, ${failed} failed` : ''}.`,
    projects_created: created,
    projects_failed: failed,
    details: results,
  }, failed === 0 ? 200 : 207);
};
