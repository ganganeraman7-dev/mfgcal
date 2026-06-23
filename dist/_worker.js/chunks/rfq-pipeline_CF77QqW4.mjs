globalThis.process ??= {}; globalThis.process.env ??= {};
const VALID_TRANSITIONS = {
  new: ["reviewing"],
  reviewing: ["parallel_review"],
  parallel_review: ["consolidation"],
  consolidation: ["costing"],
  costing: ["management_review"],
  management_review: ["quote_ready", "costing"],
  quote_ready: ["quote_sent"],
  quote_sent: ["won", "lost"],
  won: [],
  lost: []
};
function canTransition(from, to) {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}
async function generateRfqNumber(db, companyId) {
  const now = new Date(Date.now() + 5.5 * 36e5);
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const key = `${year}-${month}`;
  const row = await db.prepare(
    `SELECT last_seq FROM rfq_number_seq WHERE company_id = ? AND year_month = ?`
  ).bind(companyId, key).first();
  const next = (row?.last_seq ?? 0) + 1;
  if (row) {
    await db.prepare(`UPDATE rfq_number_seq SET last_seq = ? WHERE company_id = ? AND year_month = ?`).bind(next, companyId, key).run();
  } else {
    await db.prepare(`INSERT INTO rfq_number_seq (company_id, year_month, last_seq) VALUES (?, ?, ?)`).bind(companyId, key, next).run();
  }
  return `RFQ-${year}-${month}-${String(next).padStart(4, "0")}`;
}

export { canTransition, generateRfqNumber };
