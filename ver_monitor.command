#!/bin/bash
# Doble clic en Finder: abre el Monitor (con la pestaña «Informe mensual») en tu navegador, solo en tu computador.
# (El Monitor no se puede abrir haciendo doble clic en index.html: el navegador bloquea la carga de los datos; por eso este servidor local.)
cd "$(dirname "$0")/docs/monitor" || exit 1
if [ -x ../../.venv/bin/python ]; then PY=../../.venv/bin/python; else PY=python3; fi
# primer puerto libre desde 8794
PUERTO=$("$PY" - <<'PY'
import socket
for p in range(8794, 8820):
    s = socket.socket()
    try:
        s.bind(("127.0.0.1", p)); s.close(); print(p); break
    except OSError:
        s.close()
PY
)
(sleep 1 && open "http://localhost:$PUERTO/#/informe") &
echo "Monitor en http://localhost:$PUERTO  (cierra esta ventana para apagarlo)"
"$PY" -m http.server "$PUERTO" --bind 127.0.0.1
