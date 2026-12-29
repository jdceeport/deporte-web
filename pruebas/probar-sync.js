/* Guardar, sincronizar, sin conexión y choques entre dispositivos.   node pruebas/probar-sync.js [casos|partidas] [cuántas] [desde] */
'use strict';
const assert = require('assert'); const { mundo, App, iguales } = require('./nube.js'), { mini } = require('./datos.js');
let ok = 0, mal = 0;
const caso = async (txt, f) => { try { await f(); ok++; console.log('✅ ' + txt); } catch (e) { mal++; console.log('❌ ' + txt + '\n   ' + (e.stack || e).toString().split('\n').slice(0, 12).join('\n   ')); } };
const abre = async (M, nombre, d) => { const a = new App(M, Object.assign(d || {}, { nombre, red: 'bien', desfase: M.entre(-90000, 90000) })); await M.pasa(1500); return a; };
const de = (M, t, id) => M.T['deporte_' + t][id], sal = (titulo, m) => Object.assign({ fecha: '2026-12-10', deporte: 'mtb', bici_id: 'b1', titulo, km: 10 }, m);
const series = (n, reps) => Array.from({ length: n }, (_, i) => ({ orden: 1 + (i >> 1), ejercicio: 'Ej ' + (i >> 1), serie: 1 + i % 2, reps: String(reps), peso: 5 }));
const marcas = (M, b) => JSON.parse((de(M, 'estado_checklist', b) || {}).marcados || '[]').sort();
async function casos() {
  await caso('una salida se ve al instante, sin esperar a la red, y llega al otro aparato', async () => {
    const M = await mundo(3), a = await abre(M, 'móvil'), b = await abre(M, 'PC'), t = M.t; await a.hacer('guardar', 'Sesiones', sal('Pinar')); assert.strictEqual(M.t, t); assert.ok((await a.D()).Sesiones.some(x => x.titulo === 'Pinar'));
    const n = b.avisos; await M.pasa(1200); assert.ok(M.L('sesiones').some(x => x.titulo === 'Pinar' && x.km === '10')); assert.ok(b.avisos > n); await iguales(M, [a, b]); });
  await caso('dos aparatos cambian cosas distintas de la misma ruta: se quedan las dos', async () => {
    const M = await mundo(5), a = await abre(M, 'móvil'), b = await abre(M, 'PC'); a.hacer('guardar', 'Rutas', { id: 'r1', km: 41 }); b.hacer('guardar', 'Rutas', { id: 'r1', notas: 'barro' }); await M.pasa(3000);
    assert.deepStrictEqual([de(M, 'rutas', 'r1').km, de(M, 'rutas', 'r1').notas], ['41', 'barro']); await iguales(M, [a, b]); });
  await caso('dos aparatos marcan el checklist de la misma bici a la vez: quedan todas las marcas', async () => {
    const M = await mundo(6), a = await abre(M, 'móvil'), b = await abre(M, 'PC'); a.hacer('marcarCheck', 'b1', ['c:c1'], true); b.hacer('marcarCheck', 'b1', ['c:c3'], true); b.hacer('marcarCheck', 'b1', ['c:c2'], false); await M.pasa(5000);
    assert.deepStrictEqual(marcas(M, 'b1'), ['c:c1', 'c:c3', 'h:h1']); assert.ok(M.choques >= 1); await iguales(M, [a, b]); });
  await caso('un entreno se guarda entero o nada, y al editarlo no se repiten ni se pierden series', async () => {
    const M = await mundo(7), d = {}, a = await abre(M, 'móvil', d); d.red = 'pierde'; const s = await a.hacer('guardarSesionGym', { fecha: '2026-12-10', deporte: 'gymcasa', titulo: 'G' }, series(6, 10)); await M.pasa(5000); d.red = 'bien'; await M.pasa(20000);
    const L = () => M.L('series').filter(x => x.sesion_id === s.id); assert.strictEqual(L().length, 6); a.hacer('guardarSesionGym', { id: s.id, deporte: 'gymcasa' }, series(4, 12)); await M.pasa(3000); assert.strictEqual(L().length, 4); assert.ok(L().every(x => x.reps === '12')); assert.strictEqual(de(M, 'sesiones', s.id).titulo, 'G');
    a.hacer('guardarSesionGym', { id: 's2', deporte: 'gymcasa', titulo: 'Fuerza' }, series(2, 9)); await M.pasa(3000); assert.strictEqual(M.L('series').filter(x => x.sesion_id === 's2').length, 2); a.hacer('borrarSesion', s.id); await M.pasa(3000); assert.strictEqual(L().length, 0); await iguales(M, [a]); });
  await caso('sin conexión se ve, se añade, se cambia y se borra; se cierra, se abre, y al volver se envía una vez', async () => {
    const M = await mundo(9), d = {}; let a = await abre(M, 'móvil', d); await M.pasa(1000); d.red = 'corte';
    a.hacer('guardar', 'Sesiones', sal('Sin red')); a.hacer('guardar', 'Rutas', { id: 'r2', zona: 'Otra' }); a.hacer('borrar', 'Herramientas', 'h2'); a.hacer('completarPlan', 'xp1', { fecha: '2026-12-10', km: 50 }); await M.pasa(5000); a.cierra();
    a = new App(M, d); await M.pasa(100); assert.ok(a.conCopia); const D = await a.D(); assert.ok(D.Sesiones.some(x => x.titulo === 'Sin red')); assert.strictEqual(D.Rutas.find(x => x.id === 'r2').zona, 'Otra'); assert.ok(!D.Herramientas.some(x => x.id === 'h2')); assert.strictEqual(a.S.estado().pendientes, 4);
    await M.sql("update deporte_plan set nota='desde fuera' where id='xp1'"); d.red = 'bien'; await M.pasa(15000); assert.strictEqual(M.L('sesiones').filter(x => x.titulo === 'Sin red').length, 1); assert.ok(!de(M, 'herramientas', 'h2'));
    const p = de(M, 'plan', 'xp1'); assert.deepStrictEqual([p.ultima_fecha, p.ultimo_km, p.proxima_fecha, p.nota], ['2026-12-10', '50', '2027-01-09', 'desde fuera']); assert.strictEqual(M.L('mantenimientos').filter(x => x.plan_id === 'xp1').length, 1); await iguales(M, [a]); });
  await caso('la app se cierra justo después de tocar «guardar»: no se pierde', async () => {
    const M = await mundo(10), d = {}; let a = await abre(M, 'móvil', d); d.red = 'corte'; a.hacer('guardar', 'Sesiones', sal('Rápido')); await M.pasa(4); a.cierra(); d.red = 'bien'; a = new App(M, d); await M.pasa(3000); assert.ok(M.L('sesiones').some(x => x.titulo === 'Rápido')); await iguales(M, [a]); });
  await caso('la respuesta se pierde por el camino: no se apunta dos veces', async () => {
    const M = await mundo(11), d = {}, a = await abre(M, 'móvil', d); d.red = 'pierde'; a.red = () => true; a.hacer('completarPlan', 'xp1', { fecha: '2026-12-10', km: 1 }); a.hacer('guardar', 'Sesiones', sal('Una')); await M.pasa(6000); d.red = 'bien'; await M.pasa(20000);
    assert.strictEqual(M.L('mantenimientos').filter(x => x.plan_id === 'xp1').length, 1); assert.strictEqual(M.L('sesiones').filter(x => x.titulo === 'Una').length, 1); await iguales(M, [a]); });
  await caso('cambio sin conexión algo que otro borra: no revive a medias y se avisa', async () => {
    const M = await mundo(12), a = await abre(M, 'móvil'), b = await abre(M, 'PC'); a.disp.red = 'corte'; a.hacer('guardar', 'Rutas', { id: 'r2', km: 3 }); a.hacer('guardarSesionGym', { id: 's2', deporte: 'gymcasa', notas: 'x' }, series(2, 1)); a.hacer('guardarPersona', { id: 'p2', nombre: 'Z' });
    b.hacer('borrar', 'Rutas', 'r2'); b.hacer('borrarSesion', 's2'); b.hacer('borrar', 'Personas', 'p2'); await M.pasa(3000); a.disp.red = 'bien'; await M.pasa(20000); assert.ok(!de(M, 'rutas', 'r2') && !de(M, 'sesiones', 's2') && !de(M, 'personas', 'p2')); assert.strictEqual(M.L('series').length, 0); assert.strictEqual(a.descartados.length, 3); await iguales(M, [a, b]); });
  await caso('la misma ruta y día apuntada en dos aparatos: una sola salida, con lo de los dos', async () => {
    const M = await mundo(13), a = await abre(M, 'móvil'), b = await abre(M, 'PC'); a.disp.red = 'corte'; a.hacer('guardar', 'Sesiones', sal('R', { ruta_id: 'r2', notas: 'del móvil', km: '' })); b.hacer('guardar', 'Sesiones', sal('R', { ruta_id: 'r2', duracion_min: 90, notas: '' })); await M.pasa(3000); a.disp.red = 'bien'; await M.pasa(20000);
    const L = M.L('sesiones').filter(x => x.ruta_id === 'r2'); assert.strictEqual(L.length, 1); assert.deepStrictEqual([L[0].notas, L[0].duracion_min, L[0].km], ['del móvil', '90', '10']); await iguales(M, [a, b]); });
  await caso('fotos sin cobertura: se ven, sobreviven a cerrar la app y se suben una vez al volver', async () => {
    const M = await mundo(16), d = {}; let a = await abre(M, 'móvil', d); await M.pasa(500); d.red = 'corte'; const f = await Promise.race([a.hacer('subirFoto', 'La foto ñ', 'aG9sYQ=='), M.pasa(50).then(() => null)]); assert.ok(f && /^sb:fotos\/.*La_foto_n\.jpg$/.test(f.id), JSON.stringify(f)); a.hacer('guardar', 'Sesiones', sal('Con foto', { foto_id: f.id, mini: mini() })); await M.pasa(3000); a.cierra();
    a = new App(M, d); await M.pasa(500); assert.strictEqual(a.S.estado().pendientes, 2); d.red = 'bien'; await M.pasa(30000); assert.strictEqual(M.archivos[f.id.slice(3)], 4); assert.strictEqual(Object.keys(M.archivos).length, 1); await iguales(M, [a]); });
  await caso('las miniaturas no se vuelven a bajar ni se pierden cuando cambia otra cosa', async () => {
    const M = await mundo(17), a = await abre(M, 'móvil'), b = await abre(M, 'PC'); a.hacer('guardar', 'Rutas', { id: 'r2', mini: mini() }); await M.pasa(3000); let kb = 0; const rpc = M.rpc.bind(M); M.rpc = (f, x) => rpc(f, x).then(r => { if (f === 'deporte_sync') kb += JSON.stringify(r.b).length; return r; });
    a.S.volver(1000); b.S.volver(1000); await M.pasa(3000); kb = 0; a.hacer('guardar', 'Rutas', { id: 'r2', notas: 'x' }); await M.pasa(3000); a.S.volver(1000); b.S.volver(1000); await M.pasa(3000); assert.ok(kb < 9000, kb + ' letras bajadas'); assert.ok((await b.D()).Rutas.find(x => x.id === 'r2').mini.length > 9000); await iguales(M, [a, b]); });
  await caso('la web anterior abierta en otro aparato sigue funcionando a la vez que la nueva', async () => {
    const M = await mundo(25), a = await abre(M, 'nueva'); await M.antigua('deporte_sesiones', { id: 'vieja1', fecha: '2026-12-11', deporte: 'mtb', titulo: 'Desde la antigua', km: '7.5' }); await M.antigua('deporte_estado_checklist', { id: 'b1', marcados: '["c:c1"]', actualizado: '2026-12-11' }); await M.pasa(800);
    assert.strictEqual((await a.D()).Sesiones.find(x => x.id === 'vieja1').km, 7.5); a.hacer('marcarCheck', 'b1', ['c:c3'], true); await M.pasa(2000); assert.deepStrictEqual(marcas(M, 'b1'), ['c:c1', 'c:c3']); await iguales(M, [a]); });
  await caso('mientras se envía mi cambio llega otro aviso anterior de la misma ficha: no parpadea ni se pierde', async () => {
    for (let s = 30; s < 42; s++) { const M = await mundo(s), a = await abre(M, 'móvil'), b = await abre(M, 'PC'); b.hacer('guardar', 'Rutas', { id: 'r1', km: 1 }); await M.pasa(M.entre(260, 600)); a.hacer('guardar', 'Rutas', { id: 'r1', km: 2 });
      for (let i = 0; i < 30; i++) { await M.pasa(50); assert.strictEqual((await a.D()).Rutas.find(x => x.id === 'r1').km, 2, 'semilla ' + s); } await iguales(M, [a, b]); } });
  await caso('el tiempo real se cae sin avisar: se recupera solo', async () => {
    const M = await mundo(18), a = await abre(M, 'móvil'); a.canales.forEach(c => { c.vivo = false; }); await M.sql("update deporte_rutas set notas='uno'"); await M.pasa(70000); await iguales(M, [a]); a.canales.forEach(c => { c.vivo = false; }); await M.sql("update deporte_rutas set notas='dos'"); await M.pasa(1000); a.S.volver(60000); await M.pasa(700); await iguales(M, [a]); });
  await caso('en reposo casi no gasta: una petición por minuto y sin bajar nada', async () => { const M = await mundo(19), a = await abre(M, 'móvil'); await M.pasa(5000); const n = M.peticiones, v = a.avisos; await M.pasa(600000); assert.ok(M.peticiones - n <= 11, M.peticiones - n + ' peticiones'); assert.strictEqual(a.avisos, v); });
  await caso('la base rechaza un cambio: se avisa con lo que era, y lo demás se guarda', async () => {
    const M = await mundo(20), a = await abre(M, 'móvil'), rpc = M.rpc.bind(M); M.rpc = (f, b) => f === 'deporte_guardar' && JSON.stringify(b).includes('veneno') ? Promise.resolve({ s: 400, b: { message: 'no' } }) : rpc(f, b);
    a.hacer('guardar', 'Rutas', { id: 'r1', notas: 'veneno' }); a.hacer('guardar', 'Rutas', { id: 'r2', notas: 'bien' }); await M.pasa(6000); assert.strictEqual(de(M, 'rutas', 'r2').notas, 'bien'); assert.strictEqual(a.descartados.length, 1); a.errores = []; await iguales(M, [a]); });
  await caso('Supabase caído o sin las funciones: nada se pierde, todo queda guardado para después', async () => {
    const M = await mundo(21), a = await abre(M, 'móvil'), rpc = M.rpc.bind(M); for (const s of [500, 503, 404, 403, 429]) { M.rpc = () => Promise.resolve({ s, b: {} }); a.hacer('guardar', 'Sesiones', sal('error ' + s)); await M.pasa(20000); }
    assert.strictEqual(a.S.estado().pendientes, 5); M.rpc = rpc; await M.pasa(20000); assert.strictEqual(M.L('sesiones').filter(x => /^error/.test(x.titulo)).length, 5); a.errores = []; await iguales(M, [a]); });
}
/* partidas al azar: 3 aparatos y la web antigua, cortes, respuestas perdidas, cierres… Al final todos iguales y nada perdido ni repetido */
async function partidas(N, S0) {
  let peores = 0, choques = 0;
  await caso(N + ' partidas al azar (desde la ' + S0 + ')', async () => {
    for (let g = S0; g < S0 + N; g++) {
      const M = await mundo(g * 7919 + 1), D = ['móvil', 'PC', 'tableta'].map(nombre => ({ nombre, red: 'bien', desfase: M.entre(-60000, 60000) })), A = D.map(d => new App(M, d)), desc = []; await M.pasa(2000);
      const hay = new Set(), borrados = new Set(), gym = {}, fotos = []; let hechos = 0;
      try {
        for (let p = 0; p < 40; p++) {
          const i = M.entre(0, 2), a = A[i], q = M.azar(), uno = L => L[M.entre(0, L.length - 1)]; if (!a.lista) { await M.pasa(500); continue; }
          const T = await a.D(), h = (...x) => a.hacer(...x).catch(() => {});
          if (q < 0.18) { const c = 'salida ' + g + '-' + p; hay.add(c); h('guardar', 'Sesiones', sal(c)); }
          else if (q < 0.3) { const r = uno(T.Rutas); if (r) h('guardar', 'Rutas', M.azar() < 0.5 ? { id: r.id, notas: 'n' + p } : { id: r.id, km: p }); }
          else if (q < 0.35) { const s = uno(T.Sesiones); if (s) { borrados.add(s.titulo); h('borrarSesion', s.id); } }
          else if (q < 0.45) h('marcarCheck', uno(['b1', 'b2']), M.azar() < 0.1 ? null : [uno(['c:c1', 'c:c2', 'c:c3', 'c:c4'])], M.azar() < 0.6);
          else if (q < 0.52) { const c = 'gym ' + g + '-' + p, n = M.entre(1, 6); hay.add(c); gym[c] = n; h('guardarSesionGym', { fecha: '2026-12-10', deporte: 'gymcasa', titulo: c }, series(n, p)); }
          else if (q < 0.57) { hechos++; h('completarPlan', 'xp1', { fecha: '2026-12-1' + p % 10, km: p, notas: 'hecho' }); }
          else if (q < 0.61) { const x = T.Personas.find(y => y.id === 'p1'); if (x) h('guardarPersona', { id: 'p1', nombre: 'Uno ' + p }); }
          else if (q < 0.65) { const f = a.hacer('subirFoto', 'f' + p, 'aG9sYQ=='); f.then(x => fotos.push(x.id.slice(3)), () => {}); await M.pasa(5); }
          else if (q < 0.69) { const c = uno(T.Checklist); if (c) h('guardarLote', 'Checklist', T.Checklist.filter(x => x.fase === c.fase && x.bici_id === c.bici_id).reverse().map((x, k) => ({ id: x.id, orden: k + 1 }))); }
          else if (q < 0.8) { D[i].red = ['bien', 'corte', 'pierde'][M.entre(0, 2)]; if (D[i].red !== 'bien') a.canales.forEach(c => c.cae && c.cae()); }
          else if (q < 0.88) { await M.pasa(M.entre(3, 400)); a.cierra(); desc.push(...a.descartados); await M.pasa(M.entre(0, 300)); A[i] = new App(M, D[i]); }
          else if (q < 0.94) { const c = 'antigua ' + g + '-' + p; hay.add(c); await M.antigua('deporte_sesiones', { id: 'w' + p, fecha: '2026-12-10', deporte: 'mtb', titulo: c }); }
          else a.canales.forEach(c => { c.vivo = false; });
          await M.pasa(M.azar() < 0.5 ? M.entre(0, 60) : M.entre(100, 2500));
        }
        D.forEach(d => { d.red = 'bien'; }); A.forEach(a => a.S.volver(60000)); await M.pasa(90000); await iguales(M, A); A.forEach(a => desc.push(...a.descartados));
        const n = {}; M.L('sesiones').forEach(m => { n[m.titulo] = (n[m.titulo] || 0) + 1; if (gym[m.titulo]) assert.strictEqual(M.L('series').filter(x => x.sesion_id === m.id).length, gym[m.titulo], m.titulo); }); hay.forEach(c => assert.ok(n[c] === 1 || (!n[c] && borrados.has(c)), c + ' está ' + (n[c] || 0) + ' veces'));
        assert.strictEqual(M.L('mantenimientos').filter(x => x.notas === 'hecho').length, hechos, 'mantenimientos'); fotos.forEach(f => assert.ok(M.archivos[f], 'foto sin subir')); desc.forEach(d => assert.ok(/borrado/.test(d[1]), d.join(': ')));
      } catch (e) { peores++; console.log('partida ' + g + ': ' + e.stack.split('\n').slice(0, 14).join('\n')); if (peores > 2) throw e; }
      choques += M.choques;
    }
    assert.strictEqual(peores, 0);
  });
  console.log('choques resueltos: ' + choques);
}
(async () => { const [q, n, s] = process.argv.slice(2); if (q !== 'partidas') await casos(); if (q !== 'casos') await partidas(Number(n || 40), Number(s || 1)); console.log(ok + ' bien, ' + mal + ' mal'); process.exit(mal ? 1 : 0); })();
