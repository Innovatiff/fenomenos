# Mapas de superficie de Fenómenos Media

La página herramientas-analisis ofrece cuatro análisis con diseño propio:
panorámica, México, Caribe y Atlántico tropical con Caribe oriental.
Usa datos vectoriales oficiales NOAA/NWS OPC, NHC y WPC, con isobaras, frentes,
vaguadas, ZCIT y vaguada monzónica donde estén incluidos.
TROPICAL_TROF identifica las ondas tropicales; las vaguadas comunes no se
convierten en ondas. Las etiquetas regionales proceden de su curva oficial.
Costas y fronteras: Natural Earth.

Los pronósticos +24, +48 y +72 h se muestran como gráficos oficiales NHC/TAFB,
completos y con sus fechas impresas. No se generan a partir de GFS.
El gráfico atlántico cubre el Caribe, golfo de México y Atlántico tropical
occidental. México y panorámica incluyen además el gráfico oficial del Pacífico
oriental para la costa occidental mexicana. Los gráficos mantienen su encuadre
oficial; no son cuatro recortes distintos del pronóstico.

El análisis incorpora observaciones AWC/NDBC de hasta dos horas de antigüedad,
separando su hora de la del análisis. Presión METAR desde SLP, nunca QNH.
Campos ausentes se omiten. No se añaden observaciones futuras a pronósticos.

El servicio genera únicamente los cuatro análisis y publica index.json junto
con PNG de nombre inmutable en la rama superficie-datos. Revisa NOAA cada
30 minutos (GitHub puede retrasar ejecuciones). La página consulta novedades
cada cinco minutos, incluidos los enlaces oficiales NHC. No depende de un Mac
encendido ni genera publicaciones en otras páginas.

Si falla el análisis, conserva la última imagen con su fecha. La página avisa
si supera 12 h de antigüedad. Los gráficos oficiales conservan sus fechas
impresas: se solicita la última imagen disponible, no se infiere su validez de
la hora de descarga. No hay sustitución silenciosa por modelos.

Ejecutar: `pip install -r scripts/superficie/requirements.txt`, después
`python scripts/superficie/publicar.py --output /ruta/de/datos`.
Pruebas: `python -m unittest discover -s scripts/superficie -v`.

Fuentes: https://ftp.opc.ncep.noaa.gov/pgen/,
https://www.nhc.noaa.gov/marine_forecasts.shtml,
https://aviationweather.gov/data/api/ y
https://www.ndbc.noaa.gov/data/latest_obs/latest_obs.txt.
