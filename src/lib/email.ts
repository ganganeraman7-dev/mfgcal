// Brevo (formerly Sendinblue) email integration for MfgCal
// Docs: https://developers.brevo.com/reference/sendtransacemail

const BREVO_API = 'https://api.brevo.com/v3/smtp/email';
const FROM_EMAIL = 'notifications@mfgcal.com';
const FROM_NAME = 'MfgCal';

interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
}

export async function sendEmail(apiKey: string, options: SendEmailOptions): Promise<{ success: boolean; id?: string; error?: string }> {
  const res = await fetch(BREVO_API, {
    method: 'POST',
    headers: { 'api-key': apiKey.trim(), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sender: { name: FROM_NAME, email: FROM_EMAIL },
      to: [{ email: options.to }],
      subject: options.subject,
      htmlContent: options.html,
      ...(options.replyTo ? { replyTo: { email: options.replyTo } } : {}),
    }),
  });

  const data = await res.json() as { messageId?: string; message?: string; code?: string };

  if (!res.ok) {
    return { success: false, error: data.message || `Brevo API error: ${res.status}` };
  }
  return { success: true, id: data.messageId };
}

// --- Email Templates ---

interface QuoteEmailData {
  customerName: string;
  rfqNumber: string;
  partName?: string | null;
  quantity?: number | null;
  quantityUnit?: string | null;
  material?: string | null;
  estimatedValue?: number | null;
  currencyCode?: string;
  notes?: string | null;
  senderName: string;
  senderCompany?: string | null;
}

export function buildQuoteEmailHtml(data: QuoteEmailData): string {
  const currencySymbols: Record<string, string> = { INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'د.إ', SAR: '﷼', AUD: 'A$', CAD: 'C$', JPY: '¥' };
  const sym = currencySymbols[data.currencyCode || 'INR'] || data.currencyCode || 'INR';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px;margin-bottom:16px">
    <h1 style="font-size:20px;margin:0 0 8px">Quotation for ${escHtml(data.rfqNumber)}</h1>
    <p style="color:#71717a;font-size:14px;margin:0 0 24px">Dear ${escHtml(data.customerName)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 20px">Please find below the quotation details for your request:</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">RFQ Number</td><td style="padding:10px 0;font-weight:500">${escHtml(data.rfqNumber)}</td></tr>
      ${data.partName ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Part / Assembly</td><td style="padding:10px 0">${escHtml(data.partName)}</td></tr>` : ''}
      ${data.quantity ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Quantity</td><td style="padding:10px 0">${data.quantity.toLocaleString()} ${escHtml(data.quantityUnit || 'pieces')}</td></tr>` : ''}
      ${data.material ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Material</td><td style="padding:10px 0">${escHtml(data.material)}</td></tr>` : ''}
      ${data.estimatedValue ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Quoted Value</td><td style="padding:10px 0;font-weight:600;font-size:16px">${sym} ${data.estimatedValue.toLocaleString()}</td></tr>` : ''}
    </table>
    ${data.notes ? `<div style="background:#f4f4f5;border-radius:8px;padding:16px;margin-bottom:24px"><p style="margin:0 0 4px;font-size:12px;color:#71717a;font-weight:500">NOTES</p><p style="margin:0;font-size:14px;line-height:1.5;white-space:pre-wrap">${escHtml(data.notes)}</p></div>` : ''}
    <p style="font-size:14px;line-height:1.6;margin:0 0 4px">Please feel free to reply to this email with any questions.</p>
    <p style="font-size:14px;margin:24px 0 0;color:#71717a">Best regards,<br/><strong>${escHtml(data.senderName)}</strong>${data.senderCompany ? `<br/>${escHtml(data.senderCompany)}` : ''}</p>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:0">Sent via <a href="https://mfgcal.com" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
}

interface FollowUpEmailData {
  customerName: string;
  rfqNumber: string;
  partName?: string | null;
  daysSinceQuote: number;
  senderName: string;
  senderCompany?: string | null;
}

export function buildFollowUpEmailHtml(data: FollowUpEmailData): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px">
    <h1 style="font-size:20px;margin:0 0 8px">Follow-up: ${escHtml(data.rfqNumber)}</h1>
    <p style="color:#71717a;font-size:14px;margin:0 0 24px">Dear ${escHtml(data.customerName)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 16px">I hope this message finds you well. I wanted to follow up on the quotation we sent ${data.daysSinceQuote} day${data.daysSinceQuote !== 1 ? 's' : ''} ago${data.partName ? ` for <strong>${escHtml(data.partName)}</strong>` : ''} (Ref: ${escHtml(data.rfqNumber)}).</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 16px">Please let us know if you have any questions or need any adjustments to the quote. We're happy to discuss further.</p>
    <p style="font-size:14px;margin:24px 0 0;color:#71717a">Best regards,<br/><strong>${escHtml(data.senderName)}</strong>${data.senderCompany ? `<br/>${escHtml(data.senderCompany)}` : ''}</p>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent via <a href="https://mfgcal.com" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
}

export function buildPasswordResetEmailHtml(resetUrl: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px">
    <h1 style="font-size:20px;margin:0 0 16px">Reset Your Password</h1>
    <p style="font-size:14px;line-height:1.6;margin:0 0 24px">You requested a password reset for your MfgCal account. Click the button below to set a new password:</p>
    <a href="${escHtml(resetUrl)}" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">Reset Password</a>
    <p style="font-size:13px;color:#71717a;margin:24px 0 0;line-height:1.5">This link expires in 1 hour. If you didn't request this, you can safely ignore this email.</p>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by <a href="https://mfgcal.com" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
}

function escHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
