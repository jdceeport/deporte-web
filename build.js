// Construye la web de Deporte (nivel 2) a partir del código de Apps Script (carpeta ../deporte)
//   node build.js [carpeta de Deporte]
// Genera index.html, servidor.js y arranque.js. Si algo del original ha cambiado y no encaja, para con un aviso.
'use strict';
// Las librerías (supabase.js) se sirven desde este repo, no desde cdn.jsdelivr.net (en casa jsDelivr está bloqueado).
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const B = __dirname;
const SRC = path.resolve(process.argv[2] || path.join(B, '..', 'deporte'));
const lee = (...p) => fs.readFileSync(path.join(...p), 'utf8').replace(/\r\n/g, '\n');
const escribe = (f, s) => fs.writeFileSync(path.join(B, f), s, 'utf8');
function rep(s, a, b, n = 1) {
  const c = s.split(a).length - 1;
  if (c !== n) { console.error('No encuentro (' + c + ' veces, esperaba ' + n + '): ' + JSON.stringify(a.slice(0, 90))); process.exit(1); }
  return s.split(a).join(b);
}
const SRI = 'sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV';      // supabase-js original: si alguien lo cambia, no se construye
{ const s = 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(path.join(B, 'supabase.js'))).digest('base64'); if (s !== SRI) { console.error('supabase.js no es el archivo original: ' + s); process.exit(1); } }

// 1) El «servidor»: Código.gs, y detrás las funciones que cambian en la web. Lo que solo vale en Google (hojas, Drive, datos iniciales) no se copia.
let codigo = lee(SRC, 'Código.js');
if (!/function completarPlan\(/.test(codigo) || !/function guardarSesionGym\(/.test(codigo)) { console.error('Código.js no es el de Deporte'); process.exit(1); }
['doGet', 'setup', 'getData', 'guardar', 'guardarLote', 'subirTrack', 'leerTrack', 'subirFoto', 'fotoDesdeEnlace', 'fotoData', 'ss_', 'hoy_', 'nuevoId_', 'asegurarHojas_', 'sembrar_'].forEach(f => {
  const i = codigo.indexOf('\nfunction ' + f + '('); if (i < 0) { console.error('Código.js ya no tiene ' + f); process.exit(1); }
  const linea = codigo.indexOf('\n', i + 1), una = /\}\s*(\/\/.*)?$/.test(codigo.slice(i + 1, linea));
  codigo = codigo.slice(0, i) + codigo.slice(una ? linea : codigo.indexOf('\n}\n', i) + 2);
});
codigo = codigo.replace(/^const CARPETA_\w+ = .*\n/gm, '');
const servidor = lee(B, 'web', 'servidor_ini.js') + '\n' + codigo + '\n' + lee(B, 'web', 'servidor_fin.js');
const arranque = lee(B, 'web', 'arranque.js');
escribe('servidor.js', servidor);
escribe('arranque.js', arranque);
const v = crypto.createHash('md5').update(servidor + arranque).digest('hex').slice(0, 8);
const BUILD = String(Math.floor(Date.now() / 1000));

// 2) La página: Index.html con la entrada con Google y los scripts de la web
let h = lee(SRC, 'Index.html');
if (/<\?/.test(h)) { console.error('Queda una etiqueta <? ?> de Apps Script sin resolver'); process.exit(1); }
h = rep(h, '<base target="_top">\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">', `<meta charset="utf-8">
<title>Deporte</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=1">
<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes">
<meta name="theme-color" content="#10b981">
<link rel="icon" href="icon.svg"><link rel="apple-touch-icon" href="icon.svg"><link rel="manifest" href="manifest.json">
<style>
.entrada{position:fixed;inset:0;z-index:300;background:#f5f5f2;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
.entrada h1{margin:0;font-size:24px;color:#1c1c1e}.entrada p{margin:0;color:#6b6b70;max-width:340px;line-height:1.5}
.entrada .google{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #e7e7e2;border-radius:12px;padding:12px 20px;font-weight:600;font-size:15px;box-shadow:0 2px 8px #0001;cursor:pointer;color:#1c1c1e}
.entrada .sec{background:none;border:1px solid #e7e7e2;border-radius:10px;padding:8px 14px;cursor:pointer}
#redbar{display:none;max-width:900px;margin:0 auto 6px;border-radius:10px;background:#fff4d6;color:#6b4e00;font-size:13px;line-height:1.35;padding:6px 12px;text-align:center;cursor:pointer}#redbar.on{display:block}
</style>
<script src="supabase.js" integrity="${SRI}"></script>
<script src="servidor.js?v=${v}"></script>
<script src="arranque.js?v=${v}"></script>`);
h = rep(h, '</head>\n<body>', '</head>\n<body>\n<div class="entrada" id="entrada"><div style="font-size:54px">🏅</div><h1>Deporte</h1><p>Cargando…</p></div>');
h = rep(h, "return new Promise((res, rej) => google.script.run.withSuccessHandler(res).withFailureHandler(e => { err(e); rej(e); })[fn](...args));", "return SERVIDOR.llamar(fn, args).catch(e => { err(e); throw e; });");
h = rep(h, 'render();\nrecargar();\n</script>', "render();\ndocument.addEventListener('DOMContentLoaded', () => arrancarWeb(recargar));\n</script>");
// Fotos y tracks ya no van a Drive, sino al cajón de Supabase
h = rep(h, "toast('Subiendo foto a Drive\\u2026');", "");      // en la web se guarda al instante y se sube por detrás
h = rep(h, "toast('Subiendo track a Drive\\u2026');", "");
h = rep(h, '>abrir en Drive</a>', '>abrir</a>');
h = rep(h, 'href="${esc(url)}">Abrir en Drive</a>', 'href="${esc(url)}">Abrir el track \\u2197</a>');
h = rep(h, 'pero est\\u00e1 guardado en Drive.', 'pero est\\u00e1 guardado.');
// La foto grande: la de Drive se abre en Drive; las nuevas (cajón de Supabase o de otra web) con su propia dirección
h = rep(h, "zq('#zoomA').href = 'https:\\/\\/drive.google.com/file/d/' + id + '/view';", "zq('#zoomA').href = /^(sb:|https?:)/.test(id) ? d : 'https://drive.google.com/file/d/' + id + '/view';");
// GitHub guarda la página en caché unos minutos. Sin service worker, si hay una versión más nueva se recarga sola (una vez); con él, lo hace sw.js
h = h.replace('<head>', '<head>\n<script>/*build:' + BUILD + '*/(function(){try{var B="' + BUILD + '";if("serviceWorker" in navigator)return;' +
  'fetch(location.pathname,{cache:"no-cache"}).then(function(r){return r.text()}).then(function(t){' +
  'var m=t.match(/\\/\\*build:(\\d+)\\*\\//);if(m&&m[1]!==B&&sessionStorage.getItem("dep_rec")!==m[1]){sessionStorage.setItem("dep_rec",m[1]);location.reload()}' +
  '}).catch(function(){})}catch(e){}})();</script>');
[h, servidor, arranque].forEach(t => { if (/cdn\.jsdelivr|cdnjs|google\.script\.run|DriveApp/.test(t.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''))) { console.error('Queda algo que depende de Google o de otra web'); process.exit(1); } });
escribe('index.html', h);
console.log('OK index.html ' + Math.round(h.length / 1024) + ' KB · servidor.js ' + Math.round(servidor.length / 1024) + ' KB');
