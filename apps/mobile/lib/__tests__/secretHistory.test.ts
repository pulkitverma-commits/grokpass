import { burnSentSecret, listSentSecrets } from '../secretHistory';

jest.mock('../chat', () => ({ getSupabase: jest.fn() }));

const { getSupabase } = jest.requireMock('../chat') as { getSupabase: jest.Mock };

function supabaseMock(rows: unknown[] = []) {
  const query: { select: jest.Mock; order: jest.Mock; limit: jest.Mock } = {
    select: jest.fn(() => query),
    order: jest.fn(() => query),
    limit: jest.fn(async () => ({ data: rows, error: null })),
  };
  const remove = jest.fn(async () => ({ data: null, error: null }));
  const rpc = jest.fn().mockResolvedValue({ data: [{ burned: true, file_path: 'f/secret.bin' }], error: null });
  const sb = {
    from: jest.fn(() => query),
    rpc,
    storage: { from: jest.fn(() => ({ remove })) },
  };
  return { sb, query, remove };
}

beforeEach(() => getSupabase.mockReset());

test('maps sender metadata into explicit history states', async () => {
  const { sb, query } = supabaseMock([
    { id: 'active', kind: 'text', created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 60_000).toISOString(), max_views: 1, views_used: 0 },
    { id: 'opened', kind: 'file', created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 60_000).toISOString(), max_views: 1, views_used: 1, opened_at: new Date().toISOString() },
    { id: 'expired', kind: 'text', created_at: new Date().toISOString(), expires_at: new Date(Date.now() - 60_000).toISOString() },
    { id: 'burned', kind: 'text', created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 60_000).toISOString(), burned_at: new Date().toISOString() },
  ]);
  getSupabase.mockReturnValue(sb);
  const rows = await listSentSecrets();
  expect(query.select).toHaveBeenCalledWith('*');
  expect(rows.map((row) => [row.id, row.status])).toEqual([
    ['active', 'active'], ['opened', 'opened'], ['expired', 'expired'], ['burned', 'burned'],
  ]);
});

test('burns through the owner RPC and cleans up an encrypted file object', async () => {
  const { sb, remove } = supabaseMock();
  getSupabase.mockReturnValue(sb);
  await burnSentSecret('secret-id');
  expect(sb.rpc).toHaveBeenCalledWith('burn_secret', { p_id: 'secret-id' });
  expect(remove).toHaveBeenCalledWith(['f/secret.bin']);
});

test('does not claim a burn when the owner RPC says the secret is gone', async () => {
  const { sb } = supabaseMock();
  sb.rpc.mockResolvedValueOnce({ data: [{ burned: false, file_path: null }], error: null });
  getSupabase.mockReturnValue(sb);
  await expect(burnSentSecret('secret-id')).rejects.toMatchObject({ code: 'secret_not_active' });
});
