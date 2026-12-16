import { db, json, load, admin } from '../lib/core.mjs';
export const config = { path: '/api/services' };
const IMG = /^\/api\/img\/[a-f0-9-]{36}$/;

export default async (req) => {
  try {
    if (req.method === 'GET') {
      const { svcs } = await load();
      if (new URL(req.url).searchParams.get('all')) return admin(req) ? json(svcs) : json({ error: 'No autorizado' }, 401);
      return json(svcs.filter((s) => s.active));
    }
    if (req.method === 'PUT') { // el propietario edita textos, precio, duración, estado y fotos
      if (!admin(req)) return json({ error: 'No autorizado' }, 401);
      const body = await req.json().catch(() => null);
      if (!Array.isArray(body)) return json({ error: 'Datos inválidos' }, 400);
      const { svcs: cur } = await load(), out = [];
      for (const c of cur) {
        const n = body.find((x) => x.id === c.id);
        if (!n) return json({ error: 'Faltan servicios' }, 400);
        const price = Number(n.price), dur = Number(n.dur), name = String(n.name || '').trim().slice(0, 80), desc = String(n.desc || '').trim().slice(0, 400);
        if (!name || !(price >= 0 && price <= 100000) || !Number.isInteger(dur) || dur < 15 || dur > 480) return json({ error: `Datos inválidos en "${c.name}"` }, 400);
        const images = (Array.isArray(n.images) ? n.images : []).filter((u) => IMG.test(u)).slice(0, 12);
        out.push({ id: c.id, name, desc, price, dur, active: !!n.active, images });
      }
      await db('config').setJSON('services', out);
      return json(out);
    }
    return json({ error: 'Método no permitido' }, 405);
  } catch (e) { console.error(e); return json({ error: 'Error del servidor' }, 500); }
};
