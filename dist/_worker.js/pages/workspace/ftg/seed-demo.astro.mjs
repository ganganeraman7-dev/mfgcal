globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, g as renderHead, r as renderTemplate } from '../../../chunks/astro/server_BaikB3hC.mjs';
export { renderers } from '../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$SeedDemo = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$SeedDemo;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const companyId = user.company_id;
  let result = null;
  if (Astro2.request.method === "POST" && companyId) {
    let uuid = function() {
      return crypto.randomUUID();
    }, pick = function(arr) {
      return arr[Math.floor(Math.random() * arr.length)];
    }, dateStr = function(d) {
      return d.toISOString().slice(0, 10);
    }, addDays = function(d, n) {
      const r = new Date(d);
      r.setDate(r.getDate() + n);
      return r;
    }, randInt = function(min, max) {
      return Math.floor(Math.random() * (max - min + 1)) + min;
    };
    const customers = [
      { id: "ftg-cust-01", name: "Tata Motors", contact: "Rajesh Sharma", email: "rajesh.sharma@tatamotors.com", phone: "+91 20 6613 5000" },
      { id: "ftg-cust-02", name: "Mahindra & Mahindra", contact: "Priya Deshmukh", email: "priya.deshmukh@mahindra.com", phone: "+91 22 2490 1441" },
      { id: "ftg-cust-03", name: "Maruti Suzuki", contact: "Anil Gupta", email: "anil.gupta@maruti.co.in", phone: "+91 124 471 8000" },
      { id: "ftg-cust-04", name: "Honda Cars India", contact: "Kenji Tanaka", email: "kenji.tanaka@honda.co.in", phone: "+91 120 255 9000" },
      { id: "ftg-cust-05", name: "Toyota Kirloskar", contact: "Venkat Raman", email: "venkat.raman@toyota.co.in", phone: "+91 80 6619 1000" },
      { id: "ftg-cust-06", name: "Volkswagen India", contact: "Hans Mueller", email: "hans.mueller@vw.co.in", phone: "+91 20 6740 0000" },
      { id: "ftg-cust-07", name: "Skoda Auto India", contact: "Martin Novak", email: "martin.novak@skoda.co.in", phone: "+91 20 6740 0100" },
      { id: "ftg-cust-08", name: "Force Motors", contact: "Suresh Patil", email: "suresh.patil@forcemotors.com", phone: "+91 20 2714 6800" },
      { id: "ftg-cust-09", name: "Bajaj Auto", contact: "Nitin Joshi", email: "nitin.joshi@bajajauto.co.in", phone: "+91 20 2740 7000" },
      { id: "ftg-cust-10", name: "TVS Motor", contact: "Karthik Sundaram", email: "karthik.sundaram@tvsmotor.com", phone: "+91 44 2840 7000" },
      { id: "ftg-cust-11", name: "Hyundai Motor India", contact: "Park Jin-ho", email: "park.jinho@hyundai.co.in", phone: "+91 44 4500 8000" },
      { id: "ftg-cust-12", name: "Kia India", contact: "Lee Sung-min", email: "lee.sungmin@kia.co.in", phone: "+91 40 4500 9000" },
      { id: "ftg-cust-13", name: "MG Motor India", contact: "Zhang Wei", email: "zhang.wei@mgmotor.co.in", phone: "+91 79 6137 0000" },
      { id: "ftg-cust-14", name: "Tata Motors EV", contact: "Amit Desai", email: "amit.desai@tatamotorsev.com", phone: "+91 20 6613 6000" },
      { id: "ftg-cust-15", name: "Stellantis India", contact: "Pierre Dubois", email: "pierre.dubois@stellantis.co.in", phone: "+91 44 3920 0000" }
    ];
    const vendors = [
      { id: "ftg-vend-01", name: "ABC Tooling Pvt Ltd", code: "VND-001", contact: "Ramesh Kumar", email: "ramesh@abctooling.com", phone: "+91 20 2563 1000", status: "active" },
      { id: "ftg-vend-02", name: "Precision Engineering Works", code: "VND-002", contact: "Sunil Patil", email: "sunil@precisioneng.in", phone: "+91 20 2456 7890", status: "active" },
      { id: "ftg-vend-03", name: "Apex Fixture Solutions", code: "VND-003", contact: "Vikram Singh", email: "vikram@apexfixtures.com", phone: "+91 124 456 7890", status: "active" },
      { id: "ftg-vend-04", name: "Sigma Gauges & Tools", code: "VND-004", contact: "Manoj Deshmukh", email: "manoj@sigmagauges.com", phone: "+91 20 2789 4561", status: "active" },
      { id: "ftg-vend-05", name: "Global Tool Room", code: "VND-005", contact: "Ashok Mehta", email: "ashok@globaltoolroom.com", phone: "+91 22 2867 3400", status: "active" },
      { id: "ftg-vend-06", name: "Techno Tooling Industries", code: "VND-006", contact: "Sandeep Rao", email: "sandeep@technotooling.in", phone: "+91 80 2345 6789", status: "active" },
      { id: "ftg-vend-07", name: "Prime Engineering Corp", code: "VND-007", contact: "Deepak Jain", email: "deepak@primeeng.co.in", phone: "+91 20 2678 9012", status: "active" },
      { id: "ftg-vend-08", name: "Diamond Die & Mould", code: "VND-008", contact: "Prakash Kulkarni", email: "prakash@diamonddie.com", phone: "+91 20 2456 1234", status: "active" },
      { id: "ftg-vend-09", name: "Shree Engineering", code: "VND-009", contact: "Ganesh Mane", email: "ganesh@shreeeng.com", phone: "+91 20 2789 5678", status: "active" },
      { id: "ftg-vend-10", name: "National Tool Works", code: "VND-010", contact: "Rajendra Shah", email: "rajendra@nationaltool.in", phone: "+91 22 2890 1234", status: "active" },
      { id: "ftg-vend-11", name: "Ace Precision Tools", code: "VND-011", contact: "Vijay Thakur", email: "vijay@aceprecision.com", phone: "+91 124 567 8901", status: "delayed" },
      { id: "ftg-vend-12", name: "Star Fixtures Pvt Ltd", code: "VND-012", contact: "Mahesh Gupta", email: "mahesh@starfixtures.com", phone: "+91 20 2567 8901", status: "active" },
      { id: "ftg-vend-13", name: "Ultra Gauge Systems", code: "VND-013", contact: "Arun Patel", email: "arun@ultragauge.com", phone: "+91 79 2345 6789", status: "active" },
      { id: "ftg-vend-14", name: "Metro Tool & Die", code: "VND-014", contact: "Sanjay Verma", email: "sanjay@metrotooldie.com", phone: "+91 120 456 7890", status: "delayed" },
      { id: "ftg-vend-15", name: "Excel Manufacturing", code: "VND-015", contact: "Harish Nair", email: "harish@excelmfg.in", phone: "+91 44 2890 1234", status: "active" },
      { id: "ftg-vend-16", name: "Bharat Tool Room", code: "VND-016", contact: "Dinesh Kumar", email: "dinesh@bharattoolroom.com", phone: "+91 20 2678 5678", status: "active" },
      { id: "ftg-vend-17", name: "Sharda Engineering", code: "VND-017", contact: "Mohan Das", email: "mohan@shardaeng.com", phone: "+91 22 2567 1234", status: "critical" },
      { id: "ftg-vend-18", name: "Reliable Fixtures", code: "VND-018", contact: "Kishore Reddy", email: "kishore@reliablefixtures.in", phone: "+91 40 2345 6789", status: "active" },
      { id: "ftg-vend-19", name: "Om Sai Tooling", code: "VND-019", contact: "Sachin Jadhav", email: "sachin@omsaitooling.com", phone: "+91 20 2890 5678", status: "active" },
      { id: "ftg-vend-20", name: "Prayag Engineering", code: "VND-020", contact: "Naveen Mishra", email: "naveen@prayageng.com", phone: "+91 571 234 5678", status: "active" },
      { id: "ftg-vend-21", name: "Dura Tools India", code: "VND-021", contact: "Anand Iyer", email: "anand@duratools.in", phone: "+91 44 2678 9012", status: "active" },
      { id: "ftg-vend-22", name: "Sagar Precision", code: "VND-022", contact: "Rohit Sagar", email: "rohit@sagarprecision.com", phone: "+91 20 2456 9012", status: "active" },
      { id: "ftg-vend-23", name: "Jay Tooling Services", code: "VND-023", contact: "Jayant Patil", email: "jayant@jaytooling.com", phone: "+91 20 2345 1234", status: "delayed" },
      { id: "ftg-vend-24", name: "Kiran Fixture Works", code: "VND-024", contact: "Kiran Bhosale", email: "kiran@kiranfixtures.in", phone: "+91 20 2567 5678", status: "active" },
      { id: "ftg-vend-25", name: "Zenith Gauges", code: "VND-025", contact: "Suresh Rathi", email: "suresh@zenithgauges.com", phone: "+91 20 2890 9012", status: "active" }
    ];
    const partNames = ["Door Inner", "Floor Assembly", "Seat Bracket", "Battery Tray", "Front Cross Member", "Rear Bumper", "Hood Inner", "Fender Inner", "Roof Panel", "Dash Panel", "A-Pillar", "B-Pillar", "Side Member", "Tunnel", "Spare Wheel Tub", "Front Door Hinge", "Rear Door Hinge", "Front Suspension Mount", "Rear Suspension Mount", "Engine Mount Bracket", "Exhaust Bracket", "Fuel Tank Strap", "Wheel Arch", "Rocker Panel", "Header Rail", "Windshield Frame", "Tailgate Inner", "Quarter Panel", "Package Tray", "Parcel Shelf", "Cowl Panel", "Plenum Chamber", "Front Rail", "Rear Floor Pan", "Center Pillar", "Door Beam", "Side Impact Bar", "Crash Box", "Front End Module", "IP Beam", "Steering Column Bracket", "Pedal Box Assembly", "ABS Bracket", "Wiring Harness Bracket", "Battery Bracket EV", "Motor Mount EV", "Inverter Bracket", "Charge Port Housing", "Under Body Shield", "Cross Car Beam"];
    const programs = ["Platform X1", "Platform X2", "Platform Y1", "Model Alpha", "Model Beta", "EV Platform", "SUV 2026", "Sedan Refresh", "Compact EV", "Pickup Platform"];
    const toolNames = ["Progressive Die", "Draw Die", "Trim Die", "Pierce Die", "Flange Die", "Cam Die", "Form Die", "Restrike Die", "Compound Die", "Transfer Die"];
    const fixtureNames = ["Welding Fixture", "Assembly Fixture", "Checking Fixture", "Holding Fixture", "Drill Fixture", "Rework Fixture", "Sub-Assy Fixture", "Final Assy Fixture"];
    const gaugeNames = ["Go/No-Go Gauge", "Profile Gauge", "Flush & Gap Gauge", "Master Gauge", "Attribute Gauge", "Variable Gauge", "Assembly Gauge", "Functional Gauge"];
    const teams = ["Design", "Manufacturing", "Quality", "Procurement", "Project Eng", "Tooling"];
    const remarks = ["On track", "Vendor confirmed", "Material delayed 3d", "Design revision req", "Customer approved", "Inspection passed", "Rework needed", "Waiting material", "Trial scheduled", "Dispatched"];
    const docNames = ["Design Drawing Rev A.pdf", "Design Drawing Rev B.pdf", "3D Model.step", "Material Certificate.pdf", "Assembly Photos.zip", "Trial Report.pdf", "Inspection Report.pdf", "Dispatch Challan.pdf"];
    const phaseDef = [
      { n: 1, name: "RFQ & PO", acts: ["RFQ Received", "Feasibility Review Completed", "Technical Clarification Completed", "Quotation Submitted", "Commercial Approval Received", "PO Received"] },
      { n: 2, name: "Design", acts: ["Design Started", "Concept Design Submitted", "Design Review Completed", "Design Approved"] },
      { n: 3, name: "Manufacturing", acts: ["Material Ordered", "Material Received", "Machining Started", "Machining Completed", "Assembly Started", "Assembly Completed"] },
      { n: 4, name: "Trial & Dispatch", acts: ["Internal Trial Completed", "Trial Report Submitted", "Customer Trial Completed", "Corrections/Rework Completed", "Final Inspection Completed", "Ready For Dispatch", "Dispatched", "Delivery Proof Submitted"] }
    ];
    async function batchRun(stmts2) {
      for (let i = 0; i < stmts2.length; i += 40) {
        await db.batch(stmts2.slice(i, i + 40));
      }
    }
    let stmts = [];
    for (const c of customers) {
      stmts.push(db.prepare(`INSERT OR IGNORE INTO customers (id, company_id, company_name, contact_person, email, phone, created_at, updated_at) VALUES (?,?,?,?,?,?,datetime('now'),datetime('now'))`).bind(c.id, companyId, c.name, c.contact, c.email, c.phone));
    }
    for (const v of vendors) {
      stmts.push(db.prepare(`INSERT OR IGNORE INTO vendors (id, company_id, name, code, contact_name, email, phone, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,datetime('now'),datetime('now'))`).bind(v.id, companyId, v.name, v.code, v.contact, v.email, v.phone, v.status));
    }
    await batchRun(stmts);
    stmts = [];
    const projStatuses = [...Array(15).fill("completed"), ...Array(25).fill("active"), ...Array(10).fill("delayed")].sort(() => Math.random() - 0.5);
    const projects = [];
    for (let i = 0; i < 50; i++) {
      const yr = i < 20 ? 2025 : 2026;
      const startDate = new Date(yr, randInt(0, 11), randInt(1, 28));
      const sopDate = addDays(startDate, randInt(120, 365));
      const p = { id: `ftg-proj-${String(i + 1).padStart(3, "0")}`, code: `J${127 + i}`, name: partNames[i], cust: pick(customers).id, prog: pick(programs), sop: dateStr(sopDate), status: projStatuses[i], start: dateStr(startDate) };
      projects.push(p);
      stmts.push(db.prepare(`INSERT OR IGNORE INTO ftg_projects (id, company_id, project_code, name, customer_id, program, sop_date, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)`).bind(p.id, companyId, p.code, p.name, p.cust, p.prog, p.sop, p.status, p.start, p.start));
    }
    await batchRun(stmts);
    const ftgTypes = [...Array(250).fill("tool"), ...Array(150).fill("fixture"), ...Array(100).fill("gauge")].sort(() => Math.random() - 0.5);
    for (let batch = 0; batch < 10; batch++) {
      stmts = [];
      const startIdx = batch * 50;
      const endIdx = Math.min(startIdx + 50, 500);
      for (let i = startIdx; i < endIdx; i++) {
        const type = ftgTypes[i];
        const proj = pick(projects);
        const vendor = pick(vendors);
        const ftgStart = addDays(new Date(proj.start), randInt(7, 30));
        const targetDate = addDays(ftgStart, randInt(60, 180));
        let status;
        if (proj.status === "completed") status = Math.random() < 0.85 ? "completed" : "ready_for_dispatch";
        else if (proj.status === "delayed") status = Math.random() < 0.4 ? "delayed" : Math.random() < 0.6 ? "in_progress" : "completed";
        else status = pick(["in_progress", "in_progress", "in_progress", "completed", "completed", "delayed", "ready_for_dispatch"]);
        const nameList = type === "tool" ? toolNames : type === "fixture" ? fixtureNames : gaugeNames;
        const ftgId = `ftg-item-${String(i + 1).padStart(4, "0")}`;
        const ftgNum = `FTG-${2025 + Math.floor(i / 300)}-${String(i + 1).padStart(4, "0")}`;
        const ftgTitle = `${pick(nameList)} - ${proj.name}`;
        const updAt = dateStr(addDays(ftgStart, randInt(10, 90)));
        stmts.push(db.prepare(`INSERT OR IGNORE INTO ftgs (id, project_id, vendor_id, company_id, ftg_number, title, status, priority, due_date, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`).bind(
          ftgId,
          proj.id,
          vendor.id,
          companyId,
          ftgNum,
          ftgTitle,
          status,
          pick(["normal", "high", "critical"]),
          dateStr(targetDate),
          dateStr(ftgStart),
          updAt
        ));
        const isComplete = status === "completed" || status === "ready_for_dispatch";
        const completedCount = isComplete ? 24 : status === "delayed" ? randInt(8, 16) : randInt(4, 20);
        let actIdx = 0;
        let dayOff = 0;
        for (const phase of phaseDef) {
          for (const actTitle of phase.acts) {
            actIdx++;
            const ps = addDays(ftgStart, dayOff);
            const dur = randInt(3, 12);
            const pe = addDays(ps, dur);
            dayOff += dur;
            let actStatus = "not_started", as1 = null, ae1 = null;
            if (actIdx <= completedCount) {
              actStatus = "completed";
              as1 = dateStr(addDays(ps, randInt(-1, 2)));
              ae1 = dateStr(addDays(pe, randInt(-2, status === "delayed" ? 12 : 3)));
            } else if (actIdx === completedCount + 1) {
              actStatus = status === "delayed" ? "delayed" : "in_progress";
              as1 = dateStr(addDays(ps, randInt(0, 2)));
            }
            stmts.push(db.prepare(`INSERT OR IGNORE INTO ftg_activities (id, ftg_id, phase_number, phase_name, sequence, title, status, plan_start_date, plan_end_date, actual_start_date, actual_end_date, responsible_team, remarks, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
              uuid(),
              ftgId,
              phase.n,
              phase.name,
              actIdx,
              actTitle,
              actStatus,
              dateStr(ps),
              dateStr(pe),
              as1,
              ae1,
              pick(teams),
              actIdx <= completedCount ? pick(remarks) : null,
              dateStr(ftgStart),
              updAt
            ));
          }
        }
        for (let d = 0; d < randInt(2, 4); d++) {
          const di = randInt(0, docNames.length - 1);
          stmts.push(db.prepare(`INSERT OR IGNORE INTO ftg_documents (id, company_id, file_name, file_size, file_type, storage_key, uploaded_by, ftg_id, project_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`).bind(
            uuid(),
            companyId,
            docNames[di],
            randInt(5e4, 5e6),
            "application/pdf",
            `ftg/${companyId}/${ftgId}/${docNames[di]}`,
            user.id,
            ftgId,
            proj.id,
            updAt
          ));
        }
      }
      await batchRun(stmts);
    }
    stmts = [];
    const ntypes = ["activity_updated", "document_uploaded", "target_date_missed", "ftg_delayed", "ftg_completed"];
    for (let i = 0; i < 100; i++) {
      const d = addDays(new Date(2025, 0, 1), randInt(0, 540));
      stmts.push(db.prepare(`INSERT INTO ftg_notifications (id, user_id, type, recipient, subject, sent, created_at) VALUES (?,?,?,?,?,1,?)`).bind(uuid(), user.id, pick(ntypes), user.email, `FTG Update #${i + 1}`, dateStr(d)));
    }
    await batchRun(stmts);
    result = { success: true, created: { customers: 15, vendors: 25, projects: 50, ftgs: 500, activities: 12e3, documents: "~1500", notifications: 100 } };
  }
  return renderTemplate`<html> <head><title>Seed FTG Demo</title>${renderHead()}</head> <body style="font-family:sans-serif;background:#111;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"> <div style="text-align:center;max-width:500px"> <h1 style="color:#6366f1">🔧 FTG Demo Data</h1> <p style="color:#888">Account: <strong style="color:#fff">${user.email}</strong></p> <p style="color:#888">Company ID: ${companyId}</p> ${result ? renderTemplate`<div style="background:#062a1e;border:1px solid #10b981;padding:20px;border-radius:12px;margin-top:20px"> <h2 style="color:#10b981;margin:0 0 10px">✅ Demo Data Created!</h2> <pre style="text-align:left;color:#10b981;font-size:14px">${JSON.stringify(result.created, null, 2)}</pre> <a href="/workspace/ftg/" style="display:inline-block;margin-top:16px;padding:12px 24px;background:#6366f1;color:white;border-radius:8px;text-decoration:none;font-weight:bold">Go to FTG Dashboard →</a> </div>` : renderTemplate`<form method="POST"> <p style="color:#666;font-size:14px;margin-bottom:20px">This will create 500 FTGs, 50 projects, 25 vendors, 12,000 activities and more.<br>Takes about 30 seconds.</p> <button type="submit" style="padding:16px 40px;font-size:18px;background:#6366f1;color:white;border:none;border-radius:8px;cursor:pointer;font-weight:bold">Generate Demo Data</button> </form>`} </div> </body></html>`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/seed-demo.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/seed-demo.astro";
const $$url = "/workspace/ftg/seed-demo/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$SeedDemo,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
