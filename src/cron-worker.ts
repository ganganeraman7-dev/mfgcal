// MfgCal Notification Cron Worker
// Runs daily at 9:30 AM IST: reminders, escalations, email queue processing

import { processNotificationCron } from './lib/notifications/cron';

interface Env {
  DB: D1Database;
  BREVO_API_KEY: string;
}

export default {
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    const result = await processNotificationCron(env);
    console.log(`Cron complete: ${result.reminders} reminders, ${result.escalations} escalations, ${result.emails_sent} sent, ${result.emails_failed} failed`);
  },
} satisfies ExportedHandler<Env>;
