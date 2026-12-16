import crypto from 'node:crypto';
import { db, json, admin } from '../lib/core.mjs';
export const config = { path: ['/api/img', '/api/img/*'] };
const ID = /^[a-f0-9-]{36}$/, nf = () => new Response('No encontrada', { status: 404 });

export default async (req) => {
  try {
    const id = new URL(req.url).pathname.split('/')[3], st = db('images');
    if (req.method === 'GET') { // pública: las fotos se ven en la web
      if (!ID.test(id || '')) return nf();
      const b = await st.get(id, { type: 'arrayBuffer' });
      return b ? new Response(b, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } }) : nf();
    }
    if (!admin(req)) return json({ error: 'No autorizado' }, 401);
    if (req.method === 'POST') {
      const ab = await req.arrayBuffer(), u = new Uint8Array(ab);
      if (u.length < 1000 || u.length > 3 * 1024 * 1024) return json({ error: 'Imagen inválida o mayor a 3 MB' }, 413);
      if (!(u[0] === 0xff && u[1] === 0xd8 && u[2] === 0xff)) return json({ error: 'Solo se aceptan imágenes JPEG' }, 415);
      const nid = crypto.randomUUID();
      await st.set(nid, ab);
      return json({ url: '/api/img/' + nid }, 201);
    }
    if (req.method === 'DELETE') { if (!ID.test(id || '')) return json({ error: 'Inválido' }, 400); await st.delete(id); return json({ ok: true }); }
    return json({ error: 'Método no permitido' }, 405);
  } catch (e) { console.error(e); return json({ error: 'Error del servidor' }, 500); }
};
