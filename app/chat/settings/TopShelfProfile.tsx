'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { getTopShelfProfile, saveTopShelfProfile, profilePhoto, TOPSHELF_AVATARS, type TopShelfProfile } from '@/lib/topshelf-profile';

export function TopShelfProfileEditor({ userId }: { userId: string }) {
  const [profile, setProfile] = useState<TopShelfProfile>({ username: '', avatar: 'iris', photo: null });
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    getTopShelfProfile(userId).then(value => {
      if (!active) return;
      if (value) setProfile(value);
      setReady(true);
    }).catch(() => {
      if (active) { setFailed(true); setMessage('Couldn’t load your profile. Reopen Profile to try again.'); }
    });
    return () => { active = false; };
  }, [userId]);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ready || busy) return;
    const username = profile.username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(username)) {
      setFailed(true);
      setMessage('Use 3–24 letters, numbers or underscores for your username.');
      return;
    }
    setBusy(true);
    try {
      const saved = { ...profile, username };
      await saveTopShelfProfile(userId, saved);
      setProfile(saved);
      setFailed(false);
      setMessage('Profile saved.');
    } catch { setFailed(true); setMessage('Couldn’t save your profile. Try again.'); }
    finally { setBusy(false); }
  }

  return (
    <form className="c-card c-topshelf-form" onSubmit={save}>
      <h2 className="c-h1">Chat profile</h2>
      <p className="c-hint">OnePeek ID <code className="c-profile-id">{userId}</code></p>
      <fieldset disabled={!ready || busy} className="c-profile-fields">
        <div className="c-profile-avatar" style={{ backgroundColor: TOPSHELF_AVATARS[profile.avatar] }} aria-hidden="true">
          {profile.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.photo} alt="" width={52} height={52} />
          ) : (profile.username || '?').slice(0, 2).toUpperCase()}
        </div>
        <label className="c-field"><span>Username</span><input className="c-input" autoComplete="username" value={profile.username} onChange={e => setProfile({ ...profile, username: e.target.value })} minLength={3} maxLength={24} required /></label>
        <p className="c-hint">Your username is included in new chats as an encrypted display name. Your avatar and photo are saved to your OnePeek profile.</p>
        <label className="c-field"><span id="topshelf-avatar-label">Avatar colour</span><select className="c-input" aria-labelledby="topshelf-avatar-label" value={profile.avatar} onChange={e => setProfile({ ...profile, avatar: e.target.value as TopShelfProfile['avatar'] })}>
          {Object.keys(TOPSHELF_AVATARS).map(colour => <option key={colour} value={colour}>{colour[0].toUpperCase() + colour.slice(1)}</option>)}
        </select></label>
        <label className="c-field"><span>Profile photo</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={async e => {
          const file = e.target.files?.[0];
          if (!file) return;
          setBusy(true);
          try { const photo = await profilePhoto(file); setProfile(current => ({ ...current, photo })); setMessage(''); }
          catch { setFailed(true); setMessage('Choose a JPEG, PNG or WebP under 10 MB.'); }
          finally { setBusy(false); }
        }} /></label>
        {profile.photo && <button type="button" className="c-btn ghost sm" onClick={() => setProfile({ ...profile, photo: null })}>Remove photo</button>}
        <button className="c-btn sm" type="submit">Save profile</button>
      </fieldset>
      {message && <p role={failed ? 'alert' : 'status'} className={failed ? 'c-error' : 'c-hint'}>{message}</p>}
    </form>
  );
}
