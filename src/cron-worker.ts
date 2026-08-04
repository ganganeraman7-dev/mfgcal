// MfgCal Notification Cron Worker
// Runs every 5 minutes: reminders, escalations, project activity reminders, email queue processing

import { processNotificationCron } from './lib/notifications/cron';

interface Env {
  DB: D1Database;
  BREVO_API_KEY: string;
}

export default {
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    const result = await processNotificationCron(env);
    const par = result.project_activity_reminders;
    const pae = result.project_activity_escalations;
    console.log(
      `Cron complete: ${result.reminders} reminders, ${result.escalations} escalations, ` +
      `${result.emails_sent} sent, ${result.emails_failed} failed` +
      (par ? `, project_reminders: ${par.created} created/${par.deduplicated} dedup/${par.eligible} eligible` : '') +
      (pae ? `, project_escalations: ${pae.created} created/${pae.deduplicated} dedup/${pae.eligible} eligible` : '')
    );
  },
} satisfies ExportedHandler<Env>;
