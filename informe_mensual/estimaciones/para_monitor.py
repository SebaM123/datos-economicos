"""Estimaciones propias para el Monitor (pestaña «Proyecciones» y bloque de inversión): python -m estimaciones.para_monitor  (desde informe_mensual/).

Usa los mismos modelos que el informe mensual (pib.py, inflacion.py, inversion_cbc.py), pero leyendo los datos vivos del Monitor en vez de una edición congelada, y reemplaza las proyecciones
ARIMA de «proyeccion_imacec_interanual» e «proyeccion_inflacion_interanual». Escribe además docs/monitor/data/estimaciones.json (resumen anual con bandas, backtest y catastro de la CBC).
Corre después de exportar_monitor.py en el workflow de datos.
"""

import json
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from estimaciones import inflacion as inf
from estimaciones import inversion_cbc, pib

RAIZ = Path(__file__).resolve().parents[2]
DATA = RAIZ / "docs" / "monitor" / "data"
Z80 = 1.2816


def _serie(id_: str) -> pd.Series:
    d = json.loads((DATA / "series" / f"{id_}.json").read_text(encoding="utf-8"))
    return pd.Series([v for _, v in d["datos"]], index=pd.to_datetime([f for f, _ in d["datos"]]), dtype=float)


def _r(x, n=3):
    return None if x is None or (isinstance(x, float) and np.isnan(x)) else round(float(x), n)


def _par(s: pd.Series, meses: int | None = None):
    s = s.dropna()
    return [[f.strftime("%Y-%m-%d"), _r(v, 4)] for f, v in s.items()]


def _guardar_grafico(id_: str, nombre: str, definicion: str, hist: pd.Series, proy: list[list]) -> None:
    ruta = DATA / "graficos" / f"{id_}.json"
    g = json.loads(ruta.read_text(encoding="utf-8")) if ruta.exists() else {}
    g.update({"id": id_, "nombre": nombre, "definicion": definicion, "tipo": "proyeccion", "unidad": "%", "decimales": 1, "frecuencia": "M"})
    g["series"] = [{"nombre": "Histórico", "datos": _par(hist)}]
    g["proyeccion"] = {"nombre": "Proyección propia", "datos": proy, "banda": "Banda de error (80%)"}
    ruta.write_text(json.dumps(g, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    ruta_i = DATA / "indice.json"
    ind = json.loads(ruta_i.read_text(encoding="utf-8"))
    for e in ind["graficos"]:
        if e["id"] == id_:
            e["nombre"], e["definicion"] = nombre, definicion
    for s in ind["secciones"]:
        if s["id"] == "proyecciones":
            s["intro"] = ("Estimaciones propias, no pronósticos oficiales: el IMACEC y el IPC se proyectan con modelos simples que se evalúan en tiempo real contra lo ocurrido desde 2016 (el detalle y los errores "
                          "están en el informe mensual). La banda es el error típico histórico de cada horizonte: es ancha a propósito. No se proyectan el dólar (casi un camino aleatorio) ni la TPM (la fija un comité). "
                          "Para crecimiento esperado, la otra referencia es la Encuesta de Expectativas Económicas (EEE) del Banco Central.")
    ruta_i.write_text(json.dumps(ind, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def construir() -> dict:
    I, mm, eof = _serie("imacec_indice"), _serie("ipc_mensual"), _serie("eof_inflacion_12m")
    # ---- IMACEC
    ep, bt = pib.estimar(I), pib.backtest_anual(I, 10)
    err_m = pib.errores_mensuales(I)
    rs = pib.resumen_backtest(bt)
    tray = ep["trayectoria"]
    banda_m = {f: Z80 * float(err_m.loc[h, "modelo"]) for h, f in enumerate(tray.index, start=1)}
    g_obs = _serie("imacec_interanual")
    proy_i = [[f.strftime("%Y-%m-%d"), _r(v), _r(v - banda_m[f]), _r(v + banda_m[f])] for f, v in tray.items()]
    _guardar_grafico(
        "proyeccion_imacec_interanual", "IMACEC, variación anual: dato y estimación propia",
        "Estimación propia: para cada mes futuro se estima por mínimos cuadrados cuánto crecerá el IMACEC (variación anual) en función del crecimiento de los últimos tres meses, con datos de 2013 en adelante sin la "
        "pandemia. Es una reversión parcial hacia el crecimiento típico: por eso la línea sube o baja gradualmente en vez de quedarse plana. Se probaron cobre, TPM real y otras variables y ninguna mejoró el error fuera de muestra. "
        "La banda de 80% es el error típico que tuvo el método a ese horizonte desde 2016 (±1,28 RMSE). No es un pronóstico oficial; para crecimiento esperado del PIB mira también la EEE.",
        g_obs, proy_i)
    # ---- IPC
    ei = inf.estimar(mm, eof)
    err_i = inf.errores(mm, eof)
    origen = ei["origen"]
    y_obs = _serie("ipc_interanual")
    y0 = float(y_obs[y_obs.index <= origen].iloc[-1])
    prod_n = prod_d = 1.0
    proy_inf = []
    for k, (f, m) in enumerate(ei["mensual"].items(), start=1):
        prod_n *= 1 + m / 100
        base = mm.get(f - pd.DateOffset(months=12))
        if base is None or np.isnan(base):
            break
        prod_d *= 1 + base / 100
        y = ((1 + y0 / 100) * prod_n / prod_d - 1) * 100
        b = Z80 * float(err_i.loc[k, "modelo_normal"])
        proy_inf.append([f.strftime("%Y-%m-%d"), _r(y), _r(y - b), _r(y + b)])
    _guardar_grafico(
        "proyeccion_inflacion_interanual", "Inflación anual (IPC): dato y estimación propia",
        "Estimación propia: cada mes futuro suma un factor estacional (mediana de los últimos 8 años) y un nivel de tendencia que parte en el ritmo de los últimos 6 meses y converge hacia lo que implica la "
        "expectativa de inflación a 12 meses de la Encuesta de Operadores Financieros. La variación anual se arma encadenando esos meses con los ya observados. Se probaron tipo de cambio y petróleo y no mejoraron "
        "el error. La banda de 80% usa el error típico del método a cada horizonte en períodos normales (sin marzo 2021 a septiembre 2023). No es un pronóstico oficial.",
        y_obs, proy_inf)
    # ---- resumen anual y CBC
    a0 = ep["anio_actual"]
    out = {
        "actualizado": date.today().isoformat(),
        "pib": {"anio": a0, "origen": ep["origen"].strftime("%Y-%m-%d"),
                "actual": _r(ep["crec_actual"], 2), "siguiente": _r(ep["crec_siguiente"], 2),
                "banda_actual": _r(Z80 * rs["actual"]["rmse"], 2), "banda_siguiente": _r(Z80 * rs["sig"]["rmse"], 2),
                "rmse_actual": _r(rs["actual"]["rmse"], 2), "rmse_ingenuo_actual": _r(rs["actual"]["rmse_ing"], 2),
                "rmse_siguiente": _r(rs["sig"]["rmse"], 2), "rmse_ingenuo_siguiente": _r(rs["sig"]["rmse_ing"], 2), "n": rs["actual"]["n"]},
        "inflacion": {"origen": origen.strftime("%Y-%m-%d"), "diciembre": _r(next((p[1] for p in proy_inf if p[0].endswith("-12-01")), None), 2),
                      "a_12_meses": _r(proy_inf[11][1], 2) if len(proy_inf) > 11 else None, "eof_12m": _r(ei["eof"], 2)},
    }
    cbc_ruta = RAIZ / "informe_mensual" / "datos_manuales" / "cbc.json"
    if cbc_ruta.exists():
        cbc = json.loads(cbc_ruta.read_text(encoding="utf-8"))
        nw = json.loads((DATA / "nowcast_inversion.json").read_text(encoding="utf-8"))
        ec = inversion_cbc.estimar(cbc, nw)
        d = ec["datos"].reset_index().rename(columns={"index": "anio"})
        out["cbc"] = {
            "corte": cbc["corte"], "fuente": cbc["fuente"], "url_nota": cbc.get("url_nota"),
            "inversion_estimada": {str(a): v for a, v in cbc["inversion_estimada"].items()},
            "cortes_por_anio": cbc.get("cortes_por_anio"),
            "sectores_por_anio": cbc.get("sectores_por_anio"),
            "g_cbc": {str(int(a)): _r(v, 2) for a, v in ec["g_cbc"].items()},
            "g_fbcf": {str(int(a)): _r(v, 2) for a, v in ec["datos"]["fbcf"].items()},
            "ajustes": {k: {kk: _r(vv, 3) for kk, vv in v.items()} for k, v in ec["ajustes"].items()},
            "anio_sig": ec["anio_sig"], "pred_sig": {k: _r(v, 2) for k, v in ec["pred_sig"].items()}, "pred_act": {k: _r(v, 2) for k, v in ec["pred_act"].items()},
            "central": _r(ec["central"], 2), "banda": _r(ec["banda"], 2),
        }
    (DATA / "estimaciones.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return out


if __name__ == "__main__":
    r = construir()
    print(json.dumps({k: v for k, v in r.items() if k != "cbc"}, ensure_ascii=False, indent=1))
    if "cbc" in r:
        print("CBC:", {k: r["cbc"][k] for k in ("g_cbc", "g_fbcf", "pred_sig", "pred_act", "central", "banda")})
