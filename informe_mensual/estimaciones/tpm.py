"""Estimación propia de la tasa de política monetaria (TPM) a 1-12 meses.

Método: la TPM real esperada (TPM menos la expectativa de inflación a 12 meses de los operadores) tiende a volver a su nivel normal. Para cada horizonte h se estima por mínimos cuadrados
cuánto cambia la TPM en h meses en función de la TPM real de hoy. Se probaron también la brecha de actividad (IMACEC), la inflación observada y el cambio reciente de la TPM; ninguna combinación
fue claramente mejor, por eso se usa la más simple. (Se eligió entre ocho especificaciones mirando el backtest, así que el error evaluado es algo optimista.)

Evaluación: cada mes desde 2016 se reestima solo con datos anteriores. Las bandas usan el error de los períodos normales, sin marzo de 2020 a diciembre de 2023 (tasa en el mínimo, shock de
inflación y ciclo de alzas y bajas extremo). No es un pronóstico de lo que decidirá el Consejo del Banco Central, sino lo que implica la regla histórica para las condiciones actuales.
"""

import numpy as np
import pandas as pd

H = 12
INICIO_ENTRENAMIENTO = pd.Timestamp("2011-06-01")
INICIO_BACKTEST = pd.Timestamp("2016-01-01")
EXCLUIDO = (pd.Timestamp("2020-03-01"), pd.Timestamp("2023-12-01"))


def preparar(tpm: pd.Series, eof: pd.Series) -> pd.DataFrame:
    m = tpm.dropna().resample("MS").last()
    e = eof.dropna().resample("MS").last().reindex(m.index).ffill()
    d = pd.DataFrame({"tpm": m, "eof": e})
    d["real"] = d.tpm - d.eof
    return d


def _coef(d: pd.DataFrame, h: int, hasta: pd.Timestamp):
    xs, ys = [], []
    for s in d.index:
        f = s + pd.DateOffset(months=h)
        if s < INICIO_ENTRENAMIENTO or f > hasta or f not in d.index or np.isnan(d.at[s, "real"]):
            continue
        xs.append(d.at[s, "real"]); ys.append(d.at[f, "tpm"] - d.at[s, "tpm"])
    if len(xs) < 30:
        return None
    b = np.polyfit(xs, ys, 1)
    return float(b[1]), float(b[0])


def estimar(tpm: pd.Series, eof: pd.Series) -> dict:
    d = preparar(tpm, eof)
    t = d.index[-1]
    out = {}
    for h in range(1, H + 1):
        c = _coef(d, h, t)
        out[t + pd.DateOffset(months=h)] = d.at[t, "tpm"] + c[0] + c[1] * d.at[t, "real"]
    media_real = float(d.loc[(d.index >= pd.Timestamp("2012-01-01")) & (d.index <= pd.Timestamp("2019-12-01")), "real"].mean())
    return {"origen": t, "tpm": float(d.at[t, "tpm"]), "real": float(d.at[t, "real"]), "media_real": media_real, "trayectoria": pd.Series(out), "datos": d}


def errores(tpm: pd.Series, eof: pd.Series) -> pd.DataFrame:
    d = preparar(tpm, eof)
    acum = {h: ([], [], [], []) for h in range(1, H + 1)}  # modelo, ingenuo (normales) y modelo, ingenuo (todo)
    for t in d.index:
        if t < INICIO_BACKTEST or np.isnan(d.at[t, "real"]):
            continue
        for h in range(1, H + 1):
            f = t + pd.DateOffset(months=h)
            if f not in d.index:
                continue
            c = _coef(d, h, t)
            if c is None:
                continue
            real_ = d.at[f, "tpm"] - d.at[t, "tpm"]
            em, ei = real_ - (c[0] + c[1] * d.at[t, "real"]), real_
            acum[h][2].append(em); acum[h][3].append(ei)
            if not (EXCLUIDO[0] <= f <= EXCLUIDO[1]):
                acum[h][0].append(em); acum[h][1].append(ei)
    rm = lambda v: float(np.sqrt(np.mean(np.square(v)))) if len(v) else np.nan  # noqa: E731
    return pd.DataFrame({h: {"modelo_normal": rm(a[0]), "ingenuo_normal": rm(a[1]), "modelo": rm(a[2]), "ingenuo": rm(a[3]), "n": len(a[0])} for h, a in acum.items()}).T


def error_expectativa(tpm: pd.Series, eof_reunion: pd.Series) -> dict:
    """Error de la expectativa de operadores para la próxima reunión, medido contra la TPM ~35 días después de la encuesta (aproximación), y de repetir la TPM actual."""
    ts = tpm.dropna()
    e1, e2 = [], []
    for f, v in eof_reunion.items():
        if f < pd.Timestamp("2018-03-01") or f + pd.Timedelta(days=35) > ts.index[-1]:
            continue
        if EXCLUIDO[0] <= f <= EXCLUIDO[1]:
            continue
        despues, antes = ts[ts.index <= f + pd.Timedelta(days=35)].iloc[-1], ts[ts.index <= f].iloc[-1]
        e1.append(despues - v); e2.append(despues - antes)
    rm = lambda v: float(np.sqrt(np.mean(np.square(v))))  # noqa: E731
    return {"eof": rm(e1), "ingenuo": rm(e2), "n": len(e1)}


def ultimo_cambio(tpm: pd.Series, dias_reciente: int = 45) -> dict:
    """Último movimiento de la TPM: nivel actual, nivel previo, desde cuándo rige y si es reciente (dentro de `dias_reciente` días del último dato)."""
    s = tpm.dropna()
    nivel = float(s.iloc[-1])
    previas = s[s != nivel]
    if previas.empty:
        return {"nivel": nivel, "previo": None, "desde": s.index[0], "reciente": False}
    previo = float(previas.iloc[-1])
    desde = s[s.index > previas.index[-1]].index[0]
    return {"nivel": nivel, "previo": previo, "desde": desde, "reciente": (s.index[-1] - desde).days <= dias_reciente}
