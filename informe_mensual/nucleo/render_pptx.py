"""Genera el PPTX editable (texto y tablas nativos, gráficos como imágenes)."""

from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Emu, Inches, Pt

from config import estilo as E
from nucleo import graficos as G
from nucleo.layout import ALTO_LINEA_PUNTO, ESPACIO_PUNTOS, H, M, W, calcular


def _rgb(h: str) -> RGBColor:
    h = h.lstrip("#")
    return RGBColor(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _caja(slide, x, y, w, h, texto_lineas, tam, color, negrita=False, alinea=PP_ALIGN.LEFT, ancla=MSO_ANCHOR.TOP, espacio=0):
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = ancla
    for i, linea in enumerate(texto_lineas):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = alinea
        if espacio:
            p.space_after = Pt(espacio)
        r = p.add_run()
        r.text = linea
        r.font.size = Pt(tam)
        r.font.bold = negrita
        r.font.name = E.FUENTE_PPTX
        r.font.color.rgb = _rgb(color)
    return tb


def _tabla(slide, rect, t):
    x, y, w, h = rect
    filas, cols = len(t.filas) + 1, len(t.columnas)
    alto_fila = min(0.34, (h - 0.35) / filas)
    gt = slide.shapes.add_table(filas, cols, Inches(x), Inches(y + 0.35), Inches(w), Inches(alto_fila * filas))
    tabla = gt.table
    pesos = t.anchos or [2.4] + [1] * (cols - 1)
    for j, p in enumerate(pesos):
        tabla.columns[j].width = Inches(w * p / sum(pesos))
    tam = min(t.tam, max(8, alto_fila * 72 * 0.62))
    for i in range(filas):
        tabla.rows[i].height = Inches(alto_fila)
        for j in range(cols):
            celda = tabla.cell(i, j)
            texto = t.columnas[j] if i == 0 else t.filas[i - 1][j]
            celda.text = ""
            celda.margin_left = celda.margin_right = Inches(0.06)
            celda.margin_top = celda.margin_bottom = Inches(0.01)
            celda.vertical_anchor = MSO_ANCHOR.MIDDLE
            p = celda.text_frame.paragraphs[0]
            p.alignment = PP_ALIGN.LEFT if j == 0 else PP_ALIGN.CENTER
            r = p.add_run()
            r.text = texto
            r.font.size = Pt(tam)
            r.font.name = E.FUENTE_PPTX
            r.font.bold = i == 0 or (i - 1) in t.negritas_filas
            r.font.color.rgb = _rgb("#ffffff" if i == 0 else t.colores_celda.get((i - 1, j), E.TEXTO))
            celda.fill.solid()
            celda.fill.fore_color.rgb = _rgb(E.AZUL if i == 0 else "#eef1fb" if j in t.resaltar_columnas else "#ffffff" if i % 2 else "#f7f8fc")
    _caja(slide, x, y, w, 0.3, [t.titulo], 12, E.TEXTO, negrita=True)


def construir_pptx(laminas, ruta: Path, carpeta_graficos: Path, titulo_doc: str) -> None:
    prs = Presentation()
    prs.slide_width, prs.slide_height = Inches(W), Inches(H)
    carpeta_graficos.mkdir(parents=True, exist_ok=True)
    for num, lam in enumerate(laminas, 1):
        s = prs.slides.add_slide(prs.slide_layouts[6])
        lay = calcular(lam)
        if lam.tipo == "portada":
            fondo = s.shapes.add_shape(1, 0, 0, Inches(0.45), Inches(H)); fondo.fill.solid(); fondo.fill.fore_color.rgb = _rgb(E.AZUL); fondo.line.fill.background()
            x, y, w, h, lineas = lay["titulo"]
            _caja(s, x, y, w, h, lineas, 42, E.AZUL, negrita=True)
            _caja(s, x, y + 1.9, w, 0.5, [lam.subtitulo], 22, E.GRIS)
            _caja(s, x, y + 2.6, w, 0.4, lam.puntos, 15, E.TEXTO)
            continue
        if lam.tipo == "divisor":
            fondo = s.shapes.add_shape(1, 0, 0, Inches(W), Inches(H)); fondo.fill.solid(); fondo.fill.fore_color.rgb = _rgb(E.AZUL); fondo.line.fill.background()
            x, y, w, h, lineas = lay["titulo"]
            _caja(s, x, y, w, h, lineas, 40, "#ffffff", negrita=True, ancla=MSO_ANCHOR.MIDDLE)
            continue
        x, y, w, h, lineas = lay["titulo"]
        _caja(s, x, y, w, h, lineas, E.TAM_TITULO, E.AZUL, negrita=True)
        if lay["puntos"]:
            x, y, w, h, bloques = lay["puntos"]
            tb = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h)); tf = tb.text_frame; tf.word_wrap = True
            tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
            for i, b in enumerate(bloques):
                p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
                p.space_after = Pt(ESPACIO_PUNTOS * 72)
                r0 = p.add_run(); r0.text = "▪  "; r0.font.size = Pt(E.TAM_PUNTO); r0.font.color.rgb = _rgb(E.AZUL); r0.font.name = E.FUENTE_PPTX
                r = p.add_run(); r.text = " ".join(b); r.font.size = Pt(E.TAM_PUNTO); r.font.name = E.FUENTE_PPTX; r.font.color.rgb = _rgb(E.TEXTO)
        for k, (g, rect) in enumerate(zip(lam.graficos, lay["graficos"])):
            gx, gy, gw, gh = rect
            png = carpeta_graficos / f"{num:02d}_{k + 1}.png"
            G.a_png(g, gw, gh, png)
            s.shapes.add_picture(str(png), Inches(gx), Inches(gy), Inches(gw), Inches(gh))
        for t, rect in zip(lam.tablas, lay["tablas"]):
            _tabla(s, rect, t)
        fx, fy, fw, fh, lineas_f = lay["fuente"]
        linea = s.shapes.add_shape(1, Inches(M), Inches(H - 0.66), Inches(W - 2 * M), Emu(9525)); linea.fill.solid(); linea.fill.fore_color.rgb = _rgb(E.GRIS_CLARO); linea.line.fill.background()
        _caja(s, fx, fy + 0.08, fw, fh, lineas_f or [""], 8, E.GRIS)
        _caja(s, W - M - 0.6, fy + 0.08, 0.6, 0.3, [str(num)], 10, E.GRIS, alinea=PP_ALIGN.RIGHT)
    prs.core_properties.title = titulo_doc
    prs.core_properties.author = E.AUTOR
    prs.save(str(ruta))
