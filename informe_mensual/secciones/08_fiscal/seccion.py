"""Fiscal: déficit, deuda y ejecución del presupuesto."""

import pandas as pd

from config import estilo as E
from nucleo import graficos as G
from nucleo.lamina import Grafico, Lamina
from nucleo.textos import mes_anio, n, pct, pp

GASTO = ["21", "22", "23", "24", "25", "26", "29", "30", "31", "32", "33"]  # subtítulos de gasto sin servicio de la deuda ni aporte fiscal


def construir(ctx):
    b = ctx.json("balance")
    meses = pd.to_datetime(b["meses"])
    df = pd.DataFrame({"ing": b["ingresos"], "gas": b["gasto_total"], "bal": b["balance"]}, index=meses)
    por_anio = df.groupby(df.index.year).agg(["sum", "count"])
    anios = [a for a in por_anio.index if por_anio.loc[a, ("bal", "count")] == 12 and str(a) in b["pib"]]
    bal_pib = pd.Series({a: por_anio.loc[a, ("bal", "sum")] / b["pib"][str(a)] * 100 for a in anios})
    est = pd.Series({a: b["estructural"].get(str(a)) for a in anios}, dtype=float)
    ult = anios[-1]
    sig = ult + 1
    ytd = df[df.index.year == sig]
    ytd_prev = df[(df.index.year == ult) & (df.index.month <= (ytd.index.month.max() if len(ytd) else 0))]
    deu = ctx.json("deuda")
    f_deu = pd.to_datetime(deu["fechas"])
    bruta, neta = pd.Series(deu["bruta_gc"], index=f_deu), pd.Series(deu["neta_gc"], index=f_deu)
    p = ctx.json("presupuesto")
    y = p.get("ytd")
    ejec = None
    if y:
        suma = lambda d: sum(d.get(s, 0) for s in GASTO)  # noqa: E731
        ejec = suma(y["nacional"]["ej"]) / suma(y["nacional"]["lv"]) * 100
    titulo = f"El déficit fiscal de {ult} fue {n(abs(bal_pib[ult]), 1)}% del PIB y la deuda bruta llega a {n(bruta.iloc[-1], 1)}%"

    def g1(ax):
        G.preparar(ax, "Balance fiscal (% PIB; línea: estructural)", fechas=False)
        G.cero(ax)
        s = bal_pib[bal_pib.index >= 2010]
        ax.bar(range(len(s)), s.values, color=[E.VERDE if v >= 0 else E.ROJO for v in s.values], zorder=2)
        e = est.reindex(s.index)
        ax.plot(range(len(s)), e.values, color=E.TEXTO, marker="o", ms=4, lw=1.6, label="Estructural", zorder=5)
        ax.set_xticks(range(len(s))); ax.set_xticklabels([str(a)[2:] for a in s.index])
        ax.legend(loc="lower left")

    def g2(ax):
        G.preparar(ax, "Deuda del Gobierno Central (% del PIB)", formato="%Y")
        x, z = bruta[bruta.index >= "2012-01-01"], neta[neta.index >= "2012-01-01"]
        ax.axhline(45, color=E.ROJO, ls="--", lw=1); ax.text(x.index[0], 45.8, "Referencia: 45% del PIB", color=E.ROJO, fontsize=8.5)
        G.linea(ax, x, E.AZUL, "Bruta"); G.linea(ax, z, E.AMBAR, "Neta")
        G.etiqueta_final(ax, x, E.AZUL, lambda v: n(v, 1)); G.etiqueta_final(ax, z, E.AMBAR, lambda v: n(v, 1))
        ax.legend(loc="upper left", bbox_to_anchor=(0.0, 0.88))

    puntos = [
        f"En {ult} el balance efectivo fue {pct(bal_pib[ult], signo=True)} del PIB (ingresos {pct(df[df.index.year == ult]['ing'].sum() / b['pib'][str(ult)] * 100)}, gasto {pct(df[df.index.year == ult]['gas'].sum() / b['pib'][str(ult)] * 100)}); el estructural fue {pct(est[ult], signo=True)}.",
    ]
    if len(ytd):
        puntos.append(f"En {sig}, a {mes_anio(ytd.index.max().strftime('%Y-%m-%d'))}, el déficit acumulado es ${n(abs(ytd['bal'].sum()) / 1e6, 1)} billones, contra ${n(abs(ytd_prev['bal'].sum()) / 1e6, 1)} billones en el mismo período de {ult}.")
    puntos.append(f"La deuda bruta del Gobierno Central es {pct(bruta.iloc[-1])} del PIB ({mes_anio(deu['fechas'][-1])}) y la neta, {pct(neta.iloc[-1])}." + (f" El presupuesto de {y['anio']} lleva una ejecución de {pct(ejec)} del gasto vigente a {y['mes_nombre'].lower()}." if ejec else ""))
    return [Lamina(titulo=titulo, puntos=puntos, graficos=[Grafico("", g1), Grafico("", g2)], fuente="Banco Central de Chile (cuentas del sector público, base devengada) y Dipres (ejecución presupuestaria); cálculos propios.")]
