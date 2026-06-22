globalThis.process ??= {}; globalThis.process.env ??= {};
const ALL_PERMS = ["view", "create", "edit", "delete", "approve", "export", "download"];
const MATRIX = {
  rfqs: {
    super_admin: ALL_PERMS,
    owner: ALL_PERMS,
    admin: ["view", "create", "edit", "delete", "approve", "export", "download"],
    management: ["view", "approve", "export", "download"],
    sales: ["view", "create", "edit", "approve", "export", "download"],
    engineering: ["view", "edit", "download"],
    costing: ["view", "edit", "download"],
    procurement: ["view", "edit", "download"],
    quality: ["view", "edit", "download"],
    viewer: ["view"]
  },
  customers: {
    super_admin: ALL_PERMS,
    owner: ["view", "create", "edit", "delete", "export"],
    admin: ["view", "create", "edit", "delete", "export"],
    management: ["view", "export"],
    sales: ["view", "create", "edit", "export"],
    engineering: ["view"],
    costing: ["view"],
    procurement: ["view"],
    quality: ["view"],
    viewer: ["view"]
  },
  projects: {
    super_admin: ALL_PERMS,
    owner: ["view", "create", "edit", "delete", "export"],
    admin: ["view", "create", "edit", "delete", "export"],
    management: ["view", "export"],
    sales: ["view", "create", "edit"],
    engineering: ["view", "edit"],
    costing: ["view", "edit"],
    procurement: ["view"],
    quality: ["view"],
    viewer: ["view"]
  },
  reports: {
    super_admin: ["view", "export", "download"],
    owner: ["view", "export", "download"],
    admin: ["view", "export", "download"],
    management: ["view", "export", "download"],
    sales: ["view", "export"],
    engineering: ["view"],
    costing: ["view", "export"],
    procurement: ["view"],
    quality: ["view", "export"],
    viewer: ["view"]
  },
  exports: {
    super_admin: ["view", "create", "export", "download"],
    owner: ["view", "create", "export", "download"],
    admin: ["view", "create", "export", "download"],
    management: ["view", "export", "download"],
    sales: ["create", "export", "download"],
    engineering: ["download"],
    costing: ["download"],
    procurement: ["download"],
    quality: ["download"],
    viewer: []
  },
  attachments: {
    super_admin: ["view", "create", "delete", "download"],
    owner: ["view", "create", "delete", "download"],
    admin: ["view", "create", "delete", "download"],
    management: ["view", "download"],
    sales: ["view", "create", "download"],
    engineering: ["view", "create", "download"],
    costing: ["view", "create", "download"],
    procurement: ["view", "create", "download"],
    quality: ["view", "create", "download"],
    viewer: ["view", "download"]
  },
  audit_logs: {
    super_admin: ["view", "export"],
    owner: ["view", "export"],
    admin: ["view", "export"],
    management: ["view"],
    sales: [],
    engineering: [],
    costing: [],
    procurement: [],
    quality: [],
    viewer: []
  },
  team: {
    super_admin: ALL_PERMS,
    owner: ["view", "create", "edit", "delete"],
    // invite, remove, assign roles, transfer ownership
    admin: ["view", "create", "edit"],
    // invite, assign roles (not remove owner, not billing)
    management: ["view"],
    sales: [],
    engineering: [],
    costing: [],
    procurement: [],
    quality: [],
    viewer: []
  }
};
function can(role, resource, permission) {
  if (!role) return false;
  return MATRIX[resource]?.[role]?.includes(permission) ?? false;
}
function isSuperAdmin(role) {
  return role === "super_admin";
}
function canManageTeam(role) {
  return can(role, "team", "create");
}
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
  viewer: "Viewer"
};
const ASSIGNABLE_ROLES = ["admin", "management", "sales", "engineering", "costing", "procurement", "quality", "viewer"];
const DEPARTMENTS = ["Engineering", "Sales", "Procurement", "Quality", "Costing", "Management", "Operations", "Finance"];

export { ASSIGNABLE_ROLES as A, DEPARTMENTS as D, ROLE_LABELS as R, can as a, canManageTeam as c, isSuperAdmin as i };
