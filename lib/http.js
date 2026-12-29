import { timingSafeEqual, createHash } from 'node:crypto';
const hash = s => createHash('sha256').update(s).digest();
export const json = (data, status = 200) => Response.json(data, { status });
export function guard(req) {
  const pass = process.env.APP_PASSWORD;
  if (!pass) return json({ error: 'Defina APP_PASSWORD na Vercel.' }, 500);
  if (!timingSafeEqual(hash(req.headers.get('x-app-password') || ''), hash(pass)))
    return json({ error: 'Senha de acesso incorreta. Ajuste em Configurações.' }, 401);
}
