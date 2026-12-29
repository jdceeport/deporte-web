/* Un Postgres de verdad dentro de Node (PGlite) con las tablas y funciones de Deporte: para probar sin tocar los datos reales. */
'use strict';
const fs = require('fs'), path = require('path');
const { PGlite } = require('@electric-sql/pglite');
const { datosPrueba, SRC, TABLA } = require('./datos.js');
const sql = f => fs.readFileSync(path.join(SRC, 'supabase', f), 'utf8');
async function base(datos, sinFunciones) {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create function public.mt_soy_yo() returns boolean language sql stable as $$ select coalesce(current_setting('prueba.yo', true), '') = 'si' $$;
    grant usage on schema public to anon, authenticated, service_role; create publication supabase_realtime;`);
  await db.exec(sql('01_tablas.sql'));
  if (!sinFunciones) { await db.exec(sql('02_sincronizar_y_guardar.sql')); await db.exec(sql('02_sincronizar_y_guardar.sql')); }       // se puede repetir
  await mete(db, datos === undefined ? datosPrueba() : datos || {});
  let cola = Promise.resolve();
  const enFila = f => { const p = cola.then(f, f); cola = p.catch(() => {}); return p; };
  /* como lo haría la API: con el papel de quien llama ('yo' | 'otro' | 'nadie') */
  const como = (quien, f) => enFila(() => db.transaction(async tx => {
    await tx.query(`select set_config('prueba.yo', $1, true)`, [quien === 'yo' ? 'si' : '']);
    await tx.exec('set local role ' + (quien === 'nadie' ? 'anon' : 'authenticated'));
    return f(tx);
  }));
  const llama = (quien, fn, args) => como(quien, async tx => {
    const k = Object.keys(args || {});
    const r = await tx.query(`select to_jsonb(public.${fn}(${k.map((x, i) => x + ' => $' + (i + 1)).join(', ')})) r`, k.map(x => x === 'p_ver' || (x === 'p_lotes' && fn === 'deporte_guardar') ? JSON.stringify(args[x]) : args[x]));
    return r.rows[0].r;
  });
  const filas = (t, donde) => enFila(() => db.query(`select * from public.${t} ${donde ? 'where ' + donde : ''} order by fila`).then(r => r.rows));
  return { db, llama, como, filas, enFila };
}
async function mete(db, datos) { for (const [t, L] of Object.entries(datos)) for (const f of L) { const k = Object.keys(f); await db.query(`insert into public.${t} (${k.join(',')}) values (${k.map((x, i) => '$' + (i + 1)).join(',')})`, k.map(x => f[x])); } }
module.exports = { base, mete, TABLAS: Object.values(TABLA) };
