globalThis.process ??= {}; globalThis.process.env ??= {};
import { hashPassword } from '../../../chunks/auth_BRL72NZS.mjs';
export { renderers } from '../../../renderers.mjs';

const prerender = false;
const DEMO_USERS = [
  { name: "Rahul Sharma", email: "rahul@mfgcal-demo.com", role: "manager", department: "BD" },
  { name: "Priya Patel", email: "priya@mfgcal-demo.com", role: "manager", department: "BD" },
  { name: "Amit Kumar", email: "amit@mfgcal-demo.com", role: "manager", department: "PD" },
  { name: "Vikas Singh", email: "vikas@mfgcal-demo.com", role: "manager", department: "MFG_ENG" },
  { name: "Suresh Reddy", email: "suresh@mfgcal-demo.com", role: "manager", department: "TOOL_ENG" },
  { name: "Deepak Joshi", email: "deepak@mfgcal-demo.com", role: "manager", department: "MATERIAL" },
  { name: "Rajesh Gupta", email: "rajesh@mfgcal-demo.com", role: "manager", department: "SOURCING" },
  { name: "Rohit Mehta", email: "rohit@mfgcal-demo.com", role: "manager", department: "PRICING" },
  { name: "Anil Kapoor", email: "director@mfgcal-demo.com", role: "management", department: "MGMT" },
  { name: "Sneha Desai", email: "sneha@mfgcal-demo.com", role: "viewer", department: "BD" },
  { name: "Kiran Patil", email: "kiran@mfgcal-demo.com", role: "manager", department: "ADMIN" },
  { name: "Admin Demo", email: "admin@mfgcal-demo.com", role: "admin", department: "ADMIN" }
];
const POST = async ({ locals }) => {
  const user = locals.user;
  if (!user) return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } });
  if (user.role !== "owner" && user.role !== "super_admin") return new Response(JSON.stringify({ ok: false, error: "Forbidden" }), { status: 403, headers: { "Content-Type": "application/json" } });
  const db = locals.runtime.env.DB;
  const companyId = user.company_id;
  const companyName = user.company || "MfgCal Demo";
  const passwordHash = await hashPassword("demo@123");
  const created = [];
  const skipped = [];
  for (const u of DEMO_USERS) {
    const existing = await db.prepare("SELECT id FROM users WHERE email = ?").bind(u.email).first();
    if (existing) {
      skipped.push(u.email);
      continue;
    }
    const id = crypto.randomUUID();
    await db.batch([
      db.prepare("INSERT INTO users (id, email, password_hash, name, company, company_id, role, department, onboarding_completed, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1)").bind(id, u.email, passwordHash, u.name, companyName, companyId, u.role, u.department),
      db.prepare("INSERT OR IGNORE INTO user_settings (user_id) VALUES (?)").bind(id)
    ]);
    created.push(u.email);
  }
  return new Response(JSON.stringify({ ok: true, created, skipped, total: created.length }), { headers: { "Content-Type": "application/json" } });
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  POST,
  prerender
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
