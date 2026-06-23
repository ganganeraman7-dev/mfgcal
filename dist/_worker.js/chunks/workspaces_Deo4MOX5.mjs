globalThis.process ??= {}; globalThis.process.env ??= {};
function getUserTier(role) {
  if (["super_admin", "owner", "admin"].includes(role)) return "admin";
  if (role === "management") return "management";
  return "department";
}
const NAV_ADMIN = [
  { label: "Dashboard", href: "/workspace", icon: "dashboard" },
  { label: "Projects", href: "/workspace/projects", icon: "projects" },
  { label: "RFQs", href: "/workspace/rfqs", icon: "rfqs" },
  { label: "Customers", href: "/workspace/customers", icon: "customers" },
  { label: "Reports", href: "/workspace/reports", icon: "reports" },
  { label: "Analytics", href: "/workspace/analytics", icon: "analytics" },
  { label: "Calculations", href: "/workspace/calculations", icon: "calculations" },
  { label: "Search", href: "/workspace/search", icon: "search" },
  { label: "Settings", href: "/workspace/settings", icon: "settings" }
];
const NAV_MANAGEMENT = [
  { label: "Dashboard", href: "/workspace", icon: "dashboard" },
  { label: "RFQs", href: "/workspace/rfqs", icon: "rfqs" },
  { label: "Customers", href: "/workspace/customers", icon: "customers" },
  { label: "Reports", href: "/workspace/reports", icon: "reports" },
  { label: "Analytics", href: "/workspace/analytics", icon: "analytics" },
  { label: "Search", href: "/workspace/search", icon: "search" }
];
const NAV_DEPARTMENT = [
  { label: "Dashboard", href: "/workspace", icon: "dashboard" },
  { label: "My Queue", href: "/workspace/queue", icon: "rfqs" },
  { label: "Completed Work", href: "/workspace/tasks?status=completed", icon: "calculations" },
  { label: "Search", href: "/workspace/search", icon: "search" }
];
const NAV_BY_TIER = {
  admin: NAV_ADMIN,
  management: NAV_MANAGEMENT,
  department: NAV_DEPARTMENT
};
function getNavForRole(role) {
  return NAV_BY_TIER[getUserTier(role)];
}
function getActiveWorkspace(pathname, role) {
  const navItems = role ? getNavForRole(role) : NAV_ADMIN;
  return { id: "rfq-tracker", name: "RFQ Tracker", shortName: "RFQ", basePath: "/workspace", navItems };
}
const workspaces = [{
  id: "rfq-tracker",
  name: "RFQ Tracker",
  shortName: "RFQ",
  basePath: "/workspace",
  navItems: NAV_ADMIN
}];

export { getUserTier as a, getActiveWorkspace as g, workspaces as w };
