globalThis.process ??= {};
globalThis.process.env ??= {};
import { i as can } from "./rbac_CovylN5n.mjs";
//#region src/lib/workspaces.ts
function getUserTier(role) {
	if ([
		"super_admin",
		"owner",
		"admin",
		"business_development",
		"sales"
	].includes(role)) return "admin";
	if (role === "management") return "management";
	return "department";
}
var NAV_ADMIN = [
	{
		label: "Dashboard",
		href: "/workspace/",
		icon: "dashboard"
	},
	{
		label: "My Work",
		href: "/workspace/my-work/",
		icon: "my-work"
	},
	{
		label: "Approvals",
		href: "/workspace/approvals/",
		icon: "approvals"
	},
	{
		label: "Projects",
		href: "/workspace/projects/",
		icon: "projects"
	},
	{
		label: "RFQs",
		href: "/workspace/rfqs/",
		icon: "rfqs"
	},
	{
		label: "Customers",
		href: "/workspace/customers/",
		icon: "customers"
	},
	{
		label: "Reports",
		href: "/workspace/reports/",
		icon: "reports"
	},
	{
		label: "Analytics",
		href: "/workspace/analytics/",
		icon: "analytics"
	},
	{
		label: "Calculations",
		href: "/workspace/calculations/",
		icon: "calculations"
	},
	{
		label: "Search",
		href: "/workspace/search/",
		icon: "search"
	},
	{
		label: "Settings",
		href: "/workspace/settings/",
		icon: "settings"
	}
];
var NAV_BY_TIER = {
	admin: NAV_ADMIN,
	management: [
		{
			label: "Dashboard",
			href: "/workspace/",
			icon: "dashboard"
		},
		{
			label: "My Work",
			href: "/workspace/my-work/",
			icon: "my-work"
		},
		{
			label: "Approvals",
			href: "/workspace/approvals/",
			icon: "approvals"
		},
		{
			label: "Projects",
			href: "/workspace/projects/",
			icon: "projects"
		},
		{
			label: "RFQs",
			href: "/workspace/rfqs/",
			icon: "rfqs"
		},
		{
			label: "Customers",
			href: "/workspace/customers/",
			icon: "customers"
		},
		{
			label: "Reports",
			href: "/workspace/reports/",
			icon: "reports"
		},
		{
			label: "Analytics",
			href: "/workspace/analytics/",
			icon: "analytics"
		},
		{
			label: "Search",
			href: "/workspace/search/",
			icon: "search"
		},
		{
			label: "Settings",
			href: "/workspace/settings/",
			icon: "settings"
		}
	],
	department: [
		{
			label: "Dashboard",
			href: "/workspace/",
			icon: "dashboard"
		},
		{
			label: "My Work",
			href: "/workspace/my-work/",
			icon: "my-work"
		},
		{
			label: "Approvals",
			href: "/workspace/approvals/",
			icon: "approvals",
			requiredResource: "approvals",
			requiredPermission: "view"
		},
		{
			label: "Projects",
			href: "/workspace/projects/",
			icon: "projects",
			requiredResource: "projects",
			requiredPermission: "view_all"
		},
		{
			label: "Completed Work",
			href: "/workspace/tasks/?status=completed",
			icon: "calculations",
			requiredResource: "completed_work",
			requiredPermission: "view"
		},
		{
			label: "Search",
			href: "/workspace/search/",
			icon: "search"
		},
		{
			label: "Settings",
			href: "/workspace/settings/",
			icon: "settings",
			requiredResource: "settings",
			requiredPermission: "view"
		}
	]
};
/**
* Get the candidate nav items for a given role/tier.
* Does NOT apply RBAC filtering — use getNavForAccessType() for permission-aware nav.
*/
function getNavForRole(role) {
	return NAV_BY_TIER[getUserTier(role)];
}
/**
* Get nav items filtered by the user's actual access_type permissions.
* Each item with a requiredResource/requiredPermission is checked via can().
* Items without RBAC gating are always included.
*/
function getNavForAccessType(accessType, role) {
	const tier = role ? getUserTier(role) : "department";
	const candidates = NAV_BY_TIER[tier];
	const identity = accessType || role || void 0;
	let gated = candidates;
	if (tier === "department" && can(identity, "rfqs", "view")) {
		gated = [];
		for (const item of candidates) {
			gated.push(item);
			if (item.href === "/workspace/projects/") gated.push({
				label: "RFQs",
				href: "/workspace/rfqs/",
				icon: "rfqs",
				requiredResource: "rfqs",
				requiredPermission: "view"
			});
		}
	}
	return gated.filter((item) => {
		if (!item.requiredResource || !item.requiredPermission) return true;
		return can(identity, item.requiredResource, item.requiredPermission);
	});
}
function getActiveWorkspace(pathname, role, accessType) {
	return {
		id: "rfq-tracker",
		name: "RFQ Tracker",
		shortName: "RFQ",
		basePath: "/workspace",
		navItems: accessType !== void 0 ? getNavForAccessType(accessType, role) : role ? getNavForRole(role) : getNavForAccessType(null)
	};
}
var workspaces = [{
	id: "rfq-tracker",
	name: "RFQ Tracker",
	shortName: "RFQ",
	basePath: "/workspace",
	navItems: NAV_ADMIN
}];
//#endregion
export { getUserTier as n, workspaces as r, getActiveWorkspace as t };
