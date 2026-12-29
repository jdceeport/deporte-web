/* Datos INVENTADOS para las pruebas (este repo es público: nada de la vida real). */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const SRC = process.env.DEPORTE_SRC || path.join(__dirname, '..', '..', 'deporte');
const codigo = fs.readFileSync(path.join(SRC, 'Código.js'), 'utf8');
const ESQUEMA = eval('(' + codigo.match(/const ESQUEMA = (\{[\s\S]*?\n\});/)[1] + ')');
const TABLA = { Bicis: 'deporte_bicis', Componentes: 'deporte_componentes', Plan: 'deporte_plan', Mantenimientos: 'deporte_mantenimientos', Talleres: 'deporte_talleres', Checklist: 'deporte_checklist',
  EstadoChecklist: 'deporte_estado_checklist', Sesiones: 'deporte_sesiones', Series: 'deporte_series', Rutinas: 'deporte_rutinas', Rutas: 'deporte_rutas', Personas: 'deporte_personas',
  ClubInfo: 'deporte_club_info', ClubTemas: 'deporte_club_temas', Herramientas: 'deporte_herramientas', Accesorios: 'deporte_accesorios' };
const M = 'b1', B = 'b2';
const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const datosPrueba = () => ({
  deporte_bicis: [{ id: M, nombre: 'Bici roja', marca: 'Marca A', modelo: 'X-1', km_inicial: '0', talla: '0042', anio: '2024', pres_del: '1.5', pres_tras: '1.7' }, { id: B, nombre: 'Bici azul', marca: 'Marca B', km_inicial: '10' }],
  deporte_herramientas: [{ id: 'h1', nombre: 'Mini bomba', categoria: 'Bombas y manómetros', mochila: 'si', precio: '12.5' }, { id: 'h2', nombre: 'Mechas', categoria: 'Tubeless y pinchazos', mochila: 'si' }],
  deporte_rutas: [
    { id: 'r1', nombre: 'Ruta del molino', deporte: 'mtb', km: '40', desnivel: '900', dificultad: 'Media', estado: 'hecha', categoria: 'extraordinaria', origen: 'Persona Uno', enlace: 'https://www.komoot.com/tour/1', fecha_alta: '2026-11-12', fecha_prog: '2026-11-14', rest_tel: '600000009', foto_id: 'driveinventado1', mini: GIF, favorita: 'no', etiquetas: 'Monte, Larga' },
    { id: 'r2', nombre: 'Senda del río', deporte: 'ambas', km: '12', estado: 'hecha', fecha_alta: '2026-10-01', fecha_prog: '2026-10-10', companeros_prog: 'Persona Dos', zona: 'Sierra Inventada' }],
  deporte_personas: [{ id: 'p1', nombre: 'Persona Uno', apodo: 'Uno', telefono: '600000001', del_club: 'si', activo: 'si' }, { id: 'p2', nombre: 'Persona Dos', del_club: 'si', activo: 'si' }],
  deporte_club_temas: [{ id: 't1', tipo: 'loteria', titulo: '05726', fecha: '2026-11-10', importe: '115', pagado: 'no', estado: 'hecho' }],
  deporte_mantenimientos: [{ id: 'm1', bici_id: M, fecha: '2026-11-06', tipo: 'personal', tarea: 'Cambiar válvulas', km: '40', estado: 'hecho' }, { id: 'm2', bici_id: M, fecha: '2026-11-07', tipo: 'taller', tarea: 'Ajustar cambio', estado: 'pendiente' }],
  deporte_plan: [{ id: 'xp1', bici_id: M, tarea: 'Engrasar cadena', ambito: 'personal', cada_dias: '30', cada_km: '150', proxima_fecha: '2026-12-01', activo: 'si' }],
  deporte_talleres: [{ id: 'xt1', nombre: 'Taller Uno', telefono: '600000002' }],
  deporte_checklist: [{ id: 'c1', bici_id: M, fase: 'final', orden: '1', texto: 'Presión delantera: {del} bares' }, { id: 'c2', bici_id: M, fase: 'previos', orden: '1', texto: 'maillot' }, { id: 'c3', bici_id: M, fase: 'previos', orden: '2', texto: 'agua' }, { id: 'c4', bici_id: B, fase: 'previos', orden: '1', texto: 'casco' }],
  deporte_estado_checklist: [{ id: M, marcados: '["h:h1","c:c2"]', actualizado: '2026-12-05' }],
  deporte_sesiones: [{ id: 's1', fecha: '2026-11-14', deporte: 'mtb', bici_id: M, titulo: 'Ruta del molino', km: '40', desnivel: '900', sensaciones: '4', companeros: 'Persona Uno, Persona Dos', ruta_id: 'r1', notas: 'Buen día' },
    { id: 's2', fecha: '2026-12-01', deporte: 'gymcasa', titulo: 'Fuerza', rutina_id: 'xr1', duracion_min: '45' }],
  deporte_series: [{ id: 'z1', sesion_id: 's2', orden: '1', ejercicio: 'Flexiones', serie: '1', reps: '12', peso: '' }, { id: 'z2', sesion_id: 's2', orden: '1', ejercicio: 'Flexiones', serie: '2', reps: '10', peso: '7.5' }],
  deporte_rutinas: [{ id: 'xr1', nombre: '531', deporte: 'gymcasa', ejercicios: '[{"n":"Flexiones","s":3,"r":"12"}]' }],
  deporte_componentes: [{ id: 'k1', bici_id: M, categoria: 'Cubiertas', nombre: 'Cubierta', modelo: '2.40', estado: 'montado', km_montaje: '5' }], deporte_club_info: [], deporte_accesorios: [{ id: 'a1', nombre: 'Foco', categoria: 'Luces', estado: 'vender', precio: '50', precio_venta: '25', bici_id: M }]
});
/* Una miniatura que pesa como las de verdad (~13 KB) */
let sem = 7; const azar = () => (sem = (sem * 16807) % 2147483647) / 2147483647;
function mini() {
  const L = 98, raw = Buffer.alloc((L + 1) * L); for (let i = 0; i < raw.length; i++) raw[i] = i % (L + 1) ? Math.floor(azar() * 256) : 0;
  const tabla = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = tabla[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const trozo = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length, 0); b.copy(o, 4); o.writeUInt32BE(crc(b), b.length + 4); return o; };
  const h = Buffer.alloc(13); h.writeUInt32BE(L, 0); h.writeUInt32BE(L, 4); h[8] = 8;
  return 'data:image/png;base64,' + Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', h), trozo('IDAT', zlib.deflateSync(raw)), trozo('IEND', Buffer.alloc(0))]).toString('base64');
}
/* Como estaría la app dentro de un par de años: 300 actividades (100 con foto), 60 rutas con foto, 3.000 series de gym… */
function datosGrandes() {
  const D = datosPrueba(), dia = n => new Date(Date.UTC(2026, 11, 27) - n * 86400000).toISOString().slice(0, 10), dep = ['mtb', 'caminar', 'gymcasa', 'gymfuera'], ej = ['Flexiones', 'Dominadas', 'Sentadillas', 'Fondos', 'Plancha'];
  for (let i = 0; i < 60; i++) D.deporte_rutas.push({ id: 'rg' + i, nombre: 'Ruta inventada ' + i, deporte: i % 3 ? 'mtb' : 'caminar', km: String(10 + i), desnivel: String(100 + i * 10), estado: i % 4 ? 'hecha' : 'pendiente', zona: 'Zona ' + i % 7, fecha_alta: dia(i * 9), etiquetas: i % 2 ? 'Monte' : 'Playa, Corta', foto_id: 'sb:fotos/rg' + i + '.jpg', mini: mini() });
  for (let i = 0; i < 300; i++) { const d = dep[i % 4], s = { id: 'sg' + i, fecha: dia(i * 2), deporte: d, titulo: 'Actividad ' + i, duracion_min: String(40 + i % 60) };
    if (i % 4 < 2) Object.assign(s, { km: String(8 + i % 40), desnivel: String(i % 9 * 100), ruta_id: 'rg' + i % 60, companeros: 'Persona Uno', bici_id: i % 4 ? '' : i % 8 ? B : M });
    else for (let k = 0; k < 20; k++) D.deporte_series.push({ id: 'zg' + i + '_' + k, sesion_id: s.id, orden: String(1 + (k >> 2)), ejercicio: ej[k >> 2], serie: String(1 + k % 4), reps: '10', peso: String(k * 2.5) });
    if (i % 3 === 0) Object.assign(s, { foto_id: 'sb:fotos/sg' + i + '.jpg', mini: mini() }); D.deporte_sesiones.push(s); }
  for (let i = 0; i < 80; i++) D.deporte_mantenimientos.push({ id: 'mg' + i, bici_id: i % 2 ? M : B, fecha: dia(i * 5), tipo: 'personal', tarea: 'Tarea ' + i, km: String(i * 20), estado: 'hecho' });
  for (let i = 0; i < 30; i++) D.deporte_herramientas.push({ id: 'hg' + i, nombre: 'Herramienta ' + i, categoria: 'Otros', precio: String(i), mochila: i % 5 ? 'no' : 'si' });
  return D;
}
module.exports = { datosPrueba, datosGrandes, mini, M, B, ESQUEMA, TABLA, SRC };
