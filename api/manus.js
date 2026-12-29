import { guard, json } from '../lib/http.js';

async function manus(path, body) {
  if (!process.env.MANUS_API_KEY) throw new Error('MANUS_API_KEY não configurada.');
  const res = await fetch(`https://api.manus.ai/v2/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-manus-api-key': process.env.MANUS_API_KEY, 'content-type': 'application/json' },
    body: body && JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok || data.ok === false) throw new Error(data.error?.message || `Manus ${res.status}`);
  return data;
}

// Cria uma tarefa ou continua uma existente
export async function POST(req) {
  const denied = guard(req);
  if (denied) return denied;
  try {
    const { taskId, content } = await req.json();
    if (!content) return json({ error: 'Mensagem vazia.' }, 400);
    const data = await manus(taskId ? 'task.sendMessage' : 'task.create',
      { ...(taskId && { task_id: taskId }), message: { content } });
    return json({ taskId: taskId || data.task_id });
  } catch (e) { return json({ error: e.message }, 502); }
}

// Consulta o andamento da resposta atual
export async function GET(req) {
  const denied = guard(req);
  if (denied) return denied;
  try {
    const id = new URL(req.url, 'http://x').searchParams.get('task_id') || '';
    const { messages = [] } = await manus(`task.listMessages?task_id=${encodeURIComponent(id)}&order=desc&limit=100`);
    let status, error;
    const texts = [];
    for (const m of messages) {
      if (m.type === 'user_message') break;
      if (m.type === 'status_update') status ||= m.status_update.agent_status;
      if (m.type === 'error_message') error = m.error_message.content;
      if (m.type === 'assistant_message') {
        const a = m.assistant_message;
        const files = (a.attachments || []).map(f => `${f.filename}: ${f.url}`);
        texts.unshift([a.content, ...files].filter(Boolean).join('\n'));
      }
    }
    return json({ status: status || 'running', text: texts.join('\n\n'), error });
  } catch (e) { return json({ error: e.message }, 502); }
}
