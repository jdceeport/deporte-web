/* Un Supabase de mentira para probar la web de Deporte sin tocar el de verdad.
 * Vale en Node (module.exports) y en el navegador (deja window.supabase.createClient, que devuelve este cliente). */
(function (raiz) {
  'use strict';
  function crearFalsoSupabase(datos, opciones) {
    opciones = opciones || {};
    var T = {}, siguiente = 1, subidos = [], invocadas = [], registro = [];
    Object.keys(datos || {}).forEach(function (t) { T[t] = (datos[t] || []).map(function (o) { return Object.assign({ fila: siguiente++ }, o); }); });
    var ok = function (data) { return Promise.resolve({ data: data === undefined ? null : data, error: null }); };
    function consulta(tabla) {
      if (!T[tabla]) T[tabla] = [];
      var q = { _orden: null, _desde: 0, _hasta: 999999 };
      q.select = function () { return q; };
      q.order = function (c) { q._orden = c; return q; };
      q.range = function (a, b) { q._desde = a; q._hasta = b; return q; };
      q.then = function (f, g) {
        var filas = T[tabla].slice();
        if (q._orden) filas.sort(function (a, b) { return a[q._orden] - b[q._orden]; });
        registro.push(['select', tabla]);
        return ok(filas.slice(q._desde, q._hasta + 1).map(function (o) { return Object.assign({}, o); })).then(f, g);
      };
      q.upsert = function (filas) {
        registro.push(['upsert', tabla, filas.map(function (f) { return f.id; })]);
        filas.forEach(function (f) {
          var i = T[tabla].findIndex(function (x) { return x.id === f.id; });
          if (i >= 0) T[tabla][i] = Object.assign({}, T[tabla][i], f); else T[tabla].push(Object.assign({ fila: siguiente++ }, f));
        });
        return ok([]);
      };
      q.delete = function () { return { in: function (col, ids) { registro.push(['delete', tabla, ids.slice()]); T[tabla] = T[tabla].filter(function (x) { return ids.indexOf(x[col]) < 0; }); return ok([]); } }; };
      return q;
    }
    var cliente = {
      t: T, subidos: subidos, invocadas: invocadas, registro: registro,
      auth: {
        getSession: function () { return Promise.resolve({ data: { session: opciones.sinSesion ? null : { access_token: 'tk', user: { email: 'mundojd@gmail.com' } } }, error: null }); },
        onAuthStateChange: function () {}, signOut: function () { return Promise.resolve({}); }, signInWithOAuth: function () { return Promise.resolve({}); }
      },
      rpc: function (fn) { return ok(fn === 'mt_soy_yo' ? !opciones.sinPermiso : null); },
      from: consulta,
      storage: { from: function (b) { return {
        upload: function (ruta, blob) { subidos.push({ cajon: b, ruta: ruta, bytes: blob && blob.size }); return ok({ path: ruta }); },
        getPublicUrl: function (ruta) { return { data: { publicUrl: 'https://falso.supabase.co/storage/v1/object/public/' + b + '/' + ruta } }; }
      }; } },
      // Tiempo real de mentira: cliente.emitir('deporte_sesiones') hace como si otro aparato hubiera cambiado esa tabla
      escuchas: [],
      channel: function (nombre) {
        var c = { nombre: nombre, on: function (tipo, filtro, f) { cliente.escuchas.push({ tabla: filtro && filtro.table, f: f }); return c; }, subscribe: function () { c.suscrito = true; return c; } };
        cliente.canales = (cliente.canales || []).concat([c]);
        return c;
      },
      emitir: function (tabla) { cliente.escuchas.forEach(function (e) { if (e.tabla === tabla) e.f({ table: tabla, eventType: 'UPDATE' }); }); },
      functions: { invoke: function (n, o) { invocadas.push([n, o.body]); return ok({ resultado: 'https://falso.supabase.co/storage/v1/object/public/conocimientos-img/web/' + encodeURIComponent(o.body.url) + '.jpg' }); } }
    };
    return cliente;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { crearFalsoSupabase: crearFalsoSupabase };
  else raiz.supabase = { createClient: function () { return (raiz.SB_FALSO = crearFalsoSupabase(raiz.DATOS_PRUEBA || {})); } };
})(typeof window !== 'undefined' ? window : this);
