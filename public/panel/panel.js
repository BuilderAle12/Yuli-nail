const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => new Date(Date.now() - 6 * 36e5).toISOString().slice(0, 10);
let csrf = '', svcs = [], bks = [], cnt = {}, cfg = {};

function toast(t, bad) { const e = $('#toast'); e.textContent = t; e.className = bad ? 'bad' : ''; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (e.hidden = true), 3500); }
function showLogin() { $('#app').hidden = true; $('#login').hidden = false; }
async function api(u, o = {}) {
  o.headers = { ...o.headers };
  if (o.method && o.method !== 'GET') o.headers['X-CSRF-Token'] = csrf;
  const r = await fetch(u, o), d = await r.json().catch(() => ({}));
  if (r.status === 401 && u !== '/api/auth') showLogin();
  if (!r.ok) throw new Error(d.error || 'Error de conexión');
  return d;
}
const J = { 'Content-Type': 'application/json' };

async function loadAll() {
  [svcs, bks, cnt, cfg] = await Promise.all([api('/api/services?all=1'), api('/api/bookings'), api('/api/content'), api('/api/settings')]);
  svcs.forEach((s) => (s.images ||= []));
  renderRes(); renderSrv(); renderWeb(); renderHor();
}
function start() { $('#login').hidden = true; $('#app').hidden = false; loadAll().catch((e) => toast(e.message, true)); }

$('#lf').onsubmit = async (e) => {
  e.preventDefault(); $('#le').textContent = '';
  try { csrf = (await api('/api/auth', { method: 'POST', headers: J, body: JSON.stringify({ email: $('#em').value, password: $('#pw').value }) })).csrf; $('#pw').value = ''; start(); }
  catch (err) { $('#le').textContent = err.message; }
};
$('#out').onclick = async () => { await fetch('/api/auth', { method: 'DELETE' }); csrf = ''; showLogin(); };
$$('header [data-t]').forEach((b) => (b.onclick = () => { $$('header [data-t]').forEach((x) => x.classList.toggle('on', x === b)); ['res', 'srv', 'web', 'hor'].forEach((id) => ($('#' + id).hidden = id !== b.dataset.t)); }));

/* ---------- reservas ---------- */
function renderRes() {
  const c = (s) => bks.filter((b) => b.status === s).length;
  $('#stats').innerHTML = [['Total', bks.length], ['Pendientes', c('pendiente')], ['Confirmadas', c('confirmada')], ['Rechazadas', c('rechazada')], ['Próximas citas', bks.filter((b) => b.status === 'confirmada' && b.date >= today()).length]]
    .map(([a, n]) => `<div class="st"><b>${n}</b>${a}</div>`).join('');
  const fs = $('#fs').value, fd = $('#fd').value, q = $('#fq').value.toLowerCase().trim();
  const nm = (id) => svcs.find((s) => s.id === id)?.name || id;
  const list = bks.filter((b) => (!fs || b.status === fs) && (!fd || b.date === fd) && (!q || (b.name + ' ' + b.phone).toLowerCase().includes(q)))
    .sort((a, b) => (a.status === 'pendiente' ? 0 : 1) - (b.status === 'pendiente' ? 0 : 1));
  $('#list').innerHTML = list.length ? list.map((b) => {
    const k = `data-k="${esc(b.key)}"`;
    return `<article class="row"><div><b>${esc(b.name)}</b> <span class="tag ${b.status}">${b.status}</span></div>
<div>${esc(nm(b.serviceId))} · ${b.date} · ${b.start}–${b.end}</div><div><a href="tel:${esc(b.phone)}">${esc(b.phone)}</a></div>
<div class="acts">${b.status === 'pendiente' ? `<button data-a="confirm" ${k}>Confirmar</button><button class="sec" data-a="reject" ${k}>Rechazar</button>` : ''}
${['pendiente', 'confirmada'].includes(b.status) ? `<button class="sec" data-a="move" ${k}>Cambiar fecha</button><button class="sec" data-a="cancel" ${k}>Cancelar</button>` : ''}</div></article>`;
  }).join('') : '<p>No hay reservas.</p>';
}
['#fs', '#fd', '#fq'].forEach((s) => ($(s).oninput = renderRes));
$('#list').onclick = async (e) => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  let body = { key: b.dataset.k, action: b.dataset.a };
  if (body.action === 'move') {
    const d = prompt('Nueva fecha (AAAA-MM-DD)'); if (!d) return;
    const h = prompt('Nueva hora (HH:MM)'); if (!h) return;
    body = { ...body, date: d.trim(), start: h.trim() };
  } else if (body.action !== 'confirm' && !window.confirm('¿Seguro?')) return;
  try { await api('/api/bookings', { method: 'PATCH', headers: J, body: JSON.stringify(body) }); toast('Listo'); await loadAll(); }
  catch (err) { toast(err.message, true); }
};

/* ---------- servicios y fotos ---------- */
function renderSrv() {
  $('#srv').innerHTML = svcs.map((s, i) => `<article class="sc" data-i="${i}">
<label>Nombre<input data-f="name" maxlength="80" value="${esc(s.name)}"></label>
<label>Descripción<textarea data-f="desc" rows="2" maxlength="400">${esc(s.desc)}</textarea></label>
<div class="two"><label>Precio (Q)<input data-f="price" type="number" min="0" step="1" value="${esc(s.price)}"></label>
<label>Duración (min)<input data-f="dur" type="number" min="15" max="480" step="5" value="${esc(s.dur)}"></label></div>
<label class="ck"><input data-f="active" type="checkbox" ${s.active ? 'checked' : ''}> Disponible para reservas</label>
<h3>Fotos (la primera es la principal)</h3>
<div class="ph">${s.images.map((u, j) => `<figure><img src="${esc(u)}" alt=""><figcaption>${j === 0 ? 'Principal' : ''}</figcaption><div><button data-x="L" data-j="${j}" aria-label="Mover antes">◀</button><button data-x="R" data-j="${j}" aria-label="Mover después">▶</button><button data-x="D" data-j="${j}" aria-label="Eliminar">✕</button></div></figure>`).join('')}</div>
<label class="btn up">Agregar fotos<input type="file" accept="image/*" multiple hidden data-up></label><button data-save>Guardar cambios</button></article>`).join('');
}
function collect() {
  $$('#srv .sc').forEach((el) => { const s = svcs[+el.dataset.i]; el.querySelectorAll('[data-f]').forEach((f) => { s[f.dataset.f] = f.type === 'checkbox' ? f.checked : f.type === 'number' ? Number(f.value) : f.value; }); });
}
async function saveSvcs(msg) {
  collect();
  try { svcs = await api('/api/services', { method: 'PUT', headers: J, body: JSON.stringify(svcs) }); svcs.forEach((s) => (s.images ||= [])); renderSrv(); toast(msg || 'Guardado'); return true; }
  catch (e) { toast(e.message, true); return false; }
}
async function shrink(f, max = 1600) { // reduce a 1600 px y re-codifica a JPEG (también elimina contenido no imagen)
  if (!f.type.startsWith('image/')) throw new Error('No es una imagen');
  const bm = await createImageBitmap(f), k = Math.min(1, max / Math.max(bm.width, bm.height)), c = document.createElement('canvas');
  c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bm, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('No se pudo procesar'))), 'image/jpeg', 0.82));
}
$('#srv').onclick = async (e) => {
  const el = e.target.closest('.sc'); if (!el) return;
  const s = svcs[+el.dataset.i];
  if (e.target.matches('[data-save]')) return saveSvcs();
  const x = e.target.dataset.x; if (!x) return;
  collect(); const j = +e.target.dataset.j, im = s.images;
  if (x === 'L' && j > 0) [im[j - 1], im[j]] = [im[j], im[j - 1]];
  else if (x === 'R' && j < im.length - 1) [im[j + 1], im[j]] = [im[j], im[j + 1]];
  else if (x === 'D') {
    if (!window.confirm('¿Eliminar esta foto?')) return;
    const [u] = im.splice(j, 1);
    if (await saveSvcs('Foto eliminada')) fetch(u, { method: 'DELETE', headers: { 'X-CSRF-Token': csrf } });
    return;
  }
  await saveSvcs('Orden guardado');
};
$('#srv').onchange = async (e) => {
  if (!e.target.matches('[data-up]')) return;
  const s = svcs[+e.target.closest('.sc').dataset.i], files = [...e.target.files]; e.target.value = '';
  collect(); let n = 0;
  for (const f of files) {
    if (s.images.length >= 12) { toast('Máximo 12 fotos por servicio', true); break; }
    try { toast('Subiendo ' + f.name + '…'); const r = await api('/api/img', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: await shrink(f) }); s.images.push(r.url); n++; }
    catch (err) { toast(f.name + ': ' + err.message, true); }
  }
  if (n) await saveSvcs(n + ' foto(s) subida(s)');
};

/* ---------- ver / ocultar contraseña ---------- */
$('#eye').onclick = () => { const i = $('#pw'), v = i.type === 'password'; i.type = v ? 'text' : 'password'; $('#eye').textContent = v ? 'Ocultar' : 'Ver'; };

/* ---------- Mi web ---------- */
const get = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);
const set = (o, p, v) => { const k = p.split('.'); const l = k.pop(); k.reduce((a, x) => (a[x] ||= {}), o)[l] = v; };
const CL = [['p', 'Rosa principal'], ['pl', 'Rosa claro'], ['pd', 'Rosa oscuro'], ['c', 'Fondo crema'], ['t', 'Texto']];
const TX = [['name', 'Nombre comercial', 60], ['heroTitle', 'Título de portada', 120], ['servicesTitle', 'Título de Servicios', 40], ['bookTitle', 'Título de Reservar', 40], ['contact.phone', 'Teléfono', 30], ['contact.whatsapp', 'WhatsApp (con código de país)', 20], ['contact.email', 'Correo de contacto', 80], ['contact.address', 'Dirección', 120]];
const imgBlock = (k, t) => `<h3>${t}</h3><div class="ph">${cnt[k] ? `<figure><img src="${esc(cnt[k])}" alt=""></figure>` : ''}</div><label class="btn up">${cnt[k] ? 'Cambiar' : 'Elegir'} imagen<input type="file" accept="image/*" hidden data-img="${k}"></label>${cnt[k] ? `<button class="sec" data-rm="${k}">Quitar</button>` : ''}`;
function renderWeb() {
  $('#web').innerHTML = `<article class="sc">${TX.map(([k, t, n]) => `<label>${t}<input data-w="${k}" maxlength="${n}" value="${esc(get(cnt, k))}"></label>`).join('')}
<label>Descripción de portada<textarea data-w="heroText" rows="3" maxlength="400">${esc(cnt.heroText)}</textarea></label>
${imgBlock('logo', 'Logotipo')}${imgBlock('heroImage', 'Imagen principal')}
<h3>Colores</h3><div class="cols">${CL.map(([k, t]) => `<label>${t}<input type="color" data-w="colors.${k}" value="${esc(cnt.colors?.[k])}"></label>`).join('')}</div>
<button data-saveweb>Guardar cambios</button></article>`;
}
function collectWeb() { $$('#web [data-w]').forEach((f) => set(cnt, f.dataset.w, f.value)); }
async function saveWeb(msg) {
  collectWeb();
  try { cnt = await api('/api/content', { method: 'PUT', headers: J, body: JSON.stringify(cnt) }); renderWeb(); toast(msg || 'Guardado'); }
  catch (e) { toast(e.message, true); }
}
$('#web').onclick = async (e) => {
  if (e.target.matches('[data-saveweb]')) return saveWeb();
  const k = e.target.dataset.rm; if (!k) return;
  collectWeb(); const old = cnt[k]; cnt[k] = '';
  await saveWeb('Imagen quitada'); if (old) fetch(old, { method: 'DELETE', headers: { 'X-CSRF-Token': csrf } });
};
$('#web').onchange = async (e) => {
  const k = e.target.dataset.img; if (!k) return;
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  collectWeb();
  try { toast('Subiendo…'); const r = await api('/api/img', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: await shrink(f, k === 'logo' ? 600 : 1600) }); const old = cnt[k]; cnt[k] = r.url; await saveWeb('Imagen guardada'); if (old) fetch(old, { method: 'DELETE', headers: { 'X-CSRF-Token': csrf } }); }
  catch (err) { toast(err.message, true); }
};

/* ---------- Horarios ---------- */
const DN = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
function renderHor() {
  const n = (k, t, mn, mx) => `<label>${t}<input type="number" data-h="${k}" min="${mn}" max="${mx}" value="${esc(cfg[k])}"></label>`;
  $('#hor').innerHTML = `<article class="sc"><p style="font-size:.85rem;margin-bottom:10px">Zona horaria: America/Guatemala. La duración de cada servicio se cambia en "Servicios y fotos".</p>
<div class="two"><label>Apertura<input type="time" data-h="open" value="${esc(cfg.open)}"></label><label>Cierre<input type="time" data-h="close" value="${esc(cfg.close)}"></label></div>
<h3>Días de atención</h3><div class="days">${DN.map((d, i) => `<label class="ck"><input type="checkbox" data-d="${i}" ${cfg.days.includes(i) ? 'checked' : ''}>${d}</label>`).join('')}</div>
<label>Descansos (uno por línea, ej. 13:00-14:00)<textarea data-h="breaks" rows="2">${esc(cfg.breaks.map((b) => b.s + '-' + b.e).join('\n'))}</textarea></label>
<div class="two">${n('buffer', 'Tiempo extra entre citas (min)', 0, 120)}${n('minNoticeH', 'Anticipación mínima (horas)', 0, 168)}</div>
<div class="two"><label>Intervalo entre horarios (min)<select data-h="step">${[15, 30, 60].map((v) => `<option ${cfg.step === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>${n('holdMin', 'Retención de solicitudes pendientes (min)', 0, 1440)}</div>
<label>Días no disponibles y fechas especiales (uno por línea, AAAA-MM-DD)<textarea data-h="closed" rows="3">${esc(cfg.closed.join('\n'))}</textarea></label>
<button data-savecfg>Guardar horarios</button></article>`;
}
$('#hor').onclick = async (e) => {
  if (!e.target.matches('[data-savecfg]')) return;
  const v = (k) => $(`#hor [data-h="${k}"]`).value, lines = (k) => v(k).split('\n').map((x) => x.trim()).filter(Boolean);
  const body = { open: v('open'), close: v('close'), days: $$('#hor [data-d]').filter((x) => x.checked).map((x) => +x.dataset.d),
    breaks: lines('breaks').map((l) => { const [s, e2] = l.split('-').map((x) => x.trim()); return { s, e: e2 }; }),
    buffer: +v('buffer'), minNoticeH: +v('minNoticeH'), holdMin: +v('holdMin'), step: +v('step'), closed: lines('closed') };
  try { cfg = await api('/api/settings', { method: 'PUT', headers: J, body: JSON.stringify(body) }); renderHor(); toast('Horarios guardados'); }
  catch (err) { toast(err.message, true); }
};

api('/api/auth').then((d) => { if (!d.ok) return showLogin(); csrf = d.csrf; start(); }).catch(showLogin);
