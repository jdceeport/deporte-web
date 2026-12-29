/* Todas las pruebas a la vez, con datos inventados (alrededor de medio minuto).   node pruebas/probar-todo.js [carpeta con la versión anterior de la web] */
'use strict';
const { spawn } = require('child_process'), path = require('path'), V = process.argv.slice(2, 3);
const L = [['probar-base.js'], ['probar-web.js'], ['probar-sync.js', 'casos'], ['probar-sync.js', 'partidas', '40', '1'], ['probar-errores.js', '-', '1'], ['probar-errores.js', '-', '2'], ['probar-errores.js', '-', '3'], ['probar-navegador.js', ...V]];
Promise.all(L.map(a => new Promise(ok => { let o = ''; const p = spawn(process.execPath, [path.join(__dirname, a[0]), ...a.slice(1)]); p.stdout.on('data', d => { o += d; }); p.stderr.on('data', d => { o += d; }); p.on('close', c => { console.log('── ' + a.join(' ') + '\n' + o); ok(c); }); })))
  .then(r => { const mal = r.filter(Boolean).length; console.log(mal ? '❌ ' + mal + ' grupos con fallos' : '✅ Todo bien'); process.exit(mal ? 1 : 0); });
