'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { acceptCommunityRoom, createCommunityRoom, keystore } from '@/lib/chat/client';
import { accountUser, supabase } from '@/lib/supabase';
import { profilePhoto } from '@/lib/topshelf-profile';
import { TOPSHELF_COMMUNITY_RETURN_PATH, TOPSHELF_COMMUNITY_SETTINGS_PATH } from '@/lib/topshelf-chat';
import { communityPeople, communityProfile, communityRooms, declineCommunityRoom, saveCommunityProfile,
  type CommunityPerson, type CommunityProfile, type CommunityRoom } from '@/lib/topshelf-community';
import ConversationPane from '../ConversationPane';
import { TopShelfSignIn, useTopShelfChat } from '../TopShelfChat';
import styles from './community.module.css';

const newProfile: CommunityProfile = { username: '', display_name: '', photo: null, find_by_email: false };

export default function CommunityPage() {
  const search = useSearchParams();
  const settings = usePathname() === TOPSHELF_COMMUNITY_SETTINGS_PATH || search.get('settings') === '1';
  const { embedded } = useTopShelfChat();
  const [account, setAccount] = useState<string | null>();
  useEffect(() => {
    if (!supabase) { setAccount(null); return; }
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setAccount(accountUser(session)?.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  if (account === undefined) return <p className="c-empty">Checking your TopShelf Community account…</p>;
  if (account === null) {
    if (settings || !embedded) return <TopShelfSignIn next={embedded ? TOPSHELF_COMMUNITY_RETURN_PATH : TOPSHELF_COMMUNITY_SETTINGS_PATH} />;
    return <p className="c-empty">Sign in to your TopShelf Community account in Settings › Community.</p>;
  }
  return <CommunityAccount key={account} settings={settings} embedded={embedded} />;
}

function CommunityAccount({ settings, embedded }: { settings: boolean; embedded: boolean }) {
  const [profile, setProfile] = useState<CommunityProfile | null>();
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    communityProfile().then(value => { if (alive) setProfile(value); })
      .catch(() => { if (alive) setError('Your Community profile couldn’t load.'); });
    return () => { alive = false; };
  }, []);
  if (error) return <p role="alert" className="c-error">{error}</p>;
  if (profile === undefined) return <p className="c-empty">Loading your Community profile…</p>;
  if (settings) return <CommunityProfileForm profile={profile} onSaved={setProfile} />;
  if (!profile) return (
    <div className="c-empty">
      <p>Create a username and display name in Community Settings.</p>
      {!embedded && <Link className="c-btn" href={TOPSHELF_COMMUNITY_SETTINGS_PATH}>Community Settings</Link>}
    </div>
  );
  return <CommunityDirectory profile={profile} />;
}

function CommunityProfileForm({ profile, onSaved }: { profile: CommunityProfile | null; onSaved: (value: CommunityProfile) => void }) {
  const [draft, setDraft] = useState(profile ?? newProfile);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      const updated = { ...draft, username: draft.username.trim().toLowerCase(), display_name: draft.display_name.trim() };
      await saveCommunityProfile(updated);
      onSaved(updated);
      setNotice('Profile saved.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Profile couldn’t be saved.'); }
    finally { setBusy(false); }
  }

  return (
    <form className={styles.profile} onSubmit={save}>
      <h1 className="c-h1">Community profile</h1>
      <label className="c-field">Username<input className="c-input" required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]{3,24}"
        value={draft.username} onChange={event => setDraft({ ...draft, username: event.target.value })} /></label>
      <label className="c-field">Display name<input className="c-input" required maxLength={60}
        value={draft.display_name} onChange={event => setDraft({ ...draft, display_name: event.target.value })} /></label>
      <label className="c-field">Profile photo<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
        onChange={async event => {
          const file = event.target.files?.[0];
          if (!file) return;
          setBusy(true);
          try {
            const photo = await profilePhoto(file);
            setDraft(current => ({ ...current, photo }));
            setNotice('');
          } catch { setNotice('Choose a smaller JPEG, PNG, or WebP image.'); }
          finally { setBusy(false); }
        }} /></label>
      {draft.photo && <button type="button" className="c-btn ghost" disabled={busy}
        onClick={() => setDraft({ ...draft, photo: null })}>Remove photo</button>}
      <label><input type="checkbox" checked={draft.find_by_email}
        onChange={event => setDraft({ ...draft, find_by_email: event.target.checked })} /> Find me by email</label>
      <button className="c-btn" disabled={busy}>Save</button>
      <button className="c-btn ghost" type="button" onClick={async () => {
        setBusy(true);
        try {
          const result = await supabase?.auth.signOut();
          if (result?.error) throw result.error;
          await keystore.wipe();
        } catch { setNotice('Couldn’t sign out. Try again.'); }
        finally { setBusy(false); }
      }} disabled={busy}>Sign out</button>
      {notice && <p role="status">{notice}</p>}
    </form>
  );
}

function CommunityDirectory({ profile }: { profile: CommunityProfile }) {
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<CommunityPerson[]>([]);
  const [rooms, setRooms] = useState<CommunityRoom[]>([]);
  const [selection, setSelection] = useState<CommunityPerson>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [refreshError, setRefreshError] = useState('');
  const room = rooms.find(item => item.username === selection?.username);

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const [matches, threads] = await Promise.all([communityPeople(query.trim()), communityRooms()]);
        if (alive) { setPeople(matches); setRooms(threads); setRefreshError(''); }
      } catch {
        if (alive) setRefreshError('Community couldn’t refresh. Reconnecting…');
      }
    };
    const typing = setTimeout(refresh, 180);
    const heartbeat = setInterval(refresh, 15_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      alive = false;
      clearTimeout(typing);
      clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [query]);

  async function connect() {
    if (!selection || busy) return;
    setBusy(true);
    setNotice('');
    try {
      if (room) await acceptCommunityRoom(room.room_id, profile.display_name);
      else await createCommunityRoom(selection.username, profile.display_name);
      setRooms(await communityRooms());
    } catch { setNotice('Couldn’t open the conversation. Refresh and try again.'); }
    finally { setBusy(false); }
  }

  async function decline() {
    if (!room || busy) return;
    setBusy(true);
    setNotice('');
    try {
      await declineCommunityRoom(room.room_id);
      setRooms(await communityRooms());
      setSelection(undefined);
    } catch { setNotice('Couldn’t decline the request. Try again.'); }
    finally { setBusy(false); }
  }

  const rows = new Map(people.map(person => [person.username, person]));
  const visible = query.trim() ? people : [...new Map([...rooms, ...people].map(person => [person.username, rows.get(person.username) ?? person])).values()];
  return (
    <div className={styles.community}>
      <aside className={styles.people}>
        <strong>People</strong>
        <input className="c-input" type="search" placeholder="Find people" aria-label="Find by username, name, or email"
          value={query} onChange={event => setQuery(event.target.value)} />
        <div className={styles.list}>
          {visible.map(person => (
            <button type="button" key={person.username} aria-pressed={selection?.username === person.username}
              onClick={() => { setNotice(''); setSelection(person); }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <span className={styles.avatar}>{person.photo ? <img src={person.photo} alt="" /> : person.display_name[0]}</span>
              <span><strong>{person.display_name}</strong><small>@{person.username}</small></span>
              <span className={styles.presence} data-online={person.online === true}>{person.online ? 'Online' : 'Offline'}</span>
            </button>
          ))}
          {visible.length === 0 && <p className="c-hint">{query ? 'No matches' : 'No people yet'}</p>}
        </div>
      </aside>
      <section className={styles.conversation} aria-label="Conversation">
        {(notice || refreshError) && <p className="c-hint" role="status">{notice || refreshError}</p>}
        {!selection ? <p className={styles.prompt}>Choose someone to start a chat</p> : (
          room && (!room.incoming || room.membership !== null)
            ? <ConversationPane key={room.room_id} roomId={room.room_id} peerName={selection.display_name}
                onClose={() => { setSelection(undefined); void communityRooms().then(setRooms, () => setNotice('Community couldn’t refresh.')); }} />
            : <div className={styles.prompt}>
                <h2>{selection.display_name}</h2>
                <p>{room ? 'This person sent you a chat request.' : 'Messages and files are end-to-end encrypted by OnePeek.'}</p>
                <button className="c-btn" type="button" disabled={busy} onClick={connect}>{room ? 'Accept chat' : 'Start a chat'}</button>
                {room && <button className="c-btn ghost" type="button" disabled={busy} onClick={decline}>Decline</button>}
              </div>
        )}
      </section>
    </div>
  );
}
