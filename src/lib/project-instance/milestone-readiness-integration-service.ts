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

import { calculateProjectMilestoneReadiness } from './milestone-readiness-engine';
import { recordTimelineEvent } from './project-timeline-service';
import type { MilestoneReadinessResult, ProjectMilestoneReadinessResult } from './types';
import type { ServiceResult } from './types';

// ─── Types ────────────────────────────────────────────────────────────────────

/** Readiness transition types for audit and notification */
export type ReadinessTransitionType =
  | 'became_ready'
  | 'became_not_ready'
  | 'readiness_decreased'
  | 'readiness_increased'
  | 'first_configured';

/** A detected readiness state transition */
export interface ReadinessTransition {
  milestone_task_id: string;
  milestone_name: string;
  transition_type: ReadinessTransitionType;
  previous_percent: number;
  current_percent: number;
  previous_is_ready: boolean;
  current_is_ready: boolean;
  blocking_count: number;
}

/** Result of evaluating readiness after a mutation */
export interface ReadinessIntegrationResult {
  project_id: string;
  transitions_detected: number;
  timeline_events_recorded: number;
  notifications_sent: number;
  notifications_skipped: number;
  transitions: ReadinessTransition[];
}

/** Stored readiness state (from milestone_readiness_state table) */
interface StoredReadinessState {
  id: string;
  company_id: string;
  project_id: string;
  milestone_task_id: string;
  readiness_percent: number;
  is_ready: number;
  required_total: number;
  required_completed: number;
  optional_total: number;
  optional_completed: number;
  configuration_state: string;
  last_notified_at: string | null;
  last_transition_type: string | null;
  last_evaluated_at: string;
}

/** Dashboard readiness summary for a project */
export interface ProjectReadinessSummary {
  total_milestones: number;
  configured_milestones: number;
  ready_milestones: number;
  not_ready_milestones: number;
  not_configured_milestones: number;
  overall_readiness_percent: number;
  milestones: MilestoneReadinessBrief[];
}

/** Brief milestone readiness info for dashboard */
export interface MilestoneReadinessBrief {
  milestone_task_id: string;
  milestone_name: string;
  readiness_percent: number;
  is_ready: boolean;
  configuration_state: string;
  blocking_count: number;
  required_total: number;
  required_completed: number;
}

/** Readiness risk indicator for existing KPI system */
export interface ReadinessRiskIndicator {
  milestones_at_risk: number;
  milestones_not_ready: number;
  total_blocking_requirements: number;
  highest_risk_milestone: string | null;
  highest_risk_milestone_name: string | null;
  lowest_readiness_percent: number | null;
}

/** My Work readiness context enrichment */
export interface WorkItemReadinessContext {
  blocks_milestone: boolean;
  milestone_names: string[];
  milestone_readiness_percents: number[];
  is_blocking_requirement: boolean;
}

// ─── Utility ──────────────────────────────────────────────────────────────────

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

function nowISO(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

// ─── Notification Deduplication Threshold ─────────────────────────────────────

/** Minimum readiness change (percentage points) to trigger a notification */
const NOTIFICATION_THRESHOLD_PERCENT = 5;

/** Minimum time between notifications for the same milestone (ms) */
const NOTIFICATION_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes

// ─── Core Function: Evaluate Readiness After Mutation ─────────────────────────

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
export async function evaluateReadinessAfterMutation(
  db: D1Database,
  companyId: string,
  projectId: string,
  triggeredByUserId: string,
  triggeredByUserName: string | null,
): Promise<ReadinessIntegrationResult> {
  const result: ReadinessIntegrationResult = {
    project_id: projectId,
    transitions_detected: 0,
    timeline_events_recorded: 0,
    notifications_sent: 0,
    notifications_skipped: 0,
    transitions: [],
  };

  try {
    // ── Step 1: Calculate current readiness via Phase 11B engine ───────────
    const readinessResult = await calculateProjectMilestoneReadiness(db, companyId, projectId);
    if (!readinessResult.success || !readinessResult.data) {
      return result; // No readiness configured or calculation failed
    }

    const currentReadiness = readinessResult.data;

    // ── Step 2: Load stored state (previous snapshot) ─────────────────────
    const storedStates = await loadStoredStates(db, companyId, projectId);

    // ── Step 3: Load milestone names for audit/notification messages ──────
    const milestoneNames = await loadMilestoneNames(db, companyId, projectId, currentReadiness);

    // ── Step 4: Detect transitions ────────────────────────────────────────
    const transitions = detectTransitions(currentReadiness, storedStates, milestoneNames);
    result.transitions = transitions;
    result.transitions_detected = transitions.length;

    if (transitions.length === 0) {
      // No changes — update evaluation timestamps only
      await updateEvaluationTimestamps(db, companyId, projectId, currentReadiness);
      return result;
    }

    // ── Step 5: Record timeline events (audit) ────────────────────────────
    for (const transition of transitions) {
      try {
        await recordReadinessTimelineEvent(
          db, companyId, projectId, transition,
          triggeredByUserId, triggeredByUserName,
        );
        result.timeline_events_recorded++;
      } catch (err) {
        // Timeline recording failure is logged but doesn't block
        console.error(`[ReadinessIntegration] Timeline event failed for ${transition.milestone_task_id}:`, err);
      }
    }

    // ── Step 6: Send notifications for significant transitions ─────────────
    for (const transition of transitions) {
      try {
        const shouldNotify = await shouldSendNotification(
          db, companyId, projectId, transition, storedStates,
        );

        if (shouldNotify) {
          const sent = await sendReadinessNotification(
            db, companyId, projectId, transition,
          );
          if (sent) {
            result.notifications_sent++;
          } else {
            result.notifications_skipped++;
          }
        } else {
          result.notifications_skipped++;
        }
      } catch (err) {
        // Notification failure NEVER blocks
        result.notifications_skipped++;
        console.error(`[ReadinessIntegration] Notification failed for ${transition.milestone_task_id}:`, err);
      }
    }

    // ── Step 7: Update stored state ───────────────────────────────────────
    await updateStoredStates(db, companyId, projectId, currentReadiness, transitions);

  } catch (err) {
    // Top-level error — NEVER propagate to caller
    console.error(`[ReadinessIntegration] Top-level failure for project ${projectId}:`, err);
  }

  return result;
}

// ─── State Loading ────────────────────────────────────────────────────────────

async function loadStoredStates(
  db: D1Database,
  companyId: string,
  projectId: string,
): Promise<Map<string, StoredReadinessState>> {
  const map = new Map<string, StoredReadinessState>();

  const { results } = await db.prepare(
    `SELECT * FROM milestone_readiness_state
     WHERE company_id = ? AND project_id = ?`
  ).bind(companyId, projectId).all<StoredReadinessState>();

  for (const row of (results || [])) {
    map.set(row.milestone_task_id, row);
  }

  return map;
}

async function loadMilestoneNames(
  db: D1Database,
  companyId: string,
  projectId: string,
  readiness: ProjectMilestoneReadinessResult,
): Promise<Map<string, string>> {
  const milestoneIds = readiness.milestones.map(m => m.milestone_id);
  if (milestoneIds.length === 0) return new Map();

  const placeholders = milestoneIds.map(() => '?').join(',');
  const { results } = await db.prepare(
    `SELECT id, task_name FROM project_tasks
     WHERE id IN (${placeholders}) AND company_id = ?`
  ).bind(...milestoneIds, companyId).all<{ id: string; task_name: string }>();

  const map = new Map<string, string>();
  for (const row of (results || [])) {
    map.set(row.id, row.task_name);
  }
  return map;
}

// ─── Transition Detection ─────────────────────────────────────────────────────

function detectTransitions(
  current: ProjectMilestoneReadinessResult,
  stored: Map<string, StoredReadinessState>,
  names: Map<string, string>,
): ReadinessTransition[] {
  const transitions: ReadinessTransition[] = [];

  for (const milestone of current.milestones) {
    if (milestone.configuration_state === 'not_configured') continue;

    const prev = stored.get(milestone.milestone_id);
    const milestoneName = names.get(milestone.milestone_id) || 'Unknown Milestone';

    if (!prev) {
      // First time this milestone has readiness configured AND evaluated
      transitions.push({
        milestone_task_id: milestone.milestone_id,
        milestone_name: milestoneName,
        transition_type: 'first_configured',
        previous_percent: 0,
        current_percent: milestone.readiness_percent,
        previous_is_ready: false,
        current_is_ready: milestone.is_ready,
        blocking_count: milestone.blocking_requirements.length,
      });
      continue;
    }

    // Compare previous vs current
    const prevReady = prev.is_ready === 1;
    const currReady = milestone.is_ready;
    const prevPercent = prev.readiness_percent;
    const currPercent = milestone.readiness_percent;

    // No change
    if (prevReady === currReady && prevPercent === currPercent) continue;

    // Determine transition type
    let transitionType: ReadinessTransitionType;
    if (!prevReady && currReady) {
      transitionType = 'became_ready';
    } else if (prevReady && !currReady) {
      transitionType = 'became_not_ready';
    } else if (currPercent > prevPercent) {
      transitionType = 'readiness_increased';
    } else {
      transitionType = 'readiness_decreased';
    }

    transitions.push({
      milestone_task_id: milestone.milestone_id,
      milestone_name: milestoneName,
      transition_type: transitionType,
      previous_percent: prevPercent,
      current_percent: currPercent,
      previous_is_ready: prevReady,
      current_is_ready: currReady,
      blocking_count: milestone.blocking_requirements.length,
    });
  }

  return transitions;
}

// ─── Timeline Events (Audit) ──────────────────────────────────────────────────

async function recordReadinessTimelineEvent(
  db: D1Database,
  companyId: string,
  projectId: string,
  transition: ReadinessTransition,
  userId: string,
  userName: string | null,
): Promise<void> {
  // Map transition to an existing TimelineEventType or use a generic one
  // We use 'task_status_changed' with readiness-specific event_data to stay
  // within the existing timeline type system without modifying it.
  // The event_type distinguishes readiness events via event_data.readiness_transition = true

  let eventTitle: string;
  let eventDescription: string;

  switch (transition.transition_type) {
    case 'became_ready':
      eventTitle = `${transition.milestone_name} became ready (${transition.current_percent}%)`;
      eventDescription = `Milestone readiness changed from ${transition.previous_percent}% to ${transition.current_percent}%. All requirements satisfied.`;
      break;
    case 'became_not_ready':
      eventTitle = `${transition.milestone_name} is no longer ready (${transition.current_percent}%)`;
      eventDescription = `Milestone readiness decreased from ${transition.previous_percent}% to ${transition.current_percent}%. ${transition.blocking_count} blocking requirement(s).`;
      break;
    case 'readiness_increased':
      eventTitle = `${transition.milestone_name} readiness increased to ${transition.current_percent}%`;
      eventDescription = `Readiness changed from ${transition.previous_percent}% to ${transition.current_percent}%.`;
      break;
    case 'readiness_decreased':
      eventTitle = `${transition.milestone_name} readiness decreased to ${transition.current_percent}%`;
      eventDescription = `Readiness changed from ${transition.previous_percent}% to ${transition.current_percent}%. ${transition.blocking_count} blocking requirement(s).`;
      break;
    case 'first_configured':
      eventTitle = `${transition.milestone_name} readiness configured (${transition.current_percent}%)`;
      eventDescription = `Milestone readiness tracking activated. Current readiness: ${transition.current_percent}%.`;
      break;
  }

  await recordTimelineEvent(db, companyId, {
    project_id: projectId,
    task_id: transition.milestone_task_id,
    event_type: 'task_status_changed', // Reuse existing event type
    event_title: eventTitle,
    event_description: eventDescription,
    event_data: {
      readiness_transition: true,
      transition_type: transition.transition_type,
      previous_percent: transition.previous_percent,
      current_percent: transition.current_percent,
      previous_is_ready: transition.previous_is_ready,
      current_is_ready: transition.current_is_ready,
      blocking_count: transition.blocking_count,
    },
    performed_by: userId,
    performed_by_name: userName,
  });
}

// ─── Notification Logic ───────────────────────────────────────────────────────

/**
 * Determine if a notification should be sent for this transition.
 *
 * Rules:
 *   - Always notify for became_ready / became_not_ready (binary state change)
 *   - Only notify for percentage changes >= NOTIFICATION_THRESHOLD_PERCENT
 *   - Respect cooldown period (no spam)
 *   - Never notify for first_configured (configuration-only event)
 */
async function shouldSendNotification(
  db: D1Database,
  companyId: string,
  projectId: string,
  transition: ReadinessTransition,
  storedStates: Map<string, StoredReadinessState>,
): Promise<boolean> {
  // Never notify on first configuration (no meaningful state change)
  if (transition.transition_type === 'first_configured') {
    return false;
  }

  // Always notify on binary ready/not-ready transitions
  if (transition.transition_type === 'became_ready' || transition.transition_type === 'became_not_ready') {
    // Check cooldown
    return !isInCooldown(storedStates.get(transition.milestone_task_id));
  }

  // For percentage-only changes, check threshold
  const percentChange = Math.abs(transition.current_percent - transition.previous_percent);
  if (percentChange < NOTIFICATION_THRESHOLD_PERCENT) {
    return false;
  }

  // Check cooldown
  return !isInCooldown(storedStates.get(transition.milestone_task_id));
}

function isInCooldown(storedState: StoredReadinessState | undefined): boolean {
  if (!storedState || !storedState.last_notified_at) return false;

  const lastNotified = new Date(storedState.last_notified_at).getTime();
  const now = Date.now();
  return (now - lastNotified) < NOTIFICATION_COOLDOWN_MS;
}

/**
 * Send a readiness notification using existing activity_communications + email_queue.
 * Follows the exact pattern of dependency-ready-notification-service.ts.
 */
async function sendReadinessNotification(
  db: D1Database,
  companyId: string,
  projectId: string,
  transition: ReadinessTransition,
): Promise<boolean> {
  try {
    // Resolve project manager / relevant recipients
    const recipients = await resolveReadinessNotificationRecipients(db, companyId, projectId);
    if (recipients.length === 0) return false;

    // Generate idempotency key
    const idempotencyKey = `auto:${projectId}:${transition.milestone_task_id}:readiness:${transition.transition_type}:${transition.current_percent}`;

    // Check idempotency
    const existing = await db.prepare(
      `SELECT 1 FROM activity_communications WHERE idempotency_key = ? LIMIT 1`
    ).bind(idempotencyKey).first();
    if (existing) return false; // Already sent

    const communicationId = generateId();
    const now = nowISO();

    // Build notification content
    const subject = buildReadinessSubject(transition);
    const message = buildReadinessMessage(transition);

    // 1. Create activity_communications record
    await db.prepare(
      `INSERT INTO activity_communications
         (id, company_id, project_id, task_id, communication_type, communication_source,
          subject, message, send_in_app, send_email, delivery_status, idempotency_key,
          sent_by, created_at)
       VALUES (?, ?, ?, ?, 'milestone_readiness', 'automatic', ?, ?, 1, 1, 'pending', ?, 'system', ?)`
    ).bind(
      communicationId, companyId, projectId, transition.milestone_task_id,
      subject, message, idempotencyKey, now,
    ).run();

    // 2. Create recipient records and notifications
    for (const recipient of recipients) {
      const recipientId = generateId();

      await db.prepare(
        `INSERT INTO activity_communication_recipients
           (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
            in_app_status, email_status, created_at)
         VALUES (?, ?, ?, 'to', 'both', 'pending', 'queued', ?)`
      ).bind(recipientId, communicationId, recipient.user_id, now).run();

      // 3. Queue email
      const emailHtml = buildReadinessEmailHtml(transition, projectId);
      await db.prepare(
        `INSERT INTO email_queue
           (id, company_id, recipient_email, email_type, subject, status, created_at, retry_count, body_html)
         VALUES (?, ?, ?, 'milestone_readiness', ?, 'pending', ?, 0, ?)`
      ).bind(generateId(), companyId, recipient.email, subject, now, emailHtml).run();

      // Update recipient status
      await db.prepare(
        `UPDATE activity_communication_recipients SET email_status = 'queued' WHERE id = ?`
      ).bind(recipientId).run();
    }

    // Update communication delivery status
    await db.prepare(
      `UPDATE activity_communications SET delivery_status = 'sent' WHERE id = ?`
    ).bind(communicationId).run();

    return true;
  } catch (err) {
    console.error(`[ReadinessIntegration] sendReadinessNotification failed:`, err);
    return false;
  }
}

// ─── Recipient Resolution ─────────────────────────────────────────────────────

interface NotificationRecipient {
  user_id: string;
  email: string;
  name: string;
}

/**
 * Resolve notification recipients for readiness events.
 * Recipients: project creator + project team leads (admin/management roles).
 * Uses existing user/project data — no separate recipient table.
 */
async function resolveReadinessNotificationRecipients(
  db: D1Database,
  companyId: string,
  projectId: string,
): Promise<NotificationRecipient[]> {
  // Get project creator + users with admin/management access in the company
  const { results } = await db.prepare(
    `SELECT DISTINCT u.id as user_id, u.email, u.name
     FROM users u
     WHERE u.company_id = ? AND u.is_active = 1
       AND (
         u.id = (SELECT created_by FROM projects WHERE id = ? AND company_id = ?)
         OR u.access_type IN ('admin', 'management')
       )
     LIMIT 10`
  ).bind(companyId, projectId, companyId).all<NotificationRecipient>();

  return results || [];
}

// ─── Notification Content Builders ────────────────────────────────────────────

function buildReadinessSubject(transition: ReadinessTransition): string {
  switch (transition.transition_type) {
    case 'became_ready':
      return `✅ ${transition.milestone_name} is now ready (${transition.current_percent}%)`;
    case 'became_not_ready':
      return `⚠️ ${transition.milestone_name} is no longer ready (${transition.current_percent}%)`;
    case 'readiness_increased':
      return `📈 ${transition.milestone_name} readiness increased to ${transition.current_percent}%`;
    case 'readiness_decreased':
      return `📉 ${transition.milestone_name} readiness decreased to ${transition.current_percent}%`;
    default:
      return `Milestone readiness changed: ${transition.milestone_name}`;
  }
}

function buildReadinessMessage(transition: ReadinessTransition): string {
  const parts: string[] = [];
  parts.push(`Milestone: ${transition.milestone_name}`);
  parts.push(`Readiness: ${transition.previous_percent}% → ${transition.current_percent}%`);
  parts.push(`Status: ${transition.current_is_ready ? 'READY' : 'NOT READY'}`);
  if (transition.blocking_count > 0) {
    parts.push(`Blocking: ${transition.blocking_count} requirement(s)`);
  }
  return parts.join(' | ');
}

function buildReadinessEmailHtml(transition: ReadinessTransition, projectId: string): string {
  const statusColor = transition.current_is_ready ? '#22c55e' : '#ef4444';
  const statusText = transition.current_is_ready ? 'READY' : 'NOT READY';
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
        ${transition.blocking_count > 0 ? `<p style="margin: 8px 0 0; color: #dc2626; font-size: 14px;">${transition.blocking_count} blocking requirement(s)</p>` : ''}
      </div>
      <a href="${link}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 6px; font-weight: 500;">View Project</a>
    </div>
  `.trim();
}

function escHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ─── State Update ─────────────────────────────────────────────────────────────

async function updateStoredStates(
  db: D1Database,
  companyId: string,
  projectId: string,
  currentReadiness: ProjectMilestoneReadinessResult,
  transitions: ReadinessTransition[],
): Promise<void> {
  const now = nowISO();
  const transitionMap = new Map<string, ReadinessTransition>();
  for (const t of transitions) {
    transitionMap.set(t.milestone_task_id, t);
  }

  for (const milestone of currentReadiness.milestones) {
    if (milestone.configuration_state === 'not_configured') continue;

    const transition = transitionMap.get(milestone.milestone_id);
    const notifiedNow = transition &&
      transition.transition_type !== 'first_configured' &&
      (transition.transition_type === 'became_ready' || transition.transition_type === 'became_not_ready');

    await db.prepare(
      `INSERT INTO milestone_readiness_state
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
         updated_at = excluded.updated_at`
    ).bind(
      generateId(), companyId, projectId, milestone.milestone_id,
      milestone.readiness_percent, milestone.is_ready ? 1 : 0,
      milestone.required_total, milestone.required_completed,
      milestone.optional_total, milestone.optional_completed,
      milestone.configuration_state,
      notifiedNow ? now : null,
      transition?.transition_type || null,
      now, now, now,
    ).run();
  }
}

async function updateEvaluationTimestamps(
  db: D1Database,
  companyId: string,
  projectId: string,
  currentReadiness: ProjectMilestoneReadinessResult,
): Promise<void> {
  const now = nowISO();

  for (const milestone of currentReadiness.milestones) {
    if (milestone.configuration_state === 'not_configured') continue;

    // Only update if row already exists (don't create for no-change evaluations)
    await db.prepare(
      `UPDATE milestone_readiness_state
       SET last_evaluated_at = ?, updated_at = ?
       WHERE company_id = ? AND project_id = ? AND milestone_task_id = ?`
    ).bind(now, now, companyId, projectId, milestone.milestone_id).run();
  }
}

// ─── Dashboard Integration ────────────────────────────────────────────────────

/**
 * Get milestone readiness summary for project dashboard.
 * Consumes Phase 11B engine results — no duplicate calculation.
 * Used by existing project-dashboard-service.ts.
 */
export async function getMilestoneReadinessSummary(
  db: D1Database,
  companyId: string,
  projectId: string,
): Promise<ServiceResult<ProjectReadinessSummary>> {
  try {
    const readinessResult = await calculateProjectMilestoneReadiness(db, companyId, projectId);
    if (!readinessResult.success || !readinessResult.data) {
      return {
        success: true,
        data: {
          total_milestones: 0,
          configured_milestones: 0,
          ready_milestones: 0,
          not_ready_milestones: 0,
          not_configured_milestones: 0,
          overall_readiness_percent: 0,
          milestones: [],
        },
      };
    }

    const data = readinessResult.data;

    // Load milestone names
    const milestoneIds = data.milestones.map(m => m.milestone_id);
    let nameMap = new Map<string, string>();
    if (milestoneIds.length > 0) {
      const placeholders = milestoneIds.map(() => '?').join(',');
      const { results } = await db.prepare(
        `SELECT id, task_name FROM project_tasks WHERE id IN (${placeholders}) AND company_id = ?`
      ).bind(...milestoneIds, companyId).all<{ id: string; task_name: string }>();
      for (const row of (results || [])) {
        nameMap.set(row.id, row.task_name);
      }
    }

    // Compute overall readiness (average of configured milestones)
    const configuredMilestones = data.milestones.filter(m => m.configuration_state === 'configured');
    const overallPercent = configuredMilestones.length > 0
      ? Math.round(configuredMilestones.reduce((sum, m) => sum + m.readiness_percent, 0) / configuredMilestones.length)
      : 0;

    return {
      success: true,
      data: {
        total_milestones: data.summary.total_milestones,
        configured_milestones: data.summary.configured_milestones,
        ready_milestones: data.summary.ready_milestones,
        not_ready_milestones: data.summary.not_ready_milestones,
        not_configured_milestones: data.summary.not_configured_milestones,
        overall_readiness_percent: overallPercent,
        milestones: data.milestones
          .filter(m => m.configuration_state === 'configured')
          .map(m => ({
            milestone_task_id: m.milestone_id,
            milestone_name: nameMap.get(m.milestone_id) || 'Unknown',
            readiness_percent: m.readiness_percent,
            is_ready: m.is_ready,
            configuration_state: m.configuration_state,
            blocking_count: m.blocking_requirements.length,
            required_total: m.required_total,
            required_completed: m.required_completed,
          })),
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: message };
  }
}

// ─── Risk Integration ─────────────────────────────────────────────────────────

/**
 * Get readiness risk indicators for existing KPI system.
 * Consumed by project-execution-service.ts getProjectKpiSummary().
 * Does NOT independently calculate readiness — calls Phase 11B engine.
 */
export async function getReadinessRiskIndicators(
  db: D1Database,
  companyId: string,
  projectId: string,
): Promise<ServiceResult<ReadinessRiskIndicator>> {
  try {
    const readinessResult = await calculateProjectMilestoneReadiness(db, companyId, projectId);
    if (!readinessResult.success || !readinessResult.data) {
      return {
        success: true,
        data: {
          milestones_at_risk: 0,
          milestones_not_ready: 0,
          total_blocking_requirements: 0,
          highest_risk_milestone: null,
          highest_risk_milestone_name: null,
          lowest_readiness_percent: null,
        },
      };
    }

    const data = readinessResult.data;
    const configured = data.milestones.filter(m => m.configuration_state === 'configured');
    const notReady = configured.filter(m => !m.is_ready);
    const atRisk = configured.filter(m => !m.is_ready && m.readiness_percent < 80);
    const totalBlocking = configured.reduce((sum, m) => sum + m.blocking_requirements.length, 0);

    // Find lowest readiness (highest risk)
    let lowestPercent: number | null = null;
    let highestRiskId: string | null = null;
    for (const m of configured) {
      if (lowestPercent === null || m.readiness_percent < lowestPercent) {
        lowestPercent = m.readiness_percent;
        highestRiskId = m.milestone_id;
      }
    }

    // Resolve milestone name
    let highestRiskName: string | null = null;
    if (highestRiskId) {
      const row = await db.prepare(
        `SELECT task_name FROM project_tasks WHERE id = ? AND company_id = ?`
      ).bind(highestRiskId, companyId).first<{ task_name: string }>();
      highestRiskName = row?.task_name || null;
    }

    return {
      success: true,
      data: {
        milestones_at_risk: atRisk.length,
        milestones_not_ready: notReady.length,
        total_blocking_requirements: totalBlocking,
        highest_risk_milestone: highestRiskId,
        highest_risk_milestone_name: highestRiskName,
        lowest_readiness_percent: lowestPercent,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: message };
  }
}

// ─── My Work Integration ──────────────────────────────────────────────────────

/**
 * Get readiness context for a work item (activity).
 * Called to enrich existing UnifiedWorkItem with readiness metadata.
 * Does NOT create new work items — enriches existing ones.
 */
export async function getWorkItemReadinessContext(
  db: D1Database,
  companyId: string,
  taskId: string,
): Promise<WorkItemReadinessContext> {
  const defaultContext: WorkItemReadinessContext = {
    blocks_milestone: false,
    milestone_names: [],
    milestone_readiness_percents: [],
    is_blocking_requirement: false,
  };

  try {
    // Find all milestones where this task is a readiness requirement
    const { results } = await db.prepare(
      `SELECT mrr.milestone_task_id, pt.task_name
       FROM milestone_readiness_requirements mrr
       JOIN project_tasks pt ON pt.id = mrr.milestone_task_id
       WHERE mrr.required_task_id = ? AND mrr.company_id = ? AND mrr.is_active = 1`
    ).bind(taskId, companyId).all<{ milestone_task_id: string; task_name: string }>();

    if (!results || results.length === 0) return defaultContext;

    // Load current readiness from state table
    const milestoneIds = results.map(r => r.milestone_task_id);
    const placeholders = milestoneIds.map(() => '?').join(',');
    const stateResults = await db.prepare(
      `SELECT milestone_task_id, readiness_percent, is_ready
       FROM milestone_readiness_state
       WHERE company_id = ? AND milestone_task_id IN (${placeholders})`
    ).bind(companyId, ...milestoneIds).all<{ milestone_task_id: string; readiness_percent: number; is_ready: number }>();

    const stateMap = new Map<string, { readiness_percent: number; is_ready: number }>();
    for (const row of (stateResults.results || [])) {
      stateMap.set(row.milestone_task_id, row);
    }

    const milestoneNames: string[] = [];
    const milestonePercents: number[] = [];
    let isBlocking = false;

    for (const row of results) {
      milestoneNames.push(row.task_name);
      const state = stateMap.get(row.milestone_task_id);
      if (state) {
        milestonePercents.push(state.readiness_percent);
        if (state.is_ready === 0) isBlocking = true;
      }
    }

    return {
      blocks_milestone: true,
      milestone_names: milestoneNames,
      milestone_readiness_percents: milestonePercents,
      is_blocking_requirement: isBlocking,
    };
  } catch (err) {
    return defaultContext;
  }
}

/**
 * Batch get readiness context for multiple work items.
 * Prevents N+1 queries when enriching a list of work items.
 */
export async function batchGetWorkItemReadinessContext(
  db: D1Database,
  companyId: string,
  taskIds: string[],
): Promise<Map<string, WorkItemReadinessContext>> {
  const result = new Map<string, WorkItemReadinessContext>();
  if (taskIds.length === 0) return result;

  try {
    // Single query: find all requirements where these tasks are required_task_id
    const placeholders = taskIds.map(() => '?').join(',');
    const { results } = await db.prepare(
      `SELECT mrr.required_task_id, mrr.milestone_task_id, pt.task_name
       FROM milestone_readiness_requirements mrr
       JOIN project_tasks pt ON pt.id = mrr.milestone_task_id
       WHERE mrr.required_task_id IN (${placeholders}) AND mrr.company_id = ? AND mrr.is_active = 1`
    ).bind(...taskIds, companyId).all<{ required_task_id: string; milestone_task_id: string; task_name: string }>();

    if (!results || results.length === 0) return result;

    // Collect all milestone IDs for state lookup
    const allMilestoneIds = [...new Set(results.map(r => r.milestone_task_id))];
    const statePlaceholders = allMilestoneIds.map(() => '?').join(',');
    const stateResults = await db.prepare(
      `SELECT milestone_task_id, readiness_percent, is_ready
       FROM milestone_readiness_state
       WHERE company_id = ? AND milestone_task_id IN (${statePlaceholders})`
    ).bind(companyId, ...allMilestoneIds).all<{ milestone_task_id: string; readiness_percent: number; is_ready: number }>();

    const stateMap = new Map<string, { readiness_percent: number; is_ready: number }>();
    for (const row of (stateResults.results || [])) {
      stateMap.set(row.milestone_task_id, row);
    }

    // Group by task_id
    const taskMilestones = new Map<string, Array<{ milestone_task_id: string; task_name: string }>>();
    for (const row of results) {
      const existing = taskMilestones.get(row.required_task_id) || [];
      existing.push({ milestone_task_id: row.milestone_task_id, task_name: row.task_name });
      taskMilestones.set(row.required_task_id, existing);
    }

    // Build context per task
    for (const [taskId, milestones] of taskMilestones) {
      const names: string[] = [];
      const percents: number[] = [];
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
        is_blocking_requirement: isBlocking,
      });
    }

    return result;
  } catch (err) {
    return result;
  }
}
