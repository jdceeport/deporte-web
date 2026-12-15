# Deporte (web)

App de deporte de Juan Diego (MTB, caminar, gym, bicis, rutas, club…): entra con Google y habla directamente con Supabase (tablas `deporte_*`).
Las fotos y los tracks nuevos van al cajón «deporte» de Supabase Storage; traer una foto desde un enlace lo hace la función «conocimientos» de Supabase.

Para regenerar la web después de cambiar el código de `../deporte` o de `web/`:

    node build.js

Para probar sin Supabase de verdad (datos simulados):

    node pruebas/probar-web.js          # el «servidor» de la página, en Node
    node pruebas/preparar.js            # genera pruebas/index.html con un Supabase de mentira para abrirla en el navegador
