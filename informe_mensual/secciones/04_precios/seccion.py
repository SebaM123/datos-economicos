"""Precios: IPC total y subyacente, IPP y expectativas de inflación."""

import pandas as pd

from config import estilo as E
from nucleo import graficos as G
from nucleo.ayudas import ultimos
from nucleo.lamina import Grafico, Lamina
from nucleo.textos import mes_anio, n, pct, pp


def construir(ctx):
    ipc, sub, mens = ctx.serie("ipc_interanual").dropna(), ctx.serie("ipc_subyacente_interanual").dropna(), ctx.serie("ipc_mensual").dropna()
    f, a = ctx.ultimo("ipc_interanual")
    _, m = ctx.ultimo("ipc_mensual")
    _, s = ctx.ultimo("ipc_subyacente_interanual")
    _, ipp = ctx.ultimo("ipp_interanual")
    ef, eof = ctx.ultimo("eof_inflacion_12m")
    d = ctx.resumen("ipc_interanual")["delta"]
    mes = mes_anio(f)
    titulo = f"La inflación {'subió' if d > 0 else 'bajó'} a {n(a, 1)}% en {mes}; el IPC subyacente se mantiene en {n(s, 1)}%"

    def g1(ax):
        G.preparar(ax, "IPC: variación anual (%)")
        x, y = ultimos(ipc, 36), ultimos(sub, 36)
        ax.axhline(3, color=E.GRIS, ls="--", lw=1)
        ax.text(x.index[0], 3.15, "Meta 3%", color=E.GRIS, fontsize=9)
        G.linea(ax, x, E.AZUL, "IPC total"); G.linea(ax, y, E.AMBAR, "IPC subyacente")
        G.etiqueta_final(ax, x, E.AZUL, lambda v: n(v, 1)); G.etiqueta_final(ax, y, E.AMBAR, lambda v: n(v, 1), dy=-8)
        ax.legend(loc="upper right")

    def g2(ax):
        G.preparar(ax, "IPC: variación mensual (%)")
        G.cero(ax)
        x = ultimos(mens, 24)
        ax.bar(x.index, x.values, width=22, color=[E.AMBAR if v >= 0 else E.AZUL_CLARO for v in x.values], zorder=2)

    puntos = [
        f"El IPC de {mes} subió {pct(m)} en el mes y {pct(a)} en 12 meses ({pp(d)} respecto del mes anterior); el subyacente, {pct(s)} anual.",
        f"El IPP (precios al productor) varió {pct(ipp, signo=True)} anual, con fuerte influencia de la minería.",
        f"Los operadores financieros esperan una inflación de {pct(eof)} a 12 meses (encuesta del {ef[8:10]}-{ef[5:7]}-{ef[:4]}).",
    ]
    return [Lamina(titulo=titulo, puntos=puntos, graficos=[Grafico("", g1), Grafico("", g2)], fuente="INE (IPC e IPP) y Banco Central de Chile (Encuesta de Operadores Financieros); cálculos propios.")]
