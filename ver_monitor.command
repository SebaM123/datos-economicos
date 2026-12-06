#!/bin/bash
# Doble clic en Finder: abre el Monitor (con la pestaña «Informe mensual») en tu navegador, solo en tu computador.
cd "$(dirname "$0")/docs/monitor"
PUERTO=8794
(sleep 1 && open "http://localhost:$PUERTO/#/informe") &
echo "Monitor en http://localhost:$PUERTO  (cierra esta ventana para apagarlo)"
python3 -m http.server $PUERTO
