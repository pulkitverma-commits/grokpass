import { NextResponse } from 'next/server';

const SITE = 'https://onepeek.io';
const PROTOCOL = '2026-07-28';

const TOOLS = [
  { name: 'onepeek_get_info', description: 'Explain OnePeek, zero-knowledge secret sharing, and Secret Chat without handling secret values.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true } },
  { name: 'onepeek_prepare_share', description: 'Return the safest next step for sharing a password, note, Wi-Fi detail, photo, or file with OnePeek.', inputSchema: { type: 'object', properties: { kind: { type: 'string', description: 'Optional content category such as password, file, wifi, or note.' } }, additionalProperties: false }, annotations: { readOnlyHint: true } },
  { name: 'onepeek_start_secret_chat', description: 'Return the OnePeek Secret Chat entry point.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true } },
  { name: 'onepeek_get_developer_docs', description: 'Return OnePeek developer, API, and MCP documentation links.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true } },
];

type RpcRequest = { id?: string | number | null; method?: string; params?: Record<string, unknown> };
type RpcResult = Record<string, unknown>;

function result(id: RpcRequest['id'], value: RpcResult) {
  return NextResponse.json({ jsonrpc: '2.0', id: id ?? null, result: value });
}

function error(id: RpcRequest['id'], code: number, message: string) {
  return NextResponse.json({ jsonrpc: '2.0', id: id ?? null, error: { code, message } }, { status: 400 });
}

function textResult(text: string) {
  return { content: [{ type: 'text', text }], structuredContent: { text } };
}

function toolCall(name: string, params: Record<string, unknown>) {
  switch (name) {
    case 'onepeek_get_info':
      return textResult('OnePeek is zero-knowledge secret sharing. Secrets are encrypted in the browser with AES-GCM, the server stores ciphertext only, the key remains in the URL fragment, and the secret burns after its configured views or expiry. Start sharing at https://onepeek.io/#send or open Secret Chat at https://onepeek.io/chat/new.');
    case 'onepeek_prepare_share': {
      const kind = typeof params.kind === 'string' && params.kind.trim() ? params.kind.trim() : 'secret';
      return textResult(`To share a ${kind} safely, open ${SITE}/#send, enter it locally, create the encrypted link, and share only that link. Never paste the ${kind} into an AI agent or ordinary chat. OnePeek keeps the decryption key in the URL fragment.`);
    }
    case 'onepeek_start_secret_chat':
      return textResult(`Start an end-to-end encrypted conversation at ${SITE}/chat/new. Guests can join from a link, messages can disappear on a timer, and the chat can be burned in one tap.`);
    case 'onepeek_get_developer_docs':
      return textResult(`Developer docs: ${SITE}/developers\nMCP connection page: ${SITE}/mcp\nProduct integrations: ${SITE}/integrations`);
    default:
      return null;
  }
}

export async function GET() {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OnePeek MCP</title><style>body{margin:0;background:#fff;color:#15120f;font:16px system-ui,sans-serif}main{max-width:920px;margin:0 auto;padding:72px 24px}a{color:#8d1267}h1{font-size:clamp(42px,8vw,84px);line-height:.96;letter-spacing:-.05em;margin:18px 0 26px}p{color:#465969;line-height:1.7;max-width:720px}.card{border:1px solid #d5dfe8;border-radius:18px;padding:22px;margin-top:24px;background:#fff;box-shadow:0 8px 28px rgba(21,18,15,.05)}code{font:14px ui-monospace,monospace;color:#253441;word-break:break-all}.eyebrow{font:12px ui-monospace,monospace;letter-spacing:.14em;color:#15120f}</style></head><body><main><span class="eyebrow">ONEPEEK · MCP SERVER</span><h1>Give AI agents a safer way to help.</h1><p>Connect an MCP-compatible agent to OnePeek for product guidance, secure-sharing instructions, Secret Chat entry points, and developer documentation. The tools never accept plaintext passwords, API keys, files, or private notes.</p><div class="card"><strong>Server endpoint</strong><p><code>https://onepeek.io/mcp</code></p><p>Use MCP protocol ${PROTOCOL}. The endpoint supports <code>server/discover</code>, <code>initialize</code>, <code>tools/list</code>, <code>tools/call</code>, and <code>ping</code>.</p></div><div class="card"><strong>Available tools</strong><p>onepeek_get_info · onepeek_prepare_share · onepeek_start_secret_chat · onepeek_get_developer_docs</p></div><p><a href="/developers">Developer docs</a> · <a href="/integrations">Integrations</a> · <a href="/">Back to OnePeek</a></p></main></body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as RpcRequest | null;
  if (!body?.method) return error(body?.id, -32600, 'Invalid JSON-RPC request.');
  if (body.method === 'ping') return result(body.id, {});
  if (body.method === 'server/discover') return result(body.id, { supportedVersions: [PROTOCOL], capabilities: { tools: {} }, serverInfo: { name: 'onepeek', version: '1.0.0' } });
  if (body.method === 'initialize') return result(body.id, { protocolVersion: PROTOCOL, capabilities: { tools: {} }, serverInfo: { name: 'onepeek', version: '1.0.0' }, instructions: 'Use OnePeek tools for product guidance and safe navigation. Never send plaintext secrets.' });
  if (body.method === 'tools/list') return result(body.id, { tools: TOOLS });
  if (body.method === 'tools/call') {
    const name = typeof body.params?.name === 'string' ? body.params.name : '';
    const params = body.params?.arguments && typeof body.params.arguments === 'object' ? body.params.arguments as Record<string, unknown> : {};
    const value = toolCall(name, params);
    if (!value) return error(body.id, -32602, `Unknown tool: ${name}`);
    return result(body.id, value);
  }
  return error(body.id, -32601, `Method not found: ${body.method}`);
}
