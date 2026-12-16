import { getStore } from '@netlify/blobs';
import crypto from 'node:crypto';

export const TZ = 'America/Guatemala'; // UTC-6 fijo, sin horario de verano
export const db = (n) => getStore({ name: n, consistency: 'strong' });
export const json = (b, s = 200, h = {}) => {
  const r = new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  for (const [k, v] of Object.entries(h)) r.headers.append(k, v);
  return r;
};

/* ---------- sesiones (HMAC) y CSRF ---------- */
// Lectura ÚNICA de variables de entorno para todas las funciones: process.env y, como respaldo, la API oficial Netlify.env
export const env = (k) => {
  let v = process.env[k];
  if (v === undefined || v === '') { try { v = globalThis.Netlify?.env?.get(k) ?? v; } catch { /* sin API Netlify (p. ej. pruebas locales) */ } }
  return typeof v === 'string' ? v : '';
};
// Si no defines SESSION_SECRET se deriva de la contraseña (cambiarla cierra las sesiones abiertas)
export const secret = () => env('SESSION_SECRET').trim() || (env('ADMIN_PASSWORD') ? crypto.createHash('sha256').update('ns|' + env('ADMIN_PASSWORD')).digest('hex') : '');
// Solo para logs del servidor: nombres y presencia, NUNCA valores
export function envReport() {
  const names = Object.keys(process.env);
  const known = ['SESSION_SECRET', 'ADMIN_EMAIL', 'ADMIN_PASSWORD', 'ADMIN_PASSWORD_HASH'];
  return {
    netlifyApi: typeof globalThis.Netlify?.env?.get === 'function',
    context: process.env.CONTEXT || process.env.NETLIFY_CONTEXT || null,
    envCount: names.length,
    present: Object.fromEntries(known.map((k) => [k, !!env(k)])),
    sessionSecretLength: env('SESSION_SECRET').length,
    similarNames: names.filter((n) => /sess|secret/i.test(n) && n !== 'SESSION_SECRET').map((n) => JSON.stringify(n)),
    exactNameSeenWithSpaces: names.filter((n) => n !== 'SESSION_SECRET' && n.trim().toUpperCase() === 'SESSION_SECRET').map((n) => JSON.stringify(n)),
  };
}
const sign = (p) => crypto.createHmac('sha256', secret()).update(p).digest('base64url');
export function mkSession() {
  const p = Buffer.from(JSON.stringify({ e: Date.now() + 8 * 36e5, c: crypto.randomBytes(16).toString('hex') })).toString('base64url');
  return { cookie: `${p}.${sign(p)}`, csrf: JSON.parse(Buffer.from(p, 'base64url')).c };
}
export function session(req) {
  if (!secret()) return null;
  const m = (req.headers.get('cookie') || '').match(/(?:^|; )sid=([^;]+)/);
  if (!m) return null;
  const [p, s] = m[1].split('.');
  if (!p || !s) return null;
  const a = Buffer.from(sign(p)), b = Buffer.from(s);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const d = JSON.parse(Buffer.from(p, 'base64url'));
  return d.e > Date.now() ? d : null;
}
// Para métodos que modifican datos exige además cabecera X-CSRF-Token
export function admin(req) {
  const s = session(req);
  if (!s) return null;
  if (req.method !== 'GET' && req.headers.get('x-csrf-token') !== s.c) return null;
  return s;
}
export function checkPassword(pw) {
  const plain = env('ADMIN_PASSWORD'); // opción simple: contraseña directa en las variables de Netlify
  if (plain) { const h = (x) => crypto.createHash('sha256').update(String(x)).digest(); return crypto.timingSafeEqual(h(pw), h(plain)); }
  const [alg, salt, hash, h3] = env('ADMIN_PASSWORD_HASH').trim().split('$');
  if (alg === 'pbkdf2') { // formato: pbkdf2$iteraciones$sal_hex$hash_hex (lo genera generar-hash.html)
    const it = +salt; if (!(it >= 100000 && it <= 1e6) || !hash || !h3) return false;
    const x = crypto.pbkdf2Sync(String(pw), Buffer.from(hash, 'hex'), it, 32, 'sha256'), y = Buffer.from(h3, 'hex');
    return x.length === y.length && crypto.timingSafeEqual(x, y);
  }
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const a = crypto.scryptSync(String(pw), salt, 64), b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ---------- exclusión mutua sobre Blobs (escritura condicional onlyIfNew) ---------- */
export async function withLock(name, fn) {
  const s = db('locks');
  for (let i = 0; i < 40; i++) {
    const r = await s.setJSON(name, { t: Date.now() }, { onlyIfNew: true });
    if (r.modified) { try { return await fn(); } finally { await s.delete(name); } }
    const l = await s.get(name, { type: 'json' });
    if (l && Date.now() - l.t > 15000) await s.delete(name); // bloqueo huérfano
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('busy');
}
export const lockAll = (names, fn) => names.length ? withLock(names[0], () => lockAll(names.slice(1), fn)) : fn();

/* ---------- configuración y disponibilidad ---------- */
export const DEF = { open: '09:00', close: '18:00', days: [1, 2, 3, 4, 5, 6], breaks: [{ s: '13:00', e: '14:00' }], buffer: 10, minNoticeH: 2, holdMin: 30, closed: [], step: 30 };
export const SERVICES = [
  { id: 'manicura', name: 'Manicura', desc: 'Limpieza, forma, cuidado de cutículas y esmaltado de manos.', price: 90, dur: 60, active: true },
  { id: 'pedicura', name: 'Pedicura', desc: 'Exfoliación, hidratación, cuidado de uñas y esmaltado de pies.', price: 110, dur: 75, active: true },
  { id: 'combo', name: 'Combo de uñas y pies', desc: 'Servicio completo de manos y pies con tratamiento hidratante.', price: 220, dur: 150, active: true },
];
export const toMin = (t) => { const [h, m] = t.split(':'); return +h * 60 + +m; };
export const toHM = (m) => String((m / 60) | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
export const now = () => { const d = new Date(Date.now() - 6 * 36e5); return { date: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() }; };
export async function load() {
  const c = db('config');
  return { cfg: { ...DEF, ...((await c.get('settings', { type: 'json' })) || {}) }, svcs: (await c.get('services', { type: 'json' })) || SERVICES };
}
export async function dayBookings(date) {
  const s = db('bookings'), { blobs } = await s.list({ prefix: date + '/' });
  return (await Promise.all(blobs.map((b) => s.get(b.key, { type: 'json' })))).filter(Boolean);
}
export const conflict = (b, s, e, cfg) => s < toMin(b.end) + cfg.buffer && e + cfg.buffer > toMin(b.start);

// Confirmadas bloquean siempre; pendientes solo durante holdMin minutos desde su creación
export function slots(date, svc, cfg, bks) {
  const n = now();
  if (date < n.date || !cfg.days.includes(new Date(date + 'T12:00:00Z').getUTCDay()) || cfg.closed.includes(date)) return [];
  const blocking = bks.filter((b) => b.status === 'confirmada' || (b.status === 'pendiente' && b.created + cfg.holdMin * 6e4 > Date.now()));
  const out = [];
  for (let s = toMin(cfg.open); s + svc.dur <= toMin(cfg.close); s += cfg.step) {
    const e = s + svc.dur;
    if (date === n.date && s < n.min + cfg.minNoticeH * 60) continue;
    if (cfg.breaks.some((b) => s < toMin(b.e) && e > toMin(b.s))) continue;
    if (blocking.some((b) => conflict(b, s, e, cfg))) continue;
    out.push(toHM(s));
  }
  return out;
}
