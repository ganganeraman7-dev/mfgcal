globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/health.ts
/**
* Calculate project health based on task metrics and risk level.
*
* Heuristic rules:
*   1. completed/archived → 'completed'
*   2. on_hold/cancelled → 'on_hold'
*   3. No tasks → 'on_track' (planning phase)
*   4. >20% overdue OR on-time <50% → 'delayed'
*   5. Any overdue tasks → 'at_risk'
*   6. Deadline within 3 days with work remaining → 'at_risk'
*   7. On-time <75% → 'at_risk'
*   8. Risk engine escalation (high/critical): on_track→at_risk, at_risk+critical→delayed
*
* @param status - Project status (planning, active, on_hold, completed, cancelled, archived)
* @param progressPercentage - Overall completion 0-100
* @param totalTasks - Total tasks in project
* @param overdueTasks - Number of tasks past their planned finish date
* @param onTimePercentage - Percentage of completed tasks that finished on or before planned date
* @param daysToDeadline - Days until project deadline (negative = overdue), or null
* @param riskLevel - Optional risk engine assessment level
*/
function calculateProjectHealth(status, progressPercentage, totalTasks, overdueTasks, onTimePercentage, daysToDeadline, riskLevel) {
	if (status === "completed" || status === "archived") return "completed";
	if (status === "on_hold") return "on_hold";
	if (status === "cancelled") return "on_hold";
	if (totalTasks === 0) return "on_track";
	const overdueRatio = overdueTasks / totalTasks;
	let health = "on_track";
	if (overdueRatio > .2 || onTimePercentage < 50) health = "delayed";
	else if (overdueTasks > 0) health = "at_risk";
	else if (daysToDeadline !== null && daysToDeadline <= 3 && progressPercentage < 100) health = "at_risk";
	else if (onTimePercentage < 75) health = "at_risk";
	if (riskLevel && (riskLevel === "high" || riskLevel === "critical")) {
		if (health === "on_track") health = "at_risk";
		else if (health === "at_risk" && riskLevel === "critical") health = "delayed";
	}
	return health;
}
/**
* Calculate health for a single task based on status and dates.
*
* @param status - Task status
* @param plannedFinish - Planned finish date (ISO string) or null
* @param today - Today's date (ISO string, YYYY-MM-DD)
*/
function calculateTaskHealth(status, plannedFinish, today) {
	if (status === "completed" || status === "skipped") return "completed";
	if (status === "blocked") return "at_risk";
	if (!plannedFinish) return "on_track";
	if (plannedFinish < today) return "delayed";
	const diffMs = new Date(plannedFinish).getTime() - new Date(today).getTime();
	if (Math.ceil(diffMs / 864e5) <= 2) return "at_risk";
	return "on_track";
}
//#endregion
export { calculateTaskHealth as n, calculateProjectHealth as t };
