globalThis.process ??= {}; globalThis.process.env ??= {};
const ALL_PERMS = ["view", "create", "edit", "delete", "approve", "export", "download"];
const MATRIX = {
  rfqs: {
    admin: ALL_PERMS,
    management: ["view", "approve", "export", "download"],
    business_development: ["view", "create", "edit", "export", "download"],
    product_development: ["view", "edit", "download"],
    manufacturing_engineering: ["view", "edit", "download"],
    tool_engineering: ["view", "edit", "download"],
    material: ["view", "edit", "download"],
    sourcing: ["view", "edit", "download"],
    customer_pricing: ["view", "edit", "download"],
    read_only: ["view"]
  },
  customers: {
    admin: ALL_PERMS,
    management: ["view", "export"],
    business_development: ["view", "create", "edit", "export"],
    product_development: ["view"],
    manufacturing_engineering: ["view"],
    tool_engineering: ["view"],
    material: ["view"],
    sourcing: ["view"],
    customer_pricing: ["view"],
    read_only: ["view"]
  },
  projects: {
    admin: ALL_PERMS,
    management: ["view", "export"],
    business_development: ["view", "create", "edit"],
    product_development: ["view", "edit"],
    manufacturing_engineering: ["view"],
    tool_engineering: ["view"],
    material: ["view"],
    sourcing: ["view"],
    customer_pricing: ["view"],
    read_only: ["view"]
  },
  reports: {
    admin: ["view", "export", "download"],
    management: ["view", "export", "download"],
    business_development: ["view", "export"],
    product_development: ["view"],
    manufacturing_engineering: ["view"],
    tool_engineering: ["view"],
    material: ["view"],
    sourcing: ["view"],
    customer_pricing: ["view", "export"],
    read_only: ["view"]
  },
  exports: {
    admin: ["view", "create", "export", "download"],
    management: ["view", "export", "download"],
    business_development: ["create", "export", "download"],
    product_development: ["download"],
    manufacturing_engineering: ["download"],
    tool_engineering: ["download"],
    material: ["download"],
    sourcing: ["download"],
    customer_pricing: ["download"],
    read_only: []
  },
  attachments: {
    admin: ["view", "create", "delete", "download"],
    management: ["view", "download"],
    business_development: ["view", "create", "download"],
    product_development: ["view", "create", "download"],
    manufacturing_engineering: ["view", "create", "download"],
    tool_engineering: ["view", "create", "download"],
    material: ["view", "create", "download"],
    sourcing: ["view", "create", "download"],
    customer_pricing: ["view", "create", "download"],
    read_only: ["view", "download"]
  },
  audit_logs: {
    admin: ["view", "export"],
    management: ["view"],
    business_development: [],
    product_development: [],
    manufacturing_engineering: [],
    tool_engineering: [],
    material: [],
    sourcing: [],
    customer_pricing: [],
    read_only: []
  },
  team: {
    admin: ALL_PERMS,
    management: ["view"],
    business_development: [],
    product_development: [],
    manufacturing_engineering: [],
    tool_engineering: [],
    material: [],
    sourcing: [],
    customer_pricing: [],
    read_only: []
  },
  settings: {
    admin: ["view", "edit", "create", "delete"],
    management: [],
    business_development: [],
    product_development: [],
    manufacturing_engineering: [],
    tool_engineering: [],
    material: [],
    sourcing: [],
    customer_pricing: [],
    read_only: []
  }
};
function resolveAccessType(user) {
  if (user.access_type && ACCESS_TYPES.includes(user.access_type)) return user.access_type;
  const r = (user.role || "").toLowerCase();
  const d = (user.department || "").toLowerCase();
  if (r === "super_admin" || r === "owner" || r === "admin") return "admin";
  if (r === "management") return "management";
  if (r === "sales") return "business_development";
  if (r === "engineering") {
    if (d.includes("manufacturing")) return "manufacturing_engineering";
    if (d.includes("tool")) return "tool_engineering";
    if (d.includes("material")) return "material";
    if (d.includes("sourcing")) return "sourcing";
    return "product_development";
  }
  if (r === "costing") return "customer_pricing";
  if (r === "procurement") return d.includes("material") ? "material" : "sourcing";
  return "read_only";
}
function can(roleOrAccess, resource, permission) {
  if (!roleOrAccess) return false;
  const at = ACCESS_TYPES.includes(roleOrAccess) ? roleOrAccess : resolveAccessType({ role: roleOrAccess });
  return MATRIX[resource]?.[at]?.includes(permission) ?? false;
}
function isSuperAdmin(role) {
  return role === "super_admin" || role === "owner" || role === "admin";
}
function canManageTeam(role) {
  return can(role, "team", "create");
}
const ACCESS_TYPES = ["admin", "management", "business_development", "product_development", "manufacturing_engineering", "tool_engineering", "material", "sourcing", "customer_pricing", "read_only"];
const ACCESS_TYPE_LABELS = {
  admin: "Admin",
  management: "Management",
  business_development: "Business Development",
  product_development: "Product Development",
  manufacturing_engineering: "Manufacturing Engineering",
  tool_engineering: "Tool Engineering",
  material: "Material",
  sourcing: "Sourcing",
  customer_pricing: "Customer Pricing",
  read_only: "Read Only"
};
const ASSIGNABLE_ACCESS_TYPES = ["admin", "management", "business_development", "product_development", "manufacturing_engineering", "tool_engineering", "material", "sourcing", "customer_pricing", "read_only"];
const ROLE_LABELS = {
  super_admin: "Super Admin",
  owner: "Company Owner",
  admin: "Admin",
  management: "Management",
  sales: "Sales",
  engineering: "Engineering",
  costing: "Costing",
  procurement: "Procurement",
  quality: "Quality",
  viewer: "Viewer",
  ...ACCESS_TYPE_LABELS
};
const ASSIGNABLE_ROLES = ["admin", "management", "sales", "engineering", "costing", "procurement", "quality", "viewer"];
const DEPARTMENTS = [
  "Business Development",
  "Product Development",
  "Manufacturing Engineering",
  "Tool Engineering",
  "Material",
  "Sourcing",
  "Customer Pricing",
  "Management"
];
function getWorkflowRole(user) {
  return resolveAccessType(user);
}

export { ASSIGNABLE_ACCESS_TYPES as A, DEPARTMENTS as D, ROLE_LABELS as R, ACCESS_TYPE_LABELS as a, ASSIGNABLE_ROLES as b, canManageTeam as c, can as d, getWorkflowRole as g, isSuperAdmin as i, resolveAccessType as r };
