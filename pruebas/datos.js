/* Datos de prueba: la hoja «Deporte» tal como estaba el 15/12/2026 (sin las miniaturas), más un plan y un taller para probarlo todo */
const M = 'xdccedb7bf', B = 'x3d5d744f7';
const datosPrueba = () => ({
  deporte_bicis: [
    { id: M, nombre: 'bici jd', marca: 'Mondraker', modelo: 'Dash RR', km_inicial: '0', talla: '0042', anio: '2024' },
    { id: B, nombre: 'bici to', marca: 'Bulls', modelo: '', km_inicial: '0' }],
  deporte_herramientas: [
    { id: 'x3d8280dbf', nombre: 'mini bomba', categoria: 'Bombas y manómetros', mochila: 'si' },
    { id: 'x870de5df6', nombre: 'mechas pinchazos', categoria: 'Tubeless y pinchazos', mochila: 'si' }],
  deporte_rutas: [
    { id: 'x73acee010', nombre: 'Ruta Lietor', deporte: 'mtb', km: '40', desnivel: '900', dificultad: 'Media', estado: 'hecha', categoria: 'extraordinaria', origen: 'club', enlace: 'https://www.komoot.com/es-es/tour/3392669446', fecha_alta: '2026-11-12', fecha_prog: '2026-11-14', rest_tel: '658799698', foto_id: '1JszIPpT_Az3ZjyOLlzuJD767qBC6x5ly', foto_url: 'https://drive.google.com/file/d/1JszIPpT_Az3ZjyOLlzuJD767qBC6x5ly/view?usp=drivesdk', mini: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', favorita: 'no' }],
  deporte_personas: [
    { id: 'x526cae1be', nombre: 'Carlos', apodo: 'Iberdrola', telefono: '600000001', del_club: 'si', activo: 'si' },
    { id: 'x6191d8dbc', nombre: 'Juan Diego', apodo: 'Jack', del_club: 'si', activo: 'si' }],
  deporte_club_temas: [{ id: 'x1feb02e0e', tipo: 'loteria', titulo: 'Décimos de Navidad  05726', fecha: '2026-11-10', importe: '115', pagado: 'no', estado: 'hecho' }],
  deporte_mantenimientos: [{ id: 'xe0eab11d5', bici_id: M, fecha: '2026-11-06', tipo: 'personal', tarea: 'cambiar las válvulas de las dos ruedas', km: '40', estado: 'hecho' }],
  deporte_plan: [{ id: 'xp1', bici_id: M, tarea: 'Engrasar cadena', ambito: 'personal', cada_dias: '30', cada_km: '150', proxima_fecha: '2026-12-20', activo: 'si' }],
  deporte_talleres: [{ id: 'xt1', nombre: 'Endubikes', telefono: '968000000' }],
  deporte_checklist: [
    { id: 'xbc5ac9d69', bici_id: M, fase: 'final', orden: '1', texto: 'Presión rueda Delantera: 0,9 - 1,0 bares' },
    { id: 'x7e36e118e', bici_id: M, fase: 'previos', orden: '1', texto: 'mallot' }],
  deporte_estado_checklist: [{ id: M, marcados: '["h:x3d8280dbf","c:x7e36e118e"]', actualizado: '2026-12-05' }],
  deporte_sesiones: [{ id: 'x4de684a0b', fecha: '2026-11-14', deporte: 'mtb', bici_id: M, titulo: 'Ruta Lietor', km: '40', desnivel: '900', sensaciones: '4', companeros: 'Carlos, Juan Diego', ruta_id: 'x73acee010', enlace: 'https://www.komoot.com/es-es/tour/3392669446' }],
  deporte_series: [], deporte_rutinas: [{ id: 'xr1', nombre: 'Calistenia básica', deporte: 'gymcasa', ejercicios: '[{"n":"Flexiones","s":3,"r":"12"}]' }],
  deporte_componentes: [], deporte_club_info: [], deporte_accesorios: []
});
if (typeof module !== 'undefined' && module.exports) module.exports = { datosPrueba, M, B };
else window.DATOS_PRUEBA = datosPrueba();
