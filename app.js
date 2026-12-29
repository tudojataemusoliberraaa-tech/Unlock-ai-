const $ = id => document.getElementById(id);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const store = (k, v) => localStorage.setItem(k, JSON.stringify(v));

let personas = load('personas', [
  { name: 'Assistente', prompt: 'Você é o assistente UNLOCK AI. Responda em português, com clareza.' },
  { name: 'Programador', prompt: 'Você é um engenheiro de software sênior. Entregue código funcional e explique o essencial.' },
  { name: 'Criativo', prompt: 'Você é um parceiro criativo. Proponha ideias originais e variadas.' }
]);
let chats = load('chats', []);
let current = null, busy = false;

const save = () => store('chats', chats);
const headers = () => ({ 'content-type': 'application/json', 'x-app-password': load('password', '') });
async function api(url, options = {}) {
  const res = await fetch(url, { ...options, headers: headers() });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Erro ${res.status}`);
  return res;
}
function el(tag, text, cls = '') {
  const node = document.createElement(tag);
  node.textContent = text; node.className = cls;
  return node;
}

function render() {
  $('history').replaceChildren(...chats.map(c => {
    const row = el('div', ''), open = el('button', c.title, c === current ? 'active' : ''), del = el('button', '×');
    del.ariaLabel = 'Excluir conversa';
    open.onclick = () => { current = c; $('model').value = c.model; document.body.classList.remove('open'); render(); };
    del.onclick = () => {
      if (busy || !confirm('Excluir esta conversa?')) return;
      chats = chats.filter(x => x !== c); if (current === c) current = null; save(); render();
    };
    row.append(open, del); return row;
  }));
  document.body.dataset.model = $('model').value;
  $('chat').replaceChildren(...(current
    ? current.messages.map(m => el('p', m.content, `msg ${m.role}`))
    : [el('p', 'Escolha o modelo e a personalidade e envie a primeira mensagem.', 'empty')]));
  $('chat').scrollTop = $('chat').scrollHeight;
}

function fillPersonas() {
  for (const id of ['persona', 'edit']) {
    const value = $(id).value;
    $(id).replaceChildren(...personas.map((p, i) => new Option(p.name, i)));
    if (personas[value]) $(id).value = value;
  }
}

async function askManus(chat, reply, content, system, update) {
  const first = !chat.taskId;
  const res = await api('/api/manus', { method: 'POST', body: JSON.stringify({
    taskId: chat.taskId, content: first && system ? `${system}\n\n${content}` : content }) });
  chat.taskId = (await res.json()).taskId; save();
  update('Manus está trabalhando…');
  for (let i = 0; i < 200; i++) {
    await new Promise(r => setTimeout(r, 4000));
    const data = await (await api(`/api/manus?task_id=${encodeURIComponent(chat.taskId)}`)).json();
    if (data.error) throw new Error(data.error);
    update(data.text || 'Manus está trabalhando…');
    if (data.status === 'stopped') return;
    if (data.status === 'error') throw new Error('A tarefa do Manus falhou.');
    if (data.status === 'waiting') return update(`${data.text}\n\n(O Manus aguarda resposta. Responda aqui ou, se pedir confirmação de ação, abra manus.im.)`);
  }
  update(`${reply.content}\n\nTarefa ainda em execução. Acompanhe em manus.im.`);
}

$('form').onsubmit = async e => {
  e.preventDefault();
  const content = $('input').value.trim();
  if (!content || busy) return;
  const model = $('model').value;
  if (!current) { current = { title: content.slice(0, 40), model, messages: [] }; chats.unshift(current); }
  const chat = current;
  chat.model = model;
  chat.messages.push({ role: 'user', content });
  // falhas não entram no contexto enviado aos modelos
  const context = chat.messages.filter(m => !m.failed).slice(-30).map(({ role, content }) => ({ role, content }));
  const reply = { role: 'assistant', content: '…' };
  chat.messages.push(reply);
  busy = $('send').disabled = true; $('input').value = ''; save(); render();
  const update = text => {
    reply.content = text;
    if (current === chat) { $('chat').lastChild.textContent = text; $('chat').scrollTop = $('chat').scrollHeight; }
  };
  const system = personas[$('persona').value]?.prompt || '';
  try {
    if (model === 'manus') await askManus(chat, reply, content, system, update);
    else {
      const res = await api('/api/chat', { method: 'POST', body: JSON.stringify({ provider: model, system, messages: context }) });
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let text = '';
      for (let r; !(r = await reader.read()).done;) update(text += r.value);
      if (!text) throw new Error('O modelo não retornou texto.');
    }
  } catch (err) { reply.failed = true; update(`Não foi possível responder. ${err.message}`); }
  busy = $('send').disabled = false; save();
};

$('input').onkeydown = e => {
  if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) { e.preventDefault(); $('form').requestSubmit(); }
};
$('new').onclick = () => { current = null; document.body.classList.remove('open'); render(); };
$('menu').onclick = e => { e.stopPropagation(); document.body.classList.toggle('open'); };
document.querySelector('main').onclick = () => document.body.classList.remove('open');
$('model').onchange = () => { document.body.dataset.model = $('model').value; };

const showPersona = () => { const p = personas[$('edit').value]; $('pname').value = p.name; $('prompt').value = p.prompt; };
$('openSettings').onclick = () => {
  fillPersonas(); $('edit').value = $('persona').value; showPersona();
  $('password').value = load('password', ''); $('settings').showModal();
};
$('edit').onchange = showPersona;
$('add').onclick = () => { personas.push({ name: 'Nova personalidade', prompt: '' }); fillPersonas(); $('edit').value = personas.length - 1; showPersona(); };
$('del').onclick = () => { if (personas.length > 1) { personas.splice($('edit').value, 1); store('personas', personas); fillPersonas(); showPersona(); } };
$('save').onclick = () => {
  personas[$('edit').value] = { name: $('pname').value || 'Sem nome', prompt: $('prompt').value };
  store('personas', personas); store('password', $('password').value); fillPersonas();
};

fillPersonas(); render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
