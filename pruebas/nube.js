/* Varios dispositivos de mentira, con reloj simulado, contra un Postgres de verdad (local, PGlite) con las funciones de verdad.
   Los datos son inventados: no se conecta a nada de fuera. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { base, mete, TABLAS } = require('./base.js'), { datosPrueba, ESQUEMA, TABLA } = require('./datos.js');
const CODIGO = new vm.Script(fs.readFileSync(path.join(__dirname, '..', 'servidor.js'), 'utf8') + '\n;this.SERVIDOR = SERVIDOR;', { filename: 'servidor.js' });
const clon = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
/* en el dispositivo los archivos se guardan como archivos, no como texto */
const copia = x => x && x.blob ? Object.assign(clon(Object.assign({}, x, { blob: 0 })), { blob: x.blob }) : clon(x);
const pkDe = () => 'id';
let B = null;
async function mundo(semilla) {
  if (!B) B = await base(null);
  await B.enFila(async () => { await B.db.exec('truncate ' + TABLAS.concat('deporte_lotes').map(t => 'public.' + t).join(',') + ' restart identity'); await mete(B.db, datosPrueba()); });
  const M = new Mundo(semilla); M.T = await M.foto(); return M;
}
class Mundo {
  constructor(semilla) { this.t = Date.UTC(2026, 11, 20, 10); this.cola = []; this.n = 0; this.s = semilla || 1; this.apps = []; this.peticiones = 0; this.choques = 0; this.espera = Promise.resolve(); this.enRed = 0; this.archivos = {}; }
  azar() { let t = this.s = (this.s + 0x6D2B79F5) | 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  entre(a, b) { return a + Math.floor(this.azar() * (b - a + 1)); }
  tras(ms, f, dueno) { const x = { t: this.t + Math.max(0, ms || 0), n: ++this.n, f, dueno }; this.cola.push(x); return x.n; }
  async respira() { do { await this.espera; for (let i = 0; i < 2; i++) await new Promise(setImmediate); } while (this.enRed); }
  async pasa(ms) {
    const fin = this.t + ms; await this.respira();
    for (;;) {
      let m = null; for (const x of this.cola) if (x.t <= fin && (!m || x.t < m.t || (x.t === m.t && x.n < m.n))) m = x;
      if (!m) break;
      this.cola.splice(this.cola.indexOf(m), 1); this.t = Math.max(this.t, m.t);
      if (!m.dueno || m.dueno.viva) m.f();
      await this.respira();
    }
    this.t = fin;
  }
  foto() { return B.enFila(async () => { const r = await B.db.query('select ' + TABLAS.map(t => `(select coalesce(jsonb_object_agg(${pkDe(t)}, to_jsonb(x)), '{}'::jsonb) from public.${t} x) "${t}"`).join(',')); return r.rows[0]; }); }
  /* lo que haya cambiado en la base se avisa a los dispositivos, como el tiempo real de Supabase */
  async reparte() {
    const antes = this.T, ahora = await this.foto(); this.T = ahora;
    TABLAS.forEach(t => { const pk = pkDe(t);
      Object.keys(ahora[t]).forEach(k => { const a = antes[t][k], b = ahora[t][k]; if (!a) this.aviso(t, 'INSERT', b); else if (JSON.stringify(a) !== JSON.stringify(b)) { const f = clon(b); Object.keys(f).forEach(c => { if (String(f[c]).length > 2000 && f[c] === a[c]) delete f[c]; }); this.aviso(t, 'UPDATE', f); } });   // las columnas largas sin cambios no vienen (TOAST)
      Object.keys(antes[t]).forEach(k => { if (!ahora[t][k]) this.aviso(t, 'DELETE', { [pk]: k }); }); });
  }
  aviso(tabla, tipo, fila) {
    this.apps.forEach(a => a.canales.forEach(c => { if (!c.vivo || !a.red()) return;
      const ev = { eventType: tipo, commit_timestamp: new Date(this.t).toISOString(), new: tipo === 'DELETE' ? {} : clon(fila), old: tipo === 'DELETE' ? clon(fila) : {} };
      c.sale = Math.max(c.sale || 0, this.t + this.entre(30, 400)); this.tras(c.sale - this.t, () => { if (c.vivo && a.red()) (c.f[tabla] || []).forEach(f => f(ev)); }, a); }));
  }
  enBase(f) { this.enRed++; const p = this.espera.then(f); this.espera = p.catch(() => {}); return p.finally(() => { this.enRed--; }); }
  rpc(fn, b) {
    this.peticiones++; const hora = new Date(this.t).toISOString();
    return this.enBase(async () => {
      try { const r = await B.llama('yo', fn, b); if (fn === 'deporte_guardar') await this.reparte(); r.hora = hora; return { s: 200, b: r }; }
      catch (e) { if (e.code === 'PT409') { this.choques++; return { s: 409, b: { message: e.message } }; } return { s: 400, b: { message: e.message } }; }
    });
  }
  /* la web anterior: manda la fila entera, tal como la tiene */
  antigua(t, f) { return this.enBase(async () => { const k = Object.keys(f).filter(x => x !== 'fila'); await B.enFila(() => B.db.query(`insert into public.${t} (${k.join(',')}) values (${k.map((x, i) => '$' + (i + 1))}) on conflict (id) do update set ${k.map(x => x + '=excluded.' + x)}`, k.map(x => f[x]))); await this.reparte(); }); }
  sql(q, a) { return this.enBase(async () => { await B.enFila(() => B.db.query(q, a)); await this.reparte(); }); }
  L(t) { return Object.values(this.T['deporte_' + t]); }
}
/* IndexedDB mínimo: vive en el dispositivo, no en la app abierta */
function crearIDB(disco, M, app) {
  return { open: () => { const r = {}; M.tras(1, () => { r.result = { createObjectStore: n => { disco[n] = disco[n] || {}; }, transaction: () => {
    const tx = { objectStore: n => ({ put: (v, k) => { const c = copia(v); ops.push(() => { disco[n][k] = c; }); }, delete: k => ops.push(() => { delete disco[n][k]; }), clear: () => ops.push(() => { disco[n] = {}; }),
      get: k => { const q = {}; lee.push(() => q.onsuccess({ target: { result: copia(disco[n][k]) } })); return q; }, getAll: () => { const q = {}; lee.push(() => q.onsuccess({ target: { result: Object.keys(disco[n]).sort().map(k => copia(disco[n][k])) } })); return q; } }) }, ops = [], lee = [];
    M.tras(2, () => { ops.forEach(f => f()); lee.forEach(f => f()); if (tx.oncomplete) tx.oncomplete(); }, app); return tx; } };
    if (!disco.tablas) r.onupgradeneeded(); r.onsuccess(); }, app); return r; } };
}
class App {
  /* red: 'bien' | 'corte' | 'pierde' (llega, pero la respuesta se pierde) */
  constructor(M, disp) {
    this.M = M; this.disp = disp; this.viva = true; this.canales = []; this.avisos = 0; this.descartados = []; this.errores = []; this.quitados = [];
    disp.disco = disp.disco || {}; M.apps.push(this);
    const app = this;
    class FDate extends Date { constructor(...a) { if (a.length) super(...a); else super(M.t + (disp.desfase || 0)); } static now() { return M.t + (disp.desfase || 0); } }
    const SB = { auth: { getSession: () => Promise.resolve({ data: { session: { access_token: 'tk' } } }), refreshSession: () => Promise.resolve() },
      storage: { from: () => ({ remove: L => { app.quitados.push(...L); return Promise.resolve({}); }, getPublicUrl: r => ({ data: { publicUrl: 'https://x/' + r } }), upload: (ruta, blob) => new Promise((ok, ko) => M.tras(M.entre(50, 500), () => { if (!app.red()) return ko(new TypeError('Failed to fetch')); if (M.archivos[ruta]) return ok({ error: { message: 'The resource already exists', statusCode: '409' } }); M.archivos[ruta] = blob.size; ok({ data: {} }); }, app)) }) },
      functions: { invoke: (n, o) => new Promise(r => { (app.invocadas = app.invocadas || []).push(clon([n, o.body])); M.tras(100, () => r({ data: { resultado: 'https://x/img/' + o.body.url.split('/').pop() + '.jpg' }, error: null }), app); }) },
      removeChannel: c => { c.vivo = false; app.canales = app.canales.filter(x => x !== c); },
      channel: () => { const c = { f: {}, on: (tipo, o, f) => { if (tipo === 'system') c.sis = f; else (c.f[o.table] = c.f[o.table] || []).push(f); return c; },
        subscribe: f => { app.canales.push(c); const intenta = () => { if (!app.canales.includes(c)) return; if (!app.red()) { f('TIMED_OUT'); M.tras(4000, intenta, app); return; } c.vivo = true; f('SUBSCRIBED'); if (c.sis) c.sis({ extension: 'postgres_changes', status: 'ok' }); }; c.cae = () => { if (c.vivo) { c.vivo = false; f('CHANNEL_ERROR'); M.tras(4000, intenta, app); } }; M.tras(M.entre(50, 300), intenta, app); return c; } }; return c; } };
    const fetchSim = (url, o) => new Promise((ok, ko) => { const fn = url.split('/').pop(), cuerpo = JSON.parse(o.body), ida = M.entre(20, 250), cae = () => ko(new TypeError('Failed to fetch'));
      if (!app.red()) { M.tras(ida, cae); return; }
      M.tras(ida, () => { if (disp.red === 'corte') return cae(); M.rpc(fn, cuerpo).then(r => M.tras(M.entre(20, 250), () => { if (disp.red !== 'bien') return cae(); ok({ status: r.s, text: () => Promise.resolve(JSON.stringify(r.b)) }); }, app)); }); });      // aunque la app ya se haya cerrado, lo enviado llega
    const ctx = vm.createContext({ fetch: fetchSim, console: { log() {}, error: e => app.errores.push(e) }, JSON, Math, Date: FDate, Object, Array, String, Number, RegExp, Error, Proxy, Intl, Promise, parseFloat, isNaN, Map, Set, Infinity, Blob, Uint8Array, atob, encodeURIComponent,
      setTimeout: (f, ms) => M.tras(ms, f, app), clearTimeout: n => { M.cola = M.cola.filter(x => x.n !== n); }, setInterval: (f, ms) => { const v = () => { f(); M.tras(ms, v, app); }; M.tras(ms, v, app); },
      crypto: { randomUUID: () => Array.from({ length: 32 }, () => '0123456789abcdef'[M.entre(0, 15)]).join('') }, indexedDB: crearIDB(disp.disco, M, app) });
    CODIGO.runInContext(ctx); this.S = ctx.SERVIDOR; this.lista = false;
    this.S.iniciar({ url: 'https://x', key: 'k', appUrl: 'https://x/' }, SB, { cambio: () => { app.avisos++; }, estado() {}, descartado: (l, e) => { app.descartados.push([l.fn, e.message]); }, lista: () => { app.lista = true; } });
    this.entrar = this.S.abrirCopia('yo').then(hay => { if (hay) app.lista = true; app.conCopia = hay; app.S.conectar('yo'); });
  }
  red() { return this.disp.red === 'bien'; }
  hacer(fn, ...a) { return this.S.llamar(fn, clon(a)); }
  async D() { return clon(await this.S.llamar('getData', [])); }
  cierra() { this.viva = false; this.canales = []; this.M.apps = this.M.apps.filter(a => a !== this); }
}
/* todos los dispositivos ven exactamente lo mismo que hay en la base */
async function iguales(M, apps) {
  const assert = require('assert'), v = x => x === null || x === undefined ? '' : x;
  M.T = await M.foto();
  for (const a of apps) { const D = await a.D();
    assert.strictEqual(a.S.estado().pendientes, 0, a.disp.nombre + ': queda algo sin enviar'); assert.strictEqual(a.errores.length, 0, String(a.errores[0] && a.errores[0].stack));
    TABLAS.forEach(t => { const n = Object.keys(TABLA).find(k => TABLA[k] === t), pk = 'id', x = {}, y = {};
      D[n].forEach(r => { x[r[pk]] = ESQUEMA[n].map(c => String(v(r[c]))); }); Object.values(M.T[t]).forEach(r => { y[r[pk]] = ESQUEMA[n].map(c => String(v(r[c]))); });
      assert.strictEqual(D[n].length, Object.keys(x).length, n + ' repetidos'); assert.deepStrictEqual(x, y, a.disp.nombre + ' no ve lo mismo en ' + n); }); }
}
module.exports = { mundo, App, clon, iguales, base: () => B };
