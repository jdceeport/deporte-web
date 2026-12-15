/* Genera pruebas/index.html: la web construida, pero con un Supabase de mentira (datos de datos.js) para abrirla en el navegador sin entrar con Google.
 *   node pruebas/preparar.js   y luego   node pruebas/servir.js  →  http://localhost:8765/pruebas/ */
'use strict';
const fs = require('fs'), path = require('path');
let h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const n = h.split('<script src="supabase.js"').length - 1;
if (n !== 1) { console.error('No encuentro la etiqueta de supabase.js en index.html (' + n + ')'); process.exit(1); }
h = h.replace(/<script src="supabase\.js"[^>]*><\/script>/, '<script src="datos.js"></script><script src="falso-supabase.js"></script>')
  .replace('src="servidor.js?', 'src="../servidor.js?').replace('src="arranque.js?', 'src="../arranque.js?')
  .replace(/href="(icon\.svg|manifest\.json)"/g, 'href="../$1"')
  .replace(/<script>\/\*build:\d+\*\/[\s\S]*?<\/script>/, '');
fs.writeFileSync(path.join(__dirname, 'index.html'), h, 'utf8');
console.log('OK pruebas/index.html');
