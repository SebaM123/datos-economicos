"""Datos internacionales que el Monitor no guarda (tasas, dólar global, Brent, Europa, bolsas del mundo).

Se bajan de FRED (necesita FRED_API_KEY en el .env del proyecto o en el entorno) y de Yahoo Finance al congelar la edición, y se guardan en
datos/AAAA-MM/externos.json.gz. Después las secciones solo leen el archivo congelado. Si una fuente falla, se omite esa serie y se avisa.
"""

import os
from datetime import date, timedelta
from pathlib import Path

import requests

RAIZ = Path(__file__).resolve().parents[2]
FRED = {  # id: (código FRED, nombre)
    "ust10": ("DGS10", "Bono del Tesoro de EE.UU. a 10 años (%)"),
    "ust2": ("DGS2", "Bono del Tesoro de EE.UU. a 2 años (%)"),
    "curva_10_2": ("T10Y2Y", "Pendiente de la curva 10 años menos 2 años (pp)"),
    "dolar_global": ("DTWEXBGS", "Índice del dólar frente a las monedas de sus socios comerciales"),
    "brent": ("DCOILBRENTEU", "Petróleo Brent (US$ por barril)"),
    "spread_hy": ("BAMLH0A0HYM2", "Diferencial de bonos corporativos de alto riesgo EE.UU. (pp)"),
    "bce_depo": ("ECBDFR", "Tasa de depósito del Banco Central Europeo (%)"),
    "hicp_euro": ("CP0000EZ19M086NEST", "Inflación de la zona euro, índice armonizado (nivel)"),
    "pib_euro": ("CLVMNACSCAB1GQEA19", "PIB real de la zona euro (nivel)"),
    "prod_industrial_eeuu": ("IPMANSICS", "Producción manufacturera de EE.UU. (índice)"),
    "brent_mensual": ("MCOILBRENTEU", "Petróleo Brent, promedio mensual (US$ por barril), historia larga", "2009-01-01"),
    "confianza_consumidor_eeuu": ("UMCSENT", "Confianza del consumidor de EE.UU. (U. de Michigan)"),
    # China: FRED discontinuó el PIB, la producción industrial, las ventas minoristas y el IPC; estas son las series de China que siguen vigentes
    "china_indicador_lider": ("CHNLOLITOAASTSAM", "China: indicador líder compuesto de la OCDE (100 = tendencia)", "2015-01-01"),
    "china_confianza_industria": ("CHNBSCICP02STSAM", "China: confianza de la industria manufacturera (OCDE, encuesta)", "2015-01-01"),
    "china_importaciones": ("XTIMVA01CNM667S", "China: importaciones de bienes, US$ (desestacionalizadas)", "2019-01-01"),
    "china_exportaciones": ("XTEXVA01CNM667S", "China: exportaciones de bienes, US$ (desestacionalizadas)", "2019-01-01"),
    "china_vivienda_real": ("QCNR628BIS", "China: precios reales de la vivienda (BIS, índice trimestral)", "2015-01-01"),
    "china_yuan": ("DEXCHUS", "Yuan por dólar", "2023-01-01"),
}
YAHOO = {"euro_stoxx": ("^STOXX50E", "Euro Stoxx 50"), "nikkei": ("^N225", "Nikkei 225 (Japón)"), "shanghai": ("000001.SS", "Shanghai Composite (China)"), "emergentes": ("EEM", "ETF de bolsas emergentes (MSCI EM)")}


def _clave_fred() -> str | None:
    if os.environ.get("FRED_API_KEY"):
        return os.environ["FRED_API_KEY"]
    env = RAIZ / ".env"
    if env.exists():
        for linea in env.read_text(encoding="utf-8").splitlines():
            if linea.startswith("FRED_API_KEY="):
                return linea.split("=", 1)[1].strip().strip("'\"")
    return None


def _fred(codigo: str, clave: str, desde: str) -> list:
    r = requests.get("https://api.stlouisfed.org/fred/series/observations", params={"series_id": codigo, "api_key": clave, "file_type": "json", "observation_start": desde}, timeout=60)
    r.raise_for_status()
    return [[o["date"], float(o["value"])] for o in r.json()["observations"] if o["value"] not in (".", "")]


def _yahoo(ticker: str, desde: str) -> list:
    import yfinance as yf
    h = yf.Ticker(ticker).history(start=desde)["Close"].dropna()
    return [[f.date().isoformat(), round(float(v), 4)] for f, v in h.items()]


def bajar() -> dict:
    desde = (date.today() - timedelta(days=365 * 3)).isoformat()
    salida, clave = {}, _clave_fred()
    for id_, (codigo, nombre, *largo) in FRED.items():
        try:
            if not clave:
                raise RuntimeError("falta FRED_API_KEY")
            salida[id_] = {"nombre": nombre, "fuente": "FRED (Reserva Federal de St. Louis)", "datos": _fred(codigo, clave, largo[0] if largo else desde)}
        except Exception as e:
            print(f"  externos: no se pudo bajar {id_} ({type(e).__name__}: {e})")
    for id_, (ticker, nombre) in YAHOO.items():
        try:
            salida[id_] = {"nombre": nombre, "fuente": "Yahoo Finance", "datos": _yahoo(ticker, desde)}
        except Exception as e:
            print(f"  externos: no se pudo bajar {id_} ({type(e).__name__}: {e})")
    return salida
