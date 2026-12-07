"""Mundo: EE.UU., tasas y dólar global, Europa y bolsas, y qué significa para Chile."""

import pandas as pd

from config import estilo as E
from nucleo import graficos as G
from nucleo.ayudas import ultimos, var_periodo
from nucleo.lamina import Grafico, Lamina, Tabla
from nucleo.textos import dia_mes, mes_anio, n, pct, pp


def _yoy(s: pd.Series, periodos: int) -> pd.Series:
    return (s / s.shift(periodos) - 1).mul(100).dropna()


def _cambio(s: pd.Series, dias: int = 30) -> float | None:
    s = s.dropna()
    ref = s[s.index <= s.index[-1] - pd.Timedelta(days=dias)]
    return None if ref.empty else float(s.iloc[-1] - ref.iloc[-1])


def _fecha(s: pd.Series) -> str:
    return f"{dia_mes(s.index[-1].strftime('%Y-%m-%d'))}"


def lamina_eeuu(ctx):
    des, nfp = ctx.serie("eeuu_desempleo"), ctx.serie("eeuu_empleo_no_agricola")
    ipc, pce = ctx.serie("eeuu_inflacion").dropna(), ctx.serie("eeuu_pce_interanual").dropna()
    pib = ctx.ultimo("eeuu_pib_trimestral")
    fed = ctx.ultimo("eeuu_fed_limite_superior")[1]
    conf = ctx.externo("confianza_consumidor_eeuu")
    f_nfp, v_nfp = ctx.ultimo("eeuu_empleo_no_agricola")
    f_pce, v_pce = ctx.ultimo("eeuu_pce_interanual")
    f_ipc, v_ipc = ctx.ultimo("eeuu_inflacion")
    d_pce = ctx.resumen("eeuu_pce_interanual")["delta"]
    titulo = (f"EE.UU.: la inflación vuelve a subir ({n(v_pce, 1)}% PCE en {mes_anio(f_pce).split(' de')[0]}) mientras el empleo se estanca" if d_pce > 0 and v_nfp < 50
              else f"EE.UU.: la inflación PCE está en {n(v_pce, 1)}% y el empleo cambió {n(v_nfp, 0)} mil en {mes_anio(f_nfp).split(' de')[0]}")

    def g1(ax):
        G.preparar(ax, "Empleos creados en el mes, EE.UU. (miles)")
        G.cero(ax)
        x = ultimos(nfp, 24)
        ax.bar(x.index, x.values, width=22, color=[E.AZUL if v >= 0 else E.ROJO for v in x.values], zorder=2)

    def g2(ax):
        G.preparar(ax, "Inflación de EE.UU. (variación anual, %)")
        a, b = ultimos(ipc, 36), ultimos(pce, 36)
        ax.axhline(2, color=E.GRIS, ls="--", lw=1)
        ax.text(a.index[0], 2.08, "Meta de la Fed: 2%", color=E.GRIS, fontsize=9)
        G.linea(ax, a, E.AMBAR, "IPC"); G.linea(ax, b, E.AZUL, "PCE")
        G.etiqueta_final(ax, a, E.AMBAR, lambda v: n(v, 1), dy=-10); G.etiqueta_final(ax, b, E.AZUL, lambda v: n(v, 1), dy=8)
        ax.legend(loc="upper left", bbox_to_anchor=(0.0, 0.9))

    puntos = [
        f"El PIB de EE.UU. creció {pct(pib[1])} anualizado en el trimestre {trim(pib[0])}; el desempleo es {pct(des.iloc[-1])} y la economía creó {n(v_nfp, 0)} mil empleos en {mes_anio(f_nfp).split(' de')[0]}.",
        f"La inflación PCE (la que mira la Fed) fue {pct(v_pce)} anual en {mes_anio(f_pce).split(' de')[0]} ({pp(d_pce)} en el mes) y el IPC, {pct(v_ipc)} en {mes_anio(f_ipc).split(' de')[0]}: sigue sobre la meta de 2%.",
        f"La Fed mantiene el límite superior de su tasa en {pct(fed, 2)}; la confianza del consumidor (U. de Michigan) está en {n(conf.iloc[-1], 0)} puntos, un nivel históricamente bajo.",
    ]
    return Lamina(titulo=titulo, puntos=puntos, graficos=[Grafico("", g1), Grafico("", g2)], fuente="BLS, BEA, Reserva Federal y Universidad de Michigan (vía FRED y Monitor); series con distinta fecha de último dato.")


def trim(iso: str) -> str:
    d = pd.Timestamp(iso)
    return f"{['I','II','III','IV'][(d.month - 1) // 3]} de {d.year}"


def lamina_tasas(ctx):
    u10, u2, curva = ctx.externo("ust10"), ctx.externo("ust2"), ctx.externo("curva_10_2")
    dol, brent, hy = ctx.externo("dolar_global"), ctx.externo("brent"), ctx.externo("spread_hy")
    fed = ctx.serie("eeuu_fed_limite_superior").dropna()
    d10 = _cambio(u10)
    titulo = f"Las tasas largas de EE.UU. {'suben' if d10 > 0 else 'bajan'} a {n(u10.iloc[-1], 2)}% y el petróleo Brent cotiza en US${n(brent.iloc[-1], 0)}"

    def g1(ax):
        G.preparar(ax, "Tasas en EE.UU. (%)")
        a, b = ultimos(u10, 12), ultimos(u2, 12)
        f = ultimos(fed, 12)
        ax.step(f.index, f.values, color=E.GRIS, lw=1.5, where="post", label="Fed")
        G.linea(ax, a, E.AZUL, "10 años"); G.linea(ax, b, E.AMBAR, "2 años")
        G.etiqueta_final(ax, a, E.AZUL, lambda v: n(v, 2)); G.etiqueta_final(ax, b, E.AMBAR, lambda v: n(v, 2), dy=-9)
        ax.legend(loc="lower center", bbox_to_anchor=(0.5, -0.36), ncol=3, fontsize=8)

    def serie(ax, s, titulo_g, color, fmt):
        G.preparar(ax, titulo_g)
        x = ultimos(s, 12)
        G.linea(ax, x, color); G.etiqueta_final(ax, x, color, fmt)

    puntos = [
        f"El bono del Tesoro a 10 años rinde {pct(u10.iloc[-1], 2)} ({pp(d10)} en 30 días) y el de 2 años, {pct(u2.iloc[-1], 2)}, por encima de la tasa de la Fed, señal de que el mercado espera tasas más altas.",
        f"La curva 10 años menos 2 años está en {n(curva.iloc[-1], 2)} puntos y el diferencial de bonos corporativos de alto riesgo, en {n(hy.iloc[-1], 2)}: no hay señales de estrés crediticio.",
        f"El dólar global ({_fecha(dol)}) {'se fortaleció' if _cambio(dol) > 0 else 'se debilitó'} {n(abs(var_periodo(dol)), 1)}% en 30 días; el Brent {'subió' if var_periodo(brent) > 0 else 'bajó'} {n(abs(var_periodo(brent)), 1)}%.",
    ]
    return Lamina(titulo=titulo, puntos=puntos, graficos=[Grafico("", g1), Grafico("", lambda ax: serie(ax, dol, "Dólar global (índice)", E.VERDE, lambda v: n(v, 1))), Grafico("", lambda ax: serie(ax, brent, "Petróleo Brent (US$/barril)", E.ROJO, lambda v: n(v, 0)))],
                  fuente="FRED (Reserva Federal de St. Louis): rendimientos del Tesoro, índice del dólar frente a monedas de socios comerciales, Brent y diferenciales de bonos; Reserva Federal.")


def lamina_mundo(ctx):
    hicp, pib, bce = ctx.externo("hicp_euro"), ctx.externo("pib_euro"), ctx.externo("bce_depo")
    inf = _yoy(hicp, 12)
    pib_y = _yoy(pib, 4)
    sp = ctx.serie("sp500")
    indices = {"S&P 500": (sp, E.AZUL), "Euro Stoxx 50": (ctx.externo("euro_stoxx"), E.AMBAR), "Nikkei": (ctx.externo("nikkei"), E.ROJO), "Shanghai": (ctx.externo("shanghai"), E.GRIS), "Emergentes": (ctx.externo("emergentes"), E.VERDE)}
    var = {k: var_periodo(s, 365) for k, (s, _) in indices.items()}
    mejor = max(var, key=var.get)
    titulo = f"En Europa la inflación es {n(inf.iloc[-1], 1)}% y el BCE mantiene su tasa en {n(bce.iloc[-1], 1)}%; en 12 meses destaca {mejor}"

    def g1(ax):
        G.preparar(ax, "Bolsas del mundo (base 100 hace 12 meses)")
        for k, (s, c) in indices.items():
            x = ultimos(s, 12)
            x = x / x.iloc[0] * 100
            G.linea(ax, x, c, k)
        ax.axhline(100, color=E.GRIS, lw=0.8)
        ax.legend(loc="lower center", bbox_to_anchor=(0.5, -0.36), ncol=3, fontsize=8)

    def g2(ax):
        G.preparar(ax, "Zona euro: inflación anual y tasa del BCE (%)")
        a, b = ultimos(inf, 24), ultimos(bce.resample("MS").last(), 24)
        ax.axhline(2, color=E.GRIS, ls="--", lw=1)
        G.linea(ax, a, E.AMBAR, "Inflación"); ax.step(b.index, b.values, color=E.AZUL, lw=2, where="post", label="Tasa de depósito del BCE")
        G.etiqueta_final(ax, a, E.AMBAR, lambda v: n(v, 1))
        ax.set_xlim(a.index[0], a.index[-1] + pd.Timedelta(days=40))
        ax.legend(loc="lower center", bbox_to_anchor=(0.5, -0.36), ncol=2, fontsize=8)

    puntos = [
        f"La inflación de la zona euro es {pct(inf.iloc[-1])} anual ({mes_anio(inf.index[-1].strftime('%Y-%m-%d')).split(' de')[0]}) y el PIB crece {pct(pib_y.iloc[-1])} en 12 meses ({trim(pib_y.index[-1].strftime('%Y-%m-%d'))}).",
        "Variación de las bolsas en 12 meses: " + ", ".join(f"{k} {pct(v, 0, signo=True)}" for k, v in var.items()) + ".",
    ]
    return Lamina(titulo=titulo, puntos=puntos, graficos=[Grafico("", g1), Grafico("", g2)], fuente="Eurostat y Banco Central Europeo (vía FRED); Yahoo Finance (índices bursátiles, el emergente es el ETF EEM). No se incluyen datos de actividad de China, que no tienen fuente abierta confiable en este informe.")


def lamina_chile(ctx):
    cobre, brent, u10 = ctx.serie("cobre_precio").dropna(), ctx.externo("brent"), ctx.externo("ust10")
    dol, vix, sp = ctx.externo("dolar_global"), ctx.serie("vix").dropna(), ctx.serie("sp500").dropna()
    filas, colores = [], {}
    def fila(nombre, valor, cambio, canal, tono=None):
        filas.append([nombre, valor, cambio, canal])
        if tono:
            colores[(len(filas) - 1, 2)] = tono
    c = var_periodo(cobre); b = var_periodo(brent); d = var_periodo(dol); v = _cambio(vix); t = _cambio(u10); s = var_periodo(sp)
    fila("Cobre (US$/lb)", n(cobre.iloc[-1], 2), pct(c, 1, signo=True), "Exportaciones, ingresos fiscales y peso chileno", E.VERDE if c > 0 else E.ROJO)
    fila("Petróleo Brent (US$/barril)", n(brent.iloc[-1], 0), pct(b, 1, signo=True), "Combustibles, IPC y balanza comercial", E.ROJO if b > 0 else E.VERDE)
    fila("Dólar global (índice)", n(dol.iloc[-1], 1), pct(d, 1, signo=True), "Un dólar fuerte presiona al peso", E.ROJO if d > 0 else E.VERDE)
    fila("Bono del Tesoro a 10 años (%)", n(u10.iloc[-1], 2), f"{pp(t)}", "Costo de financiamiento externo y tasas locales largas", E.ROJO if t > 0 else E.VERDE)
    fila("VIX (puntos)", n(vix.iloc[-1], 1), f"{'+' if v > 0 else '−'}{n(abs(v), 1)}", "Apetito por riesgo: flujos hacia emergentes", E.ROJO if v > 0 else E.VERDE)
    fila("S&P 500 (puntos)", n(sp.iloc[-1], 0), pct(s, 1, signo=True), "Termómetro de la bolsa global y del IPSA", E.VERDE if s > 0 else E.ROJO)
    nota = [k for k, x in (("el cobre", c), ("el Brent", b), ("el dólar global", d)) if abs(x) > 5]
    titulo = "Qué significa para Chile: " + (f"{' y '.join(nota)} se movieron más de 5% en 30 días" if nota else "el entorno externo se movió poco en 30 días")
    puntos = ["Los colores muestran si el cambio de los últimos 30 días es favorable (verde) o desfavorable (rojo) para la economía chilena, según el canal indicado."]
    t = Tabla("Variables externas y su canal hacia Chile (cambio en 30 días)", ["Variable", "Último", "Cambio", "Canal"], filas, anchos=[2.8, 1.0, 1.1, 4.0], colores_celda=colores, resaltar_columnas=[1], tam=11)
    return Lamina(titulo=titulo, puntos=puntos, tablas=[t], fuente="Banco Central de Chile (cobre), FRED y Yahoo Finance. La clasificación favorable/desfavorable es una simplificación propia.")


def lamina_china(ctx):
    cli, conf = ctx.externo("china_indicador_lider").dropna(), ctx.externo("china_confianza_industria").dropna()
    imp, exp = ctx.externo("china_importaciones").dropna(), ctx.externo("china_exportaciones").dropna()
    viv = ctx.externo("china_vivienda_real").dropna()
    cobre = ctx.serie("cobre_precio_interanual").dropna()
    yi, ye, yv = _yoy(imp, 12), _yoy(exp, 12), _yoy(viv, 4)
    meses_baja = 0
    for a, b in zip(cli.values[::-1][:-1], cli.values[::-1][1:]):
        if a < b:
            meses_baja += 1
        else:
            break
    f_cli = mes_anio(cli.index[-1].strftime("%Y-%m-%d")).split(" de")[0]
    f_imp = mes_anio(imp.index[-1].strftime("%Y-%m-%d")).split(" de")[0]
    bajo = cli.iloc[-1] < 100
    titulo = (f"China: el indicador líder está {'bajo' if bajo else 'sobre'} su tendencia ({n(cli.iloc[-1], 1)}) y sus importaciones en dólares suben {n(yi.iloc[-1], 0)}% anual" if abs(yi.iloc[-1]) > 10
              else f"China: el indicador líder de la OCDE está en {n(cli.iloc[-1], 1)} y sus importaciones en dólares varían {pct(yi.iloc[-1], signo=True)} anual")

    def g1(ax):
        G.preparar(ax, "China: indicador líder de la OCDE (100 = tendencia)")
        x = ultimos(cli, 48)
        ax.axhline(100, color=E.GRIS, ls="--", lw=1)
        G.linea(ax, x, E.AZUL, "Indicador líder")
        G.etiqueta_final(ax, x, E.AZUL, lambda v: n(v, 1), dy=-10)

    def g2(ax):
        G.preparar(ax, "China: importaciones y cobre (variación anual, %)")
        G.cero(ax)
        a, b = ultimos(yi, 24), ultimos(cobre, 24)
        G.linea(ax, a, E.AZUL, "Importaciones de China (valor)"); G.linea(ax, b, E.AMBAR, "Precio del cobre")
        ax.legend(loc="upper left", fontsize=8)

    cobre_imp = cobre[cobre.index <= imp.index[-1]].iloc[-1]  # cobre del mismo mes que el último dato de importaciones
    puntos = [
        f"El indicador líder compuesto de la OCDE para China fue {n(cli.iloc[-1], 1)} en {f_cli} ({'bajo' if bajo else 'sobre'} 100, su tendencia), tras {meses_baja} meses seguidos de {'caída' if meses_baja else 'cambio'}; la confianza de la industria manufacturera, medida en encuestas, está en {n(conf.iloc[-1], 1)} (0 es neutral). Los precios reales de la vivienda cayeron {n(abs(yv.iloc[-1]), 1)}% anual en el trimestre {trim(viv.index[-1].strftime('%Y-%m-%d'))}.",
        f"Las importaciones de China medidas en dólares crecieron {pct(yi.iloc[-1], signo=True)} anual en {f_imp} y las exportaciones {pct(ye.iloc[-1], signo=True)}. Es valor, no volumen: coincide con un cobre {pct(cobre_imp, signo=True)} anual ese mes, y estas series no permiten separar precio de cantidad.",
        "Las señales se contradicen: el indicador líder y la vivienda apuntan a debilidad, el comercio en dólares a fortaleza. Faltan PIB, producción industrial, ventas minoristas y PMI: FRED discontinuó esas series y la copia del Buró Nacional de Estadísticas que agrega DBnomics está desactualizada desde marzo de 2026. China es el principal destino de las exportaciones chilenas.",
    ]
    return Lamina(titulo=titulo, puntos=puntos, graficos=[Grafico("", g1), Grafico("", g2)],
                  fuente="OCDE, FMI/OCDE (estadísticas de comercio) y BIS, vía FRED, y Banco Central de Chile (cobre). El indicador líder es un resumen estadístico de señales adelantadas, no una medición del PIB.")


def construir(ctx):
    return [f(ctx) for f in (lamina_eeuu, lamina_tasas, lamina_mundo, lamina_china, lamina_chile)]
