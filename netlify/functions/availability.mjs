import { json, load, dayBookings, slots } from './_lib.mjs';
export const config = { path: '/api/availability' };
export default async (req) => {
  try {
    const u = new URL(req.url), date = u.searchParams.get('date'), id = u.searchParams.get('service');
    if (!/^\d{4}-\d\d-\d\d$/.test(date || '')) return json({ error: 'Fecha inválida' }, 400);
    const { cfg, svcs } = await load(), svc = svcs.find((s) => s.id === id && s.active);
    if (!svc) return json({ error: 'Servicio no disponible' }, 404);
    return json({ slots: slots(date, svc, cfg, await dayBookings(date)) });
  } catch (e) { console.error(e); return json({ error: 'Error del servidor' }, 500); }
};
