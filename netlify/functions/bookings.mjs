import crypto from 'node:crypto';
import { db, json, admin, lockAll, load, dayBookings, slots, conflict, toMin, toHM } from '../lib/core.mjs';
export const config = { path: '/api/bookings' };
const D = /^\d{4}-\d\d-\d\d$/, T = /^\d\d:\d\d$/;

export default async (req) => {
  try {
    const u = new URL(req.url), store = db('bookings'), { cfg, svcs } = await load();

    if (req.method === 'GET') { // estado público (con token) o listado del propietario
      const key = u.searchParams.get('key'), tok = u.searchParams.get('token');
      if (key) {
        const b = await store.get(key, { type: 'json' });
        if (!b || b.token !== tok) return json({ error: 'No encontrada' }, 404);
        return json({ status: b.status, date: b.date, start: b.start });
      }
      if (!admin(req)) return json({ error: 'No autorizado' }, 401);
      const { blobs } = await store.list();
      const all = (await Promise.all(blobs.map((x) => store.get(x.key, { type: 'json' })))).filter(Boolean).map(({ token, ...r }) => r);
      return json(all.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)));
    }

    if (req.method === 'POST') { // solicitud pública: siempre nace "pendiente"
      const b = await req.json().catch(() => ({}));
      const name = String(b.name || '').trim(), phone = String(b.phone || '').trim();
      const svc = svcs.find((s) => s.id === b.serviceId && s.active);
      if (name.length < 2 || name.length > 80 || !/^[+\d][\d\s-]{6,18}$/.test(phone) || !svc || !D.test(b.date) || !T.test(b.start)) return json({ error: 'Datos inválidos' }, 400);
      const ip = req.headers.get('x-nf-client-connection-ip') || 'x', rl = db('ratelimit'), rk = 'b-' + ip, rr = (await rl.get(rk, { type: 'json' })) || { n: 0, t: Date.now() };
      if (Date.now() - rr.t > 36e5) { rr.n = 0; rr.t = Date.now(); }
      if (rr.n >= 10) return json({ error: 'Demasiadas solicitudes. Intenta más tarde.' }, 429);
      rr.n++; await rl.setJSON(rk, rr);
      return await lockAll(['d-' + b.date], async () => {
        const bks = await dayBookings(b.date);
        if (!slots(b.date, svc, cfg, bks).includes(b.start)) return json({ error: 'Ese horario ya no está disponible' }, 409);
        if (bks.some((x) => x.phone === phone && x.serviceId === svc.id && ['pendiente', 'confirmada'].includes(x.status))) return json({ error: 'Ya tienes una solicitud para este servicio y fecha' }, 409);
        const id = crypto.randomUUID(), key = `${b.date}/${id}`, token = crypto.randomBytes(16).toString('hex');
        const rec = { id, key, token, name, phone, serviceId: svc.id, date: b.date, start: b.start, end: toHM(toMin(b.start) + svc.dur), status: 'pendiente', created: Date.now(), history: [{ at: Date.now(), action: 'creada' }] };
        await store.setJSON(key, rec);
        return json({ key, token, status: 'pendiente' }, 201);
      });
    }

    if (req.method === 'PATCH') { // acciones del propietario (sesión + CSRF)
      if (!admin(req)) return json({ error: 'No autorizado' }, 401);
      const { key, action, date, start } = await req.json().catch(() => ({}));
      const cur = typeof key === 'string' ? await store.get(key, { type: 'json' }) : null;
      if (!cur) return json({ error: 'No encontrada' }, 404);
      const nd = action === 'move' ? date : cur.date;
      if (action === 'move' && (!D.test(date) || !T.test(start))) return json({ error: 'Datos inválidos' }, 400);
      return await lockAll([...new Set(['d-' + cur.date, 'd-' + nd])].sort(), async () => {
        const b = await store.get(key, { type: 'json' });
        const OK = { confirm: ['pendiente'], reject: ['pendiente'], cancel: ['pendiente', 'confirmada'], move: ['pendiente', 'confirmada'] };
        if (!b || !OK[action]) return json({ error: 'Acción inválida' }, 400);
        if (!OK[action].includes(b.status)) return json({ error: 'Esa acción no aplica al estado actual de la cita' }, 409);
        const svc = svcs.find((s) => s.id === b.serviceId);
        const s0 = action === 'move' ? toMin(start) : toMin(b.start), e0 = s0 + (svc?.dur || toMin(b.end) - toMin(b.start));
        if (action === 'confirm' || (action === 'move' && b.status === 'confirmada')) {
          const others = (await dayBookings(nd)).filter((o) => o.key !== b.key && o.status === 'confirmada');
          if (others.some((o) => conflict(o, s0, e0, cfg))) return json({ error: 'Choca con otra cita confirmada' }, 409);
        }
        if (action === 'confirm') b.status = 'confirmada';
        else if (action === 'reject') b.status = 'rechazada';
        else if (action === 'cancel') b.status = 'cancelada';
        else if (action === 'move') { await store.delete(b.key); b.date = date; b.start = toHM(s0); b.end = toHM(e0); b.key = `${date}/${b.id}`; }
        else return json({ error: 'Acción inválida' }, 400);
        b.history.push({ at: Date.now(), action });
        await store.setJSON(b.key, b);
        const { token, ...pub } = b;
        return json(pub);
      });
    }
    return json({ error: 'Método no permitido' }, 405);
  } catch (e) {
    console.error(e);
    return e.message === 'busy' ? json({ error: 'Servidor ocupado, intenta de nuevo' }, 503) : json({ error: 'Error del servidor' }, 500);
  }
};
