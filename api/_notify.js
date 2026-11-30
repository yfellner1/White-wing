// Email when a new task is created.
// Easiest setup: a Gmail account with an app password (no domain or DNS needed):
//   GMAIL_USER          - the Gmail address that sends, e.g. whitewingtracker@gmail.com
//   GMAIL_APP_PASSWORD  - a 16-letter app password from myaccount.google.com/apppasswords
// If those aren't set, Resend (https://resend.com) is used instead:
//   RESEND_API_KEY  - Resend API key
//   NOTIFY_FROM     - sender, e.g. "White Wing Tracker <tasks@yourdomain.com>" (domain verified in Resend).
//                     Several can be given separated by "|"; the next one is tried if Resend says a
//                     sender's domain isn't verified.
//   NOTIFY_ALL      - comma-separated emails that get every new task
//   NOTIFY_YY       - emails that get new tasks assigned to Yosef Yaakov
//   NOTIFY_ROS      - emails that get new tasks assigned to Reliable OS
const APP_URL = 'https://white-wing-tracker.vercel.app/#tasks';
const KINDS = { order: '📦 New order', estimate: '💲 Estimate', reminder: '⏰ Reminder', install: '🔧 Installation', visit: '📍 Site visit', other: '📝 Other' };

const list = v => String(v || '').split(/[,;\s]+/).map(s => s.trim()).filter(s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDate = s => s ? new Date(s + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'No date';

export function recipients(job, env = process.env) {
  const who = (job.task || {}).assignee === 'Yosef Yaakov' ? env.NOTIFY_YY : env.NOTIFY_ROS;
  return [...new Set([...list(env.NOTIFY_ALL), ...list(who)].map(e => e.toLowerCase()))];
}

export function taskEmail(job, byName) {
  const t = job.task || {}, items = Array.isArray(t.items) ? t.items : [];
  const who = t.assignee === 'Yosef Yaakov' ? 'Yosef Yaakov' : 'Reliable OS';
  const kind = KINDS[t.kind] || 'Task';
  const sub = items.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
  const total = sub + (Number(t.shipping) || 0);
  const rows = [
    ['Type', kind], ['Customer', job.customer || '—'], ['For', who], ['Due', fmtDate(job.nextDue)],
    t.details ? ['Description', t.details] : null, job.vendor ? ['Vendor', job.vendor] : null,
    byName ? ['Added by', byName] : null
  ].filter(Boolean);

  const subject = `New task: ${job.nextAction || kind}`;
  const text = [
    `New task in the White Wing tracker`, '',
    ...rows.map(([k, v]) => `${k}: ${v}`),
    ...(items.length ? ['', 'Items:', ...items.map(i => `- ${i.qty || 0} x ${i.name}${i.price === '' || i.price == null ? ' (no price yet)' : ' @ ' + money(i.price)}`),
      `Shipping: ${t.shipping === '' || t.shipping == null ? 'not set yet' : money(t.shipping)}`, `Order total: ${money(total)}`] : []),
    '', `Open the tracker: ${APP_URL}`
  ].join('\n');

  const td = 'padding:6px 12px 6px 0;vertical-align:top;';
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#2A3050;max-width:560px">
  <p style="margin:0 0 4px;color:#646B88;font-size:13px">White Wing tracker</p>
  <h2 style="margin:0 0 16px;font-size:20px">${esc(job.nextAction || kind)}</h2>
  <table style="border-collapse:collapse;margin-bottom:16px">${rows.map(([k, v]) => `<tr><td style="${td}color:#646B88">${esc(k)}</td><td style="${td}white-space:pre-wrap">${esc(v)}</td></tr>`).join('')}</table>
  ${items.length ? `<table style="border-collapse:collapse;width:100%;margin-bottom:16px;font-size:14px">
    <tr style="background:#F0F2F8"><th align="left" style="padding:6px 8px">Item</th><th align="right" style="padding:6px 8px">Qty</th><th align="right" style="padding:6px 8px">Price</th><th align="right" style="padding:6px 8px">Total</th></tr>
    ${items.map(i => `<tr><td style="padding:6px 8px;border-bottom:1px solid #E2E5EF">${esc(i.name)}</td><td align="right" style="padding:6px 8px;border-bottom:1px solid #E2E5EF">${esc(i.qty)}</td><td align="right" style="padding:6px 8px;border-bottom:1px solid #E2E5EF">${i.price === '' || i.price == null ? 'No price yet' : money(i.price)}</td><td align="right" style="padding:6px 8px;border-bottom:1px solid #E2E5EF">${money((Number(i.qty) || 0) * (Number(i.price) || 0))}</td></tr>`).join('')}
    <tr><td colspan="3" align="right" style="padding:6px 8px;color:#646B88">Shipping</td><td align="right" style="padding:6px 8px">${t.shipping === '' || t.shipping == null ? 'Not set yet' : money(t.shipping)}</td></tr>
    <tr><td colspan="3" align="right" style="padding:6px 8px"><b>Order total</b></td><td align="right" style="padding:6px 8px"><b>${money(total)}</b></td></tr>
  </table>` : ''}
  <a href="${APP_URL}" style="display:inline-block;background:#4A58A6;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:bold">Open the tracker</a>
</div>`;
  return { subject, text, html };
}

const senders = env => String(env.NOTIFY_FROM || 'White Wing Tracker <onboarding@resend.dev>').split('|').map(x => x.trim()).filter(Boolean);

export const emailReady = (env = process.env) => !!((env.GMAIL_USER && env.GMAIL_APP_PASSWORD) || env.RESEND_API_KEY);

async function sendGmail({ to, subject, text, html }, env) {
  const user = String(env.GMAIL_USER).trim(), pass = String(env.GMAIL_APP_PASSWORD).replace(/\s+/g, '');
  const from = `White Wing Tracker <${user}>`;
  try {
    const { default: nodemailer } = await import('nodemailer');
    const t = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass },
      connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000 });
    await t.sendMail({ from, to, subject, text, html });
    return { sent: true, from };
  } catch (e) {
    console.error('email failed (gmail):', e && e.code, e && e.responseCode, e && e.message);
    const detail = e && (e.code === 'EAUTH' || e.responseCode === 535)
      ? 'Gmail didn’t accept the app password. Check GMAIL_USER and GMAIL_APP_PASSWORD.'
      : 'Couldn’t send through Gmail.';
    return { sent: false, reason: 'send failed', detail };
  }
}

// Sends one email. Never throws. Returns { sent, from } or { sent:false, reason, detail }.
export async function sendEmail({ to, subject, text, html }, env = process.env) {
  if (!to.length) return { sent: false, reason: 'not set up', detail: 'No recipients are set.' };
  if (env.GMAIL_USER && env.GMAIL_APP_PASSWORD) return sendGmail({ to, subject, text, html }, env);
  if (!env.RESEND_API_KEY) return { sent: false, reason: 'not set up', detail: 'No email account is set up.' };
  let detail = '';
  for (const from of senders(env)) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to, subject, text, html }),
        signal: AbortSignal.timeout(8000)
      });
      if (r.ok) return { sent: true, from };
      const d = await r.json().catch(() => ({}));
      detail = d.message || d.name || `Resend error ${r.status}`;
      console.error('email failed:', r.status, from, detail);
      // An unverified sender domain: try the next sender. Anything else: stop.
      if (!(r.status === 403 && /domain/i.test(detail))) break;
    } catch (e) {
      detail = (e && e.name === 'TimeoutError') ? 'Resend didn’t answer in time.' : 'Couldn’t reach Resend.';
      console.error('email failed:', e && e.name, e && e.message);
      break;
    }
  }
  return { sent: false, reason: 'send failed', detail };
}

export async function notifyNewTask(job, byName, env = process.env) {
  const to = recipients(job, env);
  if (!emailReady(env) || !to.length) return { sent: false, reason: 'not set up' };
  const r = await sendEmail({ to, ...taskEmail(job, byName) }, env);
  return r.sent ? { sent: true } : { sent: false, reason: r.reason };
}
