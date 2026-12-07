"""IPC por división de la canasta: ponderaciones, índices, variaciones e incidencias (de dónde viene el número final del IPC).

Fuente: Banco Central de Chile (BDE), cuadros IPC_DIV_2023 (índices por división, base promedio 2023=100) e IPC_PON_DIV_2023 (ponderadores), que replican las tablas del INE.
La canasta (base anual 2023) sale de la Encuesta de Presupuestos Familiares y el INE la renueva cada cinco años; los ponderadores son fijos entre renovaciones.

Incidencia de una división en la variación mensual del IPC = ponderador × (variación del índice de la división en puntos) / (100 × índice general del mes anterior), en puntos porcentuales. Las incidencias
suman la variación mensual del índice general. El índice general se reconstruye como el promedio ponderado de los índices de las divisiones y se verifica contra el IPC mensual publicado.

Salida: docs/monitor/data/ipc_canasta.json. Requiere credenciales del Banco Central, igual que fetch_bcch.py.
"""

import json
from datetime import date
from pathlib import Path

import pandas as pd

from credenciales import obtener_cliente

SALIDA = Path(__file__).resolve().parent.parent / "docs" / "monitor" / "data" / "ipc_canasta.json"
SERIE_IPC_MENSUAL = Path(__file__).resolve().parent.parent / "docs" / "monitor" / "data" / "series" / "ipc_mensual.json"
DIVISIONES = {  # código BDE: (nombre, nombre corto)
    10000: "Alimentos y bebidas no alcohólicas",
    20000: "Bebidas alcohólicas y tabaco",
    30000: "Vestuario y calzado",
    40000: "Vivienda y servicios básicos",
    50000: "Equipamiento y mantención del hogar",
    60000: "Salud",
    70000: "Transporte",
    80000: "Información y comunicación",
    90000: "Recreación, deportes y cultura",
    100000: "Educación",
    110000: "Restaurantes y alojamiento",
    120000: "Seguros y servicios financieros",
    130000: "Bienes y servicios diversos",
}
INICIO = "2023-01-01"


def descargar() -> tuple[pd.DataFrame, pd.Series]:
    s = obtener_cliente()
    cod = list(DIVISIONES)
    hasta = date.today().strftime("%Y-%m-%d")
    idx = s.cuadro(series=[f"F074.IPC.IND.DIV{c}.2023.C.M" for c in cod], nombres=[str(c) for c in cod], desde=INICIO, hasta=hasta).dropna(how="all")
    pon = s.cuadro(series=[f"F074.IPC.PON.DIV{c}.2023.C.M" for c in cod], nombres=[str(c) for c in cod], desde=INICIO, hasta=hasta).dropna(how="all")
    idx.index, pon.index = pd.to_datetime(idx.index), pd.to_datetime(pon.index)
    idx.columns, pon.columns = [int(c) for c in idx.columns], [int(c) for c in pon.columns]
    return idx, pon.iloc[0]


def calcular(idx: pd.DataFrame, w: pd.Series) -> dict:
    w = w[idx.columns]
    general = (idx * w).sum(axis=1) / w.sum()
    var_m = general.pct_change() * 100
    var_12 = general.pct_change(12) * 100
    inc = idx.diff().mul(w, axis=1).div(w.sum() * general.shift(1), axis=0) * 100
    # incidencia en la variación a 12 meses: (peso × variación de 12 meses del índice) / (100 × índice general de hace 12 meses)
    inc12 = idx.diff(12).mul(w, axis=1).div(w.sum() * general.shift(12), axis=0) * 100
    meses = []
    for f in idx.index:
        fila = {"mes": f.strftime("%Y-%m-%d"), "general": {"indice": round(float(general[f]), 3), "var_m": None if pd.isna(var_m[f]) else round(float(var_m[f]), 3),
                                                       "var_12m": None if pd.isna(var_12[f]) else round(float(var_12[f]), 3)}, "divisiones": {}}
        for c in idx.columns:
            ant, ant12 = idx[c].shift(1)[f], idx[c].shift(12)[f]
            fila["divisiones"][str(c)] = {
                "indice": round(float(idx.at[f, c]), 3),
                "var_m": None if pd.isna(ant) else round((idx.at[f, c] / ant - 1) * 100, 3),
                "var_12m": None if pd.isna(ant12) else round((idx.at[f, c] / ant12 - 1) * 100, 3),
                "inc_m": None if pd.isna(inc.at[f, c]) else round(float(inc.at[f, c]), 4),
                "inc_12m": None if pd.isna(inc12.at[f, c]) else round(float(inc12.at[f, c]), 4),
            }
        meses.append(fila)
    return {"general": general, "meses": meses}


def verificar(general: pd.Series) -> float | None:
    """Máxima diferencia (pp) entre la variación mensual reconstruida y el IPC mensual publicado, últimos 24 meses."""
    if not SERIE_IPC_MENSUAL.exists():
        return None
    d = json.loads(SERIE_IPC_MENSUAL.read_text(encoding="utf-8"))["datos"]
    pub = pd.Series({pd.Timestamp(f): v for f, v in d})
    mio = general.pct_change() * 100
    comun = pub.index.intersection(mio.dropna().index)[-24:]
    return float((pub[comun] - mio[comun]).abs().max()) if len(comun) else None


def main() -> None:
    idx, w = descargar()
    r = calcular(idx, w)
    dif = verificar(r["general"])
    if dif is not None and dif > 0.15:
        raise RuntimeError(f"El IPC reconstruido difiere {dif:.2f} pp del publicado: no se publica la canasta")
    salida = {
        "descargado": date.today().isoformat(),
        "fuente": "Banco Central de Chile (BDE), réplica de las tablas del INE: IPC por divisiones, base anual 2023=100",
        "base": "2023=100",
        "canasta": "Encuesta de Presupuestos Familiares 2021-2022 (el INE la renueva cada cinco años)",
        "diferencia_max_pp": None if dif is None else round(dif, 3),
        "divisiones": [{"id": str(c), "nombre": DIVISIONES[c], "peso": round(float(w[c]), 4)} for c in idx.columns],
        "meses": r["meses"],
    }
    SALIDA.write_text(json.dumps(salida, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    ult = r["meses"][-1]
    print(f"IPC canasta: {len(r['meses'])} meses hasta {ult['mes'][:7]}; variación mensual reconstruida {ult['general']['var_m']}%; diferencia máx. con el IPC publicado: {dif}")


if __name__ == "__main__":
    main()
