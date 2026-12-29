// ===================== 🏅 Deporte (nivel 2): entrar con Google y hablar directamente con Supabase =====================
// Solo entra Juan Diego: lo decide la base de datos con mt_soy_yo().
var SB_URL = 'https://dpfmkwdoyoqyiiuvbubk.supabase.co';
var SB_KEY = 'sb_publishable_PXryF7wUWI9ppgXf6J8GCA_9AecWnkW';   // clave pública: está pensada para ir en la web (los datos los protege Supabase)
var SBC = supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: 'deporte-auth' } });
var ICONO_G = '<svg viewBox="0 0 48 48" width="20" height="20"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
function $w(id) { return document.getElementById(id); }
function escW(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

function pantallaEntrar() {
  var e = $w('entrada'); e.style.display = '';
  e.innerHTML = '<div style="font-size:54px">🏅</div><h1>Deporte</h1><p>Entra con tu cuenta de Google.</p>' +
    '<button class="google" id="bG">' + ICONO_G + 'Entrar con Google</button>';
  $w('bG').onclick = function () {
    SBC.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } });
  };
}
function pantallaSinAcceso(email) {
  var e = $w('entrada'); e.style.display = '';
  e.innerHTML = '<div style="font-size:54px">🔒</div><h1>Sin acceso</h1><p>La cuenta <b>' + escW(email) + '</b> no puede entrar en Deporte.</p>' +
    '<button class="sec" id="bS">Entrar con otra cuenta</button>';
  $w('bS').onclick = function () { SBC.auth.signOut().then(function () { location.href = location.origin + location.pathname; }); };
}

/* Algo ha cambiado fuera (otro aparato, o llega lo fresco al abrir): se vuelve a pintar solo, con lo que ya hay en memoria.
   Si tienes un formulario abierto, espera a que lo cierres; si estás escribiendo en la página, no se pierde ni el texto ni el cursor. */
var REF_T = null;
function refrescoDeFuera() {
  clearTimeout(REF_T);
  if (!ABIERTA_) return;
  if ($w('modal').innerHTML.trim()) { REF_T = setTimeout(refrescoDeFuera, 400); return; }
  SERVIDOR.llamar('getData', []).then(function (d) {
    var campos = function () { return Array.prototype.slice.call(document.querySelectorAll('#main input,#main textarea,#main select')); };
    var act = document.activeElement, L = campos(), n = L.indexOf(act), y = window.scrollY, foco = null, nuevo = $w('ckNuevo'), escrito = nuevo ? nuevo.value : '';
    if (n >= 0) { foco = { v: act.value }; try { foco.a = act.selectionStart; foco.b = act.selectionEnd; } catch (e) {} }
    ponDatos(d); render();
    if (escrito && $w('ckNuevo')) $w('ckNuevo').value = escrito;
    var M = campos();
    if (foco && M.length === L.length) { var e = M[n]; if (e.tagName !== 'SELECT') e.value = foco.v; e.focus({ preventScroll: true }); try { if (foco.a != null) e.setSelectionRange(foco.a, foco.b); } catch (x) {} }
    if (window.scrollY !== y) window.scrollTo(0, y);
  }).catch(function (e) { console.error(e); });
}

/* ---------- 📴 Aviso de conexión: una barra fina bajo la cabecera ---------- */
var RED_ = { mala: 0, pend: 0, hubo: 0, nueva: false, mal: false };
function perdidos() { try { return JSON.parse(localStorage.getItem('dep_no_guardado') || '[]'); } catch (e) { return []; } }
function pintaBarra() {
  var b = $w('redbar'), txt = '', P = perdidos();
  if (!b) { b = document.createElement('div'); b.id = 'redbar'; b.onclick = tocaBarra; document.querySelector('header').appendChild(b); }
  if (P.length) txt = '⚠️ ' + (P.length === 1 ? 'Un cambio no se ha podido guardar' : P.length + ' cambios no se han podido guardar') + ' · toca para verlo';
  else if (RED_.mal) txt = '⚠️ Este dispositivo no puede guardar cambios sin conexión (¿sin espacio?). No cierres la app hasta que se envíen';
  else if (RED_.mala && Date.now() - RED_.mala > 2400) txt = '📴 Sin conexión' + (RED_.pend ? ' · ' + RED_.pend + (RED_.pend === 1 ? ' cambio guardado aquí, se envía solo' : ' cambios guardados aquí, se envían solos') : ' · puedes seguir usando la app');
  else if (RED_.nueva) txt = '🔄 Hay una versión nueva · toca para actualizar';
  if (b.textContent !== txt) { b.textContent = txt; b.className = txt ? 'on' : ''; }
}
function tocaBarra() {
  var P = perdidos();
  if (P.length) {
    $w('modal').innerHTML = '<div class="ov"><div class="modal"><h2 style="margin:0 0 8px">⚠️ Cambios que no se han guardado</h2>' + P.map(function (x) { return '<div class="item" style="cursor:default"><div class="grow"><div class="tit">' + escW(x.que) + '</div><div class="mut">' + escW(x.hora) + ' · ' + escW(x.por) + '</div></div></div>'; }).join('') +
      '<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ac" id="bVisto">Visto</button></div></div></div>';
    $w('bVisto').onclick = function () { localStorage.removeItem('dep_no_guardado'); cerrar(); pintaBarra(); };
  } else if (RED_.nueva && !RED_.mala) location.reload();
  else SERVIDOR.volver(60000);
}
/* Un cambio que no se ha podido aplicar no se pierde en silencio: queda escrito qué era, para poder repetirlo */
var QUE_ES = { guardar: 'Guardar', guardarLote: 'Guardar varios', borrar: 'Borrar', borrarSesion: 'Borrar actividad', guardarSesionGym: 'Entreno', completarPlan: 'Mantenimiento hecho', marcarCheck: 'Checklist', guardarPersona: 'Persona', subirFoto: 'Foto o track' };
function alDescartado(lote, error) {
  var o = lote.args.filter(function (x) { return x && typeof x === 'object' && !Array.isArray(x); })[0] || {}, P = perdidos();
  var det = [o.fecha, o.nombre || o.titulo || o.tarea || o.texto, o.km ? o.km + ' km' : '', o.notas].filter(Boolean).join(' · ') || lote.args.filter(function (x) { return typeof x === 'string' || typeof x === 'number'; }).join(' · ');
  P.push({ que: (QUE_ES[lote.fn] || lote.fn) + (det ? ': ' + det.slice(0, 200) : ''), hora: new Date(lote.hora).toLocaleString('es-ES'), por: String(error && error.message || error).slice(0, 200) });
  try { localStorage.setItem('dep_no_guardado', JSON.stringify(P.slice(-20))); } catch (e) {}
  pintaBarra(); refrescoDeFuera();
}
function alEstado(e) {
  RED_.pend = e.pendientes; RED_.mal = e.mal;
  if (e.sinRed) { if (!RED_.mala) { RED_.mala = Date.now(); setTimeout(pintaBarra, 2500); } if (RED_.pend) RED_.hubo = RED_.pend; }
  else if (!e.pendientes && RED_.mala) {
    if (RED_.hubo && Date.now() - RED_.mala > 2400 && typeof toast === 'function') toast(RED_.hubo === 1 ? '✅ Enviado el cambio que tenías pendiente' : '✅ Enviados los ' + RED_.hubo + ' cambios que tenías pendientes');
    RED_.mala = 0; RED_.hubo = 0;
  }
  pintaBarra();
}

/* La sesión guardada en el dispositivo (para abrir al momento, sin esperar a la red) */
function sesionLocal() { try { var s = JSON.parse(localStorage.getItem('deporte-auth') || 'null'); return s && s.refresh_token && s.user ? s : null; } catch (e) { return null; } }

var ABIERTA_ = false, ARRANQUE_ = null, FUERA_ = false;
function abreApp() {
  if (ABIERTA_ || FUERA_) return; ABIERTA_ = true;
  $w('entrada').style.display = 'none';
  if (location.search) history.replaceState(null, '', location.pathname);
  ARRANQUE_(); pintaBarra();
}
/* La página la llama cuando ya está montada. «arranque» lee los datos y pinta */
function arrancarWeb(arranque) {
  ARRANQUE_ = arranque;
  var local = sesionLocal(), correo = local && local.user.email;
  var fuera = function () { FUERA_ = true; SERVIDOR.olvidar(); try { localStorage.removeItem('dep_gym'); } catch (e) {} };
  SERVIDOR.iniciar({ url: SB_URL, key: SB_KEY }, SBC, {
    cambio: refrescoDeFuera, estado: alEstado, lista: abreApp, descartado: alDescartado,
    sinAcceso: function () { fuera(); pantallaSinAcceso(correo); }
  });
  // 1) Al momento, con lo que hay guardado en el dispositivo   2) por detrás, solo lo que haya cambiado
  (local ? SERVIDOR.abrirCopia(local.user.id) : Promise.resolve(false)).then(function (hay) {
    if (hay) abreApp();
    var lento = setTimeout(function () { var p = $w('entrada').querySelector('p'); if (!ABIERTA_ && local && p) p.textContent = 'Sin conexión o muy lenta. Se abrirá sola en cuanto responda.'; }, 7000);
    return SBC.auth.getSession().catch(function () { return {}; }).then(function (r) {
      var s = r.data && r.data.session;
      if (!s && !(local && sesionLocal())) { clearTimeout(lento); pantallaEntrar(); return; }
      s = s || local; correo = s.user.email;
      if (local && s.user.id !== local.user.id) { location.reload(); return; }
      SERVIDOR.conectar(s.user.id);
    });
  });
  SBC.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_OUT') { fuera(); pantallaEntrar(); } });

  var oculta = 0, comprobada = Date.now(), dia = SERVIDOR.hoy();
  var otroDia = function () { if (SERVIDOR.hoy() !== dia) { dia = SERVIDOR.hoy(); refrescoDeFuera(); } };       // la app se quedó abierta de un día para otro
  setInterval(otroDia, 60000);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { oculta = Date.now(); SERVIDOR.guardaYa(); return; }
    var fuera = oculta ? Date.now() - oculta : 0; oculta = 0;
    SERVIDOR.volver(fuera); otroDia();
    if (Date.now() - comprobada > 30 * 60000) { comprobada = Date.now(); fetch(location.pathname, { cache: 'no-cache' }).catch(function () {}); }   // ¿versión nueva? (sw.js avisa)
  });
  addEventListener('pagehide', function () { SERVIDOR.guardaYa(); });
  addEventListener('pageshow', function (e) { if (e.persisted) SERVIDOR.volver(60000); });
  addEventListener('online', function () { SERVIDOR.volver(60000); });

  // La app, guardada en el dispositivo (sw.js): abre al momento y también sin conexión
  if ('serviceWorker' in navigator) {
    var tocado = false; addEventListener('pointerdown', function () { tocado = true; }, { once: true, capture: true });
    navigator.serviceWorker.addEventListener('message', function (e) {
      if (!e.data || e.data.tipo !== 'nueva') return;
      if (!tocado && performance.now() < 8000 && !$w('modal').innerHTML.trim() && document.activeElement === document.body) { location.reload(); return; }
      RED_.nueva = true; pintaBarra();
    });
    navigator.serviceWorker.register('sw.js').catch(function () {});
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});       // que el navegador no borre la copia por su cuenta
  }
}
