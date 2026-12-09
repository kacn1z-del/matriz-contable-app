# Pruebas de la nube (edición en vivo y reglas)

Abren la app (`assets/hoja-matriz-contable.html`) en dos navegadores, como Ana y Beto,
editando la misma matriz a la vez.

## Qué se necesita

- Node 18 o más nuevo
- Java 11 o más nuevo (lo pide el emulador de Firestore)
- Una vez: `npm install` y `npx playwright install chromium` dentro de esta carpeta

## Cómo correrlas

| Comando | Qué prueba |
|---|---|
| `npm run reglas` | Las reglas de `firestore.rules` solas: matrices por rol, directorio, planes, contactos, plantillas, formularios públicos, publicaciones y diccionario (90 casos). |
| `npm run vivo` | La app de punta a punta con el Firebase real (SDK 9.23.0, el mismo de producción) conectado a los emuladores oficiales de Firestore y de inicio de sesión, con las reglas puestas. También corre la versión de `origin/main` para ver que funciona con las reglas. |
| `npm run simulador` | Lo mismo, pero con un Firestore simulado dentro de la página (no pide Java). Permite además forzar un envío que falla para probar el reintento. |

Nada de esto toca el Firebase de verdad: los emuladores usan el proyecto `demo-matriz`, que solo existe en la computadora.

## Archivos

- `p1.js`: básico. Celdas distintas, pegar, formato, escribir mientras el otro edita.
- `p2.js`: misma celda a la vez, sin conexión, deshacer, borrar, adjunto grande, hoja de 24 000 celdas.
- `p3.js`: hoja nueva y renombrar mientras el otro está en ella.
- `p6-estructura.js`: insertar y eliminar filas y columnas mientras el otro escribe, los dos a la vez, deshacer.
- `p7-principal.js`: comentarios, anchos, nombres de rango y hojas nuevas cambiados por los dos a la vez.
- `p8-deshacer.js`: deshacer y rehacer de una persona (100 pasos, muchos tipos de cambio, hojas grandes, historial).
- `p9-deshacer-vivo.js`: deshacer entre dos personas (cada uno lo suyo; el historial sobrevive a filas de otros).
- `p10-hojas-grandes.js`: hoja de 3000 filas con celdas combinadas hacia abajo; se dibuja por partes sin cortar combinadas ni desalinear columnas.
- `p4-roles.js`: comentarista, lector y vuelta a editor (solo con emulador).
- `p5-produccion.js`: la versión de producción con las reglas nuevas (solo con emulador).
- `prueba-reglas.js`: las reglas solas.
- `servidor-real.js`: conecta la app a los emuladores. `servidor.js` y `mock-firebase.js`: el simulador.
- `util.js`: ayudas comunes (preparar la matriz compartida, escribir, comparar).

Variables opcionales: `HTML=ruta/a/otra/version.html` para probar otro archivo, y
`CHROMIUM=ruta/al/navegador` si Playwright no encuentra el suyo.
