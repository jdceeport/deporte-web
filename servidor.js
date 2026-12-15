/* =====================================================================
 *  🏅 Deporte · Nivel 2 — «el servidor dentro de la página»
 *
 *  Aquí corre en el navegador el MISMO código que la app de Apps Script (Código.gs: leer, guardar, borrar,
 *  entrenos de gym, plan de mantenimiento…), pero las «pestañas» son copias en memoria de las tablas deporte_* de Supabase.
 *  Al terminar cada operación se guarda en Supabase solo lo que ha cambiado.
 *  Las fotos y los tracks nuevos van al cajón «deporte» de Supabase Storage; los que ya estaban en Drive se siguen viendo allí.
 *  Solo entra Juan Diego (lo decide Supabase con mt_soy_yo()).
 *  Este archivo lo genera build.js: no lo edites a mano.
 * ===================================================================== */
var SERVIDOR = (function () {

var CONF = { url: '', key: '' };
var SB = null;                 // cliente de supabase-js (sesión, archivos y función «conocimientos»)

/* ---------------- Lo justo de Apps Script para que el código funcione aquí ---------------- */
var FMT_ = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
var Utilities = {
  formatDate: function (d, tz, fmt) {
    var p = {}; FMT_.formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    return fmt.replace(/'T'/g, 'T').replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second);
  },
  getUuid: function () { return (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function () { return Math.floor(Math.random() * 16).toString(16); }); },
  sleep: function () {}
};
var LockService = { getScriptLock: function () { return { waitLock: function () {}, tryLock: function () { return true; }, releaseLock: function () {}, hasLock: function () { return true; } }; } };
var Session = { getScriptTimeZone: function () { return 'Europe/Madrid'; } };
var SpreadsheetApp = { getActive: function () { return LIBRO_; }, flush: function () {} };
var UrlFetchApp = { fetch: function () { throw new Error('En la web esto lo hace la función «conocimientos» de Supabase'); } };
var HtmlService = {}, DriveApp = {};

/* ---------------- Las «pestañas»: tablas de Supabase copiadas en memoria, con lo justo de una hoja de Google ---------------- */
var TABLA_ = { Bicis: 'deporte_bicis', Componentes: 'deporte_componentes', Plan: 'deporte_plan', Mantenimientos: 'deporte_mantenimientos',
  Talleres: 'deporte_talleres', Checklist: 'deporte_checklist', EstadoChecklist: 'deporte_estado_checklist', Sesiones: 'deporte_sesiones',
  Series: 'deporte_series', Rutinas: 'deporte_rutinas', Rutas: 'deporte_rutas', Personas: 'deporte_personas', ClubInfo: 'deporte_club_info',
  ClubTemas: 'deporte_club_temas', Herramientas: 'deporte_herramientas', Accesorios: 'deporte_accesorios' };
// Columnas que son texto aunque parezcan números (teléfonos, tallas, años…)
var COLS_TEXTO = { Talleres: ['telefono'], Personas: ['telefono'], Rutas: ['rest_tel'], Bicis: ['talla', 'anio'], EstadoChecklist: ['marcados'], ClubTemas: ['talla'] };
var HOJAS_ = {};               // nombre → Hoja
var ORIG_ = {};                // nombre → { id: huella de la fila tal como está en Supabase }

// Como Google Sheets: un texto que es un número se guarda como número (salvo en las columnas de texto)
function celda_(n, col, x) {
  if (x === undefined || x === null) return '';
  if (typeof x === 'boolean') return x;
  if (typeof x === 'number') return isFinite(x) ? x : '';
  var s = String(x);
  var texto = (COLS_TEXTO[n] && COLS_TEXTO[n].indexOf(col) >= 0) || col === 'id' || /_id$/.test(col) || /^(foto_url|track_url|mini|enlace|notas)$/.test(col);
  if (!texto && /^-?\d+(\.\d+)?$/.test(s.trim()) && s.trim().length < 16) return Number(s.trim());
  return s;
}
function Hoja(nombre, cab, filas) { this.n = nombre; this.v = [cab.slice()].concat(filas); }
Hoja.prototype.getName = function () { return this.n; };
Hoja.prototype.getLastRow = function () { return this.v.length; };
Hoja.prototype.getLastColumn = function () { return this.v[0].length; };
Hoja.prototype.getMaxRows = function () { return this.v.length + 1000; };
Hoja.prototype.appendRow = function (a) { var h = this; this.v.push(this.v[0].map(function (c, i) { return celda_(h.n, c, a[i]); })); return this; };
Hoja.prototype.deleteRow = function (r) { if (r >= 2) this.v.splice(r - 1, 1); return this; };
Hoja.prototype.setFrozenRows = function () { return this; };
Hoja.prototype.getRange = function (r, c, nr, nc) { return new Rango(this, r, c, nr || 1, nc || 1); };
function Rango(h, r, c, nr, nc) { this.h = h; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
Rango.prototype.getValues = function () {
  var out = [];
  for (var i = 0; i < this.nr; i++) { var f = this.h.v[this.r - 1 + i] || [], o = []; for (var j = 0; j < this.nc; j++) { var x = f[this.c - 1 + j]; o.push(x === undefined ? '' : x); } out.push(o); }
  return out;
};
Rango.prototype.getValue = function () { return this.getValues()[0][0]; };
Rango.prototype.setValues = function (vals) {
  var h = this.h, cab = h.v[0];
  for (var i = 0; i < vals.length; i++) {
    var ri = this.r - 1 + i;
    if (ri === 0) { vals[i].forEach(function (x, j) { cab[this.c - 1 + j] = x; }, this); continue; }   // la cabecera no se cambia en la web
    while (h.v.length <= ri) h.v.push(cab.map(function () { return ''; }));
    for (var j = 0; j < vals[i].length; j++) h.v[ri][this.c - 1 + j] = celda_(h.n, cab[this.c - 1 + j], vals[i][j]);
  }
  return this;
};
Rango.prototype.setValue = function (x) { return this.setValues([[x]]); };
Rango.prototype.setNumberFormat = function () { return this; };
Rango.prototype.setFontWeight = function () { return this; };
var LIBRO_ = {
  getSheetByName: function (n) { return HOJAS_[n] || null; },
  insertSheet: function () { throw new Error('En la web no se crean pestañas'); },
  getSheets: function () { return Object.keys(HOJAS_).map(function (k) { return HOJAS_[k]; }); },
  deleteSheet: function () {}
};

/* ===================== Código.gs de Deporte (tal cual) ===================== */

/**
 * 🏅 DEPORTE — App de Juan Diego
 * MTB · Caminar · Gym fuera · Gym en casa · Bicis (mantenimiento, componentes, checklist) · Herramientas · Accesorios · Talleres
 * Hoja de Google + Apps Script (script vinculado a la hoja "Deporte").
 */

const ESQUEMA = {
  Bicis:          ['id','nombre','marca','modelo','tipo','anio','talla','rueda','electrica','motor','bateria','pres_del','pres_tras','km_inicial','fecha_compra','tienda','precio','notas','foto_id','foto_url','mini'],
  Componentes:    ['id','bici_id','categoria','nombre','marca','modelo','fecha_montaje','km_montaje','precio','tienda','estado','notas'],
  Plan:           ['id','bici_id','tarea','ambito','cada_dias','cada_km','ultima_fecha','ultimo_km','proxima_fecha','nota','activo'],
  Mantenimientos: ['id','bici_id','fecha','tipo','tarea','taller_id','km','coste','estado','notas','plan_id'],
  Talleres:       ['id','nombre','telefono','direccion','web','especialidad','notas'],
  Checklist:      ['id','bici_id','fase','orden','texto'],
  EstadoChecklist:['id','marcados','actualizado'],
  Sesiones:       ['id','fecha','deporte','bici_id','titulo','km','desnivel','duracion_min','sensaciones','rutina_id','notas','companeros','ruta_id','track_id','track_url','enlace','foto_id','foto_url','mini'],
  Series:         ['id','sesion_id','orden','ejercicio','serie','reps','peso','notas'],
  Rutinas:        ['id','nombre','deporte','ejercicios','notas'],
  Rutas:          ['id','nombre','zona','deporte','km','desnivel','dificultad','estado','categoria','origen','enlace','track_id','track_url','fecha_alta','notas','fecha_prog','quedada','companeros_prog','etiquetas','restaurante','rest_tel','rest_enlace','rest_notas','foto_id','foto_url','mini','fecha_hecha','favorita'],
  Personas:       ['id','nombre','apodo','telefono','del_club','activo','notas'],
  ClubInfo:       ['id','nombre','web','contacto','cuota','notas'],
  ClubTemas:      ['id','tipo','titulo','fecha','talla','cantidad','importe','pagado','estado','notas'],
  Herramientas:   ['id','nombre','marca','modelo','categoria','ubicacion','mochila','fecha_compra','precio','tienda','foto_id','foto_url','mini','notas'],
  Accesorios:     ['id','nombre','marca','modelo','categoria','estado','bici_id','ubicacion','fecha_compra','precio','tienda','precio_venta','foto_id','foto_url','mini','notas']
};

const CARPETA_TRACKS = 'Deporte - Tracks';
const CARPETA_FOTOS = 'Deporte - Fotos';

/* ---------- Web app ---------- */
function doGet() {
  asegurarHojas_();
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Deporte')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Ejecútalo UNA vez desde el editor: crea las pestañas y mete los datos iniciales. */
function setup() {
  asegurarHojas_();
  sembrar_();
}

/* ---------- Lectura ---------- */
function getData() {
  asegurarHojas_();
  const o = {};
  Object.keys(ESQUEMA).forEach(n => o[n] = leer_(n));
  o.hoy = hoy_();
  return o;
}

function leer_(n) {
  const sh = ss_().getSheetByName(n);
  const lr = sh.getLastRow(), lc = sh.getLastColumn();
  if (lr < 2) return [];
  const v = sh.getRange(1, 1, lr, lc).getValues();
  const h = v.shift();
  const tz = Session.getScriptTimeZone();
  return v.filter(r => r.some(x => x !== '')).map(r => {
    const o = {};
    h.forEach((k, i) => {
      let x = r[i];
      if (x instanceof Date) x = Utilities.formatDate(x, tz, 'yyyy-MM-dd');
      o[k] = x;
    });
    return o;
  });
}

/* ---------- Escritura ---------- */
function guardar(n, obj) {
  return conLock_(() => guardar_(n, obj));
}

function guardarLote(n, lista) {
  return conLock_(() => lista.map(o => guardar_(n, o)));
}

function borrar(n, id) {
  return conLock_(() => {
    const sh = ss_().getSheetByName(n);
    const f = buscarFila_(sh, id);
    if (f) sh.deleteRow(f);
    return true;
  });
}

/** Guarda un entreno de gym con todas sus series (reemplaza las anteriores). */
function guardarSesionGym(sesion, filas) {
  return conLock_(() => {
    guardar_('Sesiones', sesion);
    borrarDonde_('Series', 'sesion_id', sesion.id);
    const nuevas = filas.map(f => Object.assign({}, f, { id: nuevoId_(), sesion_id: sesion.id }));
    anadir_('Series', nuevas);
    return sesion;
  });
}

function borrarSesion(id) {
  return conLock_(() => {
    borrarDonde_('Series', 'sesion_id', id);
    const sh = ss_().getSheetByName('Sesiones');
    const f = buscarFila_(sh, id);
    if (f) sh.deleteRow(f);
    return true;
  });
}

/** Marca como hecha una tarea periódica: crea el registro y recalcula la próxima fecha. */
function completarPlan(planId, d) {
  return conLock_(() => {
    const plan = leer_('Plan').find(p => String(p.id) === String(planId));
    if (!plan) throw new Error('Tarea no encontrada');
    const fecha = d.fecha || hoy_();
    guardar_('Mantenimientos', {
      bici_id: plan.bici_id, fecha: fecha,
      tipo: plan.ambito === 'taller' ? 'taller' : 'personal',
      tarea: plan.tarea, taller_id: d.taller_id || '', km: d.km, coste: d.coste,
      estado: 'hecho', notas: d.notas || '', plan_id: plan.id
    });
    const prox = plan.cada_dias ? sumarDias_(fecha, Number(plan.cada_dias)) : '';
    guardar_('Plan', { id: plan.id, ultima_fecha: fecha, ultimo_km: d.km, proxima_fecha: prox });
    return true;
  });
}

/* ---------- Tracks (GPX, KML, FIT…) en Drive ---------- */
function subirTrack(nombre, base64, mime) {
  const it = DriveApp.getFoldersByName(CARPETA_TRACKS);
  const carpeta = it.hasNext() ? it.next() : DriveApp.createFolder(CARPETA_TRACKS);
  const blob = Utilities.newBlob(Utilities.base64Decode(base64), mime || 'application/octet-stream', nombre);
  const f = carpeta.createFile(blob);
  return { id: f.getId(), url: f.getUrl(), nombre: f.getName() };
}

function leerTrack(id) {
  const f = DriveApp.getFileById(id);
  if (f.getSize() > 15 * 1024 * 1024) throw new Error('Track demasiado grande para dibujarlo');
  return f.getBlob().getDataAsString();
}

/* ---------- Fotos de herramientas y accesorios en Drive ---------- */
function subirFoto(nombre, base64) {
  const it = DriveApp.getFoldersByName(CARPETA_FOTOS);
  const carpeta = it.hasNext() ? it.next() : DriveApp.createFolder(CARPETA_FOTOS);
  const blob = Utilities.newBlob(Utilities.base64Decode(base64), 'image/jpeg', (nombre || 'foto') + '.jpg');
  const f = carpeta.createFile(blob);
  return { id: f.getId(), url: f.getUrl() };
}

/** Trae una foto desde un enlace (imagen directa o la foto principal de la página de la tienda) y la guarda en Drive.
 *  Devuelve también la imagen en base64 para hacer la miniatura en el móvil. */
function fotoDesdeEnlace(nombre, u) {
  u = String(u || '').trim(); if (!/^https?:/i.test(u)) u = 'https://' + u;
  const op = { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131 Safari/537.36' } };
  const dr = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=|thumbnail\?id=)([\w-]+)/) || u.match(/googleusercontent\.com\/d\/([\w-]+)/);
  let blob, ct;
  if (dr) { blob = DriveApp.getFileById(dr[1]).getBlob(); ct = blob.getContentType(); }
  else {
    let r = UrlFetchApp.fetch(u, op); ct = String(r.getHeaders()['Content-Type'] || r.getHeaders()['content-type'] || '');
    if (!/image/i.test(ct)) {
      const html = r.getContentText();
      const m = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*content=["']([^"']+)["']/i) ||
                html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image|twitter:image)["']/i);
      if (!m) throw new Error('No he encontrado ninguna foto en esa página');
      r = UrlFetchApp.fetch(m[1].replace(/&amp;/g, '&'), op);
      ct = String(r.getHeaders()['Content-Type'] || r.getHeaders()['content-type'] || '');
      if (!/image/i.test(ct)) throw new Error('No he podido descargar la foto de esa página');
    }
    blob = r.getBlob();
  }
  const it = DriveApp.getFoldersByName(CARPETA_FOTOS);
  const carpeta = it.hasNext() ? it.next() : DriveApp.createFolder(CARPETA_FOTOS);
  const f = carpeta.createFile(blob.setName((nombre || 'foto') + '.' + ((String(ct).split('/')[1] || 'jpg').split(';')[0])));
  return { id: f.getId(), url: f.getUrl(), data: 'data:' + (ct || 'image/jpeg').split(';')[0] + ';base64,' + Utilities.base64Encode(blob.getBytes()) };
}

/** Devuelve la foto guardada en Drive (para verla en grande con zoom). */
function fotoData(id) {
  const b = DriveApp.getFileById(id).getBlob();
  return 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes());
}

/* ---------- Internos ---------- */
function ss_() { return SpreadsheetApp.getActive(); }
function hoy_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function nuevoId_() { return 'x' + Utilities.getUuid().replace(/-/g, '').slice(0, 9); }
function limpiar_(v) { return (v === undefined || v === null) ? '' : v; }

function conLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function sumarDias_(f, n) {
  const p = String(f).split('-');
  const dt = new Date(+p[0], +p[1] - 1, +p[2] + n);
  return Utilities.formatDate(dt, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function cabecera_(sh) { return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]; }

function buscarFila_(sh, id) {
  const lr = sh.getLastRow();
  if (lr < 2) return 0;
  const ids = sh.getRange(2, 1, lr - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return 0;
}

function guardar_(n, obj) {
  const sh = ss_().getSheetByName(n);
  const h = cabecera_(sh);
  /* Red de seguridad: una salida nueva con la misma ruta y el mismo día que una ya apuntada actualiza esa, no crea otra */
  if (!obj.id && n === 'Sesiones' && obj.ruta_id && obj.fecha) {
    const ya = leer_('Sesiones').find(s => String(s.ruta_id) === String(obj.ruta_id) && String(s.fecha) === String(obj.fecha) && String(s.deporte) === String(obj.deporte || s.deporte));
    if (ya) obj.id = ya.id;
  }
  if (!obj.id) obj.id = nuevoId_();
  const fila = buscarFila_(sh, obj.id);
  if (fila) {
    const actual = sh.getRange(fila, 1, 1, h.length).getValues()[0];
    const row = h.map((k, i) => obj.hasOwnProperty(k) ? limpiar_(obj[k]) : actual[i]);
    sh.getRange(fila, 1, 1, h.length).setValues([row]);
  } else {
    sh.appendRow(h.map(k => obj.hasOwnProperty(k) ? limpiar_(obj[k]) : ''));
  }
  return obj;
}

function anadir_(n, objs) {
  if (!objs.length) return;
  const sh = ss_().getSheetByName(n);
  const h = cabecera_(sh);
  const rows = objs.map(o => { if (!o.id) o.id = nuevoId_(); return h.map(k => limpiar_(o[k])); });
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, h.length).setValues(rows);
}

function borrarDonde_(n, campo, valor) {
  const sh = ss_().getSheetByName(n);
  const lr = sh.getLastRow();
  if (lr < 2) return;
  const h = cabecera_(sh);
  const c = h.indexOf(campo);
  const vals = sh.getRange(2, c + 1, lr - 1, 1).getValues();
  for (let i = vals.length - 1; i >= 0; i--) if (String(vals[i][0]) === String(valor)) sh.deleteRow(i + 2);
}

function asegurarHojas_() {
  const ss = ss_();
  Object.keys(ESQUEMA).forEach(n => {
    let sh = ss.getSheetByName(n);
    if (!sh) {
      sh = ss.insertSheet(n);
      sh.getRange(1, 1, 1, ESQUEMA[n].length).setValues([ESQUEMA[n]]).setFontWeight('bold');
      sh.setFrozenRows(1);
    } else {
      const lc = Math.max(1, sh.getLastColumn());
      const head = sh.getRange(1, 1, 1, lc).getValues()[0];
      ESQUEMA[n].forEach(c => {
        if (head.indexOf(c) < 0) sh.getRange(1, sh.getLastColumn() + 1).setValue(c).setFontWeight('bold');
      });
    }
  });
  ['Hoja 1', 'Sheet1', 'Hoja1'].forEach(nm => {
    const h = ss.getSheetByName(nm);
    if (h && h.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(h);
  });
}

/* ---------- Datos iniciales (de tu Mondraker Co-Pilot de Gemini) ---------- */
function sembrar_() {
  if (leer_('Bicis').length) return; // ya sembrado

  const M = 'b_mondraker', B = 'b_bulls';
  anadir_('Bicis', [
    { id: M, nombre: 'Mondraker', marca: 'Mondraker', tipo: 'e-MTB enduro', rueda: '29"', electrica: 'Sí', motor: 'Shimano',
      pres_del: 0.9, pres_tras: 1.4, km_inicial: 0, notas: 'Tija y cambio con batería propia' },
    { id: B, nombre: 'Bulls', marca: 'Bulls', km_inicial: 0, notas: 'Completar modelo, rueda, presiones…' }
  ]);

  anadir_('Componentes', [
    { bici_id: M, categoria: 'Cubiertas', nombre: 'Maxxis Minion DHR II', marca: 'Maxxis', modelo: '29×2.60 WT EXO+ 3C MaxxTerra', estado: 'montado' },
    { bici_id: M, categoria: 'Pedales', nombre: 'OneUp Wave Aluminium', marca: 'OneUp', modelo: 'Wave Aluminium', tienda: 'Endubikes', estado: 'montado' },
    { bici_id: M, categoria: 'Motor / Batería', nombre: 'Motor Shimano', marca: 'Shimano', estado: 'montado' }
  ]);

  const planBase = [
    ['Líquido de ruedas (tubeless)', 120, '', '2025-12-01', ''],
    ['Engrasar cadena', 30, 150, '2025-12-20', ''],
    ['Engrasar suspensión', 90, '', '', 'Localizar producto y ver aplicación'],
    ['Revisión de estado de cubiertas', 30, '', '', ''],
    ['Limpieza general de la bicicleta', 30, '', '2025-12-20', ''],
    ['Limpieza de frenos', 60, '', '', ''],
    ['Limpiar zapatillas', 30, '', '2025-12-20', '']
  ];
  const plan = [];
  planBase.forEach(p => plan.push({ bici_id: M, tarea: p[0], ambito: 'personal', cada_dias: p[1], cada_km: p[2], proxima_fecha: p[3], nota: p[4], activo: 'si' }));
  plan.push({ bici_id: M, tarea: 'Cambio pila tija', ambito: 'personal', cada_dias: 365, proxima_fecha: '2025-12-20', nota: 'Ojo tornillos tija', activo: 'si' });
  plan.push({ bici_id: M, tarea: 'Cambio pila mando cambio', ambito: 'personal', cada_dias: 365, proxima_fecha: '2026-02-28', activo: 'si' });
  planBase.slice(0, 6).forEach(p => plan.push({ bici_id: B, tarea: p[0], ambito: 'personal', cada_dias: p[1], cada_km: p[2], nota: p[4], activo: 'si' }));
  anadir_('Plan', plan);

  anadir_('Mantenimientos', [
    { bici_id: M, fecha: hoy_(), tipo: 'taller', tarea: 'Ajuste de cambio', estado: 'pendiente' },
    { bici_id: M, fecha: hoy_(), tipo: 'taller', tarea: 'Cambiar bomba de frenos / manetas', estado: 'pendiente' }
  ]);

  const mochila = ['Minibomba', 'Cámara de 29"', 'Mechas', 'Juego de llaves Allen', 'Desmontables', 'Bridas', 'Pilas de repuesto', 'Tiritas / Botiquín', 'Chubasquero'];
  const previos = ['Ropa preparada (Mallot, Culotte, Guantes, Casco, Gafas)', 'Cargar Garmin', 'Cargar el móvil', 'Cargar la bici (Batería principal)', 'Rellenar bidón de agua', 'Preparar plátano o barrita', 'Dinero y Cartera (DNI + Tarjeta Sanitaria)', 'Protector solar listo', 'Zapatillas de bici listas', 'Mochila cerrada y lista'];
  const finalM = ['Presión delantera: {del} bares', 'Presión trasera: {tras} bares', 'Verificar carga batería cambio', 'Verificar carga batería tija', 'Baterías físicamente puestas en su sitio', 'Tacto de freno delantero y trasero', 'Funcionamiento del cambio', 'Verificar nivel batería Garmin', 'Garmin colocado en el soporte', 'Móvil guardado encima', 'Casco, guantes, gafas y zapatillas puestas', 'Bidón de agua en el portabidón', 'Protector solar aplicado'];
  const finalB = finalM.filter(t => t.indexOf('batería cambio') < 0 && t.indexOf('batería tija') < 0);
  const ck = [];
  const push = (bici, fase, arr) => arr.forEach((t, i) => ck.push({ bici_id: bici, fase: fase, orden: i + 1, texto: t }));
  push(M, 'mochila', mochila); push(M, 'previos', previos); push(M, 'final', finalM);
  push(B, 'mochila', mochila.map(t => t === 'Cámara de 29"' ? 'Cámara de repuesto (medida de la Bulls)' : t));
  push(B, 'previos', previos); push(B, 'final', finalB);
  anadir_('Checklist', ck);

  anadir_('Rutinas', [
    { nombre: 'Calistenia básica', deporte: 'gymcasa', ejercicios: JSON.stringify([
      { n: 'Flexiones', s: 3, r: '12' }, { n: 'Dominadas', s: 3, r: '6' }, { n: 'Sentadillas', s: 3, r: '15' },
      { n: 'Fondos', s: 3, r: '10' }, { n: 'Plancha', s: 3, r: '40s' }]) },
    { nombre: 'Full body', deporte: 'gymfuera', ejercicios: JSON.stringify([
      { n: 'Sentadilla', s: 3, r: '10' }, { n: 'Press banca', s: 3, r: '10' }, { n: 'Remo con barra', s: 3, r: '10' },
      { n: 'Press militar', s: 3, r: '10' }, { n: 'Peso muerto', s: 3, r: '8' }]) }
  ]);
}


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
