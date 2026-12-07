"""Cuentas nacionales trimestrales por componente del gasto (Banco Central de Chile, volumen encadenado referencia 2018).

Se bajan de la base de datos estadísticos del Banco Central al congelar la edición (necesita BCCH_USER y BCCH_PASSWORD en el .env o en el entorno) y se guardan en
datos/AAAA-MM/cuentas.json.gz. Las secciones y los modelos solo leen el archivo congelado.
"""

import os
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
SERIES = {  # id: (código, nombre)
    "pib": ("F032.PIB.FLU.R.CLP.EP18.Z.Z.0.T", "PIB"),
    "consumo_privado": ("F033.CPR.FLU.R.CLP.EP18.0.T", "Consumo privado"),
    "consumo_gobierno": ("F033.COG.FLU.R.CLP.EP18.0.T", "Consumo del gobierno"),
    "exportaciones": ("F033.XBS.FLU.R.CLP.EP18.0.T", "Exportaciones de bienes y servicios"),
    "importaciones": ("F033.IBS.FLU.R.CLP.EP18.0.T", "Importaciones de bienes y servicios"),
    "fbcf": ("F033.FKF.FLU.R.CLP.EP18.0.T", "Formación bruta de capital fijo"),
}


def _credenciales() -> tuple[str | None, str | None]:
    u, p = os.environ.get("BCCH_USER"), os.environ.get("BCCH_PASSWORD")
    env = RAIZ / ".env"
    if (not u or not p) and env.exists():
        for linea in env.read_text(encoding="utf-8").splitlines():
            for k in ("BCCH_USER", "BCCH_PASSWORD"):
                if linea.startswith(k + "="):
                    v = linea.split("=", 1)[1].strip().strip("'\"")
                    if k == "BCCH_USER":
                        u = u or v
                    else:
                        p = p or v
    return u, p


def bajar() -> dict:
    u, p = _credenciales()
    if not u or not p:
        print("  cuentas: faltan BCCH_USER / BCCH_PASSWORD; se omiten las cuentas nacionales")
        return {}
    try:
        import bcchapi
        t = bcchapi.Siete(u, p).cuadro(series=[c for c, _ in SERIES.values()], nombres=list(SERIES), desde="1996-01-01", hasta=date.today().isoformat())
    except Exception as e:
        print(f"  cuentas: no se pudieron bajar ({type(e).__name__}: {e})")
        return {}
    return {k: {"nombre": SERIES[k][1], "fuente": "Banco Central de Chile (cuentas nacionales, volumen encadenado, referencia 2018)", "datos": [[f.date().isoformat(), round(float(v), 3)] for f, v in t[k].dropna().items()]} for k in SERIES}
