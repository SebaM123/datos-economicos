"""Contraste de la inversión (FBCF) con el catastro de proyectos de la CBC.

La CBC publica cada trimestre cuánta inversión de grandes proyectos con cronograma definido se materializaría en cada año (ver datos_manuales/cbc.json). Aquí se compara el crecimiento anual de esa
serie con el de la FBCF publicada por el Banco Central y se ajusta una recta simple: crecimiento de la FBCF = a + b × crecimiento del catastro. Se hacen dos ajustes, con todos los años y sin 2020-2021
(pandemia), porque la pendiente cambia mucho entre ambos. Con solo siete años de comparación el resultado es una orientación, no una estimación precisa: por eso se informa el rango de los dos ajustes.
"""

import numpy as np
import pandas as pd

Z80 = 1.2816


def crecimiento_fbcf(nowcast: dict) -> pd.Series:
    niv = pd.Series({pd.Timestamp(f): v for f, v in nowcast["niveles"]["f"]})
    por_anio = niv.groupby(niv.index.year).agg(["sum", "count"])
    por_anio = por_anio[por_anio["count"] == 4]["sum"]
    return (por_anio.pct_change() * 100).dropna()


def estimar(cbc: dict, nowcast: dict) -> dict:
    serie = pd.Series({int(a): v for a, v in cbc["inversion_estimada"].items()}).sort_index()
    g_cbc = serie.pct_change().mul(100).dropna()
    g_f = crecimiento_fbcf(nowcast)
    d = pd.DataFrame({"fbcf": g_f, "cbc": g_cbc}).dropna()
    ajustes = {}
    for nombre, excl in (("todos", []), ("sin_pandemia", [2020, 2021])):
        x = d.drop(excl, errors="ignore")
        b, a = np.polyfit(x.cbc, x.fbcf, 1)
        rmse = float(np.sqrt(((x.fbcf - (a + b * x.cbc)) ** 2).mean()))
        ajustes[nombre] = {"a": float(a), "b": float(b), "rmse": rmse, "corr": float(x.corr().iloc[0, 1]), "n": len(x)}
    anio_sig = int(serie.index[-1])
    pred = lambda k, anio: ajustes[k]["a"] + ajustes[k]["b"] * g_cbc[anio]  # noqa: E731
    p27 = {k: float(pred(k, anio_sig)) for k in ajustes}
    anio_act = anio_sig - 1
    p26 = {k: float(pred(k, anio_act)) for k in ajustes}
    central = float(np.mean(list(p27.values())))
    rmse_medio = float(np.mean([a["rmse"] for a in ajustes.values()]))
    return {"serie": serie, "g_cbc": g_cbc, "datos": d, "ajustes": ajustes, "anio_sig": anio_sig, "pred_sig": p27, "pred_act": p26, "central": central, "banda": Z80 * rmse_medio}
