"""Productos que más subieron y más bajaron el IPC de cada mes, leídos del boletín del INE.

El INE no publica ponderadores ni índices por producto en formato de datos: solo los destaca en el boletín mensual (PDF), con su variación mensual, su incidencia en puntos porcentuales y la
variación acumulada en el año. Cada boletín trae además, por división, las clases y productos que más pesaron. Aquí se leen esos textos y se acumulan por mes en
docs/monitor/data/ipc_productos.json. El sitio del INE solo mantiene los últimos tres boletines: el historial parte cuando se empezó a guardar y crece solo cada mes.

Uso: python fetch_ipc_productos.py            (descarga los boletines disponibles y mezcla con lo ya guardado)
     python fetch_ipc_productos.py archivo.pdf  (lee un boletín local; el mes sale del nombre o del texto)
"""

import json
import re
import sys
from datetime import date
from pathlib import Path

import fitz
import requests

SALIDA = Path(__file__).resolve().parent.parent / "docs" / "monitor" / "data" / "ipc_productos.json"
URL = "https://www.ine.gob.cl/docs/default-source/%C3%ADndice-de-precios-al-consumidor/boletines/espa%C3%B1ol/{a}/boletin-%C3%ADndice-de-precios-al-consumidor-{m}-{a}.pdf"
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
BAJA = re.compile(r"descenso|disminuci[oó]n|baja|ca[ií]da|retroceso|reducci[oó]n", re.I)
NUM = r"(-?\d+(?:,\d+)?)"


def _n(txt: str) -> float:
    return float(txt.replace(",", "."))


def _limpiar(t: str) -> str:
    t = re.sub(r"(\w)-\n(\w)", r"\1\2", t)  # palabras cortadas con guion al final de la línea
    return t


def _texto(pdf: bytes | Path) -> str:
    doc = fitz.open(stream=pdf, filetype="pdf") if isinstance(pdf, bytes) else fitz.open(pdf)
    return _limpiar("\n".join(p.get_text() for p in doc))


def productos_destacados(texto: str) -> list[dict]:
    """Los seis productos de la sección «Productos» (tres al alza y tres a la baja, por incidencia)."""
    m = re.search(r"\nProductos\n(.*?)(?:Evoluci[oó]n productos|Instituto Nacional de Estad)", texto, re.S)
    if not m:
        return []
    lineas = [l.strip() for l in m.group(1).split("\n") if l.strip()]
    inicio = re.compile(r"^(En [a-záéíóú]+ |Anot[óo]|Registr[óo]|Consign[óo]|Report[óo]|Present[óo]|Mostr[óo]|Marc[óo]|Exhib[ií]|Experiment[óo]|Tuvo)")
    bloques, i, nombre = [], 0, []
    while i < len(lineas):
        if inicio.match(lineas[i]) and nombre:
            j, cuerpo = i, []
            while j < len(lineas):  # la descripción termina en la primera línea con punto final que ya trae la incidencia y el acumulado del año
                cuerpo.append(lineas[j])
                j += 1
                txt = " ".join(cuerpo)
                if lineas[j - 1].endswith(".") and "pp" in txt and re.search(r"%\s*(?:al|en|durante)\b", txt):
                    break
            bloques.append((" ".join(nombre), " ".join(cuerpo)))
            nombre, i = [], j
        else:
            nombre.append(lineas[i])
            i += 1
    out = []
    for nombre, c in bloques:
        pct = re.search(NUM + r"%", c)
        inc = re.search(NUM + r"\s*pp", c)
        acu = re.search(r"(?:acumul\w+|variaci[oó]n(?: acumulada)? de)\s+(?:de\s+)?" + NUM + r"%", c, re.I)
        if not (pct and inc):
            continue
        v = _n(pct.group(1))
        i = _n(inc.group(1))
        if BAJA.search(c) and v > 0:
            v = -v
        if i * v < 0:  # la incidencia tiene el signo de la variación
            i = abs(i) * (1 if v > 0 else -1)
        out.append({"producto": nombre.rstrip("."), "var_m": v, "incidencia": i, "acumulado_anio": _n(acu.group(1)) if acu else None})
    return out


def por_division(texto: str) -> list[dict]:
    """Por división: las clases y productos que más incidieron (texto del boletín)."""
    out = []
    for m in re.finditer(r"Divisi[oó]n (\d+) de ([^\n]+)\n(.*?)(?=\nDivisi[oó]n \d+ de |\nProductos\n|\Z)", texto, re.S):
        cuerpo = re.sub(r"\s+", " ", m.group(3)).strip()
        prods = []
        for pm in re.finditer(r"([a-záéíóúñ][\wáéíóúñ ,\-/]+?) \(" + NUM + r"%\), con (?:una )?incidencia de " + NUM + r"pp", cuerpo, re.I):
            prods.append({"producto": pm.group(1).strip(" ,").split(", ")[-1].strip(), "var_m": _n(pm.group(2)), "incidencia": _n(pm.group(3))})
        out.append({"division": int(m.group(1)), "nombre": m.group(2).strip(), "texto": cuerpo, "productos": prods})
    return out


def mes_del_boletin(texto: str, nombre: str = "") -> str | None:
    m = re.search(r"(" + "|".join(MESES) + r")[ -](20\d\d)", nombre.lower()) or re.search(r"[Vv]ariaci[oó]n mensual (" + "|".join(MESES) + r") (20\d\d)", texto, re.I)
    if not m:
        m = re.search(r"En (" + "|".join(MESES) + r") (?:de )?(20\d\d)", texto, re.I)
    if not m:
        return None
    return f"{m.group(2)}-{MESES.index(m.group(1).lower()) + 1:02d}-01"


def leer(pdf: bytes | Path, nombre: str = "") -> dict | None:
    t = _texto(pdf)
    mes = mes_del_boletin(t, nombre)
    prods = productos_destacados(t)
    if not mes or not prods:
        return None
    return {"mes": mes, "destacados": prods, "divisiones": por_division(t)}


def bajar_boletin(anio: int, mes: int) -> bytes | None:
    try:
        r = requests.get(URL.format(a=anio, m=MESES[mes - 1]), timeout=40, headers={"User-Agent": "Mozilla/5.0"})
    except requests.RequestException:
        return None
    return r.content if r.ok and r.content[:4] == b"%PDF" else None


def main() -> None:
    previo = json.loads(SALIDA.read_text(encoding="utf-8"))["meses"] if SALIDA.exists() else []
    por_mes = {e["mes"]: e for e in previo}
    nuevos = []
    if len(sys.argv) > 1:
        for a in sys.argv[1:]:
            e = leer(Path(a), Path(a).name)
            if e:
                por_mes[e["mes"]] = e
                nuevos.append(e["mes"])
    else:
        hoy = date.today()
        for k in range(0, 5):  # los boletines vigentes: este mes y los 4 anteriores (el INE conserva unos tres)
            total = hoy.year * 12 + hoy.month - 1 - k
            a, m = divmod(total, 12)
            b = bajar_boletin(a, m + 1)
            if b:
                e = leer(b, f"{MESES[m]}-{a}")
                if e:
                    por_mes[e["mes"]] = e
                    nuevos.append(e["mes"])
    if not por_mes:
        print("IPC productos: no se pudo leer ningún boletín")
        return
    meses = [por_mes[k] for k in sorted(por_mes)]
    SALIDA.write_text(json.dumps({"actualizado": date.today().isoformat(), "fuente": "Boletín mensual del IPC, INE (https://www.ine.gob.cl/estadisticas-por-tema/precios-e-inflacion/indice-de-precios-al-consumidor)", "meses": meses},
                                 ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"IPC productos: {len(meses)} meses guardados; leídos ahora: {', '.join(nuevos) or 'ninguno'}")


if __name__ == "__main__":
    main()
