'use client';

import { createContext, useContext, useEffect, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { authCallbackUrl } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { TOPSHELF_CHAT_PATH } from '@/lib/topshelf-chat';

export const TopShelfChatContext = createContext<{ embedded: boolean; account: User | null | undefined }>({
  embedded: false, account: undefined,
});
export const useTopShelfChat = () => useContext(TopShelfChatContext);

export function TopShelfSignIn() {
  const [mode, setMode] = useState<'login' | 'signup' | 'email'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem('onepeek:topshelf-auth-error')) {
      sessionStorage.removeItem('onepeek:topshelf-auth-error');
      setFailed(true);
      setMessage('This sign-in link couldn’t be completed. Request a fresh email link here.');
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setFailed(false);
    setMessage('');
    try {
      const address = email.trim().toLowerCase();
      const emailRedirectTo = authCallbackUrl(window.location.origin, TOPSHELF_CHAT_PATH);
      const result = mode === 'login'
        ? await supabase.auth.signInWithPassword({ email: address, password })
        : mode === 'signup'
          ? await supabase.auth.signUp({ email: address, password, options: { emailRedirectTo } })
          : await supabase.auth.signInWithOtp({ email: address, options: { emailRedirectTo, shouldCreateUser: false } });
      if (result.error) {
        setFailed(true);
        setMessage('OnePeek couldn’t sign you in. Check your details or use an email link.');
      } else if (!result.data.session) {
        setMessage('Check your inbox. Open the OnePeek link and choose Return to TopShelf.');
      }
    } catch {
      setFailed(true);
      setMessage('Couldn’t reach OnePeek. Check your connection and try again.');
    } finally { setBusy(false); }
  }

  return (
    <form className="c-card c-topshelf-form" onSubmit={submit}>
      <h1 className="c-h1">Sign in to Chat Securely</h1>
      <p className="c-sub">Your OnePeek account is your chat ID.</p>
      <div className="c-seg" role="group" aria-label="OnePeek account">
        {([['login', 'Sign in'], ['signup', 'Create account'], ['email', 'Email link']] as const).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={mode === key} onClick={() => { setMode(key); setMessage(''); }} disabled={busy}>{label}</button>
        ))}
      </div>
      <label className="c-field"><span>Email</span><input className="c-input" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required /></label>
      {mode !== 'email' && <label className="c-field"><span>Password</span><input className="c-input" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} minLength={mode === 'signup' ? 8 : undefined} required /></label>}
      <button className="c-btn block" disabled={busy || !supabase}>{busy ? 'Working…' : mode === 'signup' ? 'Create account' : mode === 'email' ? 'Send sign-in link' : 'Sign in'}</button>
      {message && <p role={failed ? 'alert' : 'status'} className={failed ? 'c-error' : 'c-hint'}>{message}</p>}
      {!supabase && <p className="c-error" role="alert">OnePeek sign-in is unavailable.</p>}
    </form>
  );
}
