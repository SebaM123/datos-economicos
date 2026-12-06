"""Ahorro previsional: patrimonio de los fondos de pensiones en relación al PIB."""

import pandas as pd

from config import estilo as E
from nucleo import graficos as G
from nucleo.lamina import Grafico, Lamina
from nucleo.textos import dia_mes, n, pct


def _f(iso):
    return f"{dia_mes(iso)} de {iso[:4]}"

PAISES = ["Islandia", "Países Bajos", "Australia", "Canadá", "Estados Unidos", "Reino Unido", "Chile", "Corea, República de", "Japón", "México", "Colombia", "España", "Alemania"]


def construir(ctx):
    p = ctx.json("pensiones")
    f = pd.to_datetime(p["fechas"])
    total = pd.Series(p["total"], index=f) / 1e6  # billones de pesos
    pct_bc = pd.Series({pd.to_datetime(d): v for d, v in p["bcch_pct_pib"]})
    f_ult = p["fechas"][-1]
    ult_bc_f, ult_bc = pct_bc.index[-1], pct_bc.iloc[-1]
    ocde = {x["nombre"]: x for x in p["ocde"]["paises"]}
    chl = ocde["Chile"]
    var12 = (total.iloc[-1] / total.iloc[-13] - 1) * 100
    titulo = f"Los fondos de pensiones suman ${n(total.iloc[-1], 0)} billones, cerca de {n(ult_bc, 0)}% del PIB"

    def g1(ax):
        G.preparar(ax, "Fondos de pensiones (% del PIB)", formato="%Y")
        x = pct_bc[pct_bc.index >= "2008-01-01"]
        G.linea(ax, x, E.AZUL)
        G.etiqueta_final(ax, x, E.AZUL, lambda v: n(v, 0))

    def g2(ax):
        G.preparar(ax, "Activos de pensiones, OCDE (% del PIB)", fechas=False)
        filas = sorted(((k, ocde[k].get("pf") or 0) for k in PAISES if k in ocde), key=lambda t: t[1])
        nombres = [k.replace(", República de", "") for k, _ in filas]
        ax.barh(nombres, [v for _, v in filas], color=[E.AMBAR if k == "Chile" else E.AZUL_CLARO for k, _ in filas], zorder=2)
        for i, (_, v) in enumerate(filas):
            ax.text(v + 2, i, n(v, 0), va="center", fontsize=8.5, color=E.TEXTO)
        ax.grid(axis="y", visible=False)

    puntos = [
        f"El patrimonio de los fondos de pensiones llegó a ${n(total.iloc[-1], 0)} billones al {_f(f_ult)} ({pct(var12, signo=True)} en 12 meses).",
        f"Equivale a {pct(ult_bc)} del PIB según el Banco Central (último dato oficial: {_f(ult_bc_f.strftime('%Y-%m-%d'))}); la OCDE lo sitúa en {pct(chl['pf'])} en {chl['pf_anio']}.",
        "Chile tiene un ahorro previsional alto para su nivel de ingreso, pero inferior al de Países Bajos, Australia o Canadá, que están sobre el 80% del PIB.",
    ]
    return [Lamina(titulo=titulo, puntos=puntos, graficos=[Grafico("", g1), Grafico("", g2)], fuente="Superintendencia de Pensiones (patrimonio de los fondos), Banco Central de Chile (% del PIB) y OCDE (Pension Markets in Focus); los años de la comparación pueden diferir.")]
