// Monitor Chile: página estática que dibuja los JSON de data/ (generados por app/exportar_monitor.py).
// No calcula indicadores: solo formatea y grafica lo que ya viene calculado.

const FILTROS_CAL = [["todos", "Todos"], ["CL", "Chile"], ["US", "EE.UU."]];
const VISTAS = [["ultimo", "Último dato"], ["ytd", "En lo que va del año"], ["12m", "Últimos 12 meses"]];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const INTERVALO_REVISION_MS = 5 * 60 * 1000;

const ICONOS = {
  "trending-up": '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  tag: '<path d="M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.41l8.7 8.7a2.43 2.43 0 0 0 3.42 0l6.58-6.58a2.43 2.43 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
  dollar: '<line x1="12" y1="2" x2="12" y2="22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  percent: '<line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
  briefcase: '<rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  graduation: '<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  landmark: '<line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/>',
  "file-text": '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M8 13h8M8 17h8M8 9h2"/>',
  scale: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  luna: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
};
const icono = (nombre) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONOS[nombre] || ""}</svg>`;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---------- Formato de números (coma decimal, punto de miles: convención chilena) ----------
const formateadores = {};
function numero(valor, decimales) {
  if (!formateadores[decimales]) {
    formateadores[decimales] = new Intl.NumberFormat("de-DE", { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
  }
  return formateadores[decimales].format(valor);
}

function fmtValor(serie, valor) {
  const redondeado = Number(valor.toFixed(serie.decimales));
  const signo = redondeado < 0 ? "−" : serie.firmado && redondeado > 0 ? "+" : "";
  const abs = numero(Math.abs(redondeado), serie.decimales);
  if (serie.unidad === "%") return `${signo}${abs}%`;
  if (serie.unidad === "pp") return `${signo}${abs} p.p.`;
  if (serie.unidad === "CLP") return `${signo}$${abs}`;
  return `${signo}${serie.prefijo || ""}${abs}${serie.sufijo || ""}`;
}

// Formato para gráficos compuestos (llevan `unidad` y `decimales`, sin prefijo/sufijo propios).
function fmtGen(g, v) {
  if (v === null || v === undefined) return "";
  const dec = g.decimales ?? 1, abs = numero(Math.abs(v), dec), signo = v < 0 ? "−" : "";
  if (g.unidad === "%") return `${signo}${abs}%`;
  if (g.unidad === "pp") return `${signo}${abs} p.p.`;
  if (g.unidad === "US$") return `${signo}US$${abs}`;
  if (g.unidad === "US$ MM") return `${signo}US$${abs} MM`;
  return `${signo}${abs}`;
}

function fmtDelta(serie, delta) {
  if (delta === null || delta === undefined) return "";
  if (serie.delta_tipo === "abs") {
    const r = Number(delta.toFixed(serie.decimales));
    return `${r < 0 ? "−" : r > 0 ? "+" : ""}${numero(Math.abs(r), serie.decimales)}${serie.sufijo || ""}`;
  }
  // la TPM se mueve de a 0,25 pp: con un decimal una alza de 0,25 se leería «+0,3»
  const d = serie.delta_tipo === "pp" ? Math.max(1, Math.min(serie.decimales || 1, 2)) : 2;
  const redondeado = Number(delta.toFixed(d));
  const txt = (redondeado < 0 ? "−" : redondeado > 0 ? "+" : "") + numero(Math.abs(redondeado), d);
  return serie.delta_tipo === "pp" ? `${txt} p.p.` : `${txt}%`;
}

const NOMBRE_TONO = { mejor: "Mejor", peor: "Peor", igual: "Igual" };
const claseTono = (t) => `tono-${t ?? "null"}`;

// ---------- Estado ----------
const estado = { meta: null, indice: null, calendario: null, comentarios: null, graficos: [], detalles: {}, compuestos: {}, revisiones: null, renderId: 0, vista: "ultimo", filtroCal: "todos" };

async function pedirJSON(ruta, version) {
  const resp = await fetch(`data/${ruta}?v=${encodeURIComponent(version || "")}`, { cache: "no-cache" });
  if (!resp.ok) throw new Error(`${ruta}: HTTP ${resp.status}`);
  return resp.json();
}

async function cargarDatos() {
  const meta = await (await fetch(`data/meta.json?t=${Date.now()}`, { cache: "no-store" })).json();
  const v = meta.generado;
  const [indice, calendario, comentarios] = await Promise.all([
    pedirJSON("indice.json", v), pedirJSON("calendario.json", v), pedirJSON("comentarios.json", v),
  ]);
  Object.assign(estado, { meta, indice, calendario, comentarios, detalles: {}, compuestos: {}, revisiones: null });
}

async function cargarDetalle(id) {
  if (!estado.detalles[id]) estado.detalles[id] = await pedirJSON(`series/${id}.json`, estado.meta.generado);
  return estado.detalles[id];
}

async function cargarCompuesto(id) {
  if (!estado.compuestos[id]) estado.compuestos[id] = await pedirJSON(`graficos/${id}.json`, estado.meta.generado);
  return estado.compuestos[id];
}

async function cargarRevisiones() {
  if (!estado.revisiones) estado.revisiones = await pedirJSON("revisiones.json", estado.meta.generado);
  return estado.revisiones;
}

// ---------- Gráficos ----------
const css = (nombre) => getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();

function dibujarMini(contenedor, serie) {
  if (!window.echarts) return;
  const grafico = echarts.init(contenedor, null, { renderer: "svg" });
  const datos = serie.mini;
  const valores = datos.map((p) => p[1]);
  const numericos = valores.filter((v) => v !== null);
  const cruzaCero = Math.min(...numericos) < 0 && Math.max(...numericos) > 0;
  const acento = css("--accent");
  grafico.setOption({
    animation: false,
    grid: { left: 6, right: 8, top: 8, bottom: 4 },
    xAxis: { type: "category", show: false, data: datos.map((p) => p[0]), boundaryGap: false },
    yAxis: { type: "value", show: false, scale: true },
    tooltip: {
      trigger: "axis", confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"),
      textStyle: { color: css("--text"), fontSize: 12 },
      axisPointer: { type: "line", lineStyle: { color: css("--muted"), type: "dashed" } },
      formatter: (p) => (p[0].value === null || p[0].value === undefined ? "" : `${etiquetaFecha(p[0].axisValue, serie.frecuencia)}<br><b>${fmtValor(serie, p[0].value)}</b>`),
    },
    series: [{
      type: "line", data: valores, showSymbol: false, symbolSize: 7, lineStyle: { width: 2, color: acento },
      itemStyle: { color: acento },
      areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: acento + "55" }, { offset: 1, color: acento + "00" }]) },
      markPoint: { silent: true, symbol: "circle", symbolSize: 8, itemStyle: { color: acento }, label: { show: false }, data: [{ coord: [datos.length - 1, valores[valores.length - 1]] }] },
      markLine: cruzaCero ? { silent: true, symbol: "none", label: { show: false }, lineStyle: { color: css("--muted"), type: "dashed", opacity: 0.5 }, data: [{ yAxis: 0 }] } : undefined,
    }],
  });
  const observador = new ResizeObserver(() => grafico.resize());
  observador.observe(contenedor);
  estado.graficos.push({ grafico, observador });
}

function limpiarGraficos() {
  for (const { grafico, observador } of estado.graficos) {
    observador.disconnect();
    grafico.dispose();
  }
  estado.graficos = [];
}

function etiquetaFecha(iso, frecuencia) {
  const [a, m, d] = iso.split("-");
  if (frecuencia === "M") return `${MESES[Number(m) - 1]} ${a}`;
  if (frecuencia === "T") return `T${Math.floor((Number(m) - 1) / 3) + 1} ${a}`;
  if (frecuencia === "A") return a;
  return `${d}-${m}-${a}`;
}

// ---------- Estado de los datos y búsqueda ----------
const norm = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const diasDesde = (iso) => Math.floor((Date.now() - new Date(iso + "T00:00:00Z").getTime()) / 86400000);

// Las series de las vistas "en el año" / "12 meses" se calculan de otras: contarlas aparte duplicaría los avisos.
function idsDerivados() {
  const base = new Set([...estado.indice.temas.flatMap((t) => [t.serie, ...t.secundarias]), ...estado.indice.series.map((x) => x.id).filter((id) => !estado.indice.temas.some((t) => Object.values(t.vistas || {}).includes(id)))]);
  return new Set(estado.indice.temas.flatMap((t) => Object.values(t.vistas || {})).filter((id) => !base.has(id)));
}
const seriesBase = () => { const d = idsDerivados(); return estado.indice.series.filter((s) => !d.has(s.id)); };
const seriesDemoradas = () => seriesBase().filter((s) => s.alerta !== false && diasDesde(s.ultimo.fecha) > s.max_dias);
const horasDesdeGenerado = () => (Date.now() - new Date(estado.meta.generado).getTime()) / 3600000;
const pipelineAtrasado = () => horasDesdeGenerado() > 72;

const todasLasPestanas = () => [...estado.indice.temas, ...(estado.indice.secciones || [])];

function buscar(texto) {
  const tokens = norm(texto).split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const nombrePestana = Object.fromEntries(todasLasPestanas().map((t) => [t.id, t.nombre]));
  const candidatos = [
    ...estado.indice.series.map((s) => ({
      titulo: s.nombre, sub: nombrePestana[s.tema] || "", valor: fmtValor(s, s.ultimo.valor), hash: `#/serie/${s.id}`,
      pajar: `${norm(s.nombre)} ${norm(nombrePestana[s.tema] || "")} ${norm(s.fuente)} ${norm(s.definicion || "")}`,
    })),
    ...(estado.indice.graficos || []).map((g) => ({
      titulo: g.nombre, sub: `${nombrePestana[g.pestana] || ""} · gráfico`, valor: "", hash: `#/${g.pestana}/${g.id}`,
      pajar: `${norm(g.nombre)} ${norm(nombrePestana[g.pestana] || "")} ${norm(g.definicion || "")}`,
    })),
    ...todasLasPestanas().map((t) => ({ titulo: t.nombre, sub: "Sección", valor: "", hash: `#/${t.id}`, pajar: `${norm(t.nombre)} ${norm(t.intro || "")}` })),
  ];
  return candidatos
    .filter((c) => tokens.every((t) => c.pajar.includes(t)))
    .map((c) => ({ ...c, puntaje: tokens.every((t) => norm(c.titulo).includes(t)) ? 0 : 1 }))
    .sort((a, b) => a.puntaje - b.puntaje)
    .slice(0, 10);
}

function activarBuscador() {
  const entrada = document.getElementById("buscar"), lista = document.getElementById("resultados");
  if (!entrada) return;
  let items = [], activo = -1;
  const cerrar = () => { lista.hidden = true; entrada.setAttribute("aria-expanded", "false"); activo = -1; };
  const marcar = (i) => {
    activo = i;
    [...lista.children].forEach((li, k) => li.setAttribute("aria-selected", String(k === i)));
    if (i >= 0) entrada.setAttribute("aria-activedescendant", lista.children[i].id); else entrada.removeAttribute("aria-activedescendant");
  };
  const ir = (item) => { cerrar(); entrada.value = ""; location.hash = item.hash; entrada.blur(); };
  const pintar = () => {
    items = buscar(entrada.value);
    if (!entrada.value.trim()) return cerrar();
    lista.innerHTML = items.length
      ? items.map((c, i) => `<li role="option" id="res-${i}" data-i="${i}" aria-selected="false"><span>${esc(c.titulo)}<small>${esc(c.sub)}</small></span><b class="num">${esc(c.valor)}</b></li>`).join("")
      : '<li class="sin-resultados" role="presentation">Sin resultados</li>';
    lista.hidden = false; entrada.setAttribute("aria-expanded", "true"); activo = -1;
  };
  entrada.addEventListener("input", pintar);
  entrada.addEventListener("focus", pintar);
  entrada.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" && items.length) { e.preventDefault(); marcar((activo + 1) % items.length); }
    else if (e.key === "ArrowUp" && items.length) { e.preventDefault(); marcar((activo - 1 + items.length) % items.length); }
    else if (e.key === "Enter" && items.length) { e.preventDefault(); ir(items[activo >= 0 ? activo : 0]); }
    else if (e.key === "Escape") { cerrar(); entrada.blur(); }
  });
  lista.addEventListener("mousedown", (e) => { const li = e.target.closest("li[data-i]"); if (li) { e.preventDefault(); ir(items[Number(li.dataset.i)]); } });
  entrada.addEventListener("blur", () => setTimeout(cerrar, 100));
}

// ---------- Piezas de la página ----------
const serieDe = (id) => estado.indice.series.find((s) => s.id === id);

function htmlEncabezado() {
  const tema = document.documentElement.getAttribute("data-theme");
  const n = seriesDemoradas().length;
  const aviso = pipelineAtrasado()
    ? `<a class="aviso-demora" href="#/estado">Datos sin actualizar hace ${Math.floor(horasDesdeGenerado() / 24)} días</a>`
    : n > 0 ? `<a class="aviso-demora" href="#/estado">${n} ${n === 1 ? "serie demorada" : "series demoradas"}</a>` : "";
  return `<header class="contenedor encabezado">
    <a class="marca" href="#/">Monitor Chile<small>La economía chilena en datos</small></a>
    <div class="buscador" role="search">
      <input id="buscar" type="search" placeholder="Buscar: inflación, dólar…  ( / )" autocomplete="off" aria-label="Buscar indicador"
        role="combobox" aria-expanded="false" aria-controls="resultados" aria-autocomplete="list">
      <ul id="resultados" role="listbox" hidden></ul>
    </div>
    <nav class="nav-links" aria-label="Enlaces">
      ${aviso}
      <a class="opcional" href="../">Reporte completo</a>
      <a class="opcional" href="https://datos-economicos-chile.streamlit.app" target="_blank" rel="noopener">Dashboard interactivo ↗</a>
    </nav>
    <button class="boton-icono" id="cambiar-tema" type="button" aria-label="Cambiar entre tema claro y oscuro" title="Cambiar tema">${icono(tema === "dark" ? "sol" : "luna")}</button>
  </header>`;
}

// Cinta de mercado (como la del reporte completo): último dato de las series de mercado con su variación.
function htmlCinta() {
  const items = [["tipo_cambio", "Dólar"], ["cobre_precio", "Cobre"], ["ipsa", "IPSA"], ["sp500", "S&P 500"], ["vix", "VIX"], ["tpm", "TPM"]]
    .map(([id, etq]) => ({ s: serieDe(id), etq })).filter((x) => x.s);
  if (!items.length) return "";
  const una = items.map(({ s, etq }) => {
    const d = s.delta, sube = d !== null && d > 0.005, baja = d !== null && d < -0.005;
    const flecha = sube ? "▲" : baja ? "▼" : "•";
    const variacion = d === null ? "" : fmtDelta(s, d);
    return `<a class="cinta-item" href="#/serie/${esc(s.id)}"><span class="cinta-nombre">${esc(etq)}</span> <b class="num">${fmtValor(s, s.ultimo.valor)}</b>
      <span class="${sube ? "cinta-sube" : baja ? "cinta-baja" : ""} num">${flecha} ${variacion}</span></a>`;
  }).join("");
  return `<div class="cinta" role="region" aria-label="Mercado"><div class="cinta-pista">${una}${una}</div></div>`;
}

function htmlPestanas(activa) {
  const items = [{ id: "", nombre: "Visión general" }, ...todasLasPestanas().map((t) => ({ id: t.id, nombre: t.nombre }))];
  return `<nav class="pestanas" aria-label="Temas y secciones">${items
    .map((t) => `<a class="pestana" href="#/${t.id}" ${t.id === activa ? 'aria-current="page"' : ""}>${esc(t.nombre)}</a>`)
    .join("")}</nav>`;
}

function htmlSelectorVista() {
  return `<div class="vistas" role="group" aria-label="Período que muestran las tarjetas">${VISTAS.map(
    ([id, etq]) => `<button type="button" data-vista="${id}" aria-pressed="${estado.vista === id}">${etq}</button>`
  ).join("")}</div>`;
}

function htmlLinea() {
  const { hoy } = estado.calendario;
  const textoEstado = { pendiente: "Pendiente", hoy: "Se publica hoy", sin_cargar: "Publicado, cargando…" };
  // el filtro se aplica sobre el calendario completo: se muestran los últimos 4 eventos pasados y los próximos 8 del país elegido
  const todos = estado.calendario.eventos.filter((e) => estado.filtroCal === "todos" || e.pais === estado.filtroCal);
  const eventos = [...todos.filter((e) => e.fecha <= hoy).slice(-4), ...todos.filter((e) => e.fecha > hoy).slice(0, estado.filtroCal === "todos" ? 10 : 8)];
  let divisor = false;
  const piezas = eventos.map((e) => {
    let previo = "";
    if (!divisor && e.fecha > hoy) {
      divisor = true;
      previo = '<li class="divisor-hoy" aria-label="Hoy" id="marca-hoy"></li>';
    }
    const [, m, d] = e.fecha.split("-");
    const serie = e.estado === "cargado" && e.tarjeta ? serieDe(e.tarjeta) : null;
    let dato = "";
    if (e.texto_valor) {
      dato = `<div class="dato num">${esc(e.texto_valor)}</div><div class="dato-sub">${serie ? `<a href="#/serie/${esc(serie.id)}">Rango objetivo</a>` : "Rango objetivo"}</div>`;
    } else if (serie && e.valor !== undefined && e.valor !== null) {
      dato = `<div class="dato num">${fmtValor(serie, e.valor)}</div><div class="dato-sub"><a href="#/serie/${esc(serie.id)}">${esc(serie.nombre)}</a> · ${esc(e.etiqueta || serie.ultimo.etiqueta)}</div>`;
    }
    const estadoTxt = e.estado === "cargado" ? (dato ? "" : "Publicado") : textoEstado[e.estado];
    const pais = e.pais === "US" ? '<span class="pais pais-us">EE.UU.</span>' : '<span class="pais pais-cl">Chile</span>';
    return `${previo}<li class="evento ${e.estado}">
      <div class="fecha">${Number(d)} ${MESES[Number(m) - 1]} ${pais}</div>
      <div class="punto"></div>
      <div class="nombre">${esc(e.indicador)}${e.aproximado ? '<span class="aprox" title="Fecha aproximada: el Banco Central no publica una lista fija">aprox.</span>' : ""}</div>
      ${dato}
      ${estadoTxt ? `<div class="estado">${estadoTxt}</div>` : ""}
    </li>`;
  });
  const filtros = `<div class="rangos" id="filtro-cal" role="group" aria-label="País del calendario">${FILTROS_CAL.map(([id, etq]) => `<button type="button" data-cal="${id}" aria-pressed="${estado.filtroCal === id}">${etq}</button>`).join("")}</div>`;
  return `<section class="bloque" aria-labelledby="t-linea">
    <div class="bloque-cabecera"><h2 id="t-linea">Últimos datos y lo que viene</h2>${filtros}</div>
    <div class="linea-scroll" id="linea-scroll"><ol class="linea">${piezas.join("")}</ol></div>
    <p class="bloque-nota">Fechas oficiales de Chile (INE, Banco Central: TPM) y de EE.UU. (Reserva Federal, BLS, BEA). IMACEC y PIB trimestral de Chile son aproximadas.
      Las fechas de EE.UU. de 2026 se copian de los calendarios oficiales y pueden correrse. Cada dato muestra el valor de su período (no el último disponible).</p>
  </section>`;
}

function htmlTono(serie) {
  if (serie.delta === null) return "";
  const base = serie.previo ? ` vs. ${esc(serie.previo.etiqueta)}` : "";
  const delta = fmtDelta(serie, serie.delta);
  if (!serie.tono) return `<div class="tono"><span class="num">${delta}</span>${base}</div>`;
  return `<div class="tono"><b class="${claseTono(serie.tono)}">${NOMBRE_TONO[serie.tono]}</b> · <span class="num">${delta}</span>${base}</div>`;
}

// Tarjeta grande de la portada: un tema, con su indicador principal y los secundarios en filas.
function htmlTarjetaTema(tema) {
  const idPrincipal = (tema.vistas && tema.vistas[estado.vista]) || tema.serie;
  const s = serieDe(idPrincipal);
  const filas = tema.secundarias
    .filter((id) => id !== idPrincipal)
    .map((id) => serieDe(id))
    .filter(Boolean)
    .map((x) => {
      const flecha = x.delta === null || Math.abs(x.delta) < 0.05 ? "" : x.delta > 0 ? "▲" : "▼";
      return `<li><a href="#/serie/${esc(x.id)}">${esc(x.nombre)}</a><span class="num">${fmtValor(x, x.ultimo.valor)}<span class="flecha ${claseTono(x.tono)}" aria-label="${x.delta > 0 ? "subió" : "bajó"} respecto al período anterior">${flecha}</span></span></li>`;
    })
    .join("");
  return `<article class="tarjeta">
    <h2 class="tarjeta-titulo">${icono(tema.icono)}<a href="#/${tema.id}">${esc(tema.nombre)}</a></h2>
    <div class="indicador"><a class="enlace-tarjeta" href="#/serie/${esc(s.id)}">${esc(s.nombre)}</a> · ${esc(s.ultimo.etiqueta)}</div>
    <div class="valor num">${fmtValor(s, s.ultimo.valor)}</div>
    ${htmlTono(s)}
    <div class="mini" data-serie="${esc(s.id)}" role="img" aria-label="Evolución reciente de ${esc(s.nombre)}"></div>
    ${filas ? `<ul class="secundarias">${filas}</ul>` : ""}
    <div class="fuente">Fuente: ${esc(s.fuente)}</div>
  </article>`;
}

// Tarjeta de un indicador, en la página de cada tema.
function htmlTarjetaSerie(s) {
  return `<article class="tarjeta">
    <div class="indicador"><a class="enlace-tarjeta" href="#/serie/${esc(s.id)}">${esc(s.nombre)}</a> · ${esc(s.ultimo.etiqueta)}</div>
    <div class="valor num">${fmtValor(s, s.ultimo.valor)}</div>
    ${htmlTono(s)}
    <div class="mini" data-serie="${esc(s.id)}" role="img" aria-label="Evolución reciente de ${esc(s.nombre)}"></div>
    <div class="fuente">Fuente: ${esc(s.fuente)}</div>
  </article>`;
}

function htmlComentarios() {
  if (!estado.comentarios.length) return "";
  return `<section class="bloque comentarios" aria-labelledby="t-coment">
    <h2 id="t-coment">Lo último, comentado</h2>
    ${estado.comentarios.map((c) => `<p><strong>${esc(c.titulo)}</strong>: ${esc(c.texto)}</p>`).join("")}
    <p class="bloque-nota">Comentario generado automáticamente con plantillas de texto (no con un modelo de lenguaje) a partir de los mismos datos de las tarjetas.</p>
  </section>`;
}

function htmlPie() {
  const g = new Date(estado.meta.generado);
  const hora = new Intl.DateTimeFormat("es-CL", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Santiago" }).format(g);
  return `<footer class="contenedor pie">
    Datos: Banco Central de Chile, INE, Yahoo Finance. Actualizado ${esc(hora)} (hora de Chile); la página se refresca sola cuando hay datos nuevos.<br>
    «Mejor» y «peor» comparan contra el período anterior según si que el indicador suba es bueno o malo para la economía; el dólar, la bolsa y la TPM no llevan juicio.
    Es información de referencia, no una recomendación de inversión. <a href="#/estado">Estado de los datos</a> · <a href="../">Reporte completo</a> · <a href="https://datos-economicos-chile.streamlit.app" target="_blank" rel="noopener">Dashboard interactivo</a>
  </footer>`;
}

// ---------- Página «Estado de los datos» ----------
function htmlEstado() {
  const temas = Object.fromEntries(todasLasPestanas().map((t) => [t.id, t.nombre]));
  const filas = seriesBase().map((s) => {
    const dias = diasDesde(s.ultimo.fecha);
    return { s, dias, demorada: s.alerta !== false && dias > s.max_dias };
  }).sort((a, b) => Number(b.demorada) - Number(a.demorada) || a.s.tema.localeCompare(b.s.tema));
  const n = filas.filter((f) => f.demorada).length;
  const hora = new Intl.DateTimeFormat("es-CL", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Santiago" }).format(new Date(estado.meta.generado));
  const horas = Math.floor(horasDesdeGenerado());
  return `<div class="migas"><a href="#/">← Monitor</a></div>
    <h1 class="detalle-titulo">Estado de los datos</h1>
    <p class="detalle-def">${n === 0 ? "Todas las series están al día." : `${n} ${n === 1 ? "serie está demorada" : "series están demoradas"}.`}
      Una serie se considera demorada cuando su último dato es más antiguo de lo que corresponde según el calendario de publicación de su fuente.</p>
    <section class="bloque">
      <p class="bloque-nota">Última actualización del sitio: ${esc(hora)} (hace ${horas < 1 ? "menos de una hora" : horas + " h"}).${pipelineAtrasado() ? " <strong>El sitio no se actualiza hace más de 3 días: revisar el workflow en GitHub Actions.</strong>" : ""}</p>
      <div class="tabla-ancha"><table class="tabla-datos izq">
        <caption class="solo-lectores">Antigüedad del último dato de cada serie</caption>
        <thead><tr><th scope="col">Indicador</th><th scope="col">Tema</th><th scope="col">Fuente</th><th scope="col">Último dato</th><th scope="col">Antigüedad</th><th scope="col">Límite esperado</th><th scope="col">Estado</th></tr></thead>
        <tbody>${filas.map(({ s, dias, demorada }) => `<tr>
          <td><a href="#/serie/${esc(s.id)}">${esc(s.nombre)}</a></td><td>${esc(temas[s.tema] || "")}</td><td>${esc(s.fuente)}</td>
          <td>${esc(s.ultimo.etiqueta)}</td><td class="num">${dias} d</td><td class="num">${s.max_dias} d</td>
          <td class="${demorada ? "tono-igual" : "tono-mejor"}"><b>${demorada ? "Demorada" : s.alerta === false ? "Sin seguimiento (fuente discontinua)" : "Al día"}</b></td></tr>`).join("")}</tbody>
      </table></div>
    </section>`;
}

// ---------- Página de detalle de un indicador ----------
const RANGOS = [["1A", 1], ["3A", 3], ["5A", 5], ["Todo", null]];

function recortar(datos, anios) {
  if (!anios) return datos;
  const corte = new Date(datos[datos.length - 1][0] + "T00:00:00Z");
  corte.setUTCFullYear(corte.getUTCFullYear() - anios);
  const iso = corte.toISOString().slice(0, 10);
  return datos.filter((p) => p[0] >= iso);
}

function etiquetaEje(iso, frecuencia) {
  const [a, m, d] = iso.split("-");
  if (frecuencia === "A") return a;
  if (frecuencia === "D") return `${Number(d)} ${MESES[Number(m) - 1]} ${a.slice(2)}`;
  return `${MESES[Number(m) - 1]} ${a.slice(2)}`;
}

function opcionGrande(serie, detalle, anios) {
  const datos = recortar(detalle.datos, anios);
  const valores = datos.map((p) => p[1]);
  const numericos = valores.filter((v) => v !== null);
  const min = Math.min(...numericos), max = Math.max(...numericos);
  const decEje = max - min < 10 ? 1 : 0;
  const acento = css("--accent"), muted = css("--muted");
  const barras = detalle.tipo === "barras";
  const lineasRef = [];
  if (detalle.meta !== null && detalle.meta !== undefined) {
    lineasRef.push({ yAxis: detalle.meta, label: { formatter: `Meta ${numero(detalle.meta, 0)}%`, color: muted, position: "insideEndTop" } });
  }
  if (min < 0 && max > 0) lineasRef.push({ yAxis: 0, label: { show: false } });
  return {
    animation: false,
    grid: { left: 52, right: 22, top: 18, bottom: 30 },
    tooltip: {
      trigger: "axis", confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"),
      textStyle: { color: css("--text"), fontSize: 13 },
      axisPointer: { type: barras ? "shadow" : "line", lineStyle: { color: muted, type: "dashed" } },
      formatter: (p) => (p[0].value === null || p[0].value === undefined ? "" : `${etiquetaFecha(p[0].axisValue, detalle.frecuencia)}<br><b>${fmtValor(detalle, p[0].value)}</b>`),
    },
    xAxis: {
      type: "category", data: datos.map((p) => p[0]), boundaryGap: barras,
      axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisTick: { show: false },
      axisLabel: { color: muted, hideOverlap: true, formatter: (v) => etiquetaEje(v, detalle.frecuencia) },
    },
    yAxis: {
      type: "value", scale: !barras,
      splitLine: { lineStyle: { color: css("--border") } },
      axisLabel: { color: muted, formatter: (v) => numero(v, decEje) + (detalle.unidad === "%" ? "%" : "") },
    },
    series: [{
      type: barras ? "bar" : "line",
      data: barras
        ? valores.map((v) => ({ value: v, itemStyle: { color: v >= 0 ? acento : css("--igual"), borderRadius: v >= 0 ? [2, 2, 0, 0] : [0, 0, 2, 2] } }))
        : valores,
      showSymbol: !barras && datos.length <= 60, symbolSize: 6, lineStyle: { width: 2.2, color: acento }, itemStyle: { color: acento },
      areaStyle: barras ? undefined : { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: acento + "40" }, { offset: 1, color: acento + "00" }]) },
      markPoint: barras ? undefined : { silent: true, symbol: "circle", symbolSize: 9, itemStyle: { color: acento }, label: { show: false }, data: [{ coord: [datos.length - 1, valores[valores.length - 1]] }] },
      markLine: lineasRef.length ? { silent: true, symbol: "none", lineStyle: { color: muted, type: "dashed", opacity: 0.6 }, data: lineasRef } : undefined,
    }],
  };
}

function dibujarGrande(contenedor, serie, detalle, anios) {
  const grafico = echarts.init(contenedor, null, { renderer: "canvas" });
  grafico.setOption(opcionGrande(serie, detalle, anios));
  const observador = new ResizeObserver(() => grafico.resize());
  observador.observe(contenedor);
  estado.graficos.push({ grafico, observador });
  return grafico;
}

function descargarCSV(detalle) {
  const filas = ["fecha,valor", ...detalle.datos.filter((p) => p[1] !== null).map((p) => `${p[0]},${p[1]}`)];
  const url = URL.createObjectURL(new Blob([filas.join("\n") + "\n"], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${detalle.id}.csv` });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function htmlTabla(serie, detalle) {
  const ultimos = detalle.datos.filter((p) => p[1] !== null).slice(-13); // los null marcan tramos sin datos (gráfico cortado)
  const filas = [];
  for (let i = ultimos.length - 1; i >= 1; i--) {
    const delta = serie.delta_tipo === "pp" ? ultimos[i][1] - ultimos[i - 1][1]
      : ultimos[i - 1][1] ? (ultimos[i][1] / ultimos[i - 1][1] - 1) * 100 : null;
    filas.push(`<tr><td>${etiquetaFecha(ultimos[i][0], serie.frecuencia)}</td><td class="num">${fmtValor(serie, ultimos[i][1])}</td><td class="num">${fmtDelta(serie, delta)}</td></tr>`);
  }
  return `<table class="tabla-datos"><caption class="solo-lectores">Últimos datos de ${esc(serie.nombre)}</caption>
    <thead><tr><th scope="col">Período</th><th scope="col">Valor</th><th scope="col">Cambio vs. anterior</th></tr></thead><tbody>${filas.join("")}</tbody></table>`;
}

function htmlRevisiones(detalle) {
  const rev = detalle.revisiones || [];
  if (!rev.length) return "";
  const fmt = (r, v) => numero(v, 2) + (r.unidad === "%" ? "%" : "");
  const fuentes = [...new Set(rev.map((r) => r.serie))].join(", ");
  return `<section class="bloque" aria-labelledby="t-rev"><h2 id="t-rev">Revisiones de datos</h2>
    <p class="bloque-nota">Las fuentes oficiales revisan cifras de períodos anteriores. El gráfico usa siempre el valor vigente; acá queda el valor
      anterior de cada revisión detectada. Valores de «${esc(fuentes)}», la serie original de la que sale este indicador.</p>
    <div class="tabla-ancha"><table class="tabla-datos izq"><caption class="solo-lectores">Revisiones detectadas</caption>
      <thead><tr><th scope="col">Serie</th><th scope="col">Período</th><th scope="col">Valor anterior</th><th scope="col">Valor nuevo</th><th scope="col">Detectado</th></tr></thead>
      <tbody>${rev.map((r) => `<tr><td>${esc(r.serie)}</td><td>${etiquetaFecha(r.fecha, detalle.frecuencia)}</td><td class="num">${fmt(r, r.anterior)}</td><td class="num">${fmt(r, r.nuevo)}</td><td class="num">${r.detectado.split("-").reverse().join("-")}</td></tr>`).join("")}</tbody>
    </table></div></section>`;
}

function htmlDetalle(serie, detalle) {
  const tema = todasLasPestanas().find((t) => t.id === serie.tema);
  const url = location.href.split("#")[0] + "#/serie/" + serie.id;
  const texto = `${serie.nombre}: ${fmtValor(serie, serie.ultimo.valor)} (${serie.ultimo.etiqueta})`;
  const enc = encodeURIComponent;
  const relacionados = estado.indice.series.filter((x) => x.tema === serie.tema && x.id !== serie.id);
  const porDefecto = serie.frecuencia === "D" ? 1 : 5;
  return `<div class="migas"><a href="#/${esc(serie.tema)}">← Monitor · ${esc(tema ? tema.nombre : "")}</a></div>
    <h1 class="detalle-titulo">${esc(serie.nombre)}</h1>
    <p class="detalle-def">${esc(detalle.definicion)}</p>
    <div class="detalle-grid">
      <aside>
        <div class="tarjeta">
          <div class="indicador">${esc(serie.nombre)}</div>
          <div class="valor num">${fmtValor(serie, serie.ultimo.valor)}</div>
          <div class="indicador">${esc(serie.ultimo.etiqueta)}</div>
          ${htmlTono(serie)}
          <div class="mini" data-serie="${esc(serie.id)}" role="img" aria-label="Evolución reciente"></div>
          <div class="fuente">Fuente: ${esc(serie.fuente)}</div>
        </div>
        <div class="compartir" role="group" aria-label="Compartir">
          <a class="boton-chico" target="_blank" rel="noopener" href="https://wa.me/?text=${enc(texto + " " + url)}">WhatsApp</a>
          <a class="boton-chico" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${enc(texto)}&url=${enc(url)}">X</a>
          <a class="boton-chico" target="_blank" rel="noopener" href="https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}">LinkedIn</a>
          <a class="boton-chico" target="_blank" rel="noopener" href="https://t.me/share/url?url=${enc(url)}&text=${enc(texto)}">Telegram</a>
          <button class="boton-chico" type="button" id="copiar-enlace">Copiar enlace</button>
        </div>
      </aside>
      <section class="bloque grande" aria-label="Gráfico">
        <div class="bloque-cabecera">
          <h2>${esc(serie.nombre)}</h2>
          <div class="rangos" role="group" aria-label="Rango de tiempo">${RANGOS.map(([etq, a]) => `<button type="button" data-anios="${a ?? ""}" aria-pressed="${a === porDefecto}">${etq}</button>`).join("")}</div>
        </div>
        <div class="grande-grafico" id="grafico-grande" role="img" aria-label="Gráfico de ${esc(serie.nombre)}"></div>
      </section>
    </div>
    <section class="bloque" aria-labelledby="t-tabla">
      <div class="bloque-cabecera"><h2 id="t-tabla">Últimos datos</h2><button class="boton-chico" type="button" id="bajar-csv">Descargar serie completa (CSV)</button></div>
      ${htmlTabla(serie, detalle)}
    </section>
    ${htmlRevisiones(detalle)}
    ${relacionados.length ? `<section class="bloque" aria-labelledby="t-rel"><h2 id="t-rel">Otros indicadores de ${esc(tema ? tema.nombre : "")}</h2>
      <ul class="relacionados">${relacionados.map((x) => `<li><a href="#/serie/${esc(x.id)}"><span>${esc(x.nombre)}</span><span class="num">${fmtValor(x, x.ultimo.valor)}</span></a></li>`).join("")}</ul></section>` : ""}`;
}

function activarDetalle(serie, detalle) {
  const contenedor = document.getElementById("grafico-grande");
  let anios = serie.frecuencia === "D" ? 1 : 5;
  const grafico = dibujarGrande(contenedor, serie, detalle, anios);
  document.querySelectorAll(".rangos button").forEach((b) =>
    b.addEventListener("click", () => {
      anios = b.dataset.anios ? Number(b.dataset.anios) : null;
      document.querySelectorAll(".rangos button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      grafico.setOption(opcionGrande(serie, detalle, anios), true);
    })
  );
  document.getElementById("bajar-csv").addEventListener("click", () => descargarCSV(detalle));
  const copiar = document.getElementById("copiar-enlace");
  copiar.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      copiar.textContent = "¡Copiado!";
    } catch (e) {
      copiar.textContent = "Copia la URL de la barra";
    }
    setTimeout(() => (copiar.textContent = "Copiar enlace"), 2000);
  });
}

// ---------- Gráficos compuestos y secciones ----------
const PALETA = () => [css("--accent"), "#e8c15a", "#5fd38d", "#f08a7a", "#c792ea", "#5ec4c4"];
const CONFIGURABLE_EN_TIEMPO = (g) => ["lineas", "barras_apiladas", "proyeccion"].includes(g.tipo) && g.frecuencia !== "A";

function unirFechas(listas) {
  return [...new Set(listas.flat().map((p) => p[0]))].sort();
}
function alinear(datos, fechas) {
  const m = new Map(datos.map((p) => [p[0], p[1]]));
  return fechas.map((f) => (m.has(f) ? m.get(f) : null));
}
function corteIso(g, anios) {
  if (!anios) return "0000-00-00";
  const ultimas = g.series.map((s) => s.datos[s.datos.length - 1][0]).sort();
  const c = new Date(ultimas[ultimas.length - 1] + "T00:00:00Z");
  c.setUTCFullYear(c.getUTCFullYear() - anios);
  return c.toISOString().slice(0, 10);
}

function tooltipCompuesto(g, extra) {
  return {
    trigger: "axis", confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"),
    textStyle: { color: css("--text"), fontSize: 13 },
    axisPointer: { type: g.tipo === "barras_apiladas" ? "shadow" : "line", lineStyle: { color: css("--muted"), type: "dashed" } },
    formatter: (ps) => {
      const filas = ps.filter((p) => p.value !== null && p.value !== undefined && !String(p.seriesName).startsWith("__"));
      if (!filas.length) return "";
      const cuerpo = filas.map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${fmtGen(g, p.value)}</b>`).join("<br>");
      return `${etiquetaFecha(ps[0].axisValue, g.frecuencia)}<br>${cuerpo}${extra ? extra(ps[0].axisValue) : ""}`;
    },
  };
}

function ejesTiempo(g, fechas, barras) {
  const muted = css("--muted");
  let min = Infinity, max = -Infinity;
  return {
    xAxis: {
      type: "category", data: fechas, boundaryGap: barras,
      axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisTick: { show: false },
      axisLabel: { color: muted, hideOverlap: true, formatter: (v) => etiquetaEje(v, g.frecuencia) },
    },
    yAxis: {
      type: "value", scale: !barras, splitLine: { lineStyle: { color: css("--border") } },
      axisLabel: { color: muted, formatter: (v) => fmtGen({ ...g, decimales: Math.abs(v) < 10 && !Number.isInteger(v) ? 1 : 0 }, v) },
    },
  };
}

function referencias(g, valores) {
  const muted = css("--muted"), refs = [];
  if (g.meta !== null && g.meta !== undefined) refs.push({ yAxis: g.meta, label: { formatter: `Meta ${numero(g.meta, 0)}%`, color: muted, position: "insideEndTop" } });
  const nums = valores.filter((v) => v !== null && v !== undefined);
  if (nums.length && Math.min(...nums) < 0 && Math.max(...nums) > 0) refs.push({ yAxis: 0, label: { show: false } });
  return refs.length ? { silent: true, symbol: "none", lineStyle: { color: muted, type: "dashed", opacity: 0.6 }, data: refs } : undefined;
}

function opcionRanking(g) {
  const filas = [...g.filas].sort((a, b) => a.valor - b.valor), acento = css("--accent");
  return {
    animation: false,
    grid: { left: 8, right: 64, top: 8, bottom: 8, containLabel: true },
    tooltip: {
      trigger: "item", confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
      formatter: (p) => `${esc(p.name)}: <b>${fmtGen(g, p.value)}</b><br>Año: ${esc(filas[p.dataIndex].anio)}`,
    },
    xAxis: { type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => fmtGen({ ...g, decimales: 0 }, v) } },
    yAxis: {
      type: "category", data: filas.map((f) => f.nombre), axisTick: { show: false }, axisLine: { show: false },
      axisLabel: { fontSize: 11, interval: 0, color: (_v, i) => (filas[i] && filas[i].destacado ? acento : css("--muted")), fontWeight: "normal" },
    },
    series: [{
      type: "bar", barMaxWidth: 16,
      data: filas.map((f) => ({ value: f.valor, itemStyle: { color: f.destacado ? acento : css("--border-fuerte"), borderRadius: [0, 3, 3, 0] } })),
      label: { show: true, position: "right", color: css("--muted"), fontSize: 11, formatter: (p) => fmtGen(g, p.value) },
    }],
  };
}

function opcionCompuesta(g, anios) {
  if (g.tipo === "ranking") return opcionRanking(g);
  const cols = PALETA(), corte = corteIso(g, anios);
  const cortar = (datos) => datos.filter((p) => p[0] >= corte);
  const leyenda = (data) => ({ top: 0, left: 0, textStyle: { color: css("--muted") }, data, icon: "roundRect", itemWidth: 12, itemHeight: 6 });
  const grid = { left: 56, right: 22, top: 40, bottom: 30 };

  if (g.tipo === "proyeccion") {
    const hist = cortar(g.series[0].datos), proy = g.proyeccion.datos;
    const fechas = unirFechas([hist, proy]);
    const ultimoHist = hist[hist.length - 1];
    const dProy = alinear(proy.map((p) => [p[0], p[1]]), fechas);
    dProy[fechas.indexOf(ultimoHist[0])] = ultimoHist[1]; // la proyección arranca pegada al histórico
    const lo = alinear(proy.map((p) => [p[0], p[2]]), fechas), hi = alinear(proy.map((p) => [p[0], p[3]]), fechas);
    const banda = fechas.map((_, i) => (lo[i] === null ? null : hi[i] - lo[i]));
    const base = fechas.map((_, i) => lo[i]);
    const rango = new Map(proy.map((p) => [p[0], [p[2], p[3]]]));
    const naranja = "#f0a97c";
    return {
      animation: false, grid, legend: leyenda([g.series[0].nombre, g.proyeccion.nombre, g.proyeccion.banda]),
      tooltip: tooltipCompuesto(g, (f) => (rango.has(f) ? `<br>${g.proyeccion.banda}: ${fmtGen(g, rango.get(f)[0])} a ${fmtGen(g, rango.get(f)[1])}` : "")),
      ...ejesTiempo(g, fechas, false),
      series: [
        { name: "__base", type: "line", data: base, stack: "banda", symbol: "none", lineStyle: { opacity: 0 }, silent: true, connectNulls: true },
        { name: g.proyeccion.banda, type: "line", data: banda, stack: "banda", symbol: "none", lineStyle: { opacity: 0 }, itemStyle: { color: naranja }, areaStyle: { color: naranja + "33" }, silent: true, connectNulls: true },
        { name: g.series[0].nombre, type: "line", data: alinear(hist, fechas), showSymbol: false, lineStyle: { width: 2.2, color: cols[0] }, itemStyle: { color: cols[0] }, markLine: referencias(g, hist.map((p) => p[1])) },
        { name: g.proyeccion.nombre, type: "line", data: dProy, showSymbol: false, lineStyle: { width: 2.2, color: naranja, type: "dashed" }, itemStyle: { color: naranja } },
      ],
    };
  }

  const ss = g.series.map((s) => ({ ...s, datos: cortar(s.datos) }));
  const fechas = unirFechas(ss.map((s) => s.datos));
  if (g.tipo === "barras_apiladas") {
    const total = cortar(g.total.datos);
    return {
      animation: false, grid, legend: leyenda([...ss.map((s) => s.nombre), g.total.nombre]),
      tooltip: tooltipCompuesto(g), ...ejesTiempo(g, fechas, true),
      series: [
        ...ss.map((s, i) => ({ name: s.nombre, type: "bar", stack: "aportes", data: alinear(s.datos, fechas), itemStyle: { color: s.color || cols[i % cols.length] } })),
        { name: g.total.nombre, type: "line", data: alinear(total, fechas), showSymbol: false, lineStyle: { width: 2, color: css("--text") }, itemStyle: { color: css("--text") }, z: 5, markLine: referencias(g, [-1, 1]) },
      ],
    };
  }
  const todos = ss.flatMap((s) => s.datos.map((p) => p[1]));
  return {
    animation: false, grid, legend: ss.length > 1 ? leyenda(ss.map((s) => s.nombre)) : undefined,
    tooltip: tooltipCompuesto(g), ...ejesTiempo(g, fechas, false),
    series: ss.map((s, i) => ({
      name: s.nombre, type: "line", data: alinear(s.datos, fechas), connectNulls: true, showSymbol: fechas.length <= 40, symbolSize: 5,
      lineStyle: { width: 2.2, color: s.color || cols[i % cols.length] }, itemStyle: { color: s.color || cols[i % cols.length] },
      markLine: i === 0 ? referencias(g, todos) : undefined,
    })),
  };
}

function htmlBloquesGraficos(ids) {
  return (ids || []).map((id) => {
    const g = (estado.indice.graficos || []).find((x) => x.id === id);
    if (!g) return "";
    const rangos = CONFIGURABLE_EN_TIEMPO(g)
      ? `<div class="rangos" role="group" aria-label="Rango de tiempo">${RANGOS.map(([etq, a]) => `<button type="button" data-anios="${a ?? ""}" aria-pressed="${a === 5}">${etq}</button>`).join("")}</div>`
      : "";
    return `<section class="bloque" id="g-${esc(g.id)}" aria-labelledby="h-${esc(g.id)}">
      <div class="bloque-cabecera"><h2 id="h-${esc(g.id)}">${esc(g.nombre)}</h2>${rangos}</div>
      <p class="bloque-nota">${esc(g.definicion)}${g.enlace ? ` <a class="enlace-bloque" href="${esc(g.enlace.hash)}">${esc(g.enlace.texto)}</a>` : ""}</p>
      <p class="callout" hidden></p>
      <div class="grafico-compuesto" data-g="${esc(g.id)}" role="img" aria-label="${esc(g.nombre)}"></div>
    </section>`;
  }).join("");
}

async function activarCompuestos(idRender) {
  const contenedores = [...document.querySelectorAll(".grafico-compuesto[data-g]")];
  await Promise.all(contenedores.map(async (el) => {
    let g;
    try { g = await cargarCompuesto(el.dataset.g); } catch (e) { el.textContent = "No se pudo cargar este gráfico."; return; }
    if (idRender !== estado.renderId || !el.isConnected) return;
    const seccion = el.closest("section");
    let anios = g.frecuencia === "A" ? null : 5;
    el.style.height = g.tipo === "ranking" ? `${g.filas.length * 22 + 30}px` : "380px";
    if (g.callout) { const c = seccion.querySelector(".callout"); c.textContent = g.callout; c.hidden = false; }
    const grafico = echarts.init(el, null, { renderer: "canvas" });
    grafico.setOption(opcionCompuesta(g, anios));
    const observador = new ResizeObserver(() => grafico.resize());
    observador.observe(el);
    estado.graficos.push({ grafico, observador });
    seccion.querySelectorAll(".rangos button").forEach((b) =>
      b.addEventListener("click", () => {
        anios = b.dataset.anios ? Number(b.dataset.anios) : null;
        seccion.querySelectorAll(".rangos button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        grafico.setOption(opcionCompuesta(g, anios), true);
      })
    );
  }));
}

function htmlTablaRevisiones(filas, columnas) {
  if (!filas.length) return '<p class="bloque-nota">Sin revisiones registradas todavía.</p>';
  return `<div class="tabla-ancha"><table class="tabla-datos izq"><thead><tr>${columnas.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead>
    <tbody>${filas.map((f) => `<tr>${columnas.map((c) => `<td>${esc(f[c])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

async function activarRevisiones(idRender) {
  const cont = document.getElementById("revisiones-contenido");
  if (!cont) return;
  let r;
  try { r = await cargarRevisiones(); } catch (e) { cont.textContent = "No se pudieron cargar las revisiones."; return; }
  if (idRender !== estado.renderId) return;
  cont.innerHTML = `<h2>Resumen (últimos 90 días)</h2>${htmlTablaRevisiones(r.resumen, ["Detectado", "Serie", "Períodos revisados", "Desde", "Hasta", "Mayor cambio (%)"])}
    <h2>Los 15 cambios individuales más grandes</h2>${htmlTablaRevisiones(r.mayores, ["Serie", "Período", "Valor anterior", "Valor nuevo", "Cambio (%)", "Detectado"])}`;
}

function htmlPestana(id) {
  const tema = estado.indice.temas.find((t) => t.id === id), seccion = (estado.indice.secciones || []).find((t) => t.id === id);
  const entrada = tema || seccion;
  const series = tema ? estado.indice.series.filter((s) => s.tema === id) : (seccion.series || []).map(serieDe).filter(Boolean);
  const cabecera = seccion ? `<h1 class="detalle-titulo">${esc(seccion.nombre)}</h1><p class="detalle-def">${esc(seccion.intro || "")}</p>`
    : tema && tema.intro ? `<p class="detalle-def">${esc(tema.intro).replace("«Mercado laboral»", '<a href="#/laboral">«Mercado laboral»</a>')}</p>` : "";
  // En un tema con muchos indicadores: primero los principales, luego los gráficos de análisis y al final el resto.
  const principalesIds = tema ? [...new Set([tema.serie, ...Object.values(tema.vistas || {}), ...tema.secundarias])] : series.map((s) => s.id);
  const principales = principalesIds.map(serieDe).filter(Boolean);
  const otros = series.filter((s) => !principalesIds.includes(s.id));
  const tarjetas = principales.length ? `<div class="rejilla">${principales.map(htmlTarjetaSerie).join("")}</div>` : "";
  const masIndicadores = otros.length ? `<h2 class="subtitulo">Más indicadores</h2><div class="rejilla">${otros.map(htmlTarjetaSerie).join("")}</div>` : "";
  const extra = seccion && seccion.tipo === "revisiones" ? '<section class="bloque" id="revisiones-contenido" aria-live="polite">Cargando…</section>'
    : seccion && seccion.tipo === "comparador" ? htmlComparador()
    : seccion && seccion.tipo === "composicion" ? htmlComposicion()
    : seccion && seccion.tipo === "poblacion" ? htmlPoblacion()
    : seccion && seccion.tipo === "laboral" ? htmlLaboral()
    : seccion && seccion.tipo === "profesionales" ? htmlProfesionales()
    : seccion && seccion.tipo === "pensiones" ? htmlPensiones()
    : seccion && seccion.tipo === "presupuesto" ? htmlPresupuesto()
    : seccion && seccion.tipo === "deuda" ? htmlDeuda()
    : seccion && seccion.tipo === "deficit" ? htmlDeficit()
    : seccion && seccion.tipo === "mip" ? htmlMip()
    : seccion && seccion.tipo === "informe" ? htmlInforme()
    : seccion && seccion.tipo === "nowcast" ? htmlNowcast()
    : tema && tema.id === "precios" ? htmlCanasta() : "";
  return `${cabecera}${tarjetas}${htmlBloquesGraficos(entrada.graficos)}${masIndicadores}${extra}`;
}

// ---------- Comparador de países ----------
const COMP_MAX = 8;
const COMP_DEFECTO = ["CHL", "OED", "WLD"];
const COMP_INDICADORES = [["crecimiento_pib", "Crecimiento del PIB"], ["crecimiento_pib_pc", "PIB per cápita"], ["inflacion", "Inflación"], ["desempleo", "Desempleo"]];
const COMP_RANGOS = [["10 años", 10], ["20 años", 20], ["Desde 1990", null]];
const COMP_RAPIDOS = ["ARG", "BRA", "PER", "MEX", "COL", "USA", "CHN", "LCN", "EUU", "DEU"];
const COMP_COLORES = ["#e8c15a", "#5fd38d", "#f08a7a", "#c792ea", "#5ec4c4", "#f0a97c", "#9aa5b8"];
const comp = { ind: "crecimiento_pib", sel: [...COMP_DEFECTO], anios: 20, entidades: null, datos: {}, grafico: null };

const compColor = (codigo) => (codigo === "CHL" ? css("--accent") : COMP_COLORES[(comp.sel.filter((c) => c !== "CHL").indexOf(codigo)) % COMP_COLORES.length]);
const compNombre = (codigo) => (comp.entidades.find((e) => e.id === codigo) || { nombre: codigo }).nombre;

function compDesdeQuery(query) {
  if (!query) return;
  const p = new URLSearchParams(query);
  if (COMP_INDICADORES.some(([id]) => id === p.get("i"))) comp.ind = p.get("i");
  if (p.get("p")) comp.sel = ["CHL", ...p.get("p").split(",").filter((c) => c && c !== "CHL")].slice(0, COMP_MAX);
  if (p.get("a")) comp.anios = p.get("a") === "todo" ? null : Number(p.get("a")) || 20;
}
const compHash = () => `#/comparador?i=${comp.ind}&p=${comp.sel.filter((c) => c !== "CHL").join(",")}&a=${comp.anios ?? "todo"}`;

function htmlComparador() {
  return `<section class="bloque" id="comparador-bloque" aria-label="Comparador">
    <div class="comp-controles">
      <div class="rangos" id="comp-indicador" role="group" aria-label="Indicador">${COMP_INDICADORES.map(([id, etq]) => `<button type="button" data-ind="${id}">${etq}</button>`).join("")}</div>
      <div class="rangos" id="comp-rango" role="group" aria-label="Período">${COMP_RANGOS.map(([etq, a]) => `<button type="button" data-anios="${a ?? "todo"}">${etq}</button>`).join("")}</div>
    </div>
    <ul class="chips" id="comp-chips" aria-label="Países y regiones seleccionados"></ul>
    <div class="comp-agregar">
      <input id="comp-buscar" list="comp-lista" type="text" placeholder="Agregar país o región (ej. Argentina, Zona del Euro)…" autocomplete="off" aria-label="Agregar país o región">
      <datalist id="comp-lista"></datalist>
      <button class="boton-chico" type="button" id="comp-reset">Chile vs. OCDE y mundo</button>
    </div>
    <div class="comp-rapidos" id="comp-rapidos" aria-label="Agregar rápido"></div>
    <p class="callout" id="comp-resumen" hidden></p>
    <div class="grafico-compuesto" id="comp-grafico" style="height:420px" role="img" aria-label="Comparación entre países"></div>
    <div class="bloque-cabecera" style="margin-top:18px"><h2>Promedios</h2><button class="boton-chico" type="button" id="comp-csv">Descargar CSV</button></div>
    <div class="tabla-ancha" id="comp-tabla"></div>
    <p class="bloque-nota" id="comp-nota"></p>
  </section>`;
}

async function cargarComparador(ind) {
  const v = estado.meta.generado;
  if (!comp.entidades) comp.entidades = await pedirJSON("comparador/entidades.json", v);
  if (!comp.datos[ind]) comp.datos[ind] = await pedirJSON(`comparador/${ind}.json`, v);
  return comp.datos[ind];
}

const compSerie = (d, codigo) => d.datos[codigo] || null;
const compFmt = (d, v) => (v === null || v === undefined ? "—" : fmtGen({ unidad: d.unidad, decimales: d.decimales }, v));

function compPromedio(d, codigo, n) {
  const serie = compSerie(d, codigo);
  if (!serie) return null;
  const ultimo = d.anios.length - 1;
  const desde = n === null ? 0 : Math.max(0, ultimo - n + 1);
  const vals = serie.slice(desde).filter((v) => v !== null);
  return vals.length >= (n === null ? 3 : Math.ceil(n / 2)) ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

function compResumen(d) {
  const ultimo = d.anios.length - 1, anio = d.anios[ultimo];
  const chile = compSerie(d, "CHL");
  if (!chile || chile[ultimo] === null) return "";
  const v = chile[ultimo];
  const paises = comp.entidades.filter((e) => e.tipo === "pais" && d.datos[e.id] && d.datos[e.id][ultimo] !== null);
  const puesto = paises.filter((e) => d.datos[e.id][ultimo] > v).length + 1;
  const ref = (cod, nombre) => (compSerie(d, cod) && compSerie(d, cod)[ultimo] !== null ? { nombre, v: compSerie(d, cod)[ultimo] } : null);
  const refs = [ref("OED", "la OCDE"), ref("WLD", "el mundo")].filter(Boolean);
  const verbo = d.id.startsWith("crecimiento") ? "creció" : d.id === "inflacion" ? "tuvo una inflación de" : "tuvo un desempleo de";
  const comparaciones = refs.map((r) => {
    const mas = d.id.startsWith("crecimiento") ? "más que" : "más que";
    return `${v > r.v ? mas : v < r.v ? "menos que" : "igual que"} ${r.nombre} (${compFmt(d, r.v)})`;
  });
  const frase = `En ${anio} Chile ${verbo} ${compFmt(d, v)}${comparaciones.length ? ": " + comparaciones.join(" y ") : ""}.`;
  return `${frase} Entre ${paises.length} países con dato ocupa el lugar ${puesto} (ordenados de mayor a menor).`;
}

function compPintar() {
  const d = comp.datos[comp.ind];
  if (!d) return;
  const cont = document.getElementById("comp-grafico");
  if (!cont) return;
  // controles
  document.querySelectorAll("#comp-indicador button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.ind === comp.ind)));
  document.querySelectorAll("#comp-rango button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.anios === "todo" ? null : Number(b.dataset.anios)) === comp.anios)));
  // chips
  document.getElementById("comp-chips").innerHTML = comp.sel.map((c) => `<li class="chip" style="--color:${compColor(c)}"><span class="punto-color"></span>${esc(compNombre(c))}${c === "CHL" ? "" : `<button type="button" data-quitar="${esc(c)}" aria-label="Quitar ${esc(compNombre(c))}">×</button>`}</li>`).join("");
  // atajos
  const rapidos = COMP_RAPIDOS.filter((c) => !comp.sel.includes(c) && comp.entidades.some((e) => e.id === c));
  document.getElementById("comp-rapidos").innerHTML = rapidos.length ? `<span>Agregar:</span> ${rapidos.map((c) => `<button type="button" class="boton-chico" data-agregar="${esc(c)}">+ ${esc(compNombre(c))}</button>`).join("")}` : "";
  // resumen
  const resumen = document.getElementById("comp-resumen");
  resumen.textContent = compResumen(d); resumen.hidden = !resumen.textContent;
  // gráfico
  const n = comp.anios;
  const desde = n === null ? 0 : Math.max(0, d.anios.length - n);
  const anios = d.anios.slice(desde);
  const series = comp.sel.map((c) => ({ c, datos: (compSerie(d, c) || []).slice(desde) })).filter((s) => s.datos.length);
  const todos = series.flatMap((s) => s.datos).filter((v) => v !== null);
  const cruza = todos.length && Math.min(...todos) < 0 && Math.max(...todos) > 0;
  if (!comp.grafico) {
    comp.grafico = echarts.init(cont, null, { renderer: "canvas" });
    const obs = new ResizeObserver(() => comp.grafico.resize());
    obs.observe(cont);
    estado.graficos.push({ grafico: comp.grafico, observador: obs });
  }
  const g = { unidad: d.unidad, decimales: d.decimales, frecuencia: "A" };
  comp.grafico.setOption({
    animation: false, grid: { left: 52, right: 22, top: 40, bottom: 30 },
    legend: { top: 0, left: 0, textStyle: { color: css("--muted") }, icon: "roundRect", itemWidth: 12, itemHeight: 6 },
    tooltip: {
      trigger: "axis", confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
      axisPointer: { type: "line", lineStyle: { color: css("--muted"), type: "dashed" } },
      formatter: (ps) => `${ps[0].axisValue}<br>${[...ps].filter((p) => p.value !== null && p.value !== undefined).sort((a, b) => b.value - a.value)
        .map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${fmtGen(g, p.value)}</b>`).join("<br>")}`,
    },
    xAxis: { type: "category", data: anios.map(String), boundaryGap: false, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisTick: { show: false }, axisLabel: { color: css("--muted"), hideOverlap: true } },
    yAxis: { type: "value", scale: true, splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => fmtGen({ unidad: d.unidad, decimales: Math.abs(v) < 10 && !Number.isInteger(v) ? 1 : 0 }, v) } },
    series: series.map((s, i) => ({
      name: compNombre(s.c), type: "line", data: s.datos, connectNulls: false, showSymbol: anios.length <= 25, symbolSize: s.c === "CHL" ? 7 : 5,
      lineStyle: { width: s.c === "CHL" ? 3.6 : 2, color: compColor(s.c) }, itemStyle: { color: compColor(s.c) }, z: s.c === "CHL" ? 5 : 2,
      markLine: i === 0 && cruza ? { silent: true, symbol: "none", label: { show: false }, lineStyle: { color: css("--muted"), type: "dashed", opacity: 0.6 }, data: [{ yAxis: 0 }] } : undefined,
    })),
  }, true);
  // tabla de promedios
  const ultimoAnio = d.anios[d.anios.length - 1];
  const cols = [[5, `5 años (${ultimoAnio - 4}-${ultimoAnio})`], [10, `10 años (${ultimoAnio - 9}-${ultimoAnio})`], [20, `20 años (${ultimoAnio - 19}-${ultimoAnio})`], [null, `Desde ${d.anios[0]}`]];
  document.getElementById("comp-tabla").innerHTML = `<table class="tabla-datos izq"><caption class="solo-lectores">Promedios de ${esc(d.nombre)}</caption>
    <thead><tr><th scope="col">País o región</th><th scope="col">${ultimoAnio}</th>${cols.map(([, etq]) => `<th scope="col">Promedio ${esc(etq)}</th>`).join("")}</tr></thead>
    <tbody>${comp.sel.map((c) => { const ser = compSerie(d, c); return `<tr class="${c === "CHL" ? "fila-chile" : ""}"><td><span class="punto-color" style="--color:${compColor(c)}"></span> ${esc(compNombre(c))}</td>
      <td class="num">${compFmt(d, ser ? ser[ser.length - 1] : null)}</td>${cols.map(([n2]) => `<td class="num">${compFmt(d, compPromedio(d, c, n2))}</td>`).join("")}</tr>`; }).join("")}</tbody></table>`;
  document.getElementById("comp-nota").textContent = `${d.descripcion} Fuente: ${d.fuente}. Los promedios son el promedio simple de las tasas anuales de cada período (no la tasa compuesta). `
    + "Las cifras pueden diferir un poco de las oficiales de cada país porque el Banco Mundial las armoniza para que sean comparables. Un guion (—) significa que no hay dato.";
  history.replaceState(null, "", compHash());
}

function compAgregar(codigo) {
  if (comp.sel.includes(codigo)) return;
  const nota = document.getElementById("comp-nota");
  if (comp.sel.length >= COMP_MAX) { nota.textContent = `Máximo ${COMP_MAX} a la vez: quita alguno para agregar otro.`; return; }
  comp.sel.push(codigo);
  compPintar();
}

async function activarComparador(idRender, query) {
  compDesdeQuery(query);
  let d;
  try { d = await cargarComparador(comp.ind); } catch (e) { const c = document.getElementById("comparador-bloque"); if (c) c.textContent = "No se pudieron cargar los datos del comparador."; return; }
  if (idRender !== estado.renderId || !document.getElementById("comp-grafico")) return;
  comp.grafico = null;
  document.getElementById("comp-lista").innerHTML = [...comp.entidades].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
    .map((e) => `<option value="${esc(e.nombre)}">${e.tipo === "agregado" ? "Región o grupo" : esc(e.region)}</option>`).join("");
  const buscarEntidad = (texto) => {
    const t = norm(texto).trim();
    if (!t) return null;
    return comp.entidades.find((e) => norm(e.nombre) === t) || (comp.entidades.filter((e) => norm(e.nombre).startsWith(t)).length === 1 ? comp.entidades.find((e) => norm(e.nombre).startsWith(t)) : null);
  };
  const entrada = document.getElementById("comp-buscar");
  const intentar = () => { const e = buscarEntidad(entrada.value); if (e) { entrada.value = ""; compAgregar(e.id); } };
  entrada.addEventListener("change", intentar);
  entrada.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); intentar(); } });
  document.getElementById("comp-chips").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-quitar]");
    if (b) { comp.sel = comp.sel.filter((c) => c !== b.dataset.quitar); compPintar(); }
  });
  document.getElementById("comp-rapidos").addEventListener("click", (ev) => { const b = ev.target.closest("[data-agregar]"); if (b) compAgregar(b.dataset.agregar); });
  document.getElementById("comp-reset").addEventListener("click", () => { comp.sel = [...COMP_DEFECTO]; compPintar(); });
  document.getElementById("comp-rango").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-anios]");
    if (b) { comp.anios = b.dataset.anios === "todo" ? null : Number(b.dataset.anios); compPintar(); }
  });
  document.getElementById("comp-indicador").addEventListener("click", async (ev) => {
    const b = ev.target.closest("[data-ind]");
    if (!b || b.dataset.ind === comp.ind) return;
    try { await cargarComparador(b.dataset.ind); } catch (e) { return; }
    comp.ind = b.dataset.ind; compPintar();
  });
  document.getElementById("comp-csv").addEventListener("click", () => {
    const dd = comp.datos[comp.ind];
    const filas = [["año", ...comp.sel.map(compNombre)].join(","), ...dd.anios.map((a, i) => [a, ...comp.sel.map((c) => { const s = compSerie(dd, c); return s && s[i] !== null ? s[i] : ""; })].join(","))];
    const url = URL.createObjectURL(new Blob([filas.join("\n") + "\n"], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `comparador_${comp.ind}.csv` });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  compPintar();
}

// ---------- Composición del PIB (explorador) ----------
const CMP_VISTAS = [["gasto", "PIB por gasto"], ["actividad", "PIB por actividad"], ["exportaciones", "Exportaciones por producto"]];
const CMP_COLORES = ["#7c8ff0", "#e8c15a", "#5fd38d", "#f08a7a", "#c792ea", "#5ec4c4", "#f0a97c", "#9aa5b8", "#e07a9d", "#8fd19e", "#d4b483", "#6c8cf0", "#b0b86a", "#d98cc0"];
const CMP_RANGOS = [["10 años", 10], ["20 años", 20], ["Todo", null]];
const cmp = { vista: "gasto", nodo: null, base: "raiz", anios: 20, arboles: {}, g1: null, g2: null };

async function cargarArbol(v) {
  if (!cmp.arboles[v]) cmp.arboles[v] = await pedirJSON(`composicion/${v}.json`, estado.meta.generado);
  return cmp.arboles[v];
}

function cmpDesdeQuery(query) {
  if (!query) return;
  const p = new URLSearchParams(query);
  if (CMP_VISTAS.some(([id]) => id === p.get("v"))) { if (p.get("v") !== cmp.vista) cmp.nodo = null; cmp.vista = p.get("v"); }
  if (p.get("n")) cmp.nodo = p.get("n");
  if (["raiz", "padre", "monto"].includes(p.get("b"))) cmp.base = p.get("b");
  if (p.get("a")) cmp.anios = p.get("a") === "todo" ? null : Number(p.get("a")) || 20;
}
const cmpHash = () => `#/composicion?v=${cmp.vista}&n=${cmp.nodo}&b=${cmp.base}&a=${cmp.anios ?? "todo"}`;

function htmlComposicion() {
  return `<section class="bloque" id="composicion-bloque" aria-label="Explorador de la composición del PIB">
    <div class="comp-controles">
      <div class="rangos" id="cmp-vistas" role="group" aria-label="Qué desglosar">${CMP_VISTAS.map(([id, etq]) => `<button type="button" data-vista="${id}">${etq}</button>`).join("")}</div>
      <div class="rangos" id="cmp-rango" role="group" aria-label="Período">${CMP_RANGOS.map(([etq, a]) => `<button type="button" data-anios="${a ?? "todo"}">${etq}</button>`).join("")}</div>
    </div>
    <nav class="migas-comp" id="cmp-migas" aria-label="Ruta de desglose"></nav>
    <div class="comp-controles" style="margin-top:12px">
      <div class="rangos" id="cmp-base" role="group" aria-label="Cómo medirlo"></div>
    </div>
    <p class="callout" id="cmp-resumen" hidden></p>
    <div class="grafico-compuesto" id="cmp-grafico" style="height:400px" role="img" aria-label="Evolución de los componentes"></div>
    <div id="cmp-hijos" class="comp-rapidos"></div>
    <div id="cmp-linea-bloque" hidden>
      <h2 class="subtitulo" id="cmp-linea-titulo" style="margin-top:22px"></h2>
      <div class="grafico-compuesto" id="cmp-linea" style="height:200px" role="img" aria-label="Peso del componente en el total"></div>
    </div>
    <div class="bloque-cabecera" style="margin-top:18px"><h2>Detalle</h2><button class="boton-chico" type="button" id="cmp-csv">Descargar CSV</button></div>
    <div class="tabla-ancha" id="cmp-tabla"></div>
    <p class="bloque-nota" id="cmp-nota"></p>
  </section>`;
}

function cmpEtiqueta(arbol, iso) {
  const [a, m] = iso.split("-");
  return arbol.frecuencia === "T" ? `T${Math.floor((Number(m) - 1) / 3) + 1} ${a}` : `${MESES[Number(m) - 1]} ${a}`;
}

function cmpRuta(arbol, id) {
  const ruta = [];
  for (let i = id; i; i = arbol.nodos[i].p) ruta.unshift(i);
  return ruta;
}

// Valor de un nodo en la posición k según la base elegida: % de la raíz, % de su padre, o monto.
function cmpValor(arbol, id, k, base) {
  const n = arbol.nodos[id], v = n.v[k];
  if (v === null || v === undefined) return null;
  if (base === "monto") return v;
  const ref = base === "raiz" ? arbol.nodos[arbol.raiz].v[k] : arbol.nodos[n.p || id].v[k];
  return ref ? (v / ref) * 100 : null;
}
const cmpFmt = (arbol, base, v, signo = false) => {
  if (v === null || v === undefined) return "—";
  const s = v < 0 ? "−" : signo && v > 0 ? "+" : "";
  return base === "monto" ? `${s}${numero(Math.abs(v), 0)}` : `${s}${numero(Math.abs(v), 1)}%`;
};

function cmpEtiquetasBase(arbol) {
  const esExp = arbol.id === "exportaciones", raiz = arbol.nodos[arbol.raiz].n;
  return [["raiz", esExp ? "% del total exportado" : "% del PIB"], ["padre", "% del componente superior"], ["monto", esExp ? "Monto (US$ millones)" : "Monto (miles de millones de $)"]];
}

function cmpPintar() {
  const arbol = cmp.arboles[cmp.vista];
  if (!arbol || !document.getElementById("cmp-grafico")) return;
  if (!cmp.nodo || !arbol.nodos[cmp.nodo]) cmp.nodo = arbol.raiz;
  const nodo = arbol.nodos[cmp.nodo], ruta = cmpRuta(arbol, cmp.nodo), esRaiz = cmp.nodo === arbol.raiz;
  if (esRaiz && cmp.base === "padre") cmp.base = "raiz";
  const N = arbol.fechas.length, ultimo = N - 1;
  const paso = arbol.frecuencia === "T" ? 4 : 12;
  const desde = cmp.anios === null ? 0 : Math.max(0, N - cmp.anios * paso - 1);
  const idx = Array.from({ length: N - desde }, (_, i) => desde + i);
  const comp = nodo.h.length ? nodo.h : [cmp.nodo];

  // controles
  document.querySelectorAll("#cmp-vistas button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.vista === cmp.vista)));
  document.querySelectorAll("#cmp-rango button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.anios === "todo" ? null : Number(b.dataset.anios)) === cmp.anios)));
  document.getElementById("cmp-base").innerHTML = cmpEtiquetasBase(arbol).filter(([id]) => !(esRaiz && id === "padre"))
    .map(([id, etq]) => `<button type="button" data-base="${id}" aria-pressed="${id === cmp.base}">${etq}</button>`).join("");
  document.getElementById("cmp-migas").innerHTML = ruta.map((id, i) => i === ruta.length - 1
    ? `<strong>${esc(arbol.nodos[id].n)}</strong>` : `<button type="button" data-nodo="${esc(id)}">${esc(arbol.nodos[id].n)}</button>`).join('<span class="sep">›</span>');

  // resumen
  const fechaTxt = cmpEtiqueta(arbol, arbol.fechas[ultimo]);
  const k10 = Math.max(0, ultimo - 10 * paso), vRaiz = cmpValor(arbol, cmp.nodo, ultimo, "raiz"), vRaiz10 = cmpValor(arbol, cmp.nodo, k10, "raiz");
  const refNombre = arbol.id === "exportaciones" ? "del total exportado" : "del PIB";
  let texto;
  if (esRaiz) {
    texto = `${arbol.nombre}: ${numero(arbol.nodos[arbol.raiz].v[ultimo], 0)} ${arbol.id === "exportaciones" ? "millones de US$" : "mil millones de $"} en el año móvil a ${fechaTxt}.`;
  } else {
    const esExport = cmp.nodo.startsWith("xb_");
    const cambio10 = vRaiz !== null && vRaiz10 !== null ? ` (${cmpFmt(arbol, "raiz", vRaiz - vRaiz10, true).replace("%", " pp")})` : "";
    texto = esExport
      ? `${nodo.n}: lo que se exporta equivale a ${cmpFmt(arbol, "raiz", vRaiz)} del PIB (año móvil a ${fechaTxt}); hace 10 años era ${cmpFmt(arbol, "raiz", vRaiz10)}${cambio10}. `
        + "Es valor exportado (bruto), no el aporte al PIB: este último es el valor agregado, que se ve en «PIB por actividad»."
      : `${nodo.n}: ${cmpFmt(arbol, "raiz", vRaiz)} ${refNombre} (año móvil a ${fechaTxt}); hace 10 años era ${cmpFmt(arbol, "raiz", vRaiz10)}${cambio10}.`;
    const vPadre = cmpValor(arbol, cmp.nodo, ultimo, "padre");
    if (vPadre !== null && nodo.p !== arbol.raiz) texto += ` Dentro de «${arbol.nodos[nodo.p].n}» pesa ${cmpFmt(arbol, "padre", vPadre)}.`;
  }
  const resumen = document.getElementById("cmp-resumen");
  resumen.textContent = texto; resumen.hidden = false;

  // gráfico apilado de los componentes
  const g = { unidad: cmp.base === "monto" ? "" : "%", decimales: cmp.base === "monto" ? 0 : 1 };
  const apilar = comp.length > 1 || comp[0] !== cmp.nodo;
  const series = comp.map((id, i) => ({
    name: arbol.nodos[id].n, type: "line", stack: apilar ? "t" : undefined, symbol: "none", connectNulls: true,
    lineStyle: { width: apilar ? 0.8 : 2.4, color: CMP_COLORES[i % CMP_COLORES.length] }, itemStyle: { color: CMP_COLORES[i % CMP_COLORES.length] },
    areaStyle: { color: CMP_COLORES[i % CMP_COLORES.length], opacity: apilar ? 0.78 : 0.18 },
    data: idx.map((k) => cmpValor(arbol, id, k, cmp.base)),
  }));
  if (!cmp.g1) {
    cmp.g1 = echarts.init(document.getElementById("cmp-grafico"), null, { renderer: "canvas" });
    const o = new ResizeObserver(() => cmp.g1.resize()); o.observe(document.getElementById("cmp-grafico"));
    estado.graficos.push({ grafico: cmp.g1, observador: o });
  }
  const fmtEje = (v) => (cmp.base === "monto" ? numero(v, 0) : `${numero(v, 0)}%`);
  cmp.g1.setOption({
    animation: false, grid: { left: 58, right: 20, top: 16, bottom: 32 },
    legend: undefined,
    tooltip: {
      trigger: "axis", confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
      axisPointer: { type: "line", lineStyle: { color: css("--muted"), type: "dashed" } },
      formatter: (ps) => `${ps[0].axisValue}<br>${[...ps].filter((p) => p.value !== null && p.value !== undefined).sort((a, b) => b.value - a.value)
        .map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${cmpFmt(arbol, cmp.base, p.value)}</b>`).join("<br>")}`,
    },
    xAxis: { type: "category", data: idx.map((k) => cmpEtiqueta(arbol, arbol.fechas[k])), boundaryGap: false, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisTick: { show: false }, axisLabel: { color: css("--muted"), hideOverlap: true } },
    yAxis: { type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: fmtEje } },
    series,
  }, true);

  // leyenda propia: cada componente con su color; los que tienen desglose se pueden abrir
  document.getElementById("cmp-hijos").innerHTML = comp.map((id, i) => {
    const n = arbol.nodos[id], abre = n.h.length && id !== cmp.nodo;
    const chip = `<span class="punto-color" style="--color:${CMP_COLORES[i % CMP_COLORES.length]}"></span>${esc(n.n)}${abre ? " ▸" : ""}`;
    return abre ? `<button type="button" class="boton-chico" data-nodo="${esc(id)}" title="Ver su desglose">${chip}</button>` : `<span class="chip-simple">${chip}</span>`;
  }).join("");

  // peso del componente actual en el total (línea)
  const bloqueLinea = document.getElementById("cmp-linea-bloque");
  bloqueLinea.hidden = esRaiz;
  if (!esRaiz) {
    document.getElementById("cmp-linea-titulo").textContent = `Peso de «${nodo.n}» ${refNombre}`;
    if (!cmp.g2) {
      cmp.g2 = echarts.init(document.getElementById("cmp-linea"), null, { renderer: "canvas" });
      const o = new ResizeObserver(() => cmp.g2.resize()); o.observe(document.getElementById("cmp-linea"));
      estado.graficos.push({ grafico: cmp.g2, observador: o });
    }
    const datosLinea = idx.map((k) => cmpValor(arbol, cmp.nodo, k, "raiz"));
    cmp.g2.setOption({
      animation: false, grid: { left: 58, right: 20, top: 10, bottom: 28 },
      tooltip: { trigger: "axis", confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
        formatter: (ps) => `${ps[0].axisValue}<br><b>${cmpFmt(arbol, "raiz", ps[0].value)}</b>` },
      xAxis: { type: "category", data: idx.map((k) => cmpEtiqueta(arbol, arbol.fechas[k])), boundaryGap: false, axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted"), hideOverlap: true } },
      yAxis: { type: "value", scale: true, splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => `${numero(v, 1)}%` } },
      series: [{ type: "line", data: datosLinea, symbol: "none", lineStyle: { width: 2.4, color: css("--accent") }, areaStyle: { color: css("--accent"), opacity: 0.15 } }],
    }, true);
  }

  // tabla
  const k5 = Math.max(0, ultimo - 5 * paso);
  const cambioTxt = (a, b) => (a === null || b === null ? "—" : cmp.base === "monto" ? (b ? `${a / b - 1 >= 0 ? "+" : "−"}${numero(Math.abs((a / b - 1) * 100), 0)}%` : "—") : cmpFmt(arbol, cmp.base, a - b, true).replace("%", " pp"));
  document.getElementById("cmp-tabla").innerHTML = `<table class="tabla-datos izq"><caption class="solo-lectores">Componentes de ${esc(nodo.n)}</caption>
    <thead><tr><th scope="col">Componente</th><th scope="col">${fechaTxt}</th><th scope="col">Hace 5 años</th><th scope="col">Hace 10 años</th><th scope="col">Cambio vs. ${k >= 10 ? A[k - 10] : "—"}</th></tr></thead>
    <tbody>${comp.map((id, i) => { const n = arbol.nodos[id], v = cmpValor(arbol, id, ultimo, cmp.base), v5 = cmpValor(arbol, id, k5, cmp.base), v10 = cmpValor(arbol, id, k10, cmp.base);
      const nombre = n.h.length && id !== cmp.nodo ? `<button type="button" class="enlace-boton" data-nodo="${esc(id)}">${esc(n.n)} ▸</button>` : esc(n.n);
      return `<tr><td><span class="punto-color" style="--color:${CMP_COLORES[i % CMP_COLORES.length]}"></span> ${nombre}${n.e ? ' <em class="aprox">estimado</em>' : ""}</td>
        <td class="num">${cmpFmt(arbol, cmp.base, v)}</td><td class="num">${cmpFmt(arbol, cmp.base, v5)}</td><td class="num">${cmpFmt(arbol, cmp.base, v10)}</td><td class="num">${cambioTxt(v, v10)}</td></tr>`; }).join("")}</tbody></table>`;
  const hayEstimado = comp.some((id) => arbol.nodos[id].e);
  document.getElementById("cmp-nota").textContent = `${arbol.descripcion} Datos hasta ${fechaTxt}. `
    + (hayEstimado ? "«Estimado» = diferencia entre el componente y la suma de sus partes publicadas. " : "")
    + "Cada punto es un año móvil, así que no hay estacionalidad. Fuente: Banco Central de Chile (cuentas nacionales y balanza de pagos); cálculo propio.";
  history.replaceState(null, "", cmpHash());
}

async function activarComposicion(idRender, query) {
  cmpDesdeQuery(query);
  try { await cargarArbol(cmp.vista); } catch (e) { const c = document.getElementById("composicion-bloque"); if (c) c.textContent = "No se pudieron cargar los datos de composición."; return; }
  if (idRender !== estado.renderId || !document.getElementById("cmp-grafico")) return;
  cmp.g1 = null; cmp.g2 = null;
  const cont = document.getElementById("composicion-bloque");
  cont.addEventListener("click", async (ev) => {
    const nodoBtn = ev.target.closest("[data-nodo]"), vista = ev.target.closest("[data-vista]"), base = ev.target.closest("[data-base]"), rango = ev.target.closest("#cmp-rango [data-anios]");
    if (nodoBtn) { cmp.nodo = nodoBtn.dataset.nodo; cmpPintar(); }
    else if (vista && vista.dataset.vista !== cmp.vista) {
      try { await cargarArbol(vista.dataset.vista); } catch (e) { return; }
      cmp.vista = vista.dataset.vista; cmp.nodo = null; cmp.base = "raiz"; cmpPintar();
    } else if (base) { cmp.base = base.dataset.base; cmpPintar(); }
    else if (rango) { cmp.anios = rango.dataset.anios === "todo" ? null : Number(rango.dataset.anios); cmpPintar(); }
  });
  document.getElementById("cmp-csv").addEventListener("click", () => {
    const arbol = cmp.arboles[cmp.vista], nodo = arbol.nodos[cmp.nodo], comp = nodo.h.length ? nodo.h : [cmp.nodo];
    const filas = [["fecha", ...comp.map((id) => arbol.nodos[id].n)].join(","), ...arbol.fechas.map((f, k) => [f, ...comp.map((id) => { const v = cmpValor(arbol, id, k, cmp.base); return v === null ? "" : Number(v.toFixed(3)); })].join(","))];
    const url = URL.createObjectURL(new Blob([filas.join("\n") + "\n"], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `composicion_${cmp.vista}_${cmp.nodo}.csv` });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  cmpPintar();
}

// ---------- Población por edad ----------
const POB_TRAMOS = [["0–14", 0, 3], ["15–29", 3, 6], ["30–44", 6, 9], ["45–64", 9, 13], ["65–79", 13, 16], ["80 y más", 16, 17]];
const POB_COLORES = ["#5ec4c4", "#5fd38d", "#e8c15a", "#f0a97c", "#c792ea", "#e07a9d"];
const POB_COMPARAR = [["Sin comparar", null], ["1960", 1960], ["1990", 1990], ["2010", 2010], ["2050", 2050]];
const pob = { datos: null, anio: null, comparar: null, modo: "pct", g: {} };

const pobGrupos = (i) => pob.datos.hombres[i].map((h, k) => h + pob.datos.mujeres[i][k]);
const pobSuma = (g, a, b) => g.slice(a, b).reduce((s, v) => s + v, 0);
function pobMetricas(i) {
  const g = pobGrupos(i), t = pobSuma(g, 0, 17), jov = pobSuma(g, 0, 3), act = pobSuma(g, 3, 13), may = pobSuma(g, 13, 17);
  let acum = 0, mediana = null;
  for (let k = 0; k < 17 && mediana === null; k++) {
    if (acum + g[k] >= t / 2) mediana = k * 5 + ((t / 2 - acum) / g[k]) * 5;
    acum += g[k];
  }
  return { t, jov, act, may, pj: (jov / t) * 100, pa: (act / t) * 100, pm: (may / t) * 100, mediana,
    dependencia: ((jov + may) / act) * 100, envejecimiento: (may / jov) * 100 };
}

function pobDesdeQuery(query) {
  if (!query) return;
  const p = new URLSearchParams(query), anios = pob.datos.anios;
  if (anios.includes(Number(p.get("a")))) pob.anio = Number(p.get("a"));
  if (p.has("c")) pob.comparar = anios.includes(Number(p.get("c"))) ? Number(p.get("c")) : null;
  if (["pct", "abs"].includes(p.get("m"))) pob.modo = p.get("m");
}
const pobHash = () => `#/poblacion?a=${pob.anio}${pob.comparar ? `&c=${pob.comparar}` : ""}&m=${pob.modo}`;

function htmlPoblacion() {
  return `<div class="rejilla" id="pob-kpis"></div>
  <section class="bloque" id="poblacion-bloque" aria-label="Población por edad">
    <h2 class="subtitulo" style="margin-top:0">Pirámide de población</h2>
    <div class="comp-controles">
      <div class="pob-slider"><label for="pob-anio">Año: <b id="pob-anio-txt"></b></label><input type="range" id="pob-anio" aria-label="Año de la pirámide"></div>
      <div class="rangos" id="pob-modo" role="group" aria-label="Unidad"><button type="button" data-modo="pct">% de la población</button><button type="button" data-modo="abs">Personas</button></div>
    </div>
    <div class="comp-controles" style="margin-top:10px"><span class="pob-etq">Comparar con:</span>
      <div class="rangos" id="pob-comparar" role="group" aria-label="Año de comparación">${POB_COMPARAR.map(([etq, a]) => `<button type="button" data-comparar="${a ?? ""}">${etq}</button>`).join("")}</div></div>
    <p class="callout" id="pob-resumen" hidden></p>
    <div class="grafico-compuesto" id="pob-piramide" style="height:480px" role="img" aria-label="Pirámide de población de Chile"></div>
    <h2 class="subtitulo" style="margin-top:26px">Cómo se reparte la población por edad, año a año</h2>
    <div class="grafico-compuesto" id="pob-reparto" style="height:340px" role="img" aria-label="Porcentaje de la población en cada tramo de edad"></div>
    <h2 class="subtitulo" style="margin-top:26px">Población total (con los censos)</h2>
    <div class="grafico-compuesto" id="pob-total" style="height:260px" role="img" aria-label="Población total de Chile"></div>
    <h2 class="subtitulo" style="margin-top:26px">Dependencia y envejecimiento</h2>
    <div class="grafico-compuesto" id="pob-razones" style="height:260px" role="img" aria-label="Razón de dependencia e índice de envejecimiento"></div>
    <div class="bloque-cabecera" style="margin-top:18px"><h2>Detalle del año elegido</h2><button class="boton-chico" type="button" id="pob-csv">Descargar CSV</button></div>
    <div class="tabla-ancha" id="pob-tabla"></div>
    <p class="bloque-nota" id="pob-nota"></p>
  </section>`;
}

function pobGrafico(id) {
  const el = document.getElementById(id);
  if (!pob.g[id]) {
    pob.g[id] = echarts.init(el, null, { renderer: "canvas" });
    const o = new ResizeObserver(() => pob.g[id].resize()); o.observe(el);
    estado.graficos.push({ grafico: pob.g[id], observador: o });
  }
  return pob.g[id];
}

const pobEjes = (anios, extra = {}) => ({
  xAxis: { type: "category", data: anios, boundaryGap: false, axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted"), hideOverlap: true } },
  yAxis: { type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted") }, ...extra },
});
const pobTooltip = (formatter) => ({ trigger: "axis", confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 }, formatter });
const pobProyectado = (d) => ({ silent: true, itemStyle: { color: css("--border"), opacity: 0.35 }, label: { show: true, position: "insideTop", color: css("--muted"), fontSize: 11 },
  data: [[{ name: "Proyección", xAxis: String(d.primer_proyectado) }, { xAxis: String(d.anios[d.anios.length - 1]) }]] });

function pobPintar() {
  const d = pob.datos, i = d.anios.indexOf(pob.anio), m = pobMetricas(i);
  document.getElementById("pob-anio").value = pob.anio;
  document.getElementById("pob-anio-txt").textContent = `${pob.anio}${pob.anio >= d.primer_proyectado ? " (proyección)" : ""}`;
  document.querySelectorAll("#pob-modo button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.modo === pob.modo)));
  document.querySelectorAll("#pob-comparar button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.comparar === "" ? null : Number(b.dataset.comparar)) === pob.comparar)));

  // tarjetas
  const m0 = pobMetricas(d.anios.indexOf(Math.max(d.anios[0], pob.anio - 10)));
  const tarjeta = (nombre, valor, nota) => `<article class="tarjeta"><div class="indicador">${nombre}</div><div class="valor num">${valor}</div><div class="tono">${nota}</div></article>`;
  const dif = (a, b, un) => { const x = a - b; return `${x >= 0 ? "+" : "−"}${numero(Math.abs(x), 1)} ${un} vs. hace 10 años`; };
  document.getElementById("pob-kpis").innerHTML = [
    tarjeta(`Población total · ${pob.anio}`, `${numero(m.t / 1e6, 2)} millones`, `${(m.t >= m0.t ? "+" : "−")}${numero(Math.abs(m.t / m0.t - 1) * 100, 1)}% vs. hace 10 años`),
    tarjeta("Menores de 15 años", `${numero(m.pj, 1)}%`, dif(m.pj, m0.pj, "pp")),
    tarjeta("De 15 a 64 años", `${numero(m.pa, 1)}%`, dif(m.pa, m0.pa, "pp")),
    tarjeta("De 65 años y más", `${numero(m.pm, 1)}%`, dif(m.pm, m0.pm, "pp")),
    tarjeta("Edad mediana", `${numero(m.mediana, 1)} años`, `${m.mediana >= m0.mediana ? "+" : "−"}${numero(Math.abs(m.mediana - m0.mediana), 1)} años vs. hace 10 años`),
    tarjeta("Índice de envejecimiento", numero(m.envejecimiento, 0), `personas de 65+ por cada 100 menores de 15 · ${dif(m.envejecimiento, m0.envejecimiento, "").trim()}`),
  ].join("");

  // pirámide
  const pct = pob.modo === "pct", grupos = d.grupos, esc2 = (v) => Math.abs(v);
  const serieSexo = (idx, sexo, signo) => { const tot = pobSuma(pobGrupos(idx), 0, 17); return d[sexo][idx].map((v) => signo * (pct ? (v / tot) * 100 : v)); };
  const ic = pob.comparar ? d.anios.indexOf(pob.comparar) : -1;
  const fmtV = (v) => (pct ? `${numero(esc2(v), 2)}%` : numero(esc2(v), 0));
  const series = [
    { name: `Hombres ${pob.anio}`, type: "bar", stack: "a", data: serieSexo(i, "hombres", -1), itemStyle: { color: "#6c8cf0" }, barWidth: "78%", z: 2 },
    { name: `Mujeres ${pob.anio}`, type: "bar", stack: "b", data: serieSexo(i, "mujeres", 1), itemStyle: { color: "#e07a9d" }, barWidth: "78%", z: 2 },
  ];
  if (ic >= 0) {
    series.push({ name: `Hombres ${pob.comparar}`, type: "bar", stack: "c", data: serieSexo(ic, "hombres", -1), barGap: "-100%", barWidth: "78%", itemStyle: { color: "transparent", borderColor: css("--text"), borderWidth: 1.4 }, z: 3 });
    series.push({ name: `Mujeres ${pob.comparar}`, type: "bar", stack: "d", data: serieSexo(ic, "mujeres", 1), barGap: "-100%", barWidth: "78%", itemStyle: { color: "transparent", borderColor: css("--text"), borderWidth: 1.4 }, z: 3 });
  }
  const maxAbs = Math.max(...series.flatMap((s) => s.data.map(esc2)));
  pobGrafico("pob-piramide").setOption({
    animation: false, grid: { left: 44, right: 20, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") }, data: series.map((s) => s.name), selectedMode: false },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
      formatter: (ps) => `<b>${ps[0].axisValue} años</b><br>${ps.map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${fmtV(p.value)}</b>`).join("<br>")}` },
    xAxis: { type: "value", min: -maxAbs * 1.05, max: maxAbs * 1.05, splitLine: { lineStyle: { color: css("--border") } },
      axisLabel: { color: css("--muted"), formatter: (v) => (pct ? `${numero(esc2(v), 1)}%` : `${numero(esc2(v) / 1000, 0)} mil`) } },
    yAxis: { type: "category", data: grupos, axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: css("--muted") } },
    series,
  }, true);
  document.getElementById("pob-resumen").hidden = false;
  document.getElementById("pob-resumen").textContent = `En ${pob.anio} hay ${numero(m.t / 1e6, 2)} millones de personas: ${numero(m.pj, 1)}% menores de 15 años, ${numero(m.pa, 1)}% entre 15 y 64 y ${numero(m.pm, 1)}% de 65 años y más. `
    + `La edad mediana es ${numero(m.mediana, 1)} años y hay ${numero(m.dependencia, 0)} personas en edad de depender (menores de 15 y mayores de 64) por cada 100 en edad de trabajar.`;

  // reparto por edad (100% apilado)
  const lineaAnio = { silent: true, symbol: "none", lineStyle: { color: css("--text"), type: "dashed", width: 1.2 }, label: { show: false }, data: [{ xAxis: String(pob.anio) }] };
  pobGrafico("pob-reparto").setOption({
    animation: false, grid: { left: 46, right: 20, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: pobTooltip((ps) => `<b>${ps[0].axisValue}</b><br>${[...ps].reverse().map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${numero(p.value, 1)}%</b>`).join("<br>")}`),
    ...pobEjes(d.anios.map(String), { min: 0, max: 100, axisLabel: { color: css("--muted"), formatter: (v) => `${v}%` } }),
    series: POB_TRAMOS.map(([nombre, a, b], k) => ({
      name: nombre, type: "line", stack: "t", symbol: "none", lineStyle: { width: 0.6, color: POB_COLORES[k] }, itemStyle: { color: POB_COLORES[k] },
      areaStyle: { color: POB_COLORES[k], opacity: 0.85 },
      data: d.anios.map((_, j) => { const g = pobGrupos(j); return (pobSuma(g, a, b) / pobSuma(g, 0, 17)) * 100; }),
      ...(k === 0 ? { markLine: lineaAnio, markArea: pobProyectado(d) } : {}),
    })),
  }, true);

  // población total + censos
  pobGrafico("pob-total").setOption({
    animation: false, grid: { left: 52, right: 20, top: 30, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: pobTooltip((ps) => `<b>${ps[0].axisValue}</b><br>${ps.filter((p) => p.value !== null && p.value !== undefined).map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${numero(Array.isArray(p.value) ? p.value[1] : p.value, 2)} millones</b>`).join("<br>")}`),
    ...pobEjes(d.anios.map(String), { scale: true, axisLabel: { color: css("--muted"), formatter: (v) => numero(v, 0) } }),
    series: [
      { name: "Estimación y proyección ONU", type: "line", symbol: "none", lineStyle: { width: 2.4, color: css("--accent") }, areaStyle: { color: css("--accent"), opacity: 0.12 },
        data: d.anios.map((_, j) => pobSuma(pobGrupos(j), 0, 17) / 1e6), markLine: lineaAnio, markArea: pobProyectado(d) },
      { name: "Censo (INE)", type: "scatter", symbolSize: 11, itemStyle: { color: "#e8c15a", borderColor: css("--card"), borderWidth: 1.5 },
        data: d.censos.map((c) => [String(c.anio), c.total / 1e6]) },
    ],
  }, true);

  // razones
  const serieRazon = (nombre, campo, color) => ({ name: nombre, type: "line", symbol: "none", lineStyle: { width: 2.4, color }, itemStyle: { color }, data: d.anios.map((_, j) => pobMetricas(j)[campo]) });
  pobGrafico("pob-razones").setOption({
    animation: false, grid: { left: 46, right: 20, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: pobTooltip((ps) => `<b>${ps[0].axisValue}</b><br>${ps.map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${numero(p.value, 0)}</b>`).join("<br>")}`),
    ...pobEjes(d.anios.map(String), { min: 0, axisLabel: { color: css("--muted"), formatter: (v) => numero(v, 0) } }),
    series: [
      { ...serieRazon("Razón de dependencia", "dependencia", "#f0a97c"), markLine: lineaAnio, markArea: pobProyectado(d) },
      serieRazon("Índice de envejecimiento", "envejecimiento", "#c792ea"),
    ],
  }, true);

  // tabla
  const h = d.hombres[i], mu = d.mujeres[i], tot = pobGrupos(i);
  document.getElementById("pob-tabla").innerHTML = `<table class="tabla-datos izq"><caption class="solo-lectores">Población por tramo de edad, ${pob.anio}</caption>
    <thead><tr><th scope="col">Edad</th><th scope="col">Hombres</th><th scope="col">Mujeres</th><th scope="col">Total</th><th scope="col">% del total</th></tr></thead>
    <tbody>${d.grupos.map((g, k) => `<tr><td>${g}</td><td class="num">${numero(h[k], 0)}</td><td class="num">${numero(mu[k], 0)}</td><td class="num">${numero(tot[k], 0)}</td><td class="num">${numero((tot[k] / m.t) * 100, 1)}%</td></tr>`).join("")}
    <tr><td><b>Total</b></td><td class="num"><b>${numero(pobSuma(h, 0, 17), 0)}</b></td><td class="num"><b>${numero(pobSuma(mu, 0, 17), 0)}</b></td><td class="num"><b>${numero(m.t, 0)}</b></td><td class="num"><b>100%</b></td></tr></tbody></table>`;
  document.getElementById("pob-nota").textContent = `Fuente: ONU (World Population Prospects) vía Banco Mundial, descargado el ${d.descargado}. Desde ${d.primer_proyectado} son proyecciones. `
    + "Los totales de la ONU no coinciden con los censos del INE (el Censo 2024 contó 18,48 millones de personas), pero la distribución por edad es parecida: "
    + "el Censo 2024 midió 17,7% de menores de 15 años, 68,3% entre 15 y 64 y 14,0% de 65 años y más. Razón de dependencia = (menores de 15 + mayores de 64) por cada 100 personas de 15 a 64; índice de envejecimiento = personas de 65 y más por cada 100 menores de 15.";
  history.replaceState(null, "", pobHash());
}

async function activarPoblacion(idRender, query) {
  try { if (!pob.datos) pob.datos = await pedirJSON("poblacion.json", estado.meta.generado); }
  catch (e) { const c = document.getElementById("poblacion-bloque"); if (c) c.textContent = "No se pudieron cargar los datos de población."; return; }
  if (idRender !== estado.renderId || !document.getElementById("pob-piramide")) return;
  pob.g = {};
  const d = pob.datos, rango = document.getElementById("pob-anio");
  rango.min = d.anios[0]; rango.max = d.anios[d.anios.length - 1]; rango.step = 1;
  if (!pob.anio) pob.anio = Math.min(Math.max(d.primer_proyectado, d.anios[0]), d.anios[d.anios.length - 1]);
  pobDesdeQuery(query);
  rango.addEventListener("input", () => { pob.anio = Number(rango.value); pobPintar(); });
  document.getElementById("poblacion-bloque").addEventListener("click", (ev) => {
    const modo = ev.target.closest("[data-modo]"), cmpBtn = ev.target.closest("[data-comparar]");
    if (modo) { pob.modo = modo.dataset.modo; pobPintar(); }
    else if (cmpBtn) { pob.comparar = cmpBtn.dataset.comparar === "" ? null : Number(cmpBtn.dataset.comparar); pobPintar(); }
  });
  document.getElementById("pob-csv").addEventListener("click", () => {
    const i = d.anios.indexOf(pob.anio), filas = ["tramo,hombres,mujeres,total", ...d.grupos.map((g, k) => [g, d.hombres[i][k], d.mujeres[i][k], d.hombres[i][k] + d.mujeres[i][k]].join(","))];
    const url = URL.createObjectURL(new Blob([filas.join("\n") + "\n"], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `poblacion_chile_${pob.anio}.csv` });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  pobPintar();
}

// ---------- Mercado laboral por sexo y edad ----------
const LAB_SEXOS = [["T", "Total"], ["H", "Hombres"], ["M", "Mujeres"]];
const LAB_BRACKETS = [["Todas (15 y más)", 0, 12], ["15–24", 0, 2], ["25–34", 2, 4], ["35–44", 4, 6], ["45–54", 6, 8], ["55–64", 8, 10], ["65 y más", 10, 12]];
const LAB_METRICAS = [["participacion", "Tasa de participación", "%"], ["ocupacion", "Tasa de ocupación", "%"], ["desocupacion", "Tasa de desocupación", "%"],
  ["OCU", "Ocupados", "miles"], ["DES", "Desocupados", "miles"], ["FFT", "Inactivos", "miles"], ["FTR", "Fuerza de trabajo", "miles"], ["POB", "Población en edad de trabajar", "miles"]];
const LAB_COLORES = { T: "#e8c15a", H: "#6c8cf0", M: "#e07a9d" };
const LAB_COLORES_EDAD = ["#7c8ff0", "#5ec4c4", "#5fd38d", "#e8c15a", "#f0a97c", "#c792ea", "#e07a9d"];
const LAB_GLOSARIO = [
  ["Población en edad de trabajar (PET)", "Todas las personas de 15 años o más. Es el punto de partida: se reparte entre quienes participan del mercado laboral (la fuerza de trabajo) y quienes no (los inactivos). Los menores de 15 años no se miden."],
  ["Fuerza de trabajo", "Las personas en edad de trabajar que tienen empleo o lo están buscando. También se llama población económicamente activa. <b>Fuerza de trabajo = ocupados + desocupados.</b>"],
  ["Ocupados", "Personas de 15 años o más que, en la semana de referencia, trabajaron al menos una hora a cambio de un pago o ganancia (o en un negocio familiar sin sueldo), o que tienen un empleo del que estuvieron ausentes solo temporalmente (vacaciones, licencia, enfermedad corta). Una sola hora de trabajo ya cuenta: por eso conviene mirar también las horas, los asalariados y la informalidad."],
  ["Desocupados (desempleados)", "Personas de 15 años o más que no tenían empleo, buscaron trabajo activamente en las últimas cuatro semanas y estaban disponibles para empezar a trabajar en las dos siguientes. Son <b>cesantes</b> si ya habían trabajado antes, o personas que <b>buscan trabajo por primera vez</b>."],
  ["Fuera de la fuerza de trabajo (inactivos)", "Personas de 15 años o más que no están ocupadas ni desocupadas: estudian, se dedican a quehaceres del hogar o al cuidado de otros, están jubiladas, tienen una discapacidad que les impide trabajar, o quieren trabajar pero no buscaron o no podían empezar pronto (el INE las llama «potencialmente activas»; incluye a quienes se desalentaron de buscar). <b>PET = fuerza de trabajo + inactivos.</b>"],
  ["Tasa de desocupación", "<b>Desocupados ÷ fuerza de trabajo.</b> No es el porcentaje de la población sin trabajo: se calcula solo sobre quienes participan, así que un inactivo (un estudiante, un jubilado, alguien que dejó de buscar) no cuenta como desempleado. Por eso la tasa puede bajar solo porque menos gente busca trabajo."],
  ["Tasa de participación", "<b>Fuerza de trabajo ÷ población en edad de trabajar.</b> De cada 100 personas de 15 años o más, cuántas tienen empleo o lo buscan."],
  ["Tasa de ocupación", "<b>Ocupados ÷ población en edad de trabajar.</b> De cada 100 personas de 15 años o más, cuántas tienen empleo. Es la medida menos afectada por quienes entran o salen de la búsqueda de trabajo."],
  ["Situación en el empleo", "<b>Asalariados</b>: trabajan para un empleador a cambio de un sueldo (sector privado y público). <b>Cuenta propia</b>: trabajan por su cuenta, sin empleados. <b>Empleadores</b>: tienen un negocio con personal contratado. <b>Personal de servicio doméstico</b> y <b>familiares no remunerados</b>: completan el total de ocupados."],
  ["Tasas ampliadas (SU1, SU2, SU3)", "Variantes que publica el INE para ver más allá de la tasa oficial: SU1 suma a los «iniciadores disponibles» (quienes ya consiguieron un trabajo que empieza más adelante); SU2 suma a los ocupados que trabajan menos horas de las que quieren (tiempo parcial involuntario); SU3 suma a la fuerza de trabajo potencial (inactivos que quieren trabajar). No están en el Monitor; el INE las publica en su boletín trimestral."],
  ["Trimestre móvil", "Cada cifra del INE corresponde a tres meses consecutivos (por ejemplo, julio–septiembre), porque la encuesta reparte su muestra a lo largo del trimestre. Cada mes se corre un mes: el dato de «julio–septiembre» y el de «junio–agosto» comparten dos meses. En el Monitor, la fecha de cada punto es el último mes del trimestre."],
  ["Serie original y desestacionalizada", "El INE titula con la serie original (sin ajustar), que tiene estacionalidad: por ejemplo, el empleo sube en verano por la cosecha de fruta y en diciembre por el comercio. La serie desestacionalizada quita ese patrón y sirve para comparar un trimestre con el anterior. El Monitor muestra la original, así que conviene comparar contra el mismo trimestre del año anterior."],
  ["Encuesta, no censo", "Las cifras son estimaciones a partir de una encuesta a hogares, así que tienen un margen de error. Se expanden a todo el país usando las proyecciones de población del INE, por lo que los niveles (en miles de personas) pueden cambiar cuando esas proyecciones se actualicen con el Censo 2024."],
];
const lab = { datos: null, sexo: "T", metrica: "participacion", edad: 0, comparar: "sexo", k: null, rama: "36A", g: {} };

function labNiv(medida, sexo, a, b, k) {
  let s = 0;
  for (const sx of sexo === "T" ? ["H", "M"] : [sexo]) for (let e = a; e < b; e++) s += lab.datos.medidas[medida][sx][e][k];
  return s;
}
function labVal(metrica, sexo, br, k) {
  const [, a, b] = LAB_BRACKETS[br], n = (m) => labNiv(m, sexo, a, b, k);
  if (metrica === "participacion") return (n("FTR") / n("POB")) * 100;
  if (metrica === "ocupacion") return (n("OCU") / n("POB")) * 100;
  if (metrica === "desocupacion") return (n("DES") / n("FTR")) * 100;
  return n(metrica);
}
const labTrim = (iso) => {
  const [y, m] = iso.split("-").map(Number), nm = (i) => MESES[((i % 12) + 12) % 12];
  return m >= 3 ? `${nm(m - 3)}–${nm(m - 1)} ${y}` : `${nm(m - 3)} ${y - 1}–${nm(m - 1)} ${y}`;
};
const labFmt = (metrica, v) => (v === null || v === undefined || Number.isNaN(v) ? "—" : LAB_METRICAS.find((x) => x[0] === metrica)[2] === "%" ? `${numero(v, 1)}%` : numero(v, 0));

function labDesdeQuery(query) {
  if (!query) return;
  const p = new URLSearchParams(query), d = lab.datos;
  if (["T", "H", "M"].includes(p.get("s"))) lab.sexo = p.get("s");
  if (LAB_METRICAS.some((m) => m[0] === p.get("m"))) lab.metrica = p.get("m");
  if (p.has("e") && Number(p.get("e")) >= 0 && Number(p.get("e")) < LAB_BRACKETS.length) lab.edad = Number(p.get("e"));
  if (["sexo", "edad"].includes(p.get("c"))) lab.comparar = p.get("c");
  if (p.has("f") && d.fechas.includes(p.get("f"))) lab.k = d.fechas.indexOf(p.get("f"));
  if (d.ramas.series.some((r) => r.id === p.get("r"))) lab.rama = p.get("r");
}
const labHash = () => `#/laboral?s=${lab.sexo}&m=${lab.metrica}&e=${lab.edad}&c=${lab.comparar}&f=${lab.datos.fechas[lab.k]}&r=${lab.rama}`;

function htmlLaboral() {
  const btn = (attr, items) => items.map(([id, etq]) => `<button type="button" data-${attr}="${id}">${etq}</button>`).join("");
  return `<div class="comp-controles" id="lab-controles-tope">
      <div class="pob-slider"><label for="lab-fecha">Trimestre móvil: <b id="lab-fecha-txt"></b></label><input type="range" id="lab-fecha" aria-label="Trimestre móvil"></div>
      <div class="rangos" id="lab-sexo" role="group" aria-label="Sexo">${btn("sexo", LAB_SEXOS)}</div>
    </div>
    <div class="lab-arbol" id="lab-arbol" aria-label="Cómo se arma el mercado laboral"></div>
    <details class="glosario" open><summary>Definiciones: qué cuenta como ocupado, desocupado o inactivo</summary>
      <dl>${LAB_GLOSARIO.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join("")}</dl>
      <p class="bloque-nota">Las definiciones siguen el estándar de la Organización Internacional del Trabajo (OIT) que aplica la Encuesta Nacional de Empleo (ENE) del INE: la encuesta pregunta por lo que hizo cada persona durante la «semana de referencia» (la anterior a la entrevista).</p></details>
    <div class="rejilla" id="lab-kpis"></div>
  <section class="bloque" id="laboral-bloque" aria-label="Mercado laboral por edad">
    <h2 class="subtitulo" style="margin-top:0">Qué hace cada tramo de edad</h2>
    <p class="bloque-nota" style="margin-top:0">Cada barra es el 100% de las personas de ese tramo: cuántas trabajan, cuántas buscan trabajo y cuántas están fuera de la fuerza de trabajo.</p>
    <div class="grafico-compuesto" id="lab-composicion" style="height:430px" role="img" aria-label="Ocupados, desocupados e inactivos por tramo de edad"></div>
    <h2 class="subtitulo" style="margin-top:26px">Cómo ha cambiado en el tiempo</h2>
    <div class="comp-controles"><div class="rangos" id="lab-metrica" role="group" aria-label="Indicador">${btn("metrica", LAB_METRICAS.map((m) => [m[0], m[1]]))}</div></div>
    <div class="comp-controles" style="margin-top:10px">
      <span class="pob-etq">Comparar:</span>
      <div class="rangos" id="lab-comparar" role="group" aria-label="Comparar por">${btn("comparar", [["sexo", "Hombres y mujeres"], ["edad", "Tramos de edad"]])}</div>
      <span class="pob-etq" id="lab-edad-etq">Tramo:</span>
      <div class="rangos" id="lab-edad" role="group" aria-label="Tramo de edad">${LAB_BRACKETS.map(([n], i) => `<button type="button" data-edad="${i}">${n}</button>`).join("")}</div>
    </div>
    <p class="callout" id="lab-resumen" hidden></p>
    <div class="grafico-compuesto" id="lab-evolucion" style="height:340px" role="img" aria-label="Evolución del indicador elegido"></div>
    <div class="bloque-cabecera" style="margin-top:22px"><h2>Detalle por tramo de edad</h2><button class="boton-chico" type="button" id="lab-csv">Descargar CSV</button></div>
    <div class="tabla-ancha" id="lab-tabla"></div>
    <h2 class="subtitulo" style="margin-top:30px">Ocupados según su situación en el empleo</h2>
    <div class="grafico-compuesto" id="lab-categorias" style="height:320px" role="img" aria-label="Ocupados por categoría ocupacional"></div>
    <h2 class="subtitulo" style="margin-top:30px">Ocupados por rama de actividad</h2>
    <p class="bloque-nota" style="margin-top:0">Toca una rama para ver su evolución. Clasificación CIIU Rev.4, desde 2013.</p>
    <div class="grafico-compuesto" id="lab-ramas" style="height:560px" role="img" aria-label="Ocupados por rama de actividad"></div>
    <h2 class="subtitulo" style="margin-top:22px" id="lab-rama-titulo"></h2>
    <div class="grafico-compuesto" id="lab-rama-linea" style="height:260px" role="img" aria-label="Evolución de la rama elegida"></div>
    <p class="bloque-nota" id="lab-nota"></p>
  </section>`;
}

function labGrafico(id) {
  const el = document.getElementById(id);
  if (!lab.g[id]) {
    lab.g[id] = echarts.init(el, null, { renderer: "canvas" });
    const o = new ResizeObserver(() => lab.g[id].resize()); o.observe(el);
    estado.graficos.push({ grafico: lab.g[id], observador: o });
  }
  return lab.g[id];
}

function labPintar() {
  const d = lab.datos, k = lab.k, n = d.fechas.length, k12 = Math.max(0, k - 12), tip = pobTooltip;
  document.getElementById("lab-fecha").value = k;
  document.getElementById("lab-fecha-txt").textContent = labTrim(d.fechas[k]);
  const marca = (sel, attr, fn) => document.querySelectorAll(sel).forEach((b) => b.setAttribute("aria-pressed", String(fn(b.dataset[attr]))));
  marca("#lab-sexo button", "sexo", (v) => v === lab.sexo);
  marca("#lab-metrica button", "metrica", (v) => v === lab.metrica);
  marca("#lab-comparar button", "comparar", (v) => v === lab.comparar);
  marca("#lab-edad button", "edad", (v) => Number(v) === lab.edad);
  document.getElementById("lab-edad-etq").textContent = lab.comparar === "sexo" ? "Tramo:" : "Sexo:";
  const selEdad = document.getElementById("lab-edad");
  if (lab.comparar === "edad") { selEdad.innerHTML = LAB_SEXOS.map(([id, etq]) => `<button type="button" data-sexoevo="${id}" aria-pressed="${id === lab.sexo}">${etq}</button>`).join(""); }
  else { selEdad.innerHTML = LAB_BRACKETS.map(([nm], i) => `<button type="button" data-edad="${i}" aria-pressed="${i === lab.edad}">${nm}</button>`).join(""); }

  // cómo se arma: población en edad de trabajar -> fuerza de trabajo (ocupados + desocupados) + inactivos, con las cifras del período elegido
  const N = (m) => labNiv(m, lab.sexo, 0, 12, k), pet = N("POB"), ft = N("FTR"), oc = N("OCU"), de = N("DES"), ina = N("FFT"), quienTxt = LAB_SEXOS.find((s) => s[0] === lab.sexo)[1].toLowerCase();
  const caja = (cls, nombre, valor, nota, hijos = "") => `<div class="lab-caja ${cls}"><span class="lab-nombre">${nombre}</span><b class="num">${numero(valor, 0)} mil</b><small>${nota}</small>${hijos}</div>`;
  document.getElementById("lab-arbol").innerHTML = `<h2 class="subtitulo" style="margin-top:18px">Cómo se arma el mercado laboral · ${labTrim(d.fechas[k])} · ${quienTxt}</h2>`
    + caja("lab-pet", "Población en edad de trabajar (15 años y más)", pet, "Todas las personas de 15 años o más",
      `<div class="lab-hijos">${caja("lab-ft", "Fuerza de trabajo", ft, `${numero((ft / pet) * 100, 1)}% de la población en edad de trabajar = <b>tasa de participación</b>`,
        `<div class="lab-hijos">${caja("lab-oc", "Ocupados", oc, `${numero((oc / pet) * 100, 1)}% de la población en edad de trabajar = <b>tasa de ocupación</b>`)}${caja("lab-de", "Desocupados", de, `${numero((de / ft) * 100, 1)}% de la fuerza de trabajo = <b>tasa de desocupación</b>`)}</div>`)}`
      + `${caja("lab-in", "Fuera de la fuerza de trabajo (inactivos)", ina, `${numero((ina / pet) * 100, 1)}% de la población en edad de trabajar`)}</div>`);

  // tarjetas (todas las edades, sexo elegido)
  const tarjetas = [["POB", "Población en edad de trabajar"], ["FTR", "Fuerza de trabajo"], ["OCU", "Ocupados"], ["DES", "Desocupados"], ["FFT", "Inactivos (fuera de la fuerza de trabajo)"],
    ["participacion", "Tasa de participación"], ["ocupacion", "Tasa de ocupación"], ["desocupacion", "Tasa de desocupación"]];
  document.getElementById("lab-kpis").innerHTML = tarjetas.map(([m, nombre]) => {
    const v = labVal(m, lab.sexo, 0, k), v0 = labVal(m, lab.sexo, 0, k12), esTasa = LAB_METRICAS.find((x) => x[0] === m)[2] === "%", dif = v - v0;
    const nota = esTasa ? `${dif >= 0 ? "+" : "−"}${numero(Math.abs(dif), 1)} pp vs. hace 12 meses` : `${dif >= 0 ? "+" : "−"}${numero(Math.abs(dif), 0)} mil vs. hace 12 meses`;
    return `<article class="tarjeta"><div class="indicador">${nombre}</div><div class="valor num">${esTasa ? `${numero(v, 1)}%` : `${numero(v, 0)}<span class="unidad-chica"> mil</span>`}</div><div class="tono">${nota}</div></article>`;
  }).join("");

  // composición por tramo de edad (12 tramos, % de cada tramo)
  const sexos = lab.sexo === "T" ? ["H", "M"] : [lab.sexo];
  const sum = (m, e) => sexos.reduce((s, sx) => s + d.medidas[m][sx][e][k], 0);
  const partes = [["OCU", "Ocupados", "#5fd38d"], ["DES", "Desocupados", "#e5645f"], ["FFT", "Inactivos", "#8892a6"]];
  labGrafico("lab-composicion").setOption({
    animation: false, grid: { left: 52, right: 20, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") }, selectedMode: false },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
      formatter: (ps) => { const e = ps[0].dataIndex, pob2 = sum("POB", e); return `<b>${d.edades[e]} años</b> · ${numero(pob2, 0)} mil personas<br>${ps.map((p) => `${p.marker} ${p.seriesName}: <b>${numero(p.value, 1)}%</b> (${numero(sum(partes.find((x) => x[1] === p.seriesName)[0], e), 0)} mil)`).join("<br>")}`; } },
    xAxis: { type: "value", min: 0, max: 100, splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => `${v}%` } },
    yAxis: { type: "category", data: d.edades, axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: css("--muted") } },
    series: partes.map(([m, nombre, color]) => ({ name: nombre, type: "bar", stack: "t", itemStyle: { color }, barWidth: "72%", data: d.edades.map((_, e) => (sum(m, e) / sum("POB", e)) * 100) })),
  }, true);

  // evolución
  const metr = LAB_METRICAS.find((x) => x[0] === lab.metrica), esTasa = metr[2] === "%";
  const lineas = lab.comparar === "sexo"
    ? LAB_SEXOS.map(([id, nm]) => ({ nombre: nm, color: LAB_COLORES[id], f: (kk) => labVal(lab.metrica, id, lab.edad, kk) }))
    : LAB_BRACKETS.map(([nm], i) => ({ nombre: nm, color: LAB_COLORES_EDAD[i], f: (kk) => labVal(lab.metrica, lab.sexo, i, kk) }));
  const rango = lineas;
  labGrafico("lab-evolucion").setOption({
    animation: false, grid: { left: 56, right: 20, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: tip((ps) => `<b>${labTrim(ps[0].axisValue)}</b><br>${[...ps].sort((a, b) => b.value - a.value).map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${labFmt(lab.metrica, p.value)}</b>`).join("<br>")}`),
    xAxis: { type: "category", data: d.fechas, boundaryGap: false, axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted"), hideOverlap: true, formatter: (v) => v.slice(0, 4) } },
    yAxis: { type: "value", scale: true, splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => (esTasa ? `${numero(v, 0)}%` : numero(v, 0)) } },
    series: rango.map((l, i) => ({ name: l.nombre, type: "line", symbol: "none", lineStyle: { width: i === 0 ? 2.8 : 2.2, color: l.color }, itemStyle: { color: l.color }, data: d.fechas.map((_, kk) => l.f(kk)),
      ...(i === 0 ? { markLine: { silent: true, symbol: "none", lineStyle: { color: css("--text"), type: "dashed", width: 1 }, label: { show: false }, data: [{ xAxis: d.fechas[k] }] } } : {}) })),
  }, true);
  const quien = lab.comparar === "sexo" ? (lab.edad === 0 ? "en todas las edades (15 y más)" : `en el tramo de ${LAB_BRACKETS[lab.edad][0]} años`) : `de ${LAB_SEXOS.find((s) => s[0] === lab.sexo)[1].toLowerCase()}`;
  const r0 = document.getElementById("lab-resumen"); r0.hidden = false;
  r0.textContent = `${metr[1]} ${quien}: ${rango.map((l) => `${l.nombre} ${labFmt(lab.metrica, l.f(k))}`).join(", ")} en ${labTrim(d.fechas[k])}; hace 12 meses ${rango.map((l) => labFmt(lab.metrica, l.f(k12))).join(", ")}.`;

  // tabla por tramo
  const fila = (br) => {
    const [nm, a, b] = LAB_BRACKETS[br], nv = (m) => labNiv(m, lab.sexo, a, b, k);
    return `<tr><td>${br === 0 ? "<b>Total (15 y más)</b>" : nm}</td><td class="num">${numero(nv("POB"), 0)}</td><td class="num">${numero(nv("FTR"), 0)}</td><td class="num">${numero(nv("OCU"), 0)}</td><td class="num">${numero(nv("DES"), 0)}</td><td class="num">${numero(nv("FFT"), 0)}</td>
      <td class="num">${numero(labVal("participacion", lab.sexo, br, k), 1)}%</td><td class="num">${numero(labVal("ocupacion", lab.sexo, br, k), 1)}%</td><td class="num">${numero(labVal("desocupacion", lab.sexo, br, k), 1)}%</td></tr>`;
  };
  document.getElementById("lab-tabla").innerHTML = `<table class="tabla-datos izq"><caption class="solo-lectores">Mercado laboral por tramo de edad, ${labTrim(d.fechas[k])}</caption>
    <thead><tr><th scope="col">Edad</th><th scope="col">Población 15+ (miles)</th><th scope="col">Fuerza de trabajo</th><th scope="col">Ocupados</th><th scope="col">Desocupados</th><th scope="col">Inactivos</th><th scope="col">Participación</th><th scope="col">Ocupación</th><th scope="col">Desocupación</th></tr></thead>
    <tbody>${[0, 1, 2, 3, 4, 5, 6].map(fila).join("")}</tbody></table>`;

  // categorías ocupacionales (área apilada)
  const CAT_COL = ["#e8c15a", "#5ec4c4", "#7c8ff0", "#c792ea", "#8892a6"];
  labGrafico("lab-categorias").setOption({
    animation: false, grid: { left: 56, right: 20, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: tip((ps) => `<b>${labTrim(ps[0].axisValue)}</b><br>${[...ps].reverse().map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${numero(p.value, 0)} mil</b>`).join("<br>")}<br>Total: <b>${numero(ps.reduce((s, p) => s + p.value, 0), 0)} mil</b>`),
    xAxis: { type: "category", data: d.fechas, boundaryGap: false, axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted"), hideOverlap: true, formatter: (v) => v.slice(0, 4) } },
    yAxis: { type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => numero(v, 0) } },
    series: d.categorias.map((c, i) => ({ name: c.nombre, type: "line", stack: "t", symbol: "none", lineStyle: { width: 0.6, color: CAT_COL[i] }, itemStyle: { color: CAT_COL[i] }, areaStyle: { color: CAT_COL[i], opacity: 0.85 }, data: c.datos,
      ...(i === 0 ? { markLine: { silent: true, symbol: "none", lineStyle: { color: css("--text"), type: "dashed", width: 1 }, label: { show: false }, data: [{ xAxis: d.fechas[k] }] } } : {}) })),
  }, true);

  // ramas
  const R = d.ramas, kr = Math.min(Math.max(R.fechas.indexOf(d.fechas[k]), 0), R.fechas.length - 1), kr12 = Math.max(0, kr - 12);
  const ramas = R.series.map((s) => ({ ...s, v: s.datos[kr], v12: s.datos[kr12] })).sort((a, b) => b.v - a.v);
  const sinClas = R.total[kr] - R.series.reduce((s, r) => s + r.datos[kr], 0);
  labGrafico("lab-ramas").setOption({
    animation: false, grid: { left: 190, right: 56, top: 8, bottom: 26 },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
      formatter: (ps) => { const r = ramas[ramas.length - 1 - ps[0].dataIndex], dif = r.v - r.v12; return `<b>${esc(r.nombre)}</b><br>${numero(r.v, 0)} mil ocupados (${numero((r.v / R.total[kr]) * 100, 1)}% del total)<br>${dif >= 0 ? "+" : "−"}${numero(Math.abs(dif), 0)} mil vs. hace 12 meses`; } },
    xAxis: { type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => numero(v, 0) } },
    yAxis: { type: "category", data: [...ramas].reverse().map((r) => r.nombre), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: css("--muted"), width: 175, overflow: "truncate" } },
    series: [{ type: "bar", barWidth: "68%", label: { show: true, position: "right", color: css("--muted"), formatter: (p) => numero(p.value, 0) },
      data: [...ramas].reverse().map((r) => ({ value: r.v, itemStyle: { color: r.id === lab.rama ? css("--accent") : "#8d9bc4", opacity: r.id === lab.rama ? 1 : 0.7 } })) }],
  }, true);
  const rama = R.series.find((s) => s.id === lab.rama);
  document.getElementById("lab-rama-titulo").textContent = `Evolución: ${rama.nombre}`;
  labGrafico("lab-rama-linea").setOption({
    animation: false, grid: { left: 56, right: 48, top: 30, bottom: 28 },
    legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: tip((ps) => `<b>${labTrim(ps[0].axisValue)}</b><br>${ps.map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${p.seriesIndex === 0 ? `${numero(p.value, 0)} mil` : `${numero(p.value, 1)}%`}</b>`).join("<br>")}`),
    xAxis: { type: "category", data: R.fechas, boundaryGap: false, axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted"), hideOverlap: true, formatter: (v) => v.slice(0, 4) } },
    yAxis: [{ type: "value", scale: true, splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => numero(v, 0) } },
      { type: "value", scale: true, splitLine: { show: false }, axisLabel: { color: css("--muted"), formatter: (v) => `${numero(v, 1)}%` } }],
    series: [{ name: "Ocupados (miles)", type: "line", symbol: "none", lineStyle: { width: 2.4, color: css("--accent") }, areaStyle: { color: css("--accent"), opacity: 0.12 }, data: rama.datos },
      { name: "Peso en el empleo total (%)", type: "line", yAxisIndex: 1, symbol: "none", lineStyle: { width: 1.8, color: "#e8c15a", type: "dashed" }, data: rama.datos.map((v, i) => (v / R.total[i]) * 100) }],
  }, true);

  document.getElementById("lab-nota").textContent = `Fuente: INE (Encuesta Nacional de Empleo, serie original, trimestre móvil) vía Banco Central; datos hasta ${labTrim(d.fechas[n - 1])}. Población en edad de trabajar = personas de 15 años y más = fuerza de trabajo (ocupados + desocupados) + inactivos. `
    + `Tasa de participación = fuerza de trabajo / población en edad de trabajar; tasa de ocupación = ocupados / población en edad de trabajar; tasa de desocupación = desocupados / fuerza de trabajo. `
    + `Las ramas suman ${numero(sinClas, 0)} mil menos que el total de ocupados (rama no informada). Las cifras se calculan con las proyecciones de población del INE, que se actualizarán con el Censo 2024.`;
  history.replaceState(null, "", labHash());
}

async function activarLaboral(idRender, query) {
  try { if (!lab.datos) lab.datos = await pedirJSON("laboral.json", estado.meta.generado); }
  catch (e) { const c = document.getElementById("laboral-bloque"); if (c) c.textContent = "No se pudieron cargar los datos del mercado laboral."; return; }
  if (idRender !== estado.renderId || !document.getElementById("lab-composicion")) return;
  lab.g = {};
  const d = lab.datos, rango = document.getElementById("lab-fecha");
  rango.min = 0; rango.max = d.fechas.length - 1; rango.step = 1;
  lab.k = lab.k === null ? d.fechas.length - 1 : lab.k;
  labDesdeQuery(query);
  rango.addEventListener("input", () => { lab.k = Number(rango.value); labPintar(); });
  const raiz = document.getElementById("contenido");
  raiz.addEventListener("click", (ev) => {
    if (!document.getElementById("lab-composicion")) return;
    const sexo = ev.target.closest("#lab-sexo [data-sexo]"), met = ev.target.closest("[data-metrica]"), cmpB = ev.target.closest("[data-comparar]"), edad = ev.target.closest("#lab-edad [data-edad]"), sexoEvo = ev.target.closest("[data-sexoevo]");
    if (sexo) lab.sexo = sexo.dataset.sexo; else if (sexoEvo) lab.sexo = sexoEvo.dataset.sexoevo;
    else if (met && met.closest("#lab-metrica")) lab.metrica = met.dataset.metrica;
    else if (cmpB && cmpB.closest("#lab-comparar")) lab.comparar = cmpB.dataset.comparar;
    else if (edad) lab.edad = Number(edad.dataset.edad); else return;
    labPintar();
  });
  labGrafico("lab-ramas").on("click", (p) => {
    const R = d.ramas, kr = Math.min(Math.max(R.fechas.indexOf(d.fechas[lab.k]), 0), R.fechas.length - 1);
    const orden = [...R.series].sort((a, b) => b.datos[kr] - a.datos[kr]);
    const r = orden[orden.length - 1 - p.dataIndex]; if (r) { lab.rama = r.id; labPintar(); }
  });
  document.getElementById("lab-csv").addEventListener("click", () => {
    const k = lab.k, filas = ["tramo,poblacion_15_mas,fuerza_trabajo,ocupados,desocupados,inactivos,participacion,ocupacion,desocupacion",
      ...LAB_BRACKETS.map(([nm, a, b], br) => [nm.replace(/,/g, ""), ...["POB", "FTR", "OCU", "DES", "FFT"].map((m) => labNiv(m, lab.sexo, a, b, k).toFixed(1)), ...["participacion", "ocupacion", "desocupacion"].map((m) => labVal(m, lab.sexo, br, k).toFixed(2))].join(","))];
    const url = URL.createObjectURL(new Blob([filas.join("\n") + "\n"], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `mercado_laboral_${lab.sexo}_${d.fechas[k]}.csv` });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  labPintar();
}

// ---------- Profesionales y técnicos ----------
const PRO_NIVELES = [["tecnico", "Técnicos de nivel superior", "#5ec4c4"], ["profesional", "Profesionales", "#7c8ff0"], ["posgrado", "Posgrado", "#c792ea"], ["postitulo", "Diplomados y postítulos", "#8892a6"], ["licenciatura", "Licenciatura sin título", "#b6a98a"]];
const PRO_COLORES = ["#7c8ff0", "#5ec4c4", "#5fd38d", "#e8c15a", "#f0a97c", "#e07a9d", "#c792ea", "#8d9bc4", "#b0b86a", "#d98cc0"];
const PRO_EDAD_COLORES = ["#5ec4c4", "#5fd38d", "#e8c15a", "#f0a97c", "#e07a9d", "#c792ea"];
const PRO_ORDENES = [["titulados", "Más titulados"], ["crece", "Más crecimiento"], ["cae", "Más caída"], ["mujeres", "Más mujeres"], ["hombres", "Más hombres"]];
const pro = { datos: null, lab: null, k: null, nivel: "profesional", medida: "n", nivelCarr: "todas", orden: "titulados", busqueda: "", carrera: null, g: {} };

const proSerie = (clave, n) => pro.datos.areas[n][clave];
const proPct = (a, b) => (b ? (a / b - 1) * 100 : null);
const proFmtPct = (v, signo = true) => (v === null || v === undefined || !Number.isFinite(v) ? "—" : `${signo && v > 0 ? "+" : v < 0 ? "−" : ""}${numero(Math.abs(v), 0)}%`);
const proSinTilde = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function proDesdeQuery(query) {
  if (!query) return;
  const p = new URLSearchParams(query), d = pro.datos;
  if (d.anios.includes(Number(p.get("a")))) pro.k = d.anios.indexOf(Number(p.get("a")));
  if (["tecnico", "profesional", "posgrado"].includes(p.get("n"))) pro.nivel = p.get("n");
  if (d.carreras.some((c) => c.n === p.get("c"))) pro.carrera = p.get("c");
}
const proHash = () => `#/profesionales?a=${pro.datos.anios[pro.k]}&n=${pro.nivel}${pro.carrera ? `&c=${encodeURIComponent(pro.carrera)}` : ""}`;

function htmlProfesionales() {
  const btn = (attr, items) => items.map(([id, etq]) => `<button type="button" data-${attr}="${id}">${etq}</button>`).join("");
  return `<div class="comp-controles">
      <div class="pob-slider"><label for="pro-anio">Año: <b id="pro-anio-txt"></b></label><input type="range" id="pro-anio" aria-label="Año"></div></div>
    <div class="rejilla" id="pro-kpis"></div>
  <section class="bloque" id="profesionales-bloque" aria-label="Profesionales y técnicos">
    <h2 class="subtitulo" style="margin-top:0">Cuántos se titulan cada año</h2>
    <div class="grafico-compuesto" id="pro-niveles" style="height:340px" role="img" aria-label="Titulados por año y nivel"></div>
    <p class="callout" id="pro-resumen" hidden></p>
    <h2 class="subtitulo" style="margin-top:28px">Quién los forma y en qué áreas</h2>
    <div class="comp-controles">
      <div class="rangos" id="pro-nivel" role="group" aria-label="Nivel">${btn("nivel", [["tecnico", "Técnicos"], ["profesional", "Profesionales"], ["posgrado", "Posgrado"]])}</div>
      <div class="rangos" id="pro-medida" role="group" aria-label="Medida">${btn("medida", [["n", "Cantidad"], ["pct", "% del total"]])}</div></div>
    <div class="grafico-compuesto" id="pro-inst" style="height:300px" role="img" aria-label="Titulados por tipo de institución"></div>
    <div class="grafico-compuesto" id="pro-areas" style="height:340px;margin-top:14px" role="img" aria-label="Titulados por área de conocimiento"></div>
    <h2 class="subtitulo" style="margin-top:28px">Quiénes son y cómo estudian</h2>
    <div class="grafico-compuesto" id="pro-perfil" style="height:300px" role="img" aria-label="Porcentaje de mujeres y de modalidad no presencial"></div>
    <div class="grafico-compuesto" id="pro-edades" style="height:280px;margin-top:14px" role="img" aria-label="Edad de los titulados"></div>
    <h2 class="subtitulo" style="margin-top:28px">Explorador de carreras</h2>
    <p class="bloque-nota" style="margin-top:0">Carreras según la clasificación genérica del SIES, que agrupa los nombres propios de cada institución. Toca una para ver su evolución.</p>
    <div class="comp-controles">
      <div class="rangos" id="pro-nivel-carr" role="group" aria-label="Nivel de la carrera">${btn("nivelcarr", [["todas", "Todas"], ["profesional", "Profesionales"], ["tecnico", "Técnicas"]])}</div>
      <div class="rangos" id="pro-orden" role="group" aria-label="Orden">${btn("orden", PRO_ORDENES)}</div></div>
    <div class="comp-controles" style="margin-top:10px"><input type="search" id="pro-buscar" class="buscador-chico" placeholder="Buscar carrera (ej. enfermería, ingeniería, datos)…" aria-label="Buscar carrera"></div>
    <div class="tabla-ancha" id="pro-tabla"></div>
    <h2 class="subtitulo" style="margin-top:22px" id="pro-carrera-titulo"></h2>
    <div class="grafico-compuesto" id="pro-carrera" style="height:260px" role="img" aria-label="Evolución de la carrera elegida"></div>
    <h2 class="subtitulo" style="margin-top:28px">Lo nuevo: carreras y programas que aparecen</h2>
    <div id="pro-nuevas"></div>
    <div class="grafico-compuesto" id="pro-nuevos-graf" style="height:240px;margin-top:10px" role="img" aria-label="Programas con nombre nuevo cada año"></div>
    <div class="tabla-ancha" id="pro-nuevos-tabla"></div>
    <h2 class="subtitulo" style="margin-top:28px">Cuántos trabajan como profesionales y técnicos</h2>
    <p class="bloque-nota" style="margin-top:0">Ocupados según el tipo de trabajo que hacen (grupo ocupacional, Encuesta Nacional de Empleo), no según el título que tienen: hay profesionales trabajando en otros oficios y personas sin título en cargos técnicos.</p>
    <div class="grafico-compuesto" id="pro-ocupados" style="height:300px" role="img" aria-label="Ocupados profesionales y técnicos"></div>
    <p class="bloque-nota" id="pro-nota"></p>
  </section>`;
}

function proGrafico(id) {
  const el = document.getElementById(id);
  if (!pro.g[id]) {
    pro.g[id] = echarts.init(el, null, { renderer: "canvas" });
    const o = new ResizeObserver(() => pro.g[id].resize()); o.observe(el);
    estado.graficos.push({ grafico: pro.g[id], observador: o });
  }
  return pro.g[id];
}

function proPintar() {
  const d = pro.datos, k = pro.k, A = d.anios, anio = A[k], tip = pobTooltip, anioStr = A.map(String);
  const linea = { silent: true, symbol: "none", lineStyle: { color: css("--text"), type: "dashed", width: 1.2 }, label: { show: false }, data: [{ xAxis: String(anio) }] };
  const ejeX = { type: "category", data: anioStr, boundaryGap: false, axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted"), hideOverlap: true } };
  const ejeY = (fmt) => ({ type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: fmt } });
  document.getElementById("pro-anio").value = anio;
  document.getElementById("pro-anio-txt").textContent = anio;
  const marca = (sel, attr, v) => document.querySelectorAll(sel).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset[attr] === v)));
  marca("#pro-nivel button", "nivel", pro.nivel); marca("#pro-medida button", "medida", pro.medida);
  marca("#pro-nivel-carr button", "nivelcarr", pro.nivelCarr); marca("#pro-orden button", "orden", pro.orden);

  // tarjetas
  const prev = Math.max(0, k - 1), k10 = Math.max(0, k - 10);
  const tarj = (nombre, serie, nota = "") => `<article class="tarjeta"><div class="indicador">${nombre} · ${anio}</div><div class="valor num">${numero(serie[k], 0)}</div>
    <div class="tono">${k > 0 ? `${proFmtPct(proPct(serie[k], serie[prev]))} vs. ${A[prev]}` : ""}${k >= 10 ? ` · ${proFmtPct(proPct(serie[k], serie[k10]))} vs. ${A[k10]}` : ""}</div>${nota ? `<div class="fuente">${nota}</div>` : ""}</article>`;
  document.getElementById("pro-kpis").innerHTML = [
    tarj("Técnicos de nivel superior", d.niveles.tecnico), tarj("Profesionales", d.niveles.profesional), tarj("Posgrado (magíster, doctorado, especialidades)", d.niveles.posgrado),
    tarj("Diplomados y postítulos", d.niveles.postitulo), tarj("Personas con título técnico o profesional", d.personas.por_anio, "Personas distintas en el año"),
    `<article class="tarjeta"><div class="indicador">Personas tituladas desde ${A[0]}</div><div class="valor num">${numero(d.personas.acumuladas[k] / 1e6, 2)} millones</div><div class="tono">Con título técnico o profesional, hasta ${anio}</div><div class="fuente">Suma de personas distintas; incluye a quienes ya no viven o trabajan en Chile</div></article>`,
  ].join("");

  // niveles por año
  proGrafico("pro-niveles").setOption({
    animation: false, grid: { left: 56, right: 20, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
      formatter: (ps) => `<b>${ps[0].axisValue}</b><br>${[...ps].reverse().map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${numero(p.value, 0)}</b>`).join("<br>")}<br>Total: <b>${numero(ps.reduce((s, p) => s + p.value, 0), 0)}</b>` },
    xAxis: { ...ejeX, boundaryGap: true }, yAxis: ejeY((v) => numero(v, 0)),
    series: PRO_NIVELES.map(([id, nombre, color], i) => ({ name: nombre, type: "bar", stack: "t", itemStyle: { color }, data: d.niveles[id], ...(i === 0 ? { markLine: linea } : {}) })),
  }, true);
  const tp = d.niveles.tecnico[k] + d.niveles.profesional[k], tp0 = d.niveles.tecnico[k10] + d.niveles.profesional[k10];
  const r = document.getElementById("pro-resumen"); r.hidden = false;
  r.textContent = `En ${anio} se entregaron ${numero(tp, 0)} títulos técnicos y profesionales (${numero(d.niveles.tecnico[k], 0)} técnicos y ${numero(d.niveles.profesional[k], 0)} profesionales)`
    + `${k >= 10 ? `, ${proFmtPct(proPct(tp, tp0))} más que en ${A[k10]}` : ""}. ${anio === 2020 ? "2020 cayó por la pandemia, que retrasó titulaciones. " : ""}Con diplomados, postítulos y posgrados el total fue ${numero(PRO_NIVELES.reduce((s, [id]) => s + d.niveles[id][k], 0), 0)}.`;

  // instituciones y áreas (según nivel y medida)
  const nivelNom = { tecnico: "técnicos", profesional: "profesionales", posgrado: "de posgrado" }[pro.nivel], pct = pro.medida === "pct";
  const apilado = (id, mapa, colores, etqNivel) => {
    const claves = Object.keys(mapa).sort((a, b) => mapa[b][k] - mapa[a][k]), tot = A.map((_, j) => claves.reduce((s, c) => s + mapa[c][j], 0));
    proGrafico(id).setOption({
      animation: false, grid: { left: 56, right: 20, top: 34, bottom: 30 },
      legend: { top: 0, textStyle: { color: css("--muted") }, type: "scroll" },
      tooltip: tip((ps) => `<b>${ps[0].axisValue}</b> · titulados ${etqNivel}<br>${[...ps].reverse().filter((p) => p.value > 0).map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${pct ? `${numero(p.value, 1)}%` : numero(p.value, 0)}</b>`).join("<br>")}`),
      xAxis: ejeX, yAxis: { ...ejeY((v) => (pct ? `${v}%` : numero(v, 0))), ...(pct ? { max: 100 } : {}) },
      series: claves.map((c, i) => ({ name: c, type: "line", stack: "t", symbol: "none", lineStyle: { width: 0.6, color: colores[i % colores.length] }, itemStyle: { color: colores[i % colores.length] },
        areaStyle: { color: colores[i % colores.length], opacity: 0.85 }, data: A.map((_, j) => (pct ? (mapa[c][j] / (tot[j] || 1)) * 100 : mapa[c][j])), ...(i === 0 ? { markLine: linea } : {}) })),
    }, true);
  };
  apilado("pro-inst", d.instituciones[pro.nivel], PRO_COLORES, nivelNom);
  if (pro.nivel === "posgrado") { proGrafico("pro-areas").clear(); document.getElementById("pro-areas").style.display = "none"; }
  else { document.getElementById("pro-areas").style.display = ""; proGrafico("pro-areas").resize(); apilado("pro-areas", d.areas[pro.nivel], PRO_COLORES.slice().reverse(), nivelNom); }

  // perfil: % mujeres y % no presencial
  const perfil = [["Mujeres entre técnicos", d.mujeres.tecnico, "#5ec4c4", "solid"], ["Mujeres entre profesionales", d.mujeres.profesional, "#7c8ff0", "solid"], ["Mujeres en posgrado", d.mujeres.posgrado, "#c792ea", "solid"],
    ["Técnicos en modalidad no presencial", d.no_presencial.tecnico, "#5ec4c4", "dashed"], ["Profesionales en modalidad no presencial", d.no_presencial.profesional, "#7c8ff0", "dashed"]];
  proGrafico("pro-perfil").setOption({
    animation: false, grid: { left: 50, right: 20, top: 44, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") }, type: "scroll" },
    tooltip: tip((ps) => `<b>${ps[0].axisValue}</b><br>${ps.filter((p) => p.value !== null && p.value !== undefined).map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${numero(p.value, 1)}%</b>`).join("<br>")}`),
    xAxis: ejeX, yAxis: ejeY((v) => `${v}%`),
    series: perfil.map(([nombre, datos, color, trazo], i) => ({ name: nombre, type: "line", symbol: "none", connectNulls: false, lineStyle: { width: 2.2, color, type: trazo }, itemStyle: { color }, data: datos, ...(i === 0 ? { markLine: linea } : {}) })),
  }, true);
  const edades = d.edades[pro.nivel === "posgrado" ? "profesional" : pro.nivel];
  proGrafico("pro-edades").setOption({
    animation: false, grid: { left: 50, right: 20, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: tip((ps) => `<b>${ps[0].axisValue}</b> · edad al titularse (${pro.nivel === "tecnico" ? "técnicos" : "profesionales"})<br>${[...ps].reverse().map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${numero(p.value, 1)}%</b>`).join("<br>")}`),
    xAxis: ejeX, yAxis: { ...ejeY((v) => `${v}%`), max: 100 },
    series: Object.keys(edades).map((e, i) => ({ name: e.replace(" Años", "").replace(" años", ""), type: "line", stack: "t", symbol: "none", lineStyle: { width: 0.6, color: PRO_EDAD_COLORES[i] }, itemStyle: { color: PRO_EDAD_COLORES[i] }, areaStyle: { color: PRO_EDAD_COLORES[i], opacity: 0.85 }, data: edades[e], ...(i === 0 ? { markLine: linea } : {}) })),
  }, true);

  // explorador de carreras
  const q = proSinTilde(pro.busqueda.trim());
  let filas = d.carreras.filter((c) => (pro.nivelCarr === "todas" || c.nivel === pro.nivelCarr) && c.t[k] > 0 && (!q || proSinTilde(c.n).includes(q)));
  // 2020 fue un año de titulaciones excepcionalmente bajas por la pandemia: si la base de 5 años cae ahí, se mide contra 2019
  const k5 = A[k - 5] === 2020 ? k - 6 : k - 5, base = (c, n) => (n === 5 ? (k5 >= 0 ? c.t[k5] : null) : k - n >= 0 ? c.t[k - n] : null), cambio = (c) => proPct(c.t[k], base(c, 5));
  if (!q && (pro.orden === "crece" || pro.orden === "cae")) filas = filas.filter((c) => c.t[k] >= 300 && (base(c, 5) || 0) >= 100);
  const ord = { titulados: (a, b) => b.t[k] - a.t[k], crece: (a, b) => cambio(b) - cambio(a), cae: (a, b) => cambio(a) - cambio(b), mujeres: (a, b) => (b.mujeres ?? -1) - (a.mujeres ?? -1), hombres: (a, b) => (a.mujeres ?? 101) - (b.mujeres ?? 101) }[pro.orden];
  if (!q && (pro.orden === "mujeres" || pro.orden === "hombres")) filas = filas.filter((c) => c.mujeres !== null && c.t[A.length - 1] >= 300);
  filas = filas.sort(ord).slice(0, 25);
  if (!pro.carrera || !d.carreras.some((c) => c.n === pro.carrera)) pro.carrera = (filas[0] || d.carreras[0]).n;
  document.getElementById("pro-tabla").innerHTML = `<table class="tabla-datos izq"><caption class="solo-lectores">Carreras</caption>
    <thead><tr><th scope="col">Carrera</th><th scope="col">Nivel</th><th scope="col">Titulados ${anio}</th><th scope="col">Cambio vs. ${k5 >= 0 ? A[k5] : "—"}</th><th scope="col">Cambio en 10 años</th><th scope="col">% mujeres (${A[A.length - 1]})</th></tr></thead>
    <tbody>${filas.map((c) => `<tr class="fila-clic${c.n === pro.carrera ? " activa" : ""}" data-carrera="${esc(c.n)}" tabindex="0"><td>${esc(c.n)}</td><td>${c.nivel === "tecnico" ? "Técnica" : "Profesional"}</td><td class="num">${numero(c.t[k], 0)}</td>
      <td class="num">${proFmtPct(proPct(c.t[k], base(c, 5)))}</td><td class="num">${proFmtPct(proPct(c.t[k], base(c, 10)))}</td><td class="num">${c.mujeres === null ? "—" : `${numero(c.mujeres, 0)}%`}</td></tr>`).join("") || '<tr><td colspan="6">Sin resultados.</td></tr>'}</tbody></table>`
    + (A[k - 5] === 2020 ? '<p class="bloque-nota">2020 fue un año de titulaciones excepcionalmente bajas por la pandemia (en Medicina, por ejemplo, se titularon 501 personas contra 1.817 en 2019 y 2.613 en 2021), así que el cambio se mide contra 2019 y no contra 2020. Los años 2020 y 2021 conviene leerlos con cuidado.</p>' : "");
  const sel = d.carreras.find((c) => c.n === pro.carrera);
  document.getElementById("pro-carrera-titulo").textContent = `Evolución: ${sel.n}`;
  proGrafico("pro-carrera").setOption({
    animation: false, grid: { left: 56, right: 20, top: 14, bottom: 30 },
    tooltip: tip((ps) => `<b>${ps[0].axisValue}</b><br>${numero(ps[0].value, 0)} titulados`),
    xAxis: { ...ejeX, boundaryGap: true }, yAxis: ejeY((v) => numero(v, 0)),
    series: [{ type: "bar", itemStyle: { color: sel.nivel === "tecnico" ? "#5ec4c4" : "#7c8ff0" }, data: A.map((a, j) => ({ value: sel.t[j], itemStyle: { opacity: j === k ? 1 : 0.65 } })), markLine: linea }],
  }, true);

  // nuevas carreras y programas
  const gen = d.nuevas_genericas.filter((g) => g.anio >= 2014 && g.t >= 15);
  document.getElementById("pro-nuevas").innerHTML = `<p class="callout">La clasificación genérica del SIES casi no cambia: desde ${gen[gen.length - 1].anio} solo sumó ${gen.length} categorías nuevas de carreras técnicas y profesionales con titulados relevantes: ${gen.map((g) => `<b>${esc(g.n)}</b> (${g.anio}, ${numero(g.t, 0)} titulados en ${A[A.length - 1]})`).join("; ")}. `
    + `Lo que sí aparece cada año son programas con nombre nuevo dentro de carreras ya existentes (por ejemplo «Entrenador personal» o «Ingeniería en operaciones logísticas»), que son cerca del ${numero(d.nuevos_programas[String(A[A.length - 1])].pct, 1)}% de los titulados.</p>`;
  const NP = A.slice(1).map(String);
  proGrafico("pro-nuevos-graf").setOption({
    animation: false, grid: { left: 56, right: 50, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: tip((ps) => `<b>${ps[0].axisValue}</b><br>${ps.map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${p.seriesIndex === 0 ? numero(p.value, 0) : `${numero(p.value, 2)}%`}</b>`).join("<br>")}`),
    xAxis: { ...ejeX, data: NP, boundaryGap: true }, yAxis: [ejeY((v) => numero(v, 0)), { ...ejeY((v) => `${v}%`), splitLine: { show: false } }],
    series: [{ name: "Programas con nombre nuevo", type: "bar", itemStyle: { color: "#7c8ff0", opacity: 0.75 }, data: NP.map((a) => d.nuevos_programas[a].programas), markLine: { ...linea, data: [{ xAxis: String(Math.max(anio, A[1])) }] } },
      { name: "% de los titulados", type: "line", yAxisIndex: 1, symbol: "circle", symbolSize: 5, lineStyle: { width: 2, color: "#e8c15a" }, itemStyle: { color: "#e8c15a" }, data: NP.map((a) => d.nuevos_programas[a].pct) }],
  }, true);
  const np = d.nuevos_programas[String(Math.max(anio, A[1]))];
  document.getElementById("pro-nuevos-tabla").innerHTML = `<h3 class="subtitulo" style="font-size:1.05rem;margin:14px 0 4px">Programas con nombre nuevo en ${Math.max(anio, A[1])}: ${numero(np.programas, 0)}, con ${numero(np.titulados, 0)} titulados</h3>
    <table class="tabla-datos izq"><caption class="solo-lectores">Programas nuevos</caption><thead><tr><th scope="col">Programa</th><th scope="col">Institución</th><th scope="col">Titulados</th><th scope="col">Carrera genérica</th></tr></thead>
    <tbody>${np.lista.map((x) => `<tr><td>${esc(x.n)}</td><td>${esc(x.inst)}</td><td class="num">${numero(x.t, 0)}</td><td>${esc(x.carrera)}</td></tr>`).join("")}</tbody></table>`;

  // ocupados profesionales y técnicos (ENE)
  const L = pro.lab, g = (id) => L.grupos.find((x) => x.id === id).datos;
  const total = L.fechas.map((_, j) => L.medidas.OCU.H.reduce((s, e) => s + e[j], 0) + L.medidas.OCU.M.reduce((s, e) => s + e[j], 0));
  const prof = g("41A"), tec = g("41B"), kL = L.fechas.length - 1;
  proGrafico("pro-ocupados").setOption({
    animation: false, grid: { left: 56, right: 50, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: tip((ps) => `<b>${labTrim(ps[0].axisValue)}</b><br>${ps.map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${p.seriesIndex === 2 ? `${numero(p.value, 1)}%` : `${numero(p.value, 0)} mil`}</b>`).join("<br>")}`),
    xAxis: { ...ejeX, data: L.fechas, axisLabel: { color: css("--muted"), hideOverlap: true, formatter: (v) => v.slice(0, 4) } },
    yAxis: [ejeY((v) => numero(v, 0)), { ...ejeY((v) => `${numero(v, 0)}%`), splitLine: { show: false }, scale: true }],
    series: [{ name: "Profesionales, científicos e intelectuales (miles)", type: "line", symbol: "none", lineStyle: { width: 2.4, color: "#7c8ff0" }, itemStyle: { color: "#7c8ff0" }, data: prof },
      { name: "Técnicos y profesionales de nivel medio (miles)", type: "line", symbol: "none", lineStyle: { width: 2.4, color: "#5ec4c4" }, itemStyle: { color: "#5ec4c4" }, data: tec },
      { name: "Peso de ambos en el empleo total (%)", type: "line", yAxisIndex: 1, symbol: "none", lineStyle: { width: 1.8, color: "#e8c15a", type: "dashed" }, itemStyle: { color: "#e8c15a" }, data: L.fechas.map((_, j) => ((prof[j] + tec[j]) / total[j]) * 100) }],
  }, true);
  document.getElementById("pro-nota").textContent = `Fuente: Mineduc, Servicio de Información de Educación Superior (SIES), bases de titulados ${A[0]}–${A[A.length - 1]}, y INE (Encuesta Nacional de Empleo) vía Banco Central, hasta ${labTrim(L.fechas[kL])}. `
    + `Técnicos = «Técnico de Nivel Superior»; profesionales = carreras profesionales con y sin licenciatura; posgrado = magíster, doctorado y especialidades médicas u odontológicas. Los diplomados y postítulos los cursan quienes ya tienen un título, por eso no se cuentan como profesiones nuevas. `
    + `Un «programa nuevo» es un nombre que nunca había tenido titulados en el sistema (sin contar planes especiales, de continuidad ni de segunda titulación); puede ser un cambio de nombre y no una profesión realmente nueva. `
    + `Las «personas» son identificadores anonimizados distintos. 2020 cayó por la pandemia. Parte de los cambios grandes de una carrera puede deberse a que el SIES reclasifica programas entre categorías genéricas y no a que se hayan formado más personas.`;
  history.replaceState(null, "", proHash());
}

async function activarProfesionales(idRender, query) {
  try {
    if (!pro.datos) pro.datos = await pedirJSON("titulados.json", estado.meta.generado);
    if (!pro.lab) pro.lab = await pedirJSON("laboral.json", estado.meta.generado);
  } catch (e) { const c = document.getElementById("profesionales-bloque"); if (c) c.textContent = "No se pudieron cargar los datos de titulados."; return; }
  if (idRender !== estado.renderId || !document.getElementById("pro-niveles")) return;
  pro.g = {};
  const d = pro.datos, rango = document.getElementById("pro-anio");
  rango.min = d.anios[0]; rango.max = d.anios[d.anios.length - 1]; rango.step = 1;
  if (pro.k === null) pro.k = d.anios.length - 1;
  proDesdeQuery(query);
  rango.addEventListener("input", () => { pro.k = d.anios.indexOf(Number(rango.value)); proPintar(); });
  document.getElementById("pro-buscar").addEventListener("input", (ev) => { pro.busqueda = ev.target.value; proPintar(); });
  document.getElementById("contenido").addEventListener("click", (ev) => {
    if (!document.getElementById("pro-niveles")) return;
    const n = ev.target.closest("#pro-nivel [data-nivel]"), m = ev.target.closest("#pro-medida [data-medida]"), nc = ev.target.closest("[data-nivelcarr]"), o = ev.target.closest("[data-orden]"), fila = ev.target.closest("[data-carrera]");
    if (n) pro.nivel = n.dataset.nivel; else if (m) pro.medida = m.dataset.medida; else if (nc) pro.nivelCarr = nc.dataset.nivelcarr; else if (o) pro.orden = o.dataset.orden; else if (fila) pro.carrera = fila.dataset.carrera; else return;
    proPintar();
  });
  proPintar();
}

// ---------- Fondos de pensiones ----------
const PEN_TIPOS = [["A", "A · más riesgoso", "#e5645f"], ["B", "B · riesgoso", "#f0a97c"], ["C", "C · intermedio", "#e8c15a"], ["D", "D · conservador", "#5ec4c4"], ["E", "E · más conservador", "#7c8ff0"]];
const PEN_RANGOS = [["5 años", 5], ["10 años", 10], ["Todo", null]];
const PEN_COLORES_AFP = ["#7c8ff0", "#5fd38d", "#e8c15a", "#f0a97c", "#e07a9d", "#5ec4c4", "#c792ea", "#8d9bc4", "#b0b86a", "#d98cc0", "#8892a6"];
const pen = { datos: null, rango: 10, comp: "monto", ocde: "pf", soloOcde: true, g: {} };

const penFecha = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MESES[m - 1]} ${y}`; };
const penBill = (v, dec = 1) => `$${numero(v / 1e6, dec)} billones`;

function htmlPensiones() {
  const btn = (attr, items) => items.map(([id, etq]) => `<button type="button" data-${attr}="${id}">${etq}</button>`).join("");
  return `<div class="rejilla" id="pen-kpis"></div>
  <section class="bloque" id="pensiones-bloque" aria-label="Fondos de pensiones">
    <h2 class="subtitulo" style="margin-top:0">Cuánto ahorro hay y cuánto pesa en el PIB</h2>
    <div class="comp-controles"><div class="rangos" id="pen-rango" role="group" aria-label="Período">${PEN_RANGOS.map(([e, a]) => `<button type="button" data-rango="${a ?? "todo"}">${e}</button>`).join("")}</div></div>
    <div class="grafico-compuesto" id="pen-total" style="height:360px" role="img" aria-label="Valor de los fondos de pensiones y porcentaje del PIB"></div>
    <p class="callout" id="pen-resumen" hidden></p>
    <h2 class="subtitulo" style="margin-top:28px">Por tipo de fondo</h2>
    <div class="comp-controles"><div class="rangos" id="pen-comp" role="group" aria-label="Medida">${btn("comp", [["monto", "Monto"], ["pct", "% del total"]])}</div></div>
    <div class="grafico-compuesto" id="pen-tipos" style="height:320px" role="img" aria-label="Fondos de pensiones por tipo de fondo"></div>
    <h2 class="subtitulo" style="margin-top:28px">Por AFP</h2>
    <div class="grafico-compuesto" id="pen-afp" style="height:300px" role="img" aria-label="Participación de cada AFP"></div>
    <div class="tabla-ancha" id="pen-tabla"></div>
    <h2 class="subtitulo" style="margin-top:28px">Chile frente al mundo</h2>
    <div class="comp-controles">
      <div class="rangos" id="pen-ocde" role="group" aria-label="Qué activos">${btn("ocde", [["pf", "Fondos de pensiones"], ["total", "Todos los activos para la jubilación"]])}</div>
      <div class="rangos" id="pen-solo" role="group" aria-label="Países">${btn("solo", [["ocde", "Países OCDE"], ["todos", "Todos los países"]])}</div></div>
    <div class="grafico-compuesto" id="pen-mundo" style="height:700px" role="img" aria-label="Activos de pensiones como porcentaje del PIB por país"></div>
    <details class="glosario"><summary>Cómo leer estas cifras</summary>
      <dl>
        <div><dt>Patrimonio de los fondos</dt><dd>Lo que valen hoy los ahorros previsionales que administran las AFP (cotizaciones obligatorias, ahorro voluntario y la rentabilidad acumulada). La Superintendencia de Pensiones publica a diario el patrimonio de cada fondo; sus reportes mensuales hablan de «valor de los fondos» (activos), que es cerca de 1,4% mayor porque no descuenta obligaciones pendientes.</dd></div>
        <div><dt>Porcentaje del PIB</dt><dd>El patrimonio dividido por el PIB nominal de los últimos 4 trimestres. Con el patrimonio sale cerca de un punto más bajo que la cifra oficial (activos), que publica el Banco Central cada trimestre: la muestro como puntos aparte. La OCDE usa la misma cifra del Banco Central para comparar países.</dd></div>
        <div><dt>Tipos de fondo (A a E)</dt><dd>Cada afiliado elige cómo invertir sus ahorros: el Fondo A es el más riesgoso (más acciones, más ganancias y pérdidas posibles) y el E el más conservador (casi todo en renta fija). Los fondos A y B pesan hoy cerca de 44% del total.</dd></div>
        <div><dt>Qué no incluye</dt><dd>Solo los fondos de pensiones de las AFP (cuentas obligatorias y voluntarias). No incluye el Fondo de Cesantía, los seguros de rentas vitalicias de las aseguradoras, ni los activos del nuevo sistema mixto cuando empiece a operar.</dd></div>
        <div><dt>Comparación internacional</dt><dd>La OCDE mide los «activos destinados a la jubilación» de cada país: fondos de pensiones, reservas de seguros, planes de ahorro individuales y reservas contables de empresas. Para comparar con las AFP lo más parecido son los «fondos de pensiones». Cada país tiene su último año disponible.</dd></div>
      </dl></details>
    <p class="bloque-nota" id="pen-nota"></p>
  </section>`;
}

function penGrafico(id) {
  const el = document.getElementById(id);
  if (!pen.g[id]) {
    pen.g[id] = echarts.init(el, null, { renderer: "canvas" });
    const o = new ResizeObserver(() => pen.g[id].resize()); o.observe(el);
    estado.graficos.push({ grafico: pen.g[id], observador: o });
  }
  return pen.g[id];
}

function penPintar() {
  const d = pen.datos, n = d.fechas.length, ult = n - 1, tip = pobTooltip;
  const hace = (meses) => { const [y, m] = d.fechas[ult].split("-").map(Number), t = new Date(Date.UTC(y, m - 1 - meses, 1)); const clave = `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`; return d.fechas.map((f, i) => [f, i]).filter(([f]) => f.slice(0, 7) <= clave).pop()?.[1] ?? 0; };
  const i12 = hace(12), desde = pen.rango === null ? 0 : hace(pen.rango * 12);
  const idx = Array.from({ length: n - desde }, (_, k) => desde + k);
  const marca = (sel, attr, v) => document.querySelectorAll(sel).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset[attr] === v)));
  marca("#pen-rango button", "rango", pen.rango === null ? "todo" : String(pen.rango)); marca("#pen-comp button", "comp", pen.comp);
  marca("#pen-ocde button", "ocde", pen.ocde); marca("#pen-solo button", "solo", pen.soloOcde ? "ocde" : "todos");

  // tarjetas
  const tot = d.total[ult], tot12 = d.total[i12], bc = d.bcch_pct_pib.length ? d.bcch_pct_pib[d.bcch_pct_pib.length - 1] : null;
  const ab = d.tipos.A[ult] + d.tipos.B[ult];
  const tarj = (nombre, valor, nota) => `<article class="tarjeta"><div class="indicador">${nombre}</div><div class="valor num">${valor}</div><div class="tono">${nota}</div></article>`;
  document.getElementById("pen-kpis").innerHTML = [
    tarj(`Patrimonio de los fondos · ${penFecha(d.fechas[ult])}`, `$${numero(tot / 1e6, 1)} billones`, `${proFmtPct(proPct(tot, tot12))} vs. hace 12 meses (nominal)`),
    tarj("En dólares", `US$${numero(d.usd[ult] / 1000, 1)} mil millones`, "Al dólar observado de esa fecha"),
    tarj("Porcentaje del PIB (cálculo propio)", `${numero(d.pct_pib[ult], 1)}%`, `${numero(d.pct_pib[ult] - d.pct_pib[i12], 1).replace("-", "−")} pp vs. hace 12 meses`),
    bc ? tarj("Porcentaje del PIB oficial (Banco Central)", `${numero(bc[1], 1)}%`, `Activos de los fondos, ${penFecha(bc[0])}`) : "",
    tarj("Fondos más riesgosos (A y B)", `${numero((ab / tot) * 100, 1)}%`, `del total; los fondos C, D y E suman ${numero(100 - (ab / tot) * 100, 1)}%`),
    tarj("Mayor administradora", (() => { const a = Object.entries(d.ultimo.afp_tipo).map(([k, v]) => [k, Object.values(v).reduce((s, x) => s + x, 0)]).sort((x, y) => y[1] - x[1])[0]; return `${a[0][0] + a[0].slice(1).toLowerCase()} · ${numero((a[1] / tot) * 100, 0)}%`; })(), "Parte del patrimonio total"),
  ].join("");

  // patrimonio y % del PIB
  const par = (arr) => idx.map((i) => [d.fechas[i], arr[i]]);
  const oficial = d.bcch_pct_pib.filter(([f]) => f >= d.fechas[desde]);
  penGrafico("pen-total").setOption({
    animation: false, grid: { left: 56, right: 54, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: tip((ps) => `<b>${penFecha(ps[0].value[0].slice(0, 10))}</b><br>${ps.map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${p.seriesName.startsWith("Patrimonio") ? `$${numero(p.value[1] / 1e6, 1)} billones` : `${numero(p.value[1], 1)}%`}</b>`).join("<br>")}`),
    xAxis: { type: "time", axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted") } },
    yAxis: [{ type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => `${numero(v / 1e6, 0)}` }, name: "billones $", nameTextStyle: { color: css("--muted") } },
      { type: "value", scale: true, splitLine: { show: false }, axisLabel: { color: css("--muted"), formatter: (v) => `${numero(v, 0)}%` } }],
    series: [
      { name: "Patrimonio (billones de pesos)", type: "line", symbol: "none", lineStyle: { width: 2, color: css("--accent") }, areaStyle: { color: css("--accent"), opacity: 0.14 }, data: par(d.total) },
      { name: "% del PIB (cálculo propio)", type: "line", yAxisIndex: 1, symbol: "none", lineStyle: { width: 2.2, color: "#e8c15a" }, data: par(d.pct_pib) },
      { name: "% del PIB oficial (Banco Central, trimestral)", type: "scatter", yAxisIndex: 1, symbolSize: 7, itemStyle: { color: "#5fd38d" }, data: oficial },
    ],
  }, true);
  const max = idx.reduce((m, i) => (d.pct_pib[i] > d.pct_pib[m] ? i : m), idx[0]);
  const r = document.getElementById("pen-resumen"); r.hidden = false;
  r.textContent = `Al ${penFecha(d.fechas[ult])} los fondos suman ${penBill(tot)} (US$${numero(d.usd[ult] / 1000, 1)} mil millones), equivalentes a ${numero(d.pct_pib[ult], 1)}% del PIB. En el período mostrado, el máximo fue ${numero(d.pct_pib[max], 1)}% en ${penFecha(d.fechas[max])}.`;

  // por tipo de fondo
  const pct = pen.comp === "pct";
  penGrafico("pen-tipos").setOption({
    animation: false, grid: { left: 56, right: 20, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") }, type: "scroll" },
    tooltip: tip((ps) => `<b>${penFecha(ps[0].value[0].slice(0, 10))}</b><br>${[...ps].reverse().map((p) => `${p.marker} Fondo ${esc(p.seriesName)}: <b>${pct ? `${numero(p.value[1], 1)}%` : penBill(p.value[1])}</b>`).join("<br>")}`),
    xAxis: { type: "time", axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted") } },
    yAxis: { type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => (pct ? `${v}%` : `${numero(v / 1e6, 0)}`) }, ...(pct ? { max: 100 } : {}) },
    series: PEN_TIPOS.map(([id, nombre, color]) => ({ name: nombre, type: "line", stack: "t", symbol: "none", lineStyle: { width: 0.6, color }, itemStyle: { color }, areaStyle: { color, opacity: 0.85 },
      data: idx.map((i) => [d.fechas[i], pct ? (d.tipos[id][i] / d.total[i]) * 100 : d.tipos[id][i]]) })),
  }, true);

  // por AFP (participación)
  const afps = Object.keys(d.afp).sort((a, b) => (d.afp[b][ult] ?? -1) - (d.afp[a][ult] ?? -1));
  penGrafico("pen-afp").setOption({
    animation: false, grid: { left: 56, right: 20, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") }, type: "scroll" },
    tooltip: tip((ps) => `<b>${penFecha(ps[0].value[0].slice(0, 10))}</b><br>${[...ps].reverse().filter((p) => p.value[1] > 0).map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${numero(p.value[1], 1)}%</b>`).join("<br>")}`),
    xAxis: { type: "time", axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted") } },
    yAxis: { type: "value", max: 100, splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => `${v}%` } },
    series: afps.map((a, k) => ({ name: a[0] + a.slice(1).toLowerCase(), type: "line", stack: "t", symbol: "none", lineStyle: { width: 0.6, color: PEN_COLORES_AFP[k % PEN_COLORES_AFP.length] }, itemStyle: { color: PEN_COLORES_AFP[k % PEN_COLORES_AFP.length] },
      areaStyle: { color: PEN_COLORES_AFP[k % PEN_COLORES_AFP.length], opacity: 0.85 }, data: idx.map((i) => [d.fechas[i], ((d.afp[a][i] ?? 0) / d.total[i]) * 100]) })),
  }, true);
  const filas = Object.entries(d.ultimo.afp_tipo).map(([a, t]) => ({ a, t, s: Object.values(t).reduce((x, y) => x + y, 0) })).sort((x, y) => y.s - x.s);
  document.getElementById("pen-tabla").innerHTML = `<table class="tabla-datos izq"><caption class="solo-lectores">Fondos de pensiones por AFP</caption>
    <thead><tr><th scope="col">AFP</th><th scope="col">Total (billones $)</th><th scope="col">% del total</th>${PEN_TIPOS.map(([id]) => `<th scope="col">Fondo ${id}</th>`).join("")}</tr></thead>
    <tbody>${filas.map((f) => `<tr><td>${f.a[0] + f.a.slice(1).toLowerCase()}</td><td class="num">${numero(f.s / 1e6, 2)}</td><td class="num">${numero((f.s / tot) * 100, 1)}%</td>${PEN_TIPOS.map(([id]) => `<td class="num">${numero((f.t[id] ?? 0) / 1e6, 2)}</td>`).join("")}</tr>`).join("")}
    <tr><td><b>Total</b></td><td class="num"><b>${numero(tot / 1e6, 2)}</b></td><td class="num"><b>100%</b></td>${PEN_TIPOS.map(([id]) => `<td class="num"><b>${numero(d.tipos[id][ult] / 1e6, 2)}</b></td>`).join("")}</tr></tbody></table>`;

  // mundo (OCDE)
  const o = d.ocde, clave = pen.ocde;
  const paises = (o ? o.paises : []).filter((p) => p[clave] !== undefined && (!pen.soloOcde || p.ocde || p.id === "CHL"));
  const orden = [...paises].sort((a, b) => b[clave] - a[clave]), posChile = orden.findIndex((p) => p.id === "CHL") + 1;
  const alto = Math.max(360, orden.length * 21 + 40);
  document.getElementById("pen-mundo").style.height = `${alto}px`; penGrafico("pen-mundo").resize();
  penGrafico("pen-mundo").setOption({
    animation: false, grid: { left: 150, right: 56, top: 8, bottom: 24 },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
      formatter: (ps) => { const p = [...orden].reverse()[ps[0].dataIndex]; return `<b>${esc(p.nombre)}</b><br>${numero(p[clave], 1)}% del PIB (${p[`${clave}_anio`]})`; } },
    xAxis: { type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => `${v}%` } },
    yAxis: { type: "category", data: [...orden].reverse().map((p) => p.nombre), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: css("--muted"), width: 140, overflow: "truncate" } },
    series: [{ type: "bar", barWidth: "70%", label: { show: true, position: "right", color: css("--muted"), formatter: (p) => `${numero(p.value, 0)}%` },
      data: [...orden].reverse().map((p) => ({ value: p[clave], itemStyle: { color: p.id === "CHL" ? css("--accent") : "#8d9bc4", opacity: p.id === "CHL" ? 1 : 0.7 } })) }],
  }, true);

  document.getElementById("pen-nota").textContent = `Fuentes: Superintendencia de Pensiones (patrimonio de los fondos, solo valores confirmados hasta el ${penFecha(d.fechas[ult])}); Banco Central de Chile (activos de los fondos como % del PIB, trimestral); OCDE (activos para la jubilación como % del PIB). `
    + `El PIB usado es el nominal de los últimos 4 trimestres publicados por el Banco Central (último trimestre disponible: ${penFecha(d.bcch_pct_pib.length ? d.bcch_pct_pib[d.bcch_pct_pib.length - 1][0] : d.fechas[ult])}). `
    + `${posChile ? `Entre ${orden.length} países ${pen.soloOcde ? "de la OCDE " : ""}con datos, Chile ocupa el lugar ${posChile} en ${pen.ocde === "pf" ? "fondos de pensiones" : "activos para la jubilación"}. ` : ""}`
    + "Las AFP han cambiado con el tiempo (por ejemplo Santa María, Bansander y Summa se fusionaron en otras); la serie de AFP muestra las que existían en cada fecha.";
}

async function activarPensiones(idRender, query) {
  try { if (!pen.datos) pen.datos = await pedirJSON("pensiones.json", estado.meta.generado); }
  catch (e) { const c = document.getElementById("pensiones-bloque"); if (c) c.textContent = "No se pudieron cargar los datos de pensiones."; return; }
  if (idRender !== estado.renderId || !document.getElementById("pen-total")) return;
  pen.g = {};
  document.getElementById("contenido").addEventListener("click", (ev) => {
    if (!document.getElementById("pen-total")) return;
    const r = ev.target.closest("#pen-rango [data-rango]"), c = ev.target.closest("#pen-comp [data-comp]"), o = ev.target.closest("#pen-ocde [data-ocde]"), s = ev.target.closest("#pen-solo [data-solo]");
    if (r) pen.rango = r.dataset.rango === "todo" ? null : Number(r.dataset.rango); else if (c) pen.comp = c.dataset.comp; else if (o) pen.ocde = o.dataset.ocde; else if (s) pen.soloOcde = s.dataset.solo === "ocde"; else return;
    penPintar();
  });
  penPintar();
}

// ---------- Presupuesto fiscal ----------
// Grupos de gasto por subtítulo del presupuesto (clasificación económica de la Dipres)
const PRE_GRUPOS = [["Personal", [21], "#7c8ff0"], ["Bienes y servicios", [22], "#5ec4c4"], ["Prestaciones de seguridad social", [23], "#e8c15a"], ["Transferencias corrientes", [24], "#f0a97c"],
  ["Inversión", [29, 31], "#5fd38d"], ["Transferencias de capital", [33], "#c792ea"], ["Otros gastos", [25, 26, 30, 32], "#8892a6"]];
const PRE_INGRESOS = [["Impuestos", [1], "#7c8ff0"], ["Cotizaciones previsionales", [4], "#5ec4c4"], ["Otros ingresos corrientes", [5, 6, 7, 8], "#e8c15a"], ["Venta y recuperación de activos", [10, 11, 12, 13], "#f0a97c"], ["Endeudamiento", [14], "#e5645f"]];
const PRE_MEDIDAS = [["monto", "Monto (billones de $)"], ["pib", "% del PIB"], ["total", "% del total"]];
const pre = { datos: null, k: null, medida: "pib", deuda: false, code: null, g: {} };

const preCorto = (n) => { const s = n.replace(/^Ministerio (?:de la |de los |de las |del |de )?/, ""); return s.charAt(0).toUpperCase() + s.slice(1); };
const preSum = (o, subs) => subs.reduce((s, x) => s + (o?.[String(x)] ?? 0), 0);
// Gasto de una partida sin duplicar: el Tesoro Público (50) reparte su presupuesto a los ministerios como «aporte fiscal libre» (27 y 28), que ellos ya cuentan
const preSubsGasto = (code) => (code === "50" ? [21, 22, 23, 24, 25, 26, 29, 30, 31, 32, 33] : [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33]);
const preGasto = (code, a) => preSum(pre.datos.partidas[code].gasto[a], preSubsGasto(code));
const preNombre = (code, a) => preCorto(code === "50" ? "Tesoro Público (sin aporte fiscal)" : pre.datos.partidas[code].nombres[a] ?? pre.datos.partidas[code].n);
const preDeuda = (a) => Object.values(pre.datos.partidas).reduce((s, p) => s + (p.gasto[a]?.["34"] ?? 0), 0);
const preConsolidado = (a) => preSum(pre.datos.nacional[a], [21, 22, 23, 24, 25, 26, 29, 30, 31, 32, 33]);
const preFmt = (medida, v, pib, total) => (medida === "monto" ? `${numero(v / 1e6, 2)}` : medida === "pib" ? `${numero((v / pib) * 100, 1)}%` : `${numero((v / total) * 100, 1)}%`);

function htmlPresupuesto() {
  const btn = (attr, items) => items.map(([id, etq]) => `<button type="button" data-${attr}="${id}">${etq}</button>`).join("");
  return `<div class="comp-controles"><div class="pob-slider"><label for="pre-anio">Año: <b id="pre-anio-txt"></b></label><input type="range" id="pre-anio" aria-label="Año"></div>
      <div class="rangos" id="pre-medida" role="group" aria-label="Medida">${btn("medida", PRE_MEDIDAS)}</div></div>
    <div class="rejilla" id="pre-kpis"></div>
  <section class="bloque" id="presupuesto-bloque" aria-label="Presupuesto fiscal">
    <h2 class="subtitulo" style="margin-top:0">En qué se gasta</h2>
    <div class="grafico-compuesto" id="pre-tipos" style="height:330px" role="img" aria-label="Gasto del Gobierno Central por tipo"></div>
    <h2 class="subtitulo" style="margin-top:28px">Quién lo gasta: gasto por ministerio</h2>
    <div class="comp-controles"><div class="rangos" id="pre-deuda" role="group" aria-label="Servicio de la deuda">${btn("deuda", [["no", "Sin servicio de la deuda"], ["si", "Con servicio de la deuda"]])}</div></div>
    <p class="bloque-nota" style="margin-top:0">Toca un ministerio para ver su evolución y en qué gasta.</p>
    <div class="grafico-compuesto" id="pre-ministerios" style="height:760px" role="img" aria-label="Gasto por ministerio"></div>
    <p class="callout" id="pre-resumen" hidden></p>
    <h2 class="subtitulo" style="margin-top:22px" id="pre-detalle-titulo"></h2>
    <div class="grafico-compuesto" id="pre-detalle" style="height:280px" role="img" aria-label="Evolución del gasto del ministerio"></div>
    <div class="grafico-compuesto" id="pre-detalle-tipos" style="height:300px;margin-top:14px" role="img" aria-label="Gasto del ministerio por tipo"></div>
    <h2 class="subtitulo" style="margin-top:28px" id="pre-ytd-titulo">Ejecución del año en curso</h2>
    <p class="callout" id="pre-ytd-resumen" hidden></p>
    <div class="tabla-ancha" id="pre-ytd"></div>
    <h2 class="subtitulo" style="margin-top:28px">De dónde salen los recursos</h2>
    <div class="grafico-compuesto" id="pre-ingresos" style="height:300px" role="img" aria-label="Ingresos del Gobierno Central"></div>
    <details class="glosario"><summary>Cómo leer el presupuesto</summary><dl>
      <div><dt>Partida</dt><dd>Cada ministerio u organismo (Congreso, Poder Judicial, Contraloría…) es una «partida» de la Ley de Presupuestos. Dentro de cada una, el dinero se clasifica por «subtítulo»: personal, bienes y servicios, prestaciones de seguridad social (pensiones y otros beneficios), transferencias corrientes (subsidios, aportes a municipios, universidades, hospitales…), inversión y transferencias de capital.</dd></div>
      <div><dt>Gasto consolidado y gasto por ministerio</dt><dd>El gasto del Gobierno Central es el total consolidado (en 2025, unos $82 billones). Si se suma lo que gasta cada ministerio sale algo más, porque algunos fondos pasan de un organismo a otro (por ejemplo, transferencias a municipios o a servicios de salud) y se cuentan dos veces. Las cifras por ministerio son las propias de cada partida.</dd></div>
      <div><dt>Tesoro Público</dt><dd>Es la caja del Estado: recibe los impuestos y reparte casi todo a los ministerios como «aporte fiscal libre». Esos traspasos se descuentan para no contar el gasto dos veces; lo que queda del Tesoro son transferencias propias, aportes a fondos y otros gastos. El servicio de la deuda (intereses y amortizaciones) se puede mostrar aparte.</dd></div>
      <div><dt>Ley inicial, vigente y ejecución</dt><dd>La Ley inicial es el presupuesto aprobado por el Congreso; la vigente incluye las modificaciones durante el año; la ejecución es lo realmente gastado hasta el mes (base devengada). A mitad de año debería llevarse cerca de la mitad, aunque muchos ministerios gastan más hacia fin de año.</dd></div>
      <div><dt>Cambios de ministerios</dt><dd>Los ministerios cambian con el tiempo: en 2025 se creó el de Seguridad Pública (partida 32) y parte de lo que antes estaba en Interior pasó a él; Desarrollo Social reemplazó a Planificación; se crearon Mujer, Ciencia, Cultura y Deporte. Las series siguen el código de la partida, con el nombre del año correspondiente.</dd></div>
      <div><dt>2020 y 2021</dt><dd>Fueron años excepcionales por la pandemia: el gasto llegó a 29% y 33% del PIB por los bonos y subsidios de emergencia, y volvió a 26% en 2022.</dd></div></dl></details>
    <p class="bloque-nota" id="pre-nota"></p>
  </section>`;
}

function preGrafico(id) {
  const el = document.getElementById(id);
  if (!pre.g[id]) {
    pre.g[id] = echarts.init(el, null, { renderer: "canvas" });
    const o = new ResizeObserver(() => pre.g[id].resize()); o.observe(el);
    estado.graficos.push({ grafico: pre.g[id], observador: o });
  }
  return pre.g[id];
}

function prePintar() {
  const d = pre.datos, A = d.anios, k = pre.k, a = String(A[k]), pib = d.pib[a], tip = pobTooltip, med = pre.medida, anioStr = A.map(String);
  const linea = { silent: true, symbol: "none", lineStyle: { color: css("--text"), type: "dashed", width: 1.2 }, label: { show: false }, data: [{ xAxis: a }] };
  const ejeX = { type: "category", data: anioStr, boundaryGap: true, axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted"), hideOverlap: true } };
  const ejeY = { type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => (med === "monto" ? numero(v / 1e6, 0) : `${numero(v, 0)}%`) } };
  document.getElementById("pre-anio").value = A[k]; document.getElementById("pre-anio-txt").textContent = A[k];
  const marca = (sel, attr, v) => document.querySelectorAll(sel).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset[attr] === v)));
  marca("#pre-medida button", "medida", med); marca("#pre-deuda button", "deuda", pre.deuda ? "si" : "no");
  const valor = (v, ap, denom) => (med === "monto" ? v : med === "pib" ? (v / d.pib[ap]) * 100 : (v / denom) * 100);
  const fmtV = (v) => (med === "monto" ? `$${numero(v / 1e6, 2)} billones` : `${numero(v, 1)}%`);

  // tarjetas
  const gast = preConsolidado(a), impu = d.nacional[a]["1"] ?? 0, kPrev = Math.max(0, k - 1), gPrev = preConsolidado(String(A[kPrev]));
  const tarj = (nombre, v, nota) => `<article class="tarjeta"><div class="indicador">${nombre} · ${A[k]}</div><div class="valor num">${v}</div><div class="tono">${nota}</div></article>`;
  const kpis = [
    tarj("Gasto del Gobierno Central", `$${numero(gast / 1e6, 1)} billones`, `${numero((gast / pib) * 100, 1)}% del PIB${k > 0 ? ` · ${proFmtPct(proPct(gast, gPrev))} vs. ${A[kPrev]} (nominal)` : ""}`),
    tarj("Ingresos por impuestos", `$${numero(impu / 1e6, 1)} billones`, `${numero((impu / pib) * 100, 1)}% del PIB`),
    tarj("Prestaciones de seguridad social", `${numero(((d.nacional[a]["23"] ?? 0) / gast) * 100, 1)}%`, `del gasto ($${numero((d.nacional[a]["23"] ?? 0) / 1e6, 1)} billones): pensiones solidarias y otros beneficios`),
    tarj("Gasto en personal", `${numero(((d.nacional[a]["21"] ?? 0) / gast) * 100, 1)}%`, `del gasto ($${numero((d.nacional[a]["21"] ?? 0) / 1e6, 1)} billones): sueldos del sector público`),
    tarj("Servicio de la deuda", `$${numero((d.nacional[a]["34"] ?? 0) / 1e6, 1)} billones`, `${numero(((d.nacional[a]["34"] ?? 0) / pib) * 100, 1)}% del PIB (intereses y amortizaciones, incluye refinanciamiento)`),
  ];
  if (d.ytd) {
    const nac = d.ytd.nacional, ej = preSum(nac.ej, [21, 22, 23, 24, 25, 26, 29, 30, 31, 32, 33]), lv = preSum(nac.lv, [21, 22, 23, 24, 25, 26, 29, 30, 31, 32, 33]);
    kpis.push(tarj(`Ejecución ${d.ytd.anio} a ${d.ytd.mes_nombre.toLowerCase()}`, `${numero((ej / lv) * 100, 1)}%`, `del presupuesto vigente ($${numero(ej / 1e6, 1)} de $${numero(lv / 1e6, 1)} billones)`).replace(` · ${A[k]}`, ""));
  }
  document.getElementById("pre-kpis").innerHTML = kpis.join("");

  // en qué se gasta (consolidado por tipo)
  const grupoVal = (j, subs) => preSum(d.nacional[String(A[j])], subs);
  const grupos = PRE_GRUPOS.concat(pre.deuda ? [["Servicio de la deuda", [34], "#e5645f"]] : []);
  const totGrupos = (j) => grupos.reduce((s, [, subs]) => s + grupoVal(j, subs), 0);
  preGrafico("pre-tipos").setOption({
    animation: false, grid: { left: 52, right: 20, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") }, type: "scroll" },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
      formatter: (ps) => `<b>${ps[0].axisValue}</b><br>${[...ps].reverse().map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${fmtV(p.value)}</b>`).join("<br>")}<br>Total: <b>${fmtV(ps.reduce((s, p) => s + p.value, 0))}</b>` },
    xAxis: ejeX, yAxis: { ...ejeY, ...(med === "total" ? { max: 100 } : {}) },
    series: grupos.map(([nombre, subs, color], i) => ({ name: nombre, type: "bar", stack: "t", itemStyle: { color }, data: A.map((x, j) => valor(grupoVal(j, subs), String(x), totGrupos(j))), ...(i === 0 ? { markLine: linea } : {}) })),
  }, true);

  // gasto por ministerio del año elegido
  const items = Object.keys(d.partidas).filter((c) => d.partidas[c].gasto[a]).map((c) => ({ code: c, nombre: preNombre(c, a), v: preGasto(c, a) })).filter((x) => x.v > 0);
  if (pre.deuda) items.push({ code: "deuda", nombre: "Servicio de la deuda", v: preDeuda(a) });
  items.sort((x, y) => y.v - x.v);
  const total = items.reduce((s, x) => s + x.v, 0);
  if (!pre.code || !items.some((x) => x.code === pre.code)) pre.code = items.find((x) => x.code !== "deuda")?.code;
  const mi = [...items].reverse();
  preGrafico("pre-ministerios").setOption({
    animation: false, grid: { left: 200, right: 64, top: 8, bottom: 24 },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
      formatter: (ps) => { const x = mi[ps[0].dataIndex]; return `<b>${esc(x.nombre)}</b> · ${a}<br>$${numero(x.v / 1e6, 2)} billones<br>${numero((x.v / pib) * 100, 1)}% del PIB<br>${numero((x.v / total) * 100, 1)}% del total`; } },
    xAxis: { type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => (med === "monto" ? numero(v, 0) : `${numero(v, 0)}%`) } },
    yAxis: { type: "category", data: mi.map((x) => x.nombre), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: css("--muted"), width: 190, overflow: "truncate" } },
    series: [{ type: "bar", barWidth: "70%", label: { show: true, position: "right", color: css("--muted"), formatter: (p) => (med === "monto" ? numero(p.value, 1) : `${numero(p.value, 1)}%`) },
      data: mi.map((x) => ({ value: med === "monto" ? x.v / 1e6 : med === "pib" ? (x.v / pib) * 100 : (x.v / total) * 100, itemStyle: { color: x.code === pre.code ? css("--accent") : "#8d9bc4", opacity: x.code === pre.code ? 1 : 0.72 } })) }],
  }, true);
  const rs = document.getElementById("pre-resumen"); rs.hidden = false;
  rs.textContent = `En ${a}, los ministerios y organismos sumaron $${numero(total / 1e6, 1)} billones (${numero((total / pib) * 100, 1)}% del PIB)${pre.deuda ? ", incluido el servicio de la deuda" : ""}. El gasto consolidado del Gobierno Central fue $${numero(gast / 1e6, 1)} billones: la diferencia se debe a transferencias entre organismos que se cuentan dos veces. Los tres que más gastan son ${items.slice(0, 3).map((x) => `${x.nombre} (${numero((x.v / total) * 100, 0)}%)`).join(", ")}.`;

  // detalle del ministerio elegido
  const code = pre.code, esDeuda = code === "deuda";
  const totalDe = (j) => Object.keys(d.partidas).reduce((s, c) => s + (d.partidas[c].gasto[String(A[j])] ? preGasto(c, String(A[j])) : 0), 0) + (pre.deuda ? preDeuda(String(A[j])) : 0);
  const gDe = (j) => (esDeuda ? preDeuda(String(A[j])) : d.partidas[code].gasto[String(A[j])] ? preGasto(code, String(A[j])) : null);
  document.getElementById("pre-detalle-titulo").textContent = `Evolución: ${esDeuda ? "Servicio de la deuda" : preNombre(code, a)}`;
  preGrafico("pre-detalle").setOption({
    animation: false, grid: { left: 52, right: 20, top: 14, bottom: 30 },
    tooltip: tip((ps) => `<b>${ps[0].axisValue}</b><br>${ps[0].value === null || ps[0].value === undefined ? "Sin datos" : fmtV(ps[0].value)}`),
    xAxis: { ...ejeX, boundaryGap: false }, yAxis: ejeY,
    series: [{ type: "line", symbol: "circle", symbolSize: 5, lineStyle: { width: 2.4, color: css("--accent") }, itemStyle: { color: css("--accent") }, areaStyle: { color: css("--accent"), opacity: 0.12 }, connectNulls: false,
      data: A.map((x, j) => { const v = gDe(j); return v === null || v === undefined ? null : valor(v, String(x), totalDe(j)); }), markLine: linea }],
  }, true);
  const detalleTipos = document.getElementById("pre-detalle-tipos");
  detalleTipos.style.display = esDeuda ? "none" : "";
  if (!esDeuda) {
    const gv = (j, subs) => preSum(d.partidas[code].gasto[String(A[j])], subs.filter((s) => preSubsGasto(code).includes(s)));
    preGrafico("pre-detalle-tipos").resize();
    preGrafico("pre-detalle-tipos").setOption({
      animation: false, grid: { left: 52, right: 20, top: 34, bottom: 30 },
      legend: { top: 0, textStyle: { color: css("--muted") }, type: "scroll" },
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
        formatter: (ps) => `<b>${ps[0].axisValue}</b> · en qué gasta<br>${[...ps].reverse().filter((p) => p.value).map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${fmtV(p.value)}</b>`).join("<br>")}` },
      xAxis: ejeX, yAxis: ejeY,
      series: PRE_GRUPOS.map(([nombre, subs, color]) => ({ name: nombre, type: "bar", stack: "t", itemStyle: { color }, data: A.map((x, j) => (d.partidas[code].gasto[String(x)] ? valor(gv(j, subs), String(x), totalDe(j)) : null)) })),
    }, true);
  }

  // ejecución del año en curso por ministerio
  const y = d.ytd;
  if (y) {
    const sg = (o, c) => preSum(o?.[c], preSubsGasto(c)), codes = Object.keys(y.ley_vigente).filter((c) => sg(y.ley_vigente, c) > 0 || sg(y.ejecucion, c) > 0);
    const filas = codes.map((c) => ({ c, n: preNombre(c, String(y.anio)), li: sg(y.ley_inicial, c), lv: sg(y.ley_vigente, c), ej: sg(y.ejecucion, c), ep: y.previo ? sg(y.previo, c) : null })).sort((p, q) => q.lv - p.lv);
    const nacEj = preSum(y.nacional.ej, preSubsGasto("05")), nacLv = preSum(y.nacional.lv, preSubsGasto("05")), nacLi = preSum(y.nacional.li, preSubsGasto("05")), nacEp = y.nacional_previo ? preSum(y.nacional_previo, preSubsGasto("05")) : null;
    document.getElementById("pre-ytd-titulo").textContent = `Ejecución ${y.anio} a ${y.mes_nombre.toLowerCase()}: lo gastado contra lo presupuestado`;
    const ry = document.getElementById("pre-ytd-resumen"); ry.hidden = false;
    ry.textContent = `A ${y.mes_nombre.toLowerCase()} de ${y.anio} el Gobierno Central había ejecutado $${numero(nacEj / 1e6, 1)} billones, ${numero((nacEj / nacLv) * 100, 1)}% del presupuesto vigente ($${numero(nacLv / 1e6, 1)} billones; la ley inicial era de $${numero(nacLi / 1e6, 1)} billones) y ${nacEp ? `${numero(Math.abs(proPct(nacEj, nacEp)), 1)}% ${proPct(nacEj, nacEp) >= 0 ? "más" : "menos"} que a ${y.mes_nombre.toLowerCase()} de ${y.anio - 1} (en pesos nominales)` : "sin comparación con el año anterior"}. ${y.mes_nombre} es el mes ${y.mes} de 12, o sea ${numero((y.mes / 12) * 100, 0)}% del año.`;
    const barra = (p) => `<div class="barra-ejec"><span style="width:${Math.min(100, Math.max(0, p))}%"></span></div>`;
    document.getElementById("pre-ytd").innerHTML = `<table class="tabla-datos izq"><caption class="solo-lectores">Ejecución presupuestaria por ministerio</caption>
      <thead><tr><th scope="col">Ministerio u organismo</th><th scope="col">Ley inicial</th><th scope="col">Ley vigente</th><th scope="col">Ejecutado</th><th scope="col">% de la vigente</th><th scope="col">Vs. ${y.mes_nombre.toLowerCase()} ${y.anio - 1}</th></tr></thead>
      <tbody>${filas.map((f) => `<tr><td>${esc(f.n)}</td><td class="num">${numero(f.li / 1e6, 2)}</td><td class="num">${numero(f.lv / 1e6, 2)}</td><td class="num">${numero(f.ej / 1e6, 2)}</td><td class="num">${f.lv ? `${numero((f.ej / f.lv) * 100, 0)}%${barra((f.ej / f.lv) * 100)}` : "—"}</td><td class="num">${f.ep ? proFmtPct(proPct(f.ej, f.ep)) : "—"}</td></tr>`).join("")}
      <tr><td><b>Gobierno Central (consolidado)</b></td><td class="num"><b>${numero(nacLi / 1e6, 2)}</b></td><td class="num"><b>${numero(nacLv / 1e6, 2)}</b></td><td class="num"><b>${numero(nacEj / 1e6, 2)}</b></td><td class="num"><b>${numero((nacEj / nacLv) * 100, 0)}%</b></td><td class="num"><b>${nacEp ? proFmtPct(proPct(nacEj, nacEp)) : "—"}</b></td></tr></tbody></table>
      <p class="bloque-nota">Montos en billones de pesos del año, sin servicio de la deuda. Las filas por ministerio no suman el consolidado porque algunos fondos pasan de un organismo a otro.</p>`;
  } else { document.getElementById("pre-ytd-titulo").hidden = true; }

  // ingresos
  const ingVal = (j, subs) => preSum(d.nacional[String(A[j])], subs);
  const totIng = (j) => PRE_INGRESOS.reduce((s, [, subs]) => s + ingVal(j, subs), 0);
  preGrafico("pre-ingresos").setOption({
    animation: false, grid: { left: 52, right: 20, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") }, type: "scroll" },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
      formatter: (ps) => `<b>${ps[0].axisValue}</b><br>${[...ps].reverse().map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${fmtV(p.value)}</b>`).join("<br>")}` },
    xAxis: ejeX, yAxis: { ...ejeY, ...(med === "total" ? { max: 100 } : {}) },
    series: PRE_INGRESOS.map(([nombre, subs, color], i) => ({ name: nombre, type: "bar", stack: "t", itemStyle: { color }, data: A.map((x, j) => valor(ingVal(j, subs), String(x), totIng(j))), ...(i === 0 ? { markLine: linea } : {}) })),
  }, true);
  document.getElementById("pre-nota").textContent = `Fuente: Dirección de Presupuestos (Dipres), Ejecución Presupuestaria y Ley de Presupuestos del Gobierno Central (datos.gob.cl), cierres de diciembre ${A[0]}–${A[A.length - 1]}${y ? ` y ejecución a ${y.mes_nombre.toLowerCase()} de ${y.anio}` : ""}. `
    + "Pesos nominales (sin ajustar por inflación), base devengada. Gasto sin servicio de la deuda salvo que se indique; los porcentajes del PIB usan el PIB nominal anual del Banco Central. "
    + "Los ingresos incluyen el endeudamiento como fuente de financiamiento, así que no son comparables con el gasto sin la deuda. Los cierres de años recientes pueden tener ajustes menores.";
  history.replaceState(null, "", `#/presupuesto?a=${A[k]}&m=${med}`);
}

async function activarPresupuesto(idRender, query) {
  try { if (!pre.datos) pre.datos = await pedirJSON("presupuesto.json", estado.meta.generado); }
  catch (e) { const c = document.getElementById("presupuesto-bloque"); if (c) c.textContent = "No se pudieron cargar los datos del presupuesto."; return; }
  if (idRender !== estado.renderId || !document.getElementById("pre-tipos")) return;
  pre.g = {};
  const d = pre.datos, rango = document.getElementById("pre-anio");
  rango.min = d.anios[0]; rango.max = d.anios[d.anios.length - 1]; rango.step = 1;
  if (pre.k === null) pre.k = d.anios.length - 1;
  const p = new URLSearchParams(query || "");
  if (d.anios.includes(Number(p.get("a")))) pre.k = d.anios.indexOf(Number(p.get("a")));
  if (["monto", "pib", "total"].includes(p.get("m"))) pre.medida = p.get("m");
  rango.addEventListener("input", () => { pre.k = d.anios.indexOf(Number(rango.value)); prePintar(); });
  document.getElementById("contenido").addEventListener("click", (ev) => {
    if (!document.getElementById("pre-tipos")) return;
    const m = ev.target.closest("#pre-medida [data-medida]"), de = ev.target.closest("#pre-deuda [data-deuda]");
    if (m) pre.medida = m.dataset.medida; else if (de) pre.deuda = de.dataset.deuda === "si"; else return;
    prePintar();
  });
  preGrafico("pre-ministerios").on("click", (e) => {
    const A = d.anios, a = String(A[pre.k]);
    const items = Object.keys(d.partidas).filter((c) => d.partidas[c].gasto[a]).map((c) => ({ code: c, v: preGasto(c, a) })).filter((x) => x.v > 0);
    if (pre.deuda) items.push({ code: "deuda", v: preDeuda(a) });
    const orden = items.sort((x, y) => y.v - x.v), sel = orden[orden.length - 1 - e.dataIndex];
    if (sel) { pre.code = sel.code; prePintar(); }
  });
  prePintar();
}

// ---------- Deuda pública ----------
const deu = { datos: null, pre: null, rango: 20, g: {} };

function htmlDeuda() {
  return `<div class="rejilla" id="deu-kpis"></div>
  <section class="bloque" id="deuda-bloque" aria-label="Deuda pública">
    <h2 class="subtitulo" style="margin-top:0">Cuánto debe el Gobierno Central (% del PIB)</h2>
    <div class="comp-controles"><div class="rangos" id="deu-rango" role="group" aria-label="Período">${[["10 años", 10], ["20 años", 20], ["Todo", "todo"]].map(([e, a]) => `<button type="button" data-rango="${a}">${e}</button>`).join("")}</div></div>
    <div class="grafico-compuesto" id="deu-gc" style="height:340px" role="img" aria-label="Deuda bruta y neta del Gobierno Central"></div>
    <p class="callout" id="deu-resumen" hidden></p>
    <h2 class="subtitulo" style="margin-top:28px">En pesos y en dólares</h2>
    <div class="grafico-compuesto" id="deu-stock" style="height:300px" role="img" aria-label="Deuda bruta del Gobierno Central en pesos"></div>
    <h2 class="subtitulo" style="margin-top:28px">Por sector: quién debe</h2>
    <div class="grafico-compuesto" id="deu-sectores" style="height:300px" role="img" aria-label="Deuda bruta por sector"></div>
    <h2 class="subtitulo" style="margin-top:28px">Chile frente a otros países</h2>
    <div class="grafico-compuesto" id="deu-mundo" style="height:620px" role="img" aria-label="Deuda bruta del gobierno por país"></div>
    <h2 class="subtitulo" style="margin-top:28px">Cuánto se endeuda y cuánto paga el presupuesto cada año</h2>
    <div class="grafico-compuesto" id="deu-flujo" style="height:300px" role="img" aria-label="Endeudamiento y servicio de la deuda del presupuesto"></div>
    <details class="glosario"><summary>Cómo leer la deuda</summary><dl>
      <div><dt>Deuda bruta y neta</dt><dd>La deuda bruta es todo lo que el Estado debe (bonos, créditos). La neta le resta los activos financieros que tiene (por ejemplo, los fondos soberanos y los depósitos del Tesoro): es lo que quedaría debiendo si usara esos ahorros para pagar. Por eso la neta es bastante menor.</dd></div>
      <div><dt>Gobierno Central y sector público</dt><dd>El Gobierno Central es el fisco: ministerios y organismos del presupuesto. El sector público consolidado suma además a las empresas públicas (Codelco, Metro, ENAP…) y al Banco Central, descontando lo que se deben entre sí. Lo que se compara entre países y se discute en el debate fiscal es la deuda bruta del Gobierno Central.</dd></div>
      <div><dt>Porcentaje del PIB</dt><dd>La deuda dividida por el PIB nominal de los últimos 4 trimestres. Si el PIB crece más que la deuda, el porcentaje baja aunque la deuda en pesos suba. Una parte de la deuda está en dólares, así que si el dólar sube, la deuda en pesos y el porcentaje aumentan.</dd></div>
      <div><dt>Límite prudencial</dt><dd>La prensa ha citado un tope prudencial de deuda bruta de 45% del PIB que maneja Hacienda; la línea punteada del gráfico lo muestra como referencia. No es una regla legal.</dd></div>
      <div><dt>Endeudamiento y servicio de la deuda</dt><dd>En el presupuesto, el «endeudamiento» es el dinero nuevo que el fisco pide prestado en el año y el «servicio de la deuda» lo que paga en intereses y amortizaciones (incluye refinanciar deuda que vence, por eso varía tanto).</dd></div></dl></details>
    <p class="bloque-nota" id="deu-nota"></p>
  </section>`;
}

function deuGrafico(id) {
  const el = document.getElementById(id);
  if (!deu.g[id]) {
    deu.g[id] = echarts.init(el, null, { renderer: "canvas" });
    const o = new ResizeObserver(() => deu.g[id].resize()); o.observe(el);
    estado.graficos.push({ grafico: deu.g[id], observador: o });
  }
  return deu.g[id];
}

function deuPintar() {
  const d = deu.datos, n = d.fechas.length, ult = n - 1, tip = pobTooltip;
  const trim = (iso) => { const [y, m] = iso.split("-").map(Number); return `${Math.ceil(m / 3)}T ${y}`; };
  const desde = deu.rango === "todo" ? 0 : Math.max(0, n - deu.rango * 4);
  const idx = Array.from({ length: n - desde }, (_, k) => desde + k), par = (arr) => idx.filter((i) => arr[i] !== null).map((i) => [d.fechas[i], arr[i]]);
  document.querySelectorAll("#deu-rango button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.rango === String(deu.rango))));
  const ejeX = { type: "time", axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted") } };
  const ejeY = (fmt) => ({ type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: fmt } });
  const k12 = Math.max(0, ult - 4), tarj = (nombre, v, nota) => `<article class="tarjeta"><div class="indicador">${nombre}</div><div class="valor num">${v}</div><div class="tono">${nota}</div></article>`;
  const dif = (a, b) => `${a - b >= 0 ? "+" : "−"}${numero(Math.abs(a - b), 1)} pp vs. hace 12 meses`;
  document.getElementById("deu-kpis").innerHTML = [
    tarj(`Deuda bruta del Gobierno Central · ${trim(d.fechas[ult])}`, `${numero(d.bruta_gc[ult], 1)}% del PIB`, dif(d.bruta_gc[ult], d.bruta_gc[k12])),
    tarj("En pesos", `$${numero(d.stock_gc[ult] / 1e6, 1)} billones`, `${proFmtPct(proPct(d.stock_gc[ult], d.stock_gc[k12]))} vs. hace 12 meses (nominal)`),
    tarj("En dólares", `US$${numero(d.usd_gc[ult] / 1000, 1)} mil millones`, "Al dólar observado de fin de trimestre"),
    tarj("Deuda neta del Gobierno Central", `${numero(d.neta_gc[ult], 1)}% del PIB`, `${dif(d.neta_gc[ult], d.neta_gc[k12])} (descuenta los activos financieros)`),
    tarj("Deuda bruta del sector público", `${numero(d.bruta_spc[ult], 1)}% del PIB`, "Incluye empresas públicas y Banco Central"),
    tarj("Margen bajo el límite de 45%", `${numero(45 - d.bruta_gc[ult], 1)} pp`, "Referencia citada por la prensa, no es una regla legal"),
  ].join("");

  const ref = { silent: true, symbol: "none", lineStyle: { color: "#e5645f", type: "dashed", width: 1.2 }, label: { show: true, formatter: "Límite prudencial 45%", color: css("--muted"), position: "insideStartTop" }, data: [{ yAxis: 45 }] };
  deuGrafico("deu-gc").setOption({
    animation: false, grid: { left: 50, right: 20, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: tip((ps) => `<b>${trim(ps[0].value[0])}</b><br>${ps.map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${numero(p.value[1], 1)}% del PIB</b>`).join("<br>")}`),
    xAxis: ejeX, yAxis: ejeY((v) => `${numero(v, 0)}%`),
    series: [{ name: "Deuda bruta", type: "line", symbol: "none", lineStyle: { width: 2.6, color: "#7c8ff0" }, areaStyle: { color: "#7c8ff0", opacity: 0.12 }, data: par(d.bruta_gc), markLine: ref },
      { name: "Deuda neta", type: "line", symbol: "none", lineStyle: { width: 2.2, color: "#5fd38d" }, data: par(d.neta_gc) }],
  }, true);
  const max = idx.reduce((m, i) => (d.bruta_gc[i] > d.bruta_gc[m] ? i : m), idx[0]);
  const r = document.getElementById("deu-resumen"); r.hidden = false;
  r.textContent = `En ${trim(d.fechas[ult])} la deuda bruta del Gobierno Central fue ${numero(d.bruta_gc[ult], 1)}% del PIB y la neta ${numero(d.neta_gc[ult], 1)}%. En 2006 era solo ${numero(d.bruta_gc[0], 1)}%: subió sobre todo desde 2020 por el gasto de la pandemia y los déficits posteriores. En el período mostrado el máximo fue ${numero(d.bruta_gc[max], 1)}% (${trim(d.fechas[max])}).`;

  deuGrafico("deu-stock").setOption({
    animation: false, grid: { left: 56, right: 20, top: 20, bottom: 30 },
    tooltip: tip((ps) => { const i = d.fechas.indexOf(ps[0].value[0]); return `<b>${trim(ps[0].value[0])}</b><br>$${numero(ps[0].value[1] / 1e6, 1)} billones${d.usd_gc[i] ? `<br>US$${numero(d.usd_gc[i] / 1000, 1)} mil millones` : ""}`; }),
    xAxis: ejeX, yAxis: ejeY((v) => numero(v / 1e6, 0)),
    series: [{ type: "line", symbol: "none", lineStyle: { width: 2.4, color: css("--accent") }, areaStyle: { color: css("--accent"), opacity: 0.14 }, data: par(d.stock_gc) }],
  }, true);
  const sec = [["Gobierno Central", d.bruta_gc, "#7c8ff0"], ["Empresas públicas", d.bruta_emp, "#e8c15a"], ["Banco Central", d.bruta_bc, "#5ec4c4"], ["Sector público consolidado", d.bruta_spc, "#e07a9d"]];
  deuGrafico("deu-sectores").setOption({
    animation: false, grid: { left: 50, right: 20, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: tip((ps) => `<b>${trim(ps[0].value[0])}</b><br>${ps.map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${numero(p.value[1], 1)}% del PIB</b>`).join("<br>")}`),
    xAxis: ejeX, yAxis: ejeY((v) => `${numero(v, 0)}%`),
    series: sec.map(([nombre, arr, color]) => ({ name: nombre, type: "line", symbol: "none", lineStyle: { width: nombre.startsWith("Sector") ? 2.6 : 2, color, type: nombre.startsWith("Sector") ? "dashed" : "solid" }, itemStyle: { color }, data: par(arr) })),
  }, true);

  const pa = d.paises;
  const posChile = pa.findIndex((p) => p.chile) + 1;
  deuGrafico("deu-mundo").setOption({
    animation: false, grid: { left: 120, right: 56, top: 8, bottom: 24 },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
      formatter: (ps) => { const p = [...pa].reverse()[ps[0].dataIndex]; return `<b>${esc(p.nombre)}</b><br>${numero(p.v, 1)}% del PIB (${p.anio})`; } },
    xAxis: { type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => `${v}%` } },
    yAxis: { type: "category", data: [...pa].reverse().map((p) => p.nombre), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: css("--muted") } },
    series: [{ type: "bar", barWidth: "70%", label: { show: true, position: "right", color: css("--muted"), formatter: (p) => `${numero(p.value, 0)}%` },
      data: [...pa].reverse().map((p) => ({ value: p.v, itemStyle: { color: p.chile ? css("--accent") : "#8d9bc4", opacity: p.chile ? 1 : 0.7 } })) }],
  }, true);

  const P = deu.pre;
  if (P) {
    const A = P.anios, ejeC = { type: "category", data: A.map(String), boundaryGap: true, axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted"), hideOverlap: true } };
    const pct = (a, s) => ((P.nacional[a][s] ?? 0) / P.pib[a]) * 100;
    deuGrafico("deu-flujo").setOption({
      animation: false, grid: { left: 50, right: 20, top: 34, bottom: 30 },
      legend: { top: 0, textStyle: { color: css("--muted") } },
      tooltip: tip((ps) => `<b>${ps[0].axisValue}</b><br>${ps.map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${numero(p.value, 1)}% del PIB</b>`).join("<br>")}`),
      xAxis: ejeC, yAxis: ejeY((v) => `${numero(v, 0)}%`),
      series: [{ name: "Endeudamiento (deuda nueva)", type: "bar", itemStyle: { color: "#e5645f" }, data: A.map((a) => pct(String(a), "14")) },
        { name: "Servicio de la deuda (intereses y amortizaciones)", type: "bar", itemStyle: { color: "#7c8ff0" }, data: A.map((a) => pct(String(a), "34")) }],
    }, true);
  }
  document.getElementById("deu-nota").textContent = `Fuente: Banco Central de Chile (cuentas del sector público, trimestral, último dato ${trim(d.fechas[ult])}; comparación internacional anual del Banco Central) y Dipres (endeudamiento y servicio de la deuda del presupuesto). `
    + `${posChile ? `Entre ${pa.length} países con datos, Chile ocupa el lugar ${posChile} de mayor a menor deuda bruta. ` : ""}`
    + "La Dipres suele publicar una cifra provisoria del trimestre más reciente antes que el Banco Central. El endeudamiento del presupuesto incluye refinanciamiento, y por eso el servicio de la deuda y el endeudamiento varían tanto entre años.";
}

async function activarDeuda(idRender, query) {
  try {
    if (!deu.datos) deu.datos = await pedirJSON("deuda.json", estado.meta.generado);
    if (!deu.pre) deu.pre = await pedirJSON("presupuesto.json", estado.meta.generado).catch(() => null);
  } catch (e) { const c = document.getElementById("deuda-bloque"); if (c) c.textContent = "No se pudieron cargar los datos de deuda."; return; }
  if (idRender !== estado.renderId || !document.getElementById("deu-gc")) return;
  deu.g = {};
  document.getElementById("contenido").addEventListener("click", (ev) => {
    const r = ev.target.closest("#deu-rango [data-rango]");
    if (!r || !document.getElementById("deu-gc")) return;
    deu.rango = r.dataset.rango === "todo" ? "todo" : Number(r.dataset.rango); deuPintar();
  });
  deuPintar();
}

// ---------- Déficit fiscal ----------
const dfc = { datos: null, g: {} };

function htmlDeficit() {
  return `<div class="rejilla" id="dfc-kpis"></div>
  <section class="bloque" id="deficit-bloque" aria-label="Déficit fiscal">
    <h2 class="subtitulo" style="margin-top:0">Balance efectivo y estructural (% del PIB)</h2>
    <div class="grafico-compuesto" id="dfc-balance" style="height:340px" role="img" aria-label="Balance efectivo y estructural"></div>
    <p class="callout" id="dfc-resumen" hidden></p>
    <h2 class="subtitulo" style="margin-top:28px">Ingresos y gastos (% del PIB)</h2>
    <div class="grafico-compuesto" id="dfc-flujos" style="height:300px" role="img" aria-label="Ingresos y gasto total"></div>
    <h2 class="subtitulo" style="margin-top:28px" id="dfc-anio-titulo">El año en curso mes a mes</h2>
    <div class="grafico-compuesto" id="dfc-acum" style="height:320px" role="img" aria-label="Balance acumulado en el año"></div>
    <details class="glosario"><summary>Cómo leer el déficit</summary><dl>
      <div><dt>Balance efectivo</dt><dd>Ingresos menos gastos del Gobierno Central en el año, tal como ocurrieron (base devengada). Si es negativo hay déficit y el fisco debe endeudarse para financiarlo; si es positivo, superávit. Incluye el gasto en inversión.</dd></div>
      <div><dt>Balance estructural</dt><dd>Lo que habría sido el balance si la economía hubiera crecido a su ritmo normal y el cobre hubiera estado a su precio de largo plazo. Quita los efectos pasajeros del ciclo, así que muestra si el gasto es sostenible. Lo calcula la Dipres con un comité de expertos y se revisa cuando cambian las cuentas nacionales, por lo que la cifra del Banco Central puede diferir de la primera estimación que dio a conocer la Dipres.</dd></div>
      <div><dt>Qué pasó en 2020–2022</dt><dd>En la pandemia el gasto subió a 27% y 32% del PIB (bonos y subsidios de emergencia) y el déficit llegó a 7–8% del PIB. En 2022 hubo superávit por el alto precio del cobre y la alta inflación, mientras el gasto volvía a bajar, y desde entonces el déficit ha vuelto a ~3% del PIB.</dd></div>
      <div><dt>Cómo se financia</dt><dd>El déficit se cubre con deuda nueva: por eso la deuda bruta del Gobierno Central subió desde 2020. Mira la pestaña «Deuda pública» para ver cuánto debe el fisco.</dd></div>
      <div><dt>Año en curso</dt><dd>El gráfico mensual acumula el balance desde enero: si la línea de este año está por debajo de la de otros años en el mismo mes, el déficit va mayor. Los ingresos del fisco se concentran en abril (impuesto a la renta), por eso el balance suele mejorar ese mes.</dd></div></dl></details>
    <p class="bloque-nota" id="dfc-nota"></p>
  </section>`;
}

function dfcGrafico(id) {
  const el = document.getElementById(id);
  if (!dfc.g[id]) {
    dfc.g[id] = echarts.init(el, null, { renderer: "canvas" });
    const o = new ResizeObserver(() => dfc.g[id].resize()); o.observe(el);
    estado.graficos.push({ grafico: dfc.g[id], observador: o });
  }
  return dfc.g[id];
}

function dfcPintar() {
  const d = dfc.datos, tip = pobTooltip;
  // años completos (12 meses) y sus totales
  const porAnio = {};
  d.meses.forEach((f, i) => { const a = f.slice(0, 4); const o = (porAnio[a] ||= { n: 0, ing: 0, gas: 0, bal: 0 }); o.n++; o.ing += d.ingresos[i]; o.gas += d.gasto_total[i]; o.bal += d.balance[i]; });
  const anios = Object.keys(porAnio).filter((a) => porAnio[a].n === 12 && d.pib[a]).sort();
  const pct = (a, k) => (porAnio[a][k] / d.pib[a]) * 100, ult = anios[anios.length - 1], prev = anios[anios.length - 2];
  const ejeC = { type: "category", data: anios, boundaryGap: true, axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted"), hideOverlap: true } };
  const ejeY = (fmt) => ({ type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: fmt } });
  const tarj = (nombre, v, nota) => `<article class="tarjeta"><div class="indicador">${nombre}</div><div class="valor num">${v}</div><div class="tono">${nota}</div></article>`;
  const bil = (v) => `${v < 0 ? "−" : ""}$${numero(Math.abs(v) / 1e6, 1)} billones`;
  const est = d.estructural[ult];
  const mesesAnio = d.meses.map((f, i) => [f, i]).filter(([f]) => f.startsWith(String(Number(ult) + 1)));
  const acum = mesesAnio.length ? mesesAnio.reduce((s, [, i]) => s + d.balance[i], 0) : null;
  const acumPrev = mesesAnio.length ? mesesAnio.reduce((s, [f, i]) => s + d.balance[d.meses.indexOf(`${ult}${f.slice(4)}`)], 0) : null;
  const ultimoMes = mesesAnio.length ? mesesAnio[mesesAnio.length - 1][0] : null;
  document.getElementById("dfc-kpis").innerHTML = [
    tarj(`Balance efectivo · ${ult}`, `${numero(pct(ult, "bal"), 1)}% del PIB`, `${bil(porAnio[ult].bal)} (${pct(prev, "bal") >= 0 ? "superávit" : "déficit"} de ${numero(Math.abs(pct(prev, "bal")), 1)}% en ${prev})`),
    tarj(`Balance estructural · ${ult}`, `${est === undefined ? "—" : `${numero(est, 1)}% del PIB`}`, "Corregido por el ciclo y el precio del cobre (Banco Central)"),
    tarj(`Ingresos · ${ult}`, `${numero(pct(ult, "ing"), 1)}% del PIB`, bil(porAnio[ult].ing)),
    tarj(`Gasto total · ${ult}`, `${numero(pct(ult, "gas"), 1)}% del PIB`, bil(porAnio[ult].gas)),
    acum === null ? "" : tarj(`Balance acumulado ${Number(ult) + 1}`, bil(acum), `a ${MESES[Number(ultimoMes.slice(5, 7)) - 1]} de ${Number(ult) + 1}; en el mismo período de ${ult}: ${bil(acumPrev)}`),
  ].join("");

  dfcGrafico("dfc-balance").setOption({
    animation: false, grid: { left: 50, right: 20, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: tip((ps) => `<b>${ps[0].axisValue}</b><br>${ps.filter((p) => p.value !== null && p.value !== undefined).map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${numero(p.value, 1)}% del PIB</b>`).join("<br>")}`),
    xAxis: ejeC, yAxis: ejeY((v) => `${numero(v, 0)}%`),
    series: [{ name: "Balance efectivo", type: "bar", itemStyle: { color: (p) => (p.value >= 0 ? "#5fd38d" : "#e5645f") }, data: anios.map((a) => pct(a, "bal")), markLine: { silent: true, symbol: "none", lineStyle: { color: css("--muted"), width: 1 }, label: { show: false }, data: [{ yAxis: 0 }] } },
      { name: "Balance estructural", type: "line", symbol: "circle", symbolSize: 5, lineStyle: { width: 2.4, color: "#e8c15a" }, itemStyle: { color: "#e8c15a" }, data: anios.map((a) => d.estructural[a] ?? null) }],
  }, true);
  const peor = anios.reduce((m, a) => (pct(a, "bal") < pct(m, "bal") ? a : m), anios[0]);
  const r = document.getElementById("dfc-resumen"); r.hidden = false;
  r.textContent = `En ${ult} el Gobierno Central tuvo un déficit efectivo de ${numero(Math.abs(pct(ult, "bal")), 1)}% del PIB (${bil(Math.abs(porAnio[ult].bal))}): ingresó ${numero(pct(ult, "ing"), 1)}% del PIB y gastó ${numero(pct(ult, "gas"), 1)}%. El peor año de los mostrados fue ${peor} (${numero(pct(peor, "bal"), 1)}%), por la pandemia, y el único superávit reciente fue ${anios.filter((a) => pct(a, "bal") > 0 && a > "2015").join(", ") || "ninguno"}.`;

  dfcGrafico("dfc-flujos").setOption({
    animation: false, grid: { left: 50, right: 20, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: tip((ps) => `<b>${ps[0].axisValue}</b><br>${ps.map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${numero(p.value, 1)}% del PIB</b>`).join("<br>")}`),
    xAxis: { ...ejeC, boundaryGap: false }, yAxis: { ...ejeY((v) => `${numero(v, 0)}%`), scale: true },
    series: [{ name: "Ingresos", type: "line", symbol: "none", lineStyle: { width: 2.4, color: "#5fd38d" }, data: anios.map((a) => pct(a, "ing")) },
      { name: "Gasto total", type: "line", symbol: "none", lineStyle: { width: 2.4, color: "#e5645f" }, data: anios.map((a) => pct(a, "gas")) }],
  }, true);

  // acumulado mes a mes: año en curso y anteriores
  const anioCurso = String(Number(ult) + 1), cmp = [anioCurso, ult, String(Number(ult) - 1), String(Number(ult) - 2)].filter((a) => d.meses.some((f) => f.startsWith(a)));
  const acumulado = (a) => { let s = 0; const v = Array(12).fill(null); d.meses.forEach((f, i) => { if (f.startsWith(a)) { s += d.balance[i]; v[Number(f.slice(5, 7)) - 1] = s; } }); return v; };
  const colores = ["#7c8ff0", "#e8c15a", "#5ec4c4", "#8892a6"];
  document.getElementById("dfc-anio-titulo").textContent = `Balance acumulado desde enero: ${anioCurso} contra años anteriores`;
  dfcGrafico("dfc-acum").setOption({
    animation: false, grid: { left: 56, right: 20, top: 34, bottom: 30 },
    legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: tip((ps) => `<b>${ps[0].axisValue}</b><br>${ps.filter((p) => p.value !== null && p.value !== undefined).map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${bil(p.value)}</b>`).join("<br>")}`),
    xAxis: { type: "category", data: MESES, boundaryGap: false, axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted") } },
    yAxis: ejeY((v) => numero(v / 1e6, 0)),
    series: cmp.map((a, i) => ({ name: a, type: "line", symbol: i === 0 ? "circle" : "none", symbolSize: 5, lineStyle: { width: i === 0 ? 3 : 1.8, color: colores[i] }, itemStyle: { color: colores[i] }, data: acumulado(a) })),
  }, true);
  document.getElementById("dfc-nota").textContent = `Fuente: Banco Central de Chile, cuentas del sector público (Gobierno Central total, base devengada, montos en pesos nominales); balance estructural anual del Banco Central. Último dato mensual: ${ultimoMes ? `${MESES[Number(ultimoMes.slice(5, 7)) - 1]} de ${ultimoMes.slice(0, 4)}` : ult}. `
    + "Los porcentajes del PIB usan el PIB nominal de cada año. Solo se muestran años con los 12 meses disponibles. El balance de 2025 coincide con el que informó la Dipres ($9,5 billones de déficit). El gasto total incluye la inversión.";
}

async function activarDeficit(idRender, query) {
  try { if (!dfc.datos) dfc.datos = await pedirJSON("balance.json", estado.meta.generado); }
  catch (e) { const c = document.getElementById("deficit-bloque"); if (c) c.textContent = "No se pudieron cargar los datos del balance fiscal."; return; }
  if (idRender !== estado.renderId || !document.getElementById("dfc-balance")) return;
  dfc.g = {};
  dfcPintar();
}

// ---------- Insumo-producto (MIP) ----------
const MIP_METRICAS = [["mult_x", "Producción", "veces"], ["mult_va", "Valor agregado", "$ por $1 de demanda"], ["mult_rem", "Remuneraciones", "$ por $1 de demanda"], ["mult_imp", "Importaciones", "$ por $1 de demanda"]];
const MIP_FOCOS = [["cobre", "Cobre", "#e8a33a"], ["forestal", "Cadena forestal", "#5fd38d"]];
const MIP_SECTORES_FOCO = { cobre: [15], forestal: [10, 39, 40, 41, 42, 43] };
const MIP_DEMANDAS = [["exportaciones", "Exportaciones"], ["hogares", "Consumo de hogares"], ["gobierno", "Consumo del gobierno"], ["fbcf", "Inversión (FBCF)"], ["otros", "Otros"]];
const mip = { datos: null, k: null, nivel: "111", metrica: "mult_x", foco: "cobre", sector: 15, simAnio: 2023, simDem: "exportaciones", simSector: 15, simPct: -10, L: {}, g: {} };

const mipLeontief = (anio) => {
  if (mip.L[anio]) return mip.L[anio];
  const A = mip.datos.sim[anio].A, n = A.length, M = A.map((fila, i) => [...fila.map((v, j) => (i === j ? 1 : 0) - v), ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {   // Gauss-Jordan
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c]; for (let j = 0; j < 2 * n; j++) M[c][j] /= d;
    for (let r = 0; r < n; r++) if (r !== c && M[r][c] !== 0) { const f = M[r][c]; for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j]; }
  }
  return (mip.L[anio] = M.map((fila) => fila.slice(n)));
};
const mipNombre = (c) => mip.datos.sectores[c - 1].n;
const mipColor = (i) => PRO_COLORES[i % PRO_COLORES.length];

function htmlMip() {
  const btn = (attr, items) => items.map(([id, etq]) => `<button type="button" data-${attr}="${id}">${etq}</button>`).join("");
  return `<div class="comp-controles"><div class="pob-slider"><label for="mip-anio">Año: <b id="mip-anio-txt"></b></label><input type="range" id="mip-anio" aria-label="Año"></div>
      <div class="rangos" id="mip-nivel" role="group" aria-label="Nivel de detalle">${btn("nivel", [["111", "111 actividades"], ["12", "12 sectores"]])}</div></div>
    <div class="rejilla" id="mip-kpis"></div>
  <details class="glosario" open><summary>Qué es una matriz insumo-producto y cómo leerla</summary><dl>
    <div><dt>La matriz</dt><dd>Registra, para cada actividad económica, cuánto compra de cada una de las demás para producir (consumo intermedio) y cuánto vende a los hogares, el gobierno, la inversión y el exterior (demanda final). Lo que sobra después de pagar los insumos es el valor agregado (sueldos y excedentes), que es el PIB.</dd></div>
    <div><dt>Inversa de Leontief y multiplicadores</dt><dd>Si el sector A compra insumos al B, y el B al C, producir una unidad más para el consumidor final genera producción en toda la cadena. La inversa de Leontief suma todas esas vueltas. El <b>multiplicador de producción</b> de un sector es cuánta producción total (en todos los sectores) se genera por cada $1 de demanda final por sus productos; el de <b>valor agregado</b>, cuánto PIB se genera; el de <b>importaciones</b>, cuánto se filtra al exterior.</dd></div>
    <div><dt>Encadenamientos</dt><dd>Hacia atrás: cuánto arrastra un sector a sus proveedores al crecer (se mide con su multiplicador). Hacia adelante: cuánto lo necesitan los demás sectores como insumo. Valores sobre 1 son mayores al promedio de la economía. Un sector con ambos sobre 1 es «clave»: arrastra y es arrastrado.</dd></div>
    <div><dt>Qué no hace el modelo</dt><dd>Es estático: supone que los coeficientes no cambian (cada sector usa siempre la misma receta de insumos), que no hay restricciones de capacidad ni cambios de precios, y que los insumos importados no se sustituyen por nacionales. Sirve para dimensionar efectos, no para pronosticar.</dd></div>
    <div><dt>Datos y cambios de base</dt><dd>El Banco Central publica una matriz por año, pero en tres compilaciones de cuentas nacionales (base 2008 hasta 2012, base 2013 de 2013 a 2017 y base 2018 desde 2018). Al cambiar de base se revisan las cifras y los multiplicadores de 2013 difieren en promedio ~7% entre una y otra (la correlación entre sectores es de 0,77), así que los saltos entre 2012-2013 y 2017-2018 pueden ser en parte cambios metodológicos.</dd></div></dl></details>
  <section class="bloque" id="mip-bloque" aria-label="Insumo-producto">
    <h2 class="subtitulo" style="margin-top:0">Encadenamientos: quién arrastra y quién es arrastrado</h2>
    <p class="bloque-nota" style="margin-top:0">Cada punto es una actividad; el tamaño es su producción. El cobre y la cadena forestal aparecen destacados.</p>
    <div class="grafico-compuesto" id="mip-dispersion" style="height:520px" role="img" aria-label="Encadenamientos hacia atrás y hacia adelante"></div>
    <h2 class="subtitulo" style="margin-top:28px">Multiplicadores por sector</h2>
    <div class="comp-controles"><div class="rangos" id="mip-metrica" role="group" aria-label="Qué multiplicador">${btn("metrica", MIP_METRICAS.map((m) => [m[0], m[1]]))}</div></div>
    <div class="grafico-compuesto" id="mip-ranking" style="height:640px" role="img" aria-label="Multiplicadores por sector"></div>
    <h2 class="subtitulo" style="margin-top:28px">Foco: cobre y cadena forestal</h2>
    <div class="comp-controles"><div class="rangos" id="mip-foco" role="group" aria-label="Foco">${btn("foco", MIP_FOCOS.map((f) => [f[0], f[1]]))}</div></div>
    <p class="callout" id="mip-foco-resumen" hidden></p>
    <div class="grafico-compuesto" id="mip-foco-tiempo" style="height:300px" role="img" aria-label="Valor agregado del país asociado a las exportaciones"></div>
    <div class="grafico-compuesto" id="mip-foco-unidad" style="height:300px;margin-top:14px" role="img" aria-label="De cada peso exportado"></div>
    <div class="grafico-compuesto" id="mip-foco-sectores" style="height:340px;margin-top:14px" role="img" aria-label="Valor agregado por sector asociado a las exportaciones"></div>
    <div class="comp-controles" style="margin-top:14px"><span class="pob-etq">Actividad:</span><div class="rangos" id="mip-sector" role="group" aria-label="Actividad"></div></div>
    <div class="tabla-ancha" id="mip-detalle"></div>
    <h2 class="subtitulo" style="margin-top:28px">Simulador: ¿qué pasa si cambia la demanda?</h2>
    <p class="bloque-nota" style="margin-top:0">Elige qué cambia (por ejemplo, las exportaciones de la minería del cobre) y en cuánto. El modelo calcula el efecto en la producción, el valor agregado, las remuneraciones y las importaciones de toda la economía.</p>
    <div class="comp-controles" id="mip-sim-ctrl">
      <label class="pob-etq">Año de la estructura <select id="mip-sim-anio" class="buscador-chico" style="flex:0 0 auto;max-width:110px">${[2008, 2013, 2018, 2023].map((a) => `<option value="${a}">${a}</option>`).join("")}</select></label>
      <label class="pob-etq">Qué cambia <select id="mip-sim-dem" class="buscador-chico" style="flex:0 0 auto;max-width:210px">${MIP_DEMANDAS.map(([id, e]) => `<option value="${id}">${e}</option>`).join("")}</select></label>
      <label class="pob-etq">Actividad <select id="mip-sim-sector" class="buscador-chico" style="flex:0 1 330px;max-width:330px"></select></label>
    </div>
    <div class="comp-controles"><div class="pob-slider"><label for="mip-sim-pct">Cambio: <b id="mip-sim-pct-txt"></b></label><input type="range" id="mip-sim-pct" min="-50" max="50" step="1" aria-label="Cambio porcentual"></div></div>
    <div class="rejilla" id="mip-sim-kpis"></div>
    <div class="grafico-compuesto" id="mip-sim-sectores" style="height:420px" role="img" aria-label="Sectores más afectados"></div>
    <p class="bloque-nota" id="mip-nota"></p>
  </section>`;
}

function mipGrafico(id) {
  const el = document.getElementById(id);
  if (!mip.g[id]) {
    mip.g[id] = echarts.init(el, null, { renderer: "canvas" });
    const o = new ResizeObserver(() => mip.g[id].resize()); o.observe(el);
    estado.graficos.push({ grafico: mip.g[id], observador: o });
  }
  return mip.g[id];
}

function mipPintar() {
  const d = mip.datos, k = mip.k, A = d.anios, anio = A[k], tip = pobTooltip, n12 = mip.nivel === "12";
  document.getElementById("mip-anio").value = anio;
  document.getElementById("mip-anio-txt").textContent = `${anio} (base ${d.bases[k]})`;
  const marca = (sel, attr, v) => document.querySelectorAll(sel).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset[attr] === v)));
  marca("#mip-nivel button", "nivel", mip.nivel); marca("#mip-metrica button", "metrica", mip.metrica); marca("#mip-foco button", "foco", mip.foco);
  const S = n12 ? d.serie12 : d.serie, nombres = n12 ? d.s12 : d.sectores.map((s) => s.n), sec12 = d.sectores.map((s) => s.s12);
  const focoDe = (i) => (MIP_SECTORES_FOCO.cobre.includes(i + 1) ? "cobre" : MIP_SECTORES_FOCO.forestal.includes(i + 1) ? "forestal" : null);

  // tarjetas del año
  const fc = (f) => d.focos[f].anios[k];
  const tarj = (nombre, v, nota) => `<article class="tarjeta"><div class="indicador">${nombre}</div><div class="valor num">${v}</div><div class="tono">${nota}</div></article>`;
  document.getElementById("mip-kpis").innerHTML = [
    tarj(`Multiplicador de producción: minería del cobre · ${anio}`, numero(d.serie.mult_x[k][14], 2), "Cada $1 de demanda final por cobre genera este monto de producción en toda la economía"),
    tarj("Multiplicador de producción: celulosa", numero(d.serie.mult_x[k][40], 2), "Silvicultura, madera y papel arrastran más"),
    tarj("Valor agregado del país ligado al cobre", `${numero(fc("cobre").pct_va_pais, 1)}%`, `directo e indirecto, por las exportaciones de la minería del cobre (${numero(fc("cobre").pct_exportaciones, 0)}% de las exportaciones)`),
    tarj("Valor agregado del país ligado a la cadena forestal", `${numero(fc("forestal").pct_va_pais, 1)}%`, `por las exportaciones forestales (${numero(fc("forestal").pct_exportaciones, 0)}% de las exportaciones)`),
  ].join("");

  // dispersión de encadenamientos
  const grupos = nombres.map((_, i) => i);
  const punto = (i) => ({ value: [S.bl[k][i], S.fl[k][i]], i, x: S.x[k][i] });
  const grande = Math.max(...S.x[k]);
  const tamano = (x) => Math.max(6, Math.sqrt(x / grande) * (n12 ? 46 : 34));
  const series = n12
    ? [{ name: "Sectores", type: "scatter", data: grupos.map(punto), symbolSize: (v, p) => tamano(p.data.x), itemStyle: { color: "#7c8ff0", opacity: 0.75 }, label: { show: true, formatter: (p) => nombres[p.data.i].split(/[ ,(]/)[0], color: css("--muted"), position: "right", fontSize: 11 }, markLine: { silent: true, symbol: "none", lineStyle: { color: css("--muted"), type: "dashed" }, label: { show: false }, data: [{ xAxis: 1 }, { yAxis: 1 }] } }]
    : [{ name: "Resto", type: "scatter", data: grupos.filter((i) => !focoDe(i)).map(punto), symbolSize: (v, p) => tamano(p.data.x), itemStyle: { color: "#8d9bc4", opacity: 0.55 }, markLine: { silent: true, symbol: "none", lineStyle: { color: css("--muted"), type: "dashed" }, label: { show: false }, data: [{ xAxis: 1 }, { yAxis: 1 }] } },
      ...MIP_FOCOS.map(([f, nm, color]) => ({ name: nm, type: "scatter", data: grupos.filter((i) => focoDe(i) === f).map(punto), symbolSize: (v, p) => tamano(p.data.x) + 4, itemStyle: { color, opacity: 0.95, borderColor: css("--text"), borderWidth: 1.2 },
        label: { show: true, formatter: (p) => nombres[p.data.i].replace(/^Fabricación de /, "").slice(0, 26), color: css("--text"), position: "right", fontSize: 11 } }))];
  mipGrafico("mip-dispersion").setOption({
    animation: false, grid: { left: 56, right: 30, top: 34, bottom: 46 }, legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: { trigger: "item", confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
      formatter: (p) => { const i = p.data.i; return `<b>${esc(nombres[i])}</b><br>Encadenamiento hacia atrás: ${numero(S.bl[k][i], 2)}<br>Hacia adelante: ${numero(S.fl[k][i], 2)}<br>Producción: $${numero(S.x[k][i] / 1e3, 1)} billones<br>Multiplicador de producción: ${numero(S.mult_x[k][i], 2)}`; } },
    xAxis: { type: "value", name: "Encadenamiento hacia atrás (arrastra a sus proveedores)", nameLocation: "middle", nameGap: 28, nameTextStyle: { color: css("--muted") }, scale: true, splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted") } },
    yAxis: { type: "value", name: "Hacia adelante (lo usan otros)", nameTextStyle: { color: css("--muted") }, scale: true, splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted") } },
    series,
  }, true);

  // ranking de multiplicadores
  const m = MIP_METRICAS.find((x) => x[0] === mip.metrica), val = S[mip.metrica][k];
  let orden = grupos.map((i) => ({ i, v: val[i] })).sort((a, b) => b.v - a.v);
  if (!n12) orden = orden.slice(0, 25);
  const ro = [...orden].reverse();
  const nProm = val.reduce((s, v) => s + v, 0) / val.length;
  document.getElementById("mip-ranking").style.height = `${Math.max(340, ro.length * 22 + 50)}px`; mipGrafico("mip-ranking").resize();
  mipGrafico("mip-ranking").setOption({
    animation: false, grid: { left: 250, right: 56, top: 8, bottom: 24 },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
      formatter: (ps) => { const x = ro[ps[0].dataIndex]; return `<b>${esc(nombres[x.i])}</b><br>${m[1]}: ${numero(x.v, 2)} (promedio ${numero(nProm, 2)})`; } },
    xAxis: { type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted") } },
    yAxis: { type: "category", data: ro.map((x) => nombres[x.i]), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: css("--muted"), width: 240, overflow: "truncate" } },
    series: [{ type: "bar", barWidth: "68%", label: { show: true, position: "right", color: css("--muted"), formatter: (p) => numero(p.value, 2) },
      data: ro.map((x) => ({ value: x.v, itemStyle: { color: n12 ? "#7c8ff0" : focoDe(x.i) === "cobre" ? MIP_FOCOS[0][2] : focoDe(x.i) === "forestal" ? MIP_FOCOS[1][2] : "#8d9bc4", opacity: n12 || focoDe(x.i) ? 1 : 0.75 } })) }],
  }, true);

  // foco: cobre o forestal
  const f = mip.foco, fn = MIP_FOCOS.find((x) => x[0] === f), fa = d.focos[f].anios, fk = fa[k];
  const r = document.getElementById("mip-foco-resumen"); r.hidden = false;
  r.textContent = `En ${anio}, las exportaciones de ${f === "cobre" ? "la minería del cobre" : "la cadena forestal (silvicultura, aserrado, madera, celulosa y papel)"} fueron $${numero(fk.exportaciones / 1e3, 1)} billones, el ${numero(fk.pct_exportaciones, 0)}% de las exportaciones del país. `
    + `Directa e indirectamente sostuvieron ${numero(fk.pct_va_pais, 1)}% del valor agregado del país y ${numero(fk.pct_rem_pais, 1)}% de las remuneraciones. De cada $1 exportado, $${numero(fk.va_por_unidad, 2)} quedan como valor agregado nacional ($${numero(fk.va_directo_por_unidad, 2)} en el propio sector y $${numero(fk.va_por_unidad - fk.va_directo_por_unidad, 2)} en sus proveedores) y $${numero(fk.imp_por_unidad, 2)} corresponden a insumos importados. `
    + `Por cada $1 exportado se genera $${numero(fk.arrastre, 2)} de producción en toda la economía.`;
  const ejeA = { type: "category", data: A.map(String), boundaryGap: false, axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted"), hideOverlap: true } };
  const lineaK = { silent: true, symbol: "none", lineStyle: { color: css("--text"), type: "dashed", width: 1.2 }, label: { show: false }, data: [{ xAxis: String(anio) }] };
  const baseMarks = d.bases.map((b, i) => (i > 0 && b !== d.bases[i - 1] ? { xAxis: String(A[i]), lineStyle: { color: css("--muted"), type: "dotted", width: 1 }, label: { show: true, formatter: `base ${b}`, color: css("--muted"), fontSize: 10, position: "insideEndTop" } } : null)).filter(Boolean);
  mipGrafico("mip-foco-tiempo").setOption({
    animation: false, grid: { left: 46, right: 20, top: 34, bottom: 30 }, legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: tip((ps) => `<b>${ps[0].axisValue}</b><br>${ps.map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${numero(p.value, 1)}% del valor agregado</b>`).join("<br>")}`),
    xAxis: ejeA, yAxis: { type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => `${numero(v, 0)}%` } },
    series: MIP_FOCOS.map(([ff, nm, color], i) => ({ name: `Exportaciones de ${nm.toLowerCase()}`, type: "line", symbol: "circle", symbolSize: 4, lineStyle: { width: 2.4, color }, itemStyle: { color }, data: d.focos[ff].anios.map((x) => x.pct_va_pais), ...(i === 0 ? { markLine: { silent: true, symbol: "none", label: { show: true }, data: [{ xAxis: String(anio), lineStyle: { color: css("--text"), type: "dashed" }, label: { show: false } }, ...baseMarks] } } : {}) })),
  }, true);
  mipGrafico("mip-foco-unidad").setOption({
    animation: false, grid: { left: 46, right: 20, top: 34, bottom: 30 }, legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: tip((ps) => `<b>${ps[0].axisValue}</b> · de cada $1 exportado (${fn[1]})<br>${[...ps].reverse().map((p) => `${p.marker} ${esc(p.seriesName)}: <b>$${numero(p.value, 2)}</b>`).join("<br>")}`),
    xAxis: { ...ejeA, boundaryGap: true }, yAxis: { type: "value", max: 1, splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => `$${numero(v, 1)}` } },
    series: [{ name: "Valor agregado en el propio sector", type: "bar", stack: "t", itemStyle: { color: fn[2] }, data: fa.map((x) => x.va_directo_por_unidad), markLine: lineaK },
      { name: "Valor agregado en sus proveedores", type: "bar", stack: "t", itemStyle: { color: "#7c8ff0" }, data: fa.map((x) => x.va_por_unidad - x.va_directo_por_unidad) },
      { name: "Insumos importados", type: "bar", stack: "t", itemStyle: { color: "#8892a6" }, data: fa.map((x) => x.imp_por_unidad) }],
  }, true);
  const v12 = fk.va_por_sector12, o12 = v12.map((v, i) => ({ i, v })).sort((a, b) => b.v - a.v), ro12 = [...o12].reverse();
  mipGrafico("mip-foco-sectores").setOption({
    animation: false, grid: { left: 230, right: 60, top: 26, bottom: 24 }, title: { text: `Quién se beneficia: valor agregado generado por las exportaciones (${anio})`, textStyle: { color: css("--muted"), fontSize: 12, fontWeight: 500 }, left: 0 },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
      formatter: (ps) => { const x = ro12[ps[0].dataIndex]; return `<b>${esc(d.s12[x.i])}</b><br>$${numero(x.v / 1e3, 2)} billones (${numero((x.v / fk.va_total) * 100, 0)}% del total)`; } },
    xAxis: { type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => numero(v / 1e3, 0) } },
    yAxis: { type: "category", data: ro12.map((x) => d.s12[x.i]), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: css("--muted"), width: 220, overflow: "truncate" } },
    series: [{ type: "bar", barWidth: "66%", itemStyle: { color: fn[2] }, label: { show: true, position: "right", color: css("--muted"), formatter: (p) => `${numero((p.value / fk.va_total) * 100, 0)}%` }, data: ro12.map((x) => x.v) }],
  }, true);

  // proveedores y clientes de la actividad elegida
  const secs = MIP_SECTORES_FOCO[f];
  if (!secs.includes(mip.sector)) mip.sector = secs[0];
  document.getElementById("mip-sector").innerHTML = secs.map((c) => `<button type="button" data-sector="${c}" aria-pressed="${c === mip.sector}">${esc(mipNombre(c).replace(/^Fabricación de /, ""))}</button>`).join("");
  const det = d.detalle[String(mip.sector)] || {}, ys = Object.keys(det).sort();
  const lista = (arr, fmt) => arr.map(([c, v]) => `<li>${esc(mipNombre(c))} <b>${fmt(v)}</b></li>`).join("");
  document.getElementById("mip-detalle").innerHTML = `<h3 class="subtitulo" style="font-size:1.05rem;margin:6px 0 8px">${esc(mipNombre(mip.sector))}: de quién compra y a quién vende</h3>
    <div class="mip-cols">${ys.map((y) => `<div class="mip-col"><b>${y}</b>
      <div class="mip-tit">Compra más a (por cada $1 que produce)</div><ul>${lista(det[y].compra, (v) => `$${numero(v, 3)}`)}</ul>
      <div class="mip-tit">Le vende más a (% de su producción)</div><ul>${lista(det[y].vende, (v) => `${numero(v * 100, 1)}%`)}</ul></div>`).join("")}</div>`;

  mipSimular();
  document.getElementById("mip-nota").textContent = `Fuente: Banco Central de Chile, matrices insumo-producto anuales 2008-2023 (producción nacional a precio básico, 111 actividades; los 12 sectores son agrupaciones propias de las 111 para que sean comparables entre años), cálculo propio. Montos en miles de millones de pesos corrientes de cada año. `
    + `Las bases de 2008, 2013 y 2018 son distintas compilaciones de las cuentas nacionales; en 2013, año en que hay dos versiones, los multiplicadores de producción difieren en promedio ${numero(d.quiebre_base.mult_x_dif_prom_rel * 100, 0)}% entre ellas (correlación de ${numero(d.quiebre_base.correlacion_mult_x, 2)} entre sectores). `
    + "El «valor agregado ligado a las exportaciones» suma el generado en el propio sector exportador y en sus proveedores nacionales, directos e indirectos, y no incluye el efecto de gasto que generan esos ingresos (consumo e inversión inducidos).";
}

function mipSimular() {
  const d = mip.datos, s = d.sim[mip.simAnio], L = mipLeontief(String(mip.simAnio)), j = mip.simSector - 1, pct = mip.simPct / 100;
  document.getElementById("mip-sim-pct-txt").textContent = `${mip.simPct > 0 ? "+" : ""}${mip.simPct}%`;
  document.getElementById("mip-sim-pct").value = mip.simPct;
  const base = s.fd[mip.simDem][j], dfd = base * pct;
  const dx = L.map((fila) => fila[j] * dfd), dva = dx.map((v, i) => v * s.v[i]), drem = dx.map((v, i) => v * s.r[i]), dimp = dx.map((v, i) => v * s.m[i]);
  const suma = (a) => a.reduce((t, v) => t + v, 0), xTot = suma(s.x), vaTot = suma(s.x.map((x, i) => x * s.v[i])), remTot = suma(s.x.map((x, i) => x * s.r[i]));
  const bil = (v) => `${v < 0 ? "−" : v > 0 ? "+" : ""}$${numero(Math.abs(v) / 1e3, 2)} billones`;
  const tarj = (nombre, v, nota) => `<article class="tarjeta"><div class="indicador">${nombre}</div><div class="valor num">${v}</div><div class="tono">${nota}</div></article>`;
  document.getElementById("mip-sim-kpis").innerHTML = [
    tarj("Cambio inicial de la demanda", bil(dfd), `${MIP_DEMANDAS.find((x) => x[0] === mip.simDem)[1].toLowerCase()} de ${mipNombre(mip.simSector).toLowerCase()} (${mip.simAnio}: $${numero(base / 1e3, 2)} billones)`),
    tarj("Producción total", bil(suma(dx)), `${numero((suma(dx) / xTot) * 100, 2)}% de la producción del país; multiplicador ${numero(dfd ? suma(dx) / dfd : 0, 2)}`),
    tarj("Valor agregado (PIB)", bil(suma(dva)), `${numero((suma(dva) / vaTot) * 100, 2)}% del valor agregado total`),
    tarj("Remuneraciones", bil(suma(drem)), `${numero((suma(drem) / remTot) * 100, 2)}% del total de remuneraciones`),
    tarj("Importaciones de insumos", bil(suma(dimp)), "Se filtran al exterior"),
  ].join("");
  const o = dva.map((v, i) => ({ i, v })).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 14), ro = [...o].reverse();
  mipGrafico("mip-sim-sectores").setOption({
    animation: false, grid: { left: 250, right: 70, top: 26, bottom: 24 }, title: { text: "Sectores más afectados (cambio en el valor agregado, billones de pesos)", textStyle: { color: css("--muted"), fontSize: 12, fontWeight: 500 }, left: 0 },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, backgroundColor: css("--card-2"), borderColor: css("--border-fuerte"), textStyle: { color: css("--text"), fontSize: 13 },
      formatter: (ps) => { const x = ro[ps[0].dataIndex]; return `<b>${esc(mipNombre(x.i + 1))}</b><br>Producción ${bil(dx[x.i])}<br>Valor agregado ${bil(x.v)}`; } },
    xAxis: { type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => numero(v / 1e3, 1) } },
    yAxis: { type: "category", data: ro.map((x) => mipNombre(x.i + 1)), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: css("--muted"), width: 240, overflow: "truncate" } },
    series: [{ type: "bar", barWidth: "66%", label: { show: true, position: "right", color: css("--muted"), formatter: (p) => numero(p.value / 1e3, 2) }, data: ro.map((x) => ({ value: x.v, itemStyle: { color: x.i === j ? css("--accent") : x.v >= 0 ? "#5fd38d" : "#e5645f" } })) }],
  }, true);
}

async function activarMip(idRender, query) {
  try { if (!mip.datos) mip.datos = await pedirJSON("mip.json", estado.meta.generado); }
  catch (e) { const c = document.getElementById("mip-bloque"); if (c) c.textContent = "No se pudieron cargar los datos de insumo-producto."; return; }
  if (idRender !== estado.renderId || !document.getElementById("mip-dispersion")) return;
  mip.g = {};
  const d = mip.datos, rango = document.getElementById("mip-anio");
  rango.min = d.anios[0]; rango.max = d.anios[d.anios.length - 1]; rango.step = 1;
  if (mip.k === null) mip.k = d.anios.length - 1;
  const sel = document.getElementById("mip-sim-sector");
  sel.innerHTML = d.sectores.map((s) => `<option value="${s.c}">${s.c}. ${esc(s.n)}</option>`).join(""); sel.value = String(mip.simSector);
  document.getElementById("mip-sim-anio").value = String(mip.simAnio); document.getElementById("mip-sim-dem").value = mip.simDem;
  rango.addEventListener("input", () => { mip.k = d.anios.indexOf(Number(rango.value)); mipPintar(); });
  document.getElementById("mip-sim-pct").addEventListener("input", (ev) => { mip.simPct = Number(ev.target.value); mipSimular(); });
  document.getElementById("mip-sim-anio").addEventListener("change", (ev) => { mip.simAnio = Number(ev.target.value); mipSimular(); });
  document.getElementById("mip-sim-dem").addEventListener("change", (ev) => { mip.simDem = ev.target.value; mipSimular(); });
  sel.addEventListener("change", (ev) => { mip.simSector = Number(ev.target.value); mipSimular(); });
  document.getElementById("contenido").addEventListener("click", (ev) => {
    if (!document.getElementById("mip-dispersion")) return;
    const nv = ev.target.closest("#mip-nivel [data-nivel]"), me = ev.target.closest("#mip-metrica [data-metrica]"), fo = ev.target.closest("#mip-foco [data-foco]"), se = ev.target.closest("#mip-sector [data-sector]");
    if (nv) mip.nivel = nv.dataset.nivel; else if (me) mip.metrica = me.dataset.metrica; else if (fo) mip.foco = fo.dataset.foco; else if (se) mip.sector = Number(se.dataset.sector); else return;
    mipPintar();
  });
  mipPintar();
}

// ---------- Nowcast de inversión ----------
const NWC_OBJ = [["f", "FBCF total"], ["fm", "Maquinaria y equipos"], ["fc", "Construcción y obras"]];
const nwc = { datos: null, obj: "f", g: {} };
const nwcTrim = (iso) => { const [y, m] = iso.split("-").map(Number); return `${Math.ceil(m / 3)}T ${y}`; };
const nwcPct = (v, dec = 1) => (v === null || v === undefined ? "—" : `${v < 0 ? "−" : v > 0 ? "+" : ""}${numero(Math.abs(v), dec)}%`);

function htmlNowcast() {
  const btn = (attr, items) => items.map(([id, etq]) => `<button type="button" data-${attr}="${id}">${etq}</button>`).join("");
  return `<div class="rejilla" id="nwc-kpis"></div>
    <p class="callout" id="nwc-resumen" hidden></p>
  <section class="bloque" id="nowcast-bloque" aria-label="Nowcast de inversión">
    <h2 class="subtitulo" style="margin-top:0">La inversión: lo publicado y la estimación del trimestre en curso</h2>
    <div class="comp-controles"><div class="rangos" id="nwc-obj" role="group" aria-label="Componente">${btn("obj", NWC_OBJ)}</div></div>
    <div class="grafico-compuesto" id="nwc-historia" style="height:340px" role="img" aria-label="Variación anual de la FBCF y estimación del trimestre en curso"></div>
    <h2 class="subtitulo" style="margin-top:28px">El indicador adelantado: importaciones de bienes de capital</h2>
    <div class="grafico-compuesto" id="nwc-importaciones" style="height:300px" role="img" aria-label="Importaciones de bienes de capital"></div>
    <h2 class="subtitulo" style="margin-top:28px">Cómo cerraría el año, frente al consenso</h2>
    <div class="grafico-compuesto" id="nwc-cierre" style="height:320px" role="img" aria-label="Crecimiento anual de la FBCF y estimación del cierre"></div>
    <h2 class="subtitulo" style="margin-top:28px">Lo que viene: el catastro de proyectos de la CBC</h2>
    <p class="callout" id="nwc-cbc-resumen" hidden></p>
    <div class="grafico-compuesto" id="nwc-cbc-sectores" style="height:340px" role="img" aria-label="Inversión estimada del catastro de la CBC por sector y año"></div>
    <div class="grafico-compuesto" id="nwc-cbc-crec" style="height:300px" role="img" aria-label="Crecimiento anual del catastro de la CBC y de la inversión publicada"></div>
    <h3 class="subtitulo" style="margin-top:22px">Cómo ha cambiado la proyección de cada año</h3>
    <div class="grafico-compuesto" id="nwc-cbc-cortes" style="height:300px" role="img" aria-label="Inversión proyectada por la CBC para cada año, según el corte del catastro"></div>
    <p class="bloque-nota" id="nwc-cbc-cortes-nota"></p>
    <p class="bloque-nota" id="nwc-cbc-nota"></p>
    <h2 class="subtitulo" style="margin-top:28px">Cuánto se ha equivocado el método (backtest)</h2>
    <p class="bloque-nota" style="margin-top:0">Error típico (RMSE, en puntos porcentuales de la variación anual) que habría tenido cada método estimando en tiempo real entre 2013 y hoy, sin los trimestres de la pandemia, según cuántos meses de importaciones del trimestre se conocían. «Ingenuo» es repetir la variación del trimestre anterior.</p>
    <div class="tabla-ancha" id="nwc-backtest"></div>
    <details class="glosario"><summary>Cómo se calcula y qué limitaciones tiene</summary><dl>
      <div><dt>Qué es un nowcast</dt><dd>Es la estimación del presente: el Banco Central publica la inversión del trimestre unas 7 semanas después de que termina, pero las importaciones de bienes de capital se conocen a las pocas semanas. Como la inversión en maquinaria y equipos se mueve casi igual que esas importaciones, se usan para estimar el trimestre antes de que salga el dato oficial.</dd></div>
      <div><dt>Los tres modelos</dt><dd><b>Maquinaria y equipos:</b> variación anual de las importaciones de capital de los meses conocidos del trimestre (correlación de 0,95 con la inversión en maquinaria). <b>FBCF total:</b> importaciones más la variación del trimestre anterior. <b>Construcción y obras:</b> repite el trimestre anterior, porque las importaciones no la explican y nada de lo que usamos hasta ahora le gana a esa regla. El catastro de proyectos de la CBC se muestra aparte, como contraste para los próximos años. Faltan los despachos de cemento y los permisos de edificación.</dd></div>
      <div><dt>La banda</dt><dd>Es de 80%: la estimación ± 1,28 veces el error típico del backtest para esa cantidad de meses conocidos. Con un solo mes de importaciones la banda es ancha; se angosta cuando se conocen dos o tres meses. Es una banda histórica, no una garantía: si cambia la relación entre importaciones e inversión, el error puede ser mayor.</dd></div>
      <div><dt>Un mes es ruidoso</dt><dd>Las importaciones de un mes pueden saltar por pedidos grandes o por la base de comparación (por ejemplo, octubre de 2025 fue inusualmente alto). Por eso el modelo con un solo mes también mira la variación del trimestre anterior y no confía ciegamente en el último dato.</dd></div>
      <div><dt>Cierre del año</dt><dd>Suma los trimestres ya publicados de este año con la estimación del trimestre en curso y la compara con el año anterior. Como la serie es encadenada, la suma de trimestres es una aproximación del dato anual oficial.</dd></div>
      <div><dt>Consenso (EEE)</dt><dd>Mediana de las expectativas de crecimiento de la inversión que recoge la Encuesta de Expectativas Económicas del Banco Central. Puede incorporar información que este modelo no tiene (proyectos, entrevistas) o puede estar desactualizada respecto de datos recientes: la comparación sirve para ver dónde estamos más pesimistas u optimistas que el mercado, no para decir quién tiene la razón.</dd></div></dl></details>
    <p class="bloque-nota" id="nwc-nota"></p>
  </section>`;
}

function nwcGrafico(id) {
  const el = document.getElementById(id);
  if (!nwc.g[id]) {
    nwc.g[id] = echarts.init(el, null, { renderer: "canvas" });
    const o = new ResizeObserver(() => nwc.g[id].resize()); o.observe(el);
    estado.graficos.push({ grafico: nwc.g[id], observador: o });
  }
  return nwc.g[id];
}

function nwcPintar() {
  const d = nwc.datos, n = d.nowcast, tip = pobTooltip, obj = nwc.obj, o = n.objetivos[obj], H = d.historia[obj], anio = d.cierre_anio.anio;
  document.querySelectorAll("#nwc-obj button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.obj === obj)));
  const ejeY = { type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => `${numero(v, 0)}%` } };
  const ultimoPub = H[H.length - 1], cf = d.cierre_anio.f, ce = d.consenso_eee || {};

  // tarjetas (siempre sobre el total, salvo la del componente elegido)
  const tarj = (nombre, v, nota) => `<article class="tarjeta"><div class="indicador">${nombre}</div><div class="valor num">${v}</div><div class="tono">${nota}</div></article>`;
  const f = n.objetivos.f, Hf = d.historia.f, mesesTxt = n.meses_conocidos === 0 ? "sin importaciones del trimestre aún" : `${n.meses_conocidos} de 3 meses de importaciones`;
  document.getElementById("nwc-kpis").innerHTML = [
    tarj(`Último dato publicado · ${nwcTrim(Hf[Hf.length - 1][0])}`, nwcPct(Hf[Hf.length - 1][1]), "Variación anual de la FBCF real (Banco Central)"),
    tarj(`Estimación ${nwcTrim(n.trimestre)}`, nwcPct(f.central), `banda 80%: ${nwcPct(f.p10)} a ${nwcPct(f.p90)} · ${mesesTxt}`),
    tarj(`Cierre de ${anio} (estimado)`, cf ? nwcPct(cf.central) : "—", cf ? `banda 80%: ${nwcPct(cf.p10)} a ${nwcPct(cf.p90)}` : ""),
    ce[String(anio)] ? tarj(`Consenso (EEE) para ${anio}`, nwcPct(ce[String(anio)].valor), `${cf ? `${numero(Math.abs(cf.central - ce[String(anio)].valor), 1)} pp ${cf.central < ce[String(anio)].valor ? "bajo" : "sobre"} el consenso` : ""} · encuesta de ${MESES[Number(ce[String(anio)].mes.slice(5, 7)) - 1]} ${ce[String(anio)].mes.slice(0, 4)}`) : "",
    ce[String(anio + 1)] ? tarj(`Consenso (EEE) para ${anio + 1}`, nwcPct(ce[String(anio + 1)].valor), "Estimación propia con el catastro de la CBC: ver más abajo") : "",
  ].join("");
  const r = document.getElementById("nwc-resumen"); r.hidden = false;
  const brecha = cf && ce[String(anio)] ? cf.central - ce[String(anio)].valor : null;
  r.textContent = `Con ${mesesTxt} del ${nwcTrim(n.trimestre)}, la inversión estaría variando ${nwcPct(f.central)} anual (entre ${nwcPct(f.p10)} y ${nwcPct(f.p90)} con 80% de confianza), por una maquinaria y equipos de ${nwcPct(n.objetivos.fm.central)} y una construcción de ${nwcPct(n.objetivos.fc.central)} (esta última repite el trimestre anterior). `
    + (cf ? `Con eso, el año ${anio} cerraría en ${nwcPct(cf.central)}` : "") + (brecha !== null ? `, ${numero(Math.abs(brecha), 1)} pp ${brecha < 0 ? "por debajo" : "por encima"} del consenso de analistas (${nwcPct(ce[String(anio)].valor)}). ${brecha < -1 ? "Para que el año cerrara como espera el consenso, el último trimestre tendría que crecer bastante más de lo que sugieren las importaciones." : ""}` : ".");

  // historia + nowcast del trimestre en curso
  const cats = [...H.map((x) => nwcTrim(x[0])), nwcTrim(n.trimestre)];
  const datosH = [...H.map((x) => x[1]), null], estim = [...H.map(() => null), o.central];
  nwcGrafico("nwc-historia").setOption({
    animation: false, grid: { left: 50, right: 20, top: 34, bottom: 34 }, legend: { top: 0, textStyle: { color: css("--muted") }, data: ["Variación anual publicada", "Estimación (nowcast)"] },
    tooltip: tip((ps) => { const p = ps.find((x) => x.value !== null && x.value !== undefined && x.seriesName !== "Banda 80%"); return `<b>${ps[0].axisValue}</b><br>${p ? `${p.marker} ${esc(p.seriesName)}: <b>${nwcPct(p.value)}</b>` : ""}${ps[0].axisValue === nwcTrim(n.trimestre) ? `<br>Banda 80%: ${nwcPct(o.p10)} a ${nwcPct(o.p90)}` : ""}`; }),
    xAxis: { type: "category", data: cats, axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted"), hideOverlap: true } }, yAxis: ejeY,
    series: [{ name: "Variación anual publicada", type: "bar", itemStyle: { color: "#7c8ff0" }, data: datosH, markLine: { silent: true, symbol: "none", lineStyle: { color: css("--muted"), width: 1 }, label: { show: false }, data: [{ yAxis: 0 }] } },
      { name: "Estimación (nowcast)", type: "bar", itemStyle: { color: "#e8a33a" }, data: estim },
      { name: "Banda 80%", type: "custom", z: 10, data: [[cats.length - 1, o.p10, o.p90]], tooltip: { show: false }, silent: true,
        renderItem: (params, api) => { const a = api.coord([api.value(0), api.value(1)]), b = api.coord([api.value(0), api.value(2)]); return { type: "group", children: [
          { type: "line", shape: { x1: a[0], y1: a[1], x2: b[0], y2: b[1] }, style: { stroke: css("--text"), lineWidth: 1.6 } },
          { type: "line", shape: { x1: a[0] - 6, y1: a[1], x2: a[0] + 6, y2: a[1] }, style: { stroke: css("--text"), lineWidth: 1.6 } },
          { type: "line", shape: { x1: b[0] - 6, y1: b[1], x2: b[0] + 6, y2: b[1] }, style: { stroke: css("--text"), lineWidth: 1.6 } }] }; } }],
  }, true);

  // importaciones mensuales de capital
  const M = d.importaciones_mensuales, catsM = M.map((x) => x[0].slice(0, 7));
  nwcGrafico("nwc-importaciones").setOption({
    animation: false, grid: { left: 56, right: 50, top: 34, bottom: 34 }, legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: tip((ps) => `<b>${MESES[Number(ps[0].axisValue.slice(5, 7)) - 1]} ${ps[0].axisValue.slice(0, 4)}</b><br>${ps.map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${p.seriesName.startsWith("Var") ? nwcPct(p.value) : `US$${numero(p.value, 0)} millones`}</b>`).join("<br>")}`),
    xAxis: { type: "category", data: catsM, axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted"), hideOverlap: true, formatter: (v) => v.slice(0, 4) } },
    yAxis: [{ type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => numero(v, 0) } }, { ...ejeY, splitLine: { show: false } }],
    series: [{ name: "Importaciones de capital (US$ millones)", type: "bar", itemStyle: { color: "#5ec4c4", opacity: 0.75 }, data: M.map((x) => x[1]) },
      { name: "Variación anual (%)", type: "line", yAxisIndex: 1, symbol: "none", lineStyle: { width: 1.8, color: "#e8a33a" }, data: M.map((x) => x[2]) }],
  }, true);

  // cierre anual: historia desde niveles + estimación + consenso
  const niv = d.niveles.f, porAnio = {};
  niv.forEach(([f2, v]) => { const a = f2.slice(0, 4); (porAnio[a] ||= []).push(v); });
  const anios = Object.keys(porAnio).filter((a) => porAnio[a].length === 4).sort(), crec = {};
  anios.forEach((a, i) => { if (i > 0 && porAnio[anios[i - 1]]) crec[a] = (porAnio[a].reduce((s, v) => s + v, 0) / porAnio[anios[i - 1]].reduce((s, v) => s + v, 0) - 1) * 100; });
  const aniosCh = [...Object.keys(crec), String(anio), ...(ce[String(anio + 1)] ? [String(anio + 1)] : [])];
  nwcGrafico("nwc-cierre").setOption({
    animation: false, grid: { left: 50, right: 20, top: 34, bottom: 30 }, legend: { top: 0, textStyle: { color: css("--muted") }, data: ["Publicado", "Estimación propia", "Consenso (EEE)"] },
    tooltip: tip((ps) => `<b>${ps[0].axisValue}</b><br>${ps.filter((p) => p.value !== null && p.value !== undefined && p.seriesName !== "Banda 80%").map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${nwcPct(p.value)}</b>`).join("<br>")}${ps[0].axisValue === String(anio) && cf ? `<br>Banda 80%: ${nwcPct(cf.p10)} a ${nwcPct(cf.p90)}` : ""}`),
    xAxis: { type: "category", data: aniosCh, axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted") } }, yAxis: ejeY,
    series: [{ name: "Publicado", type: "bar", itemStyle: { color: "#7c8ff0" }, data: aniosCh.map((a) => (a === String(anio) || a === String(anio + 1) ? null : crec[a])), markLine: { silent: true, symbol: "none", lineStyle: { color: css("--muted"), width: 1 }, label: { show: false }, data: [{ yAxis: 0 }] } },
      { name: "Estimación propia", type: "bar", itemStyle: { color: "#e8a33a" }, data: aniosCh.map((a) => (a === String(anio) && cf ? cf.central : null)) },
      { name: "Consenso (EEE)", type: "scatter", symbol: "diamond", symbolSize: 14, itemStyle: { color: "#5fd38d", borderColor: css("--text"), borderWidth: 1 }, z: 11, data: aniosCh.map((a) => (ce[a] ? ce[a].valor : null)) },
      { name: "Banda 80%", type: "custom", z: 10, silent: true, tooltip: { show: false }, data: cf ? [[aniosCh.indexOf(String(anio)), cf.p10, cf.p90]] : [],
        renderItem: (params, api) => { const a = api.coord([api.value(0), api.value(1)]), b = api.coord([api.value(0), api.value(2)]); return { type: "group", children: [
          { type: "line", shape: { x1: a[0], y1: a[1], x2: b[0], y2: b[1] }, style: { stroke: css("--text"), lineWidth: 1.6 } },
          { type: "line", shape: { x1: a[0] - 6, y1: a[1], x2: a[0] + 6, y2: a[1] }, style: { stroke: css("--text"), lineWidth: 1.6 } },
          { type: "line", shape: { x1: b[0] - 6, y1: b[1], x2: b[0] + 6, y2: b[1] }, style: { stroke: css("--text"), lineWidth: 1.6 } }] }; } }],
  }, true);

  // backtest
  const tb = d.backtest.tabla, fila = (k2) => `<tr><td>${NWC_OBJ.find((x) => x[0] === k2)[1]}</td>${[0, 1, 2, 3].map((m) => { const r2 = tb[k2][String(m)]; return `<td class="num">${numero(r2.rmse, 1)} <span style="color:var(--muted)">(${numero(r2.rmse_ingenuo, 1)})</span></td>`; }).join("")}<td>${{ f: "importaciones + trimestre anterior", fm: "importaciones", fc: "repetir el trimestre anterior" }[k2]}</td></tr>`;
  document.getElementById("nwc-backtest").innerHTML = `<table class="tabla-datos izq"><caption class="solo-lectores">Error del método por componente y meses conocidos</caption>
    <thead><tr><th scope="col">Componente</th><th scope="col">0 meses</th><th scope="col">1 mes</th><th scope="col">2 meses</th><th scope="col">3 meses</th><th scope="col">Modelo</th></tr></thead><tbody>${["fm", "f", "fc"].map(fila).join("")}</tbody></table>
    <p class="bloque-nota">Error del método (entre paréntesis, el de repetir el trimestre anterior), en puntos porcentuales, ${tb.f["1"].n} trimestres evaluados. La construcción no mejora con las importaciones: por eso usa la regla simple.</p>`;
  document.getElementById("nwc-nota").textContent = `Fuente: Banco Central de Chile (FBCF real trimestral de las cuentas nacionales, importaciones mensuales de bienes de capital en US$ CIF y Encuesta de Expectativas Económicas); cálculo propio, actualizado ${d.descargado}. Último mes de importaciones: ${MESES[Number(d.ultimo_mes_importaciones.slice(5, 7)) - 1]} ${d.ultimo_mes_importaciones.slice(0, 4)}. `
    + "Es una estimación estadística, no un pronóstico oficial ni una recomendación de inversión. El bloque del catastro usa datos de la Corporación de Bienes de Capital (CBC).";
  nwcPintarCbc(tip, ejeY);
}

const NWC_COLORES_SECTOR = { "Energía": "#e8a33a", "Minería": "#7c8ff0", "Obras Públicas": "#5ec4c4", "Inmobiliario": "#d96a8a", "Industrias": "#9a7fd1", "Tecnología": "#5fd38d", "Puertos": "#a0a7b4" };

function nwcPintarCbc(tip, ejeY) {
  const e = nwc.estim, cont = document.getElementById("nwc-cbc-sectores");
  if (!e || !e.cbc || !cont) { if (cont) cont.textContent = "El catastro de la CBC no está disponible por ahora."; return; }
  const c = e.cbc, sect = c.sectores_por_anio, anios = Object.keys(sect).sort(), ult = Number(c.corte.slice(0, 4));
  const nombres = Object.keys(sect[anios[anios.length - 1]]).sort((a, b) => sect[anios[anios.length - 1]][b] - sect[anios[anios.length - 1]][a]);
  nwcGrafico("nwc-cbc-sectores").setOption({
    animation: false, grid: { left: 56, right: 20, top: 68, bottom: 30 }, legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: tip((ps) => { const t = ps.reduce((s2, p) => s2 + (p.value || 0), 0); return `<b>${ps[0].axisValue}${Number(ps[0].axisValue) >= ult ? " (proyección de la CBC)" : ""}</b><br>${ps.map((p) => `${p.marker} ${esc(p.seriesName)}: <b>US$${numero(p.value, 0)} mill.</b>`).join("<br>")}<br>Total: <b>US$${numero(t, 0)} mill.</b>`; }),
    xAxis: { type: "category", data: anios, axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted") } },
    yAxis: { type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => numero(v / 1000, 0) + " mil" } },
    series: nombres.map((n) => ({ name: n, type: "bar", stack: "t", itemStyle: { color: NWC_COLORES_SECTOR[n] || "#888" }, data: anios.map((a) => (sect[a][n] === undefined ? null : sect[a][n])) })),
  }, true);
  const aniosAll = [...new Set([...Object.keys(c.g_cbc), ...Object.keys(c.g_fbcf)])].sort();
  nwcGrafico("nwc-cbc-crec").setOption({
    animation: false, grid: { left: 50, right: 20, top: 34, bottom: 30 }, legend: { top: 0, textStyle: { color: css("--muted") } },
    tooltip: tip((ps) => `<b>${ps[0].axisValue}</b><br>${ps.filter((p) => p.value !== null && p.value !== undefined).map((p) => `${p.marker} ${esc(p.seriesName)}: <b>${nwcPct(p.value)}</b>`).join("<br>")}`),
    xAxis: { type: "category", data: aniosAll, axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted") } }, yAxis: ejeY,
    series: [{ name: "Catastro de la CBC (inversión estimada)", type: "bar", itemStyle: { color: "#e8a33a" }, data: aniosAll.map((a) => (c.g_cbc[a] === undefined ? null : c.g_cbc[a])), markLine: { silent: true, symbol: "none", lineStyle: { color: css("--muted"), width: 1 }, label: { show: false }, data: [{ yAxis: 0 }] } },
      { name: "Inversión publicada (FBCF)", type: "bar", itemStyle: { color: "#7c8ff0" }, data: aniosAll.map((a) => (c.g_fbcf[a] === undefined ? null : c.g_fbcf[a])) }],
  }, true);
  const cortes = c.cortes_por_anio || [];
  if (cortes.length) {
    const cols = { "2026": "#e8a33a", "2027": "#7c8ff0", "2028": "#5ec4c4", "2029": "#d96a8a" };
    nwcGrafico("nwc-cbc-cortes").setOption({
      animation: false, grid: { left: 56, right: 20, top: 34, bottom: 30 }, legend: { top: 0, textStyle: { color: css("--muted") } },
      tooltip: tip((ps) => `<b>Catastro al ${esc(ps[0].axisValue)}</b><br>${ps.filter((p) => p.value !== null && p.value !== undefined).map((p) => `${p.marker} ${esc(p.seriesName)}: <b>US$${numero(p.value, 0)} mill.</b>`).join("<br>")}`),
      xAxis: { type: "category", data: cortes.map((x) => x.etiqueta), axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--muted") } },
      yAxis: { type: "value", splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => numero(v / 1000, 0) + " mil" } },
      series: Object.keys(cols).map((a) => ({ name: `Año ${a}`, type: "line", symbolSize: 7, lineStyle: { width: 2.2, color: cols[a] }, itemStyle: { color: cols[a] }, connectNulls: true, data: cortes.map((x) => (x.total[a] === undefined ? null : x.total[a])) })),
    }, true);
    document.getElementById("nwc-cbc-cortes-nota").textContent = "Cada línea es un año y cada punto lo que el catastro decía de ese año en un corte distinto. Los años lejanos se han revisado muy al alza a medida que entran proyectos nuevos al catastro (2027 pasó de unos US$17 mil a US$24,5 mil millones en tres cortes), mientras el año en curso se mantiene cerca de US$25 mil millones. Por eso la cifra de un año lejano suele estar subestimada y la de 2027 podría seguir moviéndose. Los cortes 4T 2025 y 1T 2026 son aproximados (se derivan de los aumentos que informó la CBC, redondeados); no hay catastros anteriores con cifras por año.";
  }
  const r = document.getElementById("nwc-cbc-resumen"); r.hidden = false;
  const sig = c.anio_sig, ps = c.pred_sig, v = (x) => nwcPct(x);
  r.textContent = `El catastro de la CBC prevé que la inversión de grandes proyectos ${c.g_cbc[String(ult)] < 0 ? "baje" : "suba"} ${numero(Math.abs(c.g_cbc[String(ult)]), 1)}% en ${ult} y ${c.g_cbc[String(sig)] < 0 ? "baje" : "suba"} ${numero(Math.abs(c.g_cbc[String(sig)]), 1)}% en ${sig}. Históricamente, ese ritmo se ha asociado a una inversión total (FBCF) que crece entre ${v(Math.min(ps.todos, ps.sin_pandemia))} y ${v(Math.max(ps.todos, ps.sin_pandemia))} en ${sig} (banda de ±${numero(c.banda, 1)} pp): es una orientación, no una estimación precisa, porque solo hay siete años para comparar.`;
  document.getElementById("nwc-cbc-nota").textContent = `Fuente: Corporación de Bienes de Capital (CBC), catastro con corte al ${c.corte.split("-").reverse().join("-")}, millones de dólares ajustados por tipo de cambio e IPC. Solo incluye grandes proyectos con cronograma definido (energía, minería, obras públicas, inmobiliario, industria, tecnología y puertos); ${ult} y ${sig} son proyecciones de la CBC. La relación con la FBCF se ajusta con todos los años (${v(ps.todos)} para ${sig}) y sin la pandemia (${v(ps.sin_pandemia)}); la correlación es de ${numero(c.ajustes.todos.corr, 2)} y ${numero(c.ajustes.sin_pandemia.corr, 2)}. Se actualiza a mano cuando la CBC publica un nuevo catastro (febrero, mayo, agosto y noviembre).`;
}

async function activarNowcast(idRender, query) {
  try { if (!nwc.datos) nwc.datos = await pedirJSON("nowcast_inversion.json", estado.meta.generado); if (!nwc.estim) nwc.estim = await pedirJSON("estimaciones.json", estado.meta.generado).catch(() => null); }
  catch (e) { const c = document.getElementById("nowcast-bloque"); if (c) c.textContent = "No se pudieron cargar los datos del nowcast."; return; }
  if (idRender !== estado.renderId || !document.getElementById("nwc-historia")) return;
  nwc.g = {};
  document.getElementById("contenido").addEventListener("click", (ev) => {
    const b = ev.target.closest("#nwc-obj [data-obj]");
    if (!b || !document.getElementById("nwc-historia")) return;
    nwc.obj = b.dataset.obj; nwcPintar();
  });
  nwcPintar();
}

// ---------- Precios: de dónde viene el IPC (canasta por división) ----------
const can = { datos: null, prod: null, mes: null, modo: "m", g: {} };

function htmlCanasta() {
  return `<section class="bloque" id="canasta-bloque" aria-label="De dónde viene el IPC">
    <h2 class="subtitulo" style="margin-top:28px">De dónde viene el número del IPC</h2>
    <p class="bloque-nota" id="can-intro" style="margin-top:0">Cargando la canasta…</p>
    <div class="comp-controles">
      <label class="pob-etq">Mes <select id="can-mes" class="buscador-chico" style="flex:0 0 auto;max-width:200px"></select></label>
      <div class="rangos" id="can-modo" role="group" aria-label="Período de la incidencia"><button type="button" data-modo="m">En el mes</button><button type="button" data-modo="12m">En 12 meses</button></div>
    </div>
    <p class="callout" id="can-resumen" hidden></p>
    <div class="grafico-compuesto" id="can-inc" style="height:420px" role="img" aria-label="Incidencia de cada división en la variación del IPC"></div>
    <div class="tabla-ancha" id="can-tabla"></div>
    <h2 class="subtitulo" style="margin-top:28px">Los productos que más movieron el índice</h2>
    <div id="can-prod"></div>
    <details class="glosario"><summary>Cómo leer esto</summary><dl>
      <div><dt>Ponderación</dt><dd>Cuánto pesa cada división en el gasto de los hogares según la Encuesta de Presupuestos Familiares (la actual, 2021-2022, rige desde 2024). Se mantiene fija hasta que el INE renueva la canasta, lo que hace cada cinco años. Los ponderadores por producto no se publican como datos abiertos: solo los de las 13 divisiones.</dd></div>
      <div><dt>Incidencia</dt><dd>Cuántos puntos porcentuales aportó la división a la variación del IPC: depende de cuánto subió su precio y de cuánto pesa. Las incidencias de todas las divisiones suman la variación del IPC general (con una diferencia de redondeo). Una división puede subir mucho y aportar poco si pesa poco, o al revés.</dd></div>
      <div><dt>Productos destacados</dt><dd>Cada boletín del INE nombra los productos que más subieron y bajaron el índice ese mes, con su variación y su incidencia. El INE solo mantiene en su sitio los últimos tres boletines, así que el historial parte en septiembre de 2026 y se completa solo cada mes.</dd></div>
    </dl></details>
    <p class="bloque-nota" id="can-nota"></p>
  </section>`;
}

function canGrafico(id) {
  const el = document.getElementById(id);
  if (!can.g[id]) {
    can.g[id] = echarts.init(el, null, { renderer: "canvas" });
    const o = new ResizeObserver(() => can.g[id].resize()); o.observe(el);
    estado.graficos.push({ grafico: can.g[id], observador: o });
  }
  return can.g[id];
}

const CAN_MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const canNombreMes = (iso) => `${CAN_MESES[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const canPp = (v) => (v === null || v === undefined ? "—" : `${v < 0 ? "−" : v > 0 ? "+" : ""}${numero(Math.abs(v), 2)} pp`);
const canPct = (v, d = 1) => (v === null || v === undefined ? "—" : `${v < 0 ? "−" : v > 0 ? "+" : ""}${numero(Math.abs(v), d)}%`);

function canPintar() {
  const d = can.datos, m = d.meses.find((x) => x.mes === can.mes), modo = can.modo;
  document.querySelectorAll("#can-modo button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.modo === modo)));
  const campo = modo === "m" ? "inc_m" : "inc_12m", varc = modo === "m" ? "var_m" : "var_12m", g = m.general[varc];
  const filas = d.divisiones.map((dv) => ({ ...dv, ...m.divisiones[dv.id] })).filter((f) => f[campo] !== null).sort((a, b) => b[campo] - a[campo]);
  const periodo = modo === "m" ? "en el mes" : "en los últimos 12 meses";
  const suma = filas.reduce((s, f) => s + f[campo], 0);
  const sube = filas.filter((f) => f[campo] > 0), baja = filas.filter((f) => f[campo] < 0);
  const r = document.getElementById("can-resumen"); r.hidden = false;
  r.textContent = `En ${canNombreMes(m.mes)} el IPC varió ${canPct(g)} ${periodo}. ${sube.length ? `Lo que más lo empujó fue ${sube[0].nombre.toLowerCase()} (${canPp(sube[0][campo])})` : ""}${sube[1] ? `, seguido de ${sube[1].nombre.toLowerCase()} (${canPp(sube[1][campo])})` : ""}${sube[2] ? ` y ${sube[2].nombre.toLowerCase()} (${canPp(sube[2][campo])})` : ""}. `
    + (baja.length ? `Lo que más lo frenó: ${baja[baja.length - 1].nombre.toLowerCase()} (${canPp(baja[baja.length - 1][campo])}). ` : "")
    + `Las 13 incidencias suman ${canPp(suma)}.`;
  const ordenadas = [...filas].reverse();
  canGrafico("can-inc").setOption({
    animation: false, grid: { left: 190, right: 40, top: 10, bottom: 28 },
    tooltip: pobTooltip((ps) => { const f = ordenadas[ps[0].dataIndex]; return `<b>${esc(f.nombre)}</b><br>Peso en la canasta: <b>${numero(f.peso, 1)}%</b><br>Variación del índice: <b>${canPct(f[varc])}</b><br>Incidencia: <b>${canPp(f[campo])}</b>`; }),
    xAxis: { type: "value", splitNumber: 4, splitLine: { lineStyle: { color: css("--border") } }, axisLabel: { color: css("--muted"), formatter: (v) => numero(v, 2) } },
    yAxis: { type: "category", data: ordenadas.map((f) => f.nombre), axisTick: { show: false }, axisLine: { lineStyle: { color: css("--border-fuerte") } }, axisLabel: { color: css("--text"), width: 175, overflow: "truncate" } },
    series: [{ type: "bar", data: ordenadas.map((f) => ({ value: f[campo], itemStyle: { color: f[campo] >= 0 ? "#e8a33a" : "#5ec4c4" } })), label: { show: true, position: "right", color: css("--muted"), formatter: (p) => numero(p.value, 2) } }],
  }, true);
  document.getElementById("can-tabla").innerHTML = `<table class="tabla-datos izq"><caption class="solo-lectores">Peso, variación e incidencia por división</caption>
    <thead><tr><th scope="col">División</th><th scope="col">Peso</th><th scope="col">Var. ${modo === "m" ? "mensual" : "12 meses"}</th><th scope="col">Incidencia</th></tr></thead>
    <tbody>${filas.map((f) => `<tr><td>${esc(f.nombre)}</td><td class="num">${numero(f.peso, 1)}%</td><td class="num">${canPct(f[varc])}</td><td class="num">${canPp(f[campo])}</td></tr>`).join("")}</tbody>
    <tfoot><tr><th scope="row">IPC general</th><td class="num">100%</td><td class="num">${canPct(g)}</td><td class="num">${canPp(suma)}</td></tr></tfoot></table>`;
  canProductos(m.mes);
}

function canProductos(mes) {
  const cont = document.getElementById("can-prod"), pm = can.prod && can.prod.meses.find((x) => x.mes === mes);
  if (!pm) {
    cont.innerHTML = `<p class="bloque-nota">El detalle por producto de ${canNombreMes(mes)} no está guardado: el INE solo mantiene los últimos tres boletines en su sitio y el historial parte en ${can.prod ? canNombreMes(can.prod.meses[0].mes) : "septiembre de 2026"}. El detalle por división de arriba sí cubre todo el período.</p>`;
    return;
  }
  const fila = (p) => `<tr><td>${esc(p.producto)}</td><td class="num">${canPct(p.var_m)}</td><td class="num">${canPp(p.incidencia)}</td><td class="num">${canPct(p.acumulado_anio)}</td></tr>`;
  const arriba = pm.destacados.filter((p) => p.incidencia > 0), abajo = pm.destacados.filter((p) => p.incidencia < 0);
  const tabla = (t, f) => `<table class="tabla-datos izq"><caption>${t}</caption><thead><tr><th scope="col">Producto</th><th scope="col">Var. mensual</th><th scope="col">Incidencia</th><th scope="col">Acum. en el año</th></tr></thead><tbody>${f.map(fila).join("")}</tbody></table>`;
  const divs = pm.divisiones.filter((x) => x.texto).map((x) => `<details class="glosario"><summary>División ${x.division}: ${esc(x.nombre)}</summary><p class="bloque-nota" style="margin-top:6px">${esc(x.texto)}</p></details>`).join("");
  cont.innerHTML = `<div class="tabla-ancha">${tabla("Los que más subieron el índice", arriba)}</div><div class="tabla-ancha" style="margin-top:14px">${tabla("Los que más lo bajaron", abajo)}</div>
    ${divs ? `<h3 class="subtitulo" style="margin-top:20px">Lo que dice el INE por división</h3>${divs}` : ""}`;
}

async function activarCanasta(idRender) {
  const intro = document.getElementById("can-intro");
  try {
    if (!can.datos) can.datos = await pedirJSON("ipc_canasta.json", estado.meta.generado);
    if (!can.prod) can.prod = await pedirJSON("ipc_productos.json", estado.meta.generado).catch(() => null);
  } catch (e) { if (intro) intro.textContent = "La composición del IPC no está disponible por ahora."; return; }
  if (idRender !== estado.renderId || !document.getElementById("can-mes")) return;
  can.g = {};
  const meses = can.datos.meses.map((x) => x.mes).reverse();
  if (!can.mes || !meses.includes(can.mes)) can.mes = meses[0];
  document.getElementById("can-mes").innerHTML = meses.map((m) => `<option value="${m}" ${m === can.mes ? "selected" : ""}>${canNombreMes(m)}</option>`).join("");
  document.getElementById("can-intro").textContent = `El IPC es el promedio de los precios de una canasta de bienes y servicios, donde cada división pesa según cuánto gastan los hogares en ella (${can.datos.canasta}). Elige un mes para ver qué divisiones explican la variación del índice.`;
  document.getElementById("can-nota").textContent = `Fuente: Banco Central de Chile (índices y ponderadores por división, base ${can.datos.base}) y boletines mensuales del INE (productos destacados); incidencias de cálculo propio, que reproducen las del INE con una diferencia máxima de ${numero(can.datos.diferencia_max_pp ?? 0, 2)} pp en la variación mensual. Actualizado ${can.datos.descargado}.`;
  document.getElementById("can-mes").addEventListener("change", (ev) => { can.mes = ev.target.value; canPintar(); });
  document.getElementById("can-modo").addEventListener("click", (ev) => { const b = ev.target.closest("[data-modo]"); if (!b) return; can.modo = b.dataset.modo; canPintar(); });
  canPintar();
}

// ---------- Informe mensual ----------
const inf = { datos: null, e: 0, k: 0 };

function htmlInforme() {
  return `<section class="bloque" id="inf-bloque" aria-label="Informe mensual"><p class="bloque-nota" id="inf-cargando">Cargando el informe…</p></section>`;
}

function infPintar() {
  const cont = document.getElementById("inf-bloque");
  if (!cont || !inf.datos) return;
  const ed = inf.datos.ediciones[inf.e], pag = ed.paginas[inf.k];
  const opciones = inf.datos.ediciones.map((x, i) => `<option value="${i}" ${i === inf.e ? "selected" : ""}>${esc(x.nombre)}</option>`).join("");
  cont.innerHTML = `<div class="comp-controles inf-barra">
      <label class="pob-etq">Edición <select id="inf-ed" class="buscador-chico" style="flex:0 0 auto;max-width:200px">${opciones}</select></label>
      <span class="pob-etq">Datos al ${esc(ed.datos_al)}</span>
      <span class="inf-descargas"><a class="enlace-bloque" href="${esc(ed.pdf)}" target="_blank" rel="noopener">Descargar PDF</a> · <a class="enlace-bloque" href="${esc(ed.pptx)}" download>Descargar PowerPoint</a></span>
    </div>
    <div class="inf-visor">
      <button type="button" class="inf-nav" id="inf-ant" aria-label="Lámina anterior" ${inf.k === 0 ? "disabled" : ""}>‹</button>
      <img class="inf-lamina" src="${esc(pag.archivo)}" alt="${esc(pag.titulo)}">
      <button type="button" class="inf-nav" id="inf-sig" aria-label="Lámina siguiente" ${inf.k === ed.paginas.length - 1 ? "disabled" : ""}>›</button>
    </div>
    <p class="bloque-nota inf-pie">Lámina ${inf.k + 1} de ${ed.paginas.length} · ${esc(pag.titulo)} <span class="inf-aviso">(usa las flechas del teclado para avanzar)</span></p>
    <div class="inf-miniaturas" role="list">${ed.paginas.map((p, i) => `<button type="button" role="listitem" class="inf-mini" data-k="${i}" ${i === inf.k ? 'aria-current="true"' : ""} aria-label="Lámina ${i + 1}: ${esc(p.titulo)}"><img loading="lazy" src="${esc(p.archivo)}" alt=""><span>${i + 1}</span></button>`).join("")}</div>
    <p class="bloque-nota">Elaboración propia con datos públicos. Las estimaciones son simples, se evalúan contra lo ocurrido en el anexo del informe y no constituyen recomendación de inversión.</p>`;
  cont.querySelector(".inf-mini[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" });
}

async function activarInforme(idRender) {
  try { if (!inf.datos) inf.datos = await pedirJSON("informe.json", estado.meta.generado); }
  catch (e) { const c = document.getElementById("inf-bloque"); if (c) c.textContent = "Todavía no hay ediciones publicadas del informe."; return; }
  if (idRender !== estado.renderId || !document.getElementById("inf-bloque")) return;
  inf.e = 0; inf.k = 0;
  infPintar();
  const ir = (k) => { const n = inf.datos.ediciones[inf.e].paginas.length; inf.k = Math.max(0, Math.min(n - 1, k)); infPintar(); };
  document.getElementById("contenido").addEventListener("click", (ev) => {
    if (!document.getElementById("inf-bloque")) return;
    if (ev.target.closest("#inf-ant")) ir(inf.k - 1);
    else if (ev.target.closest("#inf-sig")) ir(inf.k + 1);
    else { const m = ev.target.closest(".inf-mini"); if (m) ir(Number(m.dataset.k)); }
  });
  document.getElementById("contenido").addEventListener("change", (ev) => {
    if (ev.target.id === "inf-ed") { inf.e = Number(ev.target.value); inf.k = 0; infPintar(); }
  });
  window.addEventListener("keydown", (ev) => {
    if (!document.getElementById("inf-bloque") || ["INPUT", "SELECT", "TEXTAREA"].includes(ev.target.tagName)) return;
    if (ev.key === "ArrowRight") ir(inf.k + 1); else if (ev.key === "ArrowLeft") ir(inf.k - 1);
  });
}

// ---------- Render ----------
function rutaActual() {
  const [camino, query] = location.hash.replace(/^#\/?/, "").split("?");
  const partes = camino.split("/").map(decodeURIComponent);
  if (partes[0] === "serie") {
    const serie = serieDe(partes[1]);
    if (serie) return { tipo: "serie", serie, tema: serie.tema };
  }
  if (partes[0] === "estado") return { tipo: "estado", tema: null };
  if (todasLasPestanas().some((t) => t.id === partes[0])) return { tipo: "tab", tema: partes[0], grafico: partes[1] || null, query: query || "" };
  return { tipo: "home", tema: "" };
}

async function render() {
  const id = ++estado.renderId;
  const ruta = rutaActual();
  let cuerpo, detalle = null;
  if (ruta.tipo === "serie") {
    try {
      detalle = await cargarDetalle(ruta.serie.id);
    } catch (e) {
      detalle = null;
    }
    if (id !== estado.renderId) return; // el usuario navegó mientras se cargaba
    cuerpo = detalle ? htmlDetalle(ruta.serie, detalle) : `<p class="error">No se pudo cargar esta serie. <a href="#/${esc(ruta.tema)}">Volver</a></p>`;
  } else if (ruta.tipo === "estado") {
    cuerpo = htmlEstado();
  } else if (ruta.tipo === "home") {
    cuerpo = `${htmlLinea()}${htmlSelectorVista()}<div class="rejilla">${estado.indice.temas.map(htmlTarjetaTema).join("")}</div>${htmlComentarios()}`;
  } else {
    cuerpo = htmlPestana(ruta.tema);
  }
  limpiarGraficos();
  document.getElementById("app").innerHTML = `${htmlEncabezado()}
    <main class="contenedor" id="contenido">${htmlCinta()}${htmlPestanas(ruta.tema)}${cuerpo}</main>${htmlPie()}`;
  document.title = ruta.tipo === "estado" ? "Estado de los datos · Monitor Chile" : ruta.tipo === "serie"
    ? `${ruta.serie.nombre}: ${fmtValor(ruta.serie, ruta.serie.ultimo.valor)} (${ruta.serie.ultimo.etiqueta}) · Monitor Chile`
    : "Monitor Chile · La economía chilena en datos";

  document.querySelectorAll(".mini").forEach((el) => dibujarMini(el, serieDe(el.dataset.serie)));
  if (detalle) activarDetalle(ruta.serie, detalle);
  if (ruta.tipo === "tab") {
    // El salto al gráfico pedido se hace cuando ya se dibujaron todos: antes, las alturas aún no estaban fijadas.
    if (ruta.tema === "comparador") activarComparador(id, ruta.query);
    if (ruta.tema === "composicion") activarComposicion(id, ruta.query);
    if (ruta.tema === "poblacion") activarPoblacion(id, ruta.query);
    if (ruta.tema === "laboral") activarLaboral(id, ruta.query);
    if (ruta.tema === "profesionales") activarProfesionales(id, ruta.query);
    if (ruta.tema === "pensiones") activarPensiones(id, ruta.query);
    if (ruta.tema === "presupuesto") activarPresupuesto(id, ruta.query);
    if (ruta.tema === "deuda") activarDeuda(id, ruta.query);
    if (ruta.tema === "deficit") activarDeficit(id, ruta.query);
    if (ruta.tema === "mip") activarMip(id, ruta.query);
    if (ruta.tema === "nowcast") activarNowcast(id, ruta.query);
    if (ruta.tema === "precios") activarCanasta(id);
    if (ruta.tema === "informe") activarInforme(id, ruta.query);
    Promise.all([activarCompuestos(id), activarRevisiones(id)]).then(() => {
      if (ruta.grafico && id === estado.renderId) document.getElementById(`g-${ruta.grafico}`)?.scrollIntoView({ block: "start" });
    });
  }
  document.getElementById("cambiar-tema").addEventListener("click", cambiarTema);
  activarBuscador();
  document.querySelectorAll("#filtro-cal button").forEach((b) =>
    b.addEventListener("click", () => {
      estado.filtroCal = b.dataset.cal;
      try { localStorage.setItem("monitor-cal", estado.filtroCal); } catch (e) { /* solo vale en esta visita */ }
      render();
    })
  );
  document.querySelectorAll(".vistas button").forEach((b) =>
    b.addEventListener("click", () => {
      estado.vista = b.dataset.vista;
      try { localStorage.setItem("monitor-vista", estado.vista); } catch (e) { /* solo vale en esta visita */ }
      render();
    })
  );
  const marca = document.getElementById("marca-hoy"), scroll = document.getElementById("linea-scroll");
  if (marca && scroll) scroll.scrollLeft = Math.max(0, marca.offsetLeft - 2 * 176);
}

function cambiarTema() {
  const nuevo = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", nuevo);
  try { localStorage.setItem("monitor-tema", nuevo); } catch (e) { /* sin almacenamiento: el cambio vale solo para esta visita */ }
  document.querySelector('meta[name="theme-color"]').setAttribute("content", nuevo === "dark" ? "#0b0d12" : "#f4f5f9");
  render();
}

// Si el pipeline publicó datos nuevos mientras la página estaba abierta, se recargan sin perder la pestaña.
async function revisarDatosNuevos() {
  try {
    const meta = await (await fetch(`data/meta.json?t=${Date.now()}`, { cache: "no-store" })).json();
    if (meta.generado !== estado.meta.generado) {
      await cargarDatos();
      render();
    }
  } catch (e) { /* sin conexión: se reintenta en el próximo ciclo */ }
}

async function iniciar() {
  try {
    await cargarDatos();
  } catch (e) {
    document.getElementById("app").innerHTML = `<p class="error">No se pudieron cargar los datos (${esc(e.message)}). Intenta recargar la página.</p>`;
    return;
  }
  try {
    const v = localStorage.getItem("monitor-vista");
    if (VISTAS.some(([id]) => id === v)) estado.vista = v;
    const cal = localStorage.getItem("monitor-cal");
    if (FILTROS_CAL.some(([id]) => id === cal)) estado.filtroCal = cal;
  } catch (e) { /* sin almacenamiento */ }
  document.addEventListener("keydown", (e) => {
    const escribiendo = /^(input|textarea|select)$/i.test(document.activeElement?.tagName || "");
    if (e.key === "/" && !escribiendo && !e.metaKey && !e.ctrlKey) { e.preventDefault(); document.getElementById("buscar")?.focus(); }
  });
  render();
  window.addEventListener("hashchange", () => render().then(() => { if (!/^#\/[^/]+\/[^/]+/.test(location.hash) || location.hash.startsWith("#/serie/")) window.scrollTo({ top: 0 }); }));
  setInterval(revisarDatosNuevos, INTERVALO_REVISION_MS);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) revisarDatosNuevos(); });
}

iniciar();
