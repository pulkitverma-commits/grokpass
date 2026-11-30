// Transactional email via Mandrill (MANDRILL_API_KEY). Resend (RESEND_API_KEY) works as an alternative.
import { escapeHtml } from './server';

type Mail = { to: string; subject: string; html: string; text: string };

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://onepeek.io').replace(/\/$/, '');
const FROM = process.env.EMAIL_FROM || 'OnePeek <secret@onepeek.io>';
const LOGO = `${SITE}/email-logo.png`;

export function emailConfigured() {
  return !!(process.env.RESEND_API_KEY || process.env.MANDRILL_API_KEY);
}

export async function sendEmail(m: Mail): Promise<{ ok: boolean; error?: string }> {
  const mandrill = process.env.MANDRILL_API_KEY;
  if (mandrill) {
    const match = /^(.*?)\s*<([^>]+)>$/.exec(FROM);
    const res = await fetch('https://mandrillapp.com/api/1.0/messages/send.json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: mandrill,
        message: {
          from_email: match ? match[2] : FROM, from_name: match ? match[1] : 'OnePeek',
          to: [{ email: m.to, type: 'to' }], subject: m.subject, html: m.html, text: m.text,
          // Never let the email service rewrite links: a secret link carries its key after the #.
          track_opens: false, track_clicks: false, url_strip_qs: false, view_content_link: false,
        },
      }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    if (!res || !res.ok || (Array.isArray(data) && data[0]?.status === 'rejected')) return { ok: false, error: 'mandrill' };
    return { ok: true };
  }
  const resend = process.env.RESEND_API_KEY;
  if (resend) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resend}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [m.to], subject: m.subject, html: m.html, text: m.text }),
    }).catch(() => null);
    if (!res || !res.ok) return { ok: false, error: `resend_${res?.status ?? 'network'}` };
    return { ok: true };
  }
  return { ok: false, error: 'not_configured' };
}

/** Shared transactional email layout. `body` is trusted HTML built by us; escape user text before passing it. */
export function layout(opts: { title: string; body: string; button?: { label: string; href: string }; foot?: string }) {
  const btn = opts.button
    ? `<p style="margin:28px 0 4px;"><a href="${escapeHtml(opts.button.href)}" style="display:inline-block;background:#C8F135;color:#0A0C0F;padding:14px 22px;border-radius:12px;text-decoration:none;font-weight:700;font-size:15px;line-height:20px;">${escapeHtml(opts.button.label)}</a></p>`
    : '';
  const foot = opts.foot || 'You get this message from OnePeek · encrypted in your browser. We never see what’s inside a secret.';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(opts.title)} · OnePeek</title></head>
  <body style="margin:0;padding:0;background:#f4f6f9;color:#15120f;font-family:Arial,Helvetica,sans-serif;-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(opts.title)} · OnePeek</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background:#f4f6f9;">
      <tr><td align="center" style="padding:28px 12px 36px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:620px;">
          <tr><td style="overflow:hidden;border:1px solid #dfe4eb;border-radius:20px;background:#fff;box-shadow:0 12px 34px rgba(21,18,15,.08);">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;">
              <tr><td style="padding:26px 32px 22px;background:#0a0c0f;border-bottom:4px solid #c8f135;">
                <img src="${LOGO}" alt="OnePeek" width="142" height="38" style="display:block;width:142px;height:auto;border:0;outline:none;text-decoration:none;">
                <p style="margin:16px 0 0;color:#a3abb6;font-size:11px;line-height:16px;letter-spacing:1.6px;text-transform:uppercase;">Private handoffs, made simple</p>
              </td></tr>
              <tr><td style="padding:38px 36px 34px;">
                <h1 style="margin:0 0 16px;color:#15120f;font-size:28px;line-height:34px;letter-spacing:-.5px;font-weight:700;">${escapeHtml(opts.title)}</h1>
                ${opts.body}
                ${btn}
              </td></tr>
              <tr><td style="padding:18px 36px;background:#f4f5f6;border-top:1px solid #e3e6ea;">
                <p style="margin:0;color:#4c4945;font-size:12px;line-height:18px;">OnePeek · zero-knowledge secret sharing</p>
                <p style="margin:6px 0 0;font-size:12px;line-height:18px;"><a href="${SITE}/privacy" style="color:#4c4945;text-decoration:underline;">Privacy</a><span style="color:#a3abb6;"> · </span><a href="${SITE}/terms" style="color:#4c4945;text-decoration:underline;">Terms</a></p>
              </td></tr>
            </table>
          </td></tr>
          <tr><td align="center" style="padding:16px 18px 0;color:#6e7784;font-size:12px;line-height:18px;">${escapeHtml(foot)}</td></tr>
        </table>
      </td></tr>
    </table>
  </body></html>`;
}
