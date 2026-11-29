import { NextResponse } from 'next/server';

type RequestBody = { message?: unknown };
type ProviderResponse = {
  output_text?: string;
  output?: Array<{ content?: Array<{ text?: string }> }>;
};

const SYSTEM_PROMPT = `You are the OnePeek product agent. Explain OnePeek clearly and accurately: it encrypts secrets in the browser with AES-GCM, stores ciphertext only, keeps the decryption key in the URL fragment, and burns secrets after their configured views or expiry. Explain Secret Chat, the Android app, teams, and developer/MCP integrations. Never ask for or repeat passwords, API keys, private notes, or other secret values. If a user wants to share a secret, direct them to https://onepeek.io/#send.`;

function fallback(message: string) {
  const normalized = message.toLowerCase();
  if (/(secret chat|chat)/.test(normalized)) return 'Start Secret Chat at https://onepeek.io/chat/new. Guests can join from a link, messages can disappear on a timer, and the whole conversation can be burned in one tap.';
  if (/(android|phone|app)/.test(normalized)) return 'The signed Android app is available at https://onepeek.io/download. You can also use Secret Chat directly in the browser.';
  if (/(team|company|business|sales)/.test(normalized)) return 'OnePeek is designed for teams that need secure handoffs without passwords living in chat history. See team plans at https://onepeek.io/pricing or contact secret@onepeek.io.';
  if (/(api|mcp|agent|developer|integration)/.test(normalized)) return 'Developer and agent access is documented at https://onepeek.io/developers and https://onepeek.io/mcp. The MCP tools provide product guidance and safe navigation; they never accept plaintext secrets.';
  if (/(how|safe|encrypt|protect|zero knowledge|secure)/.test(normalized)) return 'OnePeek encrypts in your browser before upload. The server stores ciphertext only; the decryption key remains in the link fragment, and the secret is deleted after it is opened or expires.';
  return 'OnePeek creates encrypted, one-time links for passwords, notes, Wi-Fi details, photos, and files. Start at https://onepeek.io/#send — and never paste the real secret into this agent.';
}

function providerText(data: ProviderResponse) {
  if (data.output_text?.trim()) return data.output_text.trim();
  return data.output?.flatMap(item => item.content || []).map(item => item.text || '').join('').trim() || '';
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as RequestBody;
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, 1200) : '';
  if (!message) return NextResponse.json({ error: 'Ask a question first.' }, { status: 400 });

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return NextResponse.json({ answer: fallback(message), provider: 'onepeek-fallback' });

  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: process.env.OPENAI_MODEL || 'gpt-4o-mini', input: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: message }], max_output_tokens: 280 }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) throw new Error(`Agent provider returned ${response.status}`);
    const data = await response.json() as ProviderResponse;
    return NextResponse.json({ answer: providerText(data) || fallback(message), provider: 'openai' });
  } catch {
    return NextResponse.json({ answer: fallback(message), provider: 'onepeek-fallback' });
  }
}
