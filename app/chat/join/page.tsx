'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Icon from '../../components/Icon';
import { ChatError, parseInviteFragment, peekInvite, redeemInvite, type RoomKind } from '@/lib/chat/client';
import { KIND_NAME, friendlyError } from '../format';
import { TopShelfSignIn, useTopShelfChat } from '../TopShelfChat';
import { TOPSHELF_PENDING_INVITE } from '@/lib/topshelf-chat';
import { getTopShelfProfile } from '@/lib/topshelf-profile';

// The invite token arrives in the #fragment, which browsers never send to a server, followed (in
// links made since F2-7) by `.1<owner pin>`; links with the token alone still work. The whole
// fragment is handed to the client, which sends only the token. It is read once, then removed from
// the address bar and history.
export default function JoinPage() {
  const router = useRouter();
  const { embedded, account } = useTopShelfChat();
  const accountId = account?.id;
  const [invite, setInvite] = useState<{ token: string } | null>();
  const token = invite?.token;
  const [info, setInfo] = useState<{ needs_code: boolean; kind: RoomKind } | null | undefined>(undefined);
  const [nick, setNick] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    function captureInvite() {
      const fragment = window.location.hash.slice(1);
      if (fragment) {
        history.replaceState(history.state, '', '/chat/join');
        setInfo(undefined);
        setCode('');
        setErr('');
        if (embedded) {
          if (parseInviteFragment(fragment)) sessionStorage.setItem(TOPSHELF_PENDING_INVITE, fragment);
          else sessionStorage.removeItem(TOPSHELF_PENDING_INVITE);
        }
      }
      const saved = embedded ? sessionStorage.getItem(TOPSHELF_PENDING_INVITE) : null;
      const candidate = fragment || saved;
      if (candidate) setInvite(parseInviteFragment(candidate) ? { token: candidate } : null);
      else setInvite(current => current ?? null);
    }
    captureInvite();
    window.addEventListener('hashchange', captureInvite);
    return () => window.removeEventListener('hashchange', captureInvite);
  }, [embedded]);

  useEffect(() => {
    if (!invite || (embedded && !accountId)) return;
    let active = true;
    setInfo(undefined);
    peekInvite(invite.token, embedded).then(value => { if (active) setInfo(value); })
      .catch(() => { if (active) setInfo(null); });
    return () => { active = false; };
  }, [invite, embedded, accountId]);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setErr(''); setBusy(true);
    try {
      const displayName = embedded && accountId ? (await getTopShelfProfile(accountId))?.username ?? '' : nick;
      const room = await redeemInvite(token, displayName, info?.needs_code ? code : undefined, embedded);
      if (embedded) sessionStorage.removeItem(TOPSHELF_PENDING_INVITE);
      router.replace(`/chat/r/${room}`);
    } catch (e) {
      setErr(friendlyError(e instanceof ChatError ? e.code : ''));
      setBusy(false);
    }
  }

  if (invite === null || info === null) return (
    <div className="c-card c-empty">
      <Icon name="ban" size={30} />
      <p>This invite isn’t valid any more. It may have expired, been used, or been revoked.</p>
    </div>
  );
  if (embedded && account === null) return <TopShelfSignIn />;
  if (info === undefined) return <p className="c-empty">Checking invite…</p>;

  return (
    <form className="c-card" style={{ padding: 22 }} onSubmit={join}>
      <span className="c-pill secure"><Icon name="lock" size={12} />End-to-end encrypted</span>
      <h1 className="c-h1" style={{ marginTop: 12 }}>Join {KIND_NAME[info.kind]}</h1>
      <p className="c-sub">{embedded ? 'Join with your OnePeek account. Keys are created on this Mac.' : 'No account needed. Keys are created on this device.'}</p>
      {info.needs_code && (
        <label className="c-field"><span>Access code</span>
          <input className="c-input" value={code} onChange={e => setCode(e.target.value)} required autoComplete="off" autoFocus />
        </label>
      )}
      {!embedded && <label className="c-field"><span>Your name in this chat</span>
        <input className="c-input" value={nick} onChange={e => setNick(e.target.value)} maxLength={40} placeholder="Optional" autoComplete="off" autoFocus={!info.needs_code} />
        <p className="c-hint">Sent encrypted to the other members only.</p>
      </label>}
      <button className="c-btn block" disabled={busy}>{busy ? 'Joining…' : 'Join chat'}</button>
      {err && <p className="c-error">{err}</p>}
    </form>
  );
}
