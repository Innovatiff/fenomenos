# Mapas de superficie de Fenómenos Media

La página herramientas-analisis consulta index.json de la rama superficie-datos.
El servicio revisa NOAA cada 30 minutos (GitHub puede retrasar las ejecuciones).
Las imágenes tienen nombres inmutables; el manifiesto se publica junto con ellas.
No requiere un ordenador personal encendido ni vuelve a publicar otras páginas.

Cuatro regiones: panorámica, México, Caribe y Atlántico tropical con Caribe oriental.
Cada región ofrece análisis y pronósticos +24, +48 y +72 h. Los ciclos pueden diferir
entre plazos; la página y las imágenes indican ciclo y validez. Los pronósticos se
fechan a partir del nombre del archivo oficial fechado, porque ciertos archivos
PGEN conservan fechas internas de plantillas antiguas.

En el análisis se conserva la geometría oficial: isobaras, frentes, vaguadas, ZCIT y vaguada
monzónica donde la fuente los incluya. TROPICAL_TROF identifica una onda tropical;
no se convierten vaguadas ordinarias en ondas ni se extrapolan sistemas ausentes.
Los pronósticos OPC pueden tener menos elementos tropicales que el análisis.
Por eso, las isobaras pronosticadas se calculan del campo de presión al nivel del
mar del GFS oficial de NOAA/NCEP a 0.25°, para TODA la región (intervalo 2 hPa).
Se descargan también temperatura a 2 m y componentes del viento a 10 m desde
NOMADS. Se verifican en el GRIB las fechas de ciclo y validez, unidades, niveles,
coincidencia de rejillas, integridad y cobertura hasta el ecuador. Los valores
puntuales del pronóstico son muestras de la rejilla, no estaciones futuras.
Los frentes y ejes tropicales siguen siendo los de OPC para la misma hora; no
se superponen sus isobaras ni sus centros de presión al campo distinto de GFS.
Si GFS falta o no supera la validación no se publica un nuevo mapa incompleto.
Las etiquetas regionales de presión proceden de su propia curva oficial.

El análisis incorpora observaciones AWC/NDBC de hasta dos horas de antigüedad,
separando su hora de la del análisis. La presión METAR se lee de SLP, nunca QNH.
Los pronósticos no incorporan observaciones actuales. Campos ausentes se omiten.

Si un plazo falla, conserva su último mapa y fecha. La página advierte de productos
desactualizados: análisis después de 12 h; pronóstico al vencer o tras 36 h desde
su ciclo. Errores y tipos de líneas omitidos quedan registrados en index.json.

Ejecutar: `pip install -r scripts/superficie/requirements.txt`, después
`python scripts/superficie/publicar.py --output /ruta/de/datos`.
Pruebas: `python -m unittest discover -s scripts/superficie -v`.
Fuentes: https://ftp.opc.ncep.noaa.gov/pgen/,
https://nomads.ncep.noaa.gov/, https://aviationweather.gov/data/api/
y https://www.ndbc.noaa.gov/data/latest_obs/latest_obs.txt.
