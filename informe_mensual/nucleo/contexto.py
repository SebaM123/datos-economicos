"""Acceso a los datos congelados de una edición. Las secciones solo leen de aquí, nunca de otras carpetas del proyecto."""

import gzip
import json
from functools import cached_property
from pathlib import Path

import pandas as pd

RAIZ = Path(__file__).resolve().parents[1]


class Contexto:
    def __init__(self, mes: str):
        self.mes = mes  # "AAAA-MM"
        self.dir = RAIZ / "datos" / mes
        if not (self.dir / "edicion.json").exists():
            raise FileNotFoundError(f"La edición {mes} no tiene datos congelados en {self.dir}. Corre: python construir.py --mes {mes} --congelar")
        self.edicion = json.loads((self.dir / "edicion.json").read_text(encoding="utf-8"))
        self._cache: dict = {}

    def json(self, nombre: str, directorio: Path | None = None):
        d = directorio or self.dir
        clave = (str(d), nombre)
        if clave not in self._cache:
            with gzip.open(d / f"{nombre}.json.gz", "rt", encoding="utf-8") as f:
                self._cache[clave] = json.load(f)
        return self._cache[clave]

    # ---- series
    def serie(self, id_: str) -> pd.Series:
        s = self.json(f"series__{id_}")
        return pd.Series([v for _, v in s["datos"]], index=pd.to_datetime([f for f, _ in s["datos"]]), name=id_, dtype=float)

    def externo(self, id_: str) -> pd.Series:
        """Serie internacional congelada con nucleo/externos.py (FRED y Yahoo)."""
        s = self.json("externos")[id_]
        return pd.Series([v for _, v in s["datos"]], index=pd.to_datetime([f for f, _ in s["datos"]]), name=id_, dtype=float)

    def cuentas(self) -> pd.DataFrame:
        """Cuentas nacionales trimestrales (volumen encadenado): una columna por componente del gasto, índice = inicio del trimestre."""
        d = self.json("cuentas")
        return pd.DataFrame({k: pd.Series([v for _, v in s["datos"]], index=pd.to_datetime([f for f, _ in s["datos"]]), dtype=float) for k, s in d.items()})

    def resumen(self, id_: str) -> dict:
        """Entrada de la serie en el índice del Monitor: último valor, valor previo, variación, etc."""
        for s in self.json("indice")["series"]:
            if s["id"] == id_:
                return s
        raise KeyError(id_)

    def ultimo(self, id_: str) -> tuple[str, float]:
        r = self.resumen(id_)["ultimo"]
        return r["fecha"], r["valor"]

    def grafico(self, id_: str) -> dict:
        return self.json(f"graficos__{id_}")

    # ---- edición anterior (para mostrar revisiones «Previo / Actual»)
    @cached_property
    def previa(self) -> "Contexto | None":
        anteriores = sorted(d.name for d in (RAIZ / "datos").iterdir() if d.is_dir() and d.name < self.mes)
        return Contexto(anteriores[-1]) if anteriores else None

    @property
    def fecha_corte(self) -> str:
        return self.edicion["congelado"]
