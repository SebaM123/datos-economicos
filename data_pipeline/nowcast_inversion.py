"""Nowcast de la inversión (formación bruta de capital fijo, FBCF) de Chile: estimación del trimestre en curso y del cierre del año, con su error histórico.

Qué hace
  - Objetivo: variación anual (%) de la FBCF real trimestral (Banco Central, cuentas nacionales, referencia 2018), total y por tipo: maquinaria y equipos / construcción y obras.
  - Indicador adelantado: importaciones de bienes de capital (Banco Central, balanza comercial, US$ CIF mensual). Se conocen ~6 semanas antes que la FBCF.
  - Modelos (elegidos por backtest; ver `backtest`):
        maquinaria y equipos  = a + b * variación anual de las importaciones de capital de los meses conocidos del trimestre
        FBCF total            = a + b * variación anual de las importaciones + c * variación anual de la FBCF del trimestre anterior
        construcción y obras  = repetir la variación anual del trimestre anterior (las importaciones no la explican; falta el catastro del CBC, despachos de cemento y permisos)
    Cada modelo se estima por separado según cuántos meses del trimestre se conocen (0, 1, 2 o 3), con ventana móvil de 40 trimestres y sin los trimestres de la pandemia.
  - Error: raíz del error cuadrático medio (RMSE) de un pronóstico «en tiempo real» 2013-2026 (sin 2020-2021), para cada objetivo y cada información disponible; la banda de 80% es ±1,28 RMSE.
  - Cierre del año: FBCF de los trimestres ya publicados + estimación del trimestre en curso (+ el siguiente repetido, si faltan), comparada con el año anterior.

Se guarda en docs/monitor/data/nowcast_inversion.json (pestaña «Inversión (nowcast)» del Monitor). Requiere credenciales del Banco Central, igual que fetch_bcch.py.
"""

import json
import sys
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from credenciales import obtener_cliente

SALIDA = Path(__file__).resolve().parent.parent / "docs" / "monitor" / "data" / "nowcast_inversion.json"
SERIES = {
    "k": "F068.B1.FLU.Z.0.M.N.K.Z.Z.Z.6.0.M",  # importaciones de bienes de capital, CIF, US$ millones, mensual
    "f": "F033.FKF.FLU.R.CLP.EP18.0.T",  # FBCF real, miles de millones de pesos encadenados, trimestral
    "fm": "F033.FKO.FLU.R.CLP.EP18.0.T",  # maquinaria y equipos
    "fc": "F033.FKK.FLU.R.CLP.EP18.0.T",  # construcción y otras obras
}
OBJETIVOS = {"f": "FBCF total", "fm": "Maquinaria y equipos", "fc": "Construcción y obras"}
PANDEMIA = pd.to_datetime(["2020-01-01", "2020-04-01", "2020-07-01", "2020-10-01", "2021-01-01", "2021-04-01"])
VENTANA = 40  # trimestres
Z80 = 1.2816


def cargar() -> tuple[pd.Series, pd.DataFrame]:
    t = obtener_cliente().cuadro(series=list(SERIES.values()), nombres=list(SERIES), desde="2003-01-01", hasta=date.today().isoformat())
    k = t["k"].dropna()
    q = t[["f", "fm", "fc"]].dropna()
    if k.empty or q.empty:
        raise RuntimeError("El Banco Central no devolvió las series de inversión")
    return k, q


def yoy_parcial(k: pd.Series, q0: pd.Timestamp, meses: int) -> float | None:
    """Variación anual (%) del acumulado de los primeros `meses` meses del trimestre que parte en q0 contra el mismo tramo del año anterior."""
    m = pd.date_range(q0, periods=meses, freq="MS")
    m0 = m - pd.DateOffset(years=1)
    if m[-1] not in k.index or any(x not in k.index for x in m0):
        return None
    return float((k.loc[m].sum() / k.loc[m0].sum() - 1) * 100)


def dataset(k: pd.Series, yoy: pd.DataFrame, objetivo: str, meses: int) -> pd.DataFrame:
    """Una fila por trimestre: y = variación anual del objetivo, x = importaciones (con `meses` meses conocidos), ar = variación anual del trimestre anterior."""
    filas = {q0: {"y": yoy[objetivo].get(q0), "x": yoy_parcial(k, q0, meses) if meses else None, "ar": yoy[objetivo].shift(1).get(q0)} for q0 in yoy.index}
    return pd.DataFrame(filas).T.astype(float)


def _ajustar(d: pd.DataFrame, i: int, cols: list[str]) -> tuple[float, np.ndarray]:
    tr = d.iloc[max(0, i - VENTANA):i].dropna(subset=["y", *cols])
    tr = tr[~tr.index.isin(PANDEMIA)]
    X = np.c_[np.ones(len(tr)), tr[cols].values]
    b = np.linalg.lstsq(X, tr["y"].values, rcond=None)[0]
    return b


MODELOS = {  # objetivo -> {meses conocidos: columnas}
    "fm": {0: ["ar"], 1: ["x"], 2: ["x"], 3: ["x"]},
    "f": {0: ["ar"], 1: ["x", "ar"], 2: ["x", "ar"], 3: ["x", "ar"]},
    "fc": {0: None, 1: None, 2: None, 3: None},  # repetir el trimestre anterior
}


def _predecir(d: pd.DataFrame, i: int, objetivo: str, meses: int) -> float | None:
    cols = MODELOS[objetivo][meses]
    fila = d.iloc[i]
    if cols is None:
        return None if np.isnan(fila["ar"]) else float(fila["ar"])
    if fila[cols].isna().any():
        return None
    b = _ajustar(d, i, cols)
    return float(b[0] + fila[cols].values @ b[1:])


def backtest(k: pd.Series, yoy: pd.DataFrame) -> dict:
    """Error de un pronóstico en tiempo real (la ventana de estimación solo usa trimestres anteriores) entre 2013 y hoy, sin los trimestres de la pandemia."""
    tabla, errores = {}, {}
    for obj in OBJETIVOS:
        tabla[obj], errores[obj] = {}, {}
        for meses in (0, 1, 2, 3):
            d = dataset(k, yoy, obj, meses)
            e, n, fechas = [], [], []
            for i in range(30, len(d)):
                q0 = d.index[i]
                if q0 < pd.Timestamp("2013-01-01") or q0 in PANDEMIA or np.isnan(d["y"].iloc[i]):
                    continue
                p = _predecir(d, i, obj, meses)
                if p is None or np.isnan(d["ar"].iloc[i]):
                    continue
                e.append(d["y"].iloc[i] - p)
                n.append(d["y"].iloc[i] - d["ar"].iloc[i])
                fechas.append(q0.strftime("%Y-%m-%d"))
            tabla[obj][meses] = {"rmse": float(np.sqrt(np.mean(np.square(e)))), "rmse_ingenuo": float(np.sqrt(np.mean(np.square(n)))), "n": len(e)}
            errores[obj][meses] = [[f, round(float(x), 2)] for f, x in zip(fechas, e)]
    return {"tabla": tabla, "errores": errores}


def main() -> None:
    k, q = cargar()
    yoy = q.pct_change(4) * 100
    ultimo_q = q.index[-1]
    actual = ultimo_q + pd.DateOffset(months=3)  # trimestre en curso (aún sin FBCF publicada)
    meses = int(sum(1 for m in pd.date_range(actual, periods=3, freq="MS") if m in k.index))
    bt = backtest(k, yoy)

    nowcast = {"trimestre": actual.strftime("%Y-%m-%d"), "meses_conocidos": meses, "ultimo_publicado": ultimo_q.strftime("%Y-%m-%d"), "objetivos": {}}
    q_ext = pd.concat([yoy, pd.DataFrame(index=[actual], columns=yoy.columns, dtype=float)])
    for obj, nombre in OBJETIVOS.items():
        d = dataset(k, q_ext, obj, meses)
        i = len(d) - 1
        p = _predecir(d, i, obj, meses)
        rmse = bt["tabla"][obj][meses]["rmse"]
        nowcast["objetivos"][obj] = {"nombre": nombre, "central": round(p, 2), "p10": round(p - Z80 * rmse, 2), "p90": round(p + Z80 * rmse, 2), "rmse": round(rmse, 2),
                                     "modelo": "importaciones + FBCF anterior" if obj == "f" and meses else "importaciones" if obj == "fm" and meses else "repetir el trimestre anterior" if obj == "fc" else "FBCF anterior"}

    # cierre del año: trimestres publicados del año del trimestre en curso + estimación del trimestre en curso (+ siguientes repetidos)
    anio = actual.year
    cierre = {}
    for obj in ("f", "fm", "fc"):
        niv_prev = q[obj][q.index.year == anio - 1]
        pub = q[obj][q.index.year == anio]
        if len(niv_prev) < 4:
            continue
        central = nowcast["objetivos"][obj]["central"]
        niveles = list(pub.values)
        trimestres = [actual + pd.DateOffset(months=3 * j) for j in range(0, 4 - len(pub))]
        for j, t0 in enumerate(trimestres):  # el trimestre en curso con el nowcast; los siguientes (si hay) con la misma variación anual
            base = float(q[obj].get(t0 - pd.DateOffset(years=1)))
            niveles.append(base * (1 + central / 100))
        crec = (sum(niveles) / float(niv_prev.sum()) - 1) * 100
        peso = float(sum(q[obj].get(t0 - pd.DateOffset(years=1)) for t0 in trimestres) / niv_prev.sum())  # parte del año que es estimación
        err = peso * nowcast["objetivos"][obj]["rmse"]
        cierre[obj] = {"central": round(crec, 2), "p10": round(crec - Z80 * err, 2), "p90": round(crec + Z80 * err, 2), "trimestres_publicados": len(pub), "peso_estimado": round(peso, 3)}

    consenso = {}  # Encuesta de Expectativas Económicas (mediana): variación anual esperada de la FBCF del año, última encuesta
    for a in (anio, anio + 1):
        try:
            s = obtener_cliente().cuadro(series=[f"F089.FBKF.V12.{a}.M"], nombres=["v"], desde=f"{a - 2}-01-01", hasta=date.today().isoformat())["v"].dropna()
            consenso[str(a)] = {"valor": round(float(s.iloc[-1]), 2), "mes": s.index[-1].strftime("%Y-%m-%d")}
        except Exception:
            pass
    ki = pd.DataFrame({"v": k, "yoy": k.pct_change(12) * 100})
    kq = k.resample("QS").sum(min_count=3).pct_change(4) * 100
    salida = {
        "descargado": date.today().isoformat(), "fuente": "Banco Central de Chile (cuentas nacionales trimestrales e importaciones mensuales de bienes de capital); cálculo propio",
        "ultimo_mes_importaciones": k.index[-1].strftime("%Y-%m-%d"), "nowcast": nowcast, "consenso_eee": consenso, "cierre_anio": {"anio": int(anio), **cierre},
        "historia": {n: [[t.strftime("%Y-%m-%d"), None if pd.isna(v) else round(float(v), 2)] for t, v in yoy[n].items() if t >= pd.Timestamp("2013-01-01")] for n in OBJETIVOS},
        "niveles": {n: [[t.strftime("%Y-%m-%d"), round(float(v), 1)] for t, v in q[n].items() if t >= pd.Timestamp("2018-01-01")] for n in OBJETIVOS},
        "importaciones_mensuales": [[t.strftime("%Y-%m-%d"), round(float(r.v), 1), None if pd.isna(r.yoy) else round(float(r.yoy), 1)] for t, r in ki.loc["2019-01-01":].iterrows()],
        "importaciones_trimestrales": [[t.strftime("%Y-%m-%d"), None if pd.isna(v) else round(float(v), 2)] for t, v in kq.items() if t >= pd.Timestamp("2013-01-01")],
        "backtest": {"tabla": {o: {str(m): {kk: round(vv, 2) if isinstance(vv, float) else vv for kk, vv in r.items()} for m, r in por.items()} for o, por in bt["tabla"].items()},
                     "errores": {o: {str(m): e for m, e in por.items()} for o, por in bt["errores"].items()}},
        "supuestos": {"ventana_trimestres": VENTANA, "pandemia_excluida": [t.strftime("%Y-%m-%d") for t in PANDEMIA], "banda": "80% (± 1,28 RMSE)"},
    }
    SALIDA.write_text(json.dumps(salida, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    n = nowcast
    print(f"Nowcast inversión: trimestre {actual.date()} con {meses} mes(es) de importaciones; FBCF {n['objetivos']['f']['central']}% "
          f"[{n['objetivos']['f']['p10']}, {n['objetivos']['f']['p90']}]; cierre {anio}: {cierre.get('f', {}).get('central')}%; guardado en {SALIDA}")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:  # no debe tumbar el resto del pipeline: la pestaña sigue con el archivo anterior
        print(f"Nowcast inversión: no se pudo actualizar ({type(error).__name__}: {error})")
        sys.exit(1)
