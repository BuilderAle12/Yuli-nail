import { db, json, admin, load, toMin } from '../lib/core.mjs';
export const config = { path: '/api/settings' };
const T = /^([01]\d|2[0-3]):[0-5]\d$/, D = /^\d{4}-\d\d-\d\d$/;
const int = (v, a, b) => Number.isInteger(+v) && +v >= a && +v <= b;

export default async (req) => {
  try {
    if (!admin(req)) return json({ error: 'No autorizado' }, 401);
    if (req.method === 'GET') return json((await load()).cfg);
    if (req.method !== 'PUT') return json({ error: 'Método no permitido' }, 405);
    const b = await req.json().catch(() => null), bad = (m) => json({ error: m }, 400);
    if (!b || !T.test(b.open) || !T.test(b.close) || toMin(b.close) <= toMin(b.open)) return bad('Apertura y cierre inválidos (el cierre debe ser posterior)');
    if (!Array.isArray(b.days) || !b.days.every((d) => int(d, 0, 6))) return bad('Días inválidos');
    if (!Array.isArray(b.breaks) || b.breaks.length > 5 || !b.breaks.every((x) => T.test(x?.s) && T.test(x?.e) && toMin(x.e) > toMin(x.s))) return bad('Descansos inválidos (formato 13:00-14:00)');
    if (!Array.isArray(b.closed) || b.closed.length > 400 || !b.closed.every((d) => D.test(d))) return bad('Fechas no disponibles inválidas (AAAA-MM-DD)');
    if (!int(b.buffer, 0, 120) || !int(b.minNoticeH, 0, 168) || !int(b.holdMin, 0, 1440) || ![15, 30, 60].includes(+b.step)) return bad('Valores numéricos inválidos');
    const out = { open: b.open, close: b.close, days: [...new Set(b.days.map(Number))], breaks: b.breaks.map(({ s, e }) => ({ s, e })), buffer: +b.buffer, minNoticeH: +b.minNoticeH, holdMin: +b.holdMin, step: +b.step, closed: [...new Set(b.closed)].sort() };
    await db('config').setJSON('settings', out);
    return json(out);
  } catch (e) { console.error(e); return json({ error: 'Error del servidor' }, 500); }
};
