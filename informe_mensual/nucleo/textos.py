"""Formato de números y fechas en español de Chile (coma decimal, punto de miles)."""

from datetime import date, datetime

MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]


def n(v: float | None, dec: int = 1) -> str:
    if v is None:
        return "—"
    s = f"{abs(v):,.{dec}f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return ("−" if v < 0 and float(s.replace(".", "").replace(",", ".")) != 0 else "") + s


def pct(v: float | None, dec: int = 1, signo: bool = False) -> str:
    if v is None:
        return "—"
    s = n(v, dec)
    if signo and v > 0:
        s = "+" + s
    return s + "%"


def pp(v: float | None, dec: int = 1) -> str:
    if v is None:
        return "—"
    return ("+" if v > 0 else "") + n(v, dec) + " pp"


def fecha(iso: str) -> date:
    return datetime.strptime(iso[:10], "%Y-%m-%d").date()


def mes_anio(iso: str) -> str:
    d = fecha(iso)
    return f"{MESES[d.month - 1]} de {d.year}"


def mes_corto(iso: str) -> str:
    d = fecha(iso)
    return f"{MESES_CORTOS[d.month - 1]} {d.year}"


def dia_mes(iso: str) -> str:
    d = fecha(iso)
    return f"{d.day} de {MESES[d.month - 1]}"


def trimestre(iso: str) -> str:
    d = fecha(iso)
    return f"{(d.month - 1) // 3 + 1}T {d.year}"


def verbo_cambio(v: float, sube: str = "creció", baja: str = "cayó", igual: str = "se mantuvo") -> str:
    return sube if v > 0.05 else baja if v < -0.05 else igual
