"""Ayudas de matplotlib: estilo común y funciones para los gráficos típicos del informe."""

import matplotlib

matplotlib.use("Agg")
import matplotlib.dates as mdates  # noqa: E402
import matplotlib.pyplot as plt  # noqa: E402
import pandas as pd  # noqa: E402

import matplotlib.ticker  # noqa: E402

from config import estilo as E  # noqa: E402
from nucleo.textos import MESES_CORTOS  # noqa: E402

plt.rcParams.update({
    "font.family": "DejaVu Sans", "font.size": 11, "axes.titlesize": 12.5, "axes.titleweight": "bold", "axes.titlecolor": E.TEXTO,
    "axes.edgecolor": E.GRIS_CLARO, "axes.labelcolor": E.GRIS, "xtick.color": E.GRIS, "ytick.color": E.GRIS, "text.color": E.TEXTO,
    "axes.spines.top": False, "axes.spines.right": False, "axes.grid": True, "axes.grid.axis": "y", "grid.color": E.GRIS_CLARO, "grid.linewidth": 0.8,
    "text.parse_math": False, "legend.frameon": False, "legend.fontsize": 10, "figure.facecolor": E.FONDO, "axes.facecolor": E.FONDO, "savefig.facecolor": E.FONDO,
})


def _etiqueta_fecha(v: float, formato: str) -> str:
    d = mdates.num2date(v)
    mes = MESES_CORTOS[d.month - 1]
    return f"{mes} {str(d.year)[2:]}" if formato == "%b %y" else f"{d.year}" if formato == "%Y" else mes


def preparar(ax, titulo: str, fechas: bool = True, formato: str = "%b %y", unidad_y: str = "") -> None:
    ax.set_title(titulo, loc="left", pad=10)
    ax.tick_params(axis="both", labelsize=10, length=0)
    if fechas:
        ax.xaxis.set_major_locator(mdates.AutoDateLocator(minticks=4, maxticks=7))
        ax.xaxis.set_major_formatter(matplotlib.ticker.FuncFormatter(lambda v, _: _etiqueta_fecha(v, formato)))
    if unidad_y:
        ax.set_ylabel(unidad_y, fontsize=10)


def linea(ax, s: pd.Series, color: str, etiqueta: str = "", ancho: float = 2.2, **kw):
    return ax.plot(s.index, s.values, color=color, lw=ancho, label=etiqueta, **kw)[0]


def cero(ax) -> None:
    ax.axhline(0, color=E.GRIS, lw=0.9, zorder=1)


def etiqueta_final(ax, s: pd.Series, color: str, fmt=lambda v: f"{v:.1f}", dx=0.0, dy=0):
    """Pone el último valor al final de la línea."""
    ax.annotate(fmt(s.iloc[-1]), (s.index[-1], s.iloc[-1]), xytext=(6 + dx, dy), textcoords="offset points", color=color, fontsize=10, fontweight="bold", va="center")


def barras(ax, s: pd.Series, color_pos: str, color_neg: str | None = None, ancho_dias: int = 22):
    colores = [color_pos if (v >= 0 or color_neg is None) else color_neg for v in s.values]
    return ax.bar(s.index, s.values, width=ancho_dias, color=colores, zorder=2)


def a_png(grafico, ancho: float, alto: float, ruta, dpi: int = 200) -> None:
    fig, ax = plt.subplots(figsize=(ancho, alto))
    grafico.dibujar(ax)
    fig.tight_layout(pad=0.6)
    fig.savefig(ruta, dpi=dpi)
    plt.close(fig)


def apilar(ax, df: pd.DataFrame, colores: list[str], ancho_dias: int = 22, leyenda: bool = True):
    """Barras apiladas que respetan el signo (lo positivo sube, lo negativo baja desde cero). `df`: filas = fechas, columnas = componentes."""
    pos = pd.Series(0.0, index=df.index)
    neg = pd.Series(0.0, index=df.index)
    for col, color in zip(df.columns, colores):
        v = df[col].fillna(0)
        base = pos.where(v >= 0, neg)
        ax.bar(df.index, v, bottom=base, width=ancho_dias, color=color, label=col, zorder=2)
        pos = pos + v.clip(lower=0)
        neg = neg + v.clip(upper=0)
    if leyenda:
        ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.12), ncol=3, fontsize=9, handlelength=1.2, columnspacing=1.0)
