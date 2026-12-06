"""Funciones de apoyo para las secciones."""

import pandas as pd

from config import estilo as E
from nucleo.textos import MESES_CORTOS, fecha


def ultimos(s: pd.Series, meses: int) -> pd.Series:
    s = s.dropna()
    return s[s.index > s.index[-1] - pd.DateOffset(months=meses)]


def var_periodo(s: pd.Series, dias: int = 30) -> float | None:
    """Variación porcentual del último valor contra el de ~`dias` días antes (series diarias)."""
    s = s.dropna()
    ref = s[s.index <= s.index[-1] - pd.Timedelta(days=dias)]
    if ref.empty:
        return None
    return float((s.iloc[-1] / ref.iloc[-1] - 1) * 100)


def trimestre_movil(iso: str) -> str:
    """Etiqueta del trimestre móvil que termina en el mes de `iso` (por ejemplo 'ago–oct 2026')."""
    d = fecha(iso)
    ini = (d.month - 3) % 12
    a0 = d.year - (1 if d.month <= 2 else 0)
    return f"{MESES_CORTOS[ini]}–{MESES_CORTOS[d.month - 1]} {d.year}" if a0 == d.year else f"{MESES_CORTOS[ini]} {a0}–{MESES_CORTOS[d.month - 1]} {d.year}"


def color_tono(polaridad: str, delta: float | None) -> str:
    if delta is None or abs(delta) < 1e-9 or polaridad not in ("sube_bueno", "sube_malo"):
        return E.GRIS
    bueno = (delta > 0) == (polaridad == "sube_bueno")
    return E.VERDE if bueno else E.ROJO


def flecha(delta: float | None) -> str:
    return "—" if delta is None or abs(delta) < 1e-9 else "▲" if delta > 0 else "▼"
