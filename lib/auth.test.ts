import { describe, expect, it } from 'vitest';
import { authCallbackUrl, safeNextPath } from './auth';

describe('browser auth redirects', () => {
  it('allows only same-origin path destinations', () => {
    expect(safeNextPath('/pricing')).toBe('/pricing');
    expect(safeNextPath('/chat/new')).toBe('/chat/new');
    expect(safeNextPath('https://attacker.example')).toBe('/dashboard');
    expect(safeNextPath('//attacker.example')).toBe('/dashboard');
    expect(safeNextPath('/pricing?plan=pro')).toBe('/dashboard');
  });

  it('builds a callback URL with a safe post-login destination', () => {
    expect(authCallbackUrl('https://onepeek.io', '/pricing')).toBe('https://onepeek.io/auth/callback?next=%2Fpricing');
    expect(authCallbackUrl('https://onepeek.io', 'https://attacker.example')).toBe('https://onepeek.io/auth/callback?next=%2Fdashboard');
  });
});
