globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { c as recordTimelineEvent } from "./project-timeline-service_CiwANnkZ.mjs";
import { n as calculateProjectMilestoneReadiness } from "./milestone-readiness-engine_BwmWUeA8.mjs";
//#region src/lib/project-instance/milestone-readiness-integration-service.ts
/**
* Milestone Readiness Integration Service — Phase 11E
*
* ORCHESTRATION ONLY — no duplicate logic.
*
* Connects the Phase 11B/11C readiness engine to existing platform services:
*   - Timeline (audit): Records readiness state transitions
*   - Notifications: Uses existing activity_communications + email_queue
*   - Dashboard: Provides readiness summary via existing dashboard service
*   - Risk: Exposes readiness risk indicators for existing KPI system
*   - My Work: Enriches existing work items with readiness context
*
* Trigger points (called inline after mutations):
*   - Activity completion
*   - Activity reopening (completed → in_progress/not_started)
*   - Approval status changes
*   - Evidence submission
*
* Architectural constraints:
*   - Notification failure NEVER blocks the triggering operation
*   - No polling/cron — purely event-driven (inline after mutation)
*   - No independent readiness recalculation — calls Phase 11B engine
*   - Deduplication via milestone_readiness_state table
*   - Company isolation enforced on all queries
*   - Industry-agnostic: no hardcoded milestones/industries
*/
var milestone_readiness_integration_service_exports = /* @__PURE__ */ __exportAll({
	batchGetWorkItemReadinessContext: () => batchGetWorkItemReadinessContext,
	evaluateReadinessAfterMutation: () => evaluateReadinessAfterMutation,
	getMilestoneReadinessSummary: () => getMilestoneReadinessSummary,
	getReadinessRiskIndicators: () => getReadinessRiskIndicators
});
function generateId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
function nowISO() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
/** Minimum readiness change (percentage points) to trigger a notification */
var NOTIFICATION_THRESHOLD_PERCENT = 5;
/** Minimum time between notifications for the same milestone (ms) */
var NOTIFICATION_COOLDOWN_MS = 300 * 1e3;
/**
* Called after any activity state change that could affect readiness.
* 
* 1. Calculates current readiness (via Phase 11B engine)
* 2. Compares against stored state (milestone_readiness_state)
* 3. Detects transitions
* 4. Records timeline events (audit)
* 5. Sends notifications for significant transitions
* 6. Updates stored state
*
* NEVER throws — all errors are caught and logged.
* The triggering operation is NEVER blocked by readiness integration.
*/
async function evaluateReadinessAfterMutation(db, companyId, projectId, triggeredByUserId, triggeredByUserName) {
	const result = {
		project_id: projectId,
		transitions_detected: 0,
		timeline_events_recorded: 0,
		notifications_sent: 0,
		notifications_skipped: 0,
		transitions: []
	};
	try {
		const readinessResult = await calculateProjectMilestoneReadiness(db, companyId, projectId);
		if (!readinessResult.success || !readinessResult.data) return result;
		const currentReadiness = readinessResult.data;
		const storedStates = await loadStoredStates(db, companyId, projectId);
		const transitions = detectTransitions(currentReadiness, storedStates, await loadMilestoneNames(db, companyId, projectId, currentReadiness));
		result.transitions = transitions;
		result.transitions_detected = transitions.length;
		if (transitions.length === 0) {
			await updateEvaluationTimestamps(db, companyId, projectId, currentReadiness);
			return result;
		}
		for (const transition of transitions) try {
			await recordReadinessTimelineEvent(db, companyId, projectId, transition, triggeredByUserId, triggeredByUserName);
			result.timeline_events_recorded++;
		} catch (err) {
			console.error(`[ReadinessIntegration] Timeline event failed for ${transition.milestone_task_id}:`, err);
		}
		for (const transition of transitions) try {
			if (await shouldSendNotification(db, companyId, projectId, transition, storedStates)) if (await sendReadinessNotification(db, companyId, projectId, transition)) result.notifications_sent++;
			else result.notifications_skipped++;
			else result.notifications_skipped++;
		} catch (err) {
			result.notifications_skipped++;
			console.error(`[ReadinessIntegration] Notification failed for ${transition.milestone_task_id}:`, err);
		}
		await updateStoredStates(db, companyId, projectId, currentReadiness, transitions);
	} catch (err) {
		console.error(`[ReadinessIntegration] Top-level failure for project ${projectId}:`, err);
	}
	return result;
}
async function loadStoredStates(db, companyId, projectId) {
	const map = /* @__PURE__ */ new Map();
	const { results } = await db.prepare(`SELECT * FROM milestone_readiness_state
     WHERE company_id = ? AND project_id = ?`).bind(companyId, projectId).all();
	for (const row of results || []) map.set(row.milestone_task_id, row);
	return map;
}
async function loadMilestoneNames(db, companyId, projectId, readiness) {
	const milestoneIds = readiness.milestones.map((m) => m.milestone_id);
	if (milestoneIds.length === 0) return /* @__PURE__ */ new Map();
	const placeholders = milestoneIds.map(() => "?").join(",");
	const { results } = await db.prepare(`SELECT id, task_name FROM project_tasks
     WHERE id IN (${placeholders}) AND company_id = ?`).bind(...milestoneIds, companyId).all();
	const map = /* @__PURE__ */ new Map();
	for (const row of results || []) map.set(row.id, row.task_name);
	return map;
}
function detectTransitions(current, stored, names) {
	const transitions = [];
	for (const milestone of current.milestones) {
		if (milestone.configuration_state === "not_configured") continue;
		const prev = stored.get(milestone.milestone_id);
		const milestoneName = names.get(milestone.milestone_id) || "Unknown Milestone";
		if (!prev) {
			transitions.push({
				milestone_task_id: milestone.milestone_id,
				milestone_name: milestoneName,
				transition_type: "first_configured",
				previous_percent: 0,
				current_percent: milestone.readiness_percent,
				previous_is_ready: false,
				current_is_ready: milestone.is_ready,
				blocking_count: milestone.blocking_requirements.length
			});
			continue;
		}
		const prevReady = prev.is_ready === 1;
		const currReady = milestone.is_ready;
		const prevPercent = prev.readiness_percent;
		const currPercent = milestone.readiness_percent;
		if (prevReady === currReady && prevPercent === currPercent) continue;
		let transitionType;
		if (!prevReady && currReady) transitionType = "became_ready";
		else if (prevReady && !currReady) transitionType = "became_not_ready";
		else if (currPercent > prevPercent) transitionType = "readiness_increased";
		else transitionType = "readiness_decreased";
		transitions.push({
			milestone_task_id: milestone.milestone_id,
			milestone_name: milestoneName,
			transition_type: transitionType,
			previous_percent: prevPercent,
			current_percent: currPercent,
			previous_is_ready: prevReady,
			current_is_ready: currReady,
			blocking_count: milestone.blocking_requirements.length
		});
	}
	return transitions;
}
async function recordReadinessTimelineEvent(db, companyId, projectId, transition, userId, userName) {
	let eventTitle;
	let eventDescription;
	switch (transition.transition_type) {
		case "became_ready":
			eventTitle = `${transition.milestone_name} became ready (${transition.current_percent}%)`;
			eventDescription = `Milestone readiness changed from ${transition.previous_percent}% to ${transition.current_percent}%. All requirements satisfied.`;
			break;
		case "became_not_ready":
			eventTitle = `${transition.milestone_name} is no longer ready (${transition.current_percent}%)`;
			eventDescription = `Milestone readiness decreased from ${transition.previous_percent}% to ${transition.current_percent}%. ${transition.blocking_count} blocking requirement(s).`;
			break;
		case "readiness_increased":
			eventTitle = `${transition.milestone_name} readiness increased to ${transition.current_percent}%`;
			eventDescription = `Readiness changed from ${transition.previous_percent}% to ${transition.current_percent}%.`;
			break;
		case "readiness_decreased":
			eventTitle = `${transition.milestone_name} readiness decreased to ${transition.current_percent}%`;
			eventDescription = `Readiness changed from ${transition.previous_percent}% to ${transition.current_percent}%. ${transition.blocking_count} blocking requirement(s).`;
			break;
		case "first_configured":
			eventTitle = `${transition.milestone_name} readiness configured (${transition.current_percent}%)`;
			eventDescription = `Milestone readiness tracking activated. Current readiness: ${transition.current_percent}%.`;
			break;
	}
	await recordTimelineEvent(db, companyId, {
		project_id: projectId,
		task_id: transition.milestone_task_id,
		event_type: "task_status_changed",
		event_title: eventTitle,
		event_description: eventDescription,
		event_data: {
			readiness_transition: true,
			transition_type: transition.transition_type,
			previous_percent: transition.previous_percent,
			current_percent: transition.current_percent,
			previous_is_ready: transition.previous_is_ready,
			current_is_ready: transition.current_is_ready,
			blocking_count: transition.blocking_count
		},
		performed_by: userId,
		performed_by_name: userName
	});
}
/**
* Determine if a notification should be sent for this transition.
*
* Rules:
*   - Always notify for became_ready / became_not_ready (binary state change)
*   - Only notify for percentage changes >= NOTIFICATION_THRESHOLD_PERCENT
*   - Respect cooldown period (no spam)
*   - Never notify for first_configured (configuration-only event)
*/
async function shouldSendNotification(db, companyId, projectId, transition, storedStates) {
	if (transition.transition_type === "first_configured") return false;
	if (transition.transition_type === "became_ready" || transition.transition_type === "became_not_ready") return !isInCooldown(storedStates.get(transition.milestone_task_id));
	if (Math.abs(transition.current_percent - transition.previous_percent) < NOTIFICATION_THRESHOLD_PERCENT) return false;
	return !isInCooldown(storedStates.get(transition.milestone_task_id));
}
function isInCooldown(storedState) {
	if (!storedState || !storedState.last_notified_at) return false;
	const lastNotified = new Date(storedState.last_notified_at).getTime();
	return Date.now() - lastNotified < NOTIFICATION_COOLDOWN_MS;
}
/**
* Send a readiness notification using existing activity_communications + email_queue.
* Follows the exact pattern of dependency-ready-notification-service.ts.
*/
async function sendReadinessNotification(db, companyId, projectId, transition) {
	try {
		const recipients = await resolveReadinessNotificationRecipients(db, companyId, projectId);
		if (recipients.length === 0) return false;
		const idempotencyKey = `auto:${projectId}:${transition.milestone_task_id}:readiness:${transition.transition_type}:${transition.current_percent}`;
		if (await db.prepare(`SELECT 1 FROM activity_communications WHERE idempotency_key = ? LIMIT 1`).bind(idempotencyKey).first()) return false;
		const communicationId = generateId();
		const now = nowISO();
		const subject = buildReadinessSubject(transition);
		const message = buildReadinessMessage(transition);
		await db.prepare(`INSERT INTO activity_communications
         (id, company_id, project_id, task_id, communication_type, communication_source,
          subject, message, send_in_app, send_email, delivery_status, idempotency_key,
          sent_by, created_at)
       VALUES (?, ?, ?, ?, 'milestone_readiness', 'automatic', ?, ?, 1, 1, 'pending', ?, 'system', ?)`).bind(communicationId, companyId, projectId, transition.milestone_task_id, subject, message, idempotencyKey, now).run();
		for (const recipient of recipients) {
			const recipientId = generateId();
			await db.prepare(`INSERT INTO activity_communication_recipients
           (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
            in_app_status, email_status, created_at)
         VALUES (?, ?, ?, 'to', 'both', 'pending', 'queued', ?)`).bind(recipientId, communicationId, recipient.user_id, now).run();
			const emailHtml = buildReadinessEmailHtml(transition, projectId);
			await db.prepare(`INSERT INTO email_queue
           (id, company_id, recipient_email, email_type, subject, status, created_at, retry_count, body_html)
         VALUES (?, ?, ?, 'milestone_readiness', ?, 'pending', ?, 0, ?)`).bind(generateId(), companyId, recipient.email, subject, now, emailHtml).run();
			await db.prepare(`UPDATE activity_communication_recipients SET email_status = 'queued' WHERE id = ?`).bind(recipientId).run();
		}
		await db.prepare(`UPDATE activity_communications SET delivery_status = 'sent' WHERE id = ?`).bind(communicationId).run();
		return true;
	} catch (err) {
		console.error(`[ReadinessIntegration] sendReadinessNotification failed:`, err);
		return false;
	}
}
/**
* Resolve notification recipients for readiness events.
* Recipients: project creator + project team leads (admin/management roles).
* Uses existing user/project data — no separate recipient table.
*/
async function resolveReadinessNotificationRecipients(db, companyId, projectId) {
	const { results } = await db.prepare(`SELECT DISTINCT u.id as user_id, u.email, u.name
     FROM users u
     WHERE u.company_id = ? AND u.is_active = 1
       AND (
         u.id = (SELECT created_by FROM projects WHERE id = ? AND company_id = ?)
         OR u.access_type IN ('admin', 'management')
       )
     LIMIT 10`).bind(companyId, projectId, companyId).all();
	return results || [];
}
function buildReadinessSubject(transition) {
	switch (transition.transition_type) {
		case "became_ready": return `✅ ${transition.milestone_name} is now ready (${transition.current_percent}%)`;
		case "became_not_ready": return `⚠️ ${transition.milestone_name} is no longer ready (${transition.current_percent}%)`;
		case "readiness_increased": return `📈 ${transition.milestone_name} readiness increased to ${transition.current_percent}%`;
		case "readiness_decreased": return `📉 ${transition.milestone_name} readiness decreased to ${transition.current_percent}%`;
		default: return `Milestone readiness changed: ${transition.milestone_name}`;
	}
}
function buildReadinessMessage(transition) {
	const parts = [];
	parts.push(`Milestone: ${transition.milestone_name}`);
	parts.push(`Readiness: ${transition.previous_percent}% → ${transition.current_percent}%`);
	parts.push(`Status: ${transition.current_is_ready ? "READY" : "NOT READY"}`);
	if (transition.blocking_count > 0) parts.push(`Blocking: ${transition.blocking_count} requirement(s)`);
	return parts.join(" | ");
}
function buildReadinessEmailHtml(transition, projectId) {
	const statusColor = transition.current_is_ready ? "#22c55e" : "#ef4444";
	const statusText = transition.current_is_ready ? "READY" : "NOT READY";
	const link = `https://mfgcal.com/workspace/projects/${projectId}/`;
	return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
      <h2 style="color: #1f2937; margin-bottom: 16px;">Milestone Readiness Update</h2>
      <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin-bottom: 16px;">
        <p style="margin: 0 0 8px; font-size: 16px; font-weight: 600; color: #1f2937;">${escHtml(transition.milestone_name)}</p>
        <p style="margin: 0 0 4px; color: #6b7280;">
          Readiness: <strong>${transition.previous_percent}%</strong> → <strong>${transition.current_percent}%</strong>
        </p>
        <p style="margin: 0; color: ${statusColor}; font-weight: 600;">${statusText}</p>
        ${transition.blocking_count > 0 ? `<p style="margin: 8px 0 0; color: #dc2626; font-size: 14px;">${transition.blocking_count} blocking requirement(s)</p>` : ""}
      </div>
      <a href="${link}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 6px; font-weight: 500;">View Project</a>
    </div>
  `.trim();
}
function escHtml(str) {
	return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
async function updateStoredStates(db, companyId, projectId, currentReadiness, transitions) {
	const now = nowISO();
	const transitionMap = /* @__PURE__ */ new Map();
	for (const t of transitions) transitionMap.set(t.milestone_task_id, t);
	for (const milestone of currentReadiness.milestones) {
		if (milestone.configuration_state === "not_configured") continue;
		const transition = transitionMap.get(milestone.milestone_id);
		const notifiedNow = transition && transition.transition_type !== "first_configured" && (transition.transition_type === "became_ready" || transition.transition_type === "became_not_ready");
		await db.prepare(`INSERT INTO milestone_readiness_state
         (id, company_id, project_id, milestone_task_id, readiness_percent, is_ready,
          required_total, required_completed, optional_total, optional_completed,
          configuration_state, last_notified_at, last_transition_type, last_evaluated_at,
          created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(company_id, project_id, milestone_task_id) DO UPDATE SET
         readiness_percent = excluded.readiness_percent,
         is_ready = excluded.is_ready,
         required_total = excluded.required_total,
         required_completed = excluded.required_completed,
         optional_total = excluded.optional_total,
         optional_completed = excluded.optional_completed,
         configuration_state = excluded.configuration_state,
         last_notified_at = CASE WHEN excluded.last_notified_at IS NOT NULL THEN excluded.last_notified_at ELSE milestone_readiness_state.last_notified_at END,
         last_transition_type = CASE WHEN excluded.last_transition_type IS NOT NULL THEN excluded.last_transition_type ELSE milestone_readiness_state.last_transition_type END,
         last_evaluated_at = excluded.last_evaluated_at,
         updated_at = excluded.updated_at`).bind(generateId(), companyId, projectId, milestone.milestone_id, milestone.readiness_percent, milestone.is_ready ? 1 : 0, milestone.required_total, milestone.required_completed, milestone.optional_total, milestone.optional_completed, milestone.configuration_state, notifiedNow ? now : null, transition?.transition_type || null, now, now, now).run();
	}
}
async function updateEvaluationTimestamps(db, companyId, projectId, currentReadiness) {
	const now = nowISO();
	for (const milestone of currentReadiness.milestones) {
		if (milestone.configuration_state === "not_configured") continue;
		await db.prepare(`UPDATE milestone_readiness_state
       SET last_evaluated_at = ?, updated_at = ?
       WHERE company_id = ? AND project_id = ? AND milestone_task_id = ?`).bind(now, now, companyId, projectId, milestone.milestone_id).run();
	}
}
/**
* Get milestone readiness summary for project dashboard.
* Consumes Phase 11B engine results — no duplicate calculation.
* Used by existing project-dashboard-service.ts.
*/
async function getMilestoneReadinessSummary(db, companyId, projectId) {
	try {
		const readinessResult = await calculateProjectMilestoneReadiness(db, companyId, projectId);
		if (!readinessResult.success || !readinessResult.data) return {
			success: true,
			data: {
				total_milestones: 0,
				configured_milestones: 0,
				ready_milestones: 0,
				not_ready_milestones: 0,
				not_configured_milestones: 0,
				overall_readiness_percent: 0,
				milestones: []
			}
		};
		const data = readinessResult.data;
		const milestoneIds = data.milestones.map((m) => m.milestone_id);
		let nameMap = /* @__PURE__ */ new Map();
		if (milestoneIds.length > 0) {
			const placeholders = milestoneIds.map(() => "?").join(",");
			const { results } = await db.prepare(`SELECT id, task_name FROM project_tasks WHERE id IN (${placeholders}) AND company_id = ?`).bind(...milestoneIds, companyId).all();
			for (const row of results || []) nameMap.set(row.id, row.task_name);
		}
		const configuredMilestones = data.milestones.filter((m) => m.configuration_state === "configured");
		const overallPercent = configuredMilestones.length > 0 ? Math.round(configuredMilestones.reduce((sum, m) => sum + m.readiness_percent, 0) / configuredMilestones.length) : 0;
		return {
			success: true,
			data: {
				total_milestones: data.summary.total_milestones,
				configured_milestones: data.summary.configured_milestones,
				ready_milestones: data.summary.ready_milestones,
				not_ready_milestones: data.summary.not_ready_milestones,
				not_configured_milestones: data.summary.not_configured_milestones,
				overall_readiness_percent: overallPercent,
				milestones: data.milestones.filter((m) => m.configuration_state === "configured").map((m) => ({
					milestone_task_id: m.milestone_id,
					milestone_name: nameMap.get(m.milestone_id) || "Unknown",
					readiness_percent: m.readiness_percent,
					is_ready: m.is_ready,
					configuration_state: m.configuration_state,
					blocking_count: m.blocking_requirements.length,
					required_total: m.required_total,
					required_completed: m.required_completed
				}))
			}
		};
	} catch (error) {
		return {
			success: false,
			error: error instanceof Error ? error.message : "Unknown error"
		};
	}
}
/**
* Get readiness risk indicators for existing KPI system.
* Consumed by project-execution-service.ts getProjectKpiSummary().
* Does NOT independently calculate readiness — calls Phase 11B engine.
*/
async function getReadinessRiskIndicators(db, companyId, projectId) {
	try {
		const readinessResult = await calculateProjectMilestoneReadiness(db, companyId, projectId);
		if (!readinessResult.success || !readinessResult.data) return {
			success: true,
			data: {
				milestones_at_risk: 0,
				milestones_not_ready: 0,
				total_blocking_requirements: 0,
				highest_risk_milestone: null,
				highest_risk_milestone_name: null,
				lowest_readiness_percent: null
			}
		};
		const configured = readinessResult.data.milestones.filter((m) => m.configuration_state === "configured");
		const notReady = configured.filter((m) => !m.is_ready);
		const atRisk = configured.filter((m) => !m.is_ready && m.readiness_percent < 80);
		const totalBlocking = configured.reduce((sum, m) => sum + m.blocking_requirements.length, 0);
		let lowestPercent = null;
		let highestRiskId = null;
		for (const m of configured) if (lowestPercent === null || m.readiness_percent < lowestPercent) {
			lowestPercent = m.readiness_percent;
			highestRiskId = m.milestone_id;
		}
		let highestRiskName = null;
		if (highestRiskId) highestRiskName = (await db.prepare(`SELECT task_name FROM project_tasks WHERE id = ? AND company_id = ?`).bind(highestRiskId, companyId).first())?.task_name || null;
		return {
			success: true,
			data: {
				milestones_at_risk: atRisk.length,
				milestones_not_ready: notReady.length,
				total_blocking_requirements: totalBlocking,
				highest_risk_milestone: highestRiskId,
				highest_risk_milestone_name: highestRiskName,
				lowest_readiness_percent: lowestPercent
			}
		};
	} catch (error) {
		return {
			success: false,
			error: error instanceof Error ? error.message : "Unknown error"
		};
	}
}
/**
* Batch get readiness context for multiple work items.
* Prevents N+1 queries when enriching a list of work items.
*/
async function batchGetWorkItemReadinessContext(db, companyId, taskIds) {
	const result = /* @__PURE__ */ new Map();
	if (taskIds.length === 0) return result;
	try {
		const placeholders = taskIds.map(() => "?").join(",");
		const { results } = await db.prepare(`SELECT mrr.required_task_id, mrr.milestone_task_id, pt.task_name
       FROM milestone_readiness_requirements mrr
       JOIN project_tasks pt ON pt.id = mrr.milestone_task_id
       WHERE mrr.required_task_id IN (${placeholders}) AND mrr.company_id = ? AND mrr.is_active = 1`).bind(...taskIds, companyId).all();
		if (!results || results.length === 0) return result;
		const allMilestoneIds = [...new Set(results.map((r) => r.milestone_task_id))];
		const statePlaceholders = allMilestoneIds.map(() => "?").join(",");
		const stateResults = await db.prepare(`SELECT milestone_task_id, readiness_percent, is_ready
       FROM milestone_readiness_state
       WHERE company_id = ? AND milestone_task_id IN (${statePlaceholders})`).bind(companyId, ...allMilestoneIds).all();
		const stateMap = /* @__PURE__ */ new Map();
		for (const row of stateResults.results || []) stateMap.set(row.milestone_task_id, row);
		const taskMilestones = /* @__PURE__ */ new Map();
		for (const row of results) {
			const existing = taskMilestones.get(row.required_task_id) || [];
			existing.push({
				milestone_task_id: row.milestone_task_id,
				task_name: row.task_name
			});
			taskMilestones.set(row.required_task_id, existing);
		}
		for (const [taskId, milestones] of taskMilestones) {
			const names = [];
			const percents = [];
			let isBlocking = false;
			for (const m of milestones) {
				names.push(m.task_name);
				const state = stateMap.get(m.milestone_task_id);
				if (state) {
					percents.push(state.readiness_percent);
					if (state.is_ready === 0) isBlocking = true;
				}
			}
			result.set(taskId, {
				blocks_milestone: true,
				milestone_names: names,
				milestone_readiness_percents: percents,
				is_blocking_requirement: isBlocking
			});
		}
		return result;
	} catch (err) {
		return result;
	}
}
//#endregion
export { milestone_readiness_integration_service_exports as i, getMilestoneReadinessSummary as n, getReadinessRiskIndicators as r, batchGetWorkItemReadinessContext as t };
