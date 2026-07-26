globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/demo/constants.ts
/**
* MfgCal Demo Data Constants
* Realistic manufacturing data for 50+ customers, products, users.
*/
var DEMO_COMPANY = {
	id: "demo_company",
	code: "MFGCAL",
	name: "MfgCal Manufacturing Solutions Pvt Ltd",
	industry: "automotive",
	gst: "27AABCM9876F1ZQ",
	city: "Pune",
	state: "Maharashtra",
	contact: "Rajesh Kulkarni",
	email: "rajesh@mfgcal-demo.com",
	phone: "+91-9876500001"
};
var DEMO_DEPARTMENTS = [
	{
		code: "BD",
		name: "Business Development"
	},
	{
		code: "PD",
		name: "Product Development"
	},
	{
		code: "MFG_ENG",
		name: "Manufacturing Engineering"
	},
	{
		code: "TOOL_ENG",
		name: "Tool Engineering"
	},
	{
		code: "MATERIAL",
		name: "Material"
	},
	{
		code: "SOURCING",
		name: "Sourcing"
	},
	{
		code: "PRICING",
		name: "Customer Pricing"
	},
	{
		code: "MGMT",
		name: "Management"
	},
	{
		code: "ADMIN",
		name: "Admin"
	}
];
var DEMO_USERS = [
	{
		code: "EMP001",
		first: "Rahul",
		last: "Sharma",
		dept: "BD",
		email: "rahul@mfgcal-demo.com"
	},
	{
		code: "EMP002",
		first: "Priya",
		last: "Patel",
		dept: "BD",
		email: "priya@mfgcal-demo.com"
	},
	{
		code: "EMP003",
		first: "Amit",
		last: "Kumar",
		dept: "PD",
		email: "amit@mfgcal-demo.com"
	},
	{
		code: "EMP004",
		first: "Neha",
		last: "Joshi",
		dept: "PD",
		email: "neha@mfgcal-demo.com"
	},
	{
		code: "EMP005",
		first: "Vikas",
		last: "Singh",
		dept: "MFG_ENG",
		email: "vikas@mfgcal-demo.com"
	},
	{
		code: "EMP006",
		first: "Sandeep",
		last: "Verma",
		dept: "TOOL_ENG",
		email: "sandeep@mfgcal-demo.com"
	},
	{
		code: "EMP007",
		first: "Ankit",
		last: "Shah",
		dept: "MATERIAL",
		email: "ankit@mfgcal-demo.com"
	},
	{
		code: "EMP008",
		first: "Kunal",
		last: "Desai",
		dept: "SOURCING",
		email: "kunal@mfgcal-demo.com"
	},
	{
		code: "EMP009",
		first: "Rohit",
		last: "Mehta",
		dept: "PRICING",
		email: "rohit@mfgcal-demo.com"
	},
	{
		code: "EMP010",
		first: "Anil",
		last: "Kapoor",
		dept: "MGMT",
		email: "director@mfgcal-demo.com"
	},
	{
		code: "EMP011",
		first: "Suresh",
		last: "Rao",
		dept: "MGMT",
		email: "planthead@mfgcal-demo.com"
	},
	{
		code: "EMP012",
		first: "Admin",
		last: "User",
		dept: "ADMIN",
		email: "admin@mfgcal-demo.com"
	}
];
var DEMO_CUSTOMERS = [
	{
		name: "Mercedes-Benz India",
		type: "oem",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Volkswagen India",
		type: "oem",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Skoda Auto India",
		type: "oem",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Tata Motors",
		type: "oem",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Mahindra & Mahindra",
		type: "oem",
		industry: "automotive",
		city: "Mumbai",
		state: "Maharashtra"
	},
	{
		name: "Ashok Leyland",
		type: "oem",
		industry: "commercial_vehicle",
		city: "Chennai",
		state: "Tamil Nadu"
	},
	{
		name: "Eicher Motors",
		type: "oem",
		industry: "commercial_vehicle",
		city: "Gurugram",
		state: "Haryana"
	},
	{
		name: "Bajaj Auto",
		type: "oem",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Maruti Suzuki",
		type: "oem",
		industry: "automotive",
		city: "Gurugram",
		state: "Haryana"
	},
	{
		name: "Hyundai Motor India",
		type: "oem",
		industry: "automotive",
		city: "Chennai",
		state: "Tamil Nadu"
	},
	{
		name: "Kia India",
		type: "oem",
		industry: "automotive",
		city: "Anantapur",
		state: "Andhra Pradesh"
	},
	{
		name: "MG Motor India",
		type: "oem",
		industry: "automotive",
		city: "Halol",
		state: "Gujarat"
	},
	{
		name: "John Deere India",
		type: "oem",
		industry: "agriculture",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "TAFE (Massey Ferguson)",
		type: "oem",
		industry: "agriculture",
		city: "Chennai",
		state: "Tamil Nadu"
	},
	{
		name: "Alstom India",
		type: "oem",
		industry: "railway",
		city: "Bangalore",
		state: "Karnataka"
	},
	{
		name: "Bosch India",
		type: "tier1",
		industry: "automotive",
		city: "Bangalore",
		state: "Karnataka"
	},
	{
		name: "ZF Group India",
		type: "tier1",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Forvia (Faurecia)",
		type: "tier1",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Valeo India",
		type: "tier1",
		industry: "automotive",
		city: "Chennai",
		state: "Tamil Nadu"
	},
	{
		name: "Magna International",
		type: "tier1",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Lear Corporation",
		type: "tier1",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Gestamp India",
		type: "tier1",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Brose India",
		type: "tier1",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Yazaki India",
		type: "tier1",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Motherson Group",
		type: "tier1",
		industry: "automotive",
		city: "Noida",
		state: "Uttar Pradesh"
	},
	{
		name: "Continental Automotive",
		type: "tier1",
		industry: "automotive",
		city: "Bangalore",
		state: "Karnataka"
	},
	{
		name: "Denso India",
		type: "tier1",
		industry: "automotive",
		city: "Gurugram",
		state: "Haryana"
	},
	{
		name: "Aisin India",
		type: "tier1",
		industry: "automotive",
		city: "Bangalore",
		state: "Karnataka"
	},
	{
		name: "Schaeffler India",
		type: "tier1",
		industry: "industrial",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "SKF India",
		type: "tier1",
		industry: "industrial",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Minda Industries",
		type: "tier1",
		industry: "automotive",
		city: "Gurugram",
		state: "Haryana"
	},
	{
		name: "Sona BLW Precision",
		type: "tier1",
		industry: "automotive",
		city: "Gurugram",
		state: "Haryana"
	},
	{
		name: "Bharat Forge",
		type: "tier1",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Endurance Technologies",
		type: "tier1",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Sundaram Clayton",
		type: "tier1",
		industry: "automotive",
		city: "Chennai",
		state: "Tamil Nadu"
	},
	{
		name: "Jay Engineering",
		type: "tier2",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Precision Auto Components",
		type: "tier2",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Sharda Motor Industries",
		type: "tier2",
		industry: "automotive",
		city: "Noida",
		state: "Uttar Pradesh"
	},
	{
		name: "Steel Strips Wheels",
		type: "tier2",
		industry: "automotive",
		city: "Chandigarh",
		state: "Punjab"
	},
	{
		name: "Suprajit Engineering",
		type: "tier2",
		industry: "automotive",
		city: "Bangalore",
		state: "Karnataka"
	},
	{
		name: "Gabriel India",
		type: "tier2",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Jamna Auto Industries",
		type: "tier2",
		industry: "commercial_vehicle",
		city: "Yamuna Nagar",
		state: "Haryana"
	},
	{
		name: "Alicon Castalloy",
		type: "tier2",
		industry: "automotive",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Sandhar Technologies",
		type: "tier2",
		industry: "automotive",
		city: "Gurugram",
		state: "Haryana"
	},
	{
		name: "Lumax Industries",
		type: "tier2",
		industry: "automotive",
		city: "Gurugram",
		state: "Haryana"
	},
	{
		name: "Setco Automotive",
		type: "tier2",
		industry: "commercial_vehicle",
		city: "Ahmedabad",
		state: "Gujarat"
	},
	{
		name: "Sundaram Brake Linings",
		type: "tier2",
		industry: "automotive",
		city: "Chennai",
		state: "Tamil Nadu"
	},
	{
		name: "Indo Toolings",
		type: "tier2",
		industry: "industrial",
		city: "Pune",
		state: "Maharashtra"
	},
	{
		name: "Craftsman Automation",
		type: "tier2",
		industry: "industrial",
		city: "Coimbatore",
		state: "Tamil Nadu"
	},
	{
		name: "Godrej Precision",
		type: "tier2",
		industry: "consumer",
		city: "Mumbai",
		state: "Maharashtra"
	}
];
var PRODUCT_TYPES = [
	"press_part",
	"welded_assembly",
	"tubular_assembly",
	"injection_molded",
	"machined_component",
	"casting",
	"forging",
	"tool",
	"fixture",
	"gauge"
];
var PROCESSES = [
	"press_parts",
	"injection_molding",
	"machining",
	"fabrication",
	"casting",
	"tool_manufacturing",
	"assembly",
	"other"
];
var PRIORITIES = [
	"low",
	"normal",
	"high",
	"critical"
];
var STATUSES = [
	"rfq_received",
	"rfq_preparation",
	"department_reviews",
	"development_consolidation",
	"pricing_review",
	"management_review",
	"quote_preparation",
	"quote_submitted",
	"won",
	"lost",
	"hold",
	"cancelled"
];
var PART_NAMES = [
	"Front Bumper Bracket LH",
	"Front Bumper Bracket RH",
	"Door Hinge Upper",
	"Door Hinge Lower",
	"Cross Member Assembly",
	"Reinforcement Panel Front",
	"A-Pillar Inner",
	"B-Pillar Reinforcement",
	"Seat Cross Member",
	"Floor Pan Reinforcement",
	"Dash Panel Support",
	"Engine Mounting Bracket",
	"Exhaust Hanger Bracket",
	"Battery Tray Assembly",
	"Suspension Tower Cap",
	"Shock Absorber Mount",
	"Steering Column Bracket",
	"Pedal Box Assembly",
	"Wiper Motor Bracket",
	"Headlamp Housing",
	"Fuel Filler Pipe Bracket",
	"Spare Wheel Carrier",
	"Tailgate Hinge",
	"Bonnet Hinge Assembly",
	"Radiator Support Upper",
	"Radiator Support Lower",
	"Fender Bracket",
	"Bumper Stay Front",
	"ECU Housing",
	"Inverter Case",
	"Motor Housing",
	"Gearbox Cover",
	"Clutch Housing",
	"Flywheel Housing",
	"Oil Sump",
	"Cylinder Head Cover",
	"Throttle Body Housing",
	"ABS Module Bracket",
	"Caliper Bracket",
	"Rotor Shield"
];
var REVISION_REASONS = [
	"Drawing change by customer",
	"Volume revision",
	"Tolerance tightened",
	"Material specification updated",
	"Commercial terms revised",
	"Design change (weight reduction)",
	"Process change requested"
];
var REJECTION_REASONS = [
	"Material not available in spec",
	"Supplier capacity issue",
	"Technical feasibility concern",
	"Tool complexity too high",
	"Commercially not viable"
];
var LOSS_CATEGORIES = [
	"price_too_high",
	"technical_limitation",
	"capacity_issue",
	"competition",
	"customer_cancelled",
	"commercial_terms"
];
//#endregion
//#region src/lib/demo/generator.ts
/**
* MfgCal Demo Seed Generator v1.0
* Generates 300+ RFQs, 50 customers, tasks, quotations, revisions, etc.
* Designed for realistic multi-year manufacturing demo environment.
*/
function id() {
	return crypto.randomUUID();
}
function pick(arr) {
	return arr[Math.floor(Math.random() * arr.length)];
}
function randInt(min, max) {
	return Math.floor(Math.random() * (max - min + 1)) + min;
}
function randFloat(min, max) {
	return Math.round((Math.random() * (max - min) + min) * 100) / 100;
}
/** All demo users use password: demo@123 */
var DEMO_PASSWORD = "demo@123";
async function hashDemoPassword() {
	const encoder = new TextEncoder();
	const salt = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(16));
	const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(DEMO_PASSWORD), "PBKDF2", false, ["deriveBits"]);
	const hash = await crypto.subtle.deriveBits({
		name: "PBKDF2",
		salt,
		iterations: 1e5,
		hash: "SHA-256"
	}, keyMaterial, 256);
	return `pbkdf2:100000:${Array.from(salt).map((b) => b.toString(16).padStart(2, "0")).join("")}:${Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}
function date(year, month) {
	const m = month ?? randInt(1, 12);
	const d = randInt(1, 28);
	return `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
function addDays(d, days) {
	const dt = new Date(d);
	dt.setDate(dt.getDate() + days);
	return dt.toISOString().slice(0, 10);
}
async function seedDemoWorkspace(db) {
	const companyId = DEMO_COMPANY.id;
	const stats = {
		companies: 1,
		users: 0,
		customers: 0,
		rfqs: 0,
		tasks: 0,
		quotations: 0,
		revisions: 0
	};
	await db.prepare(`INSERT OR REPLACE INTO companies (id, company_code, company_name, industry, gst_number, city, state, country, contact_person, contact_email, contact_phone, subscription_plan, workspace_status, use_dynamic_workflow) VALUES (?,?,?,?,?,?,?,'India',?,?,?,'professional','active',1)`).bind(companyId, DEMO_COMPANY.code, DEMO_COMPANY.name, DEMO_COMPANY.industry, DEMO_COMPANY.gst, DEMO_COMPANY.city, DEMO_COMPANY.state, DEMO_COMPANY.contact, DEMO_COMPANY.email, DEMO_COMPANY.phone).run();
	const deptIds = {};
	for (const dept of DEMO_DEPARTMENTS) {
		const did = id();
		deptIds[dept.code] = did;
		await db.prepare(`INSERT OR REPLACE INTO departments (id, company_id, department_code, department_name, is_active) VALUES (?,?,?,?,1)`).bind(did, companyId, dept.code, dept.name).run();
	}
	const userIds = {};
	const usersByDept = {};
	const passwordHash = await hashDemoPassword();
	for (const u of DEMO_USERS) {
		const uid = id();
		userIds[u.code] = uid;
		if (!usersByDept[u.dept]) usersByDept[u.dept] = [];
		usersByDept[u.dept].push(uid);
		await db.prepare(`INSERT OR REPLACE INTO users (id, company_id, department_id, employee_code, first_name, last_name, email, password_hash, is_active) VALUES (?,?,?,?,?,?,?,?,1)`).bind(uid, companyId, deptIds[u.dept], u.code, u.first, u.last, u.email, passwordHash).run();
		stats.users++;
	}
	const customerIds = [];
	for (let i = 0; i < DEMO_CUSTOMERS.length; i++) {
		const c = DEMO_CUSTOMERS[i];
		const cid = id();
		customerIds.push(cid);
		const code = `CUST${String(i + 1).padStart(3, "0")}`;
		await db.prepare(`INSERT OR REPLACE INTO customers (id, company_id, customer_code, customer_name, customer_type, industry, city, state, country, status, health_status, health_score, primary_contact_name, primary_contact_email) VALUES (?,?,?,?,?,?,?,?,'India','active',?,?,?,?)`).bind(cid, companyId, code, c.name, c.type, c.industry, c.city, c.state, i < 20 ? "active" : i < 35 ? "cooling" : i < 45 ? "dormant" : "at_risk", randInt(20, 95), `Contact ${i + 1}`, `contact${i + 1}@${c.name.toLowerCase().replace(/[^a-z]/g, "")}.com`).run();
		stats.customers++;
	}
	const rfqIds = [];
	const yearDistribution = [
		{
			year: 2025,
			count: 100
		},
		{
			year: 2026,
			count: 130
		},
		{
			year: 2027,
			count: 70
		}
	];
	let seqByMonth = {};
	for (const { year, count } of yearDistribution) for (let i = 0; i < count; i++) {
		const rfqId = id();
		rfqIds.push(rfqId);
		const month = randInt(1, year === 2027 ? 6 : 12);
		const key = `${year}-${String(month).padStart(2, "0")}`;
		seqByMonth[key] = (seqByMonth[key] || 0) + 1;
		const rfqNumber = `RFQ-${year}-${String(month).padStart(2, "0")}-${String(seqByMonth[key]).padStart(4, "0")}`;
		const receivedDate = date(year, month);
		const dueDate = addDays(receivedDate, randInt(10, 45));
		const customerId = pick(customerIds);
		const status = pick(STATUSES);
		const priority = pick(PRIORITIES);
		const process = pick(PROCESSES);
		const productType = pick(PRODUCT_TYPES);
		const partName = pick(PART_NAMES);
		const value = randInt(5e4, 25e6);
		const ownerId = pick(usersByDept["BD"]);
		const devId = pick(usersByDept["PD"]);
		Math.floor((Date.now() - new Date(receivedDate).getTime()) / 864e5);
		await db.prepare(`INSERT INTO rfqs (id, company_id, internal_rfq_number, customer_id, customer_rfq_number, customer_part_number, customer_drawing_number, industry, product_type, manufacturing_process, part_name, annual_volume, rfq_received_date, quote_due_date, business_potential, priority, current_status, revision_count, rfq_owner_id, assigned_development_user_id, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,?)`).bind(rfqId, companyId, rfqNumber, customerId, `CUST-RFQ-${randInt(1e3, 9999)}`, `PN-${randInt(1e4, 99999)}`, `DWG-${randInt(1e3, 9999)}-A`, pick([
			"automotive",
			"commercial_vehicle",
			"agriculture",
			"industrial"
		]), productType, process, partName, randInt(5e3, 5e5), receivedDate, dueDate, value, priority, status, ownerId, devId, ownerId, `${receivedDate} 09:${String(randInt(0, 59)).padStart(2, "0")}:00`).run();
		if ([
			"department_reviews",
			"development_consolidation",
			"pricing_review",
			"management_review",
			"quote_preparation",
			"quote_submitted",
			"won",
			"lost"
		].includes(status)) for (const dept of [
			"MFG_ENG",
			"TOOL_ENG",
			"MATERIAL",
			"SOURCING"
		]) {
			const assignedTo = pick(usersByDept[dept] || usersByDept["PD"]);
			const taskStatus = status === "department_reviews" ? pick([
				"assigned",
				"in_progress",
				"completed",
				"overdue"
			]) : "completed";
			const targetDate = addDays(receivedDate, randInt(5, 15));
			const completedDate = taskStatus === "completed" ? addDays(targetDate, randInt(-2, 5)) : null;
			await db.prepare(`INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, assigned_date, target_date, actual_completion_date, status) VALUES (?,?,?,?,?,?,?,?,?,?)`).bind(id(), companyId, rfqId, deptIds[dept], assignedTo, pick(usersByDept["PD"]), addDays(receivedDate, 2), targetDate, completedDate, taskStatus).run();
			stats.tasks++;
		}
		if (status === "won" || status === "lost") {
			const outcomeDate = addDays(dueDate, randInt(0, 30));
			await db.prepare(`INSERT INTO rfq_outcomes (id, company_id, rfq_id, outcome, outcome_date, business_value, loss_reason, loss_category, created_by) VALUES (?,?,?,?,?,?,?,?,?)`).bind(id(), companyId, rfqId, status, outcomeDate, status === "won" ? value : null, status === "lost" ? pick(REJECTION_REASONS) : null, status === "lost" ? pick(LOSS_CATEGORIES) : null, ownerId).run();
		}
		stats.rfqs++;
	}
	const rfqsForRevision = rfqIds.slice(0, 75);
	for (const rfqId of rfqsForRevision) {
		const revCount = randInt(1, 3);
		for (let r = 1; r <= revCount; r++) {
			await db.prepare(`INSERT INTO rfq_revisions (id, company_id, rfq_id, revision_number, revision_reason, created_by, affected_departments, revision_status) VALUES (?,?,?,?,?,?,?,?)`).bind(id(), companyId, rfqId, r, pick(REVISION_REASONS), pick(usersByDept["BD"]), JSON.stringify(["MFG_ENG", "TOOL_ENG"]), r === revCount ? "pending" : "completed").run();
			stats.revisions++;
		}
		await db.prepare(`UPDATE rfqs SET revision_count = ? WHERE id = ?`).bind(revCount, rfqId).run();
	}
	const wonLostRfqs = rfqIds.slice(0, 250);
	for (let i = 0; i < wonLostRfqs.length; i++) {
		const rfqId = wonLostRfqs[i];
		const year = i < 100 ? 2025 : i < 200 ? 2026 : 2027;
		const month = randInt(1, 12);
		const quoNum = `QUO-${year}-${String(month).padStart(2, "0")}-${String(i + 1).padStart(4, "0")}`;
		const price = randFloat(25, 850);
		const quoStatus = i < 80 ? "won" : i < 150 ? "lost" : i < 220 ? "submitted" : "draft";
		await db.prepare(`INSERT INTO quotations (id, company_id, rfq_id, cost_sheet_id, quotation_number, revision, quoted_price, tooling_price, annual_volume, status, created_by, created_at) VALUES (?,?,?,?,?,0,?,?,?,?,?,?)`).bind(id(), companyId, rfqId, id(), quoNum, price, randInt(1e5, 5e6), randInt(1e4, 5e5), quoStatus, pick(usersByDept["PRICING"]), `${year}-${String(month).padStart(2, "0")}-${String(randInt(1, 28)).padStart(2, "0")} 10:00:00`).run();
		stats.quotations++;
	}
	for (let i = 0; i < 100; i++) await db.prepare(`INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by, performed_at) VALUES (?,?,?,?,?,?,?)`).bind(id(), companyId, pick(rfqIds), pick([
		"rfq.created",
		"rfq.status_changed",
		"task.assigned",
		"task.completed",
		"outcome.recorded"
	]), "{}", pick(Object.values(userIds)), `${date(2026)} ${String(randInt(8, 18)).padStart(2, "0")}:${String(randInt(0, 59)).padStart(2, "0")}:00`).run();
	for (let i = 0; i < 50; i++) await db.prepare(`INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, is_read, created_at) VALUES (?,?,?,?,?,?,?,?,?)`).bind(id(), companyId, pick(Object.values(userIds)), pick(rfqIds), pick([
		"task_assigned",
		"rfq_created",
		"escalation_notice",
		"management_approved"
	]), "Demo Notification", "This is a demo notification.", randInt(0, 1), `${date(2026)} 10:00:00`).run();
	return stats;
}
async function resetDemoWorkspace(db) {
	const companyId = DEMO_COMPANY.id;
	for (const table of [
		"notifications",
		"rfq_activity_logs",
		"rfq_outcomes",
		"quotations",
		"rfq_revisions",
		"rfq_department_tasks",
		"rfq_department_targets",
		"rfq_status_history",
		"rfqs",
		"customers",
		"users",
		"departments"
	]) await db.prepare(`DELETE FROM ${table} WHERE company_id = ?`).bind(companyId).run();
	await db.prepare(`DELETE FROM companies WHERE id = ?`).bind(companyId).run();
	return seedDemoWorkspace(db);
}
//#endregion
//#region src/pages/workspace/api/demo-seed.ts
var demo_seed_exports = /* @__PURE__ */ __exportAll({
	POST: () => POST,
	prerender: () => false
});
var json = (d, s = 200) => new Response(JSON.stringify(d), {
	status: s,
	headers: { "Content-Type": "application/json" }
});
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (user.role !== "admin" && user.role !== "owner" && user.role !== "super_admin") return json({ error: "Admin only" }, 403);
	const db = env.DB;
	const body = await request.json().catch(() => ({}));
	try {
		return json({
			success: true,
			...body.reset ? await resetDemoWorkspace(db) : await seedDemoWorkspace(db)
		});
	} catch (e) {
		return json({ error: e.message }, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/demo-seed@_@ts
var page = () => demo_seed_exports;
//#endregion
export { page };
