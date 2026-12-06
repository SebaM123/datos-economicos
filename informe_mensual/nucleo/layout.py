"""Calcula dónde va cada elemento de una lámina (en pulgadas, con el origen arriba a la izquierda). Lo usan los dos formatos de salida, así quedan idénticos."""

import textwrap

from config import estilo as E

W, H, M = E.ANCHO, E.ALTO, E.MARGEN
LINEAS_TITULO_MAX = 2
CHARS_TITULO = 64
CHARS_PUNTO = 108
ALTO_LINEA_TITULO = 0.50
ALTO_LINEA_PUNTO = 0.30
ESPACIO_PUNTOS = 0.09
ESPACIO = 0.3


def envolver(texto: str, ancho: int) -> list[str]:
    return textwrap.wrap(texto, ancho, break_long_words=False) or [""]


def calcular(lam) -> dict:
    fuente = envolver("Fuentes: " + lam.fuente, 185) if lam.fuente else []
    out = {"titulo": None, "puntos": None, "graficos": [], "tablas": [], "fuente": (M, H - 0.62, W - 2 * M - 0.7, 0.4, fuente[:2])}
    if lam.tipo == "portada":
        out["titulo"] = (M + 0.3, 2.3, W - 2 * M - 0.6, 1.8, envolver(lam.titulo, 28))
        return out
    if lam.tipo == "divisor":
        out["titulo"] = (M + 0.3, 3.0, W - 2 * M - 0.6, 1.4, envolver(lam.titulo, 34))
        return out
    lineas = envolver(lam.titulo, CHARS_TITULO)[:LINEAS_TITULO_MAX]
    h_t = len(lineas) * ALTO_LINEA_TITULO + 0.1
    out["titulo"] = (M, 0.3, W - 2 * M, h_t, lineas)
    y = 0.3 + h_t + 0.12
    if lam.puntos:
        bloques = [envolver(p, CHARS_PUNTO) for p in lam.puntos]
        h_p = sum(len(b) * ALTO_LINEA_PUNTO + ESPACIO_PUNTOS for b in bloques)
        out["puntos"] = (M, y, W - 2 * M, h_p, bloques)
        y += h_p + 0.1
    libre_h = (H - 0.72) - y
    ancho_tot = W - 2 * M
    n_g, n_t = len(lam.graficos), len(lam.tablas)
    if n_g and n_t:
        ancho_g = (ancho_tot - ESPACIO) * 0.58
        ancho_t = (ancho_tot - ESPACIO) - ancho_g
    else:
        ancho_g = ancho_t = ancho_tot
    if n_g:
        pesos = [g.ancho for g in lam.graficos]
        util = ancho_g - ESPACIO * (n_g - 1)
        x = M
        for p in pesos:
            w = util * p / sum(pesos)
            out["graficos"].append((x, y, w, libre_h))
            x += w + ESPACIO
    if n_t:
        x0 = M + (ancho_g + ESPACIO if n_g else 0)
        if n_g or n_t == 1:  # tablas apiladas a la derecha, o una sola tabla a todo el ancho
            alto_total = libre_h
            filas = [len(t.filas) + 2 for t in lam.tablas]
            yy = y
            for t, f in zip(lam.tablas, filas):
                h = alto_total * f / sum(filas)
                out["tablas"].append((x0, yy, ancho_t, h))
                yy += h
        else:  # varias tablas sin gráficos: una al lado de la otra
            util = ancho_t - ESPACIO * (n_t - 1)
            x = x0
            for t in lam.tablas:
                w = util / n_t
                out["tablas"].append((x, y, w, libre_h))
                x += w + ESPACIO
    return out
