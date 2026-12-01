'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { safeNextPath } from '@/lib/auth';

function loginWithError(next: string, message: string) {
  const url = new URL('/login', window.location.origin);
  url.searchParams.set('next', next);
  url.searchParams.set('auth_error', message);
  return `${url.pathname}${url.search}`;
}

export default function AuthCallbackPage() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;

    async function finish() {
      const params = new URLSearchParams(window.location.search);
      const next = safeNextPath(params.get('next'));
      let errorMessage = params.get('error_description') || params.get('error') || '';

      if (!supabase) {
        errorMessage = 'Login is not configured yet.';
      } else if (!errorMessage) {
        try {
          const code = params.get('code');
          const tokenHash = params.get('token_hash');
          if (code) {
            const { error } = await supabase.auth.exchangeCodeForSession(code);
            errorMessage = error?.message || '';
          } else if (tokenHash) {
            const type = params.get('type') === 'recovery' ? 'recovery' : 'email';
            const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
            errorMessage = error?.message || '';
          } else {
            const { data, error } = await supabase.auth.getSession();
            errorMessage = error?.message || (!data.session ? 'The sign-in link is missing or has expired.' : '');
          }
        } catch {
          errorMessage = 'We couldn’t complete sign-in. Request a new link and try again.';
        }
      }

      if (cancelled) return;
      if (errorMessage) router.replace(loginWithError(next, errorMessage));
      else router.replace(next);
    }

    void finish();
    return () => { cancelled = true; };
  }, [router]);

  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <p>Finishing your secure sign-in…</p>
    </main>
  );
}
