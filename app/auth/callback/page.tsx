'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { safeNextPath } from '@/lib/auth';
import { isTopShelfAgent, TOPSHELF_CHAT_PATH, TOPSHELF_PENDING_INVITE } from '@/lib/topshelf-chat';

function loginWithError(next: string, message: string) {
  const url = new URL('/login', window.location.origin);
  url.searchParams.set('next', next);
  url.searchParams.set('auth_error', message);
  return `${url.pathname}${url.search}`;
}

export default function AuthCallbackPage() {
  const router = useRouter();
  const originalQuery = useRef<URLSearchParams | null>(null);
  const [returnToTopShelf, setReturnToTopShelf] = useState<string | null>();

  useEffect(() => {
    let cancelled = false;

    async function finish() {
      const params = originalQuery.current ??= new URLSearchParams(window.location.search);
      const next = safeNextPath(params.get('next'));
      const topShelf = next === TOPSHELF_CHAT_PATH;
      const code = params.get('code');
      let errorMessage = params.get('error_description') || params.get('error') || '';

      if (topShelf && !isTopShelfAgent(navigator.userAgent)) {
        window.history.replaceState(window.history.state, '', '/auth/callback');
        setReturnToTopShelf(!errorMessage && code && /^[A-Za-z0-9_-]{16,128}$/.test(code) ? `topshelf://chat/confirm#${code}` : null);
        return;
      }

      if (!supabase) {
        errorMessage = 'Login is not configured yet.';
      } else if (!errorMessage) {
        try {
          const tokenHash = params.get('token_hash');
          if (code) {
            const { error } = await supabase.auth.exchangeCodeForSession(code);
            errorMessage = error?.message || '';
          } else if (tokenHash && !topShelf) {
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
      if (topShelf) {
        if (errorMessage) sessionStorage.setItem('onepeek:topshelf-auth-error', '1');
        router.replace(sessionStorage.getItem(TOPSHELF_PENDING_INVITE) ? '/chat/join' : '/chat');
        return;
      }
      if (errorMessage) router.replace(loginWithError(next, errorMessage));
      else router.replace(next);
    }

    void finish();
    return () => { cancelled = true; };
  }, [router]);

  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      {returnToTopShelf === undefined ? <p>Finishing your secure sign-in…</p> : returnToTopShelf ? (
        <div style={{ textAlign: 'center' }}>
          <h1>Finish signing in to Chat Securely</h1>
          <p>Return to the same Mac app where you requested this link.</p>
          <a href={returnToTopShelf}>Return to TopShelf</a>
        </div>
      ) : <p>This link couldn’t finish signing you in. Go back to TopShelf and request a fresh email.</p>}
    </main>
  );
}
