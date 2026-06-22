globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, g as renderHead, r as renderTemplate } from '../../../chunks/astro/server_BaikB3hC.mjs';
import { hashPassword } from '../../../chunks/auth_DRj2xFr9.mjs';
export { renderers } from '../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$CreateVendor = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$CreateVendor;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const companyId = user.company_id;
  let result = null;
  if (Astro2.request.method === "POST") {
    const password_hash = await hashPassword("vendor1234");
    const vendorUserId = "ftg-vendor-user-01";
    const existing = await db.prepare("SELECT id FROM users WHERE email = ?").bind("vendor@abctooling.com").first();
    if (existing) {
      await db.prepare("UPDATE users SET vendor_id = ?, ftg_role = ?, company_id = ? WHERE email = ?").bind("ftg-vend-01", "vendor_admin", companyId, "vendor@abctooling.com").run();
      result = { success: true, message: "Vendor user updated", email: "vendor@abctooling.com" };
    } else {
      await db.batch([
        db.prepare("INSERT INTO users (id, email, password_hash, name, company, company_id, role, ftg_role, vendor_id, onboarding_completed) VALUES (?,?,?,?,?,?,?,?,?,1)").bind(
          vendorUserId,
          "vendor@abctooling.com",
          password_hash,
          "Ramesh Kumar",
          "ABC Tooling Pvt Ltd",
          companyId,
          "viewer",
          "vendor_admin",
          "ftg-vend-01"
        ),
        db.prepare("INSERT OR IGNORE INTO user_settings (user_id) VALUES (?)").bind(vendorUserId)
      ]);
      result = { success: true, message: "Vendor user created", email: "vendor@abctooling.com", password: "vendor1234" };
    }
  }
  return renderTemplate`<html> <head><title>Create Vendor Login</title>${renderHead()}</head> <body style="font-family:sans-serif;background:#111;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"> <div style="text-align:center;max-width:500px"> <h1 style="color:#6366f1">👤 Vendor Demo Login</h1> ${result ? renderTemplate`<div style="background:#062a1e;border:1px solid #10b981;padding:20px;border-radius:12px;margin-top:20px"> <h2 style="color:#10b981;margin:0 0 16px">✅ Vendor Account Ready!</h2> <div style="text-align:left;background:#0a0a0a;padding:16px;border-radius:8px;font-size:14px"> <p><strong>Login URL:</strong> <code>mfgcal.com/workspace/login/</code></p> <p><strong>Email:</strong> <code>vendor@abctooling.com</code></p> <p><strong>Password:</strong> <code>vendor1234</code></p> <p><strong>Role:</strong> Vendor Admin (ABC Tooling)</p> <p style="color:#888;margin-top:12px">This user can only see FTGs assigned to ABC Tooling.</p> </div> <a href="/workspace/login/" style="display:inline-block;margin-top:16px;padding:12px 24px;background:#6366f1;color:white;border-radius:8px;text-decoration:none;font-weight:bold">Go to Login →</a> </div>` : renderTemplate`<div> <p style="color:#888;margin-bottom:8px">This creates a vendor login for testing:</p> <div style="text-align:left;background:#1a1a2e;padding:16px;border-radius:8px;font-size:14px;margin-bottom:20px"> <p>📧 <strong>vendor@abctooling.com</strong></p> <p>🔑 <strong>vendor1234</strong></p> <p>🏭 ABC Tooling Pvt Ltd (Vendor Admin)</p> </div> <p style="color:#666;font-size:13px;margin-bottom:20px"> <strong>How it works:</strong> Both vendor and internal users use the same login page. After login, vendors are automatically shown only their assigned data.
</p> <form method="POST"> <button type="submit" style="padding:14px 36px;font-size:16px;background:#6366f1;color:white;border:none;border-radius:8px;cursor:pointer;font-weight:bold">Create Vendor Account</button> </form> </div>`} </div> </body></html>`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/create-vendor.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/create-vendor.astro";
const $$url = "/workspace/ftg/create-vendor/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$CreateVendor,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
