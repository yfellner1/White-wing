import { authed, noStore } from './_lib.js';
import { recipients, taskEmail, sendEmail, emailReady, pushTopics, pushMessage, sendPush } from './_notify.js';

// "Send a test" in the Notifications box on the Summary tab: sends a sample new-task
// phone notification (ntfy) and/or email for each assignee, and reports what happened.
export default async function handler(req, res) {
  noStore(res);
  if (!authed(req)) return res.status(401).json({ error: 'Sign in again.' });
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  const day = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const results = [];
  for (const assignee of ['Yosef Yaakov', 'Reliable OS']) {
    const job = { type: 'task', nextAction: 'Test · Kosher Castle', customer: 'Kosher Castle', nextDue: day,
      task: { kind: 'order', assignee, details: 'This is a test. No task was created.', shipping: '',
        items: [{ name: 'Sample item', qty: 2, price: 10 }] } };
    const topics = pushTopics(job), to = recipients(job);
    const parts = [];
    if (topics.length) {
      const p = await sendPush(topics, pushMessage(job));
      parts.push(p.every(x => x.sent) ? 'phone notification sent' : 'phone notification failed');
    }
    if (emailReady() && to.length) {
      const m = taskEmail(job, 'Test');
      const r = await sendEmail({ to, ...m, subject: '[Test] ' + m.subject });
      parts.push(r.sent ? `email sent to ${to.join(', ')}` : `email not sent (${r.detail})`);
    }
    results.push(`${assignee}: ${parts.length ? parts.join(', ') : 'nothing set up'}`);
  }
  const ok = results.every(x => !/failed|not sent|nothing set up/.test(x));
  return res.status(ok ? 200 : 502).json(ok ? { ok, message: results.join('. ') + '.' } : { error: results.join('. ') + '.' });
}
