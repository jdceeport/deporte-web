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
const SRI = 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(path.join(B, 'supabase.js'))).digest('base64');

// 1) El «servidor»: Código.gs tal cual, y detrás las funciones que cambian en la web
const codigo = lee(SRC, 'Código.js');
if (!/function completarPlan\(/.test(codigo) || !/function guardarSesionGym\(/.test(codigo)) { console.error('Código.js no es el de Deporte'); process.exit(1); }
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
</style>
<script src="supabase.js" integrity="${SRI}"></script>
<script src="servidor.js?v=${v}"></script>
<script src="arranque.js?v=${v}"></script>`);
h = rep(h, '</head>\n<body>', '</head>\n<body>\n<div class="entrada" id="entrada"><div style="font-size:54px">🏅</div><h1>Deporte</h1><p>Cargando…</p></div>');
// Fotos y tracks ya no van a Drive, sino al cajón de Supabase
h = rep(h, "toast('Subiendo foto a Drive\\u2026');", "toast('Subiendo foto\\u2026');");
h = rep(h, "toast('Subiendo track a Drive\\u2026');", "toast('Subiendo track\\u2026');");
h = rep(h, '>abrir en Drive</a>', '>abrir</a>');
h = rep(h, 'href="${esc(url)}">Abrir en Drive</a>', 'href="${esc(url)}">Abrir el track \\u2197</a>');
h = rep(h, 'pero est\\u00e1 guardado en Drive.', 'pero est\\u00e1 guardado.');
// La foto grande: la de Drive se abre en Drive; las nuevas (cajón de Supabase o de otra web) con su propia dirección
h = rep(h, "zq('#zoomA').href = 'https:\\/\\/drive.google.com/file/d/' + id + '/view';", "zq('#zoomA').href = /^(sb:|https?:)/.test(id) ? d : 'https://drive.google.com/file/d/' + id + '/view';");
// GitHub guarda la página en caché unos minutos: si hay una versión más nueva, se recarga sola (una vez)
h = h.replace('<head>', '<head>\n<script>/*build:' + BUILD + '*/(function(){try{var B="' + BUILD + '";' +
  'fetch(location.pathname,{cache:"no-cache"}).then(function(r){return r.text()}).then(function(t){' +
  'var m=t.match(/\\/\\*build:(\\d+)\\*\\//);if(m&&m[1]!==B&&sessionStorage.getItem("dep_rec")!==m[1]){sessionStorage.setItem("dep_rec",m[1]);location.reload()}' +
  '}).catch(function(){})}catch(e){}})();</script>');
escribe('index.html', h);
console.log('OK index.html ' + Math.round(h.length / 1024) + ' KB · servidor.js ' + Math.round(servidor.length / 1024) + ' KB');
