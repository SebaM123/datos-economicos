"""Empleo: desempleo, ocupados y masa salarial."""

import numpy as np
import pandas as pd

from config import estilo as E
from nucleo import graficos as G
from nucleo.ayudas import trimestre_movil, ultimos
from nucleo.lamina import Grafico, Lamina
from nucleo.textos import n, pct, pp


def _total(lab, medida, k):
    return sum(lab["medidas"][medida][s][e][k] for s in ("H", "M") for e in range(12))


def construir(ctx):
    des, mas, rem, ocu = ctx.serie("desempleo").dropna(), ctx.serie("masa_salarial_real_interanual").dropna(), ctx.serie("remuneraciones_real_interanual").dropna(), ctx.serie("ocupados_interanual").dropna()
    f, v = ctx.ultimo("desempleo")
    d = ctx.resumen("desempleo")["delta"]
    lab = ctx.json("laboral")
    k = len(lab["fechas"]) - 1
    des_n, des_n12 = _total(lab, "DES", k), _total(lab, "DES", k - 12)
    oc_n, oc_n12 = _total(lab, "OCU", k), _total(lab, "OCU", k - 12)
    ft, pob = _total(lab, "FTR", k), _total(lab, "POB", k)
    tri = trimestre_movil(f)
    titulo = f"El desempleo {'subió' if d > 0 else 'bajó'} a {n(v, 1)}% en el trimestre {tri}: hay {n(abs(des_n - des_n12), 0)} mil desocupados {'más' if des_n > des_n12 else 'menos'} que hace un año"

    def g1(ax):
        G.preparar(ax, "Tasa de desempleo, trimestre móvil (%)")
        x = ultimos(des, 48)
        G.linea(ax, x, E.AZUL)
        G.etiqueta_final(ax, x, E.AZUL, lambda t: n(t, 1))
        ax.set_ylim(min(x.min() - 0.5, 6.5), x.max() + 0.7)

    def g2(ax):
        G.preparar(ax, "Variación anual real (%)")
        G.cero(ax)
        a, b = ultimos(mas, 36), ultimos(rem, 36)
        G.linea(ax, a, E.AMBAR, "Masa salarial real"); G.linea(ax, b, E.VERDE, "Remuneración real por hora")
        G.etiqueta_final(ax, a, E.AMBAR, lambda t: n(t, 1)); G.etiqueta_final(ax, b, E.VERDE, lambda t: n(t, 1), dy=8)
        ax.legend(loc="upper right")

    puntos = [
        f"El desempleo del trimestre {tri} fue {pct(v)} ({pp(d)} respecto del trimestre móvil anterior): {n(des_n, 0)} mil desocupados, {n(abs(des_n - des_n12), 0)} mil {'más' if des_n > des_n12 else 'menos'} que hace un año.",
        f"Los ocupados suman {n(oc_n, 0)} mil, {pct((oc_n / oc_n12 - 1) * 100, signo=True)} anual; la tasa de participación es {pct(ft / pob * 100)} y la de ocupación {pct(oc_n / pob * 100)}.",
        f"La masa salarial real (empleo por remuneración) creció {pct(ctx.ultimo('masa_salarial_real_interanual')[1], signo=True)} anual y la remuneración real por hora, {pct(ctx.ultimo('remuneraciones_real_interanual')[1], signo=True)}.",
    ]
    return [Lamina(titulo=titulo, puntos=puntos, graficos=[Grafico("", g1), Grafico("", g2)], fuente="INE (Encuesta Nacional de Empleo, serie original, trimestre móvil) y Banco Central de Chile; masa salarial real: cálculo propio (aproximación, no oficial).")]
