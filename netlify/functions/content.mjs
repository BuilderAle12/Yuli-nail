import { db, json, admin } from '../lib/core.mjs';
export const config = { path: '/api/content' };
const HEX = /^#[0-9a-fA-F]{6}$/, IMG = /^\/api\/img\/[a-f0-9-]{36}$/;
export const DEFAULT = {
  name: 'Yuli Nails Studio', logo: '', heroImage: '', heroTitle: 'Uñas y pies cuidados, sin prisa',
  heroText: 'Manicura y pedicura con productos de calidad, en un espacio tranquilo. Elige tu fecha y horario; te confirmamos tu cita.',
  servicesTitle: 'Servicios', bookTitle: 'Reservar horario',
  colors: { p: '#E88BAF', pl: '#FCE4EC', pd: '#BD668C', c: '#FFF8F5', t: '#33252C' },
  contact: { phone: '', whatsapp: '', email: '', address: '' },
};
const load = async () => { const s = (await db('config').get('content', { type: 'json' })) || {}; return { ...DEFAULT, ...s, colors: { ...DEFAULT.colors, ...s.colors }, contact: { ...DEFAULT.contact, ...s.contact } }; };
const str = (v, n) => String(v ?? '').trim().slice(0, n);

export default async (req) => {
  try {
    if (req.method === 'GET') return json(await load());
    if (req.method === 'PUT') {
      if (!admin(req)) return json({ error: 'No autorizado' }, 401);
      const b = await req.json().catch(() => null);
      if (!b || typeof b !== 'object') return json({ error: 'Datos inválidos' }, 400);
      const out = {
        name: str(b.name, 60) || DEFAULT.name, heroTitle: str(b.heroTitle, 120) || DEFAULT.heroTitle, heroText: str(b.heroText, 400),
        servicesTitle: str(b.servicesTitle, 40) || DEFAULT.servicesTitle, bookTitle: str(b.bookTitle, 40) || DEFAULT.bookTitle,
        logo: IMG.test(b.logo) ? b.logo : '', heroImage: IMG.test(b.heroImage) ? b.heroImage : '',
        colors: Object.fromEntries(Object.keys(DEFAULT.colors).map((k) => [k, HEX.test(b.colors?.[k]) ? b.colors[k] : DEFAULT.colors[k]])),
        contact: { phone: str(b.contact?.phone, 30), whatsapp: str(b.contact?.whatsapp, 20), email: str(b.contact?.email, 80), address: str(b.contact?.address, 120) },
      };
      await db('config').setJSON('content', out);
      return json(out);
    }
    return json({ error: 'Método no permitido' }, 405);
  } catch (e) { console.error(e); return json({ error: 'Error del servidor' }, 500); }
};
