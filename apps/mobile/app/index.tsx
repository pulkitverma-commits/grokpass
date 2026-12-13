// Chats home (design 04). Rooms come from the core's myRooms(); pending joiners on rooms this phone
// owns are shown as "wants to join" rows with Let in. Refreshes on focus and when the app returns to
// the foreground. No message content is ever on this screen.
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, FlatList, Platform, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Avatar } from '../components/Avatar';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { useChat } from '../components/ChatProvider';
import { Field } from '../components/Field';
import { Icon } from '../components/Icon';
import { ListRow } from '../components/ListRow';
import { Logo } from '../components/Logo';
import { Notice } from '../components/Notice';
import { Screen } from '../components/Screen';
import { Segmented } from '../components/Segmented';
import { Text } from '../components/Text';
import { colors, radii, spacing, touchTarget } from '../theme';
import { KIND_NAME, KIND_SHORT, countdown, errorCode, roomTitle, shortId } from '@/lib/format';

type Chat = ReturnType<ReturnType<typeof useChat>['chat']>;
type Room = Awaited<ReturnType<Chat['myRooms']>>[number];
type Pending = { roomId: string; roomTitle: string; deviceId: string };
type Item = { t: 'pending'; p: Pending } | { t: 'room'; r: Room };

const kindIcon = (k: Room['kind']) => (k === 'secret' ? 'lock' : k === 'business' ? 'shield' : 'clock');

function QuickAction({ icon, title, description, onPress, testID }: { icon: 'link' | 'reply' | 'clock' | 'settings'; title: string; description: string; onPress: () => void; testID: string }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.quickAction, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={title} testID={testID}>
      <View style={styles.quickIcon}><Icon name={icon} size={22} color={colors.accentText} /></View>
      <Text variant="title" tone="heading" style={styles.quickTitle}>{title}</Text>
      <Text variant="meta" tone="muted" style={styles.quickDescription}>{description}</Text>
    </Pressable>
  );
}

function NavItem({ icon, label, selected, onPress, testID }: { icon: 'lock' | 'key' | 'settings'; label: string; selected?: boolean; onPress: () => void; testID: string }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.navItem, selected && styles.navItemOn, pressed && styles.pressed]} accessibilityRole="tab" accessibilityState={{ selected: !!selected }} accessibilityLabel={label} testID={testID}>
      <Icon name={icon} size={19} color={selected ? colors.accentText : colors.muted} />
      <Text variant="meta" style={{ color: selected ? colors.accentText : colors.muted }}>{label}</Text>
    </Pressable>
  );
}

// Honest copy per platform: Android blocks screenshots in chats (FLAG_SECURE); iOS cannot block them,
// it reports them, and everyone in the chat is told.
const SHOT_NOTE = Platform.select({ android: 'Screenshots are blocked in chats on this phone.', default: 'Screenshots in chats are flagged to everyone in the chat.' });

export default function ChatsScreen() {
  const router = useRouter();
  const { chat, guard } = useChat();
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread' | 'secrets'>('all');
  const [unreadByRoom, setUnreadByRoom] = useState<Record<string, number>>({});
  const [err, setErr] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [admitting, setAdmitting] = useState<string | null>(null);
  // Taken at each load so "ends in" is computed from one clock reading per refresh, not during render.
  const [now, setNow] = useState(() => Date.now());
  const loading = useRef(false);

  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      const list = await guard(() => chat().myRooms());
      setRooms(list);
      setNow(Date.now());
      setErr('');
      // Unread is derived from sealed local message metadata only. Bodies never enter this screen.
      const unread = await Promise.all(list.map(async (r) => {
        try {
          const messages = await chat().messages(r.id);
          return [r.id, messages.filter((m) => !m.mine && !m.alert && m.expiresAt === null).length] as const;
        } catch { return [r.id, 0] as const; }
      }));
      setUnreadByRoom(Object.fromEntries(unread));
      // Owners see who is waiting at the door. One members() call per owned room; errors just hide the row.
      const owned = list.filter((r) => r.role === 'owner' && r.memberState === 'active');
      const found = await Promise.all(owned.map(async (r) => {
        try {
          const ms = await chat().members(r.id);
          return ms.filter((m) => m.state === 'pending' && m.hasKeyPackage).map((m) => ({ roomId: r.id, roomTitle: roomTitle(r), deviceId: m.deviceId }));
        } catch { return []; }
      }));
      setPending(found.flat());
    } catch (e) {
      if (errorCode(e) === 'not_signed_in') router.replace('/welcome');
      else setErr('Chats couldn’t load. Check your connection and try again.');
    } finally {
      loading.current = false;
      setRefreshing(false);
    }
  }, [chat, guard, router]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void load(); });
    return () => sub.remove();
  }, [load]);

  async function letIn(p: Pending) {
    setAdmitting(p.deviceId);
    try {
      await guard(() => chat().admitPending(p.roomId, [p.deviceId]));
      setPending((cur) => cur.filter((x) => x.deviceId !== p.deviceId));
    } catch {
      setErr('Couldn’t let them in. Try again.');
    } finally {
      setAdmitting(null);
    }
  }

  const items = useMemo<Item[]>(() => {
    const q = query.trim().toLowerCase();
    const match = (r: Room) => {
      const textMatch = !q || roomTitle(r).toLowerCase().includes(q) || KIND_NAME[r.kind].toLowerCase().includes(q);
      const filterMatch = filter === 'all' || (filter === 'secrets' && r.kind === 'secret') || (filter === 'unread' && (unreadByRoom[r.id] ?? 0) > 0);
      return textMatch && filterMatch;
    };
    const ps: Item[] = q || filter !== 'all' ? [] : pending.map((p) => ({ t: 'pending', p }));
    const rs: Item[] = (rooms ?? []).filter(match).map((r) => ({ t: 'room', r }));
    return [...ps, ...rs];
  }, [rooms, pending, query, filter, unreadByRoom]);

  const header = (
    <View style={styles.top}>
      <Logo />
      <View style={styles.topActions}>
        <Pressable onPress={() => router.push('/join')} accessibilityRole="button" accessibilityLabel="Join with an invite link" style={styles.iconBtn} testID="chats.join">
          <Icon name="qr" size={22} color={colors.text} />
        </Pressable>
        <Pressable onPress={() => router.push('/secrets')} accessibilityRole="button" accessibilityLabel="Sent secrets" style={styles.iconBtn} testID="chats.sentSecrets">
          <Icon name="key" size={22} color={colors.text} />
        </Pressable>
        <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" accessibilityLabel="Settings" style={styles.iconBtn} testID="chats.settings">
          <Icon name="settings" size={22} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );

  return (
    <Screen
      testID="chats.screen"
      header={header}
      footer={
        <>
          <Text variant="meta" tone="muted" center>{SHOT_NOTE}</Text>
          <View style={styles.actions}>
            <Button title="One-time secret" variant="ghost" icon="key" block={false} style={styles.secretBtn} onPress={() => router.push('/secret')} testID="chats.secret" />
            <Button title="New chat" icon="plus" block={false} style={styles.newBtn} onPress={() => router.push('/new')} testID="chats.new" />
          </View>
          <View style={styles.nav} accessibilityRole="tablist">
            <NavItem icon="lock" label="Home" selected onPress={() => {}} testID="chats.nav.home" />
            <NavItem icon="key" label="Secrets" onPress={() => router.push('/secrets')} testID="chats.nav.secrets" />
            <NavItem icon="settings" label="Settings" onPress={() => router.push('/settings')} testID="chats.nav.settings" />
          </View>
        </>
      }
    >
      <View style={styles.introCard}>
        <View style={styles.introCopy}>
          <Text variant="label" tone="accent">PRIVATE BY DESIGN</Text>
          <Text variant="h1" tone="heading" accessibilityRole="header">Your quiet space for private conversations.</Text>
          <Text variant="sub" tone="muted">Create a secret, start a chat, and let every message disappear on your terms.</Text>
        </View>
        <View style={styles.introArt}>
          <View style={styles.introOrb} />
          <Icon name="shield" size={34} color={colors.accent} />
        </View>
      </View>
      <View style={styles.sectionHeading}>
        <View>
          <Text variant="label" tone="muted">YOUR SPACE</Text>
          <Text variant="display" tone="heading">Chats</Text>
        </View>
        <View style={styles.stepPill}><Text variant="meta" tone="accent">1 / 3</Text></View>
      </View>
      <View style={styles.subRow}>
        <Icon name="lock" size={14} color={colors.secure} />
        <Text variant="sub" tone="muted" style={styles.sub}>End-to-end encrypted. Gone when the timer runs out.</Text>
      </View>
      <View style={styles.quickGrid} accessibilityRole="menu" accessibilityLabel="OnePeek shortcuts">
        <QuickAction icon="link" title="Create Secret Link" description="Share once, then burn." onPress={() => router.push('/secret')} testID="chats.quick.secret" />
        <QuickAction icon="reply" title="Start Secret Chat" description="Talk without a trail." onPress={() => router.push('/new')} testID="chats.quick.chat" />
        <QuickAction icon="clock" title="History" description="See what happened." onPress={() => router.push('/secrets')} testID="chats.quick.history" />
        <QuickAction icon="settings" title="Settings" description="Make privacy yours." onPress={() => router.push('/settings')} testID="chats.quick.settings" />
      </View>
      <Field value={query} onChangeText={setQuery} placeholder="Search chats on this phone" accessibilityLabel="Search chats on this phone" autoCapitalize="none" autoCorrect={false} returnKeyType="search" clearButtonMode="while-editing" testID="chats.search" />
      <Segmented
        label="Chat filter"
        value={filter}
        onChange={setFilter}
        testID="chats.filter"
        options={[
          { value: 'all', label: 'All', testID: 'chats.filter.all' },
          { value: 'unread', label: 'Unread', testID: 'chats.filter.unread' },
          { value: 'secrets', label: 'Secrets', testID: 'chats.filter.secrets' },
        ]}
      />
      {err ? <View style={styles.err}><Notice tone="error" text={err} /></View> : null}
      <FlatList
        data={items}
        keyExtractor={(i) => (i.t === 'pending' ? `p:${i.p.deviceId}` : `r:${i.r.id}`)}
        style={styles.list}
        contentContainerStyle={items.length ? styles.listBody : styles.listEmpty}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.accent} />}
        ListEmptyComponent={
          rooms === null ? (
            <Text variant="sub" tone="muted" center>Loading…</Text>
          ) : query ? (
            <Text variant="sub" tone="muted" center testID="chats.noMatch">No chats match “{query}”.</Text>
          ) : filter !== 'all' ? (
            <View style={styles.empty} testID="chats.filterEmpty">
              <Icon name={filter === 'secrets' ? 'key' : 'eye'} size={30} color={colors.muted} />
              <Text variant="sub" tone="muted" center>{filter === 'secrets' ? 'No secret chats on this phone.' : 'You’re all caught up.'}</Text>
              <Button title="Show all chats" variant="ghost" block={false} onPress={() => setFilter('all')} testID="chats.showAll" />
            </View>
          ) : (
            <View style={styles.empty} testID="chats.empty">
              <Icon name="shield" size={30} color={colors.muted} />
              <Text variant="sub" tone="muted" center>No active chats on this device.</Text>
              <Button title="Start a chat" block={false} onPress={() => router.push('/new')} testID="chats.start" />
            </View>
          )
        }
        renderItem={({ item }) =>
          item.t === 'pending' ? (
            <ListRow
              style={styles.pendingRow}
              divider={false}
              leading={<Avatar icon="user" />}
              title={`Guest ${shortId(item.p.deviceId)} wants to join`}
              subtitle={`${item.p.roomTitle} · used your invite`}
              testID="chats.pending"
              trailing={<Button title="Let in" small block={false} busy={admitting === item.p.deviceId} onPress={() => letIn(item.p)} accessibilityLabel={`Let Guest ${shortId(item.p.deviceId)} into ${item.p.roomTitle}`} testID="chats.letIn" />}
            />
          ) : (
            <ListRow
              style={styles.roomRow}
              divider={false}
              leading={<Avatar icon={kindIcon(item.r.kind)} accent={item.r.kind === 'secret'} />}
              title={roomTitle(item.r)}
              subtitle={item.r.memberState === 'pending' ? 'Waiting to be let in' : `${KIND_NAME[item.r.kind]} · ends in ${countdown(new Date(item.r.expiresAt).getTime() - now)}`}
              trailing={unreadByRoom[item.r.id] ? <Badge label={`${unreadByRoom[item.r.id]} new`} tone="accent" icon="eye" /> : <Badge label={KIND_SHORT[item.r.kind]} tone={item.r.kind === 'secret' ? 'secure' : 'neutral'} icon="lock" />}
              onPress={() => router.push(`/room/${item.r.id}`)}
              accessibilityLabel={roomTitle(item.r)}
              accessibilityHint={item.r.memberState === 'pending' ? 'Waiting to be let in' : 'Opens the chat'}
              testID="chats.room"
            />
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: touchTarget },
  topActions: { flexDirection: 'row', gap: spacing.sm },
  iconBtn: { width: touchTarget, height: touchTarget, borderRadius: touchTarget / 2, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  introCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md, marginBottom: spacing.xl, padding: spacing.lg, borderRadius: 24, backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  introCopy: { flex: 1, gap: spacing.sm },
  introArt: { width: 72, height: 104, borderRadius: 24, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  introOrb: { position: 'absolute', width: 74, height: 74, borderRadius: 37, backgroundColor: '#DCD3FF', top: -22, right: -24 },
  sectionHeading: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  stepPill: { minWidth: 48, minHeight: 32, paddingHorizontal: spacing.sm, borderRadius: radii.pill, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.xs, marginBottom: spacing.lg },
  sub: { flex: 1 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
  quickAction: { width: '48%', minHeight: 112, padding: spacing.md, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, shadowColor: '#22184A', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  quickIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  quickTitle: { fontFamily: 'Questrial_400Regular' },
  quickDescription: { marginTop: 2 },
  err: { marginBottom: spacing.md },
  list: { flex: 1, marginHorizontal: -spacing.gutter },
  listBody: { paddingBottom: spacing.lg, gap: spacing.xs },
  listEmpty: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl },
  empty: { alignItems: 'center', gap: spacing.lg, padding: spacing.xl, marginHorizontal: spacing.gutter, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  pendingRow: { marginHorizontal: spacing.gutter, marginVertical: spacing.xs, borderRadius: radii.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.ghostBorder },
  roomRow: { marginHorizontal: spacing.gutter, borderRadius: radii.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  actions: { flexDirection: 'row', gap: spacing.sm },
  secretBtn: { flex: 1 },
  newBtn: { flex: 1.4 },
  nav: { flexDirection: 'row', padding: spacing.xs, borderRadius: radii.lg, backgroundColor: colors.fill, marginTop: spacing.xs },
  navItem: { flex: 1, minHeight: touchTarget, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: radii.md },
  navItemOn: { backgroundColor: colors.accent },
  pressed: { opacity: 0.8 },
});
