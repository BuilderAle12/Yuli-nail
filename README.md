# Nail Studio
Web pública (`index.html`) con reserva por fecha y hora, y panel del propietario en `/panel`:
- **Reservas:** contadores, búsqueda por nombre/teléfono, filtro por fecha y estado, confirmar, rechazar, cancelar y cambiar fecha.
- **Servicios y fotos:** editar nombre, descripción, precio, duración y disponibilidad; subir varias fotos desde la galería del teléfono, reordenar (la primera es la principal) y eliminar. Las fotos se reducen a 1600 px y se guardan en Netlify Blobs.

- **Mi web:** nombre, logotipo, imagen principal, títulos, descripción, colores y contacto.
- **Horarios:** días, apertura/cierre, descansos, tiempo entre citas, anticipación mínima, retención de pendientes y fechas no disponibles.

## Variables de entorno (Netlify → Site configuration → Environment variables)
**Opción recomendada (la contraseña no queda visible en Netlify):**
1. Abre `generar-hash.html` en tu teléfono (se entrega aparte; no lo subas al sitio), escribe tu contraseña y pulsa *Generar*.
2. Crea en Netlify: `ADMIN_EMAIL` (tu correo), `ADMIN_PASSWORD_HASH` (valor 1) y `SESSION_SECRET` (valor 2).
3. No crees `ADMIN_PASSWORD` (si existe, tiene prioridad). Haz *Deploy → Trigger deploy*.

**Importante:** Netlify solo inyecta las variables en las funciones al *desplegar*. Tras crear o cambiar una variable haz siempre *Deploys → Trigger deploy → Clear cache and deploy site*. Si sigue el error "Falta SESSION_SECRET", abre *Logs → Functions → auth*: la línea `[auth] SESSION_SECRET no visible…` indica qué ve la función (solo nombres, nunca valores).

Para cambiar la contraseña repite el proceso con una nueva. También funciona `node scripts/hash.mjs "clave"` (formato scrypt).

**Opción simple:** `ADMIN_EMAIL` + `ADMIN_PASSWORD` (texto visible para quien acceda a tu cuenta de Netlify); `SESSION_SECRET` es opcional en este caso.

En la pantalla de entrada del panel hay un botón **Ver** para mostrar lo que escribes. Nunca se muestra la contraseña guardada.

## Despliegue
Sube la carpeta a GitHub → Netlify → Add new site → Import from Git. Build command vacío, publish `.`.

## API
- `GET /api/services` (activos) · `PUT /api/services` (propietario)
- `GET /api/content` (pública) · `PUT /api/content` · `GET|PUT /api/settings` (propietario)
- `POST|GET|DELETE /api/img` (fotos; JPEG, máx. 3 MB)
- `GET /api/availability?service=ID&date=YYYY-MM-DD`
- `POST /api/bookings` (pública; crea reserva *pendiente*) · `GET /api/bookings?key=&token=` (estado)
- `GET|PATCH /api/bookings` (propietario; PATCH exige cabecera `X-CSRF-Token` devuelta por `/api/auth`)
- `POST|GET|DELETE /api/auth` (login / sesión / logout, máx. 5 intentos por 15 min)

## Notas de diseño
Las confirmaciones usan un candado en Netlify Blobs (escritura condicional `onlyIfNew`) por día. Las solicitudes pendientes bloquean el horario solo `holdMin` minutos (30 por defecto); las confirmadas, siempre.

## Uso desde el teléfono
Abre `https://TU-SITIO.netlify.app/panel`, entra con tu correo y contraseña, ve a *Servicios y fotos* y pulsa *Agregar fotos* para elegir varias de la galería.
