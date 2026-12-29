/* La web de verdad con una «nube» local y datos inventados, para verla en el navegador sin entrar ni tocar nada real.
     node pruebas/servidor-local.js [puerto] [retraso de la nube en ms] [carpeta de la web] [grande]      →  http://localhost:8123/
   La nube va en otra dirección (puerto + 1), como Supabase: así el service worker no la confunde con la web.
   En la nube:  /_n (peticiones hechas) · /_corte?si=1 (sin internet) · /_nube?si=1 (solo Supabase caído) · /_sql?q=… */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const { base, TABLAS } = require('./base.js'), { datosPrueba, datosGrandes, mini } = require('./datos.js');
const PUERTO = Number(process.argv[2] || 8123), RETRASO = Number(process.argv[3] || 0), WEB = path.resolve(process.argv[4] || path.join(__dirname, '..')), GRANDE = process.argv[5] === 'grande', SIN_FUNCIONES = !!process.env.SIN_FUNCIONES;
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png' };
const b64 = x => Buffer.from(JSON.stringify(x)).toString('base64url'), EXP = Math.floor(Date.now() / 1000) + 86400 * 30;
const SESION = { access_token: b64({ alg: 'none' }) + '.' + b64({ sub: 'yo', exp: EXP }) + '.x', refresh_token: 'r', token_type: 'bearer', expires_in: 86400 * 30, expires_at: EXP, user: { id: 'yo', email: 'prueba@ejemplo.test' } };
/* supabase-js es el de verdad; solo el tiempo real va por otro camino (avisos por SSE) */
const PONE = `\n;(function(){if(!window.SBC)return;SBC.removeChannel=function(c){if(c.es)c.es.close()};SBC.channel=function(){var c={f:{},on:function(t,o,f){if(t==='system')c.sis=f;else c.f[o.table]=f;return c},subscribe:function(g){c.es=new EventSource(SB_URL+'/_vivo');
  c.es.onopen=function(){g&&g('SUBSCRIBED');c.sis&&c.sis({extension:'postgres_changes',status:'ok'})};c.es.onerror=function(){g&&g('CHANNEL_ERROR')};c.es.onmessage=function(m){var e=JSON.parse(m.data);(c.f[e.table]||function(){})(e)};return c}};return c}})();`;
(async () => {
  const B = await base(GRANDE ? datosGrandes() : datosPrueba(), SIN_FUNCIONES); let pet = [], oyen = new Set(), corte = false, nube = false; const archivos = {}; archivos['conocimientos-img/x.png'] = { b: Buffer.from(mini().split(',')[1], 'base64'), tipo: 'image/png' }; archivos['deporte/tracks/largo.gpx'] = { b: Buffer.from('<gpx><trk><name>Largo</name><trkseg>' + Array.from({ length: 140000 }, (_, i) => '<trkpt lat="' + (38 + i / 1e6) + '" lon="-1.5"/>').join('') + '</trkseg></trk></gpx>'), tipo: 'application/gpx+xml' };
  const foto = async () => { const o = {}; for (const t of TABLAS) { o[t] = {}; (await B.filas(t)).forEach(f => { o[t][f.id] = f; }); } return o; };
  let F = await foto();
  const reparte = async () => { const n = await foto(); TABLAS.forEach(t => { const di = (e, a, b) => { const ev = 'data: ' + JSON.stringify({ table: t, eventType: e, commit_timestamp: new Date().toISOString(), new: a || {}, old: b || {} }) + '\n\n'; oyen.forEach(r => r.write(ev)); };
    Object.keys(n[t]).forEach(k => { if (JSON.stringify(n[t][k]) !== JSON.stringify(F[t][k])) di(F[t][k] ? 'UPDATE' : 'INSERT', n[t][k]); }); Object.keys(F[t]).forEach(k => { if (!n[t][k]) di('DELETE', null, { id: k }); }); }); F = n; };
  const manda = (q, r, s, tipo, cuerpo, cab) => { let b = Buffer.isBuffer(cuerpo) ? cuerpo : Buffer.from(cuerpo); const h = Object.assign({ 'Content-Type': tipo }, cab); if (/gzip/.test(q.headers['accept-encoding'] || '') && b.length > 600 && !/image/.test(tipo)) { b = zlib.gzipSync(b); h['Content-Encoding'] = 'gzip'; } h['Content-Length'] = b.length; pet.push({ m: q.method, u: q.url.slice(0, 160), b: b.length, web: q.socket.localPort === PUERTO }); r.writeHead(s, h); r.end(b); };
  /* la web */
  const web = (WEB, puerto) => http.createServer((q, r) => {
    if (corte) return q.socket.destroy();
    const n = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html', a = path.join(WEB, n);
    if (!a.startsWith(WEB) || /pruebas|node_modules|\.git/.test(n) || !fs.existsSync(a)) { r.writeHead(404); return r.end(); }
    let s = fs.readFileSync(a);
    if (n === 'index.html') s = String(s).replace('<head>', `<head><script>try{if(!localStorage.getItem('_fuera')&&!localStorage.getItem('deporte-auth'))localStorage.setItem('deporte-auth',${JSON.stringify(JSON.stringify(SESION))})}catch(e){}</script>`);
    if (n === 'arranque.js') s = String(s).replace(/var SB_URL = '[^']+'/, "var SB_URL = 'http://localhost:" + (PUERTO + 1) + "'") + PONE;
    manda(q, r, 200, (TIPOS[path.extname(n)] || 'application/octet-stream') + '; charset=utf-8', s, { 'Cache-Control': n === 'index.html' ? 'no-cache' : 'max-age=600' });
  }).listen(puerto);
  web(WEB, PUERTO); if (process.env.WEB2) web(path.resolve(process.env.WEB2), PUERTO + 2);          // WEB2: otra versión de la web, con la misma nube
  /* la nube */
  http.createServer((q, r) => { const tro = []; q.on('data', x => tro.push(x)); q.on('end', async () => {
    const c = Buffer.concat(tro), u = new URL(q.url, 'http://x'), P = u.pathname, CORS = { 'Access-Control-Allow-Origin': '*' }, sale = (s, x) => manda(q, r, s, 'application/json', JSON.stringify(x), CORS), interno = x => { r.writeHead(200, CORS); r.end(JSON.stringify(x)); };
    try {
      if (P === '/_n') { const p = pet; if (u.searchParams.has('cero')) pet = []; return interno(p); }
      if (P === '/_corte') { corte = u.searchParams.get('si') === '1'; if (corte) oyen.forEach(x => x.destroy()); return interno(corte); }
      if (P === '/_nube') { nube = u.searchParams.get('si') === '1'; return interno(nube); }
      if (P === '/_sql') { const x = await B.enFila(() => B.db.query(u.searchParams.get('q')).then(y => y.rows)); await reparte(); return interno(x); }
      if (P === '/_archivos') return interno(Object.keys(archivos));
      if (corte) return q.socket.destroy();
      if (q.method === 'OPTIONS') { await new Promise(x => setTimeout(x, RETRASO / 2)); r.writeHead(200, Object.assign({ 'Access-Control-Allow-Headers': q.headers['access-control-request-headers'] || '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Max-Age': '3600' }, CORS)); return r.end(); }
      if (P === '/_vivo') { r.writeHead(200, Object.assign({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' }, CORS)); r.write(':\n\n'); oyen.add(r); r.on('close', () => oyen.delete(r)); return; }
      await new Promise(x => setTimeout(x, RETRASO));
      if (nube) return sale(503, { message: 'caída' });
      if (P.startsWith('/storage/v1/object/public/')) { const f = archivos[decodeURIComponent(P.slice(26))]; if (!f) return sale(400, { message: 'Object not found' }); return manda(q, r, 200, f.tipo, f.b, Object.assign({ 'Cache-Control': 'max-age=3600' }, CORS)); }
      if (P.startsWith('/storage/v1/object/') && q.method === 'POST') {
        const k = decodeURIComponent(P.slice(19)); if (archivos[k]) return sale(400, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' });
        let b = c, tipo = q.headers['content-type']; const l = (tipo.match(/boundary=(.+)$/) || [])[1];                 // supabase-js manda los Blob como formulario
        if (l) { const sep = Buffer.from('--' + l); let i = 0; while ((i = c.indexOf(sep, i)) >= 0) { const f = c.indexOf('\r\n\r\n', i), cab = c.slice(i, f).toString(); if (/filename=/.test(cab)) { tipo = (cab.match(/Content-Type: (.+)/i) || [])[1]; b = c.slice(f + 4, c.indexOf(sep, f) - 2); break; } i += sep.length; } }
        archivos[k] = { b, tipo }; return sale(200, { Key: k, Id: 'x', path: k });
      }
      if (P.startsWith('/functions/v1/')) return sale(200, { resultado: 'http://localhost:' + (PUERTO + 1) + '/storage/v1/object/public/conocimientos-img/x.png' });
      if (P.startsWith('/rest/v1/rpc/')) {
        const f = P.slice(13); if (f === 'mt_soy_yo') return sale(200, true);
        try { const x = await B.llama('yo', f, JSON.parse(String(c) || '{}')); if (f === 'deporte_guardar') await reparte(); return sale(200, x); } catch (e) { return sale(e.code === 'PT409' ? 409 : /does not exist/.test(e.message) ? 404 : 400, { message: e.message }); }
      }
      const t = P.slice(9); if (!TABLAS.includes(t)) return sale(404, {});                                            // lo justo de la API de tablas: la usa la versión anterior
      if (q.method === 'GET') { const L = await B.como('yo', tx => tx.query(`select * from ${t} order by fila limit $1 offset $2`, [Number(u.searchParams.get('limit') || 1000), Number(u.searchParams.get('offset') || 0)]).then(x => x.rows)); return sale(200, L); }
      if (q.method === 'POST') { const L = [].concat(JSON.parse(String(c))); await B.como('yo', async tx => { for (const x of L) { const k = Object.keys(x); await tx.query(`insert into ${t} (${k.join(',')}) values (${k.map((y, i) => '$' + (i + 1))}) on conflict (id) do update set ${k.map(y => y + '=excluded.' + y)}`, k.map(y => x[y])); } }); await reparte(); return sale(201, []); }
      if (q.method === 'DELETE') { const ids = u.searchParams.get('id').replace(/^in\.\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, '')); await B.como('yo', tx => tx.query(`delete from ${t} where id = any($1)`, [ids])); await reparte(); return sale(204, ''); }
      sale(405, {});
    } catch (e) { console.error(e); try { sale(500, { message: e.message }); } catch (x) {} }
  }); }).listen(PUERTO + 1, () => console.log('http://localhost:' + PUERTO + '/  (retraso ' + RETRASO + ' ms, ' + WEB + ')'));
})();
