"""Actividad: IMACEC, sectores y expectativas de crecimiento."""

import pandas as pd

from config import estilo as E
from nucleo import graficos as G
from nucleo.ayudas import ultimos
from nucleo.lamina import Grafico, Lamina
from nucleo.textos import MESES, fecha, mes_anio, mes_corto, n, pct, pp, trimestre, verbo_cambio

COLORES_SECTORES = [E.AMBAR, E.AZUL, E.VERDE, E.ROJO, "#8b5cf6", E.GRIS]


def construir(ctx):
    imacec, nomin = ctx.serie("imacec_interanual").dropna(), ctx.serie("imacec_no_minero_interanual").dropna()
    f, v = ctx.ultimo("imacec_interanual")
    _, vn = ctx.ultimo("imacec_no_minero_interanual")
    previo = imacec.iloc[-2]
    graf = ctx.grafico("contribuciones_imacec")
    contrib = pd.DataFrame({s["nombre"]: pd.Series(dict(s["datos"])) for s in graf["series"]})
    contrib.index = pd.to_datetime(contrib.index)
    total = pd.Series(dict(graf["total"]["datos"])); total.index = pd.to_datetime(total.index)
    ult = contrib.index[-1]
    mineria = float(contrib.loc[ult, "Minería"])
    mes = mes_anio(f)
    if v < 0 and mineria < 0 and float(total.iloc[-1]) < 0 and 0 < mineria / float(total.iloc[-1]) <= 1:
        titulo = f"El IMACEC de {mes} {verbo_cambio(v)} {n(abs(v))}% anual; la minería explica {n(mineria / float(total.iloc[-1]) * 100, 0)}% de la caída"
    else:
        titulo = f"El IMACEC de {mes} {verbo_cambio(v)} {n(abs(v))}% anual"
    pib_f, pib_v = ctx.ultimo("pib_real_interanual")
    ee_f, ee_actual = ctx.ultimo("eee_pib_actual")
    _, ee_prox = ctx.ultimo("eee_pib_proximo")
    anio = fecha(ee_f).year

    def g1(ax):
        G.preparar(ax, "IMACEC: variación anual (%)")
        G.cero(ax)
        a, b = ultimos(imacec, 24), ultimos(nomin, 24)
        G.linea(ax, a, E.AZUL, "IMACEC total"); G.linea(ax, b, E.AMBAR, "IMACEC no minero")
        G.etiqueta_final(ax, a, E.AZUL, lambda x: n(x, 1)); G.etiqueta_final(ax, b, E.AMBAR, lambda x: n(x, 1), dy=8)
        ax.legend(loc="upper left")

    def g2(ax):
        G.preparar(ax, "Aporte de cada sector al IMACEC (puntos porcentuales)")
        G.cero(ax)
        d = contrib.iloc[-12:]
        G.apilar(ax, d, COLORES_SECTORES[:len(d.columns)], leyenda=False)
        ax.plot(d.index, total.reindex(d.index), color=E.TEXTO, marker="o", ms=4, lw=1.4, label="IMACEC", zorder=5)
        ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.12), ncol=4, fontsize=9, handlelength=1.2, columnspacing=1.0)

    puntos = [
        f"El IMACEC de {mes} {verbo_cambio(v)} {pct(abs(v))} anual ({pct(vn)} sin minería), frente a {pct(previo)} el mes anterior.",
        f"Por sectores, la minería aportó {pp(mineria)}, la industria {pp(float(contrib.loc[ult, 'Industria']))} y el comercio {pp(float(contrib.loc[ult, 'Comercio']))}.",
        f"El PIB del {trimestre(pib_f)} varió {pct(pib_v, signo=True)} anual, según las cuentas nacionales del Banco Central.",
        f"El consenso de la Encuesta de Expectativas Económicas espera un PIB de {pct(ee_actual)} en {anio} y {pct(ee_prox)} en {anio + 1}.",
    ]
    return [Lamina(titulo=titulo, puntos=puntos, graficos=[Grafico("", g1), Grafico("", g2)], fuente="Banco Central de Chile (IMACEC, cuentas nacionales y Encuesta de Expectativas Económicas); cálculos propios.")]
