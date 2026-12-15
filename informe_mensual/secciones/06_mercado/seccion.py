"""Mercado: dólar, cobre, bolsas y tasa de política monetaria."""

import pandas as pd

from config import estilo as E
from nucleo import graficos as G
from nucleo.ayudas import ultimos, var_periodo
from nucleo.lamina import Grafico, Lamina
from estimaciones import tpm as tpm_
from nucleo.textos import n, pct


def construir(ctx):
    dolar, cobre = ctx.serie("tipo_cambio").dropna(), ctx.serie("cobre_precio").dropna()
    ipsa, sp = ctx.serie("ipsa").dropna(), ctx.serie("sp500").dropna()
    d30, c30, i30, s30 = (var_periodo(x) for x in (dolar, cobre, ipsa, sp))
    _, vix = ctx.ultimo("vix")
    ct = tpm_.ultimo_cambio(ctx.serie("tpm"))
    tpm = ct["nivel"]
    ef, eof_tpm = ctx.ultimo("eof_tpm_proxima_reunion")
    eof_t = ctx.serie("eof_tpm_proxima_reunion").dropna()
    eft = eof_t.index[-1].strftime("%Y-%m-%d")  # fecha de la última encuesta (puede ser posterior a la del dólar)
    edol, eof_dol = ctx.ultimo("eof_tipo_cambio_7d")
    titulo = f"El dólar {'sube' if d30 > 0 else 'baja'} {n(abs(d30), 1)}% en 30 días y el cobre {'sube' if c30 > 0 else 'cae'} {n(abs(c30), 1)}%"

    def serie(ax, s, titulo_g, color, fmt, meses=12):
        G.preparar(ax, titulo_g)
        x = ultimos(s, meses)
        G.linea(ax, x, color)
        G.etiqueta_final(ax, x, color, fmt)

    def g1(ax):
        serie(ax, dolar, "Dólar observado ($)", E.AZUL, lambda v: n(v, 0))

    def g2(ax):
        serie(ax, cobre, "Precio del cobre (US$/lb)", E.AMBAR, lambda v: n(v, 2))

    def g3(ax):
        G.preparar(ax, "Bolsas (base 100 hace 12 meses)")
        a, b = ultimos(ipsa, 12), ultimos(sp, 12)
        a, b = a / a.iloc[0] * 100, b / b.iloc[0] * 100
        G.linea(ax, a, E.VERDE, "IPSA"); G.linea(ax, b, E.AZUL, "S&P 500")
        G.etiqueta_final(ax, a, E.VERDE, lambda v: n(v, 0)); G.etiqueta_final(ax, b, E.AZUL, lambda v: n(v, 0), dy=8)
        ax.legend(loc="lower center", bbox_to_anchor=(0.5, -0.32), ncol=2)

    puntos = [
        f"El dólar cerró en ${n(dolar.iloc[-1], 0)} ({pct(d30, signo=True)} en 30 días); los operadores financieros esperaban ${n(eof_dol, 0)} a 7 días en su encuesta del {edol[8:10]}-{edol[5:7]}.",
        f"El cobre se ubicó en US${n(cobre.iloc[-1], 2)}/lb ({pct(c30, signo=True)} en 30 días), lo que presiona al peso y a los ingresos fiscales.",
        f"El IPSA varió {pct(i30, signo=True)} en 30 días y el S&P 500 {pct(s30, signo=True)}; el VIX está en {n(vix, 1)} puntos.",
        (f"El Consejo {'subió' if ct['nivel'] > ct['previo'] else 'bajó'} la TPM a {pct(tpm, 2)} (desde {pct(ct['previo'], 2)}), vigente desde el {ct['desde']:%d-%m}; "
         f"los operadores esperaban {pct(float(eof_t.iloc[-1]), 2)} en su encuesta del {eft[8:10]}-{eft[5:7]}.") if ct["reciente"]
        else f"La TPM sigue en {pct(tpm, 2)} y los operadores esperan que se mantenga en la próxima reunión ({pct(eof_tpm, 2)}).",
    ]
    return [Lamina(titulo=titulo, puntos=puntos, graficos=[Grafico("", g1), Grafico("", g2), Grafico("", g3)], fuente="Banco Central de Chile (dólar observado, cobre, TPM y Encuesta de Operadores Financieros) y Yahoo Finance (IPSA vía ETF, S&P 500, VIX).")]
