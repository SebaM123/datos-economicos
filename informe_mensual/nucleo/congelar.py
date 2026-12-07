"""Congela los datos de una edición: copia (comprimidos) los archivos del Monitor que usa el informe, para que la edición se pueda reconstruir idéntica en el futuro."""

import gzip
import json
import shutil
import subprocess
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
MONITOR = RAIZ / "docs" / "monitor" / "data"
# Archivos completos del Monitor
ARCHIVOS = ["indice", "calendario", "nowcast_inversion", "balance", "deuda", "pensiones", "mip", "presupuesto", "laboral", "meta"]
# Series individuales (docs/monitor/data/series/<id>.json) y gráficos compuestos (graficos/<id>.json)
SERIES = [
    "imacec_interanual", "imacec_no_minero_interanual", "imacec_minero_interanual", "ipc_mensual", "ipc_interanual", "ipc_subyacente_interanual", "ipp_interanual",
    "desempleo", "ocupados_interanual", "desocupados_interanual", "fuerza_trabajo_interanual", "masa_salarial_real_interanual", "remuneraciones_real_interanual",
    "tipo_cambio", "cobre_precio", "ipsa", "sp500", "vix", "tpm", "eee_pib_actual", "eee_pib_proximo", "eof_inflacion_12m", "eof_tpm_proxima_reunion",
    "eof_tipo_cambio_7d", "eeuu_inflacion", "eeuu_desempleo", "eeuu_fed_limite_superior", "pib_real_interanual", "eeuu_empleo_no_agricola", "imacec_indice", "tpm_real", "imacec_minero_sa_mensual", "imacec_no_minero_sa_mensual", "eeuu_pce_interanual", "eeuu_pib_trimestral", "cobre_precio_interanual",
]
GRAFICOS = ["contribuciones_imacec"]


def _gz(origen: Path, destino: Path) -> None:
    with open(origen, "rb") as f, gzip.open(destino, "wb", compresslevel=9) as g:
        shutil.copyfileobj(f, g)


def congelar(mes: str, directorio: Path | None = None) -> Path:
    destino = directorio or RAIZ / "informe_mensual" / "datos" / mes
    destino.mkdir(parents=True, exist_ok=True)
    for a in ARCHIVOS:
        _gz(MONITOR / f"{a}.json", destino / f"{a}.json.gz")
    for s in SERIES:
        _gz(MONITOR / "series" / f"{s}.json", destino / f"series__{s}.json.gz")
    for g in GRAFICOS:
        _gz(MONITOR / "graficos" / f"{g}.json", destino / f"graficos__{g}.json.gz")
    if (RAIZ / "informe_mensual" / "datos_manuales" / "cbc.json").exists():
        _gz(RAIZ / "informe_mensual" / "datos_manuales" / "cbc.json", destino / "cbc.json.gz")
    from nucleo import externos
    datos_ext = externos.bajar()
    if datos_ext:
        with gzip.open(destino / "externos.json.gz", "wt", encoding="utf-8") as f:
            json.dump(datos_ext, f, ensure_ascii=False, separators=(",", ":"))
    from nucleo import cuentas
    cn = cuentas.bajar()
    if cn:
        with gzip.open(destino / "cuentas.json.gz", "wt", encoding="utf-8") as f:
            json.dump(cn, f, ensure_ascii=False, separators=(",", ":"))
    try:
        commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=RAIZ, capture_output=True, text=True).stdout.strip()
    except Exception:
        commit = ""
    (destino / "edicion.json").write_text(json.dumps({"mes": mes, "congelado": date.today().isoformat(), "commit": commit}, ensure_ascii=False), encoding="utf-8")
    return destino
