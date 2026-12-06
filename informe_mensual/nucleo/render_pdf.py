"""Genera el PDF con el mismo diseño que el PPTX (texto vectorial, gráficos como imágenes)."""

from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.image as mpimg  # noqa: E402
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.backends.backend_pdf import PdfPages  # noqa: E402

from config import estilo as E  # noqa: E402
plt.rcParams["text.parse_math"] = False  # los $ de los pesos no son fórmulas
from nucleo.layout import ALTO_LINEA_PUNTO, ESPACIO_PUNTOS, H, M, W, calcular  # noqa: E402


def _texto(fig, x, y, texto, tam, color, negrita=False, ha="left", va="top"):
    fig.text(x / W, 1 - y / H, texto, fontsize=tam, color=color, fontweight="bold" if negrita else "normal", ha=ha, va=va)


def _tabla(fig, rect, t):
    x, y, w, h = rect
    filas = len(t.filas) + 1
    alto = min(0.34, (h - 0.35) / filas)
    tam = min(t.tam, max(7.5, alto * 72 * 0.58))
    _texto(fig, x, y, t.titulo, 12, E.TEXTO, negrita=True)
    pesos = t.anchos or [2.4] + [1] * (len(t.columnas) - 1)
    xs, acum = [], 0.0
    for p in pesos:
        xs.append(x + w * acum / sum(pesos)); acum += p
    xs.append(x + w)
    y0 = y + 0.35
    ax = fig.add_axes([0, 0, 1, 1]); ax.set_xlim(0, W); ax.set_ylim(H, 0); ax.axis("off")
    for i in range(filas):
        yy = y0 + i * alto
        color_fila = E.AZUL if i == 0 else "#ffffff" if i % 2 else "#f7f8fc"
        ax.add_patch(plt.Rectangle((x, yy), w, alto, color=color_fila, lw=0, zorder=1))
        for j in range(len(t.columnas)):
            if i > 0 and j in t.resaltar_columnas:
                ax.add_patch(plt.Rectangle((xs[j], yy), xs[j + 1] - xs[j], alto, color="#eef1fb", lw=0, zorder=2))
            texto = t.columnas[j] if i == 0 else t.filas[i - 1][j]
            color = "#ffffff" if i == 0 else t.colores_celda.get((i - 1, j), E.TEXTO)
            bold = i == 0 or (i - 1) in t.negritas_filas
            if j == 0:
                ax.text(xs[j] + 0.06, yy + alto / 2, texto, fontsize=tam, color=color, fontweight="bold" if bold else "normal", va="center", ha="left", zorder=3)
            else:
                ax.text((xs[j] + xs[j + 1]) / 2, yy + alto / 2, texto, fontsize=tam, color=color, fontweight="bold" if bold else "normal", va="center", ha="center", zorder=3)


def construir_pdf(laminas, ruta: Path, carpeta_graficos: Path) -> None:
    with PdfPages(ruta) as pdf:
        for num, lam in enumerate(laminas, 1):
            fig = plt.figure(figsize=(W, H))
            lay = calcular(lam)
            if lam.tipo == "portada":
                fig.patch.set_facecolor(E.FONDO)
                ax = fig.add_axes([0, 0, 1, 1]); ax.set_xlim(0, W); ax.set_ylim(H, 0); ax.axis("off"); ax.add_patch(plt.Rectangle((0, 0), 0.45, H, color=E.AZUL))
                x, y, w, h, lineas = lay["titulo"]
                for i, l in enumerate(lineas):
                    _texto(fig, x, y + i * 0.72, l, 38, E.AZUL, negrita=True)
                _texto(fig, x, y + 1.9, lam.subtitulo, 20, E.GRIS)
                for i, l in enumerate(lam.puntos):
                    _texto(fig, x, y + 2.6 + i * 0.3, l, 14, E.TEXTO)
            elif lam.tipo == "divisor":
                fig.patch.set_facecolor(E.AZUL)
                x, y, w, h, lineas = lay["titulo"]
                for i, l in enumerate(lineas):
                    _texto(fig, x, y + i * 0.7, l, 36, "#ffffff", negrita=True)
            else:
                x, y, w, h, lineas = lay["titulo"]
                for i, l in enumerate(lineas):
                    _texto(fig, x, y + i * 0.5, l, E.TAM_TITULO * 0.9, E.AZUL, negrita=True)
                if lay["puntos"]:
                    x, y, w, h, bloques = lay["puntos"]
                    yy = y
                    for b in bloques:
                        _texto(fig, x, yy, "▪", E.TAM_PUNTO * 0.9, E.AZUL)
                        for i, l in enumerate(b):
                            _texto(fig, x + 0.25, yy + i * ALTO_LINEA_PUNTO, l, E.TAM_PUNTO * 0.85, E.TEXTO)
                        yy += len(b) * ALTO_LINEA_PUNTO + ESPACIO_PUNTOS
                for k, rect in enumerate(lay["graficos"]):
                    gx, gy, gw, gh = rect
                    img = mpimg.imread(carpeta_graficos / f"{num:02d}_{k + 1}.png")
                    ax = fig.add_axes([gx / W, 1 - (gy + gh) / H, gw / W, gh / H]); ax.imshow(img, aspect="auto"); ax.axis("off")
                for t, rect in zip(lam.tablas, lay["tablas"]):
                    _tabla(fig, rect, t)
                ax = fig.add_axes([0, 0, 1, 1]); ax.set_xlim(0, W); ax.set_ylim(H, 0); ax.axis("off"); ax.plot([M, W - M], [H - 0.66, H - 0.66], color=E.GRIS_CLARO, lw=0.8)
                for i, l in enumerate(lay["fuente"][4]):
                    _texto(fig, M, H - 0.54 + i * 0.16, l, 7.5, E.GRIS)
                _texto(fig, W - M, H - 0.54, str(num), 10, E.GRIS, ha="right")
            pdf.savefig(fig, facecolor=fig.get_facecolor())
            plt.close(fig)
