/* ===================== Cambios para la web (sustituyen a las funciones de arriba) =====================
 *
 *  Cómo funciona (rápido y sin perder nada; es el mismo motor que Mis Cuentas):
 *  1. Los datos viven en memoria y en una copia guardada en el dispositivo (IndexedDB «deporte»): la app abre al momento, también sin conexión.
 *  2. Cada operación se hace AL INSTANTE en memoria y se apunta como «lote» (qué se hizo + qué columnas han cambiado). La red va por detrás.
 *  3. «motor_» habla con Supabase de una en una: deporte_guardar (envía los lotes; cada uno se aplica entero y una sola vez, aunque se corte la conexión)
 *     y deporte_sync (trae solo las tablas que han cambiado, y sin repetir las miniaturas que ya están aquí).
 *  4. Tiempo real: lo que cambia otro dispositivo entra solo. Lo que aún no se ha enviado se mantiene encima (encima_).
 *  5. Al volver de un corte se traen los datos frescos y las operaciones pendientes se repiten encima, sin pisar lo que haya cambiado otro.
 *     Si una ya no tiene sentido (esa ficha se había borrado), no se hace y se avisa.
 *  6. Las fotos y los tracks nuevos también se guardan aquí primero y se suben por detrás (ARCH_): se pueden poner sin cobertura.
 */
function ss_() { return LIBRO_; }

/* ---------------- Los datos ---------------- */
var TODAS_ = Object.keys(TABLA_), HOJA_DE_ = {};
TODAS_.forEach(function (n) { HOJA_DE_[TABLA_[n]] = n; });
var VER_ = {};          // tabla → huella que dio Supabase (solo mientras lo que hay en memoria sea exactamente eso)
var PEND_ = [];         // lotes sin enviar (o enviados y aún sin respuesta), en orden
var RECIENTES_ = [];    // lotes recién guardados: { cambios, t } (por si llega tarde un aviso anterior a ellos)
var BORRA_ = [];        // lotes ya guardados que hay que quitar del dispositivo
var TOCADAS_ = {};      // hojas que hay que volver a guardar en el dispositivo
var UID_ = '';          // la cuenta que ha entrado

/* La hora y los identificadores de una operación se apuntan: si hay que repetirla encima de datos nuevos, salen los mismos */
var LOTE_ = null, IDN_ = 0;
function hoy_() { return Utilities.formatDate(new Date(LOTE_ ? LOTE_.hora : Date.now()), 'Europe/Madrid', 'yyyy-MM-dd'); }
function nuevoId_() {
  var n = IDN_++;
  if (LOTE_ && LOTE_.ids[n]) return LOTE_.ids[n];
  var id = 'x' + Utilities.getUuid().replace(/-/g, '').slice(0, 9);
  if (LOTE_) LOTE_.ids[n] = id;
  return id;
}
/* Al repetir un cambio: si esa ficha se ha borrado mientras tanto en otro sitio, no se vuelve a crear a medias */
function vivos_(n, objs) {
  if (!LOTE_) return objs;
  var hay = function (o) { return !!o.id && busca_(n, String(o.id)) > 0; };
  if (!LOTE_.eran) LOTE_.eran = objs.filter(hay).map(function (o) { return String(o.id); });
  var L = objs.filter(function (o) { return LOTE_.eran.indexOf(String(o.id)) < 0 || hay(o); });
  if (objs.length && !L.length) throw new Error('ya se había borrado en otro dispositivo');
  return L;
}
function guardar(n, obj) { return guardar_(n, vivos_(n, [obj])[0]); }
function guardarLote(n, lista) { return vivos_(n, lista).map(function (o) { return guardar_(n, o); }); }

/* La fila como va a Supabase: todo texto, y lo vacío, null */
function huellaFila_(cab, fila) { var o = {}; cab.forEach(function (c, i) { var x = fila[i]; o[c] = (x === '' || x === undefined || x === null) ? null : String(x); }); return o; }
function busca_(n, id) { var v = HOJAS_[n].v; for (var i = 1; i < v.length; i++) if (String(v[i][0]) === id) return i; return 0; }

/* De lo que se calcula a partir de lo que había se manda también lo de antes: si ya no es eso, hay choque y se repite la operación */
var VIGILA_ = { EstadoChecklist: ['marcados'], Sesiones: ['companeros'], Rutas: ['companeros_prog'] };
/* Lo que ha cambiado en esta operación: [{t, n:[filas nuevas]}, {t, k:[ids], v:{columnas}, a:{antes}}, {t, b:[ids borrados]}] */
function cambios_() {
  var cambios = [];
  TODAS_.forEach(function (n) {
    var h = HOJAS_[n]; if (!h || !h.previo) return;
    h.previo = null;
    var cab = h.v[0], t = TABLA_[n], vig = VIGILA_[n] || [], ahora = {}, nuevas = [], grupos = {}, antes = cambios.length;
    for (var i = 1; i < h.v.length; i++) {
      var o = huellaFila_(cab, h.v[i]), id = o.id;
      if (!id || ahora[id] !== undefined) continue;                    // clave repetida: vale la primera
      var ser = JSON.stringify(o), era = ORIG_[n][id];
      ahora[id] = ser;
      if (era === undefined) { nuevas.push(o); delete h.mh[id]; }
      else if (era !== ser) {                                         // solo las columnas que han cambiado: no se pisa lo que otro haya cambiado en la misma ficha
        var e = JSON.parse(era), v = {}, a = {};
        cab.forEach(function (c) { if (e[c] !== o[c]) { v[c] = o[c]; if (vig.indexOf(c) >= 0) a[c] = e[c]; } });
        if ('mini' in v) delete h.mh[id];
        var g = JSON.stringify([v, a]);
        (grupos[g] = grupos[g] || { t: t, k: [], v: v, a: a }).k.push(id);
      }
    }
    var fuera = Object.keys(ORIG_[n]).filter(function (id) { return ahora[id] === undefined; });
    if (nuevas.length) cambios.push({ t: t, n: nuevas });
    Object.keys(grupos).forEach(function (g) { cambios.push(grupos[g]); });
    if (fuera.length) { cambios.push({ t: t, b: fuera }); fuera.forEach(function (id) { delete h.mh[id]; }); }
    ORIG_[n] = ahora;
    if (cambios.length > antes) { delete VER_[t]; TOCADAS_[n] = 1; }
  });
  return cambios;
}
function deshace_() { TODAS_.forEach(function (n) { var h = HOJAS_[n]; if (h && h.previo) { h.v = h.previo; h.previo = null; } }); }

/* Pone una fila (objeto) en memoria. Devuelve false si ya estaba igual */
function ponFila_(n, row) {
  var h = HOJAS_[n], id = String(row.id == null ? '' : row.id); if (!id) return false;
  var i = busca_(n, id), prev = i ? h.v[i] : null;
  // ⚠️ El tiempo real no manda las columnas largas que no han cambiado (las miniaturas): se conserva la que ya había
  var fila = h.v[0].map(function (c, k) { return (prev && !(c in row)) ? prev[k] : celda_(n, c, row[c]); }), ser = JSON.stringify(huellaFila_(h.v[0], fila));
  if (ORIG_[n][id] === ser) return false;
  var m = h.v[0].indexOf('mini'); if (m > 0 && (!prev || prev[m] !== fila[m])) delete h.mh[id];
  if (i) h.v[i] = fila; else h.v.push(fila);
  ORIG_[n][id] = ser; TOCADAS_[n] = 1;
  return true;
}
function quitaFila_(n, id) {
  var i = busca_(n, id); if (!i) return false;
  HOJAS_[n].v.splice(i, 1); delete ORIG_[n][id]; delete HOJAS_[n].mh[id]; TOCADAS_[n] = 1;
  return true;
}
/* Pone en memoria los cambios de un lote ya calculado (al abrir la app con cosas sin enviar) */
function ponCambios_(cambios) {
  cambios.forEach(function (c) {
    var n = HOJA_DE_[c.t];
    if (c.n) c.n.forEach(function (r) { ponFila_(n, r); });
    else if (c.v) c.k.forEach(function (id) { if (busca_(n, id)) ponFila_(n, Object.assign({}, c.v, { id: id })); });
    else if (c.b) c.b.forEach(function (id) { quitaFila_(n, id); });
  });
}
/* Una tabla entera, recién llegada de Supabase. «minis»: huella → miniatura que ya estaba aquí. Devuelve si hay algo distinto de lo que se ve */
function meter_(n, filas, minis) {
  var cab = ESQUEMA[n].slice(), viejo = ORIG_[n] || {}, h = new Hoja(n, cab, []), orig = {}, igual = !!HOJAS_[n], falta = false;
  filas.forEach(function (r) {
    if (r.mini_h) { h.mh[r.id] = r.mini_h; if (!r.mini) { r.mini = minis[r.mini_h]; if (!r.mini) { falta = true; delete h.mh[r.id]; } } }
    var f = cab.map(function (c) { return celda_(n, c, r[c]); }), ser = JSON.stringify(huellaFila_(cab, f));
    h.v.push(f); orig[r.id] = ser;
    if (viejo[r.id] !== ser) igual = false;
  });
  if (igual && Object.keys(viejo).length !== filas.length) igual = false;
  HOJAS_[n] = h; ORIG_[n] = orig; TOCADAS_[n] = 1;
  return { distinto: !igual, falta: falta };
}
function minisDeAqui_() {
  var M = {};
  TODAS_.forEach(function (n) { var h = HOJAS_[n]; if (!h) return; var m = h.v[0].indexOf('mini'); if (m < 0) return; h.v.forEach(function (f, i) { if (i && h.mh[f[0]] && f[m]) M[h.mh[f[0]]] = f[m]; }); });
  return M;
}
function getData() {
  var o = {};
  TODAS_.forEach(function (n) { o[n] = leer_(n); });
  o.hoy = hoy_();
  return o;
}

/* ---------------- La copia en el dispositivo (IndexedDB) ---------------- */
var IDB_ = null;
function idb_() {
  if (IDB_) return IDB_;
  IDB_ = new Promise(function (ok) {
    if (typeof indexedDB === 'undefined') return ok(null);
    try {
      var r = indexedDB.open('deporte', 1);
      r.onupgradeneeded = function () { ['tablas', 'pend', 'archivos'].forEach(function (x) { r.result.createObjectStore(x); }); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = r.onblocked = function () { ok(null); };      // sin copia: la app funciona igual, pero solo con conexión
    } catch (e) { ok(null); }
  });
  return IDB_;
}
function transaccion_(almacenes, modo, f) {
  return idb_().then(function (db) {
    if (!db) return null;
    return new Promise(function (ok) {
      try {
        var tx = db.transaction(almacenes, modo), sal = f(tx);
        tx.oncomplete = function () { ok(sal || true); };
        tx.onerror = tx.onabort = function () { ok(null); };
      } catch (e) { ok(null); }
    });
  });
}
var MAL_ = false;       // el dispositivo no ha podido apuntar un cambio pendiente (disco lleno…): se avisa
function apunta_(almacen, L, clave) {
  return transaccion_([almacen], 'readwrite', function (tx) { L.forEach(function (x) { tx.objectStore(almacen).put(x, x[clave]); }); })
    .then(function (bien) { if (MAL_ !== !bien) { MAL_ = !bien; avisaEstado_(); } });
}
var COPIA_T_ = null;
function guardaCopia_() { if (!COPIA_T_) COPIA_T_ = setTimeout(guardaCopiaYa_, 300); }
function guardaCopiaYa_() {
  clearTimeout(COPIA_T_); COPIA_T_ = null;
  var hojas = Object.keys(TOCADAS_), fuera = BORRA_; TOCADAS_ = {}; BORRA_ = [];
  if (!UID_ || (!hojas.length && !fuera.length)) return Promise.resolve();
  // las tablas y los lotes ya guardados, a la vez: nunca se quita un lote sin que la copia ya lo lleve dentro
  return transaccion_(['tablas', 'pend'], 'readwrite', function (tx) {
    hojas.forEach(function (n) { var h = HOJAS_[n]; if (h) tx.objectStore('tablas').put({ uid: UID_, v: h.v, mh: h.mh, ver: VER_[TABLA_[n]] || '' }, n); });
    fuera.forEach(function (id) { tx.objectStore('pend').delete(id); });
  });
}
/* Abre con lo guardado en el dispositivo. Devuelve true si estaba todo */
function abreCopia_(uid) {
  UID_ = uid;
  var T = {}, L = null, A = null;
  return transaccion_(['tablas', 'pend', 'archivos'], 'readonly', function (tx) {
    TODAS_.forEach(function (n) { tx.objectStore('tablas').get(n).onsuccess = function (e) { T[n] = e.target.result; }; });
    tx.objectStore('pend').getAll().onsuccess = function (e) { L = e.target.result; };
    tx.objectStore('archivos').getAll().onsuccess = function (e) { A = e.target.result; };
  }).then(function (bien) {
    if (!bien) return CARGADA_;
    var mios = function (nuevos, ya, k) { var hay = ya.map(function (x) { return x[k]; }); return (nuevos || []).filter(function (x) { return x.uid === uid && hay.indexOf(x[k]) < 0; }).concat(ya); };
    PEND_ = mios(L, PEND_, 'id').sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });
    ARCH_ = mios(A, ARCH_, 'ruta');
    var completa = TODAS_.every(function (n) { return T[n] && T[n].uid === uid && JSON.stringify(T[n].v[0]) === JSON.stringify(ESQUEMA[n]); });
    if (!completa || CARGADA_) return CARGADA_;
    TODAS_.forEach(function (n) {
      var h = new Hoja(n, T[n].v[0], T[n].v.slice(1)); h.mh = T[n].mh || {}; HOJAS_[n] = h; ORIG_[n] = {};
      h.v.forEach(function (f, i) { if (i) ORIG_[n][f[0]] = JSON.stringify(huellaFila_(h.v[0], f)); });
      if (T[n].ver) VER_[TABLA_[n]] = T[n].ver;
    });
    PEND_.forEach(function (l) { ponCambios_(l.cambios); l.cambios.forEach(function (c) { delete VER_[c.t]; }); });
    return (CARGADA_ = true);
  });
}
function olvida_() {
  HOJAS_ = {}; ORIG_ = {}; VER_ = {}; TOCADAS_ = {}; PEND_ = []; ARCH_ = []; CARGADA_ = CONECTADA_ = false; UID_ = '';     // lo pendiente se queda guardado: se enviará si vuelve a entrar la misma cuenta
  if (CANAL_) { CANAL_N_++; try { SB.removeChannel(CANAL_); } catch (e) {} CANAL_ = null; }
  return transaccion_(['tablas'], 'readwrite', function (tx) { tx.objectStore('tablas').clear(); });
}

/* ---------------- Hablar con Supabase ---------------- */
function errRed_(txt) { var e = new Error(txt); e.red = true; return e; }     // fallo pasajero: se guarda y se reintenta
function conTope_(p, ms, txt) { return new Promise(function (ok, ko) { var t = setTimeout(function () { ko(errRed_(txt)); }, ms); p.then(function (x) { clearTimeout(t); ok(x); }, function (e) { clearTimeout(t); ko(e); }); }); }
function token_() {
  return conTope_(SB.auth.getSession(), 12000, 'La conexión no responde').then(function (r) {
    var s = r && r.data && r.data.session;
    if (!s) throw errRed_('Sin sesión');
    return s.access_token;
  }).catch(function (e) { throw errRed_(e && e.message); });
}
function rpc_(fn, cuerpo, repetida) {
  return token_().then(function (tk) {
    var txt = JSON.stringify(cuerpo), ctl = typeof AbortController === 'undefined' ? null : new AbortController();
    var o = { method: 'POST', headers: { apikey: CONF.key, Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }, body: txt };
    if (ctl) o.signal = ctl.signal;
    if (fn === 'deporte_guardar' && txt.length < 15000) o.keepalive = true;      // termina de enviarse aunque se cierre la app
    var p = fetch(CONF.url + '/rest/v1/rpc/' + fn, o).then(function (r) { return r.text().then(function (t) { return { s: r.status, t: t }; }); });
    return conTope_(p, 20000, 'La conexión no responde').catch(function (e) { if (ctl) try { ctl.abort(); } catch (x) {} throw errRed_(e && e.message); });
  }).then(function (r) {
    if (r.s < 300) return JSON.parse(r.t || 'null');
    if (r.s === 401 && !repetida) return SB.auth.refreshSession().catch(function () {}).then(function () { return rpc_(fn, cuerpo, true); });
    var e = new Error('Base de datos ' + r.s + ': ' + r.t.slice(0, 300));
    e.choque = r.s === 409 && /choque/.test(r.t);
    // solo un 400 o un 422 quieren decir «ese cambio no vale»: con cualquier otra cosa (permisos, función que falta, servidor caído…) lo pendiente se conserva
    e.red = !e.choque && r.s !== 400 && r.s !== 422;
    throw e;
  });
}

var CARGADA_ = false, CONECTADA_ = false, OCUPADO_ = false, SINC_ = false, SOLO_ = false, TAPADO_ = false, SIN_RED_ = false, FALLOS_ = 0, REINTENTO_T_ = null;
var DURANTE_ = null;    // avisos de tiempo real que llegan mientras se baja la foto de los datos
var SNAP_T_ = 0;        // de cuándo es la última foto

function motor_() {
  if (OCUPADO_ || !CONECTADA_) return;
  if (!SINC_ && !PEND_.length) return avisaEstado_();
  OCUPADO_ = true; clearTimeout(REINTENTO_T_); avisaEstado_();
  (SINC_ || !CARGADA_ ? sincroniza_() : envia_()).then(function () {
    OCUPADO_ = false; SIN_RED_ = false; FALLOS_ = 0; motor_(); subeArchivos_();
  }, function (e) {
    OCUPADO_ = false; DURANTE_ = null;
    if (e && e.sinAcceso) { CONECTADA_ = false; if (AVISOS_.sinAcceso) AVISOS_.sinAcceso(); return; }
    if (!e || !e.red) console.error(e);
    SIN_RED_ = true; SINC_ = true;            // al volver, primero lo fresco y encima lo pendiente
    REINTENTO_T_ = setTimeout(motor_, [1500, 3000, 6000, 12000][Math.min(FALLOS_++, 3)]);
    avisaEstado_();
  });
}
function sincroniza_() {
  SINC_ = false; DURANTE_ = [];
  var minis = minisDeAqui_();
  return rpc_('deporte_sync', { p_ver: VER_, p_lotes: PEND_.map(function (l) { return l.id; }), p_minis: Object.keys(minis) }).then(function (r) {
    if (!r || !r.yo) { var e = new Error('Sin acceso'); e.sinAcceso = true; throw e; }
    var evs = DURANTE_, hechos = {}, cambiadas = []; DURANTE_ = null;
    // si mientras tanto se ha tocado algo de una tabla que no viene, se pide otra vez (ya la pedirá entera)
    if (CARGADA_ && PEND_.some(function (l) { return l.cambios.some(function (c) { return !r.datos[c.t]; }); })) { SINC_ = true; return; }
    r.lotes.forEach(function (id) { hechos[id] = 1; });
    var tenia = PEND_.length;
    Object.keys(r.datos).forEach(function (t) {
      var n = HOJA_DE_[t], x = meter_(n, r.datos[t], minis);
      if (x.falta) { delete VER_[t]; SINC_ = true; } else VER_[t] = r.ver[t];
      if (x.distinto || tenia) cambiadas.push(n);
    });
    CARGADA_ = true; RECIENTES_ = []; SNAP_T_ = Date.parse(r.hora) || 0;
    // lo pendiente, otra vez encima de los datos frescos
    var quedan = [];
    PEND_.forEach(function (l) {
      if (hechos[l.id]) { BORRA_.push(l.id); return; }
      try { corre_(l); } catch (e) { l.cambios = []; if (AVISOS_.descartado) AVISOS_.descartado(l, e); }
      if (l.cambios.length) quedan.push(l); else BORRA_.push(l.id);
    });
    PEND_ = quedan;
    if (quedan.length) apunta_('pend', quedan, 'id');
    evs.forEach(function (x) { aplicarCambio_(x[0], x[1]); });
    guardaCopia_();
    if (evs.length || cambiadas.length) cambiado_();
    if (AVISOS_.lista) { var f = AVISOS_.lista; AVISOS_.lista = null; f(); }
  });
}
function envia_() {
  var L = PEND_.slice(0, SOLO_ ? 1 : 50);
  var quita = function () { PEND_ = PEND_.filter(function (l) { return L.indexOf(l) < 0; }); L.forEach(function (l) { BORRA_.push(l.id); }); guardaCopia_(); };
  return rpc_('deporte_guardar', { p_lotes: L.map(function (l) { return { id: l.id, c: (l.choques || 0) < 12 ? l.cambios : l.cambios.map(function (c) { return Object.assign({ f: 1 }, c); }) }; }) }).then(function (r) {
    var t = Date.parse(r.hora) || Date.now();
    RECIENTES_ = RECIENTES_.filter(function (x) { return x.t > t - 60000; });
    L.forEach(function (l) { RECIENTES_.push({ cambios: l.cambios, t: t }); });
    quita();
    if (!PEND_.length) SOLO_ = false;
    if (TAPADO_) { TAPADO_ = false; SINC_ = true; }
  }, function (e) {
    if (e.red) throw e;
    if (e.choque) { L.forEach(function (l) { l.choques = (l.choques || 0) + 1; }); SINC_ = true; return; }   // otro ha tocado lo mismo a la vez: lo fresco y encima lo mío
    if (L.length > 1) { SOLO_ = true; return; }         // la base de datos rechaza algo: se envían de uno en uno
    quita(); VER_ = {}; SINC_ = true;                   // el rechazado no se guarda: se vuelve a lo que hay en Supabase, y se avisa con lo que era
    if (AVISOS_.descartado) AVISOS_.descartado(L[0], e);
  });
}
function pideSync_() { SINC_ = true; motor_(); }
function estado_() { return { pendientes: PEND_.length + ARCH_.length, sinRed: SIN_RED_, vivo: VIVO_, mal: MAL_ }; }
function avisaEstado_() { if (AVISOS_.estado) AVISOS_.estado(estado_()); }

/* ---------------- 📷 Fotos y 📍 tracks: al cajón público «deporte» de Supabase Storage ---------------- */
var BUCKET_ = 'deporte';
var ARCH_ = [];               // archivos sin subir: { ruta, blob, uid }
var SUBIENDO_ = false, SUBE_T_ = null, BLOBS_ = {};
function bytes_(base64) {
  var bin = atob(String(base64 || '')), n = bin.length, u8 = new Uint8Array(n);
  for (var i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
function nombreLimpio_(s) { return String(s || 'archivo').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.\-]+/g, '_').slice(-80); }
function urlPublica_(ruta) { return SB.storage.from(BUCKET_).getPublicUrl(ruta).data.publicUrl; }
function pendiente_(ruta) { return ARCH_.filter(function (a) { return a.ruta === ruta; })[0]; }
/* Apunta el archivo en el dispositivo y lo sube por detrás. Devuelve {id: 'sb:ruta', url} (lo mismo que devolvían subirFoto y subirTrack con Drive) */
function subir_(carpeta, nombre, mime, base64) {
  var ruta = carpeta + '/' + Date.now().toString(36) + '-' + Utilities.getUuid().slice(0, 8) + '-' + nombreLimpio_(nombre);
  var a = { ruta: ruta, blob: new Blob([bytes_(base64)], { type: mime || 'application/octet-stream' }), uid: UID_ };
  ARCH_.push(a); avisaEstado_();
  return apunta_('archivos', [a], 'ruta').then(function () { subeArchivos_(); return { id: 'sb:' + ruta, url: urlPublica_(ruta), nombre: nombre }; });
}
function subeArchivos_() {
  if (SUBIENDO_ || !CONECTADA_ || !ARCH_.length) return;
  clearTimeout(SUBE_T_); SUBIENDO_ = true;
  var a = ARCH_[0], tope = 60000 + (a.blob.size || 0) / 20;
  conTope_(SB.storage.from(BUCKET_).upload(a.ruta, a.blob, { contentType: a.blob.type, upsert: false }), tope, 'La conexión no responde').then(function (r) {
    var e = r && r.error, txt = e ? String(e.message || '') + ' ' + (e.statusCode || e.status || '') : '';
    if (e && !/already exists|duplicate/i.test(txt)) {
      if (!/too large|exceeded|mime|\b413\b|\b415\b|invalid key/i.test(txt)) throw errRed_(txt);         // pasajero: se queda guardado y se reintenta
      if (AVISOS_.descartado) AVISOS_.descartado({ fn: 'subirFoto', args: [a.ruta.replace(/^[^/]*\/[^-]*-[^-]*-/, '')], hora: Date.now() }, new Error(e.message));
    }
    ARCH_ = ARCH_.filter(function (x) { return x !== a; }); SUBIENDO_ = false;
    transaccion_(['archivos'], 'readwrite', function (tx) { tx.objectStore('archivos').delete(a.ruta); });
    avisaEstado_(); subeArchivos_();
  }).catch(function () { SUBIENDO_ = false; SUBE_T_ = setTimeout(subeArchivos_, 8000); avisaEstado_(); });
}
function subirFoto(nombre, base64) { return subir_('fotos', (nombre || 'foto') + '.jpg', 'image/jpeg', base64); }
function subirTrack(nombre, base64, mime) { return subir_('tracks', nombre || ('track-' + Date.now() + '.gpx'), mime, base64); }
/* Dónde está una foto: en el cajón de Supabase (sb:…), en otra web (https:…) o en Drive (ID de archivo) */
function urlFoto_(id) {
  id = String(id || '');
  if (/^sb:/.test(id)) {
    var ruta = id.slice(3), a = pendiente_(ruta);
    if (a && typeof URL !== 'undefined' && URL.createObjectURL) return BLOBS_[ruta] || (BLOBS_[ruta] = URL.createObjectURL(a.blob));      // aún no se ha subido: se ve la de aquí
    return urlPublica_(ruta);
  }
  if (/^https?:/i.test(id)) return id;
  return 'https://lh3.googleusercontent.com/d/' + id + '=w1600';
}
function fotoData(id) { return urlFoto_(id); }
/* Lee el track para dibujarlo: los del cajón se leen directos; los de Drive no se pueden leer desde la web (se abren con su enlace) */
function leerTrack(id) {
  id = String(id || '');
  if (!/^sb:/.test(id)) throw new Error('Este track está en Drive: ábrelo con su enlace');
  var a = pendiente_(id.slice(3));
  if (a) return a.blob.text();
  return fetch(urlPublica_(id.slice(3))).then(function (r) { if (!r.ok) throw new Error('No he podido leer el track (' + r.status + ')'); return r.text(); }, function () { throw new Error('Para ver el recorrido hace falta conexión'); });
}
/* Trae una foto desde un enlace (imagen directa, página de la tienda…): la descarga la función «conocimientos» de Supabase,
 * que la guarda en su cajón público y devuelve su dirección. Devuelve {id, url, data} como hacía Apps Script (data = de dónde hacer la miniatura). */
function fotoDesdeEnlace(nombre, u) {
  u = String(u || '').trim(); if (!/^https?:/i.test(u)) u = 'https://' + u;
  var dr = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=|thumbnail\?id=)([\w-]+)/) || u.match(/googleusercontent\.com\/d\/([\w-]+)/);
  if (dr) return { id: dr[1], url: 'https://drive.google.com/file/d/' + dr[1] + '/view', data: urlFoto_(dr[1]) };
  if (/\/storage\/v1\/object\/public\//.test(u)) return { id: u, url: u, data: u };
  return SB.functions.invoke('conocimientos', { body: { accion: 'imagen', url: u } }).then(function (r) {
    if (r.error) {
      var ctx = r.error.context;
      if (ctx && typeof ctx.json === 'function') return ctx.json().then(function (j) { throw new Error((j && j.error) || r.error.message); }, function () { throw new Error(r.error.message); });
      throw new Error(/fetch|send a request/i.test(r.error.message) ? 'Para traer una foto de un enlace hace falta conexión' : r.error.message || String(r.error));
    }
    if (r.data && r.data.error) throw new Error(r.data.error);
    var url = r.data.resultado;
    return { id: url, url: url, data: url };
  });
}

/* ---------------- Las funciones que llama la página (las mismas que usaba con Apps Script) ---------------- */
var LEEN_ = { getData: getData, subirFoto: subirFoto, subirTrack: subirTrack, leerTrack: leerTrack, fotoData: fotoData, fotoDesdeEnlace: fotoDesdeEnlace };
var CAMBIAN_ = { guardar: guardar, guardarLote: guardarLote, borrar: borrar, borrarSesion: borrarSesion, completarPlan: completarPlan, marcarCheck: marcarCheck,
  guardarSesionGym: function (s, filas) { vivos_('Sesiones', [s]); return guardarSesionGym(s, filas); }, guardarPersona: function (p) { vivos_('Personas', [p]); return guardarPersona(p); } };
var LOTE_N_ = 0, ULT_ = 0;
/* En orden aunque el reloj del aparato se atrase */
function idLote_() { ULT_ = Math.max(Date.now(), ULT_); return ULT_.toString(36) + ('000' + (LOTE_N_++ % 46656).toString(36)).slice(-3) + '-' + Math.random().toString(36).slice(2, 8); }
/* Hace una operación en memoria y apunta en el lote qué ha cambiado */
function corre_(lote) {
  var r; LOTE_ = lote; IDN_ = 0;
  try { r = CAMBIAN_[lote.fn].apply(null, JSON.parse(JSON.stringify(lote.args))); lote.cambios = cambios_(); }
  catch (e) { deshace_(); throw e; }
  finally { LOTE_ = null; }
  return r;
}
function llamar_(fn, args) {
  if (LEEN_[fn]) return LEEN_[fn].apply(null, args);
  if (!CAMBIAN_[fn]) throw new Error('La web no sabe hacer «' + fn + '»');
  if (!CARGADA_) throw new Error('Los datos aún no han llegado');
  var lote = { hora: Date.now(), fn: fn, args: JSON.parse(JSON.stringify(args)), ids: [], uid: UID_, cambios: [] }, r = corre_(lote);
  if (lote.cambios.length) {
    lote.id = idLote_();
    PEND_.push(lote); apunta_('pend', [lote], 'id'); guardaCopia_(); motor_();
  }
  return r;
}

/* ---------------- Tiempo real: lo que cambia en otro aparato entra solo ---------------- */
/* Lo mío que aún no se ha guardado (o se guardó después de este aviso) se queda encima. null = lo he borrado yo */
function encima_(t, id, row, commit) {
  var L = RECIENTES_.filter(function (x) { return x.t > commit; }).concat(PEND_), o = row;
  for (var i = 0; i < L.length; i++) for (var j = 0; j < L[i].cambios.length; j++) {
    var c = L[i].cambios[j], v = null;
    if (c.t !== t) continue;
    if (c.b) { if (c.b.indexOf(id) >= 0) return null; }
    else if (c.v) { if (c.k.indexOf(id) >= 0) v = c.v; }
    else if (c.n) v = c.n.filter(function (x) { return x.id === id; })[0];
    if (v) {
      if (L[i].id && Object.keys(v).some(function (x) { return x in row && String(row[x] == null ? '' : row[x]) !== String(v[x] == null ? '' : v[x]); })) TAPADO_ = true;
      o = Object.assign({}, o, v);
    }
  }
  return o;
}
function aplicarCambio_(tabla, ev) {
  var n = HOJA_DE_[tabla]; if (!n || !HOJAS_[n]) return false;
  var commit = Date.parse(ev.commit_timestamp || '') || Infinity;
  if (commit < SNAP_T_ - 500) return false;              // ya venía en la última foto
  delete VER_[tabla];
  if (ev.eventType === 'DELETE') return quitaFila_(n, String((ev.old || {}).id));
  var row = ev.new || {}, id = String(row.id == null ? '' : row.id);
  row = encima_(tabla, id, row, commit);
  return row ? ponFila_(n, row) : false;
}
var CAMBIO_T_ = null;
function cambiado_() { if (!CAMBIO_T_) CAMBIO_T_ = setTimeout(function () { CAMBIO_T_ = null; if (AVISOS_.cambio) AVISOS_.cambio(); }, 20); }     // varios avisos seguidos: se pinta una vez
var CANAL_ = null, CANAL_N_ = 0, VIVO_ = false;
function escuchar_() {
  var viejo = CANAL_, n = ++CANAL_N_; VIVO_ = false;
  if (viejo) try { SB.removeChannel(viejo); } catch (e) {}
  var canal = CANAL_ = SB.channel('deporte-' + n + '-' + Math.random().toString(36).slice(2, 7));
  Object.keys(HOJA_DE_).forEach(function (t) {
    canal.on('postgres_changes', { event: '*', schema: 'public', table: t }, function (ev) {
      if (n !== CANAL_N_) return;
      if (DURANTE_) DURANTE_.push([t, ev]);
      if (aplicarCambio_(t, ev)) { cambiado_(); guardaCopia_(); }
    });
  });
  // «system» avisa de cuándo empiezan de verdad a llegar los cambios: entonces se pide lo que haya podido escaparse
  canal.on('system', {}, function (m) { if (n === CANAL_N_ && m && m.extension === 'postgres_changes' && m.status === 'ok') { VIVO_ = true; pideSync_(); } });
  canal.subscribe(function (estado) {
    if (n !== CANAL_N_) return;
    if (estado === 'SUBSCRIBED') setTimeout(function () { if (n === CANAL_N_ && !VIVO_) { VIVO_ = true; pideSync_(); } }, 3000);
    else { VIVO_ = false; avisaEstado_(); }
  });
}
/* Red de seguridad: cada minuto se comprueba que no falte nada (o cada 8 s si el tiempo real está caído) */
var VIGIA_ = 0;
function vigila_() {
  if (VIGIA_) return; VIGIA_ = 1;
  var ult = Date.now();
  setInterval(function () {
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!CONECTADA_ || Date.now() - ult < (VIVO_ ? 60000 : 8000)) return;
    ult = Date.now(); if (!SIN_RED_) pideSync_();
  }, 4000);
}

var AVISOS_ = {};
return {
  /* avisos: { cambio(), estado(e), descartado(lote, error), lista(), sinAcceso() } */
  iniciar: function (conf, sb, avisos) { CONF.url = conf.url; CONF.key = conf.key; SB = sb; AVISOS_ = avisos || {}; },
  abrirCopia: abreCopia_,
  conectar: function (uid) { UID_ = uid; if (CONECTADA_) return; CONECTADA_ = true; pideSync_(); escuchar_(); vigila_(); },
  /* la app vuelve a la pantalla o vuelve la conexión: lo fresco ya, y el tiempo real de nuevo si ha podido morir */
  volver: function (msFuera) { if (!CONECTADA_) return; FALLOS_ = 0; if (msFuera > 20000 || !VIVO_) escuchar_(); pideSync_(); subeArchivos_(); },
  llamar: function (fn, args) { try { return Promise.resolve(llamar_(fn, JSON.parse(JSON.stringify(args || [])))); } catch (e) { return Promise.reject(e); } },
  hoy: hoy_, estado: estado_, olvidar: olvida_, guardaYa: guardaCopiaYa_
};
})();
