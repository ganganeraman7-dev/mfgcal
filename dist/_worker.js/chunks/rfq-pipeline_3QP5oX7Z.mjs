globalThis.process ??= {}; globalThis.process.env ??= {};
const TERMINAL = ["won", "lost"];
const VALID_TRANSITIONS = {
  new: ["reviewing"],
  reviewing: ["costing"],
  costing: ["quote_ready"],
  quote_ready: ["quote_sent"],
  quote_sent: ["won", "lost"],
  won: [],
  lost: []
};
function canTransition(from, to) {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}
function isTerminal(status) {
  return TERMINAL.includes(status);
}
const BACKWARD_MSG = "RFQs can only move forward in the pipeline. Use Reopen RFQ if a previous stage is required.";

export { BACKWARD_MSG, canTransition, isTerminal };
