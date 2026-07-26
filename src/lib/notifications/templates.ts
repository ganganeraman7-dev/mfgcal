/**
 * Email Templates — 25 templates with variable interpolation
 * Every NotificationType has a corresponding email template.
 */

import type { NotificationType, TemplateVars } from './types';

interface EmailTemplate {
  subject: string;
  body: string;
}

const TEMPLATES: Record<string, EmailTemplate> = {
  rfq_created: {
    subject: 'New RFQ Created: {{rfq_number}}',
    body: `<p>A new RFQ has been created.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Customer RFQ" customer_rfq_number}}{{row "Due Date" due_date}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">View RFQ →</a></p>`,
  },
  rfq_assigned: {
    subject: 'RFQ Assigned: {{rfq_number}} — {{department}}',
    body: `<p>You have been assigned a review task.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Target Date" target_date}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">View Task →</a></p>`,
  },
  rfq_completed: {
    subject: 'Review Completed: {{rfq_number}} — {{department}}',
    body: `<p>Department review has been completed.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Completed" completion_date}}{{row "Actual Days" actual_days}}{{row "Target Days" target_days}}{{row "Delay" delay_days}}</table><p><a href="{{rfq_link}}">View RFQ →</a></p>`,
  },
  clarification_requested: {
    subject: 'Clarification Needed: {{rfq_number}}',
    body: `<p>A department has requested clarification.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Requested By" assigned_user}}{{row "Reason" clarification_reason}}</table><p><a href="{{rfq_link}}">Respond →</a></p>`,
  },
  clarification_resolved: {
    subject: 'Clarification Resolved: {{rfq_number}}',
    body: `<p>Your clarification request has been resolved.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Remarks" remarks}}</table><p><a href="{{rfq_link}}">Continue Task →</a></p>`,
  },
  rejected: {
    subject: 'Task Rejected: {{rfq_number}} — {{department}}',
    body: `<p>A department task has been rejected.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Reason" rejection_reason}}{{row "Remarks" remarks}}</table><p><a href="{{rfq_link}}">Review →</a></p>`,
  },
  revision_created: {
    subject: 'Revision Created: {{rfq_number}} — Rev {{revision_number}}',
    body: `<p>A customer revision has been received.</p><table>{{row "RFQ Number" rfq_number}}{{row "Revision" revision_number}}{{row "Reason" remarks}}{{row "Customer" customer_name}}</table><p><a href="{{rfq_link}}">View Revision →</a></p>`,
  },
  overdue_warning: {
    subject: '⚠️ Overdue: {{rfq_number}} — {{overdue_days}} days',
    body: `<p>Your task is overdue.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Target Date" target_date}}{{row "Overdue Days" overdue_days}}</table><p><a href="{{rfq_link}}">Take Action →</a></p>`,
  },
  escalation_notice: {
    subject: '🚨 Escalation Level {{escalation_level}}: {{rfq_number}}',
    body: `<p>This RFQ requires immediate attention.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Overdue Days" overdue_days}}{{row "Escalation Level" escalation_level}}{{row "Department" department}}{{row "Assigned To" assigned_user}}</table><p><a href="{{rfq_link}}">Resolve Now →</a></p>`,
  },
  management_approval_required: {
    subject: 'Approval Required: {{rfq_number}}',
    body: `<p>An RFQ pricing is ready for your approval.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">Review & Approve →</a></p>`,
  },
  management_approved: {
    subject: '✅ Approved: {{rfq_number}}',
    body: `<p>Management has approved the quotation.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}</table><p><a href="{{rfq_link}}">Prepare Quotation →</a></p>`,
  },
  management_rejected: {
    subject: '❌ Rejected: {{rfq_number}}',
    body: `<p>Management has rejected the pricing.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Reason" rejection_reason}}{{row "Remarks" remarks}}</table><p><a href="{{rfq_link}}">Revise Pricing →</a></p>`,
  },
  quote_submitted: {
    subject: 'Quotation Submitted: {{rfq_number}}',
    body: `<p>Quotation has been sent to customer.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Submitted By" assigned_user}}</table><p><a href="{{rfq_link}}">View →</a></p>`,
  },
  rfq_won: {
    subject: '🎉 RFQ Won: {{rfq_number}}',
    body: `<p>Congratulations! This RFQ has been awarded.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">View Details →</a></p>`,
  },
  rfq_lost: {
    subject: 'RFQ Lost: {{rfq_number}}',
    body: `<p>This RFQ has been marked as lost.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Reason" rejection_reason}}</table><p><a href="{{rfq_link}}">View Details →</a></p>`,
  },
  rfq_accepted: {
    subject: 'Task Accepted: {{rfq_number}} — {{department}}',
    body: `<p>A department has accepted the assigned task.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Accepted By" assigned_user}}{{row "Target Date" target_date}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">View RFQ →</a></p>`,
  },
  rfq_started: {
    subject: 'Review Started: {{rfq_number}} — {{department}}',
    body: `<p>Department review has been started.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Started By" assigned_user}}{{row "Target Date" target_date}}</table><p><a href="{{rfq_link}}">View RFQ →</a></p>`,
  },
  rejection_resolved: {
    subject: 'Rejection Resolved: {{rfq_number}} — {{department}}',
    body: `<p>A previously rejected task has been resolved and resubmitted.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Resolved By" assigned_user}}{{row "Remarks" remarks}}</table><p><a href="{{rfq_link}}">Review →</a></p>`,
  },
  revision_assigned: {
    subject: 'Revision Task Assigned: {{rfq_number}} — Rev {{revision_number}}',
    body: `<p>A revision task has been assigned to your department.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Revision" revision_number}}{{row "Department" department}}{{row "Target Date" target_date}}{{row "Reason" remarks}}</table><p><a href="{{rfq_link}}">View Revision →</a></p>`,
  },
  revision_completed: {
    subject: 'Revision Completed: {{rfq_number}} — Rev {{revision_number}}',
    body: `<p>A department has completed the revision task.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Revision" revision_number}}{{row "Department" department}}{{row "Completed By" assigned_user}}</table><p><a href="{{rfq_link}}">View RFQ →</a></p>`,
  },
  pricing_completed: {
    subject: 'Pricing Completed: {{rfq_number}}',
    body: `<p>Pricing has been completed and is ready for management review.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Completed By" assigned_user}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">Review Pricing →</a></p>`,
  },
  quote_ready: {
    subject: 'Quotation Ready: {{rfq_number}}',
    body: `<p>The quotation is ready to be sent to the customer.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Prepared By" assigned_user}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">Send Quotation →</a></p>`,
  },
  rfq_hold: {
    subject: '⏸️ RFQ On Hold: {{rfq_number}}',
    body: `<p>This RFQ has been placed on hold.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Reason" rejection_reason}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">View Details →</a></p>`,
  },
  rfq_cancelled: {
    subject: '🚫 RFQ Cancelled: {{rfq_number}}',
    body: `<p>This RFQ has been cancelled.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Reason" rejection_reason}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">View Details →</a></p>`,
  },
  system_announcement: {
    subject: '📢 {{remarks}}',
    body: `<p>A system announcement has been posted.</p><table>{{row "Message" remarks}}</table><p><a href="{{rfq_link}}">View →</a></p>`,
  },
};

// ============================================================
// TEMPLATE RENDERING
// ============================================================

function renderVars(text: string, vars: Partial<TemplateVars>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, key) => (vars as any)[key] || '—');
}

function renderRows(text: string, vars: Partial<TemplateVars>): string {
  return text.replace(/\{\{row "([^"]+)" (\w+)\}\}/g, (_, label, key) => {
    const val = (vars as any)[key] || '—';
    return `<tr><td style="padding:8px 12px;color:#71717a;font-size:13px">${label}</td><td style="padding:8px 12px;font-size:13px;font-weight:500">${val}</td></tr>`;
  });
}

export function renderTemplate(type: NotificationType, vars: Partial<TemplateVars>): { subject: string; html: string } | null {
  const tmpl = TEMPLATES[type];
  if (!tmpl) return null;

  const subject = renderVars(tmpl.subject, vars);
  const bodyContent = renderRows(renderVars(tmpl.body, vars), vars);

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
<div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px">
<div style="margin-bottom:20px"><img src="https://mfgcal.com/favicon-96x96.png" width="32" height="32" alt="MfgCal" style="border-radius:6px"></div>
${bodyContent}
</div>
<p style="text-align:center;font-size:11px;color:#a1a1aa;margin:16px 0 0">MfgCal RFQ Tracker • <a href="https://mfgcal.com" style="color:#6366f1;text-decoration:none">mfgcal.com</a></p>
</div></body></html>`;

  return { subject, html };
}
