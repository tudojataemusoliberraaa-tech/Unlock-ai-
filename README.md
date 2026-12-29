# UNLOCK AI

## Publicar na Vercel
1. Extraia o zip e envie a pasta para um repositório no GitHub.
2. Na Vercel: Add New > Project > importe o repositório (Framework: Other).
3. Em Environment Variables, preencha os itens de `.env.example`.
4. Deploy. No site, abra Configurações e digite a mesma APP_PASSWORD.

Teste local: `npx vercel dev` (com um arquivo `.env`).

## Estrutura
- `public/`: interface e PWA
- `api/chat.js`: DeepSeek e Claude com streaming
- `api/manus.js`: tarefas do Manus (assíncronas)
- `lib/http.js`: senha de acesso

## Limites
Histórico e personalidades ficam no navegador de cada aparelho. Respostas longas param no limite de 60 s da função.
