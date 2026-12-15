"""Resumen: mensajes del mes y semáforo de indicadores."""

from config import estilo as E
from nucleo.ayudas import color_tono, flecha, trimestre_movil, var_periodo
from nucleo.lamina import Lamina, Tabla
from nucleo.textos import dia_mes, mes_anio, mes_corto, n, pct, pp, trimestre, verbo_cambio

INDICADORES = [
    ("imacec_interanual", "IMACEC, variación anual", "pp"), ("ipc_interanual", "IPC, variación anual", "pp"), ("ipc_subyacente_interanual", "IPC subyacente, variación anual", "pp"),
    ("desempleo", "Tasa de desempleo (trimestre móvil)", "pp"), ("tpm", "Tasa de política monetaria", "pp"), ("tipo_cambio", "Dólar observado ($)", "rel"),
    ("cobre_precio", "Precio del cobre (US$/lb)", "rel"),
]


def construir(ctx):
    imacec_f, imacec = ctx.ultimo("imacec_interanual")
    _, ipc_a = ctx.ultimo("ipc_interanual")
    ipc_f, ipc_m = ctx.ultimo("ipc_mensual")
    _, sub = ctx.ultimo("ipc_subyacente_interanual")
    des_f, des = ctx.ultimo("desempleo")
    nw = ctx.json("nowcast_inversion")
    f_obj = nw["nowcast"]["objetivos"]["f"]
    dolar, cobre = ctx.serie("tipo_cambio").dropna(), ctx.serie("cobre_precio").dropna()
    d_var, c_var = var_periodo(dolar), var_periodo(cobre)

    act = "actividad en contracción" if imacec < 0 else "actividad débil" if imacec < 2 else "actividad en expansión"
    titulo = f"{act.capitalize()}, inflación de {n(ipc_a, 1)}% y desempleo de {n(des, 1)}%"

    puntos = [
        f"Actividad: el IMACEC de {mes_anio(imacec_f)} {verbo_cambio(imacec)} {pct(abs(imacec))} anual; sin minería, {pct(ctx.ultimo('imacec_no_minero_interanual')[1])}.",
        f"Precios: el IPC de {mes_anio(ipc_f)} subió {pct(ipc_m)} en el mes y {pct(ipc_a)} en 12 meses; el subyacente, {pct(sub)}.",
        f"Empleo: el desempleo del trimestre {trimestre_movil(des_f)} fue {pct(des)} ({pp(ctx.resumen('desempleo')['delta'])} respecto del trimestre móvil anterior).",
        f"Inversión: estimamos {pct(f_obj['central'], signo=True)} anual en el {trimestre(nw['nowcast']['trimestre'])} (banda 80%: {pct(f_obj['p10'])} a {pct(f_obj['p90'])}).",
        f"Mercado: el dólar cerró en ${n(dolar.iloc[-1], 0)} ({pct(d_var, signo=True)} en 30 días) y el cobre en US${n(cobre.iloc[-1], 2)}/lb ({pct(c_var, signo=True)}).",
    ]

    filas, colores = [], {}
    for i, (sid, nombre, tipo) in enumerate(INDICADORES):
        r = ctx.resumen(sid)
        u, d = r["ultimo"], r.get("delta")
        dec = r.get("decimales", 1) if sid not in ("tipo_cambio",) else 0
        valor = n(u["valor"], dec)
        cambio = (pp(d, 2 if sid == "tpm" else 1) if tipo == "pp" else pct(d, 1, signo=True)) if d is not None else "—"
        filas.append([nombre, valor, u["etiqueta"], f"{flecha(d)} {cambio}"])
        colores[(i, 3)] = color_tono(r.get("polaridad", "neutral"), d)
    filas.append([f"Inversión (FBCF), estimación {trimestre(nw['nowcast']['trimestre'])}", pct(f_obj["central"], signo=True), "estimación", f"banda {pct(f_obj['p10'], 0)} a {pct(f_obj['p90'], 0)}"])
    t = Tabla("Indicadores clave (último dato y cambio respecto del período anterior)", ["Indicador", "Último dato", "Período", "Cambio"], filas, anchos=[3.6, 1.1, 1.3, 1.6], colores_celda=colores, resaltar_columnas=[1], tam=12)
    return [Lamina(titulo=titulo, puntos=puntos, tablas=[t], fuente="Banco Central de Chile, INE, Yahoo Finance; cálculos y estimación propios. Verde/rojo: cambio favorable/desfavorable para la economía (el dólar, el cobre y la TPM no llevan juicio).")]
