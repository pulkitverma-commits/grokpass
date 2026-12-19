'use client';

import { createContext, useContext, useEffect, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { authCallbackUrl } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { opensTopShelfSignIn, TOPSHELF_AUTH_ERROR, TOPSHELF_CHAT_PATH, TOPSHELF_COMMUNITY_RETURN_PATH,
  TOPSHELF_COMMUNITY_SETTINGS_PATH } from '@/lib/topshelf-chat';
import communityStyles from './community/account.module.css';

export const TopShelfChatContext = createContext<{ embedded: boolean; account: User | null | undefined }>({
  embedded: false, account: undefined,
});
export const useTopShelfChat = () => useContext(TopShelfChatContext);

const PROVIDERS = [['google', 'Google', ''], ['azure', 'Microsoft', 'Hotmail, Outlook or Live']] as const;
const COMMUNITY_ACCOUNT_TITLE = 'TopShelf Community account';

export function TopShelfSignIn({ next = TOPSHELF_CHAT_PATH }: { next?: string }) {
  const privateTest = process.env.NEXT_PUBLIC_TOPSHELF_COMMUNITY_QA === '1';
  const community = next === TOPSHELF_COMMUNITY_RETURN_PATH || next === TOPSHELF_COMMUNITY_SETTINGS_PATH;
  const [mode, setMode] = useState<'login' | 'signup' | 'email' | 'code'>(community && !privateTest ? 'code' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [providerLink, setProviderLink] = useState<{ url: string; name: string } | null>(null);
  const [supportsPasskeys, setSupportsPasskeys] = useState(false);
  const [codeAddress, setCodeAddress] = useState('');
  const [code, setCode] = useState('');
  const [resendDelay, setResendDelay] = useState(0);

  useEffect(() => {
    if (resendDelay <= 0) return;
    const timer = setTimeout(() => setResendDelay(delay => delay - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendDelay]);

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
    if (mode === 'code') {
      if (codeAddress) await verifyCode();
      else await sendCode(email);
      return;
    }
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

  async function sendCode(enteredAddress: string) {
    const address = enteredAddress.trim().toLowerCase();
    if (!supabase || busy || resendDelay > 0 || !address) return;
    setBusy(true);
    setFailed(false);
    setProviderLink(null);
    setMessage('');
    try {
      if (community) {
        const response = await fetch('/api/chat/community/code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: address }),
        });
        if (response.status === 429) {
          setFailed(true);
          setMessage('Too many code requests. Wait a minute before trying again.');
          return;
        }
        if (!response.ok) throw new Error('Could not send Community code');
      } else {
        const { error } = await supabase.auth.signInWithOtp({
          email: address,
          options: { emailRedirectTo: authCallbackUrl(window.location.origin, next) },
        });
        if (error) throw error;
      }
      setCodeAddress(address);
      setCode('');
      setResendDelay(60);
      setMessage(`Check ${address} for your Community sign-in code.`);
    } catch {
      setFailed(true);
      setMessage('Couldn’t send a sign-in code. Check the address and try again.');
    } finally { setBusy(false); }
  }

  async function verifyCode() {
    if (!supabase || busy || !codeAddress || !/^\d{6,10}$/.test(code)) return;
    setBusy(true);
    setFailed(false);
    setMessage('');
    try {
      const { data, error } = await supabase.auth.verifyOtp({ email: codeAddress, token: code, type: 'email' });
      if (error || !data.session) throw error ?? new Error('Missing session');
      setCode('');
    } catch {
      setFailed(true);
      setMessage('That code couldn’t be verified. Check the code or request a new one.');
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

  function changeEmail() {
    setCodeAddress(''); setCode(''); setEmail(''); setResendDelay(0); setMessage('');
  }

  if (community && !privateTest) return (
    <section className={communityStyles.window} aria-label="TopShelf Community settings">
      <header className={communityStyles.header}>
        <span className={communityStyles.brand}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/topshelf-community-mark.png" width={24} height={24} alt="" /> TopShelf Settings
        </span>
        <span>Community</span>
      </header>
      <div className={communityStyles.content}>
        <h1>{COMMUNITY_ACCOUNT_TITLE}</h1>
        <p>Sign in to message people and share files on TopShelf.</p>
        <div className={communityStyles.panels}>
          <form className={communityStyles.panel} onSubmit={event => { event.preventDefault(); void sendCode(email); }}>
            <h2>Choose how to sign in</h2>
            <div className={communityStyles.providers} role="group" aria-label="Sign-in options">
              {PROVIDERS.map(([provider, name, detail]) => (
                <button className={communityStyles.provider} key={provider} type="button" disabled={busy || !supabase}
                  onClick={() => providerSignIn(provider, name)}>
                  {provider === 'google' ? <span className={communityStyles.google} aria-hidden="true">G</span> :
                    <span className={communityStyles.microsoft} aria-hidden="true"><i /><i /><i /><i /></span>}
                  <span>Continue with {name}{detail && <small>{detail}</small>}</span><span className={communityStyles.arrow} aria-hidden="true">→</span>
                </button>
              ))}
            </div>
            {providerLink && <a className={communityStyles.link} href={providerLink.url} rel="noreferrer">Open {providerLink.name} sign-in</a>}
            <div className={communityStyles.divider}>or use your email</div>
            <label htmlFor="topshelf-community-email">Email address</label>
            <div className={communityStyles.emailControls}>
              <input id="topshelf-community-email" type="email" autoComplete="email" placeholder="name@example.com"
                maxLength={254} required value={email} onChange={event => setEmail(event.target.value)} />
              <button className={communityStyles.primary} disabled={busy || !supabase || resendDelay > 0}>Send code</button>
            </div>
            <p className={communityStyles.caption}>Use an existing account or create one with this address.</p>
          </form>
          <form className={communityStyles.panel} onSubmit={event => { event.preventDefault(); void verifyCode(); }}>
            <h2>Enter your email code</h2>
            <p className={communityStyles.verificationNote}>{codeAddress ? <>Enter the code sent to <strong>{codeAddress}</strong> to finish signing in.</> : 'Request a code to verify your email address.'}</p>
            <label htmlFor="topshelf-community-code">One-time email code</label>
            <input id="topshelf-community-code" className={communityStyles.code} inputMode="numeric" autoComplete="one-time-code"
              placeholder="00000000" pattern="[0-9]{6,10}" value={code} disabled={!codeAddress || busy}
              onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 10))} />
            <button className={`${communityStyles.primary} ${communityStyles.verify}`} disabled={busy || !supabase || !codeAddress || code.length < 6}>
              Verify email
            </button>
            <div className={communityStyles.links}>
              <button className={communityStyles.link} type="button" onClick={changeEmail} disabled={busy || !codeAddress}>Use a different email</button>
              <button className={communityStyles.link} type="button" onClick={() => sendCode(codeAddress)} disabled={busy || !codeAddress || resendDelay > 0}>
                {resendDelay > 0 ? `Resend in ${resendDelay}s` : 'Resend code'}
              </button>
            </div>
            <div className={communityStyles.mail}>
              <small>TopShelf Community email</small>
              <strong>Your TopShelf Community sign-in code</strong>
              <small>Use the code only in TopShelf.</small>
            </div>
          </form>
        </div>
        {message && <p role={failed ? 'alert' : 'status'} className={failed ? communityStyles.error : communityStyles.feedback}>{message}</p>}
        {!supabase && <p role="alert" className={communityStyles.error}>TopShelf Community sign-in is unavailable.</p>}
        <p className={communityStyles.footer}>Google and Microsoft open their official sign-in pages in your browser.</p>
      </div>
    </section>
  );

  return (
    <form className={`c-card c-topshelf-form${community ? ' c-community-account-form' : ''}`} onSubmit={submit}>
      <h1 className="c-h1">{community ? COMMUNITY_ACCOUNT_TITLE : 'Sign in to OnePeek'}</h1>
      <p className="c-sub">{community ? 'Sign in to message people and share files on TopShelf.' : 'Your OnePeek account is your chat ID.'}</p>
      {!privateTest && !codeAddress && <div className="c-topshelf-providers" role="group" aria-label="Sign-in options">
        {PROVIDERS.map(([provider, name, detail]) => (
          <button key={provider} type="button" className="c-btn ghost sm c-provider-choice" disabled={busy || !supabase}
            onClick={() => providerSignIn(provider, name)}>
            <span>Continue with {name}</span>
            {detail && <small>{detail}</small>}
          </button>
        ))}
        {!community && supportsPasskeys && <button type="button" className="c-btn ghost sm" disabled={busy || !supabase}
          onClick={passkeySignIn}>Use a passkey</button>}
      </div>}
      {providerLink && <p className="c-hint" role="status">
        <a className="c-link" href={providerLink.url} rel="noreferrer">Open {providerLink.name} sign-in</a> in your browser.
        {opensTopShelfSignIn(navigator.userAgent) && ' TopShelf will finish here.'}
      </p>}
      {!privateTest && !community && !codeAddress && <div className="c-seg" role="group" aria-label="OnePeek account">
        {([['login', 'Sign in'], ['code', 'Email code'], ['signup', 'Create with password'], ['email', 'Email link']] as const).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={mode === key} onClick={() => {
            setMode(key); setMessage(''); setProviderLink(null); setCode(''); setCodeAddress('');
          }} disabled={busy}>{label}</button>
        ))}
      </div>}
      {mode === 'code' && codeAddress ? (
        <>
          <h2 className="c-account-step">Enter your email code</h2>
          <p className="c-hint">Enter the code sent to <strong>{codeAddress}</strong>.</p>
          <label className="c-field"><span>One-time email code</span><input className="c-input" type="text" inputMode="numeric"
            autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 10))}
            pattern="[0-9]{6,10}" required /></label>
          <button className="c-btn block" disabled={busy || !supabase || code.length < 6}>
            {busy ? 'Checking…' : 'Verify email'}
          </button>
          <div className="c-topshelf-providers">
            <button className="c-btn ghost sm" type="button" disabled={busy} onClick={changeEmail}>Use a different email</button>
            <button className="c-btn ghost sm" type="button" disabled={busy || resendDelay > 0}
              onClick={() => sendCode(codeAddress)}>{resendDelay > 0 ? `Resend in ${resendDelay}s` : 'Resend code'}</button>
          </div>
        </>
      ) : (
        <>
          {community && mode === 'code' && <h2 className="c-account-step">Sign in with an email code</h2>}
          <label className="c-field"><span>Email</span><input className="c-input" type="email" autoComplete="email" placeholder={community ? 'name@example.com' : undefined} maxLength={254} value={email} onChange={e => setEmail(e.target.value)} required /></label>
          {(mode === 'login' || mode === 'signup') && <label className="c-field"><span>Password</span><input className="c-input" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} minLength={mode === 'signup' ? 8 : undefined} required /></label>}
          {mode === 'code' && <p className="c-hint">Use an existing account or create one with this address.</p>}
          <button className="c-btn block" disabled={busy || !supabase || (mode === 'code' && resendDelay > 0)}>
            {busy ? 'Working…' : mode === 'signup' ? 'Create account' : mode === 'email' ? 'Send sign-in link' : mode === 'code' ? (resendDelay > 0 ? `Send code in ${resendDelay}s` : 'Send code') : 'Sign in'}
          </button>
        </>
      )}
      {message && <p role={failed ? 'alert' : 'status'} className={failed ? 'c-error' : 'c-hint'}>{message}</p>}
      {!supabase && <p className="c-error" role="alert">{community ? 'TopShelf Community' : 'OnePeek'} sign-in is unavailable.</p>}
    </form>
  );
}
