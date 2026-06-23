globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as canManageTeam, A as ASSIGNABLE_ACCESS_TYPES, a as ACCESS_TYPE_LABELS } from '../../chunks/rbac_kD9lRziG.mjs';
import { l as logAudit, g as getClientIp } from '../../chunks/audit_Da4RSEQ0.mjs';
import { s as sendEmail } from '../../chunks/email_C11lvzjh.mjs';
export { renderers } from '../../renderers.mjs';

const prerender = false;
function generateId() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 32);
}
const POST = async ({ locals, request }) => {
  const user = locals.user;
  const db = locals.runtime.env.DB;
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!canManageTeam(user.role)) return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: { "Content-Type": "application/json" } });
  if (!user.company_id) return new Response(JSON.stringify({ error: "No company workspace" }), { status: 400, headers: { "Content-Type": "application/json" } });
  const body = await request.json();
  const email = body.email?.trim()?.toLowerCase();
  const access_type = body.access_type || "read_only";
  if (!email || !email.includes("@")) return new Response(JSON.stringify({ error: "Valid email required" }), { status: 400, headers: { "Content-Type": "application/json" } });
  if (!ASSIGNABLE_ACCESS_TYPES.includes(access_type)) return new Response(JSON.stringify({ error: "Invalid access type" }), { status: 400, headers: { "Content-Type": "application/json" } });
  const existing = await db.prepare("SELECT id FROM users WHERE email = ? AND company_id = ?").bind(email, user.company_id).first();
  if (existing) return new Response(JSON.stringify({ error: "User is already a member" }), { status: 409, headers: { "Content-Type": "application/json" } });
  const pendingInvite = await db.prepare("SELECT id FROM invitations WHERE email = ? AND company_id = ? AND status = 'pending' AND expires_at > datetime('now')").bind(email, user.company_id).first();
  if (pendingInvite) return new Response(JSON.stringify({ error: "Invitation already pending" }), { status: 409, headers: { "Content-Type": "application/json" } });
  const id = generateId();
  const expires_at = new Date(Date.now() + 7 * 24 * 60 * 60 * 1e3).toISOString();
  await db.prepare("INSERT INTO invitations (id, company_id, email, role, access_type, invited_by, status, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(id, user.company_id, email, access_type, access_type, user.id, "pending", expires_at).run();
  await logAudit(db, { userId: user.id, userEmail: user.email, action: "team.invited", entityType: "invitation", entityId: id, newValue: { email, access_type }, ipAddress: getClientIp(request) });
  const inviteUrl = new URL("/workspace/invite/accept", request.url);
  inviteUrl.searchParams.set("token", id);
  const brevoKey = locals.runtime.env.BREVO_API_KEY;
  const companyName = user.company || "a manufacturing workspace";
  if (brevoKey) {
    await sendEmail(brevoKey, {
      to: email,
      subject: `You're invited to join ${companyName} on MfgCal`,
      html: `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;padding:24px">
        <h2 style="margin:0 0 8px">You've been invited!</h2>
        <p style="color:#666;margin:0 0 20px">${user.name} has invited you to join <strong>${companyName}</strong> as <strong>${ACCESS_TYPE_LABELS[access_type] || access_type}</strong>.</p>
        <a href="${inviteUrl.toString()}" style="display:inline-block;padding:12px 24px;background:#6366f1;color:white;text-decoration:none;border-radius:8px;font-weight:600">Accept Invitation</a>
        <p style="color:#999;font-size:13px;margin-top:20px">This invitation expires in 7 days.</p>
      </div>`
    });
  }
  return new Response(JSON.stringify({ success: true, invitation_id: id, invite_url: inviteUrl.toString() }), { headers: { "Content-Type": "application/json" } });
};
const DELETE = async ({ locals, request }) => {
  const user = locals.user;
  const db = locals.runtime.env.DB;
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!canManageTeam(user.role)) return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: { "Content-Type": "application/json" } });
  const body = await request.json();
  const invitationId = body.invitation_id;
  if (!invitationId) return new Response(JSON.stringify({ error: "invitation_id required" }), { status: 400, headers: { "Content-Type": "application/json" } });
  await db.prepare("UPDATE invitations SET status = 'revoked' WHERE id = ? AND company_id = ?").bind(invitationId, user.company_id).run();
  return new Response(JSON.stringify({ success: true }), { headers: { "Content-Type": "application/json" } });
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  DELETE,
  POST,
  prerender
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
