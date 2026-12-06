"""Publica una edición del informe en la pestaña «Informe mensual» del Monitor: python publicar_monitor.py --mes 2026-12

Convierte las láminas del PDF en imágenes (docs/monitor/informe/AAAA-MM/), copia el PDF y el PPTX y actualiza docs/monitor/data/informe.json, que lista todas las ediciones
(la más reciente primero). Primero hay que construir la edición con construir.py. Los archivos quedan en docs/monitor, que es lo que sirve GitHub Pages.
"""

import argparse
import json
import shutil
from datetime import date
from pathlib import Path

import fitz

from nucleo.textos import MESES

RAIZ = Path(__file__).resolve().parent
MONITOR = RAIZ.parent / "docs" / "monitor"
DPI = 110


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--mes", required=True)
    a = ap.parse_args()
    origen = RAIZ / "salida" / a.mes
    pdf, pptx = origen / f"Panorama_Economico_{a.mes}.pdf", origen / f"Panorama_Economico_{a.mes}.pptx"
    laminas = json.loads((origen / "laminas.json").read_text(encoding="utf-8"))
    destino = MONITOR / "informe" / a.mes
    if destino.exists():
        shutil.rmtree(destino)
    destino.mkdir(parents=True)
    doc = fitz.open(pdf)
    assert len(doc) == len(laminas), f"El PDF tiene {len(doc)} páginas y laminas.json {len(laminas)}: reconstruye la edición"
    paginas = []
    for i, (pagina, lam) in enumerate(zip(doc, laminas), start=1):
        nombre = f"pagina-{i:02d}.png"
        pagina.get_pixmap(dpi=DPI).save(destino / nombre)
        paginas.append({"archivo": nombre, "titulo": lam["titulo"], "seccion": lam["seccion"]})
    shutil.copy(pdf, destino / pdf.name)
    shutil.copy(pptx, destino / pptx.name)
    edicion = json.loads((origen.parent.parent / "datos" / a.mes / "edicion.json").read_text(encoding="utf-8"))
    anio, mes = a.mes.split("-")
    entrada = {"mes": a.mes, "nombre": f"{MESES[int(mes) - 1].capitalize()} de {anio}", "datos_al": edicion["congelado"], "pdf": f"informe/{a.mes}/{pdf.name}", "pptx": f"informe/{a.mes}/{pptx.name}",
               "paginas": [{**p, "archivo": f"informe/{a.mes}/{p['archivo']}"} for p in paginas]}
    ruta = MONITOR / "data" / "informe.json"
    previas = json.loads(ruta.read_text(encoding="utf-8"))["ediciones"] if ruta.exists() else []
    ediciones = sorted([e for e in previas if e["mes"] != a.mes] + [entrada], key=lambda e: e["mes"], reverse=True)
    ruta.write_text(json.dumps({"actualizado": date.today().isoformat(), "ediciones": ediciones}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    peso = sum(f.stat().st_size for f in destino.iterdir()) / 1e6
    print(f"Publicado {a.mes} en el Monitor: {len(paginas)} láminas, {peso:.1f} MB en {destino}")


if __name__ == "__main__":
    main()
