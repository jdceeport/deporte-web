# Deporte (web)

> ⚠️ **Esta web es la app que se usa: https://jdceeport.github.io/deporte-web/**
> La **aplicación web de Apps Script de Deporte ya no se usa** (hay que archivar su implementación).
> La carpeta `../deporte` (el código de Apps Script) sigue siendo **la fuente**: la web se genera desde ella con `node build.js`.
> Por eso **no hay que pegar esos archivos en Apps Script**: después de cambiar algo, hay que regenerar y publicar esta web.
> Ojo: las sesiones apuntadas aquí ya **no se copian solas al hábito «Deporte»** de Hábitos (eso lo hacía la app vieja de Hábitos leyendo la hoja de Deporte).

App de deporte de Juan Diego (MTB, caminar, gym, bicis, rutas, club…): entra con Google y habla directamente con Supabase (tablas `deporte_*`).
Las fotos y los tracks nuevos van al cajón «deporte» de Supabase Storage; traer una foto desde un enlace lo hace la función «conocimientos» de Supabase.

Para regenerar la web después de cambiar el código de `../deporte` o de `web/`:

    node build.js

Para probar sin Supabase de verdad (datos simulados):

    node pruebas/probar-web.js          # el «servidor» de la página, en Node
    node pruebas/preparar.js            # genera pruebas/index.html con un Supabase de mentira para abrirla en el navegador
