# Deporte (web)

> ⚠️ **Esta web es la app que se usa.** La de Apps Script ya no (hay que archivar su implementación): no hay que pegar allí los archivos de `../deporte`,
> que siguen siendo la fuente de esta web.
> Ojo: las sesiones apuntadas aquí **no se copian solas al hábito «Deporte»** de Hábitos (eso lo hacía la app vieja).

App de deporte de Juan Diego (MTB, caminar, gym, bicis, rutas, club…): https://jdceeport.github.io/deporte-web/
Entra con Google y habla directamente con Supabase (tablas `deporte_*`, solo su cuenta).

- Abre al momento con la copia guardada en el dispositivo, guarda al instante, funciona sin conexión y se pone al día sola entre dispositivos.
- Fotos y tracks: cajón «deporte» de Supabase Storage. Sin conexión se quedan en el dispositivo y se suben al volver.
- Traer una foto desde un enlace lo hace la función «conocimientos» de Supabase.

## Dónde está cada cosa

- `../deporte`: la fuente de la página (`Index.html`), de las funciones (`Código.js`) y lo de Supabase (`supabase/`).
- `web/servidor_ini.js` y `web/servidor_fin.js`: el «servidor» dentro de la página y el motor de guardado y sincronización.
- `web/arranque.js`: entrada con Google, arranque y aviso de «Sin conexión». `sw.js`: guarda la app en el dispositivo.
- `index.html`, `servidor.js` y `arranque.js` (los de la raíz) se generan: no editarlos a mano.

## Cambiar algo

    node build.js                       # genera la web
    npm install                         # solo la primera vez, para las pruebas
    node pruebas/probar-todo.js         # todas las pruebas, con datos inventados y sin conectarse a Supabase
    node pruebas/medir.js .. movil hoy  # cuánto tarda (pc|movil, hoy|grande)

Si cambia algo de `../deporte/supabase`, primero se aplica en Supabase y después se publica la web.
