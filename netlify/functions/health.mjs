import { db, json, secret } from '../lib/core.mjs';
export const config = { path: '/api/health' };
// Diagnóstico sin datos sensibles: solo verdadero/falso
export default async () => {
  let blobs = false, err = '';
  try { await db('config').get('ping'); blobs = true; } catch (e) { err = String(e.message || e).slice(0, 120); }
  return json({ blobs, blobsError: err, correo: !!process.env.ADMIN_EMAIL, contrasena: !!(process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD_HASH), secreto: !!secret() });
};
