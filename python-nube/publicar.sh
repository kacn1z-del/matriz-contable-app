#!/usr/bin/env bash
# Publica "Python en la nube" de Matriz Contable CR en Google Cloud Run.
# Se corre en Cloud Shell (shell.cloud.google.com) con una sola línea, desde cualquier carpeta:
#   curl -fsSL https://raw.githubusercontent.com/kacn1z-del/matriz-contable-app/main/python-nube/publicar.sh | bash
# (o, dentro de esta carpeta:  bash publicar.sh)
# Hace todo: elige el proyecto, activa lo que hace falta, construye y publica el servidor y revisa que
# responda. Cuando termina, la app encuentra el servidor sola (no hay que copiar ninguna dirección).
set -euo pipefail

PROYECTO="${PROYECTO:-matriz-contable-cr-app}"
REGION="${REGION:-us-central1}"   # la app busca el servidor en esta región: no la cambiés
SERVICIO="python-nube"
REPO="https://github.com/kacn1z-del/matriz-contable-app"

# Si no se corre desde la carpeta python-nube (por ejemplo con curl … | bash), baja o actualiza el proyecto
DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || true)"
if [ ! -f "$DIR/Dockerfile" ] || [ ! -f "$DIR/servidor.py" ]; then
  echo "▶ Bajando el proyecto de GitHub"
  if [ -d "$HOME/matriz-contable-app/.git" ]; then git -C "$HOME/matriz-contable-app" pull -q --ff-only
  else git clone -q --depth 1 "$REPO" "$HOME/matriz-contable-app"; fi
  DIR="$HOME/matriz-contable-app/python-nube"
fi
cd "$DIR"

echo "▶ 1/4 · Proyecto $PROYECTO"
gcloud config set project "$PROYECTO" >/dev/null

# Sin facturación, Google no deja usar Cloud Run (aunque el uso quede dentro de lo gratis)
FACT="$(gcloud billing projects describe "$PROYECTO" --format='value(billingEnabled)' 2>/dev/null || true)"
if [ "$(echo "$FACT" | tr 'A-Z' 'a-z')" = "false" ]; then
  echo
  echo "⚠ El proyecto no tiene la facturación activa."
  echo "  Activala aquí y después volvé a correr:  bash publicar.sh"
  echo "  https://console.cloud.google.com/billing/linkedaccount?project=$PROYECTO"
  exit 1
fi

echo "▶ 2/4 · Activando Cloud Run, Cloud Build y Artifact Registry (la primera vez tarda un poco)"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com --quiet

echo "▶ 3/4 · Construyendo y publicando el servidor (de 5 a 10 minutos la primera vez)"
gcloud run deploy "$SERVICIO" \
  --source . \
  --region "$REGION" \
  --allow-unauthenticated \
  --memory 2Gi --cpu 1 --concurrency 4 --timeout 60 \
  --min-instances 0 --max-instances 3 \
  --set-env-vars "FIREBASE_PROYECTO=$PROYECTO" \
  --quiet

echo "▶ 4/4 · Revisando que responda"
NUMERO="$(gcloud projects describe "$PROYECTO" --format='value(projectNumber)')"
URL="https://$SERVICIO-$NUMERO.$REGION.run.app"
for i in 1 2 3 4 5 6; do
  if curl -fsS "$URL/salud" 2>/dev/null | grep -q '"ok"'; then
    echo
    echo "✅ Listo. Python en la nube está publicado en:"
    echo "   $URL"
    echo "   En la app: Fórmulas → Python. Aparece «Dónde corre» con la opción ☁️ En la nube."
    echo
    echo "   Recomendado: poné una alerta de presupuesto en"
    echo "   https://console.cloud.google.com/billing/budgets"
    exit 0
  fi
  sleep 10
done
echo
echo "⚠ Se publicó, pero $URL/salud todavía no responde."
echo "  Esperá un minuto y abrí esa dirección en el navegador: tiene que decir {\"ok\": true}."
echo "  Si dice que no tenés permiso (403), tu organización no deja servicios públicos: avisale a quien te ayuda con la app."
exit 1
