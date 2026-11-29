// Sender-only secret history. This module reads metadata from `secret_log` and never reads the
// encrypted payload or the key. The same row is used by the web dashboard, so the app and web stay
// consistent about active, opened, expired and burned links.
import { getSupabase } from './chat';

export type SecretHistoryStatus = 'active' | 'opened' | 'expired' | 'burned';

export type SecretHistoryRow = {
  id: string;
  kind: 'text' | 'file';
  size: number | null;
  recipient: string | null;
  shareLocation: boolean;
  createdAt: string;
  expiresAt: string;
  openedAt: string | null;
  lastOpenedAt: string | null;
  viewsUsed: number;
  maxViews: number;
  burnedAt: string | null;
  openCity: string | null;
  openRegion: string | null;
  openCountry: string | null;
  openArea: string | null;
  openSource: 'device' | 'network' | null;
  status: SecretHistoryStatus;
};

type RawHistoryRow = {
  id?: unknown;
  kind?: unknown;
  size?: unknown;
  recipient?: unknown;
  share_location?: unknown;
  created_at?: unknown;
  expires_at?: unknown;
  opened_at?: unknown;
  last_opened_at?: unknown;
  views_used?: unknown;
  max_views?: unknown;
  burned_at?: unknown;
  open_city?: unknown;
  open_region?: unknown;
  open_country?: unknown;
  open_area?: unknown;
  open_source?: unknown;
};

function text(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

function number(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function statusOf(row: RawHistoryRow, now: number): SecretHistoryStatus {
  if (text(row.burned_at)) return 'burned';
  const opened = text(row.opened_at);
  const used = number(row.views_used, opened ? 1 : 0);
  const max = Math.max(1, number(row.max_views, 1));
  if (opened && used >= max) return 'opened';
  if (typeof row.expires_at === 'string' && Date.parse(row.expires_at) <= now) return 'expired';
  return 'active';
}

function mapRow(row: RawHistoryRow, now: number): SecretHistoryRow | null {
  const id = text(row.id);
  const createdAt = text(row.created_at);
  const expiresAt = text(row.expires_at);
  if (!id || !createdAt || !expiresAt) return null;
  return {
    id,
    kind: row.kind === 'file' ? 'file' : 'text',
    size: typeof row.size === 'number' ? row.size : null,
    recipient: text(row.recipient),
    shareLocation: row.share_location === true,
    createdAt,
    expiresAt,
    openedAt: text(row.opened_at),
    lastOpenedAt: text(row.last_opened_at),
    viewsUsed: number(row.views_used, row.opened_at ? 1 : 0),
    maxViews: Math.max(1, number(row.max_views, 1)),
    burnedAt: text(row.burned_at),
    openCity: text(row.open_city),
    openRegion: text(row.open_region),
    openCountry: text(row.open_country),
    openArea: text(row.open_area),
    openSource: row.open_source === 'device' || row.open_source === 'network' ? row.open_source : null,
    status: statusOf(row, now),
  };
}

function configuredClient() {
  const supabase = getSupabase();
  if (!supabase) throw Object.assign(new Error('not_configured'), { code: 'not_configured' });
  return supabase;
}

/** Lists sender metadata only. Ciphertext and decryption keys are never returned by this query. */
export async function listSentSecrets(): Promise<SecretHistoryRow[]> {
  const supabase = configuredClient();
  const { data, error } = await supabase
    .from('secret_log')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw Object.assign(new Error('history_failed'), { code: 'history_failed', cause: error });
  const now = Date.now();
  return ((data ?? []) as RawHistoryRow[]).map((row) => mapRow(row, now)).filter((row): row is SecretHistoryRow => !!row);
}

/** Burns the live secret through the owner-only RPC. A file's encrypted object is then removed. */
export async function burnSentSecret(id: string): Promise<void> {
  const supabase = configuredClient();
  const { data, error } = await supabase.rpc('burn_secret', { p_id: id });
  if (error) throw Object.assign(new Error('burn_failed'), { code: 'burn_failed', cause: error });
  const result = (Array.isArray(data) ? data[0] : data) as { burned?: boolean; file_path?: string | null } | null;
  if (!result?.burned) throw Object.assign(new Error('secret_not_active'), { code: 'secret_not_active' });
  if (result.file_path) {
    // The RPC has already made the secret unavailable. Storage cleanup is best effort, matching the
    // web dashboard: a transient cleanup failure must not tell the sender that the burn failed.
    await supabase.storage.from('secrets').remove([result.file_path]).catch(() => undefined);
  }
}
