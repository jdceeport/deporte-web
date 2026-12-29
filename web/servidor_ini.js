/* =====================================================================
 *  🏅 Deporte · Nivel 2 — «el servidor dentro de la página»
 *
 *  Aquí corre en el navegador el MISMO código que la app de Apps Script (Código.gs: leer, guardar, borrar,
 *  entrenos de gym, plan de mantenimiento…), pero las «pestañas» son copias en memoria de las tablas deporte_* de Supabase.
 *  Cada operación se hace al instante en memoria y se envía por detrás solo lo que ha cambiado (está explicado más abajo, en «Cambios para la web»).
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


/* ---------------- Las «pestañas»: tablas de Supabase copiadas en memoria, con lo justo de una hoja de Google ---------------- */
var TABLA_ = { Bicis: 'deporte_bicis', Componentes: 'deporte_componentes', Plan: 'deporte_plan', Mantenimientos: 'deporte_mantenimientos',
  Talleres: 'deporte_talleres', Checklist: 'deporte_checklist', EstadoChecklist: 'deporte_estado_checklist', Sesiones: 'deporte_sesiones',
  Series: 'deporte_series', Rutinas: 'deporte_rutinas', Rutas: 'deporte_rutas', Personas: 'deporte_personas', ClubInfo: 'deporte_club_info',
  ClubTemas: 'deporte_club_temas', Herramientas: 'deporte_herramientas', Accesorios: 'deporte_accesorios' };
// Columnas que son números. Todo lo demás es texto tal cual: un modelo «2.40», un décimo «05726» o una rutina «531» no se tocan
var NUM_ = { Bicis: ['pres_del', 'pres_tras', 'km_inicial', 'precio'], Componentes: ['km_montaje', 'precio'], Plan: ['cada_dias', 'cada_km', 'ultimo_km'], Mantenimientos: ['km', 'coste'],
  Checklist: ['orden'], Sesiones: ['km', 'desnivel', 'duracion_min', 'sensaciones'], Series: ['orden', 'serie', 'peso'], Rutas: ['km', 'desnivel'], ClubInfo: ['cuota'],
  ClubTemas: ['cantidad', 'importe'], Herramientas: ['precio'], Accesorios: ['precio', 'precio_venta'] };
var HOJAS_ = {};               // nombre → Hoja
var ORIG_ = {};                // nombre → { id: la fila tal como está en Supabase o en camino }

function celda_(n, col, x) {
  if (x === undefined || x === null) return '';
  if (typeof x === 'number' && !isFinite(x)) return '';
  if (NUM_[n] && NUM_[n].indexOf(col) >= 0) {
    if (typeof x === 'number') return x;
    var s = String(x).trim();
    if (/^-?\d+([.,]\d+)?$/.test(s) && s.length < 16) return Number(s.replace(',', '.'));
    return s;
  }
  return String(x);
}
function Hoja(nombre, cab, filas) { this.n = nombre; this.v = [cab.slice()].concat(filas); this.previo = null; this.mh = {}; }     // mh: id → huella de su miniatura en Supabase
/* Antes del primer cambio de una operación se guarda cómo estaba: así se sabe qué hojas mirar y se puede deshacer si falla a mitad */
Hoja.prototype.toca = function () { if (!this.previo) this.previo = this.v.map(function (f) { return f.slice(); }); };
Hoja.prototype.getName = function () { return this.n; };
Hoja.prototype.getLastRow = function () { return this.v.length; };
Hoja.prototype.getLastColumn = function () { return this.v[0].length; };
Hoja.prototype.getMaxRows = function () { return this.v.length + 1000; };
Hoja.prototype.appendRow = function (a) { var h = this; this.toca(); this.v.push(this.v[0].map(function (c, i) { return celda_(h.n, c, a[i]); })); return this; };
Hoja.prototype.deleteRow = function (r) { this.toca(); if (r >= 2) this.v.splice(r - 1, 1); return this; };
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
  var h = this.h, cab = h.v[0]; h.toca();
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
