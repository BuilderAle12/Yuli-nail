import { db, json, mkSession, session, checkPassword, secret, env, envReport } from './_lib.mjs';
export const config = { path: '/api/auth' };
const cookie = (v, age) => `sid=${v}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${age}`;

export default async (req, ctx) => {
  try {
    if (req.method === 'GET') { const s = session(req); return s ? json({ ok: true, csrf: s.c }) : json({ ok: false }, 401); }
    if (req.method === 'DELETE') return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
    if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

    const ip = ctx?.ip || req.headers.get('x-nf-client-connection-ip') || 'x', rl = db('ratelimit');
    const r = (await rl.get(ip, { type: 'json' })) || { n: 0, t: Date.now() };
    if (Date.now() - r.t > 15 * 6e4) { r.n = 0; r.t = Date.now(); }
    if (r.n >= 5) return json({ error: 'Demasiados intentos. Espera 15 minutos.' }, 429);

    if (!secret()) {
      console.error('[auth] SESSION_SECRET no visible en tiempo de ejecución:', JSON.stringify(envReport())); // ver Netlify → Logs → Functions → auth
      return json({ error: 'Falta la variable SESSION_SECRET en Netlify' }, 500);
    }
    const { email, password } = await req.json().catch(() => ({}));
    const adminEmail = env('ADMIN_EMAIL').trim().toLowerCase();
    const ok = typeof email === 'string' && !!adminEmail && email.trim().toLowerCase() === adminEmail && checkPassword(password) && !!secret();
    if (!ok) { r.n++; await rl.setJSON(ip, r); return json({ error: 'Credenciales incorrectas' }, 401); }
    await rl.delete(ip);
    const s = mkSession();
    return json({ ok: true, csrf: s.csrf }, 200, { 'Set-Cookie': cookie(s.cookie, 28800) });
  } catch (e) { console.error(e); return json({ error: 'Error del servidor' }, 500); }
};
