globalThis.process ??= {}; globalThis.process.env ??= {};
const CLOSED_STATUSES = ["won", "lost", "expired"];
function todayIST() {
  const now = new Date(Date.now() + 5.5 * 36e5);
  return now.toISOString().slice(0, 10);
}
function addDays(dateStr, days) {
  const d = /* @__PURE__ */ new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function isActive(r) {
  return !CLOSED_STATUSES.includes(r.status);
}
function isOverdue(r, today) {
  return !!r.due_date && r.due_date < today;
}
function computeMetrics(rfqs, today = todayIST()) {
  let totalRfqs = rfqs.length;
  let activeCount = 0;
  let overdueCount = 0;
  let dueThisWeekCount = 0;
  let wonCount = 0;
  let lostCount = 0;
  let pipelineValue = 0;
  const endOfWeek = addDays(today, 7);
  for (const r of rfqs) {
    const active = isActive(r);
    if (active) activeCount++;
    if (r.status === "won") wonCount++;
    if (r.status === "lost") lostCount++;
    if (active && r.due_date && r.due_date < today) overdueCount++;
    if (active && r.due_date && r.due_date >= today && r.due_date <= endOfWeek) dueThisWeekCount++;
    if (active) pipelineValue += Number(r.estimated_value) || 0;
  }
  return { totalRfqs, activeCount, overdueCount, dueThisWeekCount, wonCount, lostCount, pipelineValue };
}
const DATE_NOW_IST = "date('now','+5 hours','+30 minutes')";
const SQL = {
  active: "status NOT IN ('won','lost','expired')",
  overdue: `due_date < ${DATE_NOW_IST} AND status NOT IN ('won','lost','expired')`,
  dueThisWeek: `due_date BETWEEN ${DATE_NOW_IST} AND date('now','+5 hours','+30 minutes','+7 days') AND status NOT IN ('won','lost','expired')`,
  won: "status = 'won'",
  lost: "status = 'lost'"
};

export { DATE_NOW_IST as D, SQL as S, computeMetrics as c, isOverdue as i, todayIST as t };
