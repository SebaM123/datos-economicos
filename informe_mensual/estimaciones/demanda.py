"""Estimación propia de consumo privado, consumo del gobierno, exportaciones e importaciones (volumen, variación anual) por trimestre y por año.

Método: cada componente se mide como diferencia (en puntos) respecto del crecimiento del PIB en el mismo trimestre. Esa diferencia vuelve parcialmente a su promedio histórico:
para cada horizonte h (1 a 5 trimestres) se estima por mínimos cuadrados la diferencia en t+h en función de su promedio de los dos últimos trimestres publicados (datos desde 1996,
sin la pandemia). A esa diferencia se le suma el crecimiento del PIB que proyecta nuestro modelo del IMACEC, de modo que los componentes cuadran con la estimación de PIB del informe.
Se probó también proyectar cada componente solo con su propia historia, y con el IMACEC o la masa salarial como predictores adicionales: ninguna alternativa mejoró de forma clara el
error, así que se usa un solo método para los cuatro componentes (no se eligió uno distinto por componente).

Evaluación: cada año desde 2016 se reestima con datos hasta el tercer trimestre y se mide el error del crecimiento anual del año en curso y del siguiente. La regla de comparación es
«repetir el crecimiento del último trimestre». Son pocos años (7 y 5), por eso las bandas son orientativas. Los niveles son series encadenadas, de modo que el crecimiento anual se calcula
como la suma de los cuatro trimestres contra la del año anterior (aproximación al dato oficial).
"""

import numpy as np
import pandas as pd

from estimaciones import pib as pib_

NOMBRES = {"consumo_privado": "Consumo privado", "consumo_gobierno": "Consumo del gobierno", "exportaciones": "Exportaciones", "importaciones": "Importaciones"}
H = 5
MIN_OBS = 20
INICIO_BACKTEST = 2016
PANDEMIA = pd.to_datetime(["2020-01-01", "2020-04-01", "2020-07-01", "2020-10-01", "2021-01-01", "2021-04-01"])


def _yoy(cn: pd.DataFrame) -> pd.DataFrame:
    return (cn / cn.shift(4) - 1) * 100


def pib_trimestral(imacec: pd.Series, origen_mes: pd.Timestamp) -> dict:
    """Crecimiento anual del PIB por trimestre (promedio de los tres meses del IMACEC, observado + estimado) con origen en `origen_mes`; solo trimestres completos."""
    I = pib_.estimar(imacec, origen_mes)["niveles"]
    g = (I / I.shift(12) - 1) * 100
    c = g.resample("QS").agg(["mean", "count"])
    return {d: float(v["mean"]) for d, v in c.iterrows() if v["count"] == 3}


def anual(niveles: pd.Series, anio: int) -> float:
    a, b = niveles[niveles.index.year == anio], niveles[niveles.index.year == anio - 1]
    return float((a.sum() / b.sum() - 1) * 100) if len(a) == 4 and len(b) == 4 else np.nan


def _diferencia(cn: pd.DataFrame, comp: str) -> tuple[pd.Series, pd.Series]:
    y = _yoy(cn)
    s = y[comp] - y["pib"]
    return s, (s + s.shift(1)) / 2


def proyectar(cn: pd.DataFrame, comp: str, ultimo_q: pd.Timestamp, pib_q: dict) -> pd.Series:
    """Niveles observados hasta `ultimo_q` más H trimestres proyectados. `pib_q`: crecimiento anual del PIB por trimestre (de `pib_trimestral`)."""
    cn = cn[cn.index <= ultimo_q]
    s, f = _diferencia(cn, comp)
    niv = cn[comp].copy()
    for h in range(1, H + 1):
        destino = ultimo_q + pd.DateOffset(months=3 * h)
        x, y = [], []
        for t0 in s.index:
            d = t0 + pd.DateOffset(months=3 * h)
            if t0 in PANDEMIA or d not in s.index or d in PANDEMIA or d > ultimo_q or np.isnan(f[t0]) or np.isnan(s[d]):
                continue
            x.append(f[t0]); y.append(s[d])
        if len(x) < MIN_OBS or destino not in pib_q:
            return pd.Series(dtype=float)
        b = np.polyfit(x, y, 1)
        g = b[1] + b[0] * f[ultimo_q] + pib_q[destino]
        niv[destino] = niv[destino - pd.DateOffset(years=1)] * (1 + g / 100)
    return niv.sort_index()


def _pib_q_en(imacec: pd.Series, ultimo_q: pd.Timestamp) -> dict:
    return pib_trimestral(imacec, ultimo_q + pd.DateOffset(months=3))  # el IMACEC del mes siguiente al cierre del trimestre ya está publicado


def estimar(cn: pd.DataFrame, imacec: pd.Series) -> dict:
    """Trayectoria trimestral y crecimiento anual del año en curso y del siguiente para cada componente, con datos hasta el último trimestre publicado."""
    uq = cn.index[-1]
    pq = _pib_q_en(imacec, uq)
    a0 = uq.year
    out = {"ultimo_q": uq, "anio": a0, "pib_q": pq}
    y = _yoy(cn)
    for comp in NOMBRES:
        niv = proyectar(cn, comp, uq, pq)
        yy = (niv / niv.shift(4) - 1) * 100
        persiste = _repetir(cn[comp], uq, float(y[comp][uq]))  # si el crecimiento del último trimestre se repitiera
        out[comp] = {"persistencia": {"actual": anual(persiste, a0), "siguiente": anual(persiste, a0 + 1)}, "niveles": niv, "yoy": yy, "proyectado": yy[yy.index > uq], "actual": anual(niv, a0), "siguiente": anual(niv, a0 + 1), "observado": {a: anual(cn[comp], a) for a in range(a0 - 4, a0)},
                     "yoy_observado": y[comp].dropna()}
    return out


def backtest(cn: pd.DataFrame, imacec: pd.Series) -> dict:
    """Error del crecimiento anual (año en curso y siguiente) y del crecimiento trimestral por horizonte, por componente. Orígenes: tercer trimestre de cada año desde 2016 (anual)
    y todos los trimestres desde 2016 (por horizonte), sin pandemia."""
    res = {}
    yoy = _yoy(cn)
    for comp in NOMBRES:
        filas, err_h = [], {h: [] for h in range(1, H + 1)}
        for uq in cn.index[cn.index >= pd.Timestamp(INICIO_BACKTEST, 1, 1)]:
            try:
                pq = _pib_q_en(imacec, uq)
                niv = proyectar(cn, comp, uq, pq)
            except Exception:
                continue
            if niv.empty or niv.iloc[-H:].isna().any():
                continue
            for h in range(1, H + 1):
                d = uq + pd.DateOffset(months=3 * h)
                if d in cn.index and d not in PANDEMIA and uq not in PANDEMIA:
                    est = (niv[d] / niv[d - pd.DateOffset(years=1)] - 1) * 100
                    err_h[h].append(float(yoy[comp][d] - est))
            if uq.month == 7:
                anio = uq.year
                ing = float(yoy[comp][uq])  # regla de comparación: repetir el crecimiento del último trimestre
                filas.append({"anio": anio, "actual_est": anual(niv, anio), "actual_real": anual(cn[comp], anio), "actual_ing": anual(_repetir(cn[comp], uq, ing), anio),
                              "sig_est": anual(niv, anio + 1), "sig_real": anual(cn[comp], anio + 1), "sig_ing": anual(_repetir(cn[comp], uq, ing), anio + 1)})
        bt = pd.DataFrame(filas).set_index("anio")
        out = {}
        for k, excl in (("actual", [2019, 2020, 2021]), ("sig", [2018, 2019, 2020, 2021])):
            v = bt[~bt.index.isin(excl)].dropna(subset=[f"{k}_real", f"{k}_est"])
            out[k] = {"rmse": float(np.sqrt(((v[f"{k}_est"] - v[f"{k}_real"]) ** 2).mean())), "rmse_ing": float(np.sqrt(((v[f"{k}_ing"] - v[f"{k}_real"]) ** 2).mean())), "n": int(len(v))}
        out["tabla"] = bt
        out["trimestral"] = pd.DataFrame({"rmse": {h: float(np.sqrt(np.mean(np.square(e)))) for h, e in err_h.items() if e}, "n": {h: len(e) for h, e in err_h.items() if e}})
        res[comp] = out
    return res


def _repetir(niv: pd.Series, uq: pd.Timestamp, g: float) -> pd.Series:
    n = niv[niv.index <= uq].copy()
    for h in range(1, H + 1):
        d = uq + pd.DateOffset(months=3 * h)
        n[d] = n[d - pd.DateOffset(years=1)] * (1 + g / 100)
    return n.sort_index()
