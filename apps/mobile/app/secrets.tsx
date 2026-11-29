// Sender history: safe metadata for links created from this account. It deliberately never shows
// secret content, keys or ciphertext; a live row can only be revoked through the owner-only RPC.
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Header } from '../components/Header';
import { Icon, type IconName } from '../components/Icon';
import { ListRow } from '../components/ListRow';
import { Notice } from '../components/Notice';
import { Screen } from '../components/Screen';
import { Sheet } from '../components/Sheet';
import { Text } from '../components/Text';
import { colors, radii, spacing } from '../theme';
import { errorCode } from '@/lib/format';
import { burnSentSecret, listSentSecrets, type SecretHistoryRow, type SecretHistoryStatus } from '@/lib/secretHistory';

const STATUS_LABEL: Record<SecretHistoryStatus, string> = {
  active: 'Active', opened: 'Opened', expired: 'Expired', burned: 'Revoked',
};
const STATUS_TONE: Record<SecretHistoryStatus, 'secure' | 'accent' | 'neutral' | 'danger'> = {
  active: 'secure', opened: 'accent', expired: 'neutral', burned: 'danger',
};

function kindIcon(kind: SecretHistoryRow['kind']): IconName {
  return kind === 'file' ? 'file' : 'key';
}

function when(iso: string): string {
  const value = new Date(iso);
  return Number.isNaN(value.getTime()) ? 'Unknown date' : value.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function sizeLabel(size: number | null): string {
  if (size == null) return 'Text secret';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function locationLabel(row: SecretHistoryRow): string | null {
  const parts = [row.openCity, row.openRegion, row.openCountry].filter(Boolean);
  return parts.length ? parts.join(', ') : null;
}

export default function SentSecretsScreen() {
  const router = useRouter();
  const [rows, setRows] = useState<SecretHistoryRow[] | null>(null);
  const [selected, setSelected] = useState<SecretHistoryRow | null>(null);
  const [confirmBurn, setConfirmBurn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      setErr('');
      setRows(await listSentSecrets());
    } catch (e) {
      const code = errorCode(e);
      setRows([]);
      setErr(code === 'not_configured' ? 'Sent secrets need an account connection.' : 'Sent secrets couldn’t load. Check your connection and try again.');
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  function openDetails(row: SecretHistoryRow) {
    setSelected(row);
    setConfirmBurn(false);
  }

  async function burn() {
    if (!selected || selected.status !== 'active') return;
    setBusy(true);
    setErr('');
    try {
      await burnSentSecret(selected.id);
      const next: SecretHistoryRow = { ...selected, status: 'burned', burnedAt: new Date().toISOString() };
      setRows((current) => current?.map((row) => row.id === next.id ? next : row) ?? current);
      setSelected(next);
      setConfirmBurn(false);
    } catch (e) {
      const code = errorCode(e);
      setErr(code === 'secret_not_active' ? 'That secret is no longer active.' : 'Couldn’t revoke this secret. Try again.');
      void load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      scroll
      header={<Header title="Sent secrets" testID="secrets.back" />}
      contentStyle={styles.content}
      testID="secrets.screen"
    >
      <View style={styles.intro}>
        <View style={styles.introIcon}><Icon name="shield" size={24} color={colors.secure} /></View>
        <View style={styles.introCopy}>
          <Text variant="title" tone="heading">Private link history</Text>
          <Text variant="sub" tone="muted">Only delivery details live here. Secret content and keys stay off the history screen.</Text>
        </View>
      </View>
      {err ? <Notice tone="error" text={err} testID="secrets.error" /> : null}
      {rows === null ? <Text variant="sub" tone="muted" center>Loading…</Text> : null}
      {rows?.length === 0 ? (
        <View style={styles.empty} testID="secrets.empty">
          <Icon name="key" size={30} color={colors.muted} />
          <Text variant="title" tone="heading" center>No sent secrets yet</Text>
          <Text variant="sub" tone="muted" center>Create a one-time link and it will appear here with its status.</Text>
          <Button title="Create a secret" onPress={() => router.push('/secret')} testID="secrets.create" />
        </View>
      ) : null}
      {rows?.map((row) => (
        <ListRow
          key={row.id}
          leading={<View style={styles.rowIcon}><Icon name={kindIcon(row.kind)} size={20} color={row.status === 'burned' ? colors.danger : colors.secure} /></View>}
          title={row.recipient || (row.kind === 'file' ? 'File secret' : 'Text secret')}
          subtitle={`${sizeLabel(row.size)} · ${when(row.createdAt)}`}
          trailing={<Badge label={STATUS_LABEL[row.status]} tone={STATUS_TONE[row.status]} testID={`secrets.status.${row.id}`} />}
          onPress={() => openDetails(row)}
          accessibilityHint="Opens secret delivery details"
          testID={`secrets.row.${row.id}`}
          divider={false}
          style={styles.row}
        />
      ))}
      <Button title="Create a new secret" variant="ghost" icon="key" onPress={() => router.push('/secret')} testID="secrets.new" />

      <Sheet open={!!selected} onClose={() => { setSelected(null); setConfirmBurn(false); }} title="Secret details" testID="secrets.detail">
        {selected ? (
          <View style={styles.detail}>
            <View style={styles.detailTop}>
              <View style={styles.detailIcon}><Icon name={kindIcon(selected.kind)} size={24} color={colors.secure} /></View>
              <View style={styles.detailTitle}><Text variant="h2" tone="heading">{selected.recipient || 'Unlabelled secret'}</Text><Badge label={STATUS_LABEL[selected.status]} tone={STATUS_TONE[selected.status]} /></View>
            </View>
            <View style={styles.metaBox}>
              <Detail label="Type" value={selected.kind === 'file' ? `File · ${sizeLabel(selected.size)}` : 'Text'} />
              <Detail label="Created" value={when(selected.createdAt)} />
              <Detail label="Expires" value={when(selected.expiresAt)} />
              <Detail label="Views" value={`${selected.viewsUsed} of ${selected.maxViews} used`} />
              {selected.openedAt ? <Detail label="Last opened" value={when(selected.lastOpenedAt || selected.openedAt)} /> : null}
              {locationLabel(selected) ? <Detail label="Opened near" value={locationLabel(selected)!} /> : null}
            </View>
            {selected.status === 'active' ? (
              confirmBurn ? (
                <View style={styles.confirm}>
                  <Notice tone="error" icon="alert" text="Revoking permanently disables this link. Its secret content will no longer be available." />
                  <Button title={busy ? 'Revoking…' : 'Revoke secret'} variant="destructive" busy={busy} onPress={() => void burn()} testID="secrets.revoke.confirm" />
                  <Button title="Keep active" variant="ghost" disabled={busy} onPress={() => setConfirmBurn(false)} testID="secrets.revoke.cancel" />
                </View>
              ) : <Button title="Revoke this secret" variant="destructive" icon="ban" onPress={() => setConfirmBurn(true)} testID="secrets.revoke" />
            ) : <Text variant="meta" tone="muted">This link is no longer active. It cannot be reopened or revoked again.</Text>}
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <View style={styles.detailRow}><Text variant="meta" tone="muted">{label}</Text><Text variant="sub" tone="heading" style={styles.detailValue}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  content: { gap: spacing.md },
  intro: { flexDirection: 'row', gap: spacing.md, padding: spacing.lg, borderRadius: radii.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  introIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.secureSoft, alignItems: 'center', justifyContent: 'center' },
  introCopy: { flex: 1, gap: 4 },
  empty: { alignItems: 'center', gap: spacing.md, padding: spacing.xxl, marginTop: spacing.lg, borderRadius: radii.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  row: { borderRadius: radii.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  rowIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.secureSoft },
  detail: { gap: spacing.lg },
  detailTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  detailIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.secureSoft },
  detailTitle: { flex: 1, gap: spacing.sm },
  metaBox: { gap: spacing.md, padding: spacing.lg, borderRadius: radii.lg, backgroundColor: colors.fill },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.lg },
  detailValue: { flex: 1, textAlign: 'right' },
  confirm: { gap: spacing.sm },
});
