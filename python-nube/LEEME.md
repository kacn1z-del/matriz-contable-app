# Python en la nube (opcional)

En el editor de Python de la hoja, el código corre en el teléfono o la computadora con
Pyodide. Así funciona sin internet y los datos no salen del dispositivo, pero solo están las
bibliotecas que funcionan en el navegador.

Este servidor agrega la opción **☁️ En la nube**: el código corre en un servidor con el Python
normal y las bibliotecas completas (pandas, numpy, scipy, scikit-learn, statsmodels,
matplotlib, seaborn, openpyxl, xlsxwriter, sympy…), parecido al Python de Excel.

La opción **no aparece** en la app hasta que pongas la dirección del servidor en
`PYTHON_NUBE_URL`, dentro de `assets/hoja-matriz-contable.html`.

## Qué se manda y qué se guarda

- Se manda el código y **solo los rangos que el código lee con `xl("...")`**, escritos tal cual.
- El servidor lo corre en un proceso aparte, en una carpeta temporal que se borra al terminar.
  No guarda ni el código, ni los datos, ni el resultado. Los registros solo dicen
  `POST /correr`.
- La app avisa esto la primera vez que alguien elige la nube, y pide que lo acepte.
- Solo pueden usarlo las personas con sesión iniciada en la app: el servidor revisa el token
  de Firebase de cada pedido.

## Límites de cada pedido

| Límite | Valor | Variable |
|---|---|---|
| Tiempo | 30 s | `LIMITE_SEGUNDOS` |
| Memoria | 1024 MB | `LIMITE_MEMORIA_MB` |
| Pedidos por persona | 20 por minuto | (en el código) |
| A la vez en un servidor | 4 | `MAX_SIMULTANEOS` |
| Datos | 6 MB por pedido; código de hasta 100 KB | (en el código) |

El código corre sin permisos de administrador, y cuando se pasa del tiempo se detiene
también lo que haya lanzado.

**Ojo con la red:** el código del usuario puede salir a internet desde el servidor.
`SIN_RED=1` intenta quitársela con `unshare`, pero Cloud Run normalmente no lo permite. Si
querés bloquearla de verdad, conectá el servicio a una red VPC con salida (*egress*)
`all-traffic` y una regla de firewall que niegue la salida.

## Publicarlo en Google Cloud Run

Necesitás una cuenta de Google Cloud con facturación activa. La usamos porque Firebase ya
está en Google Cloud: podés usar el mismo proyecto.

1. Instalá Google Cloud CLI (`gcloud`) e iniciá sesión con `gcloud auth login`.
2. Desde esta carpeta (`python-nube/`), corré:

   ```bash
   gcloud run deploy python-nube \
     --source . \
     --region us-central1 \
     --allow-unauthenticated \
     --memory 2Gi --cpu 1 --concurrency 4 --timeout 60 \
     --max-instances 3 \
     --set-env-vars FIREBASE_PROYECTO=TU-PROYECTO-DE-FIREBASE,ORIGENES_PERMITIDOS=https://matriz-contable-app.vercel.app
   ```

   - `--allow-unauthenticated` deja entrar los pedidos, y el servidor revisa la sesión de
     Firebase de cada uno.
   - En `ORIGENES_PERMITIDOS` van todas las direcciones donde se abre la app, separadas por
     comas: Vercel, GitHub Pages, tu dominio. La app del teléfono manda sus pedidos sin
     origen web y no necesita estar en la lista.
   - `--max-instances` pone un tope al gasto.
3. Al terminar, `gcloud` te da una dirección como
   `https://python-nube-xxxxx-uc.a.run.app`. Ponela en la hoja:

   ```js
   var PYTHON_NUBE_URL = 'https://python-nube-xxxxx-uc.a.run.app';
   ```

4. Revisá que esté vivo: abrí `https://…run.app/salud` y tiene que decir `{"ok": true}`.

**Costo:** Cloud Run cobra por el tiempo que el servidor pasa atendiendo pedidos, y con cero
instancias encendidas no cobra cuando nadie lo usa. Cada mes trae una parte gratis. Revisá
los precios actuales en la página de Cloud Run y poné una alerta de presupuesto en la
facturación.

También sirve cualquier otro servicio que corra contenedores (Fly.io, Railway, un VPS con
Docker): construí la imagen con el `Dockerfile` y pasá las mismas variables.

## Probarlo en tu computadora

```bash
pip install -r requirements.txt
PERMITIR_SIN_SESION=1 PORT=8080 python servidor.py
curl -X POST localhost:8080/correr -d '{"codigo": "import pandas as pd\npd.__version__"}'
```

`PERMITIR_SIN_SESION=1` deja entrar sin sesión: **nunca lo pongas en el servidor publicado.**

Con Docker:

```bash
docker build -t python-nube .
docker run -p 8080:8080 -e PERMITIR_SIN_SESION=1 python-nube
```

Las pruebas están en `pruebas/nube/p50-python-nube.js`: levantan este servidor y lo usan
desde la hoja.
