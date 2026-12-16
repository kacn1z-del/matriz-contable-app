# Correo de la Recepción de facturas

Cada cliente puede tener una dirección propia, por ejemplo
`ferreteria-ab12@facturas.tudominio.com`. Esa dirección se pone en el sistema
de facturación del cliente (como el correo del receptor o como copia). Así, cada
factura que emite o recibe llega sola a la bandeja de la Recepción de facturas,
sin que el cliente tenga que subir nada.

Este Worker de Cloudflare recibe los correos y deja los adjuntos (XML, PDF y fotos)
en la bandeja. Usa las mismas reglas que la página para subir facturas:

- Solo entran archivos si el enlace existe y está recibiendo.
- Nadie de afuera puede leer lo que llegó.
- Cada archivo puede pesar hasta unos 730 KB.

## Lo que hace falta

1. **Un dominio en Cloudflare.** Puede ser uno que ya tengás o uno nuevo, y
   sirve un subdominio (por ejemplo `facturas.tudominio.com`). Email Routing de
   Cloudflare es gratis, pero necesita que el dominio use los DNS de Cloudflare.
2. **Publicar las reglas de Firestore.** Usá el `firestore.rules` de este
   repositorio: trae el bloque `buzones`. Se publican en la consola de Firebase,
   en Firestore > Reglas.

## Pasos

1. En Cloudflare, abrí el dominio y andá a **Email > Email Routing**. Activalo
   (Cloudflare agrega los registros MX solo).
2. Subí el Worker desde esta carpeta:

   ```sh
   cd correo
   npm install
   npx wrangler login
   npx wrangler deploy
   ```

   `wrangler.toml` ya trae el proyecto de Firebase y su clave web. Esa clave es
   pública: es la misma que va dentro de la app.
3. En **Email Routing > Routing rules**, en **Catch-all address**, elegí la
   acción **Send to a Worker** y el Worker `matriz-correo-recepcion`. Activalo.
4. En la app (`assets/hoja-matriz-contable.html`), poné el dominio en
   `RECEPCION_CORREO_DOMINIO`, por ejemplo
   `var RECEPCION_CORREO_DOMINIO = 'facturas.tudominio.com';`, y publicá la app.
   Mientras esté vacío, la opción de correo no aparece.
5. En la app, en **Recepción de facturas**, cada cliente tiene el botón
   **📧 Activar correo**, que le crea su dirección.

## Qué pasa con cada correo

- **La dirección no existe** (nadie la activó o se desactivó): se rechaza y
  quien la mandó recibe el aviso.
- **El enlace está pausado:** se rechaza con un aviso.
- **No trae XML, PDF ni foto:** se rechaza. Los logos dentro del cuerpo del
  correo no cuentan como foto.
- **Un adjunto pesa mucho:** no entra. Si algún otro adjunto sí entró, la nota
  de la factura dice cuál faltó. Si ninguno entró, se rechaza.
- **Lo demás:** cada adjunto aparece en la bandeja como nuevo. La nota dice
  "Por correo de quien-lo-mandó: asunto".
