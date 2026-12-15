/* Prueba del «servidor» de la web de Deporte (servidor.js) con un Supabase de mentira:
 *   node pruebas/probar-web.js
 * Comprueba que lee, guarda, borra y sube como lo hacía la app de Apps Script, y que a Supabase solo va lo que cambia. */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { crearFalsoSupabase } = require('./falso-supabase.js');
const { datosPrueba, M, B } = require('./datos.js');
let ok = 0;
const limpio = x => JSON.parse(JSON.stringify(x === undefined ? null : x));   // lo que viene del vm tiene otros prototipos
const paso = async (txt, fn) => { await fn(); ok++; console.log('✅ ' + txt); };

function crearWeb(datos) {
  const SB = crearFalsoSupabase(datos);
  const ctx = vm.createContext({ console, JSON, Math, Date, Object, Array, String, Number, RegExp, Error, Proxy, Intl, Promise, parseFloat, isNaN, isFinite, Map, Set,
    encodeURIComponent, setTimeout, clearTimeout, atob: s => Buffer.from(s, 'base64').toString('binary'), Uint8Array,
    Blob: class { constructor(p, o) { this.size = p[0].length; this.type = o && o.type; } }, crypto: require('crypto').webcrypto,
    fetch: (u) => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('<gpx>' + u + '</gpx>') }) });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'servidor.js'), 'utf8') + '\n;this.SERVIDOR = SERVIDOR;', ctx, { filename: 'servidor.js' });
  ctx.SERVIDOR.iniciar({ url: 'https://falso.supabase.co', key: 'pub' }, SB);
  const llamar = (fn, ...args) => ctx.SERVIDOR.llamar(fn, JSON.parse(JSON.stringify(args)));
  return { llamar, SB, ctx };
}
const fila = (SB, t, id) => limpio(SB.t[t].find(x => x.id === id));
const ultimos = (SB, tipo) => limpio(SB.registro.filter(r => r[0] === tipo));

(async () => {
  const W = crearWeb(datosPrueba());
  const { llamar, SB } = W;

  await paso('getData: todas las pestañas, con «hoy», números como números y teléfonos como texto', async () => {
    const D = await llamar('getData');
    assert.deepStrictEqual(Object.keys(D).sort(), ['Accesorios', 'Bicis', 'Checklist', 'ClubInfo', 'ClubTemas', 'Componentes', 'EstadoChecklist', 'Herramientas', 'Mantenimientos', 'Personas', 'Plan', 'Rutas', 'Rutinas', 'Series', 'Sesiones', 'Talleres', 'hoy']);
    assert.match(D.hoy, /^\d{4}-\d{2}-\d{2}$/);
    assert.strictEqual(D.Bicis.length, 2);
    assert.strictEqual(D.Rutas[0].km, 40); assert.strictEqual(D.Rutas[0].desnivel, 900);
    assert.strictEqual(D.Rutas[0].rest_tel, '658799698'); assert.strictEqual(D.Personas[0].telefono, '600000001');
    assert.strictEqual(D.Bicis[0].talla, '0042'); assert.strictEqual(D.Bicis[0].anio, '2024');
    assert.strictEqual(D.Bicis[0].fila, undefined, 'la columna fila no sale a la página');
    assert.strictEqual(D.Checklist[0].orden, 1);
    assert.deepStrictEqual(JSON.parse(D.EstadoChecklist[0].marcados), ['h:x3d8280dbf', 'c:x7e36e118e']);
    assert.strictEqual(D.Rutinas[0].ejercicios, '[{"n":"Flexiones","s":3,"r":"12"}]');
    assert.strictEqual(ultimos(SB, 'upsert').length, 0, 'leer no escribe nada');
  });

  await paso('guardar una bici existente: cambia solo ese campo y a Supabase va solo esa fila', async () => {
    SB.registro.length = 0;
    const r = await llamar('guardar', 'Bicis', { id: M, modelo: 'Dash RR 2024', pres_del: '0,9' });
    assert.strictEqual(r.id, M);
    const b = fila(SB, 'deporte_bicis', M);
    assert.strictEqual(b.modelo, 'Dash RR 2024'); assert.strictEqual(b.marca, 'Mondraker'); assert.strictEqual(b.pres_del, '0,9');
    assert.deepStrictEqual(ultimos(SB, 'upsert'), [['upsert', 'deporte_bicis', [M]]]);
    assert.strictEqual(ultimos(SB, 'delete').length, 0);
    const D = await llamar('getData'); assert.strictEqual(D.Bicis[0].modelo, 'Dash RR 2024');
  });

  await paso('guardar algo nuevo: id x + 9 caracteres, fila nueva en Supabase', async () => {
    SB.registro.length = 0;
    const r = await llamar('guardar', 'Rutas', { nombre: 'Sierra Espuña', deporte: 'mtb', km: '35', estado: 'programada', fecha_prog: '2026-12-28', fecha_alta: '2026-12-15' });
    assert.match(r.id, /^x[0-9a-f]{9}$/);
    const x = fila(SB, 'deporte_rutas', r.id);
    assert.strictEqual(x.nombre, 'Sierra Espuña'); assert.strictEqual(x.km, '35'); assert.strictEqual(x.mini, null);
    assert.strictEqual(SB.t.deporte_rutas.length, 2);
    assert.deepStrictEqual(ultimos(SB, 'upsert'), [['upsert', 'deporte_rutas', [r.id]]]);
  });

  await paso('guardarLote y borrar (personas)', async () => {
    const L = await llamar('guardarLote', 'Personas', [{ nombre: 'Galo', del_club: 'si', activo: 'si' }, { nombre: 'Pepe', apodo: 'Boticario', del_club: 'si', activo: 'si' }]);
    assert.strictEqual(L.length, 2); assert.strictEqual(SB.t.deporte_personas.length, 4);
    SB.registro.length = 0;
    assert.strictEqual(await llamar('borrar', 'Personas', L[0].id), true);
    assert.strictEqual(SB.t.deporte_personas.length, 3);
    assert.deepStrictEqual(ultimos(SB, 'delete'), [['delete', 'deporte_personas', [L[0].id]]]);
    assert.strictEqual(ultimos(SB, 'upsert').length, 0);
  });

  await paso('una salida nueva con la misma ruta y día que otra ya apuntada la actualiza, no crea otra', async () => {
    const r = await llamar('guardar', 'Sesiones', { fecha: '2026-11-14', deporte: 'mtb', ruta_id: 'x73acee010', titulo: 'Ruta Lietor', sensaciones: '5' });
    assert.strictEqual(r.id, 'x4de684a0b');
    assert.strictEqual(SB.t.deporte_sesiones.length, 1);
    assert.strictEqual(fila(SB, 'deporte_sesiones', 'x4de684a0b').sensaciones, '5');
  });

  await paso('entreno de gym con sus series: las series se reemplazan; borrarSesion se las lleva', async () => {
    const s = await llamar('guardarSesionGym', { fecha: '2026-12-15', deporte: 'gymcasa', titulo: 'Calistenia', rutina_id: 'xr1' }, [{ orden: 1, ejercicio: 'Flexiones', serie: 1, reps: '12' }, { orden: 2, ejercicio: 'Flexiones', serie: 2, reps: '10' }]);
    assert.match(s.id, /^x[0-9a-f]{9}$/);
    assert.strictEqual(SB.t.deporte_series.length, 2);
    assert.ok(SB.t.deporte_series.every(x => x.sesion_id === s.id && /^x[0-9a-f]{9}$/.test(x.id)));
    await llamar('guardarSesionGym', { id: s.id, fecha: '2026-12-15', deporte: 'gymcasa', titulo: 'Calistenia' }, [{ orden: 1, ejercicio: 'Dominadas', serie: 1, reps: '6' }]);
    assert.deepStrictEqual(SB.t.deporte_series.map(x => x.ejercicio), ['Dominadas']);
    assert.strictEqual(await llamar('borrarSesion', s.id), true);
    assert.strictEqual(SB.t.deporte_series.length, 0);
    assert.strictEqual(SB.t.deporte_sesiones.length, 1);
  });

  await paso('completarPlan: apunta el mantenimiento y calcula la próxima fecha', async () => {
    assert.strictEqual(await llamar('completarPlan', 'xp1', { fecha: '2026-12-15', km: '820', coste: '', notas: 'Con cera' }), true);
    const m = SB.t.deporte_mantenimientos.find(x => x.plan_id === 'xp1');
    assert.ok(m); assert.strictEqual(m.tarea, 'Engrasar cadena'); assert.strictEqual(m.tipo, 'personal'); assert.strictEqual(m.estado, 'hecho'); assert.strictEqual(m.km, '820');
    const p = fila(SB, 'deporte_plan', 'xp1');
    assert.strictEqual(p.ultima_fecha, '2026-12-15'); assert.strictEqual(p.proxima_fecha, '2027-01-14'); assert.strictEqual(p.ultimo_km, '820');
    await assert.rejects(llamar('completarPlan', 'noexiste', {}), /Tarea no encontrada/);
  });

  await paso('el estado del checklist se guarda con el id de la bici', async () => {
    await llamar('guardar', 'EstadoChecklist', { id: B, marcados: '["c:x7e36e118e"]', actualizado: '2026-12-15' });
    assert.strictEqual(SB.t.deporte_estado_checklist.length, 2);
    assert.strictEqual(fila(SB, 'deporte_estado_checklist', B).marcados, '["c:x7e36e118e"]');
  });

  await paso('fotos y tracks: al cajón «deporte» de Supabase', async () => {
    const f = await llamar('subirFoto', 'Mondraker', Buffer.from('foto').toString('base64'));
    assert.match(f.id, /^sb:fotos\/[0-9a-z]+-[0-9a-f]{8}-Mondraker\.jpg$/);
    assert.strictEqual(f.url, 'https://falso.supabase.co/storage/v1/object/public/deporte/' + f.id.slice(3));
    assert.strictEqual(SB.subidos[0].bytes, 4);
    const t = await llamar('subirTrack', 'Ruta Lietor.gpx', Buffer.from('<gpx/>').toString('base64'), 'application/gpx+xml');
    assert.match(t.id, /^sb:tracks\/.*-Ruta_Lietor\.gpx$/); assert.strictEqual(t.nombre, 'Ruta Lietor.gpx');
    assert.strictEqual(await llamar('leerTrack', t.id), '<gpx>' + t.url + '</gpx>');
    await assert.rejects(llamar('leerTrack', '1JszIPpT_Az3ZjyOLlzuJD767qBC6x5ly'), /Drive/);
  });

  await paso('fotoData: la de Drive se ve con Google, la del cajón y la de otra web con su dirección', async () => {
    assert.strictEqual(await llamar('fotoData', '1JszIPpT_Az3ZjyOLlzuJD767qBC6x5ly'), 'https://lh3.googleusercontent.com/d/1JszIPpT_Az3ZjyOLlzuJD767qBC6x5ly=w1600');
    assert.strictEqual(await llamar('fotoData', 'sb:fotos/a.jpg'), 'https://falso.supabase.co/storage/v1/object/public/deporte/fotos/a.jpg');
    assert.strictEqual(await llamar('fotoData', 'https://x/y.jpg'), 'https://x/y.jpg');
  });

  await paso('fotoDesdeEnlace: la trae la función «conocimientos»; los enlaces de Drive, directos', async () => {
    const r = await llamar('fotoDesdeEnlace', 'Pedales', 'www.tienda.com/pedales');
    assert.deepStrictEqual(limpio(SB.invocadas), [['conocimientos', { accion: 'imagen', url: 'https://www.tienda.com/pedales' }]]);
    assert.strictEqual(r.id, r.url); assert.strictEqual(r.data, r.url); assert.match(r.url, /conocimientos-img\/web\//);
    const d = await llamar('fotoDesdeEnlace', 'x', 'https://drive.google.com/file/d/1GxO4zacXmHW9CoC9uVDeMxrGa05cC9sc/view');
    assert.deepStrictEqual(limpio(d), { id: '1GxO4zacXmHW9CoC9uVDeMxrGa05cC9sc', url: 'https://drive.google.com/file/d/1GxO4zacXmHW9CoC9uVDeMxrGa05cC9sc/view', data: 'https://lh3.googleusercontent.com/d/1GxO4zacXmHW9CoC9uVDeMxrGa05cC9sc=w1600' });
  });

  await paso('lo que la web no sabe hacer, lo dice', async () => {
    await assert.rejects(llamar('setupHojas'), /no sabe hacer/);
    assert.strictEqual(await llamar('setup'), 'OK');
  });

  await paso('si Supabase falla al guardar, la siguiente llamada vuelve a leer todo', async () => {
    const W2 = crearWeb(datosPrueba());
    await W2.llamar('getData');
    const sano = W2.SB.from;
    W2.SB.from = (t) => { const q = sano(t); const up = q.upsert; q.upsert = () => Promise.resolve({ data: null, error: { message: 'sin red' } }); q._up = up; return q; };
    await assert.rejects(W2.llamar('guardar', 'Bicis', { id: M, notas: 'x' }), /sin red/);
    W2.SB.from = sano; W2.SB.registro.length = 0;
    const D = await W2.llamar('getData');
    assert.strictEqual(D.Bicis[0].notas, '', 'se ha vuelto a leer de Supabase, sin el cambio fallido');
    assert.ok(ultimos(W2.SB, 'select').length >= 16);
  });

  console.log('\n' + ok + ' pruebas bien');
})().catch(e => { console.error('❌ ' + (e.stack || e)); process.exit(1); });
