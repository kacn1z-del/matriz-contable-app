"""Corre un pedazo de código Python de la hoja y devuelve el resultado en JSON.

Lo lanza servidor.py en un proceso aparte, con límites de tiempo y memoria y una
carpeta temporal vacía. Lee de la entrada estándar {"codigo": "...", "datos": {"A1:B3": [[...]]}}
y escribe en la salida estándar una sola línea JSON con:
  resultado (lo que da la última línea, como en la hoja), salida (lo que imprime print),
  figuras (gráficos de matplotlib en PNG base64) y error (texto, si falló).
"""
import ast
import base64
import contextlib
import io
import json
import math
import os
import sys
import traceback

os.environ.setdefault("MPLBACKEND", "Agg")


def a_celdas(v, profundidad=0):
    """Convierte lo que devuelve Python en algo que la hoja entiende (números, texto, listas)."""
    if profundidad > 3:
        return str(v)
    t = type(v).__name__
    if v is None or isinstance(v, (bool, str)):
        return v
    if isinstance(v, (int, float)):
        return v if not (isinstance(v, float) and (math.isnan(v) or math.isinf(v))) else None
    if t == "DataFrame":
        filas = [[str(c) for c in v.columns]]
        for f in v.itertuples(index=False):
            filas.append([a_celdas(x, profundidad + 1) for x in f])
        return filas
    if t in ("Series", "Index", "ndarray"):
        return [a_celdas(x, profundidad + 1) for x in v.tolist()]
    if hasattr(v, "item") and callable(v.item):  # números de numpy
        try:
            return a_celdas(v.item(), profundidad + 1)
        except Exception:
            pass
    if isinstance(v, dict):
        return [[str(k), a_celdas(x, profundidad + 1)] for k, x in v.items()]
    if isinstance(v, (list, tuple, set, range)):
        return [a_celdas(x, profundidad + 1) for x in v]
    if hasattr(v, "isoformat"):
        return v.isoformat()
    return str(v)


def figuras():
    if "matplotlib.pyplot" not in sys.modules:
        return []
    import matplotlib.pyplot as plt
    out = []
    for n in plt.get_fignums()[:10]:
        b = io.BytesIO()
        plt.figure(n).savefig(b, format="png", dpi=110, bbox_inches="tight")
        out.append(base64.b64encode(b.getvalue()).decode())
    plt.close("all")
    return out


def correr(codigo, datos):
    def xl(ref):
        v = datos.get(str(ref).strip())
        if v is None:
            raise KeyError("El rango " + str(ref) + " no se mandó desde la hoja. Escribilo tal cual dentro de xl(\"...\").")
        if len(v) == 1 and len(v[0]) == 1:
            return v[0][0]
        return v

    espacio = {"__name__": "__main__", "xl": xl}
    salida = io.StringIO()
    resultado = None
    with contextlib.redirect_stdout(salida), contextlib.redirect_stderr(salida):
        arbol = ast.parse(codigo, "<hoja>", "exec")
        ultima = None
        if arbol.body and isinstance(arbol.body[-1], ast.Expr):
            ultima = ast.Expression(arbol.body.pop().value)
        exec(compile(arbol, "<hoja>", "exec"), espacio)
        if ultima is not None:
            resultado = eval(compile(ultima, "<hoja>", "eval"), espacio)
    return {"resultado": a_celdas(resultado), "salida": salida.getvalue()[-20000:], "figuras": figuras()}


def main():
    pedido = json.loads(sys.stdin.read() or "{}")
    real = sys.stdout
    sys.stdout = io.StringIO()  # nada del código se cuela en la respuesta
    try:
        r = correr(str(pedido.get("codigo", "")), pedido.get("datos") or {})
    except BaseException as e:  # noqa: BLE001 - se informa cualquier error del código
        lineas = traceback.format_exception_only(type(e), e)
        r = {"error": "".join(lineas).strip()[-2000:]}
    real.write(json.dumps(r, ensure_ascii=False, allow_nan=False, default=str))
    real.flush()


if __name__ == "__main__":
    main()
