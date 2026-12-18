'use client';

import { createContext, useContext, useEffect, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { authCallbackUrl } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { opensTopShelfSignIn, TOPSHELF_AUTH_ERROR, TOPSHELF_CHAT_PATH } from '@/lib/topshelf-chat';

export const TopShelfChatContext = createContext<{ embedded: boolean; account: User | null | undefined }>({
  embedded: false, account: undefined,
});
export const useTopShelfChat = () => useContext(TopShelfChatContext);

const PROVIDERS = [['google', 'Google'], ['azure', 'Microsoft']] as const;

export function TopShelfSignIn({ next = TOPSHELF_CHAT_PATH }: { next?: string }) {
  const privateTest = process.env.NEXT_PUBLIC_TOPSHELF_COMMUNITY_QA === '1';
  const [mode, setMode] = useState<'login' | 'signup' | 'email'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [providerLink, setProviderLink] = useState<{ url: string; name: string } | null>(null);
  const [supportsPasskeys, setSupportsPasskeys] = useState(false);

  useEffect(() => {
    setSupportsPasskeys(typeof window.PublicKeyCredential !== 'undefined');
    if (sessionStorage.getItem(TOPSHELF_AUTH_ERROR)) {
      sessionStorage.removeItem(TOPSHELF_AUTH_ERROR);
      setFailed(true);
      setMessage('Sign-in couldn’t finish. Try again from this TopShelf window.');
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setFailed(false);
    setMessage('');
    setProviderLink(null);
    try {
      const address = email.trim().toLowerCase();
      const emailRedirectTo = authCallbackUrl(window.location.origin, next);
      const result = mode === 'login'
        ? await supabase.auth.signInWithPassword({ email: address, password })
        : mode === 'signup'
          ? await supabase.auth.signUp({ email: address, password, options: { emailRedirectTo } })
          : await supabase.auth.signInWithOtp({ email: address, options: { emailRedirectTo } });
      if (result.error) {
        setFailed(true);
        setMessage('OnePeek couldn’t sign you in. Check your details or use an email link.');
      } else if (!result.data.session) {
        setMessage('Open the OnePeek link from your inbox on this Mac. TopShelf will finish signing you in here.');
      }
    } catch {
      setFailed(true);
      setMessage('Couldn’t reach OnePeek. Check your connection and try again.');
    } finally { setBusy(false); }
  }

  async function providerSignIn(provider: typeof PROVIDERS[number][0], name: string) {
    if (!supabase || busy) return;
    setBusy(true);
    setFailed(false);
    setMessage('');
    setProviderLink(null);
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: authCallbackUrl(window.location.origin, next),
          skipBrowserRedirect: true,
          scopes: provider === 'azure' ? 'email openid profile' : undefined,
        },
      });
      if (error || !data.url) throw new Error('Could not start sign-in');
      const authorization = new URL(data.url);
      // The SDK prepared the request without navigating. The browser needs the
      // normal redirect to the provider when we open it ourselves.
      authorization.searchParams.delete('skip_http_redirect');
      setProviderLink({ url: authorization.href, name });
      if (opensTopShelfSignIn(navigator.userAgent)) window.location.assign(authorization.href);
    } catch {
      setFailed(true);
      setMessage(`Couldn’t open ${name} sign-in. Check your connection and try again.`);
    } finally {
      setBusy(false);
    }
  }

  async function passkeySignIn() {
    if (!supabase || busy) return;
    setBusy(true);
    setFailed(false);
    setMessage('');
    setProviderLink(null);
    try {
      const { error } = await supabase.auth.signInWithPasskey();
      if (error) throw error;
    } catch {
      setFailed(true);
      setMessage('No passkey was used. Try again or choose another sign-in option.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="c-card c-topshelf-form" onSubmit={submit}>
      <h1 className="c-h1">{privateTest ? 'Sign in to Community testing' : 'Sign in to OnePeek'}</h1>
      <p className="c-sub">Your OnePeek account is your chat ID.</p>
      {!privateTest && <div className="c-topshelf-providers" role="group" aria-label="Sign-in options">
        {PROVIDERS.map(([provider, name]) => (
          <button key={provider} type="button" className="c-btn ghost sm" disabled={busy || !supabase}
            onClick={() => providerSignIn(provider, name)}>Continue with {name}</button>
        ))}
        {supportsPasskeys && <button type="button" className="c-btn ghost sm" disabled={busy || !supabase}
          onClick={passkeySignIn}>Use a passkey</button>}
      </div>}
      {providerLink && <p className="c-hint" role="status">
        <a className="c-link" href={providerLink.url} rel="noreferrer">Open {providerLink.name} sign-in</a> in your browser. TopShelf will finish here.
      </p>}
      {!privateTest && <div className="c-seg" role="group" aria-label="OnePeek account">
        {([['login', 'Sign in'], ['signup', 'Create account'], ['email', 'Email link']] as const).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={mode === key} onClick={() => { setMode(key); setMessage(''); setProviderLink(null); }} disabled={busy}>{label}</button>
        ))}
      </div>}
      <label className="c-field"><span>Email</span><input className="c-input" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required /></label>
      {mode !== 'email' && <label className="c-field"><span>Password</span><input className="c-input" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} minLength={mode === 'signup' ? 8 : undefined} required /></label>}
      <button className="c-btn block" disabled={busy || !supabase}>{busy ? 'Working…' : mode === 'signup' ? 'Create account' : mode === 'email' ? 'Send sign-in link' : 'Sign in'}</button>
      {message && <p role={failed ? 'alert' : 'status'} className={failed ? 'c-error' : 'c-hint'}>{message}</p>}
      {!supabase && <p className="c-error" role="alert">OnePeek sign-in is unavailable.</p>}
    </form>
  );
}
