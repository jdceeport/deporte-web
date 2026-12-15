
/* ===================== Cambios para la web (sustituyen a las funciones de arriba) ===================== */
function ss_() { return LIBRO_; }
function asegurarHojas_() {}                   // las tablas ya existen en Supabase
function sembrar_() {}                         // los datos ya están migrados: nada que sembrar
function setup() { return 'OK'; }
function doGet() {}

/* ---------------- 📷 Fotos y 📍 tracks: al cajón público «deporte» de Supabase Storage ---------------- */
var BUCKET_ = 'deporte';
function bytes_(base64) {
  var bin = atob(String(base64 || '')), n = bin.length, u8 = new Uint8Array(n);
  for (var i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
function nombreLimpio_(s) { return String(s || 'archivo').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.\-]+/g, '_').slice(-80); }
function urlPublica_(ruta) { return SB.storage.from(BUCKET_).getPublicUrl(ruta).data.publicUrl; }
/* Sube un archivo y devuelve {id: 'sb:ruta', url} (lo mismo que devolvían subirFoto y subirTrack con Drive) */
function subir_(carpeta, nombre, mime, base64) {
  mime = mime || 'application/octet-stream';
  var ruta = carpeta + '/' + Date.now().toString(36) + '-' + Utilities.getUuid().slice(0, 8) + '-' + nombreLimpio_(nombre);
  return SB.storage.from(BUCKET_).upload(ruta, new Blob([bytes_(base64)], { type: mime }), { contentType: mime, upsert: false })
    .then(function (r) { if (r.error) throw new Error('No he podido subir el archivo: ' + r.error.message); return { id: 'sb:' + ruta, url: urlPublica_(ruta), nombre: nombre }; });
}
function subirFoto(nombre, base64) { return subir_('fotos', (nombre || 'foto') + '.jpg', 'image/jpeg', base64); }
function subirTrack(nombre, base64, mime) { return subir_('tracks', nombre || ('track-' + Date.now() + '.gpx'), mime, base64); }
/* Dónde está una foto: en el cajón de Supabase (sb:…), en otra web (https:…) o en Drive (ID de archivo) */
function urlFoto_(id) {
  id = String(id || '');
  if (/^sb:/.test(id)) return urlPublica_(id.slice(3));
  if (/^https?:/i.test(id)) return id;
  return 'https://lh3.googleusercontent.com/d/' + id + '=w1600';
}
function fotoData(id) { return urlFoto_(id); }
/* Lee el track para dibujarlo: los del cajón se leen directos; los de Drive no se pueden leer desde la web (se abren con su enlace) */
function leerTrack(id) {
  id = String(id || '');
  if (!/^sb:/.test(id)) return Promise.reject(new Error('Este track está en Drive: ábrelo con su enlace'));
  return fetch(urlPublica_(id.slice(3))).then(function (r) { if (!r.ok) throw new Error('No he podido leer el track (' + r.status + ')'); return r.text(); });
}
/* Trae una foto desde un enlace (imagen directa, página de la tienda…): la descarga la función «conocimientos» de Supabase,
 * que la guarda en su cajón público y devuelve su dirección. Devuelve {id, url, data} como hacía Apps Script (data = de dónde hacer la miniatura). */
function fotoDesdeEnlace(nombre, u) {
  u = String(u || '').trim(); if (!/^https?:/i.test(u)) u = 'https://' + u;
  var dr = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=|thumbnail\?id=)([\w-]+)/) || u.match(/googleusercontent\.com\/d\/([\w-]+)/);
  if (dr) { var ud = urlFoto_(dr[1]); return Promise.resolve({ id: dr[1], url: 'https://drive.google.com/file/d/' + dr[1] + '/view', data: ud }); }
  if (/\/storage\/v1\/object\/public\//.test(u)) return Promise.resolve({ id: u, url: u, data: u });
  return SB.functions.invoke('conocimientos', { body: { accion: 'imagen', url: u } }).then(function (r) {
    if (r.error) {
      var ctx = r.error.context;
      if (ctx && typeof ctx.json === 'function') return ctx.json().then(function (j) { throw new Error((j && j.error) || r.error.message); }, function () { throw new Error(r.error.message); });
      throw new Error(r.error.message || String(r.error));
    }
    if (r.data && r.data.error) throw new Error(r.data.error);
    var url = r.data.resultado;
    return { id: url, url: url, data: url };
  });
}

/* ---------------- Cargar de Supabase y guardar lo que cambia ---------------- */
function huellaFila_(cab, fila) { var o = {}; cab.forEach(function (c, i) { var x = fila[i]; o[c] = (x === '' || x === undefined || x === null) ? null : String(x); }); return o; }
function leerTabla_(nombre) {
  var todas = [];
  function pagina(desde) {
    return SB.from(TABLA_[nombre]).select('*').order('fila').range(desde, desde + 999).then(function (r) {
      if (r.error) throw new Error('No puedo leer ' + nombre + ': ' + r.error.message);
      todas = todas.concat(r.data || []);
      return (r.data || []).length === 1000 ? pagina(desde + 1000) : todas;
    });
  }
  return pagina(0);
}
var CARGADO_ = false, VIEJO_ = false;
function cargar_() {
  var nombres = Object.keys(TABLA_);
  return Promise.all(nombres.map(leerTabla_)).then(function (res) {
    nombres.forEach(function (n, k) {
      var cab = ESQUEMA[n].slice();
      var filas = res[k].map(function (o) { return cab.map(function (c) { return celda_(n, c, o[c]); }); });
      HOJAS_[n] = new Hoja(n, cab, filas);
      ORIG_[n] = {};
      filas.forEach(function (f) { ORIG_[n][f[0]] = JSON.stringify(huellaFila_(cab, f)); });
    });
    CARGADO_ = true; VIEJO_ = false;
  });
}
/* Lo que ha cambiado en memoria desde la última vez → Supabase (filas nuevas o cambiadas, y las borradas) */
function enviar_() {
  var tareas = [];
  Object.keys(HOJAS_).forEach(function (n) {
    var h = HOJAS_[n], cab = h.v[0], ahora = {}, cambios = [];
    for (var i = 1; i < h.v.length; i++) {
      var o = huellaFila_(cab, h.v[i]);
      if (!o.id || ahora[o.id]) continue;
      var ser = JSON.stringify(o); ahora[o.id] = ser;
      if (ORIG_[n][o.id] !== ser) cambios.push(o);
    }
    var fuera = Object.keys(ORIG_[n]).filter(function (id) { return ahora[id] === undefined; });
    if (cambios.length) tareas.push(SB.from(TABLA_[n]).upsert(cambios, { onConflict: 'id' }).then(function (r) { if (r.error) throw new Error('No he podido guardar en ' + n + ': ' + r.error.message); }));
    if (fuera.length) tareas.push(SB.from(TABLA_[n]).delete().in('id', fuera).then(function (r) { if (r.error) throw new Error('No he podido borrar en ' + n + ': ' + r.error.message); }));
    ORIG_[n] = ahora;
  });
  return Promise.all(tareas).catch(function (e) { VIEJO_ = true; throw e; });
}

/* ---------------- Lo que la página puede pedir ---------------- */
var DATOS_ = { getData: getData, guardar: guardar, guardarLote: guardarLote, borrar: borrar, guardarSesionGym: guardarSesionGym, borrarSesion: borrarSesion, completarPlan: completarPlan, setup: setup };
var FUERA_ = { subirFoto: subirFoto, subirTrack: subirTrack, leerTrack: leerTrack, fotoData: fotoData, fotoDesdeEnlace: fotoDesdeEnlace };
var COLA_ = Promise.resolve();
function listo_() { return (!CARGADO_ || VIEJO_) ? cargar_() : Promise.resolve(); }
function llamar(fn, args) {
  if (FUERA_[fn]) return Promise.resolve().then(function () { return FUERA_[fn].apply(null, args); });   // no tocan las tablas: no esperan a la cola
  if (!DATOS_[fn]) return Promise.reject(new Error('La web no sabe hacer «' + fn + '»'));
  var p = COLA_.then(function () {
    return listo_().then(function () {
      var r = DATOS_[fn].apply(null, args);
      return enviar_().then(function () { return r; });
    });
  });
  COLA_ = p.catch(function () {});
  return p;
}

return {
  iniciar: function (conf, cliente) { CONF.url = conf.url; CONF.key = conf.key; SB = cliente; },
  llamar: llamar,
  viejo: function () { VIEJO_ = true; }
};
})();
