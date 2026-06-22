globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, r as renderTemplate, d as renderComponent, F as Fragment, g as renderHead, b as addAttribute } from '../../../chunks/astro/server_BaikB3hC.mjs';
import { createSession, getSessionCookie, createInvitedUser } from '../../../chunks/auth_DRj2xFr9.mjs';
/* empty css                                       */
export { renderers } from '../../../renderers.mjs';

var __freeze = Object.freeze;
var __defProp = Object.defineProperty;
var __template = (cooked, raw) => __freeze(__defProp(cooked, "raw", { value: __freeze(cooked.slice()) }));
var _a;
const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const db = Astro2.locals.runtime.env.DB;
  const token = Astro2.url.searchParams.get("token");
  let error = "";
  let success = "";
  let invitation = null;
  let company = null;
  let mode = token ? "invitation" : "code";
  if (token) {
    invitation = await db.prepare("SELECT * FROM invitations WHERE id = ? AND status = 'pending'").bind(token).first();
    if (!invitation) error = "Invitation not found or already used.";
    else if (new Date(invitation.expires_at) < /* @__PURE__ */ new Date()) error = "Invitation has expired.";
    else company = await db.prepare("SELECT name FROM companies WHERE id = ?").bind(invitation.company_id).first();
  }
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const action = form.get("action")?.toString();
    if (action === "accept_invite" && invitation && !error) {
      const name = form.get("name")?.toString().trim() || "";
      const password = form.get("password")?.toString() || "";
      if (!name) error = "Name is required.";
      else if (password.length < 8) error = "Password must be at least 8 characters.";
      else {
        const existingUser = await db.prepare("SELECT id FROM users WHERE email = ?").bind(invitation.email).first();
        if (existingUser) {
          await db.prepare("UPDATE users SET company_id = ?, role = ?, department = ? WHERE id = ?").bind(invitation.company_id, invitation.role, invitation.department, existingUser.id).run();
          await db.prepare("UPDATE invitations SET status = 'accepted', accepted_at = datetime('now') WHERE id = ?").bind(token).run();
          const session = await createSession(db, existingUser.id, Astro2.request);
          return new Response(null, { status: 302, headers: { Location: "/workspace", "Set-Cookie": getSessionCookie(session.id) } });
        } else {
          const user = await createInvitedUser(db, invitation.email, password, name, invitation.company_id, invitation.role, invitation.department);
          await db.prepare("UPDATE invitations SET status = 'accepted', accepted_at = datetime('now') WHERE id = ?").bind(token).run();
          await db.prepare("UPDATE users SET onboarding_completed = 1 WHERE id = ?").bind(user.id).run();
          const session = await createSession(db, user.id, Astro2.request);
          return new Response(null, { status: 302, headers: { Location: "/workspace", "Set-Cookie": getSessionCookie(session.id) } });
        }
      }
    }
    if (action === "join_by_code") {
      const name = form.get("name")?.toString().trim() || "";
      const email = form.get("email")?.toString().trim().toLowerCase() || "";
      const code = form.get("join_code")?.toString().trim().toUpperCase() || "";
      const password = form.get("password")?.toString() || "";
      if (!name || !email || !code || !password) error = "All fields are required.";
      else if (password.length < 8) error = "Password must be at least 8 characters.";
      else {
        const comp = await db.prepare("SELECT id, name FROM companies WHERE join_code = ?").bind(code).first();
        if (!comp) error = "Invalid company code. Check with your workspace owner.";
        else {
          const existing = await db.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
          if (existing) error = "An account with this email already exists. Please sign in.";
          else {
            const reqId = crypto.randomUUID();
            await db.prepare("INSERT INTO access_requests (id, email, name, company_id) VALUES (?, ?, ?, ?)").bind(reqId, email, name, comp.id).run();
            success = `Request sent to ${comp.name}! The workspace owner will review and approve your access.`;
            mode = "code";
          }
        }
      }
    }
  }
  return renderTemplate(_a || (_a = __template([`<html lang="en" data-astro-cid-adeiv2qx><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Join Workspace \u2014 MfgCal</title><script>(function(){if(localStorage.getItem('theme')==='light')document.documentElement.classList.add('light')})()<\/script>`, `</head><body data-astro-cid-adeiv2qx><div class="card" data-astro-cid-adeiv2qx> <h1 data-astro-cid-adeiv2qx>Join a Workspace</h1> <p class="sub" data-astro-cid-adeiv2qx>Join your team's manufacturing workspace</p> `, " ", " ", " ", ` <p style="margin-top:1.5rem;text-align:center" data-astro-cid-adeiv2qx> <a href="/workspace/signup" data-astro-cid-adeiv2qx>Create new workspace</a> \xB7 <a href="/workspace/login" data-astro-cid-adeiv2qx>Sign in</a> </p> </div> <script>
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('panel-' + tab.id.replace('tab-','')).classList.add('active');
  });
});
<\/script> </body></html>`])), renderHead(), error && renderTemplate`<div class="error" data-astro-cid-adeiv2qx>${error}</div>`, success && renderTemplate`<div class="success" data-astro-cid-adeiv2qx>${success}</div>`, mode === "invitation" && invitation && !error && renderTemplate`${renderComponent($$result, "Fragment", Fragment, { "data-astro-cid-adeiv2qx": true }, { "default": async ($$result2) => renderTemplate` <p style="font-size:.875rem;margin-bottom:1rem" data-astro-cid-adeiv2qx>You've been invited to <strong class="info" data-astro-cid-adeiv2qx>${company?.name}</strong> as <span class="info" data-astro-cid-adeiv2qx>${invitation.role}</span></p> <form method="POST" data-astro-cid-adeiv2qx> <input type="hidden" name="action" value="accept_invite" data-astro-cid-adeiv2qx> <div class="field" data-astro-cid-adeiv2qx><label data-astro-cid-adeiv2qx>Email</label><input type="email"${addAttribute(invitation.email, "value")} disabled data-astro-cid-adeiv2qx></div> <div class="field" data-astro-cid-adeiv2qx><label data-astro-cid-adeiv2qx>Your Name</label><input type="text" name="name" required data-astro-cid-adeiv2qx></div> <div class="field" data-astro-cid-adeiv2qx><label data-astro-cid-adeiv2qx>Create Password</label><input type="password" name="password" minlength="8" required placeholder="Min. 8 characters" data-astro-cid-adeiv2qx></div> <button type="submit" data-astro-cid-adeiv2qx>Join Workspace</button> </form> ` })}`, mode === "code" && !success && renderTemplate`${renderComponent($$result, "Fragment", Fragment, { "data-astro-cid-adeiv2qx": true }, { "default": async ($$result2) => renderTemplate` <div class="tabs" data-astro-cid-adeiv2qx> <div class="tab active" id="tab-code" data-astro-cid-adeiv2qx>Company Code</div> <div class="tab" id="tab-token" data-astro-cid-adeiv2qx>Have Invite Link?</div> </div> <div class="panel active" id="panel-code" data-astro-cid-adeiv2qx> <form method="POST" data-astro-cid-adeiv2qx> <input type="hidden" name="action" value="join_by_code" data-astro-cid-adeiv2qx> <div class="field" data-astro-cid-adeiv2qx><label data-astro-cid-adeiv2qx>Your Name</label><input type="text" name="name" required placeholder="Full name" data-astro-cid-adeiv2qx></div> <div class="field" data-astro-cid-adeiv2qx><label data-astro-cid-adeiv2qx>Your Email</label><input type="email" name="email" required placeholder="you@email.com" data-astro-cid-adeiv2qx></div> <div class="field" data-astro-cid-adeiv2qx><label data-astro-cid-adeiv2qx>Company Code</label><input type="text" name="join_code" required placeholder="PREC-4829" style="font-family:monospace;letter-spacing:.1em" data-astro-cid-adeiv2qx><p class="hint" data-astro-cid-adeiv2qx>Ask your workspace owner for the code (Settings → Team)</p></div> <div class="field" data-astro-cid-adeiv2qx><label data-astro-cid-adeiv2qx>Password</label><input type="password" name="password" minlength="8" required placeholder="Min. 8 characters" data-astro-cid-adeiv2qx></div> <button type="submit" data-astro-cid-adeiv2qx>Request to Join</button> </form> </div> <div class="panel" id="panel-token" data-astro-cid-adeiv2qx> <p style="font-size:.875rem;color:#a1a1aa;margin-bottom:1rem" data-astro-cid-adeiv2qx>Paste your full invitation link in the browser address bar, or enter the token below:</p> <form onsubmit="window.location.href='/workspace/invite/accept?token='+this.t.value;return false" data-astro-cid-adeiv2qx> <div class="field" data-astro-cid-adeiv2qx><label data-astro-cid-adeiv2qx>Invitation Token</label><input type="text" name="t" required placeholder="Paste token here" data-astro-cid-adeiv2qx></div> <button type="submit" data-astro-cid-adeiv2qx>Go to Invitation</button> </form> </div> ` })}`);
}, "C:/Sheet Metal Calculator/src/pages/workspace/invite/accept/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/invite/accept/index.astro";
const $$url = "/workspace/invite/accept/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
