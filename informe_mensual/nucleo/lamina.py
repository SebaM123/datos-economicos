"""Descripción de una lámina, independiente del formato de salida (PPTX o PDF)."""

from dataclasses import dataclass, field
from typing import Callable


@dataclass
class Grafico:
    titulo: str
    dibujar: Callable  # función(ax) que dibuja en un eje de matplotlib
    ancho: float = 1.0  # peso relativo del ancho entre los gráficos de la lámina


@dataclass
class Tabla:
    titulo: str
    columnas: list[str]
    filas: list[list[str]]
    anchos: list[float] | None = None  # pesos relativos de las columnas
    resaltar_columnas: list[int] = field(default_factory=list)  # columnas con fondo suave (por ejemplo «Actual»)
    colores_celda: dict = field(default_factory=dict)  # {(fila, columna): color de texto}
    negritas_filas: list[int] = field(default_factory=list)
    tam: float = 11


@dataclass
class Lamina:
    titulo: str
    tipo: str = "contenido"  # portada | divisor | contenido
    subtitulo: str = ""
    puntos: list[str] = field(default_factory=list)
    graficos: list[Grafico] = field(default_factory=list)
    tablas: list[Tabla] = field(default_factory=list)
    fuente: str = ""
    seccion: str = ""
