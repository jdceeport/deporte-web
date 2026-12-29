/* Mide tiempos y descargas con la nube local (datos inventados).
     node pruebas/medir.js [carpeta de la web] [pc|movil] [hoy|grande]        «hoy» = pocos datos, como ahora · «grande» = como dentro de un par de años */
'use strict';
const { navegador, servidor, espera } = require('./navegador.js');
const WEB = process.argv[2], MOVIL = process.argv[3] === 'movil', GRANDE = process.argv[4] === 'grande', PUERTO = Number(process.env.PUERTO || 8151);
(async () => {
  const S = await servidor(PUERTO, MOVIL ? 100 : 80, WEB, GRANDE), N = await navegador(), P = await N.pagina(), R = {};
  if (MOVIL) { await P.movil(); await P.cpu(4); } await P.red(MOVIL ? 70 : 15, MOVIL ? 10 : 50);
  const pet = async () => { const L = await S.get('_n?cero=1'); return L.length + ' peticiones, ' + Math.round(L.reduce((n, x) => n + x.b, 0) / 1024) + ' KB'; };
  const mide = async e => { let v = []; for (let i = 0; i < 3; i++) v.push(await P.js(`(async()=>{const t=performance.now();${e};document.body.offsetHeight;return performance.now()-t})()`)); return Math.round(v.sort((a, b) => a - b)[1]); };
  const abre = async nom => { await S.get('_n?cero=1'); await P.ir(S.u); await P.hasta('window.__vista>0', 60000); await espera(2500); R[nom + ' (ms)'] = Math.round(await P.js('window.__vista')); R[nom + ': descarga'] = await pet(); await P.ir('about:blank'); await espera(300); };
  await abre('Abrir la 1ª vez'); await abre('Abrir la 2ª vez'); await abre('Abrir la 3ª vez'); await P.ir(S.u); await P.hasta('window.__vista>0', 60000); await espera(2000);
  for (const [n, v] of [['Inicio', 'inicio'], ['MTB', 'mtb'], ['Gym en casa', 'gymcasa'], ['Rutas', 'rutas'], ['Club', 'club'], ['Bicis', 'bicis']]) R['Pasar a ' + n + ' (ms)'] = await mide(`ir('${v}')`);
  const guarda = async (nom, antes, ya) => { await P.js(`(${antes},1)`); await S.get('_n?cero=1'); R[nom + ' (ms)'] = Math.round(await P.js(`(async()=>{const t=performance.now();formOk();while(!(${ya}))await new Promise(r=>setTimeout(r,1));return performance.now()-t})()`)); await espera(2000); R[nom + ': descarga'] = await pet(); };
  await guarda('Guardar una herramienta', "ir('bicis'),SUB.sec='herr',render(),formHerr(),$('#f_nombre').value='Velocidad'", "/Velocidad/.test($('#main').textContent)");
  await guarda('Guardar una salida', "ir('mtb'),formSesion('mtb'),$('#f_titulo').value='Salida veloz'", "/Salida veloz/.test($('#main').textContent)");
  await P.js("(ir('mtb'),formSesion('mtb'),$('#f_titulo').value='Con foto',new Promise(r=>{const c=document.createElement('canvas');c.width=1600;c.height=1200;const x=c.getContext('2d');for(let i=0;i<400;i++){x.fillStyle='hsl('+i*37%360+',70%,50%)';x.fillRect(Math.random()*1600,Math.random()*1200,200,150)}c.toBlob(b=>{dBlob(b);r(1)},'image/jpeg',.8)}))"); await P.hasta('FORM.foto', 20000);
  await guarda('Guardar una salida con foto', '0', "/Con foto/.test($('#main').textContent)");
  await S.get('_n?cero=1'); await P.js("(Object.defineProperty(document,'hidden',{value:true,configurable:true}),document.dispatchEvent(new Event('visibilitychange')),1)");
  await P.js("(window.__dn=Date.now,Date.now=()=>window.__dn()+600000,Object.defineProperty(document,'hidden',{value:false,configurable:true}),document.dispatchEvent(new Event('visibilitychange')),Date.now=window.__dn,1)"); await espera(4000); R['Volver a la app tras 10 min: descarga'] = await pet();
  console.log((MOVIL ? 'MÓVIL' : 'ORDENADOR') + ' · ' + (GRANDE ? 'dentro de un par de años' : 'datos como ahora') + ' · ' + (WEB || 'esta carpeta')); Object.keys(R).forEach(k => console.log('  ' + k.padEnd(48) + R[k])); if (P.errores.length) console.log('ERRORES', P.errores);
  if (process.env.JSON_A) require('fs').writeFileSync(process.env.JSON_A, JSON.stringify(R));
  await N.cierra(); S.cierra(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
