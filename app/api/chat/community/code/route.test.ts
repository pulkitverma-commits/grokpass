import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { limiter, generateLink, deliver } = vi.hoisted(() => ({
  limiter: vi.fn(), generateLink: vi.fn(), deliver: vi.fn(),
}));

vi.mock('@/lib/server', async (original) => ({
  ...(await original<typeof import('@/lib/server')>()),
  adminClient: () => ({ rpc: limiter, auth: { admin: { generateLink } } }),
}));
vi.mock('@/lib/email', async (original) => ({
  ...(await original<typeof import('@/lib/email')>()),
  emailConfigured: () => true,
  sendEmail: deliver,
}));

import { POST } from './route';

function send(origin = 'https://onepeek.io') {
  return POST(new Request('https://onepeek.io/api/chat/community/code', {
    method: 'POST', headers: { origin }, body: JSON.stringify({ email: ' Member@Example.test ' }),
  }));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'public-key-fixture');
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ external: { email: true }, disable_signup: false })));
  limiter.mockResolvedValue({ data: true, error: null });
  generateLink.mockResolvedValue({ data: { properties: { email_otp: '098146', action_link: 'private-link-fixture' } } });
  deliver.mockResolvedValue({ ok: true });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('TopShelf Community one-time email code', () => {
  it('sends the Supabase code in branded mail and returns no verification material', async () => {
    const response = await send();
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ ok: true });
    expect(generateLink).toHaveBeenCalledWith({ type: 'magiclink', email: 'member@example.test' });
    const [mail] = deliver.mock.calls[0];
    expect(mail).toMatchObject({ to: 'member@example.test', subject: 'Your TopShelf Community sign-in code' });
    expect(mail.text).toContain('098146');
    expect(mail.html).not.toContain('private-link-fixture');
  });

  it('rejects requests from other origins and requests over the send limit', async () => {
    expect((await send('https://other.example')).status).toBe(403);
    limiter.mockResolvedValue({ data: false, error: null });
    expect((await send()).status).toBe(429);
    expect(generateLink).not.toHaveBeenCalled();
    expect(deliver).not.toHaveBeenCalled();
  });

  it('preserves disabled email signup on the Supabase project', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ external: { email: true }, disable_signup: true }));
    expect((await send()).status).toBe(503);
    expect(generateLink).not.toHaveBeenCalled();
  });
});
