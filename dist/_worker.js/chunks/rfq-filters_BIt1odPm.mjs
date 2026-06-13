globalThis.process ??= {}; globalThis.process.env ??= {};
function todayIST() {
  const now = new Date(Date.now() + 5.5 * 36e5);
  return now.toISOString().slice(0, 10);
}
function addDays(dateStr, days) {
  const d = /* @__PURE__ */ new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function isOverdue(r, today) {
  return !!r.due_date && r.due_date < today;
}
const DATE_NOW_IST = "date('now','+5 hours','+30 minutes')";
const SQL = {
  active: "status NOT IN ('won','lost','expired')",
  overdue: `due_date < ${DATE_NOW_IST} AND status NOT IN ('won','lost','expired')`,
  allOverdue: `due_date < ${DATE_NOW_IST}`,
  dueThisWeek: `due_date BETWEEN ${DATE_NOW_IST} AND date('now','+5 hours','+30 minutes','+7 days') AND status NOT IN ('won','lost','expired')`,
  won: "status = 'won'",
  lost: "status = 'lost'"
};

export { DATE_NOW_IST as D, SQL as S, addDays as a, isOverdue as i, todayIST as t };
