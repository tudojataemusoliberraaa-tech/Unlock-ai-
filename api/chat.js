import { guard, json } from '../lib/http.js';
export const maxDuration = 60;

const providers = {
  deepseek: (messages, system) => ({
    key: process.env.DEEPSEEK_API_KEY,
    url: 'https://api.deepseek.com/chat/completions',
    headers: k => ({ authorization: `Bearer ${k}` }),
    body: { model: process.env.DEEPSEEK_MODEL || 'deepseek-flash', stream: true,
      messages: system ? [{ role: 'system', content: system }, ...messages] : messages },
    delta: e => e.choices?.[0]?.delta?.content
  }),
  claude: (messages, system) => ({
    key: process.env.ANTHROPIC_API_KEY,
    url: 'https://api.anthropic.com/v1/messages',
    headers: k => ({ 'x-api-key': k, 'anthropic-version': '2023-06-01' }),
    body: { model: process.env.CLAUDE_MODEL || 'claude-sonnet-5-6', max_tokens: 4096, stream: true,
      ...(system && { system }), messages },
    delta: e => e.delta?.type === 'text_delta' ? e.delta.text : ''
  })
};

export async function POST(req) {
  const denied = guard(req);
  if (denied) return denied;
  const { provider, messages, system = '' } = await req.json().catch(() => ({}));
  const valid = Object.hasOwn(providers, provider) && Array.isArray(messages) && messages.length &&
    messages.every(m => ['user', 'assistant'].includes(m.role) && typeof m.content === 'string' && m.content);
  if (!valid) return json({ error: 'Requisição inválida.' }, 400);

  const p = providers[provider](messages.map(({ role, content }) => ({ role, content })), String(system));
  if (!p.key) return json({ error: `Chave de API do ${provider} não configurada.` }, 500);

  const up = await fetch(p.url, { method: 'POST', signal: req.signal,
    headers: { 'content-type': 'application/json', ...p.headers(p.key) }, body: JSON.stringify(p.body) });
  if (!up.ok) return json({ error: `${provider} ${up.status}: ${(await up.text()).slice(0, 300)}` }, 502);

  let buffer = '';
  const enc = new TextEncoder();
  const stream = up.body.pipeThrough(new TextDecoderStream()).pipeThrough(new TransformStream({
    transform(chunk, out) {
      const lines = (buffer + chunk).split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        let event;
        try { event = JSON.parse(line.slice(5)); } catch { continue; }
        if (event.type === 'error') out.enqueue(enc.encode(`\n[Erro: ${event.error?.message}]`));
        const text = p.delta(event);
        if (text) out.enqueue(enc.encode(text));
      }
    }
  }));
  return new Response(stream, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}
