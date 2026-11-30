import { authed, noStore } from './_lib.js';
import { recipients, taskEmail, sendEmail, emailReady } from './_notify.js';

// "Send a test email" on the Weekly summary page: sends a sample new-task email
// to the Yosef Yaakov list and to the Reliable OS list, and reports what happened.
export default async function handler(req, res) {
  noStore(res);
  if (!authed(req)) return res.status(401).json({ error: 'Sign in again.' });
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  if (!emailReady()) return res.status(503).json({ error: 'Task emails aren’t set up yet. Ask Reliable OS to add the Gmail account.' });
  const day = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const results = [];
  for (const assignee of ['Yosef Yaakov', 'Reliable OS']) {
    const job = { type: 'task', nextAction: 'Test email · Kosher Castle', customer: 'Kosher Castle', nextDue: day,
      task: { kind: 'order', assignee, details: 'This is a test. No task was created.', shipping: '',
        items: [{ name: 'Sample item', qty: 2, price: 10 }] } };
    const to = recipients(job);
    if (!to.length) { results.push(`${assignee}: no email address set`); continue; }
    const m = taskEmail(job, 'Test');
    const r = await sendEmail({ to, ...m, subject: '[Test] ' + m.subject });
    results.push(r.sent ? `${assignee}: sent to ${to.join(', ')}` : `${assignee}: not sent (${r.detail})`);
  }
  const ok = results.every(x => /: sent to/.test(x));
  return res.status(ok ? 200 : 502).json(ok ? { ok, message: results.join('. ') + '.' } : { error: results.join('. ') + '.' });
}
