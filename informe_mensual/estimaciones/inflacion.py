"""Estimación propia de la inflación (IPC) a partir de la variación mensual del IPC y las expectativas de los operadores financieros.

Método: la variación mensual de cada mes futuro es la suma de (a) un factor estacional del mes (mediana de los últimos 8 años completos, ya sin el nivel promedio del año) y
(b) un nivel de tendencia que parte en el ritmo reciente (promedio de los últimos 6 meses desestacionalizados) y converge hacia el ritmo que implica la expectativa de inflación a 12 meses
de la Encuesta de Operadores Financieros (peso del ritmo reciente: 0,5 elevado al número de meses). La variación anual se arma encadenando esos meses con los ya observados.
Se probaron el tipo de cambio y el petróleo (en pesos); no mejoraron el error de predicción, por eso no entran.

Evaluación: cada mes desde 2016 se estima con datos anteriores y se compara con lo ocurrido. Las bandas se calculan con el error de los períodos normales, sin los meses de marzo de 2021
a septiembre de 2023, cuando la inflación se disparó por factores que ningún método simple anticipa.
"""

import numpy as np
import pandas as pd

H = 14
PHI = 0.5
N_NIVEL = 6
ANIOS_ESTACIONAL = 8
INICIO_BACKTEST = pd.Timestamp("2016-01-01")
SHOCK = (pd.Timestamp("2021-03-01"), pd.Timestamp("2023-09-01"))


def _eof_en(eof: pd.Series, fecha: pd.Timestamp) -> float:
    e = eof[eof.index <= fecha]
    return float(e.iloc[-1]) if len(e) else 3.0


def _estacional(hist: pd.Series) -> pd.Series:
    d = pd.DataFrame({"v": hist})
    d["a"], d["mes"] = d.index.year, d.index.month
    anios = [a for a in sorted(d.a.unique()) if (d.a == a).sum() == 12][-ANIOS_ESTACIONAL:]
    f = d[d.a.isin(anios)].copy()
    f["dev"] = f.v - f.groupby("a").v.transform("mean")
    s = f.groupby("mes").dev.median()
    return s - s.mean()


def proyectar_mensual(mm: pd.Series, eof: pd.Series, t: pd.Timestamp, fecha_info: pd.Timestamp | None = None) -> pd.Series:
    """Variación mensual del IPC (%) proyectada para los H meses siguientes a `t` (último mes con dato)."""
    hist = mm[mm.index <= t]
    s = _estacional(hist)
    mu = (hist - hist.index.month.map(s).values).iloc[-N_NIVEL:].mean()
    e = _eof_en(eof, fecha_info or (t + pd.DateOffset(months=1) + pd.Timedelta(days=8)))
    ancla = ((1 + e / 100) ** (1 / 12) - 1) * 100
    out = {}
    for k in range(1, H + 1):
        f = t + pd.DateOffset(months=k)
        w = PHI ** k
        out[f] = w * mu + (1 - w) * ancla + s[f.month]
    return pd.Series(out)


def anual(mm: pd.Series, proy: pd.Series) -> pd.Series:
    full = pd.concat([mm[mm.index <= proy.index[0] - pd.DateOffset(months=1)], proy])
    idx = (1 + full / 100).cumprod()
    return ((idx / idx.shift(12) - 1) * 100).dropna()


def estimar(mm: pd.Series, eof: pd.Series) -> dict:
    mm = mm.dropna()
    t = mm.index[-1]
    proy = proyectar_mensual(mm, eof, t, eof.index[-1] if len(eof) else None)
    return {"origen": t, "mensual": proy, "anual": anual(mm, proy), "eof": _eof_en(eof, pd.Timestamp.max)}


def errores(mm: pd.Series, eof: pd.Series) -> pd.DataFrame:
    """RMSE por horizonte de la variación anual: modelo, regla ingenua (repite el último dato anual), todo el período y períodos normales; más error de la expectativa a 12 meses."""
    mm = mm.dropna()
    idx = (1 + mm / 100).cumprod()
    yoy = ((idx / idx.shift(12) - 1) * 100).dropna()
    acum = {h: {"mod": [], "ing": [], "mod_n": [], "ing_n": []} for h in range(1, H + 1)}
    eof_err = []
    for t in yoy.index:
        if t < INICIO_BACKTEST:
            continue
        proy = proyectar_mensual(mm, eof, t)
        y = anual(mm, proy)
        for h in range(1, H + 1):
            f = t + pd.DateOffset(months=h)
            if f not in yoy.index:
                continue
            normal = not (SHOCK[0] <= f <= SHOCK[1])
            em, ei = yoy[f] - y[f], yoy[f] - yoy[t]
            acum[h]["mod"].append(em); acum[h]["ing"].append(ei)
            if normal:
                acum[h]["mod_n"].append(em); acum[h]["ing_n"].append(ei)
            if h == 12:
                eof_err.append((f, yoy[f] - _eof_en(eof, t + pd.DateOffset(months=1) + pd.Timedelta(days=8)), normal))
    rm = lambda v: float(np.sqrt(np.mean(np.square(v)))) if len(v) else np.nan  # noqa: E731
    tabla = pd.DataFrame({h: {"modelo": rm(a["mod"]), "ingenuo": rm(a["ing"]), "modelo_normal": rm(a["mod_n"]), "ingenuo_normal": rm(a["ing_n"]), "n": len(a["mod"])} for h, a in acum.items()}).T
    tabla.attrs["eof_h12"] = rm([e for _, e, _ in eof_err])
    tabla.attrs["eof_h12_normal"] = rm([e for _, e, n in eof_err if n])
    return tabla
