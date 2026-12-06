"""Decide si hay que armar la edición del informe mensual (la usa .github/workflows/informe_mensual.yml; también sirve a mano: python decidir_edicion.py [AAAA-MM]).

Corre varios días seguidos cada mes (9 al 20) y arma la edición del mes solo si:
  1. todavía no existe (docs/monitor/data/informe.json), y
  2. el IPC del mes anterior ya está en el Monitor (el INE lo publica hacia el día 8), para que el informe no salga con la inflación desactualizada.
Escribe `ejecutar` y `mes` en GITHUB_OUTPUT cuando corre en Actions.
"""

import json
import os
import sys
from datetime import date
from pathlib import Path

MONITOR = Path(__file__).resolve().parents[1] / "docs" / "monitor" / "data"


def decidir(mes: str, forzar: bool = False) -> tuple[bool, str]:
    ruta = MONITOR / "informe.json"
    if not forzar and ruta.exists() and any(e["mes"] == mes for e in json.loads(ruta.read_text(encoding="utf-8"))["ediciones"]):
        return False, f"La edición {mes} ya está publicada."
    anio, m = map(int, mes.split("-"))
    previo = f"{anio - 1}-12" if m == 1 else f"{anio}-{m - 1:02d}"
    ult = json.loads((MONITOR / "series" / "ipc_interanual.json").read_text(encoding="utf-8"))["datos"][-1][0][:7]
    if ult < previo and not forzar:
        return False, f"Aún no está el IPC de {previo} (último: {ult}); se reintenta mañana."
    return True, f"Se arma la edición {mes} (IPC al {ult})."


def main() -> None:
    mes = (sys.argv[1] if len(sys.argv) > 1 else "") or os.environ.get("MES", "") or date.today().strftime("%Y-%m")
    forzar = os.environ.get("FORZAR", "") == "true"
    ok, msg = decidir(mes, forzar)
    print(msg)
    salida = os.environ.get("GITHUB_OUTPUT")
    if salida:
        with open(salida, "a", encoding="utf-8") as f:
            f.write(f"ejecutar={'true' if ok else 'false'}\nmes={mes}\n")


if __name__ == "__main__":
    main()
