globalThis.process ??= {};
globalThis.process.env ??= {};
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
			label: "Projects",
			href: "/workspace/projects/",
			icon: "projects"
		},
		{
			label: "Completed Work",
			href: "/workspace/tasks/?status=completed",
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
	]
};
function getNavForRole(role) {
	return NAV_BY_TIER[getUserTier(role)];
}
function getActiveWorkspace(pathname, role) {
	return {
		id: "rfq-tracker",
		name: "RFQ Tracker",
		shortName: "RFQ",
		basePath: "/workspace",
		navItems: role ? getNavForRole(role) : NAV_ADMIN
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
