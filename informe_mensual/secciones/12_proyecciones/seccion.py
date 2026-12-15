"""Proyecciones: estimaciones propias de PIB, inflación e inversión frente al consenso de mercado, y cómo se evalúan."""

import numpy as np
import pandas as pd

from config import estilo as E
from estimaciones import tpm as tpm_
from estimaciones.resultados import calcular
from nucleo import graficos as G
from nucleo.ayudas import ultimos
from nucleo.lamina import Grafico, Lamina, Tabla
from nucleo.textos import mes_anio, n, pct, pp

M = lambda f: pd.Timestamp(f)  # noqa: E731


def _rango(c, banda, dec=1):
    return f"{n(c, dec)}%  ({n(c - banda, dec)} a {n(c + banda, dec)})"


def _previo(ctx, id_):
    p = ctx.previa
    if p is None:
        return None
    try:
        return p.ultimo(id_)[1]
    except Exception:
        return None


def lamina_tabla(ctx, r):
    nc = ctx.json("nowcast_inversion")
    a_actual, a_prox = r["pib"]["anio"], r["pib"]["anio"] + 1
    cons = nc["consenso_eee"]
    cierre = nc["cierre_anio"]["f"]
    from estimaciones import inversion_cbc as ic
    cbc_ = ic.estimar(ctx.json("cbc"), nc)
    eee_a, eee_p = ctx.ultimo("eee_pib_actual")[1], ctx.ultimo("eee_pib_proximo")[1]
    inf_ = r["inflacion"]
    tp = r["tpm"]
    ct = tpm_.ultimo_cambio(ctx.serie("tpm"))
    dic, f12 = pd.Timestamp(a_actual, 12, 1), inf_["anual"].index[-2]  # el penúltimo mes de la trayectoria es 12 meses después del último dato
    f12 = inf_["origen"] + pd.DateOffset(months=13)
    filas = [
        [f"PIB {a_actual}", f"{n(eee_a, 1)}%", _rango(r["pib"]["actual"], r["pib"]["banda_actual"])],
        [f"PIB {a_prox}", f"{n(eee_p, 1)}%", _rango(r["pib"]["siguiente"], r["pib"]["banda_siguiente"])],
        *[[f"{NOMB[c]} {a}", "—", _rango(r["demanda"][c][k], r["demanda"][c]["banda_" + k])] for c, a, k in (("consumo_privado", a_actual, "actual"), ("consumo_privado", a_prox, "siguiente"), ("consumo_gobierno", a_actual, "actual"),
                                                                                                                ("consumo_gobierno", a_prox, "siguiente"), ("exportaciones", a_actual, "actual"), ("exportaciones", a_prox, "siguiente"))],
        [f"Inflación (IPC) a diciembre de {a_actual}", "—", _rango(inf_["anual"][dic], inf_["banda"][dic])],
        [f"Inflación (IPC) a {mes_anio(f12.strftime('%Y-%m-%d')).replace(' de ', ' ')}", f"{n(inf_['eof'], 1)}%", _rango(inf_["anual"][f12], inf_["banda"][f12])],
        [f"Inversión (FBCF) {a_actual}", f"{n(cons[str(a_actual)]['valor'], 1)}%", f"{n(cierre['central'], 1)}%  ({n(cierre['p10'], 1)} a {n(cierre['p90'], 1)})"],
        [f"Inversión (FBCF) {a_prox} (contraste con el catastro CBC)", f"{n(cons[str(a_prox)]['valor'], 1)}%", f"{n(cbc_['central'], 1)}%  ({n(cbc_['central'] - cbc_['banda'], 1)} a {n(cbc_['central'] + cbc_['banda'], 1)})"],
        ["TPM tras la reunión del 15 de diciembre (ya decidida)", f"{n(ctx.ultimo('eof_tpm_proxima_reunion')[1], 2)}%", f"{n(ct['nivel'], 2)}%  (dato)"] if ct["reciente"] else
        ["TPM en la próxima reunión", f"{n(ctx.ultimo('eof_tpm_proxima_reunion')[1], 2)}%", f"{n(tp['trayectoria'].iloc[0], 2)}%  ({n(tp['trayectoria'].iloc[0] - tp['banda'][tp['trayectoria'].index[0]], 2)} a {n(tp['trayectoria'].iloc[0] + tp['banda'][tp['trayectoria'].index[0]], 2)})"],
        [f"TPM a diciembre de {a_prox}", "—", f"{n(tp['trayectoria'].iloc[-1], 2)}%  ({n(tp['trayectoria'].iloc[-1] - tp['banda'][tp['trayectoria'].index[-1]], 1)} a {n(tp['trayectoria'].iloc[-1] + tp['banda'][tp['trayectoria'].index[-1]], 1)})"],
    ]
    dp = r["pib"]["actual"] - eee_a
    puntos = [
        f"Nuestro PIB {a_actual} es {pct(r['pib']['actual'], signo=True)}, {n(abs(dp), 1)} puntos {'bajo' if dp < 0 else 'sobre'} el consenso ({pct(eee_a, signo=True)}); para {a_prox} estimamos {pct(r['pib']['siguiente'], signo=True)} contra {pct(eee_p, signo=True)} del mercado.",
        f"En inflación esperamos {pct(inf_['anual'][dic])} a diciembre ({pp(inf_['anual'][dic] - ctx.ultimo('ipc_interanual')[1])} respecto de octubre); a 12 meses coincidimos con el mercado porque nuestra tendencia converge a sus expectativas.",
        (f"El Consejo subió la TPM a {pct(ct['nivel'], 2)}, sobre el {pct(ctx.ultimo('eof_tpm_proxima_reunion')[1], 2)} que esperaba el mercado; nuestra regla histórica implica {pct(tp['trayectoria'].iloc[-1], 2)} a fines de {tp['trayectoria'].index[-1].year}. "
         "Entre paréntesis, banda de 80% según el error histórico de cada método.") if ct["reciente"] and ct["nivel"] > ct["previo"] else
        f"La TPM debería mantenerse cerca de {pct(tp['trayectoria'].iloc[0], 2)} (el mercado también espera {pct(ctx.ultimo('eof_tpm_proxima_reunion')[1], 2)}). Entre paréntesis, banda de 80% según el error histórico de cada método.",
    ]
    cols, anchos, res = ["Variable", "Consenso de mercado", "Estimación propia"], [3.9, 1.8, 3.1], [2]
    if ctx.previa is not None:
        cols.insert(1, "Edición anterior"); anchos.insert(1, 1.4)
        filas = [[f[0], "—", f[1], f[2]] for f in filas]; res = [3]
    t = Tabla("Consenso de mercado y estimación propia (variación anual)", cols, filas, anchos=anchos, resaltar_columnas=res, tam=9.5)
    return Lamina(titulo=f"Estimamos PIB {pct(r['pib']['actual'], signo=True)} para {a_actual}, inflación de {pct(inf_['anual'][dic])} a diciembre y TPM en {pct(tp['trayectoria'].iloc[-1], 2)} a fin de {tp['trayectoria'].index[-1].year}", puntos=puntos, tablas=[t],
                  fuente="Banco Central de Chile (Encuestas de Expectativas Económicas y de Operadores Financieros) y estimaciones propias con datos hasta el último publicado.")


def lamina_pib(ctx, r):
    p = r["pib"]
    I = ctx.serie("imacec_interanual").dropna()
    tray = p["trayectoria"]
    banda = pd.Series(p["banda_mensual"])
    a0 = p["anio"]
    eee = {a0: ctx.ultimo("eee_pib_actual")[1], a0 + 1: ctx.ultimo("eee_pib_proximo")[1]}
    titulo = f"Estimamos un PIB de {n(p['actual'], 1)}% en {a0} y {n(p['siguiente'], 1)}% en {a0 + 1}"

    def g1(ax):
        G.preparar(ax, "IMACEC: variación anual (%) y estimación propia")
        G.cero(ax)
        x = ultimos(I, 30)
        G.linea(ax, x, E.AZUL, "Observado")
        y = pd.concat([x.iloc[-1:], tray])
        ax.fill_between(tray.index, tray - banda, tray + banda, color=E.AMBAR, alpha=0.2, lw=0, label="Banda 80%")
        ax.plot(y.index, y.values, color=E.AMBAR, lw=2.2, ls="--", label="Estimación")
        ax.legend(loc="lower center", bbox_to_anchor=(0.5, -0.32), ncol=3, fontsize=8)

    def g2(ax):
        G.preparar(ax, "Crecimiento anual del PIB (%)", fechas=False)
        G.cero(ax)
        anios = list(p["anual_observado"]) + [a0, a0 + 1]
        vals = list(p["anual_observado"].values()) + [p["actual"], p["siguiente"]]
        cols = [E.AZUL] * len(p["anual_observado"]) + [E.AMBAR, E.AMBAR]
        ax.bar(range(len(anios)), vals, color=cols, width=0.6, zorder=2)
        for i, (a, b) in enumerate(((a0, p["banda_actual"]), (a0 + 1, p["banda_siguiente"]))):
            j = len(p["anual_observado"]) + i
            ax.errorbar(j, vals[j], yerr=b, color=E.TEXTO, capsize=4, lw=1.4, zorder=5)
            ax.scatter([j + 0.32], [eee[a]], marker="D", color=E.GRIS, s=34, zorder=6, label="Consenso (EEE)" if i == 0 else None)
        for i, v in enumerate(vals):
            ax.text(i - (0.38 if i >= len(vals) - 2 else 0.0), v + (0.15 if v >= 0 else -0.5), n(v, 1), ha="center", fontsize=9, color=E.TEXTO, zorder=7)
        ax.set_xticks(range(len(anios))); ax.set_xticklabels([str(a) for a in anios])
        ax.legend(loc="lower center", bbox_to_anchor=(0.5, -0.32), ncol=1, fontsize=8)

    ult = I.iloc[-1]
    puntos = [
        f"El IMACEC de {mes_anio(p['origen'].strftime('%Y-%m-%d')).split(' de')[0]} cayó {n(abs(ult), 1)}% anual. Con ese dato, estimamos {pct(tray.iloc[0], signo=True)} para noviembre y {pct(tray.iloc[1], signo=True)} para diciembre, lo que deja el año en {pct(p['actual'], signo=True)}.",
        f"Para {a0 + 1} proyectamos una recuperación gradual, a {pct(tray.iloc[-1], signo=True)} anual hacia diciembre, que promedia {pct(p['siguiente'], signo=True)} en el año.",
        f"Método: el IMACEC de los últimos tres meses predice el de los meses siguientes (reversión parcial hacia el crecimiento típico). La barra vertical es la banda de 80%; los rombos, el consenso.",
    ]
    return Lamina(titulo=titulo, puntos=puntos, graficos=[Grafico("", g1), Grafico("", g2)], fuente="Banco Central de Chile (IMACEC y Encuesta de Expectativas Económicas); estimación propia. El crecimiento anual se calcula con el IMACEC y puede diferir levemente del PIB oficial.")


def lamina_inflacion(ctx, r):
    q = r["inflacion"]
    ipc = ctx.serie("ipc_interanual").dropna()
    mens = ctx.serie("ipc_mensual").dropna()
    a, b = q["anual"], pd.Series(q["banda"])
    b_anual = b.reindex(a.index)
    a0 = r["pib"]["anio"]
    dic = pd.Timestamp(a0, 12, 1)
    m1 = q["mensual"].iloc[0]
    sobre = a[a > 4]
    titulo = f"Esperamos IPC de {n(m1, 1)}% en {mes_anio(q['mensual'].index[0].strftime('%Y-%m-%d')).split(' de')[0]} y una inflación de {n(a[dic], 1)}% a diciembre, antes de bajar a {n(a.iloc[-1], 1)}% en {a.index[-1].year}"

    def g1(ax):
        G.preparar(ax, "IPC: variación anual (%) y estimación propia")
        x = ultimos(ipc, 30)
        ax.axhline(3, color=E.GRIS, ls="--", lw=1); ax.text(x.index[0], 3.08, "Meta 3%", color=E.GRIS, fontsize=9)
        G.linea(ax, x, E.AZUL, "Observado")
        y = pd.concat([x.iloc[-1:], a])
        ax.fill_between(a.index, a - b_anual, a + b_anual, color=E.AMBAR, alpha=0.2, lw=0, label="Banda 80%")
        ax.plot(y.index, y.values, color=E.AMBAR, lw=2.2, ls="--", label="Estimación")
        ax.legend(loc="lower center", bbox_to_anchor=(0.5, -0.32), ncol=3, fontsize=8)

    def g2(ax):
        G.preparar(ax, "IPC: variación mensual (%), observada y estimada")
        G.cero(ax)
        o, e = ultimos(mens, 12), q["mensual"]
        ax.bar(o.index, o.values, width=22, color=E.AZUL, label="Observado", zorder=2)
        ax.bar(e.index, e.values, width=22, color=E.AMBAR, label="Estimación", zorder=2)
        ax.legend(loc="lower center", bbox_to_anchor=(0.5, -0.32), ncol=2, fontsize=8)

    puntos = [
        f"Para {mes_anio(q['mensual'].index[0].strftime('%Y-%m-%d')).split(' de')[0]} (dato que se publica en los próximos días) estimamos {n(m1, 1)}% mensual y {pct(a.iloc[0])} anual; para diciembre, {pct(a[dic])}.",
        f"La inflación anual {'supera 4% hasta ' + mes_anio(sobre.index[-1].strftime('%Y-%m-%d')) + ' y ' if len(sobre) else ''}converge hacia {pct(a.iloc[-1])} a fines de {a0 + 1}, en línea con las expectativas de los operadores ({pct(q['eof'])} a 12 meses).",
        "Método: patrón estacional de cada mes más una tendencia que parte en el ritmo reciente y converge a las expectativas; el dólar y el petróleo no mejoraron la predicción, por eso no se usan.",
    ]
    return Lamina(titulo=titulo, puntos=puntos, graficos=[Grafico("", g1), Grafico("", g2)], fuente="INE (IPC) y Banco Central de Chile (Encuesta de Operadores Financieros); estimación propia. Banda: ±1,28 veces el error típico en períodos normales (sin marzo de 2021 a septiembre de 2023).")


def lamina_tpm(ctx, r):
    q = r["tpm"]
    t = ctx.serie("tpm").dropna()
    t = t.resample("MS").last()
    d = q["datos"]
    tray = q["trayectoria"]
    banda = pd.Series(q["banda"])
    eof_r = ctx.ultimo("eof_tpm_proxima_reunion")[1]
    fin = tray.iloc[-1]
    sube = fin - q["tpm"]
    ct = tpm_.ultimo_cambio(ctx.serie("tpm"))
    if ct["reciente"] and abs(fin - q["tpm"]) >= 0.125:
        titulo = f"Tras {'subir' if ct['nivel'] > ct['previo'] else 'bajar'} a {n(ct['nivel'], 2)}%, la regla histórica apunta a una TPM de {n(fin, 2)}% a fines de {tray.index[-1].year}"
    else:
        titulo = f"La TPM debería mantenerse en torno a {n(tray.iloc[0], 2)}%: no vemos motivos para cambios en el corto plazo"
    infl, act = ctx.ultimo("ipc_interanual"), ctx.ultimo("imacec_interanual")

    def g1(ax):
        G.preparar(ax, "TPM (%) y estimación propia")
        x = ultimos(t, 36)
        ax.step(x.index, x.values, where="post", color=E.AZUL, lw=2.2, label="Observada")
        y = pd.concat([x.iloc[-1:], tray])
        ax.fill_between(tray.index, tray - banda, tray + banda, color=E.AMBAR, alpha=0.2, lw=0, label="Banda 80%")
        ax.plot(y.index, y.values, color=E.AMBAR, lw=2.2, ls="--", label="Estimación")
        ax.legend(loc="lower center", bbox_to_anchor=(0.5, -0.32), ncol=3, fontsize=8)

    def g2(ax):
        G.preparar(ax, "TPM real esperada (pp)")
        x = d["real"][d.index >= pd.Timestamp("2014-01-01")].dropna()
        G.cero(ax)
        ax.axhline(q["media_real"], color=E.GRIS, ls="--", lw=1)
        ax.text(x.index[0], q["media_real"] + 0.9, f"Promedio 2012-2019: {n(q['media_real'], 1)}", color=E.GRIS, fontsize=8.5)
        G.linea(ax, x, E.AZUL)
        G.etiqueta_final(ax, x, E.AZUL, lambda v: n(v, 1))

    puntos = [
        (f"El Consejo {'subió' if ct['nivel'] > ct['previo'] else 'bajó'} la TPM de {pct(ct['previo'], 2)} a {pct(ct['nivel'], 2)} el {ct['desde'] - pd.Timedelta(days=1):%d-%m} (rige desde el {ct['desde']:%d-%m}); los operadores esperaban {pct(eof_r, 2)}."
         if ct["reciente"] else f"La TPM está en {pct(q['tpm'], 2)} desde {mes_anio(ct['desde'].strftime('%Y-%m-%d'))}.") +
        f" Descontada la inflación esperada ({pct(d['eof'].iloc[-1])}), la tasa real es {n(q['real'], 1)} puntos, algo sobre su promedio de 2012-2019 ({n(q['media_real'], 1)}): una postura levemente restrictiva.",
        f"Con esa postura, la regla histórica implica una TPM de {pct(tray.iloc[0], 2)} en enero y {pct(fin, 2)} a fines de {tray.index[-1].year}: {'sin cambios' if abs(sube) < 0.125 else ('recortes graduales' if sube < 0 else 'alzas')}. Es el reflejo de una tasa real sobre su promedio, no un anuncio de la decisión del Consejo.",
        f"Las señales son contrapuestas: la inflación es {pct(infl[1])} (sobre la meta) y el IMACEC cae {n(abs(act[1]), 1)}% anual. La regla no incorpora la discusión del Consejo ni su comunicación.",
    ]
    return Lamina(titulo=titulo, puntos=puntos, graficos=[Grafico("", g1), Grafico("", g2)], fuente="Banco Central de Chile (TPM y Encuesta de Operadores Financieros); estimación propia. Banda: ±1,28 veces el error típico en períodos normales; no es un pronóstico de la decisión del Consejo.")


def _tri(f):
    f = pd.Timestamp(f)
    return f"{(f.month - 1) // 3 + 1}T {f.year}"


def _lamina_demanda(ctx, r, comps, titulo, extra):
    d = r["demanda"]
    a0 = d["anio"]
    ult = d["ultimo_q"]

    def grafico(comp, nombre):
        c = d[comp]

        def g(ax):
            G.preparar(ax, f"{nombre}: variación anual por trimestre (%)")
            G.cero(ax)
            x = c["yoy_observado"].iloc[-10:]
            G.linea(ax, x, E.AZUL, "Observado")
            tray = c["proyectado"]
            b = pd.Series(c["banda_q"])
            ax.fill_between(tray.index, tray - b, tray + b, color=E.AMBAR, alpha=0.2, lw=0, label="Banda 80%")
            y = pd.concat([x.iloc[-1:], tray])
            ax.plot(y.index, y.values, color=E.AMBAR, lw=2.2, ls="--", label="Estimación")
            ax.legend(loc="lower center", bbox_to_anchor=(0.5, -0.32), ncol=3, fontsize=8)
        return Grafico("", g)

    def rango(c, k):
        v, b = d[c][k], d[c]["banda_" + k]
        return f"{pct(v, signo=True)} ({n(v - b, 1)} a {n(v + b, 1)})"

    def ult_q(c):
        return pct(d[c]["yoy_observado"].iloc[-1], signo=True)

    puntos = extra(d, a0, ult, rango, ult_q)
    return Lamina(titulo=titulo(d, a0), puntos=puntos, graficos=[grafico(c, NOMB[c]) for c in comps],
                  fuente="Banco Central de Chile (cuentas nacionales trimestrales, volumen encadenado) y estimación propia. Banda de 80%: ±1,28 veces el error típico histórico por horizonte; el anual se calcula con la suma de trimestres.")


NOMB = {"consumo_privado": "Consumo privado", "consumo_gobierno": "Consumo del gobierno", "exportaciones": "Exportaciones", "importaciones": "Importaciones"}


def lamina_consumo(ctx, r):
    def titulo(d, a0):
        c, g = d["consumo_privado"], d["consumo_gobierno"]
        return f"Estimamos consumo privado de {pct(c['actual'], signo=True)} en {a0} y {pct(c['siguiente'], signo=True)} en {a0 + 1}; gasto del gobierno, {pct(g['actual'], signo=True)} y {pct(g['siguiente'], signo=True)}"

    def puntos(d, a0, ult, rango, ult_q):
        c, g = d["consumo_privado"], d["consumo_gobierno"]
        return [
            f"En el {_tri(ult)} el consumo privado varió {ult_q('consumo_privado')} anual y el del gobierno {ult_q('consumo_gobierno')}. Con el PIB que estimamos, {a0} cierra en {rango('consumo_privado', 'actual')} el privado y {rango('consumo_gobierno', 'actual')} el del gobierno.",
            f"Para {a0 + 1}, la diferencia con el PIB vuelve a su promedio histórico: {rango('consumo_privado', 'siguiente')} el privado y {rango('consumo_gobierno', 'siguiente')} el público. Si el ritmo del último trimestre simplemente se repitiera, serían {pct(c['persistencia']['siguiente'], signo=True)} y {pct(g['persistencia']['siguiente'], signo=True)}.",
            f"El consumo privado es el componente más difícil: en la evaluación no superó a repetir el último trimestre (ver lámina de evaluación), y la banda para {a0 + 1} es muy amplia. Conviene leer {pct(c['persistencia']['siguiente'], signo=True)} y {pct(c['siguiente'], signo=True)} como los dos extremos razonables.",
        ]
    return _lamina_demanda(ctx, r, ("consumo_privado", "consumo_gobierno"), titulo, puntos)


def lamina_externo(ctx, r):
    def titulo(d, a0):
        x, m = d["exportaciones"], d["importaciones"]
        return f"Estimamos exportaciones de {pct(x['actual'], signo=True)} en {a0} y {pct(x['siguiente'], signo=True)} en {a0 + 1}; importaciones, {pct(m['actual'], signo=True)} y {pct(m['siguiente'], signo=True)}"

    def puntos(d, a0, ult, rango, ult_q):
        x, m = d["exportaciones"], d["importaciones"]
        return [
            f"En el {_tri(ult)} las exportaciones de bienes y servicios variaron {ult_q('exportaciones')} anual y las importaciones {ult_q('importaciones')}. Estimamos {a0} en {rango('exportaciones', 'actual')} y {rango('importaciones', 'actual')}, respectivamente.",
            f"Para {a0 + 1}: exportaciones {rango('exportaciones', 'siguiente')} e importaciones {rango('importaciones', 'siguiente')}. Con el ritmo del último trimestre repetido serían {pct(x['persistencia']['siguiente'], signo=True)} y {pct(m['persistencia']['siguiente'], signo=True)}.",
            "Es un método estadístico simple: no incorpora el precio del cobre, el tipo de cambio ni la demanda de los socios comerciales, y las importaciones son el componente más volátil (error típico de varios puntos). Útil como referencia, no como pronóstico fino.",
        ]
    return _lamina_demanda(ctx, r, ("exportaciones", "importaciones"), titulo, puntos)


def lamina_evaluacion(ctx, r):
    ei = r["inflacion"]["errores"]
    ep = r["pib"]["err_mensual"]
    rs = r["pib"]["resumen_backtest"]
    filas = []
    for h in (1, 12):
        filas.append([f"Inflación a {h} {'mes' if h == 1 else 'meses'}", f"{n(ei.loc[h, 'modelo_normal'], 2)}", f"{n(ei.loc[h, 'ingenuo_normal'], 2)}", f"{n(ei.loc[h, 'modelo'], 2)}"])
    filas.append(["Inflación a 12 meses: expectativa de operadores", f"{n(ei.attrs['eof_h12_normal'], 2)}", "—", f"{n(ei.attrs['eof_h12'], 2)}"])
    for h in (1, 12):
        filas.append([f"IMACEC a {h} {'mes' if h == 1 else 'meses'}", f"{n(ep.loc[h, 'modelo'], 2)}", f"{n(ep.loc[h, 'ingenuo'], 2)}", "—"])
    filas.append([f"PIB del año en curso (con datos a octubre; {rs['actual']['n']} años)", f"{n(rs['actual']['rmse'], 2)}", f"{n(rs['actual']['rmse_ing'], 2)}", "—"])
    filas.append([f"PIB del año siguiente (con datos a octubre; {rs['sig']['n']} años)", f"{n(rs['sig']['rmse'], 2)}", f"{n(rs['sig']['rmse_ing'], 2)}", "—"])
    for c in ("consumo_privado", "consumo_gobierno", "exportaciones", "importaciones"):
        b = r["demanda"][c]["backtest"]
        filas.append([f"{NOMB[c]}: año en curso / siguiente (n = {b['actual']['n']} / {b['sig']['n']})", f"{n(b['actual']['rmse'], 1)} / {n(b['sig']['rmse'], 1)}", f"{n(b['actual']['rmse_ing'], 1)} / {n(b['sig']['rmse_ing'], 1)}", "—"])
    et = r["tpm"]["errores"]
    for h in (1, 12):
        filas.append([f"TPM a {h} {'mes' if h == 1 else 'meses'}", n(et.loc[h, "modelo_normal"], 2), n(et.loc[h, "ingenuo_normal"], 2), n(et.loc[h, "modelo"], 2)])
    ee = r["tpm"]["err_eof"]
    filas.append(["TPM, próxima reunión: expectativa de operadores (aprox.)", n(ee["eof"], 2), n(ee["ingenuo"], 2), "—"])
    t = Tabla("Error típico (puntos porcentuales) de cada estimación frente a lo ocurrido", ["Estimación", "Modelo", "Regla ingenua", "Modelo, todo el período"], filas, anchos=[4.8, 1.0, 1.3, 1.9], resaltar_columnas=[1], tam=9)
    puntos = [
        "Cada mes desde 2016 se reestimó el modelo solo con datos anteriores y se comparó con lo que ocurrió. La regla ingenua repite el último dato anual.",
        "Períodos normales: sin la pandemia en PIB, sin marzo de 2021 a septiembre de 2023 en inflación y sin marzo de 2020 a diciembre de 2023 en TPM. Con pocos años de evaluación del PIB, las bandas anuales son indicativas.",
        "Consumo, gasto del gobierno y comercio exterior: cada año desde 2016 se reestimó con datos hasta el tercer trimestre; la regla ingenua repite el crecimiento del último trimestre. Son solo 7 años para el año en curso y 5 para el siguiente: el resultado es una pista, no una prueba.",
    ]
    return Lamina(titulo="Las estimaciones superan a repetir el último dato en PIB, inflación y TPM; en demanda, el resultado es mixto", puntos=puntos, tablas=[t],
                  fuente="Cálculos propios con datos del INE y del Banco Central de Chile. Evaluación con datos ya revisados, no con los publicados en cada momento.")


def construir(ctx):
    r = calcular(ctx)
    return [lamina_tabla(ctx, r), lamina_pib(ctx, r), lamina_consumo(ctx, r), lamina_externo(ctx, r), lamina_inflacion(ctx, r), lamina_tpm(ctx, r), lamina_evaluacion(ctx, r)]
