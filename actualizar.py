"""Actualiza TODO con la última información disponible, con un solo comando.

    python actualizar.py                 (o doble clic en actualizar.command)
    python actualizar.py --sin-informe   (solo datos y Monitor)
    python actualizar.py --forzar-informe (rehace el informe del mes aunque ya exista)

Qué hace:
  1. Dispara en GitHub el workflow "Actualizar datos" (el mismo que corre solo cada día): baja los datos nuevos
     del Banco Central / INE / FRED / Banco Mundial, archiva las revisiones en data/revisiones.csv, regenera el
     dashboard y el Monitor y los publica.
  2. Revisa que lo que debía salir hoy haya entrado de verdad (publicaciones del calendario de las últimas 48 h y
     que el IPC mensual y el interanual lleguen juntos: el Banco Central a veces publica uno antes que el otro).
     Si falta algo, espera unos minutos y reintenta (hasta 5 veces), así no hay que volver a correrlo a mano.
  3. Dispara el workflow "Informe mensual": solo arma una edición nueva si el IPC del mes anterior ya está en el
     Monitor y esa edición no existe; si no corresponde, termina en segundos sin hacer nada.
  4. Trae el resultado a esta copia local (git pull) y muestra un resumen: últimas fechas de las series
     principales, qué valores pasados cambiaron (revisiones) y la última edición del informe.

Los valores anteriores nunca se pierden: cada vez que una fuente revisa una cifra, el valor viejo queda
en data/revisiones.csv junto con la fecha en que se detectó el cambio.

Requiere la CLI de GitHub (`gh`) instalada y con sesión iniciada (`gh auth login`).
"""

import argparse
import json
import shutil
import subprocess
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pandas as pd

RAIZ = Path(__file__).resolve().parent
HISTORICO = RAIZ / "data" / "historico.csv"
REVISIONES = RAIZ / "data" / "revisiones.csv"
WORKFLOW = "Actualizar datos"
WORKFLOW_INFORME = "Informe mensual"
MAX_INTENTOS = 5
ESPERA_REINTENTO_S = 4 * 60
URL_STREAMLIT = "https://datos-economicos-chile.streamlit.app"
URL_HTML = "https://sebam123.github.io/datos-economicos/monitor/"  # el Monitor: el HTML que reúne todo
ESPERA_MAXIMA_S = 15 * 60
SONDEO_S = 10

# (serie, etiqueta, unidad) -- lo que se muestra en el resumen final
SERIES_RESUMEN = [
    ("ipc_v12", "IPC (var. interanual)", "%"),
    ("imacec", "IMACEC (índice)", ""),
    ("desempleo", "Desempleo", "%"),
    ("tpm", "TPM", "%"),
    ("tipo_cambio", "Tipo de cambio (CLP/USD)", ""),
]


def ejecutar(comando: list[str], **kwargs) -> subprocess.CompletedProcess:
    return subprocess.run(comando, cwd=RAIZ, capture_output=True, text=True, **kwargs)


def salir(mensaje: str) -> None:
    print(f"\n✗ {mensaje}")
    sys.exit(1)


def verificar_gh() -> None:
    if shutil.which("gh") is None:
        salir("No encuentro la CLI de GitHub (`gh`). Instálala con `brew install gh` y corre `gh auth login`.")
    if ejecutar(["gh", "auth", "status"]).returncode != 0:
        salir("`gh` no tiene sesión iniciada. Corre `gh auth login` y vuelve a intentar.")


def revisiones_actuales() -> set[tuple]:
    if not REVISIONES.exists():
        return set()
    r = pd.read_csv(REVISIONES)
    return set(zip(r["serie"], r["fecha"], r["valor_anterior"].round(9), r["valor_nuevo"].round(9)))


def disparar_workflow(workflow: str = WORKFLOW, campos: list[str] | None = None) -> int:
    """Dispara el workflow y devuelve el id de la corrida recién creada."""
    desde = datetime.now(timezone.utc) - timedelta(seconds=5)
    r = ejecutar(["gh", "workflow", "run", workflow, "--ref", "main"] + [x for c in (campos or []) for x in ("-f", c)])
    if r.returncode != 0:
        salir(f"No pude disparar el workflow:\n{r.stderr.strip()}")
    print(f"✓ Workflow «{workflow}» disparado en GitHub.")

    for _ in range(30):
        time.sleep(3)
        r = ejecutar(
            ["gh", "run", "list", "--workflow", workflow, "--event", "workflow_dispatch", "--limit", "5",
             "--json", "databaseId,createdAt"]
        )
        if r.returncode != 0:
            continue
        for corrida in json.loads(r.stdout):
            creada = datetime.fromisoformat(corrida["createdAt"].replace("Z", "+00:00"))
            if creada >= desde:
                return corrida["databaseId"]
    salir("El workflow se disparó pero no encuentro la corrida. Revisa la pestaña Actions del repositorio.")


def esperar(id_corrida: int) -> dict:
    inicio = time.time()
    while time.time() - inicio < ESPERA_MAXIMA_S:
        r = ejecutar(["gh", "run", "view", str(id_corrida), "--json", "status,conclusion,url"])
        if r.returncode == 0:
            estado = json.loads(r.stdout)
            minutos, segundos = divmod(int(time.time() - inicio), 60)
            print(f"\r  esperando... {estado['status']:<12} ({minutos}:{segundos:02d})", end="", flush=True)
            if estado["status"] == "completed":
                print()
                return estado
        time.sleep(SONDEO_S)
    salir(f"Pasaron {ESPERA_MAXIMA_S // 60} minutos y el workflow sigue corriendo. Revisa la pestaña Actions.")


def mostrar_fallo(id_corrida: int) -> None:
    r = ejecutar(["gh", "run", "view", str(id_corrida), "--log-failed"])
    cola = "\n".join(r.stdout.strip().splitlines()[-25:])
    print(f"\nÚltimas líneas del log que falló:\n{cola}")


def traer_cambios() -> None:
    r = ejecutar(["git", "pull", "--rebase", "--autostash", "origin", "main"])
    if r.returncode != 0:
        salir(
            "El workflow terminó bien, pero no pude traer los cambios a esta copia (probablemente hay cambios "
            f"locales en conflicto):\n{r.stderr.strip()}"
        )
    print("✓ Copia local actualizada.")


def pendientes() -> list[str]:
    """Qué debería estar cargado y todavía no lo está (publicaciones del calendario de las últimas 48 h e IPC incompleto)."""
    faltan: list[str] = []
    historico = pd.read_csv(HISTORICO, parse_dates=["fecha"])
    try:
        sys.path.insert(0, str(RAIZ / "app"))
        from calendario import publicaciones_pendientes_de_carga
        for e in publicaciones_pendientes_de_carga(historico):
            faltan.append(f"{e['indicador']} ({e['fecha']:%d-%m-%Y})")
    except Exception as err:  # el calendario es una ayuda: si falla, no se bloquea la actualización
        print(f"  (no pude consultar el calendario: {type(err).__name__})")
    ult = lambda serie: historico.loc[historico["serie"] == serie, "fecha"].max()  # noqa: E731
    if ult("ipc_variacion_mensual") > ult("ipc_v12"):
        faltan.append(f"IPC interanual de {ult('ipc_variacion_mensual'):%m-%Y} (ya salió el mensual, falta el interanual)")
    return faltan


def resumen_informe() -> None:
    try:
        ed = json.loads((RAIZ / "docs" / "monitor" / "data" / "informe.json").read_text(encoding="utf-8"))["ediciones"][0]
        print(f"\nInforme mensual: última edición {ed['nombre']} ({len(ed['paginas'])} láminas, datos al {ed['datos_al']}).")
    except Exception:
        pass


def resumen(antes: set[tuple]) -> None:
    historico = pd.read_csv(HISTORICO, parse_dates=["fecha"])
    print("\nÚltimos datos:")
    for serie, etiqueta, unidad in SERIES_RESUMEN:
        datos = historico[historico["serie"] == serie].sort_values("fecha")
        if datos.empty:
            continue
        ultimo = datos.iloc[-1]
        print(f"  {etiqueta:<28} {ultimo['valor']:>10,.2f}{unidad}   ({ultimo['fecha']:%d-%m-%Y})")

    nuevas = revisiones_actuales() - antes
    if not nuevas:
        print("\nRevisiones: ningún período anterior cambió en esta corrida.")
        return
    print(f"\nRevisiones: {len(nuevas)} valores anteriores cambiaron (el valor viejo quedó archivado en data/revisiones.csv):")
    por_serie: dict[str, int] = {}
    for serie, *_ in nuevas:
        por_serie[serie] = por_serie.get(serie, 0) + 1
    for serie, n in sorted(por_serie.items(), key=lambda kv: -kv[1])[:10]:
        print(f"  {serie:<32} {n} períodos")


def correr_workflow(workflow: str, campos: list[str] | None = None) -> None:
    id_corrida = disparar_workflow(workflow, campos)
    estado = esperar(id_corrida)
    if estado["conclusion"] != "success":
        mostrar_fallo(id_corrida)
        salir(f"El workflow «{workflow}» terminó con estado «{estado['conclusion']}». Detalle: {estado['url']}")
    print(f"✓ «{workflow}» terminó con éxito ({estado['url']}).")
    traer_cambios()


def main() -> None:
    ap = argparse.ArgumentParser(description="Actualiza datos, Monitor e informe mensual con la última información.")
    ap.add_argument("--sin-informe", action="store_true", help="no correr el informe mensual")
    ap.add_argument("--forzar-informe", action="store_true", help="rehacer el informe del mes aunque ya exista")
    args = ap.parse_args()

    verificar_gh()
    antes = revisiones_actuales()
    for intento in range(1, MAX_INTENTOS + 1):
        correr_workflow(WORKFLOW)
        faltan = pendientes()
        if not faltan:
            break
        print("\nTodavía falta por cargar: " + "; ".join(faltan))
        if intento == MAX_INTENTOS:
            print("Se agotaron los reintentos: la fuente aún no publica esos datos. Vuelve a correr este comando más tarde.")
            break
        print(f"Reintento {intento + 1}/{MAX_INTENTOS} en {ESPERA_REINTENTO_S // 60} minutos...")
        time.sleep(ESPERA_REINTENTO_S)
    if not args.sin_informe:
        correr_workflow(WORKFLOW_INFORME, ["forzar=true"] if args.forzar_informe else None)
    resumen(antes)
    resumen_informe()
    print(f"\nListo. Monitor (todo en un solo lugar):\n  {URL_HTML}\n  (versión Streamlit antigua: {URL_STREAMLIT})")
    print("(GitHub Pages y Streamlit pueden tardar uno o dos minutos en reflejar el cambio.)")


if __name__ == "__main__":
    main()
