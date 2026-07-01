import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { canManageTeam, ROLE_LABELS, type Role } from '../../lib/rbac';
import { sendEmail } from '../../lib/email';

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  const db = env.DB;
  const brevoKey = env.BREVO_API_KEY;
  if (!user || !canManageTeam(user.role)) return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { 'Content-Type': 'application/json' } });

  const { invitation_id } = await request.json() as any;
  if (!invitation_id) return new Response(JSON.stringify({ error: 'Missing id' }), { status: 400, headers: { 'Content-Type': 'application/json' } });

  const inv = await db.prepare("SELECT * FROM invitations WHERE id = ? AND company_id = ? AND status = 'pending'").bind(invitation_id, user.company_id).first<any>();
  if (!inv) return new Response(JSON.stringify({ error: 'Invitation not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });

  // Extend expiry by 7 more days
  const newExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  await db.prepare("UPDATE invitations SET expires_at = ? WHERE id = ?").bind(newExpiry, invitation_id).run();

  // Resend email
  const inviteUrl = new URL('/workspace/invite/accept', request.url);
  inviteUrl.searchParams.set('token', invitation_id);
  const companyName = user.company || 'a workspace';

  if (brevoKey) {
    await sendEmail(brevoKey, {
      to: inv.email,
      subject: `Reminder: You're invited to join ${companyName} on MfgCal`,
      html: `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;padding:24px">
        <h2 style="margin:0 0 8px">Friendly reminder!</h2>
        <p style="color:#666;margin:0 0 20px">${user.name} invited you to join <strong>${companyName}</strong> as <strong>${ROLE_LABELS[inv.role as Role] || inv.role}</strong>.</p>
        <a href="${inviteUrl.toString()}" style="display:inline-block;padding:12px 24px;background:#6366f1;color:white;text-decoration:none;border-radius:8px;font-weight:600">Accept Invitation</a>
        <p style="color:#999;font-size:13px;margin-top:20px">This invitation expires in 7 days.</p>
      </div>`,
    });
  }

  return new Response(JSON.stringify({ success: true }), { headers: { 'Content-Type': 'application/json' } });
};
