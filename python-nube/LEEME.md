# Python en la nube (opcional)

En el editor de Python de la hoja, el código corre en el teléfono o la computadora con
Pyodide. Así funciona sin internet y los datos no salen del dispositivo, pero solo están las
bibliotecas que funcionan en el navegador.

Este servidor agrega la opción **☁️ En la nube**: el código corre en un servidor con el Python
normal y las bibliotecas completas (pandas, numpy, scipy, scikit-learn, statsmodels,
matplotlib, seaborn, openpyxl, xlsxwriter, sympy…), parecido al Python de Excel.

La opción **no aparece** en la app hasta que el servidor está publicado. La app lo busca sola en
la dirección fija que Cloud Run le da: `https://python-nube-687675833771.us-central1.run.app`
(`PYTHON_NUBE_URL` en `assets/hoja-matriz-contable.html`; el número es el del proyecto de Firebase).
Al abrir el editor de Python pregunta `/salud`; si responde, aparece «Dónde corre».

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

Necesitás la cuenta de Google del proyecto de Firebase (`matriz-contable-cr-app`) con la
**facturación activa** (console.cloud.google.com/billing). Sin facturación Google no deja usar
Cloud Run, aunque el uso quede dentro de lo gratis.

1. Abrí la terminal de Cloud Shell, desde la computadora o el teléfono:
   **shell.cloud.google.com/?show=terminal** (si pide autorizar, aceptá).
2. Pegá esta línea y dale Enter:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/kacn1z-del/matriz-contable-app/main/python-nube/publicar.sh | bash
   ```

   El script elige el proyecto, revisa la facturación (si no está conectada al proyecto y tenés una
   sola cuenta de facturación, la conecta sola), activa Cloud Run, da los permisos que la
   construcción necesita, construye y publica el
   servidor (de 5 a 10 minutos la primera vez) y revisa que responda. Al final dice **✅ Listo**.
3. Abrí la app → Fórmulas → Python: aparece «Dónde corre» con **☁️ En la nube**. No hay que
   copiar ninguna dirección ni publicar la app de nuevo.

Para actualizar el servidor después, se pega la misma línea: baja lo último y lo vuelve a publicar.

`publicar.sh` usa la región `us-central1` y el nombre `python-nube`: si los cambiás, la app no lo
encuentra (habría que cambiar `PYTHON_NUBE_URL`).

**Costo:** Cloud Run cobra por el tiempo que el servidor pasa atendiendo pedidos; con cero
instancias encendidas no cobra cuando nadie lo usa, y cada mes trae una parte gratis. Construir la
imagen usa Cloud Build y guardarla usa Artifact Registry, ambos con parte gratis. Revisá los
precios actuales y poné una alerta de presupuesto en console.cloud.google.com/billing/budgets.
`--max-instances 3` pone un tope.

**Sin el script**, el comando es:

```bash
gcloud run deploy python-nube --source . --region us-central1 --allow-unauthenticated \
  --memory 2Gi --cpu 1 --concurrency 4 --timeout 60 --min-instances 0 --max-instances 3 \
  --set-env-vars FIREBASE_PROYECTO=matriz-contable-cr-app
```

El servidor acepta pedidos de cualquier origen (la web, GitHub Pages y la app del teléfono, que
llega sin origen web): lo que protege es el token de sesión de Firebase, no el origen.

También sirve cualquier otro servicio que corra contenedores (Fly.io, Railway, un VPS con
Docker): construí la imagen con el `Dockerfile`, pasá `FIREBASE_PROYECTO` y cambiá
`PYTHON_NUBE_URL` en la hoja.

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
