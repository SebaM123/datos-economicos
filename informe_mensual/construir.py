"""Arma el informe mensual: python construir.py --mes 2026-12 [--congelar] [--seccion 03]

  --congelar   copia los datos actuales del Monitor a datos/AAAA-MM/ (hay que hacerlo al comenzar cada edición; después la edición se reconstruye idéntica)
  --seccion N  construye solo la sección que parte con N (por ejemplo 03) y la deja en salida/AAAA-MM/parciales/
Cada carpeta de secciones/ tiene un seccion.py con la función construir(contexto) -> lista de láminas. El orden es el del nombre de la carpeta;
para dejar una sección afuera basta con anteponer un guion bajo a su carpeta (por ejemplo _08_ahorro).
"""

import argparse
import json
import importlib.util
import sys
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
sys.path.insert(0, str(RAIZ))

from config import estilo as E  # noqa: E402
from nucleo.contexto import Contexto  # noqa: E402
from nucleo.congelar import congelar  # noqa: E402
from nucleo.lamina import Lamina  # noqa: E402
from nucleo.render_pdf import construir_pdf  # noqa: E402
from nucleo.render_pptx import construir_pptx  # noqa: E402
from nucleo.textos import MESES  # noqa: E402


def cargar_seccion(carpeta: Path):
    spec = importlib.util.spec_from_file_location(f"seccion_{carpeta.name}", carpeta / "seccion.py")
    mod = importlib.util.module_from_spec(spec)
    sys.path.insert(0, str(carpeta))
    spec.loader.exec_module(mod)
    return mod


def secciones_activas(filtro: str | None = None) -> list[Path]:
    todas = sorted(p for p in (RAIZ / "secciones").iterdir() if p.is_dir() and (p / "seccion.py").exists() and not p.name.startswith("_"))
    return [p for p in todas if p.name.startswith(filtro)] if filtro else todas


def portada(ctx: Contexto) -> Lamina:
    anio, mes = ctx.mes.split("-")
    return Lamina(tipo="portada", titulo=E.TITULO_INFORME, subtitulo=f"{E.SUBTITULO_INFORME} · {MESES[int(mes) - 1].capitalize()} de {anio}",
                  puntos=[f"Datos disponibles al {ctx.fecha_corte}", E.AUTOR])


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--mes", default=date.today().strftime("%Y-%m"))
    ap.add_argument("--congelar", action="store_true")
    ap.add_argument("--seccion")
    a = ap.parse_args()
    if a.congelar:
        d = congelar(a.mes)
        print(f"Datos congelados en {d}")
    ctx = Contexto(a.mes)
    laminas = [] if a.seccion else [portada(ctx)]
    for carpeta in secciones_activas(a.seccion):
        mod = cargar_seccion(carpeta)
        nuevas = mod.construir(ctx)
        for l in nuevas:
            l.seccion = carpeta.name
        laminas += nuevas
        print(f"  {carpeta.name}: {len(nuevas)} lámina(s)")
    salida = RAIZ / "salida" / a.mes / ("parciales" if a.seccion else "")
    salida.mkdir(parents=True, exist_ok=True)
    base = f"Panorama_Economico_{a.mes}" if not a.seccion else f"seccion_{a.seccion}"
    construir_pptx(laminas, salida / f"{base}.pptx", salida / "graficos" if not a.seccion else salida / f"graficos_{a.seccion}", f"{E.TITULO_INFORME} {a.mes}")
    construir_pdf(laminas, salida / f"{base}.pdf", salida / "graficos" if not a.seccion else salida / f"graficos_{a.seccion}")
    if not a.seccion:  # índice de láminas para publicar_monitor.py
        (salida / "laminas.json").write_text(json.dumps([{"titulo": l.titulo, "seccion": l.seccion, "tipo": l.tipo} for l in laminas], ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Listo: {salida / (base + '.pptx')} y .pdf ({len(laminas)} láminas)")


if __name__ == "__main__":
    main()
