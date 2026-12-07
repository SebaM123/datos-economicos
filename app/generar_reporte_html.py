"""Genera un reporte HTML autocontenido a partir de data/historico.csv.

A diferencia del dashboard de Streamlit, este archivo es estático: no se
actualiza solo mientras está abierto, refleja los datos de la última vez
que se generó (cada corrida del pipeline en GitHub Actions lo regenera).
"""

import json
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
import plotly.express as px
import plotly.io as pio

from calendario import calendario_del_mes, hoy_chile
from comentarios import COMENTARIOS
from config import (
    CATEGORIAS,
    DEFINICIONES,
    ETIQUETAS_TICKER,
    GINI_ESTADOS_PATH,
    HISTORICO_PATH,
    NOMBRES_SERIES,
    OCDE_INDICADORES,
    OCDE_PAISES_PATH,
    PIB_ESTADOS_PATH,
    REVISIONES_PATH,
)
from series_utils import (
    COMPUTADOS,
    SERIES_EXPORTACIONES,
    calcular_anio_movil,
    calcular_contribuciones_imacec,
    calcular_exportaciones_totales_interanual,
    calcular_imacec_tendencia,
    calcular_interanual_generico,
    calcular_interanual_mensual,
    calcular_ipc_componentes_interanual,
    calcular_masa_salarial_real,
    calcular_total_exportaciones,
    calcular_variacion_mensual_serie,
    construir_figura_barras_apiladas,
    construir_figura_barras_variacion,
    construir_figura_contribuciones_imacec,
    construir_figura_lineas,
    construir_figura_ranking_ocde,
    construir_figura_variacion_interanual,
    describir_fecha_kpi,
    estado_mas_parecido_a_chile,
    insertar_huecos,
    obtener_serie,
    resumir_revisiones,
)
from proyecciones import (
    SERIES_PROYECTABLES,
    calcular_serie_interanual_imacec,
    construir_figura_proyeccion,
    proyectar_serie,
)
from ticker import TICKER_ESTILO, construir_ticker_html

MESES_ES = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]

SERIES_TICKER = ["ipsa_indice_real", "tipo_cambio", "sp500", "tpm"]

SALIDA_PATH = Path(__file__).resolve().parent.parent / "docs" / "clasico" / "index.html"

ESTILO = """
<style>
  body { font-family: -apple-system, Helvetica, Arial, sans-serif; background: #0e1117; color: #fafafa; margin: 0; padding: 2rem 3rem 4rem; }
  h1 { font-size: 1.8rem; margin-bottom: 0; }
  .generado { color: #9a9a9a; font-size: 0.9rem; margin-top: 0.25rem; margin-bottom: 2rem; }
  details.categoria { margin-top: 1rem; border: 1px solid #262a35; border-radius: 12px; background: #12141b; }
  details.categoria summary {
    font-size: 1.25rem; font-weight: 600; padding: 1.1rem 1.5rem; cursor: pointer;
    list-style: none; display: flex; align-items: center; gap: 0.6rem; user-select: none;
  }
  details.categoria summary::-webkit-details-marker { display: none; }
  details.categoria summary::before { content: "▸"; color: #7c8ff0; transition: transform 0.15s; }
  details.categoria[open] summary::before { transform: rotate(90deg); }
  details.categoria summary:hover { background: #171a24; border-radius: 12px; }
  .categoria-contenido { padding: 0 1.5rem 1.5rem; }
  .kpis { display: flex; gap: 1.5rem; flex-wrap: wrap; margin-bottom: 1.5rem; }
  .kpi { background: #171923; border: 1px solid #262a35; border-radius: 10px; padding: 1rem 1.5rem; min-width: 180px; }
  .kpi .etiqueta { color: #9a9a9a; font-size: 0.85rem; }
  .kpi .valor { font-size: 1.6rem; font-weight: 600; margin-top: 0.25rem; }
  .kpi .fecha { color: #6b6b6b; font-size: 0.75rem; margin-top: 0.25rem; }
  .graficos { display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 1.5rem; }
  .grafico-bloque h3 { font-size: 1rem; margin-bottom: 0; }
  .definicion { color: #9a9a9a; font-size: 0.85rem; margin-top: 0.35rem; margin-bottom: 0; }
  .grafico { margin-top: 0.5rem; }
  .por-estado { margin-top: 1.5rem; border-top: 1px solid #262a35; padding-top: 1.25rem; }
  .por-estado h3 { font-size: 1rem; margin-bottom: 0; }
  .estado-callout { background: #171923; border: 1px solid #262a35; border-radius: 10px; padding: 0.75rem 1rem; font-size: 0.9rem; margin: 0.75rem 0; }
  .por-estado select { background: #171923; color: #fafafa; border: 1px solid #262a35; border-radius: 8px; padding: 0.5rem 0.75rem; font-size: 0.9rem; margin-top: 0.5rem; }
  .graficos-ocde .grafico-bloque { margin-bottom: 2rem; }
  .kpi .variacion { font-size: 0.85rem; font-weight: 600; margin-top: 0.15rem; }
  .calendario-tabla { border-collapse: collapse; width: 100%; max-width: 520px; margin-top: 0.5rem; font-size: 0.9rem; }
  .calendario-tabla th, .calendario-tabla td { text-align: left; padding: 0.4rem 0.75rem; border-bottom: 1px solid #262a35; }
  .calendario-tabla th { color: #9a9a9a; font-weight: 600; }
  .tabla-datos { border-collapse: collapse; width: 100%; margin: 0.5rem 0 1.25rem; font-size: 0.85rem; }
  .tabla-datos th, .tabla-datos td { text-align: left; padding: 0.35rem 0.75rem; border-bottom: 1px solid #262a35; }
  .tabla-datos th { color: #9a9a9a; font-weight: 600; }
  .ancho-completo { grid-column: 1 / -1; }
</style>
"""

# Cada gráfico Plotly se dibuja con las dimensiones que tenga su contenedor en
# ese momento. Si está dentro de un <details> cerrado, arranca con ancho 0 y
# queda roto al abrirlo. Este script lo redibuja bien cada vez que se abre una sección.
SCRIPT_TOGGLE = """
<script>
document.querySelectorAll('details.categoria').forEach(function (det) {
  det.addEventListener('toggle', function () {
    if (det.open) {
      det.querySelectorAll('.js-plotly-plot').forEach(function (el) {
        if (window.Plotly) { window.Plotly.Plots.resize(el); }
      });
    }
  });
});
</script>
"""

# Cada gráfico Plotly calcula su ancho UNA vez, cuando se dibuja. Si en ese
# momento la grilla todavía no terminó de acomodarse (o la ventana cambia de
# tamaño después), el gráfico queda más ancho que su caja y la parte derecha --
# justo las fechas más recientes -- se recorta. SCRIPT_TOGGLE solo corregía eso
# al ABRIR una sección, así que los gráficos de la sección que arranca abierta
# nunca se re-medían. Acá se re-miden (a) al terminar de cargar la página y
# (b) cada vez que cambie el tamaño de la caja de cualquier gráfico.
SCRIPT_REDIBUJO = """
<script>
(function () {
  function redibujar(el) { if (window.Plotly) { window.Plotly.Plots.resize(el); } }
  function disponible(el) { return el.parentElement.getBoundingClientRect().width; }
  function desajustado(el) {
    var w = disponible(el), fl = el._fullLayout;
    return w > 0 && fl && Math.abs(fl.width - w) > 2;
  }
  function revisarTodos() {
    document.querySelectorAll('.js-plotly-plot').forEach(function (el) {
      if (desajustado(el)) { redibujar(el); }
    });
  }
  window.addEventListener('load', function () { revisarTodos(); setTimeout(revisarTodos, 400); });
  window.addEventListener('resize', revisarTodos);
  if (window.ResizeObserver) {
    var ro = new ResizeObserver(function (entradas) {
      entradas.forEach(function (e) {
        var el = e.target.querySelector('.js-plotly-plot');
        if (el && desajustado(el)) { redibujar(el); }
      });
    });
    document.querySelectorAll('.grafico').forEach(function (c) { ro.observe(c); });
  }
})();
</script>
"""

# Esta página es un archivo estático: una pestaña ya abierta nunca se entera
# de que el pipeline (GitHub Actions) publicó una versión más nueva. Cada 5 min
# se baja de nuevo el HTML (sin caché) y se compara el sello "Generado el ..."
# contra el de la página abierta: si cambió, recarga. Solo recarga cuando hay
# una versión nueva (no a ciegas cada X minutos), y antes de hacerlo guarda qué
# secciones estaban abiertas para reabrirlas igual -- si no, cada recarga
# colapsaría todo lo que el usuario estaba leyendo.
SCRIPT_AUTORECARGA = """
<script>
(function () {
  var INTERVALO_MS = 5 * 60 * 1000;
  var CLAVE = 'secciones_abiertas';
  var secciones = Array.prototype.slice.call(document.querySelectorAll('details.categoria'));

  try {
    var guardado = sessionStorage.getItem(CLAVE);
    if (guardado) {
      var abiertas = JSON.parse(guardado);
      secciones.forEach(function (det, i) { det.open = abiertas.indexOf(i) !== -1; });
      sessionStorage.removeItem(CLAVE);
    }
  } catch (e) {}

  function sello(texto) {
    var m = texto.match(/<div class="generado">([^<]*)<\\/div>/);
    return m ? m[1].trim() : null;
  }
  var selloActual = sello(document.documentElement.innerHTML);

  function revisar() {
    fetch(location.pathname + '?v=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.text(); })
      .then(function (html) {
        var nuevo = sello(html);
        if (nuevo && selloActual && nuevo !== selloActual) {
          try {
            var abiertas = [];
            secciones.forEach(function (det, i) { if (det.open) abiertas.push(i); });
            sessionStorage.setItem(CLAVE, JSON.stringify(abiertas));
          } catch (e) {}
          location.reload();
        }
      })
      .catch(function () {});
  }
  setInterval(revisar, INTERVALO_MS);
})();
</script>
"""


def construir_ticker(historico: pd.DataFrame) -> str:
    items = []
    for serie in SERIES_TICKER:
        datos_serie = historico[historico["serie"] == serie].sort_values("fecha")
        if datos_serie.empty:
            continue
        actual = datos_serie["valor"].iloc[-1]
        variacion = None
        if len(datos_serie) >= 2:
            anterior = datos_serie["valor"].iloc[-2]
            if anterior:
                variacion = (actual / anterior - 1) * 100
        items.append((ETIQUETAS_TICKER.get(serie, NOMBRES_SERIES[serie]), actual, variacion))
    if not items:
        return ""
    return construir_ticker_html(items)


def valor_kpi(etiqueta: str, valor: float, fecha_texto: str, sufijo: str = "") -> str:
    return f"""<div class="kpi">
        <div class="etiqueta">{etiqueta}</div>
        <div class="valor">{valor:,.2f}{sufijo}</div>
        <div class="fecha">{fecha_texto}</div>
    </div>"""


def valor_kpi_con_variacion(etiqueta: str, valor: float, variacion: float | None, fecha_texto: str) -> str:
    """Como valor_kpi, pero con la variación interanual destacada en verde/rojo
    debajo del valor, para ver de un vistazo qué sector sube o baja.
    """
    variacion_html = ""
    if variacion is not None:
        clase = "ticker-up" if variacion > 0 else ("ticker-down" if variacion < 0 else "")
        flecha = "▲" if variacion > 0 else ("▼" if variacion < 0 else "")
        variacion_html = f'<div class="variacion {clase}">{flecha} {variacion:+.1f}% interanual</div>'
    return f"""<div class="kpi">
        <div class="etiqueta">{etiqueta}</div>
        <div class="valor">US$ {valor:,.0f} MM</div>
        {variacion_html}
        <div class="fecha">{fecha_texto}</div>
    </div>"""


def construir_grafico_html(
    datos: pd.DataFrame, titulo: str, definicion: str | None, aplicar_huecos: bool = True, figura=None
) -> str:
    """Si se pasa `figura` (ej. un gráfico de barras ya armado) se usa tal cual,
    solo con el tema oscuro de esta página; si no, se arma la línea de `datos`."""
    if figura is None:
        datos_grafico = insertar_huecos(datos) if aplicar_huecos else datos
        fig = px.line(datos_grafico, x="fecha", y="valor", markers=True, template="plotly_dark")
    else:
        fig = figura
        fig.update_layout(template="plotly_dark", title=None)
    fig.update_layout(
        margin=dict(l=10, r=10, t=45 if fig.layout.updatemenus else 10, b=10),
        xaxis_title="",
        yaxis_title="",
        paper_bgcolor="#0e1117",
        plot_bgcolor="#0e1117",
    )
    grafico_html = pio.to_html(fig, include_plotlyjs=False, full_html=False)
    definicion_html = f"<p class='definicion'>{definicion}</p>" if definicion else ""
    return f"""<div class="grafico-bloque">
        <h3>{titulo}</h3>
        {definicion_html}
        <div class="grafico">{grafico_html}</div>
    </div>"""


def construir_seccion_comercio_exterior(historico: pd.DataFrame) -> str:
    """Exportaciones de bienes por sector, con variación interanual coloreada
    para identificar rápido qué sector sube o baja en cada actualización, más
    gráficos de año móvil (suma de los últimos 12 meses) para ver la tendencia
    de fondo sin el ruido estacional de mes a mes.
    """
    series_disponibles = [s for s in SERIES_EXPORTACIONES if s in historico["serie"].unique()]
    if not series_disponibles:
        return ""

    tarjetas = []
    total_interanual = calcular_exportaciones_totales_interanual(historico)
    if total_interanual is not None:
        variacion, fecha = total_interanual
        total_actual = calcular_total_exportaciones(historico).iloc[-1]
        tarjetas.append(
            valor_kpi_con_variacion(
                "Exportaciones totales de bienes", total_actual["valor"], variacion, f"al {fecha.strftime('%d-%m-%Y')}"
            )
        )

    for serie in series_disponibles:
        datos_serie = historico[historico["serie"] == serie].sort_values("fecha")
        ultimo = datos_serie.iloc[-1]
        interanual = calcular_interanual_generico(historico, serie)
        variacion = interanual[0] if interanual else None
        tarjetas.append(
            valor_kpi_con_variacion(
                NOMBRES_SERIES[serie], ultimo["valor"], variacion, describir_fecha_kpi(serie, ultimo["fecha"])
            )
        )

    graficos = []
    for serie in series_disponibles:
        datos_serie = historico[historico["serie"] == serie].sort_values("fecha")
        graficos.append(construir_grafico_html(datos_serie, NOMBRES_SERIES[serie], DEFINICIONES.get(serie)))

    graficos_anio_movil = []
    definicion_anio_movil = (
        "Año móvil: suma de los últimos 12 meses, recalculada cada mes (no solo a fin de año calendario). "
        "Muestra la tendencia de fondo sin los saltos estacionales del gráfico mensual de arriba."
    )
    total_exportaciones = calcular_total_exportaciones(historico)
    anio_movil_total = calcular_anio_movil(total_exportaciones)
    if not anio_movil_total.empty:
        graficos_anio_movil.append(
            construir_grafico_html(
                anio_movil_total, "Exportaciones totales de bienes - año móvil", definicion_anio_movil, aplicar_huecos=False
            )
        )
    for serie in series_disponibles:
        datos_serie = historico[historico["serie"] == serie].sort_values("fecha")
        anio_movil = calcular_anio_movil(datos_serie)
        if anio_movil.empty:
            continue
        graficos_anio_movil.append(
            construir_grafico_html(
                anio_movil, f"{NOMBRES_SERIES[serie]} - año móvil", definicion_anio_movil, aplicar_huecos=False
            )
        )

    return f"""<details class="categoria">
        <summary>Comercio Exterior</summary>
        <div class="categoria-contenido">
            <div class="kpis">{"".join(tarjetas)}</div>
            <div class="graficos">{"".join(graficos)}</div>
            <div class="por-estado">
                <h3>Año móvil (tendencia sin estacionalidad)</h3>
                <div class="graficos">{"".join(graficos_anio_movil)}</div>
            </div>
        </div>
    </details>"""


def construir_bloque_estados_eeuu(historico: pd.DataFrame) -> str:
    """Bloque de referencia (no es una serie de historico.csv): selector con el
    PIB per cápita de cada estado de EEUU y un callout con el estado más
    parecido a Chile, para dar contexto de magnitud a pedido del usuario.
    """
    if not PIB_ESTADOS_PATH.exists():
        return ""
    estados = json.loads(PIB_ESTADOS_PATH.read_text(encoding="utf-8"))
    if not estados:
        return ""

    chile = historico[historico["serie"] == "chile_pib_per_capita_ppa"].sort_values("fecha")
    callout_html = ""
    if not chile.empty:
        valor_chile = chile["valor"].iloc[-1]
        anio_chile = chile["fecha"].iloc[-1].year
        cercano = estado_mas_parecido_a_chile(estados, valor_chile)
        if cercano:
            _, datos_cercanos = cercano
            callout_html = f"""<div class="estado-callout">
                El estado de EEUU con PIB per cápita más parecido al de Chile es
                <b>{datos_cercanos['nombre']}</b> (US$ {datos_cercanos['pib_per_capita_usd']:,.0f}, {datos_cercanos['anio']})
                — Chile: US$ {valor_chile:,.0f} (PPA, {anio_chile}).
            </div>"""

    opciones_html = "".join(
        f'<option value="{codigo}">{datos["nombre"]}</option>'
        for codigo, datos in sorted(estados.items(), key=lambda kv: kv[1]["nombre"])
    )
    datos_json = json.dumps(estados, ensure_ascii=False)

    return f"""<div class="por-estado">
        <h3>PIB per cápita por estado de EEUU</h3>
        <p class="definicion">Referencia aproximada: PIB real por estado en dólares encadenados (fuente FRED), no ajustado por paridad de poder de compra como el dato de Chile de más arriba — las magnitudes no son directamente comparables, pero sirven para ubicar el orden de tamaño.</p>
        {callout_html}
        <select id="selector-estado-eeuu" onchange="mostrarEstadoEEUU(this.value)">
            <option value="">Elegí un estado...</option>
            {opciones_html}
        </select>
        <div id="detalle-estado-eeuu" class="kpi" style="display:none; margin-top: 0.75rem; max-width: 260px;"></div>
    </div>
    <script>
    (function () {{
        const datosEstadosEEUU = {datos_json};
        window.mostrarEstadoEEUU = function (codigo) {{
            const detalle = document.getElementById('detalle-estado-eeuu');
            const d = datosEstadosEEUU[codigo];
            if (!d) {{ detalle.style.display = 'none'; return; }}
            detalle.style.display = 'block';
            detalle.innerHTML = '<div class="etiqueta">' + d.nombre + '</div>'
                + '<div class="valor">US$ ' + d.pib_per_capita_usd.toLocaleString('en-US') + '</div>'
                + '<div class="fecha">PIB real per cápita, ' + d.anio + '</div>';
        }};
    }})();
    </script>"""


def construir_bloque_gini_estados(historico: pd.DataFrame) -> str:
    """Bloque de referencia (no es una serie de historico.csv): selector con el
    índice de Gini de cada estado de EEUU (Census Bureau, ACS 5 años) y un
    callout con el estado más parecido a Chile en desigualdad.
    """
    if not GINI_ESTADOS_PATH.exists():
        return ""
    estados = json.loads(GINI_ESTADOS_PATH.read_text(encoding="utf-8"))
    if not estados:
        return ""

    chile = historico[historico["serie"] == "chile_gini"].sort_values("fecha")
    callout_html = ""
    if not chile.empty:
        valor_chile = chile["valor"].iloc[-1]
        anio_chile = chile["fecha"].iloc[-1].year
        cercano = estado_mas_parecido_a_chile(estados, valor_chile, clave_valor="gini")
        if cercano:
            _, datos_cercanos = cercano
            callout_html = f"""<div class="estado-callout">
                El estado de EEUU con Gini más parecido al de Chile es
                <b>{datos_cercanos['nombre']}</b> ({datos_cercanos['gini']:.1f}, {datos_cercanos['anio']})
                — Chile: {valor_chile:.1f} ({anio_chile}).
            </div>"""

    opciones_html = "".join(
        f'<option value="{codigo}">{datos["nombre"]}</option>'
        for codigo, datos in sorted(estados.items(), key=lambda kv: kv[1]["nombre"])
    )
    datos_json = json.dumps(estados, ensure_ascii=False)

    return f"""<div class="por-estado">
        <h3>Índice de Gini por estado de EEUU</h3>
        <p class="definicion">Fuente: Census Bureau, estimaciones ACS de 5 años. Mismo concepto que el Gini de Chile/EEUU de más arriba, pero de una fuente distinta (Census, no Banco Mundial) — sirve para ubicar el orden de magnitud entre estados, no para una comparación exacta.</p>
        {callout_html}
        <select id="selector-gini-estado" onchange="mostrarGiniEstado(this.value)">
            <option value="">Elegí un estado...</option>
            {opciones_html}
        </select>
        <div id="detalle-gini-estado" class="kpi" style="display:none; margin-top: 0.75rem; max-width: 260px;"></div>
    </div>
    <script>
    (function () {{
        const datosGiniEstados = {datos_json};
        window.mostrarGiniEstado = function (codigo) {{
            const detalle = document.getElementById('detalle-gini-estado');
            const d = datosGiniEstados[codigo];
            if (!d) {{ detalle.style.display = 'none'; return; }}
            detalle.style.display = 'block';
            detalle.innerHTML = '<div class="etiqueta">' + d.nombre + '</div>'
                + '<div class="valor">' + d.gini.toFixed(1) + '</div>'
                + '<div class="fecha">Índice de Gini, ' + d.anio + '</div>';
        }};
    }})();
    </script>"""


def construir_bloque_anio_movil_desempleo(historico: pd.DataFrame) -> str:
    """Promedio móvil de 12 meses de la tasa de desempleo. A diferencia del año
    móvil de exportaciones (que suma), acá se promedia: sumar una tasa no
    tiene interpretación, promediarla sí sirve para suavizar el ruido mes a mes.
    """
    datos_serie = historico[historico["serie"] == "desempleo"].sort_values("fecha")
    if datos_serie.empty:
        return ""
    anio_movil = calcular_anio_movil(datos_serie, operacion="mean")
    if anio_movil.empty:
        return ""

    definicion = (
        "Promedio móvil de los últimos 12 meses de la tasa de desempleo, recalculado cada mes. "
        "Suaviza el ruido mes a mes para ver mejor la tendencia de fondo."
    )
    grafico = construir_grafico_html(
        anio_movil, "Desempleo - promedio móvil 12 meses", definicion, aplicar_huecos=False
    )
    return f"""<div class="por-estado">
        <h3>Tendencia (promedio móvil 12 meses)</h3>
        <div class="graficos">{grafico}</div>
    </div>"""


def construir_bloque_pib_tendencia(historico: pd.DataFrame) -> str:
    """Crecimiento del PIB vía IMACEC: tendencia (año móvil 12 y 48 meses) y
    per cápita -- mismo contenido que bloque_pib_tendencia en dashboard.py,
    ver series_utils.calcular_imacec_tendencia para la metodología.
    """
    configuraciones = [
        (12, False, "Año móvil (12 meses), variación interanual"),
        (48, False, "Tendencia larga (48 meses), variación interanual"),
        (12, True, "Año móvil (12 meses) per cápita, variación interanual"),
        (48, True, "Tendencia larga (48 meses) per cápita, variación interanual"),
    ]
    graficos = []
    interanual = calcular_serie_interanual_imacec(historico)
    if not interanual.empty:
        bloque_interanual = construir_grafico_html(
            interanual,
            "IMACEC - variación interanual (%)",
            "Variación del IMACEC respecto al mismo mes del año anterior, que es la forma habitual de "
            "reportarlo. Verde = la actividad creció, rojo = cayó. Es un proxy mensual del PIB, no el PIB "
            "trimestral oficial. Los gráficos de abajo suavizan este mismo dato para ver la tendencia.",
            figura=construir_figura_variacion_interanual(interanual, ""),
        )
        graficos.append(f'<div style="grid-column: 1 / -1">{bloque_interanual}</div>')
    for ventana, per_capita, titulo in configuraciones:
        datos = calcular_imacec_tendencia(historico, ventana=ventana, per_capita=per_capita)
        if datos.empty:
            continue
        graficos.append(construir_grafico_html(datos, titulo, None, aplicar_huecos=False))

    if not graficos:
        return ""

    definicion = (
        "El IMACEC se suaviza tomando el promedio de los últimos 12 (o 48) meses en cada fecha "
        "(mismo mecanismo que el 'año móvil' de exportaciones/desempleo), y se grafica la variación "
        "interanual de esa serie ya suavizada -- así se ve la tendencia de fondo del crecimiento, sin "
        "el ruido mes a mes del IMACEC. Las versiones 'per cápita' dividen por la población de Chile "
        "(Banco Mundial, anual, interpolada a mensual) para separar cuánto del crecimiento es más "
        "población de cuánto es más producto por persona. El IMACEC es un proxy mensual del PIB, no "
        "el PIB trimestral oficial."
    )
    return f"""<div class="por-estado">
        <h3>Crecimiento del PIB (vía IMACEC): variación interanual, tendencia y per cápita</h3>
        <div class="graficos">{"".join(graficos)}</div>
        <p class="definicion">{definicion}</p>
    </div>"""


def _tabla_html(df: pd.DataFrame) -> str:
    """DataFrame -> tabla HTML simple (escapando el contenido)."""
    from html import escape

    cabecera = "".join(f"<th>{escape(str(c))}</th>" for c in df.columns)
    filas = "".join(
        "<tr>" + "".join(f"<td>{escape(str(v))}</td>" for v in fila) + "</tr>" for fila in df.itertuples(index=False)
    )
    return f'<table class="tabla-datos"><thead><tr>{cabecera}</tr></thead><tbody>{filas}</tbody></table>'


def _ancho_completo(html: str) -> str:
    return f'<div class="ancho-completo">{html}</div>'


def construir_bloque_imacec_sectores(historico: pd.DataFrame) -> str:
    """Mismo contenido que bloque_imacec_sectores en dashboard.py."""
    contribuciones = calcular_contribuciones_imacec(historico)
    if contribuciones.empty:
        return ""
    graficos = [
        _ancho_completo(
            construir_grafico_html(
                None,
                "Qué sector explica el crecimiento del IMACEC (contribución en puntos porcentuales)",
                "Cada barra es cuánto aportó (o restó) un sector, en puntos porcentuales, a la variación interanual "
                "del IMACEC; la línea blanca es el total y es la suma de los seis sectores. Fuente: contribuciones "
                "publicadas por el Banco Central (base 2018).",
                figura=construir_figura_contribuciones_imacec(contribuciones),
            )
        )
    ]
    lineas = {
        "Total": calcular_interanual_mensual(historico, "imacec"),
        "Minero": calcular_interanual_mensual(historico, "imacec_minero"),
        "No minero": calcular_interanual_mensual(historico, "imacec_no_minero"),
    }
    graficos.append(
        construir_grafico_html(
            None, "IMACEC total, minero y no minero - variación interanual (%)", None,
            figura=construir_figura_lineas(lineas, ""),
        )
    )
    mensual = calcular_variacion_mensual_serie(historico, "imacec_sa")
    if not mensual.empty:
        graficos.append(
            construir_grafico_html(
                None, "IMACEC desestacionalizado - variación mensual (%)", None,
                figura=construir_figura_barras_variacion(mensual, ""),
            )
        )
    niveles = {
        "Total": obtener_serie(historico, "imacec_sa"),
        "Minero": obtener_serie(historico, "imacec_minero_sa"),
        "No minero": obtener_serie(historico, "imacec_no_minero_sa"),
    }
    graficos.append(
        _ancho_completo(
            construir_grafico_html(
                None, "IMACEC desestacionalizado (índice 2018=100)",
                "Desestacionalizado = serie ajustada por el Banco Central para quitar el patrón estacional (ej. el "
                "verano o las fiestas), lo que permite comparar un mes contra el anterior. La variación interanual, "
                "en cambio, usa la serie original: compara cada mes contra el mismo mes del año anterior.",
                figura=construir_figura_lineas(niveles, "", ytitulo="índice", ventana_inicial=2),
            )
        )
    )
    return f"""<div class="por-estado">
        <h3>IMACEC por sector: qué explica el crecimiento, minero vs no minero y desestacionalizado</h3>
        <div class="graficos">{"".join(graficos)}</div>
    </div>"""


def construir_bloque_masa_salarial(historico: pd.DataFrame) -> str:
    """Mismo contenido que bloque_masa_salarial en dashboard.py (aproximación propia, no oficial)."""
    masa = calcular_masa_salarial_real(historico)
    if masa.empty:
        return ""
    tabla = masa.set_index("fecha").rename(
        columns={"aporte_remuneracion": "Remuneración real", "aporte_empleo": "Empleo asalariado", "interanual": "total"}
    )
    graficos = [
        _ancho_completo(
            construir_grafico_html(
                None, "Masa salarial real (aprox.): aporte de la remuneración real y del empleo asalariado (pp)",
                "No existe una serie oficial de 'masa salarial real': esta es una aproximación propia = índice real "
                "de remuneraciones (INE, por hora) x ocupados asalariados (ENE). Por eso no captura cambios en las "
                "horas trabajadas, y los asalariados incluyen a quienes el índice de remuneraciones podría no cubrir. "
                "Sirve para ver cuánto del movimiento viene del salario real y cuánto del empleo; no como cifra oficial.",
                figura=construir_figura_barras_apiladas(
                    tabla, [("Remuneración real", "#6c8cf0"), ("Empleo asalariado", "#e0a83a")], "", "puntos porcentuales"
                ),
            )
        )
    ]
    lineas = {
        "Remuneración nominal": calcular_interanual_mensual(historico, "remuneraciones_nominal"),
        "Remuneración real": calcular_interanual_mensual(historico, "remuneraciones_real"),
        "Inflación (IPC)": obtener_serie(historico, "ipc_v12"),
    }
    graficos.append(
        _ancho_completo(
            construir_grafico_html(
                None, "Remuneraciones nominales, reales e inflación - variación interanual (%)", None,
                figura=construir_figura_lineas(lineas, ""),
            )
        )
    )
    return f"""<div class="por-estado">
        <h3>Masa salarial real (aproximación propia)</h3>
        <div class="graficos">{"".join(graficos)}</div>
    </div>"""


def construir_bloque_ipc_componentes(historico: pd.DataFrame) -> str:
    """Mismo contenido que bloque_ipc_componentes en dashboard.py."""
    comp = calcular_ipc_componentes_interanual(historico)
    if comp["IPC total"].empty:
        return ""
    principal = {k: comp[k] for k in ("IPC total", "IPC subyacente (SAE: sin alimentos ni energía)", "IPC sin volátiles")}
    aperturas = {k: comp[k] for k in ("Bienes sin volátiles", "Servicios sin volátiles", "Volátiles")}
    graficos = [
        construir_grafico_html(
            None, "IPC total y medidas subyacentes - variación interanual (%)",
            "El IPC total incluye todo; las medidas subyacentes quitan lo más volátil para ver la tendencia de fondo: "
            "SAE excluye alimentos y energía, 'sin volátiles' excluye además otros componentes de precio muy cambiante "
            "(alimentos frescos, combustibles, etc.). La línea punteada es la meta del Banco Central (3%).",
            figura=construir_figura_lineas(principal, "", meta=3, ventana_inicial=2),
        ),
        construir_grafico_html(
            None, "Bienes, servicios y volátiles - variación interanual (%)",
            "Bienes y servicios sin volátiles permiten ver si la inflación de fondo viene de los bienes (más ligada "
            "al dólar) o de los servicios (más ligada a salarios). Variaciones anuales oficiales del Banco Central/INE.",
            figura=construir_figura_lineas(aperturas, "", meta=3, ventana_inicial=2),
        ),
    ]
    return f"""<div class="por-estado">
        <h3>Inflación total vs. subyacente y sus componentes (variación interanual)</h3>
        <div class="graficos">{"".join(graficos)}</div>
    </div>"""


def construir_seccion_revisiones() -> str:
    """Archivo de valores anteriores que las fuentes oficiales revisaron (ver
    data_pipeline/common.py); mismo contenido que seccion_revisiones en dashboard.py."""
    if not REVISIONES_PATH.exists():
        return ""
    resumen, mayores = resumir_revisiones(pd.read_csv(REVISIONES_PATH), NOMBRES_SERIES)
    if resumen.empty:
        return ""
    return f"""<details class="categoria">
        <summary>Revisiones de datos</summary>
        <div class="categoria-contenido">
            <p class="definicion">Las fuentes oficiales (Banco Central, INE) revisan cifras de meses anteriores cada
            vez que publican. Los gráficos usan siempre el valor revisado (el vigente hoy), pero el valor anterior no
            se descarta: queda archivado acá con la fecha en que se detectó el cambio.</p>
            <p><strong>Resumen (últimos 90 días)</strong></p>
            {_tabla_html(resumen)}
            <p><strong>Los 15 cambios individuales más grandes</strong></p>
            {_tabla_html(mayores)}
        </div>
    </details>"""


def construir_seccion_calendario_y_comentarios(historico: pd.DataFrame) -> str:
    """Calendario de publicaciones del mes (fechas oficiales, ver
    calendario.py) y comentario automático por plantillas de los últimos
    datos (ver comentarios.py) -- mismo contenido que la sección homónima
    del dashboard de Streamlit.
    """
    hoy = hoy_chile()
    eventos = calendario_del_mes(hoy.year, hoy.month, historico, hoy)

    filas_calendario = ""
    if eventos:
        filas = []
        for e in eventos:
            indicador = e["indicador"] + (" <em>(fecha aprox.)</em>" if e["aproximado"] else "")
            filas.append(f"<tr><td>{e['dia']}</td><td>{indicador}</td><td>{e['estado']}</td></tr>")
        filas_calendario = f"""
        <p><strong>Publicaciones del mes</strong></p>
        <table class="calendario-tabla">
            <thead><tr><th>Día</th><th>Indicador</th><th>Estado</th></tr></thead>
            <tbody>{"".join(filas)}</tbody>
        </table>
        <p class="definicion">Fechas oficiales del INE (IPC, Empleo, IPP) y confirmadas contra notas de
        prensa del Banco Central (TPM). IMACEC y PIB trimestral son aproximados: el Banco Central no
        publica una lista fija tan clara como el INE, así que se calculan con la regla que el propio
        Banco Central aplica en la práctica (ver docstring de calendario.py). <strong>Estado:</strong>
        "publicado y cargado" significa que el dato ya está en este reporte; "publicado, aún sin cargar"
        es el rato entre que el INE/Banco Central publican y que el pipeline lo baja (corre una vez al
        día y, los días de publicación, reintenta cada 2 horas hasta que el dato llega).</p>
        """

    comentarios_html = "<p><strong>Últimos datos, comentados</strong></p>"
    for _clave, (titulo, funcion, _serie) in COMENTARIOS.items():
        texto = funcion(historico)
        if texto:
            comentarios_html += f"<p><strong>{titulo}</strong>: {texto}</p>"
    comentarios_html += (
        "<p class='definicion'>Comentario generado automáticamente con plantillas de texto "
        "(no con un modelo de lenguaje) a partir de los mismos cálculos que las tarjetas de abajo "
        "— se actualiza solo cuando el pipeline diario trae un dato nuevo.</p>"
    )

    return f"""<details class="categoria" open>
        <summary>Calendario y comentario — {MESES_ES[hoy.month - 1]} {hoy.year}</summary>
        <div class="categoria-contenido">
            {filas_calendario}
            {comentarios_html}
        </div>
    </details>"""


def construir_seccion_ocde() -> str:
    """Sección de referencia (no viene de historico.csv): compara a Chile contra
    el resto de los países de la OCDE en algunos de los indicadores que ya se
    siguen en el resto del dashboard. Ver data_pipeline/fetch_worldbank.py.
    """
    if not OCDE_PAISES_PATH.exists():
        return ""
    comparacion = json.loads(OCDE_PAISES_PATH.read_text(encoding="utf-8"))
    if not comparacion:
        return ""

    graficos = []
    for clave, (titulo, definicion) in OCDE_INDICADORES.items():
        datos_indicador = comparacion.get(clave)
        if not datos_indicador:
            continue
        fig = construir_figura_ranking_ocde(datos_indicador)
        fig.update_layout(template="plotly_dark", paper_bgcolor="#0e1117", plot_bgcolor="#0e1117")
        grafico_html = pio.to_html(fig, include_plotlyjs=False, full_html=False)
        graficos.append(
            f"""<div class="grafico-bloque">
                <h3>{titulo}</h3>
                <p class="definicion">{definicion}</p>
                <div class="grafico">{grafico_html}</div>
            </div>"""
        )

    if not graficos:
        return ""

    return f"""<details class="categoria">
        <summary>Países OCDE</summary>
        <div class="categoria-contenido">
            <div class="graficos-ocde">{"".join(graficos)}</div>
        </div>
    </details>"""


def construir_seccion_proyecciones(historico: pd.DataFrame) -> str:
    """Proyección estadística (ARIMA) de algunas series clave. Ver el docstring
    de proyecciones.py para la explicación completa de la metodología — acá
    solo se arma el HTML con lo que ese módulo calcula.
    """
    graficos = []
    for etiqueta, funcion_historico, definicion in SERIES_PROYECTABLES.values():
        serie_historica = funcion_historico(historico)
        if serie_historica.empty:
            continue
        proyeccion = proyectar_serie(serie_historica)
        fig = construir_figura_proyeccion(serie_historica, proyeccion)
        fig.update_layout(template="plotly_dark", paper_bgcolor="#0e1117", plot_bgcolor="#0e1117")
        grafico_html = pio.to_html(fig, include_plotlyjs=False, full_html=False)
        graficos.append(
            f"""<div class="grafico-bloque">
                <h3>{etiqueta}</h3>
                <p class="definicion">{definicion}</p>
                <div class="grafico">{grafico_html}</div>
            </div>"""
        )

    if not graficos:
        return ""

    return f"""<details class="categoria">
        <summary>Proyecciones</summary>
        <div class="categoria-contenido">
            <div class="graficos-ocde">{"".join(graficos)}</div>
        </div>
    </details>"""


def construir_seccion(categoria: dict, historico: pd.DataFrame, abierta: bool, bloque_extra: str = "") -> str:
    series_disponibles = [s for s in categoria["series"] if s in historico["serie"].unique()]
    computados_disponibles = [
        (clave, *COMPUTADOS[clave]) for clave in categoria["computados"] if COMPUTADOS[clave][1](historico)
    ]

    if not series_disponibles and not computados_disponibles:
        return ""

    tarjetas = []
    for serie in series_disponibles:
        datos_serie = historico[historico["serie"] == serie].sort_values("fecha")
        ultimo = datos_serie.iloc[-1]
        tarjetas.append(
            valor_kpi(NOMBRES_SERIES[serie], ultimo["valor"], describir_fecha_kpi(serie, ultimo["fecha"]))
        )

    for _, etiqueta_template, funcion in computados_disponibles:
        valor, fecha = funcion(historico)
        etiqueta = etiqueta_template.format(year=fecha.year)
        tarjetas.append(valor_kpi(etiqueta, valor, f"al {fecha.strftime('%d-%m-%Y')}", sufijo="%"))

    graficos = []
    for serie in series_disponibles:
        datos_serie = historico[historico["serie"] == serie].sort_values("fecha")
        datos_grafico = insertar_huecos(datos_serie)
        fig = px.line(datos_grafico, x="fecha", y="valor", markers=True, template="plotly_dark")
        fig.update_layout(
            margin=dict(l=10, r=10, t=10, b=10),
            xaxis_title="",
            yaxis_title="",
            paper_bgcolor="#0e1117",
            plot_bgcolor="#0e1117",
        )
        grafico_html = pio.to_html(fig, include_plotlyjs=False, full_html=False)
        definicion = DEFINICIONES.get(serie)
        definicion_html = f"<p class='definicion'>{definicion}</p>" if definicion else ""
        graficos.append(
            f"""<div class="grafico-bloque">
                <h3>{NOMBRES_SERIES[serie]}</h3>
                {definicion_html}
                <div class="grafico">{grafico_html}</div>
            </div>"""
        )

    atributo_open = " open" if abierta else ""
    return f"""<details class="categoria"{atributo_open}>
        <summary>{categoria['nombre']}</summary>
        <div class="categoria-contenido">
            <div class="kpis">{"".join(tarjetas)}</div>
            <div class="graficos">{"".join(graficos)}</div>
            {bloque_extra}
        </div>
    </details>"""


def generar() -> None:
    if not HISTORICO_PATH.exists():
        raise RuntimeError("No existe data/historico.csv todavía. Corré el pipeline primero.")

    historico = pd.read_csv(HISTORICO_PATH, parse_dates=["fecha"])
    ahora = datetime.now(timezone.utc).strftime("%d-%m-%Y %H:%M UTC")

    ticker = construir_ticker(historico)
    seccion_calendario = construir_seccion_calendario_y_comentarios(historico)
    BLOQUES_EXTRA = {
        "Estados Unidos": lambda h: construir_bloque_estados_eeuu(h),
        "Desigualdad": lambda h: construir_bloque_gini_estados(h),
        "Inflación y Política Monetaria": lambda h: construir_bloque_ipc_componentes(h),
        "Empleo": lambda h: construir_bloque_anio_movil_desempleo(h) + construir_bloque_masa_salarial(h),
        "Actividad Económica": lambda h: construir_bloque_imacec_sectores(h) + construir_bloque_pib_tendencia(h),
    }
    secciones = "".join(
        construir_seccion(
            categoria,
            historico,
            abierta=(i == 0),
            bloque_extra=BLOQUES_EXTRA[categoria["nombre"]](historico) if categoria["nombre"] in BLOQUES_EXTRA else "",
        )
        for i, categoria in enumerate(CATEGORIAS)
    )
    secciones += construir_seccion_comercio_exterior(historico)
    secciones += construir_seccion_proyecciones(historico)
    secciones += construir_seccion_revisiones()
    secciones += construir_seccion_ocde()

    html = f"""<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>Datos Económicos Chile</title>
{ESTILO}
{TICKER_ESTILO}
<script src="https://cdn.plot.ly/plotly-2.35.2.min.js"></script>
</head>
<body>
<h1>Datos Económicos Chile</h1>
<div class="generado">Generado el {ahora} · se actualiza vía GitHub Actions y esta página se recarga sola cuando hay una versión nueva</div>
{ticker}
{seccion_calendario}
{secciones}
{SCRIPT_TOGGLE}
{SCRIPT_REDIBUJO}
{SCRIPT_AUTORECARGA}
</body>
</html>"""

    SALIDA_PATH.parent.mkdir(parents=True, exist_ok=True)
    SALIDA_PATH.write_text(html, encoding="utf-8")
    print(f"Reporte generado en {SALIDA_PATH}")


if __name__ == "__main__":
    generar()
