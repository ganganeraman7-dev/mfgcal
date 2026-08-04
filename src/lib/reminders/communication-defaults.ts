/**
 * RFQ Communication — Default Message Builders
 *
 * Provides sensible defaults for subject/message that users can edit.
 */

import type { CommunicationType } from './communication-service';

export interface RfqContext {
  rfq_number: string;
  customer_name?: string;
  department_name?: string;
  step_name?: string;
  target_date?: string;
  assigned_user_name?: string;
  overdue_days?: number;
  /** For parallel stages, list of pending departments */
  pending_departments?: string[];
}

export function buildDefaultSubject(type: CommunicationType, ctx: RfqContext): string {
  const stepLabel = ctx.step_name || ctx.department_name || 'Current Step';

  switch (type) {
    case 'reminder':
      return `Reminder: RFQ ${ctx.rfq_number} — ${stepLabel}`;
    case 'manager_escalation':
      return `Escalation: RFQ ${ctx.rfq_number} — ${stepLabel} (Manager)`;
    case 'management_escalation':
      return `Escalation: RFQ ${ctx.rfq_number} — ${stepLabel} (Management)`;
  }
}

export function buildDefaultMessage(type: CommunicationType, ctx: RfqContext): string {
  const stepLabel = ctx.step_name || ctx.department_name || 'the current workflow step';
  const dueLine = ctx.target_date
    ? `Target date: ${formatDate(ctx.target_date)}`
    : '';
  const overdueLine = ctx.overdue_days && ctx.overdue_days > 0
    ? `This step is ${ctx.overdue_days} day${ctx.overdue_days > 1 ? 's' : ''} overdue.`
    : '';
  const customerLine = ctx.customer_name
    ? `Customer: ${ctx.customer_name}`
    : '';

  switch (type) {
    case 'reminder':
      return [
        `This is a reminder that RFQ ${ctx.rfq_number} is awaiting action for ${stepLabel}.`,
        '',
        customerLine,
        ctx.pending_departments && ctx.pending_departments.length > 1
          ? `Pending departments: ${ctx.pending_departments.join(', ')}`
          : '',
        dueLine,
        overdueLine,
        '',
        'Please complete your review at the earliest.',
        '',
        'Regards,',
        'MfgCal RFQ Tracker',
      ].filter(l => l !== undefined && l !== '').join('\n').trim();

    case 'manager_escalation':
      return [
        `RFQ ${ctx.rfq_number} requires manager attention.`,
        '',
        ctx.pending_departments && ctx.pending_departments.length > 1
          ? `The following departments are pending: ${ctx.pending_departments.join(', ')}.`
          : `The step "${stepLabel}" is pending${ctx.assigned_user_name ? ` with ${ctx.assigned_user_name}` : ''}.`,
        customerLine,
        dueLine,
        overdueLine,
        '',
        'Please review and take appropriate action.',
        '',
        'Regards,',
        'MfgCal RFQ Tracker',
      ].filter(l => l !== undefined && l !== '').join('\n').trim();

    case 'management_escalation':
      return [
        `RFQ ${ctx.rfq_number} has been escalated to management.`,
        '',
        ctx.pending_departments && ctx.pending_departments.length > 1
          ? `The following departments remain incomplete and require immediate attention: ${ctx.pending_departments.join(', ')}.`
          : `The step "${stepLabel}" remains incomplete and requires immediate attention.`,
        customerLine,
        dueLine,
        overdueLine,
        '',
        'Please intervene or assign appropriate resources.',
        '',
        'Regards,',
        'MfgCal RFQ Tracker',
      ].filter(l => l !== undefined && l !== '').join('\n').trim();
  }
}

function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return dateStr;
  }
}
