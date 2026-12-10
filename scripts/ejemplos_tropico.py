#!/usr/bin/env python3
"""Genera data/tropico-ejemplos.json: dos momentos reales del archivo del NHC para
mostrar el laboratorio de Huracanes Caribe con actividad fuera de temporada.

Uso (solo cuando se quiera rehacer el archivo; no corre en Netlify):
  python3 scripts/ejemplos_tropico.py CARPETA_CON_DESCARGAS
La carpeta debe tener: gtwo21.zip (202510210600_gtwo.zip), twosat21.txt,
gtwo.zip (202510280600_gtwo.zip), twosat.txt, m028.zip (al132025_5day_028.zip),
fcst.zip (al132025_fcst_028.zip) y bt.dat (bal132025.dat); para la baja EP96:
gtwo-ep96.zip (202611090000_gtwo.zip), twosep-ep96.txt (TWOSEP.202611082334.txt) y
gtwo-ep96-AAAAMMDDHHMM.zip con perspectivas anteriores. Todos del NHC.
Necesita pyshp.
"""
import io, json, re, sys, zipfile
from pathlib import Path
import shapefile

ROOT = Path(__file__).resolve().parents[1]


def capa(zpath, contiene):
    zf = zipfile.ZipFile(zpath)
    nombres = [x for x in zf.namelist() if contiene in x and x.endswith(".shp")]
    if not nombres:
        return []
    b = nombres[0][:-4]
    r = shapefile.Reader(shp=io.BytesIO(zf.read(b + ".shp")), dbf=io.BytesIO(zf.read(b + ".dbf")))
    campos = [f[0] for f in r.fields[1:]]
    return [(dict(zip(campos, rec)), sh.__geo_interface__) for rec, sh in zip(r.records(), r.shapes())]


def redondear(g):
    def rd(c):
        if isinstance(c, (list, tuple)) and c and isinstance(c[0], (int, float)):
            return [round(c[0], 3), round(c[1], 3)]
        return [rd(x) for x in c]
    return {"type": g["type"], "coordinates": rd(g["coordinates"])}


def texto_two(path):
    t = Path(path).read_text(errors="ignore")
    emitida = re.search(r"^\s*(\d{3,4} [AP]M [A-Z]{3} .+ de \d{4})\s*$", t, re.M)
    ini = re.search(r"Para el (Atl|Pac)", t)
    fin = t.find("$$")
    bloque = t[ini.start() if ini else 0: fin if fin > 0 else None]
    parrafos = [" ".join(p.split()) for p in re.split(r"\n\s*\n", bloque) if p.strip() and not p.strip().startswith("&&")]
    return {"emitida": emitida.group(1) if emitida else None, "parrafos": parrafos}


def zonas(zpath):
    areas, puntos, lineas = capa(zpath, "gtwo_areas"), capa(zpath, "gtwo_points"), capa(zpath, "gtwo_lines")
    out = []
    for rec, g in areas:
        clave = (rec["BASIN"], rec["AREA"])
        x = next((p for r, p in puntos if (r["BASIN"], r["AREA"]) == clave), None)
        m = next((l for r, l in lineas if (r["BASIN"], r["AREA"]) == clave), None)
        out.append({"cuenca": rec["BASIN"], "area": rec["AREA"], "p2": int(rec["PROB2DAY"].rstrip("%")), "p7": int(rec["PROB7DAY"].rstrip("%")),
                    "x": [round(x["coordinates"][1], 2), round(x["coordinates"][0], 2)] if x else None,
                    "poligono": redondear(g), "movimiento": redondear(m) if m else None})
    return out


def lat_lon(v):
    n = int(v[:-1]) / 10
    return -n if v[-1] in "SW" else n


def melissa(carpeta):
    pts = capa(carpeta / "m028.zip", "_5day_pts")
    pron = [{"tau": r["TAU"], "lat": round(g["coordinates"][1], 2), "lon": round(g["coordinates"][0], 2), "kt": r["MAXWIND"], "racha": r["GUST"],
             "pres": None if r["MSLP"] >= 9000 else r["MSLP"], "tipo": r["DVLBL"], "fecha": r["FLDATELBL"]} for r, g in pts]
    actual = pts[0][0]
    pasado, vistos = [], set()
    for linea in (carpeta / "bt.dat").read_text().splitlines():
        c = [x.strip() for x in linea.split(",")]
        if c[2] in vistos or c[2] > "2025102806":
            continue
        vistos.add(c[2])
        pasado.append([f"{c[2][:4]}-{c[2][4:6]}-{c[2][6:8]}T{c[2][8:10]}:00Z", lat_lon(c[6]), lat_lon(c[7]), int(c[8]), int(c[9]), c[10]])
    avisos = [{"tipo": r["TCWW"], "geometria": redondear(g)} for r, g in capa(carpeta / "m028.zip", "_ww_wwlin")]
    radios = [{"kt": r["RADII"], "geometria": redondear(g)} for r, g in capa(carpeta / "fcst.zip", "initialradii")]
    cono = capa(carpeta / "m028.zip", "_5day_pgn")[0][1]
    return {"id": "al132025", "nombre": "Melissa", "cuenca": "AL", "clase": "HU", "kt": actual["MAXWIND"], "racha": actual["GUST"], "pres": actual["MSLP"],
            "lat": pron[0]["lat"], "lon": pron[0]["lon"], "dir": 22.5, "vel_kmh": 11,
            "aviso": {"num": actual["ADVISNUM"], "fecha": "2025-10-28T09:00:00Z"},
            "enlaces": {"publico": "https://www.nhc.noaa.gov/archive/2025/al13/al132025.public.028.shtml", "discusion": "https://www.nhc.noaa.gov/archive/2025/al13/al132025.discus.028.shtml"},
            "cono": redondear(cono), "pronostico": pron, "pasado": pasado, "avisos": avisos, "radios": radios}


def ep96(carpeta):
    """Baja EP96 frente a Nicaragua (8 nov 2026). El NHC no archiva el ATCF de los
    invests: las posiciones anteriores son las de la ✕ en perspectivas previas."""
    zs = [z for z in zonas(carpeta / "gtwo-ep96.zip") if z["cuenca"] == "Pacific"]
    pasado = []
    for f in sorted(carpeta.glob("gtwo-ep96-2*.zip")):
        t = f.stem.split("-")[-1]
        ant = [z for z in zonas(f) if z["cuenca"] == "Pacific" and z["x"]]
        if ant and zs and zs[0]["x"]:
            x = min(ant, key=lambda z: (z["x"][0] - zs[0]["x"][0]) ** 2 + (z["x"][1] - zs[0]["x"][1]) ** 2)["x"]
            pasado.append([f"{t[:4]}-{t[4:6]}-{t[6:8]}T{t[8:10]}:00Z", x[0], x[1], None, None, "TWO"])
    x = zs[0]["x"]
    pasado.append(["2026-11-09T00:00Z", x[0], x[1], None, None, "TWO"])
    return zs, [{"id": "EP96", "cuenca": "EP", "lat": x[0], "lon": x[1], "hora": "2026-11-09T00:00:00Z", "tipo": "LO", "kt": None, "pres": None,
                 "pasado": pasado, "fuente_pasado": "posiciones de la perturbación en las perspectivas anteriores del NHC"}]


def main():
    carpeta = Path(sys.argv[1])
    salida = {"fuente": "Archivo público del Centro Nacional de Huracanes (NHC/NOAA)", "ejemplos": [
        {"clave": "al98-2025", "titulo": "Perturbación AL98 en el Caribe central", "fecha": "2025-10-21T05:39:00Z",
         "nota": "Dos días antes de que se formara la tormenta tropical Melissa.", "zonas": zonas(carpeta / "gtwo21.zip"),
         "ciclones": [], "invests": [], "textos": {"AL": texto_two(carpeta / "twosat21.txt")}},
        {"clave": "melissa-2025", "titulo": "Huracán Melissa sobre Jamaica", "fecha": "2025-10-28T09:00:00Z",
         "nota": "Boletín 28 del NHC: categoría 5, horas antes de tocar tierra en Jamaica.", "zonas": zonas(carpeta / "gtwo.zip"),
         "ciclones": [melissa(carpeta)], "invests": [], "textos": {"AL": texto_two(carpeta / "twosat.txt")}},
    ]}
    zs, invs = ep96(carpeta)
    salida["ejemplos"].insert(0, {"clave": "ep96-2026", "titulo": "Baja EP96 frente a Nicaragua", "fecha": "2026-11-08T23:34:00Z",
        "nota": "Perspectiva del NHC de las 4:00 p. m. PST del 8 de noviembre de 2026: 30 % de formación; trajo lluvias fuertes a Centroamérica.",
        "zonas": zs, "ciclones": [], "invests": invs, "textos": {"EP": texto_two(carpeta / "twosep-ep96.txt")}})
    (ROOT / "data/tropico-ejemplos.json").write_text(json.dumps(salida, ensure_ascii=False, separators=(",", ":")))


if __name__ == "__main__":
    main()
