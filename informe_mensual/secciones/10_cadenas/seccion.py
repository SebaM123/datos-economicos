"""Cadenas productivas: peso del cobre y de la cadena forestal en la economía (matrices insumo-producto)."""

import pandas as pd

from config import estilo as E
from nucleo import graficos as G
from nucleo.lamina import Grafico, Lamina
from nucleo.textos import n, pct


def construir(ctx):
    m = ctx.json("mip")
    cu, fo = m["focos"]["cobre"]["anios"], m["focos"]["forestal"]["anios"]
    anios = [a["anio"] for a in cu]
    u, v = cu[-1], fo[-1]
    titulo = f"El cobre explica {n(u['pct_exportaciones'], 0)}% de las exportaciones y {n(u['pct_va_pais'], 0)}% del valor agregado; la cadena forestal, {n(v['pct_exportaciones'], 0)}% y {n(v['pct_va_pais'], 1)}%"

    def linea(clave, titulo_g):
        def dib(ax):
            G.preparar(ax, titulo_g, fechas=False)
            ax.plot(anios, [a[clave] for a in cu], color=E.AMBAR, lw=2, label="Cobre")
            ax.plot(anios, [a[clave] for a in fo], color=E.VERDE, lw=2, label="Cadena forestal")
            ax.set_xticks(anios[::3] + ([anios[-1]] if anios[-1] not in anios[::3] else []))
            ax.legend(loc="lower center", bbox_to_anchor=(0.5, -0.28), ncol=2)
        return dib

    puntos = [
        f"En {u['anio']}, el cobre generó ${n(u['va_total'] / 1000, 0)} billones de valor agregado directo e indirecto ({pct(u['pct_va_pais'])} del total del país) y {pct(u['pct_rem_pais'])} de las remuneraciones.",
        f"La cadena forestal (silvicultura, madera, celulosa y papel, muebles) aporta {pct(v['pct_va_pais'])} del valor agregado, pero arrastra más actividad por cada peso producido (multiplicador {n(v['arrastre'], 2)} vs. {n(u['arrastre'], 2)} del cobre).",
        f"Por cada $100 que exporta, el cobre deja ${n(u['va_por_unidad'] * 100, 0)} de valor agregado en Chile; la cadena forestal, ${n(v['va_por_unidad'] * 100, 0)}.",
    ]
    return [Lamina(titulo=titulo, puntos=puntos, graficos=[Grafico("", linea("pct_exportaciones", "Participación en las exportaciones (%)")), Grafico("", linea("pct_va_pais", "Participación en el valor agregado del país (%)"))],
                   fuente="Banco Central de Chile, matrices insumo-producto 2008-2023 (cuentas por actividad, 111 sectores); cálculos propios con la inversa de Leontief. Hay cambios de base de cuentas nacionales en 2013 y 2018.")]
