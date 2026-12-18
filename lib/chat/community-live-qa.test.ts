import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';

const testKeys = process.env.TOPSHELF_QA_KEYS;
const qa = testKeys ? it : it.skip;

qa('signs into two isolated OnePeek accounts and exchanges an encrypted message and file', async () => {
  const keys = JSON.parse(readFileSync(testKeys!, 'utf8')) as { anonymous: string; admin: string };
  const run = randomBytes(3).toString('hex');
  const authenticatedUser = async (label: string, findByEmail = false) => {
    const username = label + '_' + run;
    const email = username + '@example.test';
    const password = randomBytes(24).toString('hex');
    const register = await fetch('http://127.0.0.1:54324/admin/users', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + keys.admin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, email_confirm: true }),
    });
    if (!register.ok) throw new Error('Fixture account creation failed (' + register.status + '): ' + await register.text());
    const sb = createClient('http://127.0.0.1:3027', keys.anonymous, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const signIn = await sb.auth.signInWithPassword({ email, password });
    expect(signIn.error).toBeNull();
    expect(signIn.data.user?.email).toBe(email);
    const isUnonboarded = await sb.rpc('topshelf_community_people', { p_query: '' });
    expect(isUnonboarded.error?.message).toBe('profile_required');
    const profile = await sb.rpc('topshelf_community_set_profile', {
      p_username: username, p_name: label + ' Morgan', p_photo: null, p_find_email: findByEmail,
    });
    expect(profile.error).toBeNull();
    vi.resetModules();
    vi.doMock('../supabase', () => ({ supabase: sb }));
    const idb = new IDBFactory();
    Object.defineProperty(globalThis, 'indexedDB', { value: idb, configurable: true });
    return { sb, idb, username, email, impl: await import('./client') };
  };

  const alice = await authenticatedUser('alice');
  const bob = await authenticatedUser('bob', true);
  const outsider = await authenticatedUser('outsider');
  for (const query of [bob.username.slice(0, 3), 'Bob Morgan', bob.email]) {
    const search = await alice.sb.rpc('topshelf_community_people', { p_query: query });
    expect(search.error).toBeNull();
    expect(search.data).toEqual(expect.arrayContaining([expect.objectContaining({ username: bob.username })]));
  }
  const optOut = await bob.sb.rpc('topshelf_community_people', { p_query: alice.email });
  expect(optOut.data).toEqual([]);
  const duplicate = await outsider.sb.rpc('topshelf_community_set_profile', {
    p_username: bob.username, p_name: 'Duplicate', p_photo: null, p_find_email: false,
  });
  expect(duplicate.error?.code).toBe('23505');

  function use<T>(account: typeof alice, action: (app: typeof account.impl) => Promise<T>) {
    Object.defineProperty(globalThis, 'indexedDB', { value: account.idb, configurable: true });
    return action(account.impl);
  }
  const room = await use(alice, app => app.createCommunityRoom(bob.username, 'Alice'));
  await expect(use(outsider, app => app.acceptCommunityRoom(room, 'Outsider'))).rejects.toMatchObject({ code: 'room_unavailable' });
  await use(bob, app => app.acceptCommunityRoom(room, 'Bob'));
  await use(alice, app => app.admitPending(room));
  await use(bob, app => app.sync(room));
  await use(alice, app => app.send(room, 'TopShelf private QA message', 60));
  await use(bob, app => app.sync(room));
  const messages = await use(bob, app => app.messages(room));
  expect(messages).toEqual(expect.arrayContaining([expect.objectContaining({ body: 'TopShelf private QA message' })]));

  const fixture = 'Private QA file contents';
  const sentFile = await use(alice, app => app.sendFile(room, new File([fixture], 'brief.txt', { type: 'text/plain' }), 60, false));
  await use(bob, app => app.sync(room));
  const received = (await use(bob, app => app.messages(room))).find(message => message.id === sentFile.id);
  expect(received?.file?.name).toBe('brief.txt');
  expect(await (await use(bob, app => app.openFile(room, received!))).text()).toBe(fixture);
  const ciphertext = await bob.sb.storage.from('chat-attachments').download(received!.file!.objectPath);
  expect(ciphertext.error).toBeNull();
  expect(await ciphertext.data!.text()).not.toContain(fixture);
  const uninvited = await outsider.sb.storage.from('chat-attachments').download(received!.file!.objectPath);
  expect(uninvited.error).toBeTruthy();
}, 30_000);
