globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/customers/status.ts
var THRESHOLDS = {
	COOLING: 90,
	DORMANT: 180
};
function getStatusFromDays(days) {
	if (days < THRESHOLDS.COOLING) return {
		status: "active",
		daysSinceLastRFQ: days,
		riskLevel: "low",
		color: "success",
		label: "Active"
	};
	if (days < THRESHOLDS.DORMANT) return {
		status: "cooling",
		daysSinceLastRFQ: days,
		riskLevel: "medium",
		color: "warning",
		label: "Cooling"
	};
	return {
		status: "dormant",
		daysSinceLastRFQ: days,
		riskLevel: "high",
		color: "danger",
		label: "Dormant"
	};
}
//#endregion
export { getStatusFromDays as n, THRESHOLDS as t };
