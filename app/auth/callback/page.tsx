'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { safeNextPath } from '@/lib/auth';
import { isTopShelfAgent, topShelfAuthLink, TOPSHELF_AUTH_ERROR, TOPSHELF_CHAT_PATH, TOPSHELF_COMMUNITY_RETURN_PATH, TOPSHELF_COMMUNITY_SETTINGS_PATH, TOPSHELF_PENDING_INVITE } from '@/lib/topshelf-chat';

function loginWithError(next: string, message: string) {
  const url = new URL('/login', window.location.origin);
  url.searchParams.set('next', next);
  url.searchParams.set('auth_error', message);
  return `${url.pathname}${url.search}`;
}

export default function AuthCallbackPage() {
  const router = useRouter();
  const originalQuery = useRef<URLSearchParams | null>(null);
  const exchange = useRef<ReturnType<NonNullable<typeof supabase>['auth']['exchangeCodeForSession']> | null>(null);
  const [returnToTopShelf, setReturnToTopShelf] = useState<{ link: string; community: boolean } | null>();

  useEffect(() => {
    // Keep the return button available if the browser blocks an automatic app launch.
    if (returnToTopShelf) window.open(returnToTopShelf.link, '_blank', 'noopener,noreferrer');
  }, [returnToTopShelf]);

  useEffect(() => {
    let cancelled = false;

    async function finish() {
      const params = originalQuery.current ??= new URLSearchParams(window.location.search);
      const next = safeNextPath(params.get('next'));
      const community = next === TOPSHELF_COMMUNITY_RETURN_PATH;
      const topShelf = next === TOPSHELF_CHAT_PATH || community;
      const code = params.get('code');
      let errorMessage = params.get('error_description') || params.get('error') || '';

      if (topShelf && !isTopShelfAgent(navigator.userAgent)) {
        window.history.replaceState(window.history.state, '', '/auth/callback');
        const link = errorMessage ? null : topShelfAuthLink(code, next);
        setReturnToTopShelf(link ? { link, community } : null);
        return;
      }

      if (topShelf) window.history.replaceState(window.history.state, '', '/auth/callback');
      if (!supabase) {
        errorMessage = 'Login is not configured yet.';
      } else if (!errorMessage) {
        try {
          const tokenHash = params.get('token_hash');
          if (code) {
            const { error } = await (exchange.current ??= supabase.auth.exchangeCodeForSession(code));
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
        if (errorMessage) sessionStorage.setItem(TOPSHELF_AUTH_ERROR, '1');
        window.location.replace(community ? TOPSHELF_COMMUNITY_SETTINGS_PATH :
          sessionStorage.getItem(TOPSHELF_PENDING_INVITE) ? '/chat/join' : '/chat/topshelf');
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
          <h1>{returnToTopShelf.community ? 'Finish signing in to TopShelf Community' : 'Finish signing in to Chat Securely'}</h1>
          <p>If TopShelf didn’t open automatically, return to the app to finish signing in.</p>
          <a href={returnToTopShelf.link}>Return to TopShelf</a>
        </div>
      ) : <p>Sign-in couldn’t finish. Return to TopShelf and try again.</p>}
    </main>
  );
}
