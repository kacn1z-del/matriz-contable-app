"""Python en la nube para Matriz Contable CR.

Un servidor HTTP pequeño (solo biblioteca estándar más google-auth) que recibe código Python
de la hoja y lo corre con las bibliotecas completas de la imagen (pandas, numpy, scipy,
scikit-learn, statsmodels, matplotlib, seaborn, openpyxl…).

  POST /correr   {"codigo": "...", "datos": {"A1:B10": [[...]]}}
                 Cabecera Authorization: Bearer <token de sesión de Firebase>
  GET  /salud    para que Cloud Run sepa que está vivo

Cada pedido corre en un proceso aparte (ejecutor.py), en una carpeta temporal vacía que se
borra al terminar, con tiempo y memoria limitados. No se guarda ni el código ni los datos.

Variables de entorno:
  PORT                  puerto (Cloud Run lo pone solo; 8080 por omisión)
  FIREBASE_PROYECTO     id del proyecto de Firebase cuyos usuarios pueden usarlo (obligatorio)
  ORIGENES_PERMITIDOS   orígenes de la app separados por comas (CORS)
  LIMITE_SEGUNDOS       tiempo máximo por pedido (30)
  LIMITE_MEMORIA_MB     memoria máxima por pedido (1024)
  SIN_RED               1 = el código corre sin red (con unshare, si el sistema lo permite)
  PERMITIR_SIN_SESION   1 = no pide sesión (solo para probar en tu computadora)
"""
import json
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

AQUI = os.path.dirname(os.path.abspath(__file__))
PROYECTO = os.environ.get("FIREBASE_PROYECTO", "").strip()
ORIGENES = [o.strip() for o in os.environ.get("ORIGENES_PERMITIDOS", "").split(",") if o.strip()]
SEGUNDOS = float(os.environ.get("LIMITE_SEGUNDOS", "30"))
MEMORIA_MB = int(os.environ.get("LIMITE_MEMORIA_MB", "1024"))
SIN_RED = os.environ.get("SIN_RED", "") == "1"
SIN_SESION = os.environ.get("PERMITIR_SIN_SESION", "") == "1"
MAX_PEDIDO = 6 * 1024 * 1024
MAX_CODIGO = 100 * 1024
MAX_SIMULTANEOS = int(os.environ.get("MAX_SIMULTANEOS", "4"))
_turnos = threading.BoundedSemaphore(MAX_SIMULTANEOS)
_por_usuario = {}
_candado = threading.Lock()


def usuario_de(token):
    """Devuelve el uid si el token de Firebase es válido; None si no."""
    if SIN_SESION:
        return "local"
    if not token or not PROYECTO:
        return None
    try:
        from google.auth.transport import requests as g_requests
        from google.oauth2 import id_token
        datos = id_token.verify_firebase_token(token, g_requests.Request(), audience=PROYECTO)
        return datos.get("user_id") or datos.get("sub")
    except Exception:
        return None


def permitir_ritmo(uid, por_minuto=20):
    ahora = time.time()
    with _candado:
        lista = [t for t in _por_usuario.get(uid, []) if ahora - t < 60]
        if len(lista) >= por_minuto:
            _por_usuario[uid] = lista
            return False
        lista.append(ahora)
        _por_usuario[uid] = lista
        return True


def _limites():
    import resource
    m = MEMORIA_MB * 1024 * 1024
    resource.setrlimit(resource.RLIMIT_AS, (m, m))
    s = int(SEGUNDOS) + 2
    resource.setrlimit(resource.RLIMIT_CPU, (s, s))
    resource.setrlimit(resource.RLIMIT_FSIZE, (50 * 1024 * 1024, 50 * 1024 * 1024))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    os.setsid()


def ejecutar(codigo, datos):
    carpeta = tempfile.mkdtemp(prefix="py-")
    try:
        orden = [sys.executable, "-I", os.path.join(AQUI, "ejecutor.py")]
        if SIN_RED and shutil.which("unshare"):
            orden = ["unshare", "--net", "--map-root-user"] + orden
        entorno = {"PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": carpeta, "MPLBACKEND": "Agg", "MPLCONFIGDIR": carpeta,
                   "OPENBLAS_NUM_THREADS": "1", "OMP_NUM_THREADS": "1", "LANG": "C.UTF-8"}
        p = subprocess.Popen(orden, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                             cwd=carpeta, env=entorno, preexec_fn=_limites)
        try:
            salida, errores = p.communicate(json.dumps({"codigo": codigo, "datos": datos}).encode(), timeout=SEGUNDOS)
        except subprocess.TimeoutExpired:
            try:
                os.killpg(p.pid, signal.SIGKILL)  # también lo que el código haya lanzado
            except OSError:
                p.kill()
            p.communicate()
            return {"error": "Se pasó del tiempo máximo (%d s)." % SEGUNDOS}
        try:
            r = json.loads(salida.decode("utf-8") or "{}") or {"error": "El código no devolvió nada."}
            if str(r.get("error", "")).startswith("MemoryError"):
                r["error"] = "Se pasó de la memoria máxima (%d MB)." % MEMORIA_MB
            return r
        except ValueError:
            err = errores.decode("utf-8", "replace")[-1500:]
            if p.returncode and ("MemoryError" in err or p.returncode in (-9, 137)):
                return {"error": "Se pasó de la memoria máxima (%d MB)." % MEMORIA_MB}
            return {"error": "Python se detuvo: " + (err.strip() or "código %s" % p.returncode)}
    finally:
        shutil.rmtree(carpeta, ignore_errors=True)


class Manejador(BaseHTTPRequestHandler):
    server_version = "PythonNube/1"

    def log_message(self, formato, *args):  # sin datos de los usuarios en los registros
        sys.stderr.write("%s %s\n" % (self.command, self.path.split("?")[0]))

    def _cors(self):
        origen = self.headers.get("Origin", "")
        if origen and (origen in ORIGENES or (SIN_SESION and not ORIGENES)):
            self.send_header("Access-Control-Allow-Origin", origen)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
            self.send_header("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
            self.send_header("Access-Control-Max-Age", "3600")

    def _responder(self, codigo, cuerpo):
        datos = json.dumps(cuerpo, ensure_ascii=False).encode("utf-8")
        self.send_response(codigo)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(datos)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(datos)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        if self.path.split("?")[0] == "/salud":
            return self._responder(200, {"ok": True})
        self._responder(404, {"error": "No existe."})

    def do_POST(self):
        if self.path.split("?")[0] != "/correr":
            return self._responder(404, {"error": "No existe."})
        largo = int(self.headers.get("Content-Length") or 0)
        if largo <= 0 or largo > MAX_PEDIDO:
            return self._responder(413, {"error": "El pedido es demasiado grande (máximo 6 MB de datos)."})
        auth = self.headers.get("Authorization", "")
        uid = usuario_de(auth[7:] if auth.startswith("Bearer ") else "")
        if not uid:
            return self._responder(401, {"error": "Iniciá sesión en Matriz Contable para usar Python en la nube."})
        if not permitir_ritmo(uid):
            return self._responder(429, {"error": "Demasiados pedidos seguidos. Esperá un minuto."})
        try:
            pedido = json.loads(self.rfile.read(largo).decode("utf-8"))
            codigo = str(pedido.get("codigo", ""))
            datos = pedido.get("datos") or {}
            if not isinstance(datos, dict):
                raise ValueError
        except ValueError:
            return self._responder(400, {"error": "Pedido mal formado."})
        if not codigo.strip() or len(codigo) > MAX_CODIGO:
            return self._responder(400, {"error": "Falta el código o es demasiado largo."})
        if not _turnos.acquire(timeout=SEGUNDOS):
            return self._responder(503, {"error": "El servidor está ocupado. Probá de nuevo en un momento."})
        try:
            r = ejecutar(codigo, datos)
        finally:
            _turnos.release()
        self._responder(200, r)


def main():
    if not PROYECTO and not SIN_SESION:
        sys.stderr.write("Falta FIREBASE_PROYECTO: sin él nadie puede usar el servidor.\n")
    puerto = int(os.environ.get("PORT", "8080"))
    ThreadingHTTPServer(("0.0.0.0", puerto), Manejador).serve_forever()


if __name__ == "__main__":
    main()
