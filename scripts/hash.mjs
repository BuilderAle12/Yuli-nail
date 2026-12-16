// Uso: node scripts/hash.mjs "tu-contraseña"  -> copia el resultado a ADMIN_PASSWORD_HASH
import crypto from 'node:crypto';
const pw = process.argv[2]; if (!pw || pw.length < 10) { console.error('Contraseña de 10+ caracteres requerida'); process.exit(1); }
const salt = crypto.randomBytes(16).toString('hex');
console.log(`scrypt$${salt}$${crypto.scryptSync(pw, salt, 64).toString('hex')}`);
