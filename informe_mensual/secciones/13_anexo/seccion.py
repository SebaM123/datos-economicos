"""Anexo: fuentes y método."""

from nucleo.lamina import Lamina, Tabla

FUENTES = [
    ["Actividad (IMACEC, PIB)", "Banco Central de Chile", "Mensual / trimestral"],
    ["Precios (IPC, IPP)", "INE", "Mensual"],
    ["Empleo y desempleo", "INE (ENE) vía Banco Central", "Mensual (trimestre móvil)"],
    ["Mercado (dólar, cobre, TPM)", "Banco Central de Chile", "Diaria"],
    ["Bolsas y VIX", "Yahoo Finance", "Diaria"],
    ["Mundo: EE.UU., tasas, Brent, dólar global, Europa", "FRED (BLS, BEA, Fed, BCE, Eurostat)", "Diaria / mensual"],
    ["Expectativas", "Banco Central (EEE y EOF)", "Mensual"],
    ["Cuentas fiscales y deuda", "Banco Central y Dipres", "Mensual / trimestral"],
    ["Fondos de pensiones", "Superintendencia de Pensiones, Banco Central, OCDE", "Mensual / trimestral / anual"],
    ["Matrices insumo-producto", "Banco Central de Chile", "Anual"],
    ["Catastro de inversión", "Corporación de Bienes de Capital (CBC)", "Trimestral (carga manual)"],
]


def construir(ctx):
    t = Tabla("Fuentes de datos", ["Tema", "Fuente", "Frecuencia"], FUENTES, anchos=[3.2, 4.2, 2.4], tam=10.5)
    puntos = [
        "Todos los datos son públicos y se congelan al cierre de cada edición, de modo que el informe se puede reproducir.",
        "Estimación de inversión: ecuaciones puente con importaciones de bienes de capital, ventana móvil de 40 trimestres sin la pandemia, banda de 80% (±1,28 error típico) y evaluación en tiempo real.",
        "PIB: regresión del crecimiento del IMACEC a h meses sobre el promedio de los últimos tres meses. Inflación: estacionalidad mensual más una tendencia que converge a las expectativas de los operadores. TPM: cambio a h meses según la TPM real de hoy (TPM menos expectativa de inflación). Todas se evalúan mes a mes desde 2016.",
        "Limitaciones: las estimaciones son simples (el cobre, la TPM, el dólar y el petróleo no mejoraron la predicción); la inversión de 2027 solo se contrasta con el catastro de la CBC (siete años de comparación), no es un modelo propio completo. Este informe es de elaboración propia y no constituye recomendación de inversión.",
    ]
    return [Lamina(titulo="Anexo: fuentes y método", puntos=puntos, tablas=[t], fuente="Elaboración propia.")]
