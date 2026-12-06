"""Estimación propia de crecimiento del PIB a partir del IMACEC mensual.

Método (deliberadamente simple): para cada horizonte h (1 a 14 meses) se estima por mínimos cuadrados cuánto crecerá el IMACEC en h meses (variación anual)
en función del crecimiento promedio de los últimos tres meses. Equivale a una reversión parcial hacia el crecimiento típico. Se probaron también el precio del cobre,
la TPM real y la tasa de cambio de la TPM; ninguno mejoró el error de predicción fuera de muestra, por eso no están. Se excluye la pandemia (mar-2020 a oct-2021) de la
estimación y de la evaluación. El crecimiento anual del año en curso y del siguiente sale de armar la trayectoria mensual del índice.

Evaluación: cada mes desde 2016 se reestima el modelo solo con datos anteriores y se mide el error contra lo que ocurrió (backtest «en tiempo real», con datos ya revisados).
"""

import numpy as np
import pandas as pd

H = 14
PANDEMIA = (pd.Timestamp("2020-03-01"), pd.Timestamp("2021-10-01"))
INICIO_ENTRENAMIENTO = pd.Timestamp("2012-12-01")
INICIO_BACKTEST = pd.Timestamp("2016-01-01")


def _pandemia(t) -> bool:
    return PANDEMIA[0] <= t <= PANDEMIA[1]


def preparar(indice: pd.Series) -> pd.DataFrame:
    indice = indice.dropna()
    g = (indice / indice.shift(12) - 1) * 100
    return pd.DataFrame({"I": indice, "g": g, "m3": g.rolling(3).mean()})


def _coef(df: pd.DataFrame, h: int, hasta: pd.Timestamp):
    """Coeficientes (a, b) de g_{t+h} = a + b * m3_t con orígenes cuyo destino se conocía en `hasta`."""
    xs, ys = [], []
    for s in df.index:
        if s < INICIO_ENTRENAMIENTO or _pandemia(s):
            continue
        d = s + pd.DateOffset(months=h)
        if d > hasta or d not in df.index or _pandemia(d):
            continue
        x, y = df.at[s, "m3"], df.at[d, "g"]
        if not (np.isnan(x) or np.isnan(y)):
            xs.append(x); ys.append(y)
    if len(xs) < 30:
        return None
    b = np.polyfit(xs, ys, 1)
    return float(b[1]), float(b[0])


def trayectoria(df: pd.DataFrame, origen: pd.Timestamp) -> pd.Series:
    """Variación anual proyectada del IMACEC para los H meses siguientes a `origen` (con los datos disponibles a esa fecha)."""
    d0 = df[df.index <= origen]
    m3 = d0["m3"].iloc[-1]
    out = {}
    for h in range(1, H + 1):
        c = _coef(d0, h, origen)
        out[origen + pd.DateOffset(months=h)] = c[0] + c[1] * m3 if c else np.nan
    return pd.Series(out)


def niveles(df: pd.DataFrame, origen: pd.Timestamp, tray: pd.Series) -> pd.Series:
    """Índice mensual observado hasta `origen` más el proyectado a partir de la trayectoria de variaciones anuales."""
    I = df.loc[df.index <= origen, "I"].copy()
    for f, g in tray.items():
        I[f] = I[f - pd.DateOffset(months=12)] * (1 + g / 100)
    return I.sort_index()


def crecimiento_anual(I: pd.Series, anio: int) -> float:
    a, b = I[I.index.year == anio], I[I.index.year == anio - 1]
    if len(a) < 12 or len(b) < 12:
        return np.nan
    return float((a.sum() / b.sum() - 1) * 100)


def estimar(indice: pd.Series, origen: pd.Timestamp | None = None) -> dict:
    df = preparar(indice)
    origen = origen or df.index[-1]
    tray = trayectoria(df, origen)
    I = niveles(df, origen, tray)
    a0 = origen.year if origen.month < 12 else origen.year + 1
    return {"origen": origen, "trayectoria": tray, "niveles": I, "anio_actual": a0, "crec_actual": crecimiento_anual(I, a0), "crec_siguiente": crecimiento_anual(I, a0 + 1)}


def backtest_anual(indice: pd.Series, mes_origen: int = 10) -> pd.DataFrame:
    """Error del crecimiento anual estimado con datos hasta `mes_origen` de cada año, frente a lo ocurrido (año en curso y siguiente) y frente a la regla ingenua
    «el año repite el crecimiento de los últimos 12 meses»."""
    df = preparar(indice)
    real = df["I"]
    filas = []
    for anio in range(INICIO_BACKTEST.year, df.index[-1].year + 1):
        origen = pd.Timestamp(anio, mes_origen, 1)
        if origen not in df.index or origen > df.index[-1]:
            continue
        r = estimar(real, origen)
        if r["trayectoria"].isna().any():
            continue
        i12 = real[real.index <= origen].iloc[-12:].sum() / real[real.index <= origen - pd.DateOffset(months=12)].iloc[-12:].sum() - 1
        fila = {"anio": anio, "actual_est": r["crec_actual"], "actual_real": crecimiento_anual(real, anio), "actual_ing": i12 * 100,
                "sig_est": r["crec_siguiente"], "sig_real": crecimiento_anual(real, anio + 1), "sig_ing": i12 * 100}
        filas.append(fila)
    return pd.DataFrame(filas).set_index("anio")


def resumen_backtest(bt: pd.DataFrame) -> dict:
    """RMSE del modelo y de la regla ingenua para el año en curso y el siguiente, sin los años afectados por la pandemia."""
    b = bt[~bt.index.isin([2020, 2021])]
    out = {}
    for k in ("actual", "sig"):
        v = b.dropna(subset=[f"{k}_real", f"{k}_est"])
        if k == "sig":
            v = v[~v.index.isin([2019, 2020])]  # el año siguiente de 2019 y 2020 es 2020 y 2021
        out[k] = {"rmse": float(np.sqrt(((v[f"{k}_est"] - v[f"{k}_real"]) ** 2).mean())), "rmse_ing": float(np.sqrt(((v[f"{k}_ing"] - v[f"{k}_real"]) ** 2).mean())), "n": int(len(v))}
    return out


def errores_mensuales(indice: pd.Series) -> pd.DataFrame:
    """RMSE por horizonte (meses) de la variación anual del IMACEC: modelo y regla ingenua (repetir el último dato)."""
    df = preparar(indice)
    rows = {h: ([], []) for h in range(1, H + 1)}
    for t in df.index:
        if t < INICIO_BACKTEST or _pandemia(t) or np.isnan(df.at[t, "m3"]):
            continue
        for h in range(1, H + 1):
            d = t + pd.DateOffset(months=h)
            if d not in df.index or _pandemia(d) or np.isnan(df.at[d, "g"]):
                continue
            c = _coef(df[df.index <= t], h, t)
            if c is None:
                continue
            rows[h][0].append(df.at[d, "g"] - (c[0] + c[1] * df.at[t, "m3"]))
            rows[h][1].append(df.at[d, "g"] - df.at[t, "g"])
    return pd.DataFrame({"modelo": {h: float(np.sqrt(np.mean(np.square(a)))) for h, (a, _) in rows.items()}, "ingenuo": {h: float(np.sqrt(np.mean(np.square(b)))) for h, (_, b) in rows.items()}, "n": {h: len(a) for h, (a, _) in rows.items()}})
