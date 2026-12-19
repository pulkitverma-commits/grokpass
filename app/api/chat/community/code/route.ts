import { clientIp, fail, json, rateOk, readJson } from '@/lib/appapi';
import { emailConfigured, layout, sendEmail } from '@/lib/email';
import { adminClient, sha256Hex } from '@/lib/server';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return fail('invalid_origin', 403);

  const body = await readJson<{ email?: unknown }>(req, 2048);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('invalid_email', 400);

  const admin = adminClient();
  if (!admin || !emailConfigured()) return fail('code_unavailable', 503);

  try {
    const address = await sha256Hex(email);
    const ip = await sha256Hex(clientIp(req));
    if (!(await rateOk(admin, `community-code-ip:${ip}`, 12, 3600)) ||
        !(await rateOk(admin, `community-code-minute:${address}`, 1, 60)) ||
        !(await rateOk(admin, `community-code-hour:${address}`, 5, 3600))) return fail('rate_limited', 429);

    const authUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const authKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!authUrl || !authKey) return fail('code_unavailable', 503);
    const settingsResponse = await fetch(new URL('/auth/v1/settings', authUrl), {
      headers: { apikey: authKey }, cache: 'no-store',
    });
    if (!settingsResponse.ok) return fail('code_unavailable', 503);
    const settings = await settingsResponse.json();
    if (settings.external?.email !== true || settings.disable_signup !== false) return fail('code_unavailable', 503);

    // Supabase issues and verifies the OTP and enforces its expiry. OnePeek only delivers it.
    const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    const code = data?.properties?.email_otp;
    if (error || !code || !/^\d{6,10}$/.test(code)) {
      console.warn('Community email code: Supabase did not issue a supported code');
      return fail('code_unavailable', 503);
    }

    const title = 'Your TopShelf Community sign-in code';
    const instructions = 'Enter this one-time code in TopShelf Community to verify your email address.';
    const ignore = 'If you didn’t request a code, you can ignore this email.';
    const delivery = await sendEmail({
      to: email,
      subject: title,
      text: `${instructions}\n\n${code}\n\n${ignore}`,
      html: layout({
        title,
        body: `<p>${instructions}</p><p style="padding:14px 18px;background:#f4f5f6;border-radius:12px;font:700 30px monospace;letter-spacing:.16em">${code}</p><p>${ignore}</p>`,
        foot: 'TopShelf Community · Powered by OnePeek',
      }),
    });
    if (!delivery.ok) {
      console.warn('Community email code: transactional mail delivery failed');
      return fail('code_unavailable', 503);
    }
    return json({ ok: true });
  } catch {
    console.warn('Community email code: request failed');
    return fail('code_unavailable', 503);
  }
}
