"""Calendario: qué se publica en las próximas semanas."""

from datetime import date, timedelta

from config import estilo as E
from nucleo.lamina import Lamina, Tabla
from nucleo.textos import dia_mes

PAIS = {"CL": "Chile", "US": "EE.UU."}


def construir(ctx):
    hoy = date.fromisoformat(ctx.fecha_corte[:10])
    ev = [e for e in ctx.json("calendario")["eventos"] if e["estado"] == "pendiente" and date.fromisoformat(e["fecha"]) <= hoy + timedelta(days=45)]
    ev.sort(key=lambda e: e["fecha"])
    filas = [[dia_mes(e["fecha"]), e["indicador"].replace(" (INE)", "").replace(" (Banco Central)", ""), PAIS.get(e.get("pais"), e.get("pais", "")), "aprox." if e.get("aproximado") else "confirmada"] for e in ev[:12]]
    ch = [e for e in ev if e.get("pais") == "CL"]
    titulo = f"Las próximas semanas: {len(ev)} publicaciones relevantes, la más cercana el {dia_mes(ev[0]['fecha'])}" if ev else "No hay publicaciones relevantes programadas"
    puntos = [
        f"{e['indicador']}: {dia_mes(e['fecha'])}" for e in ch[:3]
    ] + ["Las fechas marcadas como «aprox.» se estiman con el calendario habitual de cada institución y pueden cambiar."]
    t = Tabla("Calendario de publicaciones", ["Fecha", "Indicador", "País", "Estado"], filas, anchos=[1.2, 4.4, 1.2, 1.4], tam=11)
    return [Lamina(titulo=titulo, puntos=puntos, tablas=[t], fuente="Calendarios del INE, Banco Central de Chile, BLS, BEA y Reserva Federal; las fechas aproximadas son estimaciones propias.")]
