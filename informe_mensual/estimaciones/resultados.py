"""Reúne las estimaciones propias de PIB e inflación de una edición, con sus bandas de error, para que las secciones solo las lean."""

import numpy as np
import pandas as pd

from estimaciones import demanda as dem
from estimaciones import inflacion as inf
from estimaciones import pib
from estimaciones import tpm as tpm_

Z80 = 1.2816  # banda de 80%: ±1,28 veces el error típico


def calcular(ctx) -> dict:
    if hasattr(ctx, "_estimaciones"):
        return ctx._estimaciones
    I = ctx.serie("imacec_indice")
    ep = pib.estimar(I)
    err_m = pib.errores_mensuales(I)
    bt = pib.backtest_anual(I, 10)
    rs = pib.resumen_backtest(bt)
    a0 = ep["anio_actual"]
    mm, eof = ctx.serie("ipc_mensual"), ctx.serie("eof_inflacion_12m")
    ei = inf.estimar(mm, eof)
    err_i = inf.errores(mm, eof)
    h_de = lambda f: (f.year - ei["origen"].year) * 12 + f.month - ei["origen"].month  # noqa: E731
    r = {
        "pib": {"anio": a0, "actual": ep["crec_actual"], "siguiente": ep["crec_siguiente"], "banda_actual": Z80 * rs["actual"]["rmse"], "banda_siguiente": Z80 * rs["sig"]["rmse"],
                "trayectoria": ep["trayectoria"], "niveles": ep["niveles"], "err_mensual": err_m, "backtest": bt, "resumen_backtest": rs, "origen": ep["origen"],
                "banda_mensual": {f: Z80 * float(err_m.loc[h, "modelo"]) for h, f in enumerate(ep["trayectoria"].index, start=1)},
                "anual_observado": {y: pib.crecimiento_anual(I, y) for y in range(a0 - 4, a0)}},
        "inflacion": {"mensual": ei["mensual"], "anual": ei["anual"][ei["anual"].index > ei["origen"]], "origen": ei["origen"], "eof": ei["eof"], "errores": err_i,
                      "banda": {f: Z80 * float(err_i.loc[h_de(f), "modelo_normal"]) for f in ei["mensual"].index}},
    }
    et = tpm_.estimar(ctx.serie("tpm"), eof)
    err_t = tpm_.errores(ctx.serie("tpm"), eof)
    r["tpm"] = {**{k: et[k] for k in ("origen", "tpm", "real", "media_real", "trayectoria", "datos")}, "errores": err_t, "err_eof": tpm_.error_expectativa(ctx.serie("tpm"), ctx.serie("eof_tpm_proxima_reunion")),
                "banda": {f: Z80 * float(err_t.loc[h, "modelo_normal"]) for h, f in enumerate(et["trayectoria"].index, start=1)}}
    cn = ctx.cuentas()
    ed, bd = dem.estimar(cn, I), dem.backtest(cn, I)
    r["demanda"] = {"ultimo_q": ed["ultimo_q"], "anio": ed["anio"], "pib_q": ed["pib_q"], "cn": cn}
    for c in dem.NOMBRES:
        tr = bd[c]["trimestral"]["rmse"]
        r["demanda"][c] = {**ed[c], "backtest": bd[c], "banda_actual": Z80 * bd[c]["actual"]["rmse"], "banda_siguiente": Z80 * bd[c]["sig"]["rmse"],
                           "banda_q": {f: Z80 * float(tr.get(h, tr.iloc[-1])) for h, f in enumerate(ed[c]["proyectado"].index, start=1)}}
    ctx._estimaciones = r
    return r
