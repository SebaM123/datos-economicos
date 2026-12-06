"""Inversión: nowcast de la FBCF del trimestre en curso, cierre del año y comparación con el consenso."""

import numpy as np
import pandas as pd

from config import estilo as E
from nucleo import graficos as G
from nucleo.lamina import Grafico, Lamina, Tabla
from nucleo.textos import MESES, fecha, mes_anio, n, pct, pp, trimestre


def lamina_cbc(ctx):
    from estimaciones import inversion_cbc as ic
    cbc, nw = ctx.json("cbc"), ctx.json("nowcast_inversion")
    r = ic.estimar(cbc, nw)
    serie, d, aj = r["serie"], r["datos"], r["ajustes"]
    sig, act = r["anio_sig"], r["anio_sig"] - 1
    cons = nw["consenso_eee"].get(str(sig), {}).get("valor")
    sec = cbc["sectores_2027"]
    tot = serie[sig]
    titulo = f"El catastro de la CBC apunta a una inversión estable en {sig} (US${n(tot / 1000, 1)} mil millones)" + (f", lejos del {pct(cons, signo=True)} que espera el consenso" if cons is not None else "")

    def g1(ax):
        G.preparar(ax, "Inversión estimada por la CBC (US$ mil millones)", fechas=False)
        xs = list(serie.index)
        ax.bar(range(len(xs)), serie.values / 1000, color=[E.AZUL if a < act else E.AMBAR for a in xs], zorder=2, width=0.65)
        for i, v in enumerate(serie.values):
            ax.text(i, v / 1000 + 0.3, n(v / 1000, 1), ha="center", fontsize=8, color=E.TEXTO)
        ax.set_xticks(range(len(xs))); ax.set_xticklabels([str(a)[2:] for a in xs])
        ax.set_ylim(0, serie.max() / 1000 * 1.15)

    def g2(ax):
        G.preparar(ax, "Crecimiento anual: catastro CBC vs. FBCF (%)", fechas=False)
        G.cero(ax); ax.axvline(0, color=E.GRIS, lw=0.8)
        ax.scatter(d.cbc, d.fbcf, color=E.AZUL, s=36, zorder=4)
        for a, fila in d.iterrows():
            ax.annotate(str(a), (fila.cbc, fila.fbcf), textcoords="offset points", xytext=(5, 4), fontsize=8, color=E.TEXTO)
        xs = np.linspace(-20, 30, 20)
        for k, c, lab in (("todos", E.GRIS, "Ajuste, todos los años"), ("sin_pandemia", E.VERDE, "Ajuste sin 2020-2021")):
            ax.plot(xs, aj[k]["a"] + aj[k]["b"] * xs, color=c, lw=1.4, ls="--", label=lab)
        g27 = r["g_cbc"][sig]
        ax.axvline(g27, color=E.AMBAR, lw=1.6)
        ax.scatter([g27], [r["central"]], color=E.AMBAR, s=60, zorder=6, marker="D", label=f"Estimación {sig}")
        ax.set_xlabel("Variación anual del catastro CBC (%)", fontsize=9); ax.set_ylabel("Variación anual de la FBCF (%)", fontsize=9)
        ax.legend(loc="upper left", fontsize=8)

    top = sorted(sec.items(), key=lambda kv: -kv[1])
    puntos = [
        f"Al corte de septiembre, la CBC estima US${n(tot, 0)} millones de inversión en grandes proyectos para {sig}, {pct(r['g_cbc'][sig], signo=True)} respecto de {act} y {n(abs(tot / serie.max() - 1) * 100, 1)}% bajo el máximo de {int(serie.idxmax())}. La cartera 2026-2030 sumaba US${n(cbc['cartera_quinquenal'][-1]['monto'], 0)} millones en junio.",
        f"En {sig}, Energía ({n(top[0][1], 0)}) y Minería ({n(top[1][1], 0)} millones) lideran; la CBC dice que Minería modera su peso por cambios en los cronogramas de inicio y que recuperaría protagonismo desde 2028.",
        f"El catastro y la FBCF se mueven juntos (correlación {n(aj['todos']['corr'], 1)} en {aj['todos']['n']} años). Con esa relación, la FBCF de {sig} crecería entre {pct(min(r['pred_sig'].values()), signo=True)} y {pct(max(r['pred_sig'].values()), signo=True)} (central {pct(r['central'], signo=True)}), con un error de ±{n(r['banda'], 0)} puntos: es una orientación, no una estimación precisa.",
    ]
    return Lamina(titulo=titulo, puntos=puntos, graficos=[Grafico("", g1), Grafico("", g2)], fuente="Corporación de Bienes de Capital (catastro con corte al 30-09-2026, cifras ajustadas por tipo de cambio e IPC; 2026 y 2027 son proyecciones, en ámbar) y Banco Central de Chile (FBCF); cálculos propios.")


def construir(ctx):
    d = ctx.json("nowcast_inversion")
    nw = d["nowcast"]
    o_f, o_fm, o_fc = nw["objetivos"]["f"], nw["objetivos"]["fm"], nw["objetivos"]["fc"]
    anio = d["cierre_anio"]["anio"]
    cf = d["cierre_anio"]["f"]
    ce = d.get("consenso_eee", {})
    trim_txt = trimestre(nw["trimestre"])
    meses_c = nw["meses_conocidos"]
    hist = pd.Series({pd.Timestamp(f): v for f, v in d["historia"]["f"] if v is not None})
    hist = hist[hist.index >= "2018-01-01"]
    t_nw = pd.Timestamp(nw["trimestre"])

    cons = ce.get(str(anio), {}).get("valor")
    titulo = f"Inversión: estimamos {pct(o_f['central'], signo=True)} anual en el {trim_txt} y un cierre de {anio} en {pct(cf['central'], signo=True)}"
    if cons is not None:
        titulo += f", {n(abs(cf['central'] - cons), 1)} pp {'bajo' if cf['central'] < cons else 'sobre'} el consenso"

    def g1(ax):
        G.preparar(ax, "FBCF real: variación anual (%)", formato="%Y")
        G.cero(ax)
        ax.bar(hist.index, hist.values, width=70, color=E.AZUL_CLARO, label="Publicado", zorder=2)
        ax.bar([t_nw], [o_f["central"]], width=70, color=E.AMBAR, label=f"Estimación {trim_txt}", zorder=3)
        ax.vlines(t_nw, o_f["p10"], o_f["p90"], color=E.TEXTO, lw=1.6, zorder=4)
        for y in (o_f["p10"], o_f["p90"]):
            ax.hlines(y, t_nw - pd.Timedelta(days=22), t_nw + pd.Timedelta(days=22), color=E.TEXTO, lw=1.6, zorder=4)
        ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.1), ncol=3, fontsize=9)

    niv = pd.Series({pd.Timestamp(f): v for f, v in d["niveles"]["f"]})
    por_anio = niv.groupby(niv.index.year).agg(["sum", "count"])
    por_anio = por_anio[por_anio["count"] == 4]["sum"]
    crec = (por_anio.pct_change() * 100).dropna()
    crec = crec[crec.index >= 2019]

    def g2(ax):
        G.preparar(ax, f"FBCF: crecimiento anual y cierre de {anio} (%)", fechas=False)
        G.cero(ax)
        xs = list(crec.index) + [anio]
        ax.bar(range(len(crec)), crec.values, color=E.AZUL_CLARO, zorder=2, label="Publicado")
        k = len(crec)
        ax.bar([k], [cf["central"]], color=E.AMBAR, zorder=3, label="Estimación propia")
        ax.vlines(k, cf["p10"], cf["p90"], color=E.TEXTO, lw=1.6, zorder=4)
        for y in (cf["p10"], cf["p90"]):
            ax.hlines(y, k - 0.18, k + 0.18, color=E.TEXTO, lw=1.6, zorder=4)
        pts = [(xs.index(int(a)), c["valor"]) for a, c in ce.items() if int(a) in xs]
        sig = int(anio) + 1
        if str(sig) in ce:
            xs.append(sig); pts.append((len(xs) - 1, ce[str(sig)]["valor"]))
        if pts:
            ax.scatter([p[0] for p in pts], [p[1] for p in pts], marker="D", s=70, color=E.VERDE, edgecolor=E.TEXTO, zorder=6, label="Consenso (EEE)")
        ax.set_xticks(range(len(xs))); ax.set_xticklabels([str(x) for x in xs])
        ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.1), ncol=3, fontsize=9)

    msg_mes = "sin importaciones del trimestre aún" if meses_c == 0 else f"{meses_c} de 3 meses de importaciones"
    puntos = [
        f"La FBCF del {trimestre(nw['ultimo_publicado'])} cayó {pct(abs(d['historia']['f'][-1][1]))} anual; con {msg_mes} estimamos {pct(o_f['central'], signo=True)} en el {trim_txt} (banda 80%: {pct(o_f['p10'])} a {pct(o_f['p90'])}), con maquinaria y equipos en {pct(o_fm['central'], signo=True)} y construcción en {pct(o_fc['central'], signo=True)}.",
        f"El año {anio} cerraría en {pct(cf['central'], signo=True)} ({pct(cf['p10'])} a {pct(cf['p90'])})" + (f", frente a {pct(cons, signo=True)} que espera el consenso de la encuesta del Banco Central ({mes_anio(ce[str(anio)]['mes'])})." if cons is not None else "."),
    ]
    if cons is not None and cf["central"] < cons - 1:
        puntos.append("Para cerrar como el consenso, el último trimestre tendría que crecer bastante más de lo que sugieren las importaciones de bienes de capital, que vienen débiles desde abril.")
    l1 = Lamina(titulo=titulo, puntos=puntos, graficos=[Grafico("", g1), Grafico("", g2)],
                fuente="Banco Central de Chile (cuentas nacionales, importaciones de bienes de capital y Encuesta de Expectativas Económicas); estimación propia. Banda: ±1,28 veces el error histórico del método.")

    # lámina 2: indicador adelantado y confiabilidad del método
    imp = pd.DataFrame(d["importaciones_mensuales"], columns=["f", "v", "yoy"]); imp["f"] = pd.to_datetime(imp["f"]); imp = imp[imp["f"] >= imp["f"].iloc[-1] - pd.DateOffset(months=30)]
    ultimo_imp = imp.iloc[-1]

    def g3(ax):
        G.preparar(ax, "Importaciones de bienes de capital (US$ millones)")
        ax.bar(imp["f"], imp["v"], width=22, color=E.VERDE, alpha=0.8, zorder=2)
        ax2 = ax.twinx(); ax2.grid(False); ax2.spines["right"].set_visible(False)
        ax2.plot(imp["f"], imp["yoy"], color=E.AMBAR, lw=2, label="Variación anual (%, eje der.)")
        ax2.axhline(0, color=E.GRIS, lw=0.8); ax2.tick_params(length=0, labelsize=10); ax2.legend(loc="upper left")

    tb = d["backtest"]["tabla"]
    filas = []
    for k, nom in (("fm", "Maquinaria y equipos"), ("f", "FBCF total"), ("fc", "Construcción y obras")):
        filas.append([nom] + [f"{n(tb[k][str(m)]['rmse'], 1)} ({n(tb[k][str(m)]['rmse_ingenuo'], 1)})" for m in (0, 1, 2, 3)])
    tabla = Tabla("Error típico del método (pp)", ["Componente", "0 meses", "1 mes", "2 meses", "3 meses"], filas, anchos=[2.3, 1.25, 1.25, 1.25, 1.25], tam=10.5)
    p2 = [
        "Las importaciones de bienes de capital se conocen unas 6 semanas antes que la FBCF y explican casi todo el movimiento de la inversión en maquinaria y equipos (correlación de 0,95).",
        f"En {mes_anio(ultimo_imp['f'].strftime('%Y-%m-%d'))} fueron US${n(ultimo_imp['v'], 0)} millones ({pct(ultimo_imp['yoy'], signo=True)} anual, contra una base alta); un solo mes es ruidoso y por eso la banda es ancha.",
        "La construcción no mejora con las importaciones: el catastro de proyectos de la Corporación de Bienes de Capital (CBC) se usa como contraste en la lámina siguiente; faltan los despachos de cemento y los permisos de edificación.",
    ]
    l2 = Lamina(titulo="El método funciona bien para maquinaria y equipos, pero la construcción sigue pendiente", puntos=p2, graficos=[Grafico("", g3)], tablas=[tabla],
                fuente="Banco Central de Chile; estimación propia. Entre paréntesis: error de repetir el trimestre anterior. Backtest en tiempo real 2013-2026 sin 2020-2021, con ventana móvil de 40 trimestres.")
    return [l1, l2, lamina_cbc(ctx)]
