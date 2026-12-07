# Informe mensual «Panorama Económico de Chile»

Genera, a partir de los datos del Monitor, una presentación mensual (PPTX editable + PDF) con el mismo diseño en ambos formatos.
Los datos de cada edición se **congelan** en `datos/AAAA-MM/`, así que una edición se puede reconstruir idéntica aunque el Monitor siga actualizándose.

## Uso

```bash
cd informe_mensual
/opt/anaconda3/bin/python3 construir.py --mes 2026-12 --congelar   # 1) copia los datos vigentes del Monitor a datos/2026-12/
/opt/anaconda3/bin/python3 construir.py --mes 2026-12              # 2) arma salida/2026-12/Panorama_Economico_2026-12.pptx y .pdf
/opt/anaconda3/bin/python3 construir.py --mes 2026-12 --seccion 03 # una sola sección (salida/AAAA-MM/parciales/)
```

`--congelar` también baja los datos internacionales que el Monitor no guarda (`nucleo/externos.py`: FRED y Yahoo Finance); necesita `FRED_API_KEY` en el `.env` del proyecto. Si una serie falla, se avisa y el informe sigue sin ella.
Antes de congelar, correr el pipeline del Monitor (`app/exportar_monitor.py`) para que `docs/monitor/data` esté al día.
Dependencias: `pip install -r requirements.txt` (python-pptx, matplotlib, pandas, numpy).

## Automático (GitHub Actions)

`.github/workflows/informe_mensual.yml` arma y publica la edición sola: corre del 9 al 20 de cada mes y construye la edición del mes en cuanto el IPC del mes anterior está en el Monitor
(`decidir_edicion.py`); si la edición ya existe, termina sin hacer nada. Congela los datos, arma PDF y PowerPoint, los publica en la pestaña «Informe mensual» y hace commit. Se puede lanzar a mano desde la
pestaña Actions de GitHub («Run workflow», con mes opcional y la casilla «forzar»). Necesita el secreto `FRED_API_KEY`, que ya usa el resto del proyecto.
Lo único manual: actualizar `datos_manuales/cbc.json` cada trimestre (ver más abajo); si se olvida, la lámina del catastro muestra su fecha de corte.

## Estructura

| Carpeta | Contenido |
|---|---|
| `config/estilo.py` | Colores, tamaños, título del informe |
| `estimaciones/` | Modelos propios: `pib.py` (IMACEC → PIB anual), `inflacion.py` (IPC), `tpm.py` (política monetaria), `resultados.py` (estimaciones y bandas por edición); cada módulo documenta su método y su backtest |
| `nucleo/` | Motor: `lamina.py` (descripción de una lámina), `layout.py`, `render_pptx.py`, `render_pdf.py`, `graficos.py`, `textos.py` (formato es-CL), `contexto.py` (acceso a los datos congelados y a la edición anterior), `congelar.py` |
| `secciones/NN_nombre/seccion.py` | Una carpeta por componente; cada una define `construir(ctx) -> list[Lamina]` |
| `datos/AAAA-MM/` | Datos congelados de cada edición (`.json.gz`) |
| `salida/AAAA-MM/` | PPTX, PDF y gráficos generados (no se versiona) |
| `referencias/` | Informes de otros para inspirarse (no se versiona) |

Secciones: 01 resumen · 02 actividad · 03 inversión (estimación propia) · 04 precios · 05 empleo · 06 mercado · 07 mundo · 08 fiscal · 09 ahorro previsional · 10 cadenas (MIP) · 11 calendario · 12 proyecciones · 13 anexo.

## Agregar, quitar o cambiar secciones

- Nueva sección: crear `secciones/NN_nombre/seccion.py` con `construir(ctx)`. Se incluye sola, en orden de nombre.
- Desactivar una sección: renombrar la carpeta con `_` al inicio.
- Un dato nuevo: agregarlo a `ARCHIVOS` o `SERIES` en `nucleo/congelar.py` y volver a congelar.
- Cada lámina lleva un título que dice la conclusión, 3 viñetas con cifras y gráficos o una tabla; el texto sale de los datos, no se escribe a mano.

## Datos manuales

`datos_manuales/cbc.json`: serie anual de inversión estimada por la CBC (público: reporte Power BI enlazado en las notas de `home.cbc.cl/noticias`). Se actualiza a mano cada trimestre, cuando la CBC publica un nuevo catastro (febrero, mayo, agosto y noviembre aproximadamente): copiar los totales anuales, el corte y la inversión por sector y año (`sectores_por_anio`: se leen exactos del reporte Power BI, cada segmento del gráfico trae su valor), mover la versión anterior a `versiones_anteriores` (así se arma la historia de revisiones por sector) y volver a congelar. El archivo registra fuente, fecha de captura y las verificaciones hechas.

## Notas

- Las ediciones se numeran por el mes de publicación; «Edición anterior» en la tabla de proyecciones aparece desde la segunda edición.
- Es un producto propio con datos públicos. Si se va a circular fuera del ámbito personal, revisar las políticas de la institución donde se trabaje (no usar plantillas, marca ni datos internos).
- Pendiente: consumo, gasto público y exportaciones, y datos de actividad de China (sin fuente abierta confiable por ahora).
