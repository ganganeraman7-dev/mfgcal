globalThis.process ??= {}; globalThis.process.env ??= {};
const REVIEW_CATEGORIES = [
  { key: "commercial", label: "Commercial Review", sort: 1 },
  { key: "engineering", label: "Engineering Review", sort: 2 },
  { key: "manufacturing", label: "Manufacturing Review", sort: 3 },
  { key: "supply_chain", label: "Supply Chain Review", sort: 4 },
  { key: "quality", label: "Quality Review", sort: 5 },
  { key: "finance", label: "Finance / Costing Review", sort: 6 },
  { key: "pricing", label: "Pricing Review", sort: 7 },
  { key: "management", label: "Management Approval", sort: 8 }
];
const DEFAULT_SUB_ACTIVITIES = {
  engineering: ["Tool Design", "Process Engineering", "Product Engineering", "Mold Design", "Fixture Design"],
  manufacturing: ["Tool Manufacturing", "Production Feasibility", "Capacity Review", "Production Review"],
  supply_chain: ["Procurement Review", "Vendor Review", "Material Procurement"],
  quality: ["APQP Review", "PPAP Requirements", "Inspection Planning"]
};
const PROCESS_SUB_ACTIVITIES = {
  press_parts: {
    engineering: ["Tool Design", "Process Engineering", "Fixture Design"],
    manufacturing: ["Tool Manufacturing", "Production Feasibility", "Capacity Review"],
    supply_chain: ["Procurement Review", "Material Procurement"],
    quality: ["APQP Review", "PPAP Requirements", "Inspection Planning"]
  },
  injection_molding: {
    engineering: ["Product Engineering", "Mold Design"],
    manufacturing: ["Mold Manufacturing", "Production Feasibility"],
    supply_chain: ["Mold Vendor Review", "Material Procurement"],
    quality: ["APQP Review", "PPAP Requirements", "Inspection Planning"]
  },
  machining: {
    engineering: ["Process Engineering", "Fixture Design"],
    manufacturing: ["CNC Programming", "Production Feasibility", "Capacity Review"],
    supply_chain: ["Procurement Review", "Material Procurement"],
    quality: ["APQP Review", "Inspection Planning"]
  },
  fabrication: {
    engineering: ["Process Engineering", "Jig / Fixture Design"],
    manufacturing: ["Production Feasibility", "Capacity Review"],
    supply_chain: ["Procurement Review", "Material Procurement"],
    quality: ["APQP Review", "Inspection Planning"]
  },
  casting: {
    engineering: ["Pattern Design", "Process Engineering"],
    manufacturing: ["Casting Feasibility", "Production Review"],
    supply_chain: ["Procurement Review", "Foundry Vendor Review"],
    quality: ["APQP Review", "PPAP Requirements", "Inspection Planning"]
  },
  tool_manufacturing: {
    engineering: ["Tool Design", "Process Engineering"],
    manufacturing: ["Tool Manufacturing", "Capacity Review"],
    supply_chain: ["Procurement Review", "Material Procurement"],
    quality: ["Inspection Planning"]
  },
  assembly: {
    engineering: ["Product Engineering", "Fixture Design"],
    manufacturing: ["Assembly Feasibility", "Capacity Review"],
    supply_chain: ["Procurement Review", "Vendor Review"],
    quality: ["APQP Review", "Inspection Planning"]
  },
  other: {
    engineering: ["Process Engineering"],
    manufacturing: ["Production Feasibility"],
    supply_chain: ["Procurement Review"],
    quality: ["Inspection Planning"]
  }
};
function getSubActivities(process) {
  if (process && PROCESS_SUB_ACTIVITIES[process]) return PROCESS_SUB_ACTIVITIES[process];
  return DEFAULT_SUB_ACTIVITIES;
}
const MANDATORY_FOR_QUOTE_READY = [
  "commercial",
  "engineering",
  "manufacturing",
  "supply_chain",
  "finance",
  "pricing",
  "management"
];
const STATUS_LABELS = {
  not_started: "Not Started",
  in_progress: "In Progress",
  completed: "Completed",
  rework_required: "Rework Required",
  rejected: "Rejected"
};
function calculateCategoryStatus(activities) {
  if (activities.length === 0) return "not_started";
  if (activities.some((a) => a.status === "rejected")) return "rejected";
  if (activities.some((a) => a.status === "rework_required")) return "rework_required";
  if (activities.every((a) => a.status === "completed")) return "completed";
  if (activities.every((a) => a.status === "not_started")) return "not_started";
  return "in_progress";
}
function computeCompletion(categories) {
  const required = categories.filter((c) => c.is_required);
  if (required.length === 0) return 0;
  const completed = required.filter((c) => c.status === "completed").length;
  return Math.round(completed / required.length * 100);
}
function canTransitionToQuoteReady(categories, activitiesByCategory) {
  const blockers = [];
  for (const cat of categories) {
    if (!cat.is_required) continue;
    const label = REVIEW_CATEGORIES.find((c) => c.key === cat.category_key)?.label || cat.category_key;
    if (cat.status !== "completed") {
      blockers.push(`${label} — ${STATUS_LABELS[cat.status]}`);
    }
    if (activitiesByCategory) {
      const acts = activitiesByCategory[cat.id] || [];
      for (const act of acts) {
        if (act.status !== "completed") {
          blockers.push(`${label} › ${act.name} — ${STATUS_LABELS[act.status]}`);
        }
      }
    }
  }
  return { allowed: blockers.length === 0, blockers };
}
function validateCostingToQuoteReady(categories, activitiesByCategory) {
  if (categories.length === 0) {
    return {
      allowed: false,
      message: "Costing workflow has not been initialized. Please initialize and complete the required reviews before moving this RFQ to Quote Ready.",
      blockers: ["Costing Review Dashboard does not exist"]
    };
  }
  const mandatoryCats = categories.filter((c) => MANDATORY_FOR_QUOTE_READY.includes(c.category_key));
  if (mandatoryCats.length === 0) {
    return {
      allowed: false,
      message: "No mandatory review categories found. Please initialize a review template before moving this RFQ to Quote Ready.",
      blockers: ["No mandatory review categories initialized"]
    };
  }
  const blockers = [];
  for (const cat of categories) {
    if (!cat.is_required) continue;
    const label = REVIEW_CATEGORIES.find((c) => c.key === cat.category_key)?.label || cat.category_key;
    if (cat.status !== "completed") {
      blockers.push(`${label} — ${STATUS_LABELS[cat.status]}`);
    }
    if (activitiesByCategory) {
      const acts = activitiesByCategory[cat.id] || [];
      for (const act of acts) {
        if (act.status !== "completed") {
          blockers.push(`${label} › ${act.name} — ${STATUS_LABELS[act.status]}`);
        }
      }
    }
  }
  const mgmt = categories.find((c) => c.category_key === "management");
  if (!mgmt) {
    blockers.push("Management Approval — not initialized");
  } else if (mgmt.status !== "completed") {
    if (!blockers.some((b) => b.startsWith("Management Approval"))) {
      blockers.push(`Management Approval — ${STATUS_LABELS[mgmt.status]}`);
    }
  }
  if (blockers.length > 0) {
    return {
      allowed: false,
      message: "RFQ cannot be moved to Quote Ready. Complete all mandatory costing reviews and Management Approval first.",
      blockers
    };
  }
  return { allowed: true, message: "", blockers: [] };
}
function getCategoryLabel(key) {
  return REVIEW_CATEGORIES.find((c) => c.key === key)?.label || key;
}

export { DEFAULT_SUB_ACTIVITIES, MANDATORY_FOR_QUOTE_READY, PROCESS_SUB_ACTIVITIES, REVIEW_CATEGORIES, STATUS_LABELS, calculateCategoryStatus, canTransitionToQuoteReady, computeCompletion, getCategoryLabel, getSubActivities, validateCostingToQuoteReady };
