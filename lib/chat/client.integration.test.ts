// Two simulated browsers running the real chat client end to end:
// real MLS (ts-mls), real SQL (migration 006 on PGlite), real encrypted keystore (one
// IndexedDB per browser). Only the network hop is replaced: supabase.rpc() calls the SQL
// function directly as that browser's user, the way PostgREST would.
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
let db: PGlite;
let lastSql: { fn: string; args: Record<string, unknown> }[] = [];

function hexToBytes(s: string) { return new Uint8Array(Buffer.from(s.slice(2), 'hex')); }
function bytesToHex(b: Uint8Array) { return '\\x' + Buffer.from(b).toString('hex'); }

const objects = new Map<string, Uint8Array>();

async function asUser(userId: string, sql: string, params: unknown[]) {
  try {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userId}', false); set role authenticated;`);
    return (await db.query<{ ok: boolean }>(sql, params)).rows[0]?.ok ?? false;
  } finally {
    await db.exec('reset role;');
  }
}

/** A stand-in for the browser Supabase client, bound to one user. */
function fakeSupabase(user: { id: string; is_anonymous?: boolean }) {
  return {
    auth: {
      getSession: async () => ({ data: { session: { user, access_token: 't' } } }),
      signInAnonymously: async () => ({ data: { session: { user, access_token: 't' } }, error: null }),
      passkey: { list: async () => ({ data: [] }) },
    },
    realtime: { setAuth: async () => {} },
    // Storage stand-in that applies the same checks as the bucket's RLS policies.
    storage: {
      from: (bucket: string) => ({
        async upload(name: string, body: Blob) {
          const ok = await asUser(user.id, `select public.chat_attachment_writable($1) ok`, [name]);
          if (bucket !== 'chat-attachments' || !ok || objects.has(name)) return { data: null, error: { message: 'denied' } };
          objects.set(name, new Uint8Array(await body.arrayBuffer()));
          return { data: { path: name }, error: null };
        },
        async download(name: string) {
          const ok = await asUser(user.id, `select public.chat_attachment_readable($1) ok`, [name]);
          const bytes = objects.get(name);
          if (!ok || !bytes) return { data: null, error: { message: 'not found' } };
          return { data: new Blob([bytes as BlobPart]), error: null };
        },
      }),
    },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }),
    removeChannel: () => {},
    async rpc(fn: string, args: Record<string, unknown>) {
      lastSql.push({ fn, args });
      const names = Object.keys(args);
      const params = names.map(k => {
        const v = args[k];
        if (typeof v === 'string' && v.startsWith('\\x')) return hexToBytes(v);
        if (Array.isArray(v) && typeof v[0] === 'string' && v[0].startsWith('\\x')) return v.map(x => hexToBytes(x as string));
        return v;
      });
      const call = `public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')})`;
      const retset = (await db.query<{ s: boolean }>(`select proretset s from pg_proc where proname = $1`, [fn])).rows[0]?.s;
      try {
        await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user.id}', false);`);
        await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ is_anonymous: !!user.is_anonymous })]);
        await db.exec('set role authenticated;');
        const rows = (await db.query<any>(retset ? `select * from ${call}` : `select ${call} as v`, params)).rows;
        const conv = (r: any) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Uint8Array ? bytesToHex(v) : v instanceof Date ? v.toISOString() : v]));
        return { data: retset ? rows.map(conv) : conv(rows[0]).v, error: null };
      } catch (e: any) {
        return { data: null, error: { message: e.message } };
      } finally {
        await db.exec('reset role;');
      }
    },
  };
}

type Client = typeof import('./client');
type Browser = { name: string; idb: IDBFactory; c: Client; fake: ReturnType<typeof fakeSupabase> };

async function browser(name: string, userId: string, anonymous = false): Promise<Browser> {
  await db.query(`insert into auth.users(id, is_anonymous) values ($1, $2) on conflict do nothing`, [userId, anonymous]);
  vi.resetModules();
  const fake = fakeSupabase({ id: userId, is_anonymous: anonymous });
  vi.doMock('../supabase', () => ({ supabase: fake }));
  const idb = new IDBFactory();
  (globalThis as any).indexedDB = idb;
  const c = await import('./client');
  return { name, idb, c, fake };
}

/** Runs one browser's code with its own IndexedDB in place. */
async function on<T>(b: Browser, fn: (c: Client) => Promise<T>): Promise<T> {
  (globalThis as any).indexedDB = b.idb;
  return fn(b.c);
}

beforeAll(async () => {
  db = await PGlite.create({ extensions: { pgcrypto } });
  // Set after PGlite starts: a global `window` makes it think it is running in a browser.
  (globalThis as any).window = { location: { origin: 'https://onepeek.test' } };
  await db.exec(readFileSync(path.join(root, 'supabase/tests/supabase-stubs.sql'), 'utf8'));
  await db.exec(readFileSync(path.join(root, 'supabase/migrations/006_secret_chat.sql'), 'utf8'));
  await db.exec(readFileSync(path.join(root, 'supabase/migrations/20261206190113_topshelf_chat_accounts.sql'), 'utf8'));
  await db.exec(readFileSync(path.join(root, 'supabase/migrations/20261218183510_topshelf_community_directory.sql'), 'utf8'));
}, 60_000);

const tokenOf = (link: string) => link.split('#')[1];

describe('Secret Chat end to end (two browsers)', () => {
  it('addresses a OnePeek Community room by username and delivers MLS ciphertext to the consenting recipient', async () => {
    const alice = await browser('community-alice', '10000000-0000-4000-8000-0000000000a6');
    const bob = await browser('community-bob', '20000000-0000-4000-8000-0000000000b6');
    const stranger = await browser('community-stranger', '30000000-0000-4000-8000-0000000000c6');
    for (const user of [alice, bob]) {
      const response = await user.fake.rpc('topshelf_community_set_profile', {
        p_username: user.name.replace('-', '_'), p_name: user.name, p_photo: null, p_find_email: false,
      });
      expect(response.error).toBeNull();
    }
    const room = await on(alice, c => c.createCommunityRoom('community_bob', 'Alice'));
    await expect(on(stranger, c => c.acceptCommunityRoom(room, 'Stranger'))).rejects.toMatchObject({ code: 'room_unavailable' });
    await on(bob, c => c.acceptCommunityRoom(room, 'Bob'));
    await on(alice, c => c.admitPending(room));
    await on(bob, c => c.sync(room));
    await on(alice, c => c.send(room, 'An offline delivery for Bob', 60));
    await on(bob, c => c.sync(room));
    expect(await on(bob, c => c.messages(room))).toEqual(expect.arrayContaining([
      expect.objectContaining({ body: 'An offline delivery for Bob' }),
    ]));
    expect(lastSql.filter(call => call.fn === 'chat_send').map(call => JSON.stringify(call.args)).join(''))
      .not.toContain('An offline delivery for Bob');
    const attachment = await on(alice, c => c.sendFile(room, new File(['private file contents'], 'brief.txt', { type: 'text/plain' }), 60, false));
    await on(bob, c => c.sync(room));
    const received = (await on(bob, c => c.messages(room))).find(message => message.id === attachment.id);
    expect(received?.file?.name).toBe('brief.txt');
    expect(await (await on(bob, c => c.openFile(room, received!))).text()).toBe('private file contents');
  });

  it('joins from a TopShelf invite with two real accounts and exchanges an encrypted message', async () => {
    const alice = await browser('topshelf-alice', '10000000-0000-4000-8000-0000000000a0');
    const bob = await browser('topshelf-bob', '20000000-0000-4000-8000-0000000000b0');
    const guest = await browser('topshelf-guest', '30000000-0000-4000-8000-0000000000c0', true);
    const room = await on(alice, c => c.createRoom({ kind: 'quick', ttl: 60, mode: 'on_open', lifetime: 3600, nickname: 'alice_01' }));
    const { link, ownerPinned } = await on(alice, c => c.createInvite(room, { expiresIn: 3600, maxUses: 1, approval: false, requireAccount: true }));
    expect(ownerPinned).toBe(true);
    expect(link).toMatch(/^https:\/\/gettopshelf\.co\/chat-invite#[A-Za-z0-9_-]{40,}\.1[A-Za-z0-9_-]{64}$/);
    await expect(on(guest, c => c.redeemInvite(tokenOf(link), 'guest', undefined, true))).rejects.toMatchObject({ code: 'account_required' });
    await expect(on(bob, c => c.redeemInvite(tokenOf(link), 'bob_02'))).rejects.toMatchObject({ code: 'topshelf_required' });
    expect(await on(bob, c => c.redeemInvite(tokenOf(link), 'bob_02', undefined, true))).toBe(room);
    expect(await on(alice, c => c.admitPending(room))).toBe(1);
    await on(bob, c => c.sync(room));
    const text = 'Hello from TopShelf';
    lastSql = [];
    await on(bob, c => c.send(room, text, 60));
    expect(JSON.stringify(lastSql)).not.toContain(text);
    await on(alice, c => c.sync(room));
    expect((await on(alice, c => c.messages(room))).map(message => message.body)).toContain(text);
    expect((await on(alice, c => c.members(room))).some(member => member.nickname === 'bob_02')).toBe(true);
  });

  it('owner creates a room, guest joins by invite + code, both exchange encrypted messages', async () => {
    const alice = await browser('alice', '10000000-0000-4000-8000-000000000001');
    const guest = await browser('guest', '20000000-0000-4000-8000-000000000002', true);

    const roomId = await on(alice, c => c.createRoom({ kind: 'secret', ttl: 30, mode: 'on_open', lifetime: 3600, accessCode: 'blue-river-42', name: 'Launch' }));
    const { link } = await on(alice, c => c.createInvite(roomId, { expiresIn: 3600, maxUses: 1, approval: false }));
    // F2-7: the owner pin rides in the fragment after the token.
    expect(link).toMatch(/^https:\/\/onepeek\.test\/chat\/join#[A-Za-z0-9_-]{40,}\.1[A-Za-z0-9_-]{64}$/);

    // The invite token never appears in a server-side lookup other than as an argument to be hashed.
    expect(await on(guest, c => c.peekInvite(tokenOf(link)))).toEqual({ needs_code: true, kind: 'secret' });
    await expect(on(guest, c => c.redeemInvite(tokenOf(link), 'Sam', 'wrong-code'))).rejects.toMatchObject({ code: 'access_code_wrong' });
    const joined = await on(guest, c => c.redeemInvite(tokenOf(link), 'Sam', 'blue-river-42'));
    expect(joined).toBe(roomId);

    // Before being admitted the guest can read nothing.
    expect((await on(guest, c => c.sync(roomId))).joined).toBe(false);

    expect(await on(alice, c => c.admitPending(roomId))).toBe(1);
    const g1 = await on(guest, c => c.sync(roomId));
    expect(g1.joined).toBe(true);

    lastSql = [];
    await on(alice, c => c.send(roomId, 'The launch code is 4471', 30));
    // What went over the wire was ciphertext only.
    const wire = JSON.stringify(lastSql);
    expect(wire).not.toContain('launch code');
    expect(wire).not.toContain(Buffer.from('launch code').toString('hex'));

    await on(guest, c => c.sync(roomId));
    const seen = await on(guest, c => c.messages(roomId));
    expect(seen.map(m => m.body)).toEqual(['The launch code is 4471']);
    expect(seen[0].expiresAt).toBeNull();  // unopened: countdown not started

    const opened = await on(guest, c => c.markOpened(roomId, seen[0]));
    expect(opened.expiresAt! - Date.now()).toBeLessThanOrEqual(31_000);

    await on(guest, c => c.send(roomId, 'Got it', 30));
    await on(alice, c => c.sync(roomId));
    const aliceView = await on(alice, c => c.messages(roomId));
    expect(aliceView.map(m => [m.mine, m.body])).toEqual([[true, 'The launch code is 4471'], [false, 'Got it']]);

    // Alice learns the guest's nickname from an encrypted control message, not from the server.
    const ms = await on(alice, c => c.members(roomId));
    expect(ms.find(m => m.role === 'member')!.nickname).toBe('Sam');
    const dbNick = (await db.query(`select count(*)::int n from public.chat_members where key_package::text like '%' || encode('Sam'::bytea, 'hex') || '%'`)).rows[0] as any;
    expect(dbNick.n).toBe(0);

    // The database holds no plaintext anywhere.
    const dump = (await db.query<any>(`select string_agg(encode(ciphertext, 'escape'), '') d from public.chat_messages`)).rows[0].d ?? '';
    expect(dump).not.toContain('launch code');
    expect(dump).not.toContain('Got it');
  });

  it('safety numbers match on both sides and flag a changed key', async () => {
    const a = await browser('a', '30000000-0000-4000-8000-000000000003');
    const b = await browser('b', '40000000-0000-4000-8000-000000000004');
    const roomId = await on(a, c => c.createRoom({ kind: 'business', ttl: 3600, mode: 'on_send', lifetime: 3600 }));
    const { link } = await on(a, c => c.createInvite(roomId, { expiresIn: 3600, maxUses: 1, approval: true }));
    await on(b, c => c.redeemInvite(tokenOf(link), 'Bo'));
    await on(a, c => c.admitPending(roomId));
    await on(b, c => c.sync(roomId));
    const bDev = (await on(b, c => c.ensureDevice())).id;
    const aDev = (await on(a, c => c.ensureDevice())).id;
    const fromA = await on(a, c => c.safetyNumberWith(roomId, bDev));
    const fromB = await on(b, c => c.safetyNumberWith(roomId, aDev));
    expect(fromA).toMatch(/^\d{60}$/);
    expect(fromA).toBe(fromB);
    await on(a, c => c.markVerified(roomId, bDev));
    let mb = (await on(a, c => c.members(roomId))).find(m => m.deviceId === bDev)!;
    expect(a.c.keyChanged(mb)).toBe(false);
    // Simulate a substituted key on the server.
    await db.query(`update public.chat_devices set signature_pub = decode(repeat('ee', 32), 'hex') where id = $1`, [bDev]);
    mb = (await on(a, c => c.members(roomId))).find(m => m.deviceId === bDev)!;
    expect(a.c.keyChanged(mb)).toBe(true);
  });

  it('F-2: honest room — the safety number from the MLS tree is the same digits the page showed before (listing-based)', async () => {
    const mls = await import('./mls');
    const a = await browser('a2', '31000000-0000-4000-8000-000000000031');
    const b = await browser('b2', '41000000-0000-4000-8000-000000000041');
    const roomId = await on(a, c => c.createRoom({ kind: 'secret', ttl: 300, mode: 'on_open', lifetime: 3600 }));
    const { link } = await on(a, c => c.createInvite(roomId, { expiresIn: 3600, maxUses: 1, approval: false }));
    await on(b, c => c.redeemInvite(tokenOf(link), 'Bo'));
    await on(a, c => c.admitPending(roomId));
    await on(b, c => c.sync(roomId));
    const aDev = await on(a, c => c.ensureDevice());
    const bDev = await on(b, c => c.ensureDevice());
    const listed = async (id: string) => ((await db.query<any>(`select signature_pub k from public.chat_devices where id = $1`, [id])).rows[0].k) as Uint8Array;
    const before = await mls.safetyNumber({ key: aDev.signing.publicKey, id: aDev.id }, { key: await listed(bDev.id), id: bDev.id });
    expect(await on(a, c => c.safetyNumberWith(roomId, bDev.id))).toBe(before);
    expect(await on(b, c => c.safetyNumberWith(roomId, aDev.id))).toBe(before);
    const ms = await on(a, c => c.members(roomId));
    expect(ms.map(m => m.keyMismatch)).toEqual([false, false]);
    expect(ms.filter(a.c.keyChanged)).toEqual([]);   // no warning on the page
  });

  it('F-2: a key package the server substituted is not admitted; the page warns and shows the mismatch message instead of a number', async () => {
    const mls = await import('./mls');
    const { friendlyError } = await import('../../app/chat/format');
    const a = await browser('a3', '32000000-0000-4000-8000-000000000032');
    const b = await browser('b3', '42000000-0000-4000-8000-000000000042');
    const roomId = await on(a, c => c.createRoom({ kind: 'business', ttl: 3600, mode: 'on_send', lifetime: 3600 }));
    const { link } = await on(a, c => c.createInvite(roomId, { expiresIn: 3600, maxUses: 1, approval: true }));
    await on(b, c => c.redeemInvite(tokenOf(link), 'Bo'));
    const bDev = (await on(b, c => c.ensureDevice())).id;
    const forged = await mls.newKeyPackage(bDev);
    await db.query(`update public.chat_members set key_package = $1 where device_id = $2`, [forged.publicBytes, bDev]);
    expect(await on(a, c => c.admitPending(roomId, [bDev]))).toBe(0);
    const mb = (await on(a, c => c.members(roomId))).find(m => m.deviceId === bDev)!;
    expect(mb.keyMismatch).toBe(true);
    expect(a.c.keyChanged(mb)).toBe(true);   // the page's warning list
    await expect(on(a, c => c.safetyNumberWith(roomId, bDev))).rejects.toMatchObject({ code: 'member_key_mismatch' });
    await expect(on(a, c => c.markVerified(roomId, bDev))).rejects.toMatchObject({ code: 'member_key_mismatch' });
    expect(friendlyError('member_key_mismatch')).toBe('This member’s key doesn’t match the chat. Don’t trust this chat until you’ve checked with them.');
    expect((await on(b, c => c.sync(roomId))).joined).toBe(false);
  });

  it('F2-1: a device in the chat that the server stops listing still shows on the page (unlisted, warned), the device count includes it, and the copy says what a match proves', async () => {
    const fmt = await import('../../app/chat/format');
    const a = await browser('a4', '33000000-0000-4000-8000-000000000033');
    const b = await browser('b4', '43000000-0000-4000-8000-000000000043');
    const roomId = await on(a, c => c.createRoom({ kind: 'secret', ttl: 300, mode: 'on_open', lifetime: 3600 }));
    const { link } = await on(a, c => c.createInvite(roomId, { expiresIn: 3600, maxUses: 1, approval: false }));
    await on(b, c => c.redeemInvite(tokenOf(link), 'Bo'));
    await on(a, c => c.admitPending(roomId));
    await on(b, c => c.sync(roomId));
    const bDev = (await on(b, c => c.ensureDevice())).id;
    let ms = await on(a, c => c.members(roomId));
    expect(ms.filter(m => m.inGroup)).toHaveLength(2);
    expect(fmt.readersLine(ms.filter(m => m.inGroup).length)).toBe('2 devices can read this chat');
    await db.query(`delete from public.chat_members where device_id = $1`, [bDev]);   // the server hides b
    ms = await on(a, c => c.members(roomId));
    const hidden = ms.find(m => m.deviceId === bDev)!;
    expect(hidden).toMatchObject({ unlisted: true, inGroup: true, state: 'active' });
    expect(ms.filter(a.c.keyChanged).map(m => m.deviceId)).toEqual([bDev]);   // the page's warning list
    expect(ms.filter(m => m.inGroup)).toHaveLength(2);
    expect(fmt.UNLISTED_NOTE).toBe('Not listed by the server: this device can still read the chat');
    expect(fmt.verifyLine('Bo')).toBe('Compare these numbers in person or on a call. If they match on both screens, your messages reach Bo’s real device. Everyone who can read this chat is in the member list: check that both screens show the same devices, and verify each one you don’t recognise.');
    expect(fmt.KEY_HISTORY_NOTE).toBe('The server once showed a different key for them; compare again.');
  });

  it('F2-7: a link made before the owner pin (token only) still joins on the web; the room is marked unpinned and the page shows the notice', async () => {
    const fmt = await import('../../app/chat/format');
    const a = await browser('a5', '34000000-0000-4000-8000-000000000034');
    const b = await browser('b5', '44000000-0000-4000-8000-000000000044');
    const roomId = await on(a, c => c.createRoom({ kind: 'secret', ttl: 300, mode: 'on_open', lifetime: 3600 }));
    const { link } = await on(a, c => c.createInvite(roomId, { expiresIn: 3600, maxUses: 1, approval: false }));
    const fragment = tokenOf(link);
    const bare = fragment.split('.')[0];
    expect(a.c.parseInviteFragment(fragment)!.pin).not.toBeNull();
    expect(a.c.parseInviteFragment(bare)).toEqual({ token: bare, pin: null });   // the join page's check
    lastSql = [];
    await on(b, c => c.redeemInvite(bare, 'Old'));
    await on(a, c => c.admitPending(roomId));
    expect((await on(b, c => c.sync(roomId))).joined).toBe(true);
    expect((await on(b, c => c.myRooms())).find(r => r.id === roomId)!.ownerPinned).toBe(false);
    expect((await on(a, c => c.myRooms())).find(r => r.id === roomId)!.ownerPinned).toBe(true);
    expect(fmt.UNPINNED_NOTICE).toBe('This invite didn’t carry the owner’s key, so the app can’t confirm who runs this chat. Ask for a new invite.');
    // A pinned link: the pin never reaches the server.
    const { link: pinned } = await on(a, c => c.createInvite(roomId, { expiresIn: 3600, maxUses: 1, approval: false }));
    const c3 = await browser('c5', '45000000-0000-4000-8000-000000000045');
    lastSql = [];
    await on(c3, c => c.redeemInvite(tokenOf(pinned), 'New'));
    expect(JSON.stringify(lastSql)).not.toContain(tokenOf(pinned).split('.')[1]);
    expect(lastSql.find(x => x.fn === 'chat_redeem_invite')!.args.p_token).toBe(tokenOf(pinned).split('.')[0]);
  });

  it('F2-10: on the web, a quick-room member\'s invite pins the owner (not the member); the copy for unpinned invites and refused Welcomes', async () => {
    const fmt = await import('../../app/chat/format');
    const a = await browser('a6', '35000000-0000-4000-8000-000000000035');
    const b = await browser('b6', '46000000-0000-4000-8000-000000000046');
    const roomId = await on(a, c => c.createRoom({ kind: 'quick', ttl: 300, mode: 'on_open', lifetime: 3600 }));
    const { link } = await on(a, c => c.createInvite(roomId, { expiresIn: 3600, maxUses: 5, approval: false }));
    await on(b, c => c.redeemInvite(tokenOf(link), 'Bo'));
    await on(a, c => c.admitPending(roomId));
    await on(b, c => c.sync(roomId));
    const made = await on(b, c => c.createInvite(roomId, { expiresIn: 3600, maxUses: 1, approval: false }));
    expect(made.ownerPinned).toBe(true);
    expect(b.c.parseInviteFragment(tokenOf(made.link))!.pin!.deviceId).toBe((await on(a, c => c.ensureDevice())).id);
    expect(fmt.INVITE_UNPINNED_NOTE).toBe('This invite can’t carry the owner’s key because you joined with an older link.');
    expect(fmt.friendlyError('invite_owner_mismatch')).toBe('We couldn’t confirm this chat: the device letting you in isn’t the owner your invite named. Don’t trust this chat. Check with the person who invited you, and ask the owner for a new invite.');
    expect(fmt.KEY_SYNC_CODES).toEqual(['member_key_mismatch', 'invite_owner_mismatch']);
  });

  it('removed members are locked out; Burn Chat wipes server and local state', async () => {
    const owner = await browser('owner', '50000000-0000-4000-8000-000000000005');
    const m1 = await browser('m1', '60000000-0000-4000-8000-000000000006');
    const m2 = await browser('m2', '70000000-0000-4000-8000-000000000007');
    const roomId = await on(owner, c => c.createRoom({ kind: 'quick', ttl: 60, mode: 'on_open', lifetime: 3600 }));
    const { link } = await on(owner, c => c.createInvite(roomId, { expiresIn: 3600, maxUses: 2, approval: false }));
    await on(m1, c => c.redeemInvite(tokenOf(link), 'One'));
    await on(m2, c => c.redeemInvite(tokenOf(link), 'Two'));
    expect(await on(owner, c => c.admitPending(roomId))).toBe(2);
    await on(m1, c => c.sync(roomId));
    await on(m2, c => c.sync(roomId));

    const m1Dev = (await on(m1, c => c.ensureDevice())).id;
    await on(owner, c => c.removeMember(roomId, m1Dev));
    const r1 = await on(m1, c => c.sync(roomId));
    expect(r1.removed).toBe(true);
    expect(await on(m1, c => c.keystore.keys(`room:${roomId}:`))).toEqual([]);

    await on(m2, c => c.sync(roomId));
    await on(owner, c => c.send(roomId, 'only m2 now', 60));
    await on(m2, c => c.sync(roomId));
    expect((await on(m2, c => c.messages(roomId))).map(m => m.body)).toContain('only m2 now');

    await expect(on(m2, c => c.burn(roomId))).rejects.toMatchObject({ code: 'not_owner' });
    await on(owner, c => c.burn(roomId));
    expect(await on(owner, c => c.keystore.keys(`room:${roomId}:`))).toEqual([]);
    expect((await db.query<any>(`select count(*)::int n from public.chat_messages where room_id = $1`, [roomId])).rows[0].n).toBe(0);
    expect((await on(m2, c => c.sync(roomId))).removed).toBe(true);
    expect(await on(m2, c => c.keystore.keys(`room:${roomId}:`))).toEqual([]);
  });

  it('files are encrypted before upload, and view-once files open only once', async () => {
    const a = await browser('fa', 'a0000000-0000-4000-8000-00000000000a');
    const b = await browser('fb', 'b0000000-0000-4000-8000-00000000000b');
    await db.query(`insert into auth.users(id) values ('c0000000-0000-4000-8000-00000000000c') on conflict do nothing`);
    const roomId = await on(a, c => c.createRoom({ kind: 'quick', ttl: 300, mode: 'on_open', lifetime: 3600 }));
    const { link } = await on(a, c => c.createInvite(roomId, { expiresIn: 3600, maxUses: 1, approval: false }));
    await on(b, c => c.redeemInvite(tokenOf(link), 'Bea'));
    await on(a, c => c.admitPending(roomId));
    await on(b, c => c.sync(roomId));

    const secret = 'passport scan: P1234567';
    const file = new File([secret], 'passport.txt', { type: 'text/plain' });
    lastSql = [];
    const sent = await on(a, c => c.sendFile(roomId, file, 300, false));
    expect(sent.file?.name).toBe('passport.txt');
    // Neither the RPC calls nor the stored object contain the file, its name or its key.
    const wire = JSON.stringify(lastSql);
    expect(wire).not.toContain('passport');
    expect(wire).not.toContain(sent.file!.key);
    const stored = Buffer.from(objects.get(sent.file!.objectPath)!).toString('latin1');
    expect(stored).not.toContain('passport');

    await on(b, c => c.sync(roomId));
    const got = (await on(b, c => c.messages(roomId))).find(m => m.file)!;
    expect(got.file!.name).toBe('passport.txt');
    const blob = await on(b, c => c.openFile(roomId, got));
    expect(await blob.text()).toBe(secret);
    // Not a member: the storage policy refuses the download.
    expect(await asUser('c0000000-0000-4000-8000-00000000000c', `select public.chat_attachment_readable($1) ok`, [sent.file!.objectPath])).toBe(false);

    // View once: the recipient can open it once; the sender can't use up the view.
    const once = await on(a, c => c.sendFile(roomId, new File(['one look'], 'once.txt', { type: 'text/plain' }), 300, true));
    await expect(on(a, c => c.openFile(roomId, once))).rejects.toMatchObject({ code: 'view_once_sent' });
    await on(b, c => c.sync(roomId));
    const onceMsg = (await on(b, c => c.messages(roomId))).find(m => m.file?.viewOnce)!;
    expect(await (await on(b, c => c.openFile(roomId, onceMsg))).text()).toBe('one look');
    const after = (await on(b, c => c.messages(roomId))).find(m => m.id === onceMsg.id)!;
    expect(after.viewed).toBe(true);
    await expect(on(b, c => c.openFile(roomId, after))).rejects.toMatchObject({ code: 'gone' });
    // Even replaying the claim from a fresh copy is refused by the server.
    await expect(on(b, c => c.openFile(roomId, { ...onceMsg, viewed: false }))).rejects.toMatchObject({ code: 'gone' });

    await expect(on(a, c => c.sendFile(roomId, new File([], 'empty.txt'), 300, false))).rejects.toMatchObject({ code: 'empty_file' });
  });

  it('sending while a sync is running keeps the encryption state consistent', async () => {
    const a = await browser('ra', 'a0000000-0000-4000-8000-00000000000a');
    const b = await browser('rb', 'b0000000-0000-4000-8000-00000000000b');
    const roomId = await on(a, c => c.createRoom({ kind: 'quick', ttl: 300, mode: 'on_open', lifetime: 3600 }));
    const { link } = await on(a, c => c.createInvite(roomId, { expiresIn: 3600, maxUses: 1, approval: false }));
    await on(b, c => c.redeemInvite(tokenOf(link), 'Bea'));
    await on(a, c => c.admitPending(roomId));
    await on(b, c => c.sync(roomId));

    await on(a, c => Promise.all([c.send(roomId, 'a1', 300), c.send(roomId, 'a2', 300)]));
    // Bea receives and sends at the same moment, several times over.
    await on(b, c => Promise.all([
      c.sync(roomId), c.send(roomId, 'b1', 300), c.sync(roomId), c.send(roomId, 'b2', 300), c.send(roomId, 'b3', 300, undefined, 'd3000000-0000-4000-8000-0000000000b3'),
    ]));
    await on(a, c => Promise.all([c.sync(roomId), c.send(roomId, 'a3', 300), c.sync(roomId)]));
    await on(b, c => c.sync(roomId));
    await on(a, c => c.sync(roomId));

    const seenByA = (await on(a, c => c.messages(roomId))).map(m => m.body).sort();
    const seenByB = (await on(b, c => c.messages(roomId))).map(m => m.body).sort();
    expect(seenByA).toEqual(['a1', 'a2', 'a3', 'b1', 'b2', 'b3']);
    expect(seenByB).toEqual(['a1', 'a2', 'a3', 'b1', 'b2', 'b3']);
    expect((await on(b, c => c.messages(roomId))).some(m => m.id === 'd3000000-0000-4000-8000-0000000000b3')).toBe(true);
  });

  it('a screenshot alert reaches the room encrypted and shows as a notice, not a message', async () => {
    const a = await browser('sa', 'a0000000-0000-4000-8000-00000000000a');
    const b = await browser('sb', 'b0000000-0000-4000-8000-00000000000b');
    const roomId = await on(a, c => c.createRoom({ kind: 'secret', ttl: 30, mode: 'on_open', lifetime: 3600, accessCode: 'river-blue-4471' }));
    const { link } = await on(a, c => c.createInvite(roomId, { expiresIn: 3600, maxUses: 1, approval: false }));
    await on(b, c => c.redeemInvite(tokenOf(link), 'Bea', 'river-blue-4471'));
    await on(a, c => c.admitPending(roomId));
    await on(b, c => c.sync(roomId));

    lastSql = [];
    const sent = await on(b, c => c.sendScreenshotAlert(roomId, 30));
    expect(sent.alert).toBe('screenshot');
    expect(JSON.stringify(lastSql)).not.toContain('screenshot');   // the server only sees ciphertext
    const r = await on(a, c => c.sync(roomId));
    // The room page refreshes its list on newMessages || newAlerts; an unread count built on
    // newMessages alone must not count the notice.
    expect(r).toMatchObject({ newMessages: 0, newAlerts: 1, joined: false, removed: false });
    const got = (await on(a, c => c.messages(roomId))).find(m => m.id === sent.id)!;
    expect(got).toMatchObject({ alert: 'screenshot', mine: false, body: '' });
    expect(got.expiresAt).not.toBeNull();   // it disappears on the room timer without being opened
  });

  it('a duplicate send with the same id is stored once', async () => {
    const a = await browser('dup', '80000000-0000-4000-8000-000000000008');
    const roomId = await on(a, c => c.createRoom({ kind: 'quick', ttl: 60, mode: 'on_open', lifetime: 3600 }));
    const dev = await on(a, c => c.ensureDevice());
    const id = crypto.randomUUID();
    const args = { p_room: roomId, p_device: dev.id, p_id: id, p_kind: 'app', p_epoch: 0, p_ciphertext: '\\x00ff', p_ttl_s: 60 };
    const fake = fakeSupabase({ id: '80000000-0000-4000-8000-000000000008' });
    const s1 = await fake.rpc('chat_send', args);
    const s2 = await fake.rpc('chat_send', args);
    expect(s1.data).toBe(s2.data);
    expect((await db.query<any>(`select count(*)::int n from public.chat_messages where id = $1`, [id])).rows[0].n).toBe(1);
  });

  it('Panic lock hides chats until unlocked, without deleting rooms', async () => {
    const a = await browser('panic', '90000000-0000-4000-8000-000000000009');
    (globalThis as any).localStorage = new Map() as any;
    (globalThis as any).localStorage.getItem = function (k: string) { return Map.prototype.get.call(this, k) ?? null; };
    (globalThis as any).localStorage.setItem = function (k: string, v: string) { Map.prototype.set.call(this, k, v); };
    (globalThis as any).localStorage.removeItem = function (k: string) { Map.prototype.delete.call(this, k); };
    const roomId = await on(a, c => c.createRoom({ kind: 'quick', ttl: 60, mode: 'on_open', lifetime: 3600 }));
    a.c.lock();
    expect(a.c.isLocked()).toBe(true);
    await on(a, c => c.unlock());
    expect(a.c.isLocked()).toBe(false);
    expect((await on(a, c => c.myRooms())).map(r => r.id)).toContain(roomId);
  });

  // Phase 3 hardening (docs/mobile/test-plan.md §11.4): what the room page (app/chat/r/[id]/page.tsx)
  // can observe from the shared core.
  async function pair(tag: string) {
    const a = await browser(`${tag}-a`, crypto.randomUUID());
    const b = await browser(`${tag}-b`, crypto.randomUUID(), true);
    const roomId = await on(a, c => c.createRoom({ kind: 'secret', ttl: 300, mode: 'on_open', lifetime: 3600 }));
    const { link } = await on(a, c => c.createInvite(roomId, { expiresIn: 3600, maxUses: 1, approval: false }));
    await on(b, c => c.redeemInvite(tokenOf(link), 'Bee'));
    await on(a, c => c.admitPending(roomId));
    expect((await on(b, c => c.sync(roomId))).joined).toBe(true);
    return { a, b, roomId };
  }

  it('P3-Q2: one sync (one pull on the page) drains a backlog bigger than a chat_fetch page', async () => {
    const { a, b, roomId } = await pair('pages');
    const N = 230;
    for (let i = 0; i < N; i++) {
      if (i > 0 && i % 100 === 0) await db.query(`delete from public.chat_rate_limits where bucket = 'send'`);
      await on(a, c => c.send(roomId, `p${i}`, 300));
    }
    lastSql = [];
    const r = await on(b, c => c.sync(roomId));
    expect(r).toEqual({ joined: false, removed: false, newMessages: N, newAlerts: 0 });
    expect(lastSql.filter(x => x.fn === 'chat_fetch')).toHaveLength(2);
    expect((await on(b, c => c.messages(roomId))).map(m => m.body)).toEqual(Array.from({ length: N }, (_, i) => `p${i}`));
  });

  it('P3-Q4: a network failure reaches the page as ChatError code "network" (the message it shows is unchanged)', async () => {
    const { b, roomId } = await pair('net');
    const { friendlyError } = await import('../../app/chat/format');
    const real = b.fake.rpc;
    try {
      b.fake.rpc = async () => ({ data: null, error: { message: 'TypeError: Failed to fetch' } });
      await expect(on(b, c => c.send(roomId, 'x', 300))).rejects.toMatchObject({ code: 'network' });
      b.fake.rpc = async () => { throw new TypeError('Failed to fetch'); };
      const err = await on(b, c => c.sync(roomId)).then(() => null, (e: unknown) => e);
      expect(err).toBeInstanceOf(b.c.ChatError);
      expect((err as { code: string }).code).toBe('network');
      // Before: 'fetch' (returned error) or a plain TypeError (''); all three fall to the same text.
      expect(friendlyError('network')).toBe(friendlyError('fetch'));
      expect(friendlyError('network')).toBe(friendlyError(''));
    } finally {
      b.fake.rpc = real;
    }
    // Server errors keep their codes: the page still redirects on not_signed_in, shows invite errors, etc.
    await expect(on(b, c => c.redeemInvite('no-such-token', 'x'))).rejects.toMatchObject({ code: 'invite_invalid' });
  });

  it('P3-Q3: after CHANNEL_ERROR the room channel is re-opened (setAuth again) and the page hears "subscribed" again; no new event kinds by default', async () => {
    const b = await browser('rt', crypto.randomUUID());
    type Ch = { cb: ((s: string) => void) | null; handlers: ((m: { event: string; payload: unknown }) => void)[] };
    const chans: Ch[] = [];
    const removed: Ch[] = [];
    const auth: string[] = [];
    type FakeCh = Ch & { on(t: string, f: unknown, h: Ch['handlers'][number]): FakeCh; subscribe(cb: (s: string) => void): FakeCh };
    // Swapped in on this browser's Supabase stand-in (the client reads these at call time).
    const rt = b.fake as unknown as { channel: () => FakeCh; removeChannel: (ch: Ch) => void; realtime: { setAuth: (t: string) => Promise<void> } };
    rt.channel = () => {
      const ch: FakeCh = {
        cb: null, handlers: [],
        on(_t, _f, h) { ch.handlers.push(h); return ch; },
        subscribe(cb) { ch.cb = cb; return ch; },
      };
      chans.push(ch);
      return ch;
    };
    rt.removeChannel = (ch) => { removed.push(ch); };
    rt.realtime.setAuth = async (t) => { auth.push(t); };
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const events: string[] = [];
      // Exactly the page's callback shape: (event) => ..., 'msg' pulls, anything else refreshes.
      const off = b.c.subscribe('00000000-0000-4000-8000-0000000000aa', (event: string) => { events.push(event); });
      await vi.advanceTimersByTimeAsync(0);
      expect(chans).toHaveLength(1);
      chans[0].cb!('SUBSCRIBED');
      chans[0].cb!('CHANNEL_ERROR');
      expect(removed).toEqual([chans[0]]);
      await vi.advanceTimersByTimeAsync(b.c.RESUBSCRIBE_DELAYS_MS[0]);
      expect(chans).toHaveLength(2);
      expect(auth).toEqual(['t', 't']);
      chans[1].cb!('SUBSCRIBED');
      chans[1].handlers.forEach(h => h({ event: 'msg', payload: {} }));
      expect(events).toEqual(['subscribed', 'subscribed', 'msg']);
      off();
      expect(removed).toEqual([chans[0], chans[1]]);
    } finally {
      vi.useRealTimers();
    }
  });
});
