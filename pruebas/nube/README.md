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
| `npm run reglas` | Las reglas de `firestore.rules` solas: matrices por rol, directorio, planes, contactos, plantillas, formularios públicos, recepción de facturas, publicaciones y diccionario (147 casos). |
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
- `p11-cuadro-nombres.js`: cuadro de nombres (ir a celdas, rangos, filas, columnas, otras hojas y nombres; nombrar lo elegido).
- `p12-excel-ida-vuelta.js`: arma un .xlsx con lo que antes se perdía (negrita `<b></b>`, fuente base y alineación del libro, fuente coreana, relleno blanco, bordes distintos por lado, hoja vacía con nombre, texto que parece número, alto de fila en puntos, sin cuadrícula), lo importa, lo exporta y revisa el archivo. También revisa funciones que LibreOffice, al recalcular los exportados, mostró distintas de Excel (DIA.LAB con feriados, HORA/MINUTO/SEGUNDO, FECHA.MES, TEXTO con `[h]`, condiciones y `@`, SUBTOTALES, DIAS360, semana ISO, MMULT, MDETERM, TRANSPONER derramado, FILA()), que un resultado con 3 decimales (1,234) no se lea como 1234 en SUMA, PROMEDIO o SUMAPRODUCTO ni al exportar, y que CONTAR.SI, SUMAR.SI y SUMAPRODUCTO comparen fechas por su número de serie. Además: una tabla de Excel (Insertar → Tabla) se importa como tabla y `Tabla[Columna]` se calcula; las tablas de la app (también con nombre en cirílico) salen como tablas de Excel con su estilo y las fórmulas siguen usándolas; `SI((A=B);…)` con la condición entre paréntesis y una celda con un solo espacio (`=" "`, que no es vacía) dan lo mismo que en Excel. Y con nombres de Excel: un nombre de una hoja gana al del libro con el mismo nombre, un nombre que es una fórmula (`Doble = Datos!$L$2*2`) y uno roto (`#REF!`) se calculan y vuelven al exportar, y un nombre que no existe da `#NOMBRE?`. Revisa también los errores como Excel (un `#DIV/0!` dentro del rango pasa a SUMA, PROMEDIO, MAX y SUBTOTALES, pero CONTAR, AGREGAR y SUMAR.SI lo saltan; `""+1` da `#VALOR!`; ESBLANCO de una fórmula que da `""` es FALSO), INDIRECTO, DESREF e INDICE usados como rango (`SUMA(INDIRECTO(B1):INDIRECTO(B2))`) y que un `"100"` escrito como texto en la fórmula se exporte como texto.
- `p13-contrasena.js`: arma libros cifrados como Excel (el "standard" de Excel 2007 con la contraseña por defecto de "solo lectura", y el "agile" de Excel 2010+ con AES-256/SHA-512) y revisa que el primero se abra sin preguntar, que el segundo pida la contraseña, que una equivocada no pase, que cancelar no importe nada, que un .xls sin cifrar siga entrando igual y que el estado de cuenta del banco (conciliación bancaria) con contraseña también la pida.
- `p4-roles.js`: comentarista, lector y vuelta a editor (solo con emulador).
- `p40-recepcion.js`: recepción de facturas (solo con emulador). La contadora crea un enlace, el cliente sube sin cuenta en `recibir-facturas.html` (XML, PDF, fotos; rechaza otros tipos y los muy grandes), no puede ver la bandeja, y la contadora ve compras, ventas, respuestas de Hacienda y repetidas, registra compras y ventas en el Diario, marca, borra, pausa y borra el enlace.
- `p41-pedir-facturas.js`: pedir las facturas del mes (solo con emulador). Quién ya mandó (XML con fecha del mes, fotos y PDF que llegaron ese mes o el siguiente) y quién falta, el WhatsApp a cada cliente con su número, su enlace y el mes, uno por uno, el mensaje propio, el pedido anotado en la nube (y el enlace pausado se reanuda), el teléfono del cliente y lo que ve el cliente al abrir el enlace con el mes.
- `p42-leer-facturas.js`: leer fotos y PDF de facturas en la bandeja (solo con emulador), con Tesseract.js y pdf.js de verdad (`npm i --no-save tesseract.js@5.1.1 @tesseract.js-data/spa@1.0.0 @tesseract.js-data/eng@1.0.0 pdfjs-dist@3.11.174 jspdf@2.5.1`). Una foto clara y una difícil (torcida, con sombra, muy comprimida), un PDF con texto, la clave de 50 dígitos (el XML que llega después no se duplica), validaciones, compra o venta, cancelar a medio camino y la vista en el celular.
- `p43-proveedor-hacienda.js`: revisar al proveedor con Hacienda en la bandeja (solo con emulador). Respuestas simuladas de `api.hacienda.go.cr/fe/ae` (al día, moroso, omiso, no inscrito, simplificado con y sin IVA, no aparece, Hacienda caída), una consulta por cédula guardada un día, la pregunta antes de registrar compras con alertas y el estado en la revisión de una foto.
- `p44-honorarios.js`: honorarios del contador (sin nube). Clientes de Mis empresas y agregados, tarifa, atrasados y meses que debe, recordatorio por WhatsApp uno por uno, pago de uno o varios meses, recibo numerado en PDF con la firma (se lee el texto con pypdf), anular, llevar el año a una hoja, inglés y celular.
- `p45-correo.js`: correo de la Recepción de facturas (solo con emulador; necesita `cd correo && npm install`). Activar la dirección de un cliente en la app (escondida sin dominio), correos MIME procesados por `correo/worker.js` como en Cloudflare (XML, PDF, respuesta de Hacienda; sin logos, txt ni adjuntos de más de ~730 KB), la nota con remitente y asunto, rechazos (dirección que no existe, sin factura, todo muy pesado, enlace pausado), desactivar y borrar el enlace.
- `p46-abrir-con.js`: «Abrir con… Matriz Contable» en la app del celular. `src/services/archivoEntrante.js` con Linking y expo-file-system simulados (iPhone file://, Android content:// con y sin nombre, extensión deducida del contenido), los tipos de archivo en `app.json` y la hoja abriendo lo que le pasa la app (también si llega antes de que termine de cargar).
- `p47-redondeo-fechas.js`: REDONDEAR, REDONDEAR.MAS/.MENOS y TRUNCAR como Excel (mitades como 633340,5×0,13 = 82 334,27, decimales negativos, hacia cero), SUMAPRODUCTO(REDONDEAR(rango*0,13;2)) elemento por elemento, una hoja con el mismo nombre que una tabla (Facturas!E2), criterios, SI, resta y SUMAPRODUCTO con fechas importadas como texto, y un libro de 6000 fórmulas: la SUMA rápida da lo mismo que Excel y se recalcula al editar la columna que lee o la de fórmulas.
- `p48-texto-formatos.js`: TEXTO() con 101 formatos de número de Excel (científica 0.00E+00 e ingeniería ##0.0E+0, fracciones # ?/? y ?/8, escala #,##0, y 0.0,,"M", colores [Rojo], moneda [$₡-140A], contabilidad _(* #,##0.00_), plantillas 0000-0000, General, condiciones [>=1000000] y fechas), y comillas dobles dentro de un texto ("a""b").
- `p49-python-bibliotecas.js`: Python en el navegador con el Pyodide real (paquete npm `pyodide`): baja las bibliotecas que el código importa (las del índice de Pyodide y, con micropip, las de un PyPI simulado), las guarda en el dispositivo (Cache Storage en https, IndexedDB sin él), funciona sin internet la segunda vez, =PY() con import, editor con avance, lo guardado y borrar. micropip y packaging van en `datos-python/`.
- `p50-python-nube.js`: Python en la nube (opcional). Levanta `python-nube/servidor.py` en la computadora y revisa: resultado con xl(), corte por tiempo y por memoria, 401 sin sesión o con token falso; en la hoja, la opción escondida sin `PYTHON_NUBE_URL`, el aviso de privacidad, que solo se manden los rangos de xl(), el resultado para pegar, los gráficos (si hay matplotlib) y los errores. `PYTHON=` elige el intérprete.
- `p51-indices.js`: índices para buscar y sumar con criterio. Con y sin índice dan lo mismo en 454 fórmulas (BUSCARV, BUSCARX, COINCIDIR, CONTAR.SI, SUMAR.SI, PROMEDIO.SI y sus .CONJUNTO, con mayúsculas, números como texto, fechas, vacías, errores, comodines y operadores); el cálculo incremental se entera al cambiar una clave, un monto, una categoría, una fórmula dentro del rango, al borrar y al llenar una fila; y un libro importado de 20 000 filas con 1 500 fórmulas da lo mismo que Excel, rápido y al día después de editar.
- `p52-columnas-grandes.js`: MAX, MIN y SUMAPRODUCTO en hojas grandes. 23 casos raros (fechas, textos, comas, ₡, %, errores, fórmulas) dan lo mismo que antes de los atajos; un libro importado de 200 000 filas da lo mismo que Excel (también el MAX de fechas como fecha), rápido y al día después de editar.
- `p53-varios-nucleos.js`: columnas calculadas en hojas grandes (=REDONDEAR(B*C*0,13;2), =B*$F$1). Al abrir el resumen se reparten entre varios núcleos (la celda muestra "…" mientras tanto) y cada fila recuerda su resultado; los totales dan lo de Excel al centavo, lo de los núcleos es idéntico fila por fila a lo de un solo núcleo, y se recalcula bien al editar la misma fila, la celda fija, la propia fórmula, al pegar mil celdas y al deshacer. Si se edita mientras los núcleos calculan, lo que devuelven se descarta.
- `p54-recalcular-cambios.js`: libro de 12 meses (3000 filas cada uno) con un resumen de SUMAR.SI por cuenta y mes sobre rangos escritos, otro igual sobre columnas completas (A:A) y un anual. Al editar un monto se recalculan unas pocas fórmulas (antes, más de 120 000); las 830 sumas dan lo de Excel al centavo al abrir y después de editar, cambiar la cuenta de una fila, agregar una fila al final (solo la suman las columnas completas), insertar una fila en medio, pegar 500 montos y deshacer. Revisa además el historial de cambios, volver a abrir el libro (las hojas medianas se guardan aparte) y `?vigilar=no`.
- `p5-produccion.js`: la versión de producción con las reglas nuevas (solo con emulador).
- `prueba-reglas.js`: las reglas solas.
- `servidor-real.js`: conecta la app a los emuladores. `servidor.js` y `mock-firebase.js`: el simulador.
- `util.js`: ayudas comunes (preparar la matriz compartida, escribir, comparar).

Variables opcionales: `HTML=ruta/a/otra/version.html` para probar otro archivo, y
`CHROMIUM=ruta/al/navegador` si Playwright no encuentra el suyo.
