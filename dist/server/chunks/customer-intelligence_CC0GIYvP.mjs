globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { n as getStatusFromDays } from "./status_AwrOq4Ou.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/customers/dashboard.ts
/**
* Customer Intelligence Dashboard Engine v2.0
* Complete analytics: year-wise performance, revenue trends, RFQ funnel,
* product mix, part performance, win/loss, pipeline, dormancy, relationship.
*/
function resolveDateRange(preset, customFrom, customTo) {
	const now = /* @__PURE__ */ new Date();
	const y = now.getFullYear(), m = now.getMonth();
	const fmt = (d) => d.toISOString().slice(0, 10);
	switch (preset) {
		case "this_month": return {
			from: `${y}-${String(m + 1).padStart(2, "0")}-01`,
			to: fmt(now)
		};
		case "last_month": {
			const lm = m === 0 ? 11 : m - 1;
			const ly = m === 0 ? y - 1 : y;
			const last = new Date(ly, lm + 1, 0);
			return {
				from: `${ly}-${String(lm + 1).padStart(2, "0")}-01`,
				to: fmt(last)
			};
		}
		case "qtd": return {
			from: fmt(new Date(y, Math.floor(m / 3) * 3, 1)),
			to: fmt(now)
		};
		case "ytd": return {
			from: `${y}-01-01`,
			to: fmt(now)
		};
		case "current_year": return {
			from: `${y}-01-01`,
			to: `${y}-12-31`
		};
		case "previous_year": return {
			from: `${y - 1}-01-01`,
			to: `${y - 1}-12-31`
		};
		case "last_3_years": return {
			from: `${y - 2}-01-01`,
			to: fmt(now)
		};
		case "last_5_years": return {
			from: `${y - 4}-01-01`,
			to: fmt(now)
		};
		case "lifetime": return {
			from: "2000-01-01",
			to: fmt(now)
		};
		case "custom": return {
			from: customFrom || `${y}-01-01`,
			to: customTo || fmt(now)
		};
		default: return {
			from: `${y}-01-01`,
			to: fmt(now)
		};
	}
}
async function getCustomerHeader(db, companyId, customerId) {
	const row = await db.prepare(`
    SELECT c.id, c.company_name as customer_name, c.id as customer_code, 'other' as customer_type, 'active' as status,
      c.created_at, c.contact_person as primary_contact_name, c.email as primary_contact_email,
      MAX(r.rfq_received_date) as computed_last_rfq,
      COUNT(r.id) as total_rfqs,
      SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won,
      SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost,
      COALESCE(SUM(CASE WHEN (r.status IN ('quote_sent','quote_submitted') OR (r.quote_submitted_at IS NOT NULL AND r.status NOT IN ('won','lost','archived','cancelled'))) THEN COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value) ELSE 0 END),0) as pipeline
    FROM customers c
    LEFT JOIN rfqs r ON r.customer_id = c.id
    LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE c.id = ? AND c.company_id = ?
    GROUP BY c.id
  `).bind(customerId, companyId).first();
	if (!row) return null;
	let industry = null;
	try {
		industry = (await db.prepare(`SELECT industry FROM customers WHERE id = ?`).bind(customerId).first())?.industry || null;
	} catch (_) {}
	const lastRfq = row.computed_last_rfq || null;
	const daysSince = lastRfq ? Math.floor((Date.now() - new Date(lastRfq).getTime()) / 864e5) : 999;
	const closed = (row.won || 0) + (row.lost || 0);
	const winRate = closed > 0 ? row.won / closed * 100 : 0;
	const score = computeHealthScore(daysSince, row.total_rfqs || 0, winRate, row.pipeline || 0);
	return {
		id: row.id,
		customer_name: row.customer_name,
		customer_code: row.customer_code,
		customer_type: row.customer_type,
		status: row.status,
		industry,
		created_at: row.created_at,
		primary_contact_name: row.primary_contact_name,
		primary_contact_email: row.primary_contact_email,
		last_rfq_date: lastRfq,
		health_score: score,
		health_grade: scoreToGrade(score),
		strategic_class: classifyCustomer(score, row.pipeline || 0, daysSince)
	};
}
function computeHealthScore(daysSince, rfqCount, winRate, pipeline) {
	let s = 50;
	if (daysSince <= 7) s += 30;
	else if (daysSince <= 30) s += 20;
	else if (daysSince <= 60) s += 10;
	else if (daysSince <= 90) s += 0;
	else if (daysSince <= 180) s -= 15;
	else s -= 30;
	if (rfqCount >= 20) s += 15;
	else if (rfqCount >= 10) s += 10;
	else if (rfqCount >= 5) s += 5;
	s += Math.min(20, Math.floor(winRate / 5));
	if (pipeline > 1e7) s += 15;
	else if (pipeline > 5e6) s += 10;
	else if (pipeline > 1e6) s += 5;
	return Math.max(0, Math.min(100, s));
}
function scoreToGrade(s) {
	if (s >= 80) return "excellent";
	if (s >= 65) return "good";
	if (s >= 45) return "fair";
	if (s >= 25) return "poor";
	return "critical";
}
function classifyCustomer(score, pipeline, daysSince) {
	if (getStatusFromDays(daysSince).status === "dormant") return "dormant";
	if (score < 30) return "at_risk";
	if (score >= 75 && pipeline > 5e6) return "strategic";
	if (score >= 55) return "preferred";
	return "standard";
}
async function getDashboardKpis(db, companyId, customerId, range) {
	const [lifetime, period, parts] = await Promise.all([
		db.prepare(`
      SELECT COUNT(r.id) as total, 
        SUM(CASE WHEN r.status NOT IN ('won','lost','cancelled','hold') THEN 1 ELSE 0 END) as active,
        SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won,
        SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost,
        COALESCE(SUM(CASE WHEN (r.status IN ('quote_sent','quote_submitted') OR (r.quote_submitted_at IS NOT NULL AND r.status NOT IN ('won','lost','archived','cancelled'))) THEN COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value) ELSE 0 END),0) as pipeline,
        COALESCE(SUM(CASE WHEN o.outcome='won' THEN o.business_value ELSE 0 END),0) as lifetime_rev,
        COALESCE(AVG(COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value)),0) as avg_val,
        COALESCE(MAX(COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value)),0) as largest,
        COALESCE(MAX(CASE WHEN o.outcome='won' THEN o.business_value ELSE 0 END),0) as largest_won,
        SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as programs
      FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
      WHERE r.customer_id = ?
    `).bind(customerId).first(),
		db.prepare(`
      SELECT COALESCE(SUM(CASE WHEN o.outcome='won' THEN o.business_value ELSE 0 END),0) as rev
      FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
      WHERE r.customer_id = ? AND r.rfq_received_date BETWEEN ? AND ?
    `).bind(customerId, range.from, range.to).first(),
		db.prepare(`
      SELECT COUNT(DISTINCT r.part_name) as parts_quoted,
        COALESCE(SUM(r.quantity),0) as qty_quoted,
        COALESCE(SUM(CASE WHEN o.outcome='won' THEN r.quantity ELSE 0 END),0) as qty_won
      FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
      WHERE r.customer_id = ?
    `).bind(customerId).first()
	]);
	const won = lifetime?.won || 0, lost = lifetime?.lost || 0;
	const closed = won + lost;
	const total = lifetime?.total || 0;
	const lifetimeRev = lifetime?.lifetime_rev || 0;
	const yearsActive = Math.max(1, (/* @__PURE__ */ new Date()).getFullYear() - 2020);
	return {
		lifetime_revenue: lifetimeRev,
		period_revenue: period?.rev || 0,
		pipeline_value: lifetime?.pipeline || 0,
		total_rfqs: total,
		active_rfqs: lifetime?.active || 0,
		won_rfqs: won,
		lost_rfqs: lost,
		win_rate: closed > 0 ? Math.round(won / closed * 100) : 0,
		avg_rfq_value: Math.round(lifetime?.avg_val || 0),
		avg_annual_revenue: Math.round(lifetimeRev / yearsActive),
		largest_rfq: lifetime?.largest || 0,
		largest_won_rfq: lifetime?.largest_won || 0,
		total_parts_quoted: parts?.parts_quoted || 0,
		total_quantity_quoted: parts?.qty_quoted || 0,
		total_quantity_won: parts?.qty_won || 0,
		total_programs_awarded: lifetime?.programs || 0
	};
}
async function getYearPerformance(db, companyId, customerId) {
	const rows = await db.prepare(`
    SELECT strftime('%Y', r.rfq_received_date) as yr,
      COUNT(r.id) as received,
      SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won,
      SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost,
      COALESCE(SUM(CASE WHEN o.outcome='won' THEN o.business_value ELSE 0 END),0) as revenue,
      COALESCE(SUM(CASE WHEN r.status IN ('quote_sent','quote_submitted') THEN COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value) ELSE 0 END),0) as pipeline,
      COALESCE(AVG(COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value)),0) as avg_val
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.customer_id = ?
    GROUP BY yr ORDER BY yr
  `).bind(customerId).all();
	const results = [];
	let prevRev = 0;
	for (const r of rows.results || []) {
		const won = r.won || 0, lost = r.lost || 0, closed = won + lost;
		const rev = r.revenue || 0;
		const growth = prevRev > 0 ? Math.round((rev - prevRev) / prevRev * 100) : 0;
		results.push({
			year: parseInt(r.yr),
			rfqs_received: r.received,
			rfqs_won: won,
			rfqs_lost: lost,
			win_rate: closed > 0 ? Math.round(won / closed * 100) : 0,
			revenue: rev,
			pipeline: r.pipeline || 0,
			avg_rfq_value: Math.round(r.avg_val || 0),
			growth_pct: growth
		});
		prevRev = rev;
	}
	return results;
}
async function getMonthlyRevenue(db, companyId, customerId, range) {
	return ((await db.prepare(`
    SELECT strftime('%Y-%m', r.rfq_received_date) as month,
      COALESCE(SUM(CASE WHEN o.outcome='won' THEN o.business_value ELSE 0 END),0) as revenue,
      COUNT(r.id) as rfq_count
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.customer_id = ? AND r.rfq_received_date BETWEEN ? AND ?
    GROUP BY month ORDER BY month
  `).bind(customerId, range.from, range.to).all()).results || []).map((r) => ({
		month: r.month,
		revenue: r.revenue || 0,
		rfq_count: r.rfq_count
	}));
}
async function getQuarterlyRevenue(db, companyId, customerId, range) {
	return ((await db.prepare(`
    SELECT strftime('%Y', r.rfq_received_date) || '-Q' || ((CAST(strftime('%m', r.rfq_received_date) AS INTEGER) - 1) / 3 + 1) as quarter,
      COALESCE(SUM(CASE WHEN o.outcome='won' THEN o.business_value ELSE 0 END),0) as revenue,
      COUNT(r.id) as rfq_count
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.customer_id = ? AND r.rfq_received_date BETWEEN ? AND ?
    GROUP BY quarter ORDER BY quarter
  `).bind(customerId, range.from, range.to).all()).results || []).map((r) => ({
		quarter: r.quarter,
		revenue: r.revenue || 0,
		rfq_count: r.rfq_count
	}));
}
async function getRfqFunnel(db, companyId, customerId, range) {
	const row = await db.prepare(`
    SELECT COUNT(*) as received,
      SUM(CASE WHEN r.status NOT IN ('new') THEN 1 ELSE 0 END) as quoted,
      SUM(CASE WHEN r.status IN ('quote_sent','won','lost') THEN 1 ELSE 0 END) as submitted,
      SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won,
      SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost,
      SUM(CASE WHEN r.status='cancelled' THEN 1 ELSE 0 END) as cancelled,
      SUM(CASE WHEN r.status='hold' THEN 1 ELSE 0 END) as expired
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.customer_id = ? AND r.rfq_received_date BETWEEN ? AND ?
  `).bind(customerId, range.from, range.to).first();
	return {
		received: row?.received || 0,
		quoted: row?.quoted || 0,
		submitted: row?.submitted || 0,
		won: row?.won || 0,
		lost: row?.lost || 0,
		cancelled: row?.cancelled || 0,
		expired: row?.expired || 0
	};
}
async function getProductMix(db, companyId, customerId, range) {
	const rows = await db.prepare(`
    SELECT COALESCE(r.manufacturing_process, 'other') as product_type,
      COALESCE(SUM(CASE WHEN o.outcome='won' THEN o.business_value ELSE 0 END),0) as revenue,
      COUNT(r.id) as rfq_count,
      SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won,
      SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.customer_id = ? AND r.rfq_received_date BETWEEN ? AND ?
    GROUP BY product_type ORDER BY revenue DESC
  `).bind(customerId, range.from, range.to).all();
	const totalRev = (rows.results || []).reduce((s, r) => s + (r.revenue || 0), 0);
	return (rows.results || []).map((r) => {
		const closed = (r.won || 0) + (r.lost || 0);
		return {
			product_type: r.product_type,
			revenue: r.revenue || 0,
			rfq_count: r.rfq_count,
			win_rate: closed > 0 ? Math.round(r.won / closed * 100) : 0,
			pct: totalRev > 0 ? Math.round((r.revenue || 0) / totalRev * 100) : 0
		};
	});
}
async function getTopParts(db, companyId, customerId, range) {
	return ((await db.prepare(`
    SELECT COALESCE(r.part_name, 'Unnamed') as part_name,
      COUNT(r.id) as rfq_count,
      COALESCE(SUM(CASE WHEN o.outcome='won' THEN o.business_value ELSE 0 END),0) as revenue,
      COALESCE(SUM(CASE WHEN r.status IN ('quote_sent','quote_submitted') THEN COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value) ELSE 0 END),0) as pipeline,
      SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won,
      SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost,
      MAX(r.rfq_received_date) as last_rfq
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.customer_id = ? AND r.rfq_received_date BETWEEN ? AND ?
    GROUP BY r.part_name ORDER BY revenue DESC LIMIT 20
  `).bind(customerId, range.from, range.to).all()).results || []).map((r) => {
		const closed = (r.won || 0) + (r.lost || 0);
		return {
			part_name: r.part_name,
			rfq_count: r.rfq_count,
			revenue: r.revenue || 0,
			pipeline: r.pipeline || 0,
			win_rate: closed > 0 ? Math.round(r.won / closed * 100) : 0,
			last_rfq_date: r.last_rfq,
			growth_trend: "stable"
		};
	});
}
async function getWinLoss(db, companyId, customerId, range) {
	const [totals, yearly, reasons] = await Promise.all([
		db.prepare(`
      SELECT SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won,
        SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost
      FROM rfqs r JOIN rfq_outcomes o ON o.rfq_id = r.id
      WHERE r.customer_id = ? AND r.rfq_received_date BETWEEN ? AND ?
    `).bind(customerId, range.from, range.to).first(),
		db.prepare(`
      SELECT strftime('%Y', r.rfq_received_date) as yr,
        SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won,
        SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost
      FROM rfqs r JOIN rfq_outcomes o ON o.rfq_id = r.id
      WHERE r.customer_id = ?
      GROUP BY yr ORDER BY yr
    `).bind(customerId).all(),
		db.prepare(`
      SELECT COALESCE(o.loss_reason, 'Other') as reason, COUNT(*) as cnt
      FROM rfqs r JOIN rfq_outcomes o ON o.rfq_id = r.id
      WHERE r.customer_id = ? AND o.outcome = 'lost' AND r.rfq_received_date BETWEEN ? AND ?
      GROUP BY reason ORDER BY cnt DESC
    `).bind(customerId, range.from, range.to).all()
	]);
	const won = totals?.won || 0, lost = totals?.lost || 0, closed = won + lost;
	const totalLost = (reasons.results || []).reduce((s, r) => s + r.cnt, 0);
	return {
		won,
		lost,
		overall_win_rate: closed > 0 ? Math.round(won / closed * 100) : 0,
		year_wise: (yearly.results || []).map((r) => {
			const c = (r.won || 0) + (r.lost || 0);
			return {
				year: parseInt(r.yr),
				won: r.won || 0,
				lost: r.lost || 0,
				rate: c > 0 ? Math.round(r.won / c * 100) : 0
			};
		}),
		loss_reasons: (reasons.results || []).map((r) => ({
			reason: r.reason,
			count: r.cnt,
			pct: totalLost > 0 ? Math.round(r.cnt / totalLost * 100) : 0
		}))
	};
}
async function getRelationship(db, companyId, customerId) {
	const row = await db.prepare(`
    SELECT COUNT(r.id) as total,
      MIN(r.rfq_received_date) as first_rfq, MAX(r.rfq_received_date) as last_rfq,
      COALESCE(AVG(COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value)),0) as avg_val,
      COALESCE(AVG(CASE WHEN o.outcome IN ('won','lost') THEN julianday(o.outcome_date)-julianday(r.rfq_received_date) END),0) as avg_resp,
      COALESCE(SUM(r.revision_number),0) as revisions
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.customer_id = ?
  `).bind(customerId).first();
	const total = row?.total || 0;
	const firstRfq = row?.first_rfq;
	const avgPerMonth = total / (firstRfq ? Math.max(1, Math.floor((Date.now() - new Date(firstRfq).getTime()) / (30 * 864e5))) : 1);
	const engagement = Math.min(100, Math.round(avgPerMonth * 20 + Math.min(30, total)));
	return {
		total_rfqs: total,
		avg_rfqs_per_month: Math.round(avgPerMonth * 10) / 10,
		avg_rfq_value: Math.round(row?.avg_val || 0),
		last_rfq_date: row?.last_rfq || null,
		avg_response_days: Math.round(row?.avg_resp || 0),
		revision_count: row?.revisions || 0,
		engagement_score: engagement
	};
}
async function getDormancy(db, companyId, customerId) {
	const row = await db.prepare(`
    SELECT MAX(r.rfq_received_date) as last_rfq,
      MAX(CASE WHEN o.outcome='won' THEN o.outcome_date END) as last_award
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.customer_id = ?
  `).bind(customerId).first();
	const daysSinceRfq = row?.last_rfq ? Math.floor((Date.now() - new Date(row.last_rfq).getTime()) / 864e5) : 999;
	const daysSinceAward = row?.last_award ? Math.floor((Date.now() - new Date(row.last_award).getTime()) / 864e5) : 999;
	const custStatus = getStatusFromDays(daysSinceRfq);
	return {
		days_since_last_rfq: daysSinceRfq,
		days_since_last_award: daysSinceAward,
		status: custStatus.status === "active" ? "healthy" : custStatus.status,
		risk_level: custStatus.riskLevel === "high" ? "High" : custStatus.riskLevel === "medium" ? "Medium" : "Low"
	};
}
async function getPipeline(db, companyId, customerId) {
	const items = ((await db.prepare(`
    SELECT r.id as rfq_id, r.part_name, COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value) as value, r.status
    FROM rfqs r
    WHERE r.customer_id = ? AND r.status NOT IN ('won','lost','cancelled','hold')
    ORDER BY value DESC
  `).bind(customerId).all()).results || []).map((r) => {
		const prob = statusProbability(r.status);
		return {
			rfq_id: r.rfq_id,
			part_name: r.part_name || "Unnamed",
			value: r.value || 0,
			status: r.status,
			probability: prob
		};
	});
	const open = items.reduce((s, i) => s + i.value, 0);
	const weighted = items.reduce((s, i) => s + i.value * i.probability / 100, 0);
	const expectedAwards = items.filter((i) => i.probability >= 50).length;
	const avgWinRate = items.length > 0 ? Math.round(items.reduce((s, i) => s + i.probability, 0) / items.length) : 0;
	return {
		open_pipeline: open,
		weighted_pipeline: Math.round(weighted),
		expected_revenue: Math.round(weighted),
		expected_awards: expectedAwards,
		forecast_win_rate: avgWinRate,
		items
	};
}
function statusProbability(status) {
	return {
		new: 10,
		development: 20,
		parallel_review: 30,
		consolidation: 40,
		customer_pricing: 50,
		management_review: 60,
		quote_ready: 70,
		quote_sent: 80
	}[status] || 15;
}
function buildExecutiveSummary(header, kpis, yearPerf, dormancy, pipeline) {
	const recentYears = yearPerf.slice(-2);
	const revGrowth = recentYears.length >= 2 && recentYears[0].revenue > 0 ? Math.round((recentYears[1].revenue - recentYears[0].revenue) / recentYears[0].revenue * 100) : 0;
	const rfqTrend = recentYears.length >= 2 ? recentYears[1].rfqs_received > recentYears[0].rfqs_received ? "increasing" : recentYears[1].rfqs_received < recentYears[0].rfqs_received ? "declining" : "stable" : "stable";
	const winTrend = recentYears.length >= 2 ? recentYears[1].win_rate > recentYears[0].win_rate ? "increasing" : recentYears[1].win_rate < recentYears[0].win_rate ? "declining" : "stable" : "stable";
	const pipelineHealth = pipeline.open_pipeline > 5e6 ? "Strong" : pipeline.open_pipeline > 1e6 ? "Moderate" : "Weak";
	const risk = dormancy.status === "at_risk" ? "High" : dormancy.status === "dormant" ? "Medium" : dormancy.status === "cooling" ? "Low" : "None";
	let rec = "";
	if (dormancy.days_since_last_rfq > 90) rec = `No RFQ received for ${dormancy.days_since_last_rfq} days. Immediate engagement required.`;
	else if (revGrowth > 20) rec = `Revenue growing ${revGrowth}% YoY. Strengthen relationship and expand product coverage.`;
	else if (kpis.win_rate < 30) rec = `Win rate at ${kpis.win_rate}%. Review pricing strategy and loss reasons.`;
	else if (pipeline.open_pipeline > 5e6) rec = `Strong pipeline of ${(pipeline.open_pipeline / 1e5).toFixed(1)}L. Focus on conversion.`;
	else rec = `Stable account. Monitor RFQ frequency and maintain engagement.`;
	return {
		health_grade: header.health_grade,
		revenue_growth_pct: revGrowth,
		rfq_trend: rfqTrend,
		win_rate_trend: winTrend,
		pipeline_health: pipelineHealth,
		risk_level: risk,
		recommendation: rec
	};
}
async function loadCustomerDashboard(db, companyId, customerId, preset, customFrom, customTo) {
	const header = await getCustomerHeader(db, companyId, customerId).catch(() => null);
	if (!header) return null;
	const range = resolveDateRange(preset, customFrom, customTo);
	const defaultKpis = {
		lifetime_revenue: 0,
		period_revenue: 0,
		pipeline_value: 0,
		total_rfqs: 0,
		active_rfqs: 0,
		won_rfqs: 0,
		lost_rfqs: 0,
		win_rate: 0,
		avg_rfq_value: 0,
		avg_annual_revenue: 0,
		largest_rfq: 0,
		largest_won_rfq: 0,
		total_parts_quoted: 0,
		total_quantity_quoted: 0,
		total_quantity_won: 0,
		total_programs_awarded: 0
	};
	const defaultFunnel = {
		received: 0,
		quoted: 0,
		submitted: 0,
		won: 0,
		lost: 0,
		cancelled: 0,
		expired: 0
	};
	const defaultWinLoss = {
		won: 0,
		lost: 0,
		overall_win_rate: 0,
		year_wise: [],
		loss_reasons: []
	};
	const defaultRel = {
		total_rfqs: 0,
		avg_rfqs_per_month: 0,
		avg_rfq_value: 0,
		last_rfq_date: null,
		avg_response_days: 0,
		revision_count: 0,
		engagement_score: 0
	};
	const defaultDorm = {
		days_since_last_rfq: 999,
		days_since_last_award: 999,
		status: "at_risk",
		risk_level: "High"
	};
	const defaultPipe = {
		open_pipeline: 0,
		weighted_pipeline: 0,
		expected_revenue: 0,
		expected_awards: 0,
		forecast_win_rate: 0,
		items: []
	};
	const [kpis, yearPerf, monthly, quarterly, funnel, mix, parts, winLoss, rel, dorm, pipe] = await Promise.all([
		getDashboardKpis(db, companyId, customerId, range).catch(() => defaultKpis),
		getYearPerformance(db, companyId, customerId).catch(() => []),
		getMonthlyRevenue(db, companyId, customerId, range).catch(() => []),
		getQuarterlyRevenue(db, companyId, customerId, range).catch(() => []),
		getRfqFunnel(db, companyId, customerId, range).catch(() => defaultFunnel),
		getProductMix(db, companyId, customerId, range).catch(() => []),
		getTopParts(db, companyId, customerId, range).catch(() => []),
		getWinLoss(db, companyId, customerId, range).catch(() => defaultWinLoss),
		getRelationship(db, companyId, customerId).catch(() => defaultRel),
		getDormancy(db, companyId, customerId).catch(() => defaultDorm),
		getPipeline(db, companyId, customerId).catch(() => defaultPipe)
	]);
	return {
		header,
		summary: buildExecutiveSummary(header, kpis, yearPerf, dorm, pipe),
		kpis,
		year_performance: yearPerf,
		monthly_revenue: monthly,
		quarterly_revenue: quarterly,
		rfq_funnel: funnel,
		product_mix: mix,
		top_parts: parts,
		win_loss: winLoss,
		relationship: rel,
		dormancy: dorm,
		pipeline: pipe
	};
}
//#endregion
//#region src/pages/workspace/api/customer-intelligence.ts
var customer_intelligence_exports = /* @__PURE__ */ __exportAll({ GET: () => GET });
var GET = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
	const customerId = url.searchParams.get("customer_id");
	if (!customerId) return new Response(JSON.stringify({ error: "customer_id required" }), { status: 400 });
	const preset = url.searchParams.get("preset") || "lifetime";
	const from = url.searchParams.get("from") || void 0;
	const to = url.searchParams.get("to") || void 0;
	const db = env.DB;
	const data = await loadCustomerDashboard(db, user.company_id, customerId, preset, from, to);
	if (!data) return new Response(JSON.stringify({ error: "Customer not found" }), { status: 404 });
	return new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/customer-intelligence@_@ts
var page = () => customer_intelligence_exports;
//#endregion
export { page };
