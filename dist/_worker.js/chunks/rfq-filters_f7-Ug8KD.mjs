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
  active: "status NOT IN ('won','lost','archived')",
  overdue: `due_date < ${DATE_NOW_IST} AND status NOT IN ('won','lost','archived')`,
  dueThisWeek: `due_date BETWEEN ${DATE_NOW_IST} AND date('now','+5 hours','+30 minutes','+7 days') AND status NOT IN ('won','lost','archived')`,
  won: "status = 'won'",
  lost: "status = 'lost'"
};
const REMINDER_SQL = {
  overdue: `due_date < ${DATE_NOW_IST} AND status NOT IN ('won','lost','archived')`,
  dueToday: `due_date = ${DATE_NOW_IST} AND status NOT IN ('won','lost','archived')`,
  dueTomorrow: `due_date = date('now','+5 hours','+30 minutes','+1 day') AND status NOT IN ('won','lost','archived')`,
  upcoming: `due_date > date('now','+5 hours','+30 minutes','+1 day') AND status NOT IN ('won','lost','archived')`
};

export { DATE_NOW_IST as D, REMINDER_SQL as R, SQL as S, addDays as a, isOverdue as i, todayIST as t };
