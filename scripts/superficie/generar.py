"""Render original PNG charts from NOAA/OPC PGEN vectors, never from a screenshot."""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import itertools
import json
import os
from pathlib import Path
import subprocess
import time
import xml.etree.ElementTree as ET
from observaciones import fetch as fetch_observations, select as select_observations

ROOT = Path(__file__).resolve().parent
os.environ.setdefault("MPLCONFIGDIR", str(ROOT / ".cache" / "matplotlib"))
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patheffects as pe
from matplotlib.patches import Polygon
from matplotlib.transforms import IdentityTransform
import numpy as np
import cartopy
import cartopy.crs as ccrs
import cartopy.feature as cf
import cartopy.io.shapereader as shp

SOURCE = "https://ftp.opc.ncep.noaa.gov/pgen/Atlantic_HS_Surface.F000.xml"
NAVY, INK, GOLD = "#102a43", "#18374d", "#e9b34b"
SEA, LAND, ISO = "#f5f8fa", "#e0e7e8", "#a67d40"
COLD, WARM, OCC, TROF = "#1763c1", "#d63c48", "#873cb5", "#b77329"
TROPICAL_TYPES = {"ZZZ_LINE", "DOUBLE_LINE", "TROPICAL_TROF"}
FRONT_TYPES = {"COLD_FRONT", "COLD_FRONT_DISS", "COLD_FRONT_FORM", "WARM_FRONT", "WARM_FRONT_DISS", "WARM_FRONT_FORM", "STATIONARY_FRONT", "STATIONARY_FRONT_DISS", "STATIONARY_FRONT_FORM", "OCCLUDED_FRONT", "OCCLUDED_FRONT_DISS", "OCCLUDED_FRONT_FORM", "TROF"}
GEO = ccrs.PlateCarree()
EXTENTS = {"tropical": (-119, 0, 0, 36), "mexico": (-119, -85, 12, 34),
           "caribe": (-90, -58, 8, 28), "atlantico-tropical": (-82, 0, 0, 34)}
REGION_NAMES = {"tropical": "PANORÁMICA · MÉXICO, CENTROAMÉRICA, CARIBE Y ATLÁNTICO",
                "mexico": "MÉXICO", "caribe": "MAR CARIBE Y ANTILLAS",
                "atlantico-tropical": "ATLÁNTICO TROPICAL Y CARIBE ORIENTAL"}


def parse(data: bytes, forecast_hour=0, cycle=None):
    if len(data) > 8_000_000 or b"<!DOCTYPE" in data or b"<!ENTITY" in data:
        raise ValueError("XML no permitido")
    root = ET.fromstring(data)
    product = root.find("Product")
    if forecast_hour not in (0, 24, 48, 72):
        raise ValueError('Plazo no admitido')
    if product is None or product.get("type") != f"Atlantic_HS_Surface(F{forecast_hour:03d})":
        raise ValueError("El producto no coincide con el plazo solicitado")
    layers = {e.get("name"): e for e in product.findall("Layer")}
    if not {"Isobars", "Features"} <= layers.keys():
        raise ValueError("Faltan las capas de isobaras o sistemas")
    contours = layers["Isobars"].find(".//Contours")
    if contours is None:
        raise ValueError("Falta la hora de análisis")
    if not forecast_hour and contours.get('forecastHour', '').lower() != 'f000':
        raise ValueError('El análisis debe ser F000')
    valid = datetime.fromisoformat(contours.attrib["time1"].replace("Z", "+00:00"))
    if valid.tzinfo is None:
        raise ValueError("La validez no tiene zona horaria")
    valid = valid.replace(microsecond=0).astimezone(timezone.utc)
    if forecast_hour:
        # Some operational forecasts retain stale template dates (F024: 2011).
        # Only an explicit dated NOAA archive filename can establish their cycle.
        if cycle is None or cycle.tzinfo is None:
            raise ValueError('Pronóstico sin ciclo comprobado en el archivo oficial fechado')
        from datetime import timedelta
        valid = cycle.astimezone(timezone.utc) + timedelta(hours=forecast_hour)
    if len(list(layers["Isobars"].iter("Line"))) < 10:
        raise ValueError("Análisis incompleto")
    for point in root.iter("Point"):
        lon, lat = float(point.attrib["Lon"]), float(point.attrib["Lat"])
        if not np.isfinite([lon, lat]).all() or not (-180 <= lon <= 180 and -90 <= lat <= 90):
            raise ValueError("Coordenada inválida")
    return layers, valid


def check_age(valid, now=None):
    age = ((now or datetime.now(timezone.utc)) - valid).total_seconds() / 3600
    if not -1 <= age <= 12:
        raise ValueError(f"Análisis fuera de vigencia ({age:.1f} h). Se conserva la última imagen.")


def coordinates(element):
    return np.array([(float(p.attrib["Lon"]), float(p.attrib["Lat"]))
                     for p in element.findall("Point")])


def in_view(point, extent, margin=0):
    x, y = point
    return extent[0] + margin < x < extent[1] - margin and extent[2] + margin < y < extent[3] - margin


def projected(ax, element):
    points = coordinates(element)
    if len(points) < 2:
        return np.empty((0, 2))
    breaks = np.flatnonzero(np.abs(np.diff(points[:, 0])) > 180) + 1
    if not len(breaks):
        return projected_part(ax, element)
    parts = []
    for segment in np.split(points, breaks):
        if len(segment) < 2:
            continue
        piece = ET.Element('Line', dict(element.attrib, closed='false'))
        for lon, lat in segment:
            ET.SubElement(piece, 'Point', Lon=str(lon), Lat=str(lat))
        xy = projected_part(ax, piece)
        if len(xy):
            if parts:
                parts.append(np.array([[np.nan, np.nan]]))
            parts.append(xy)
    return np.vstack(parts) if parts else np.empty((0, 2))


def projected_part(ax, element):
    points = coordinates(element)
    if len(points) < 2:
        return np.empty((0, 2))
    # Drop distant features before projecting to avoid a seam across the Atlantic.
    if not any(in_view(p, ax.map_extent) for p in points):
        if points[:, 0].max() < ax.map_extent[0] or points[:, 0].min() > ax.map_extent[1]:
            return np.empty((0, 2))
    if np.any(np.abs(np.diff(points[:, 0])) > 180):
        return np.empty((0, 2))
    if element.get("closed") == "true" and not np.allclose(points[0], points[-1]):
        points = np.vstack([points, points[0]])
    xy = ax.projection.transform_points(GEO, points[:, 0], points[:, 1])[:, :2]
    # PGEN requests smoothFactor=2. Interpolate between the supplied control
    # points; pressure values and center coordinates are never recomputed.
    if element.get("smoothFactor") == "2" and len(xy) >= 3:
        closed = element.get("closed") == "true"
        padded = np.vstack([xy[-2] if closed else 2*xy[0]-xy[1], xy,
                            xy[1] if closed else 2*xy[-1]-xy[-2]])
        t = np.linspace(0, 1, 12, endpoint=False)[:, None]
        parts = []
        for i in range(1, len(padded)-2):
            p0, p1, p2, p3 = padded[i-1:i+3]
            parts.append(.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t*t*t))
        xy = np.vstack([*parts, xy[-1]])
    return xy


def draw_front(ax, xy, kind, flip=False, scale=1):
    """Symbols follow the path tangent in display coordinates; flipSide is honored."""
    if len(xy) < 2:
        return
    if not np.isfinite(xy).all():
        for segment in np.split(xy, np.flatnonzero(~np.isfinite(xy).all(axis=1))):
            segment = segment[np.isfinite(segment).all(axis=1)]
            if len(segment) >= 2:
                draw_front(ax, segment, kind, flip, scale)
        return
    if kind == 'TROPICAL_TROF':
        ax.plot(*xy.T, color='#a34c30', lw=1.9, zorder=6)
        return
    if kind in TROPICAL_TYPES:
        # PGEN ZZZ_LINE: ITCZ; DOUBLE_LINE: monsoon trough in this surface product.
        ax.plot(*xy.T, color='#a34c30', lw=3.6, zorder=5)
        ax.plot(*xy.T, color=SEA, lw=1.4, zorder=5.1)
        if kind == 'ZZZ_LINE':
            pix = ax.transData.transform(xy)
            delta = np.diff(pix, axis=0)
            lengths = np.linalg.norm(delta, axis=1)
            dist = np.r_[0, np.cumsum(lengths)]
            for d in np.arange(10, dist[-1], 19):
                j = min(np.searchsorted(dist, d, side='right')-1, len(delta)-1)
                if lengths[j] == 0:
                    continue
                tangent = delta[j]/lengths[j]
                normal = np.array([-tangent[1], tangent[0]])
                center = pix[j] + tangent*(d-dist[j])
                stroke = center + np.array([-1, 1])[:, None]*(normal*4+tangent*3)
                ax.plot(*ax.transData.inverted().transform(stroke).T, color='#a34c30', lw=.9, zorder=5.2)
        return
    color = COLD if kind.startswith("COLD") else WARM if kind.startswith("WARM") else OCC
    if kind == "TROF":
        ax.plot(*xy.T, color=TROF, lw=1.45, ls=(0, (7, 4)), zorder=5)
        return
    stationary = kind.startswith("STATIONARY")
    if not stationary:
        ax.plot(*xy.T, color=color, lw=1.6,
                ls="--" if kind.endswith(("DISS", "FORM")) else "-", zorder=6)
    pix = ax.transData.transform(xy)
    lengths = np.linalg.norm(np.diff(pix, axis=0), axis=1)
    keep = np.r_[True, lengths > .01]
    pix = pix[keep]
    if len(pix) < 2:
        return
    dist = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pix, axis=0), axis=1))]
    spacing, radius = 44 * scale, 8 * scale
    for i, start in enumerate(np.arange(0, dist[-1], spacing)):
        middle = min(start + spacing / 2, dist[-1])
        j = min(np.searchsorted(dist, middle, side="right") - 1, len(pix) - 2)
        tangent = (pix[j + 1] - pix[j]) / (dist[j + 1] - dist[j])
        normal = np.array([-tangent[1], tangent[0]]) * (-1 if flip else 1)
        center = pix[j] + tangent * (middle - dist[j])
        semi = kind.startswith("WARM") or ((stationary or kind.startswith("OCCLUDED")) and i % 2 == 1)
        this_color = (WARM if semi else COLD) if stationary else color
        if stationary:
            segment_d = np.r_[start, dist[(dist > start) & (dist < start + spacing)], min(start + spacing, dist[-1])]
            segment = np.column_stack([np.interp(segment_d, dist, pix[:, k]) for k in (0, 1)])
            ax.plot(*ax.transData.inverted().transform(segment).T, color=this_color, lw=1.6, zorder=6)
            if semi:
                normal *= -1
        if semi:
            angle = np.linspace(0, np.pi, 18)
            vertices = center + radius * (np.cos(angle)[:, None] * tangent + np.sin(angle)[:, None] * normal)
        else:
            vertices = np.array([center - tangent * radius, center + tangent * radius, center + normal * radius * 1.5])
        symbol = Polygon(vertices, facecolor=this_color, edgecolor=this_color,
                         lw=.3, transform=IdentityTransform(), zorder=7)
        symbol.set_clip_path(ax.patch)
        ax.add_artist(symbol)


def basemap(ax):
    local = Path(os.environ.get('FM_NATURAL_EARTH_PATH', ROOT.parent / "huracanes-caribe/huracanes-draft-pilot/cartopy-cache/shapefiles/natural_earth"))
    if (local / "physical/ne_10m_land.shp").exists():
        ax.add_geometries(shp.Reader(local / "physical/ne_10m_land.shp").geometries(), GEO,
                          facecolor=LAND, edgecolor="#849aa6", linewidth=.35, zorder=1)
    else:
        cartopy.config["data_dir"] = str(ROOT / ".cache" / "cartopy")
        ax.add_feature(cf.LAND.with_scale("50m"), facecolor=LAND, edgecolor="#849aa6", linewidth=.35)
    cartopy.config['data_dir'] = str(ROOT / '.cache' / 'cartopy')
    ax.add_feature(cf.BORDERS.with_scale('50m'), edgecolor='#6d8594', linewidth=.65,
                   linestyle='-', zorder=2)
    ax.set_facecolor(SEA)
    grid = ax.gridlines(draw_labels=True, xlocs=np.arange(-180, 181, 10),
                       ylocs=np.arange(0, 91, 10), color="#a1b3be", alpha=.5, linewidth=.45,
                       linestyle=(0, (2, 4)), zorder=2)
    grid.top_labels = grid.right_labels = False
    grid.xlabel_style = grid.ylabel_style = {"size": 8, "color": "#547084"}
    ax.spines["geo"].set_edgecolor("#b7c7cf")


def render(layers, valid, output: Path, region: str, historical=False, observations=None, forecast_hour=0, cycle=None, model=None):
    if forecast_hour and observations:
        raise ValueError('No se mezclan observaciones actuales con un pronóstico futuro')
    plt.rcParams.update({"font.family": "DejaVu Sans", "savefig.facecolor": "white"})
    fig = plt.figure(figsize=(16, {"tropical": 7.5, "atlantico-tropical": 9.5}.get(region, 12)), dpi=150, facecolor="white")
    extent = EXTENTS[region]
    ax = fig.add_axes([.035, .145, .93, .72], projection=ccrs.Mercator())
    ax.map_extent = extent
    ax.set_extent(extent, crs=GEO)
    basemap(ax)
    fig.canvas.draw()  # Freeze map dimensions before placing screen-sized front symbols.
    isobars = ET.Element('Layer') if model is not None else layers['Isobars']
    if model is not None:
        contours = ax.contour(model['lon'], model['lat'], model['pressure'],
                              levels=np.arange(880,1102,2), transform=GEO,
                              colors=ISO, linewidths=.7, zorder=3)
        ax.clabel(contours, inline=True, fontsize=7.6, fmt='%d')
    for line in isobars.iter("Line"):
        xy = projected(ax, line)
        if len(xy):
            ax.plot(*xy.T, color=ISO, lw=.7, alpha=.85, zorder=3)
    center_labels = {id(t) for c in isobars.iter('DECollection')
                     if c.get('collectionName') == 'ContourMinmax' for t in c.iter('Text')}
    # Regional crops need a label even when NOAA placed its label outside the crop.
    # Values remain attached to their exact official contour, never interpolated.
    for contour in isobars.iter('DECollection'):
        if contour.get('collectionName') != 'ContourLine':
            continue
        texts = list(contour.iter('Text'))
        if any(len(coordinates(t)) == 1 and in_view(coordinates(t)[0], extent, 1)
               and t.get('hide') != 'true' for t in texts):
            continue
        label = next((t.findtext('textLine', '') for t in texts if t.findtext('textLine', '').isdigit()), '')
        line = contour.find('.//Line')
        if not label or line is None:
            continue
        xy = projected(ax, line)
        xmin, xmax = ax.get_xlim(); ymin, ymax = ax.get_ylim()
        dx, dy = .05*(xmax-xmin), .05*(ymax-ymin)
        points = [p for p in xy if xmin+dx < p[0] < xmax-dx and ymin+dy < p[1] < ymax-dy]
        if points:
            ax.text(*points[len(points)//2], label, color='#87652d', fontsize=7.6,
                    ha='center', va='center', zorder=4, clip_on=True,
                    path_effects=[pe.withStroke(linewidth=3, foreground=SEA)])
    for text in isobars.iter("Text"):
        if id(text) in center_labels:
            continue
        points = coordinates(text)
        label = text.findtext("textLine", "")
        if text.get("hide") == "true" or not label.isdigit() or len(points) != 1 or not in_view(points[0], extent, 1):
            continue
        ax.text(*points[0], label, transform=GEO, color="#87652d", fontsize=7.6,
                ha="center", va="center", zorder=4, clip_on=True,
                path_effects=[pe.withStroke(linewidth=3, foreground=SEA)])
    features = layers["Features"]
    recognized = FRONT_TYPES | TROPICAL_TYPES
    for line in features.iter("Line"):
        kind = line.get("pgenType")
        if kind in recognized:
            xy = projected(ax, line)
            draw_front(ax, xy, kind, line.get("flipSide") == "true")
            if kind == 'TROPICAL_TROF' and len(xy):
                visible = [p for p in coordinates(line) if in_view(p, extent, .8)]
                if visible:
                    ax.text(*visible[len(visible)//2], 'ONDA TROPICAL', transform=GEO,
                            color='#a34c30', fontsize=8, weight='bold', ha='center', zorder=10,
                            clip_on=True, path_effects=[pe.withStroke(linewidth=3, foreground=SEA)])
    # Pressure texts belong to explicit labeled-symbol collections, not to nearby guesses.
    consumed = set()
    for collection in ([] if model is not None else itertools.chain(features.iter('DECollection'), isobars.iter('DECollection'))):
        symbol = collection.find(".//Symbol")
        if symbol is None:
            continue
        pressure = collection.findtext(".//textLine", "")
        draw_center(ax, symbol, pressure)
        consumed.add(id(symbol))
    for symbol in ([] if model is not None else itertools.chain(features.iter('Symbol'), isobars.iter('Symbol'))):
        if id(symbol) not in consumed:
            draw_center(ax, symbol, "")
    # Standalone pressure labels retain NOAA coordinates; no inferred association.
    labeled_texts = {id(t) for c in features.iter('DECollection')
                     if c.find('.//Symbol') is not None for t in c.iter('Text')}
    for text in features.iter("Text"):
        if id(text) in labeled_texts:
            continue
        label = text.findtext("textLine", "")
        points = coordinates(text)
        translated = {'ITCZ': 'ZCIT', 'MONSOON TROF': 'VAGUADA MONZÓNICA'}.get(label)
        if translated and len(points) == 1 and in_view(points[0], extent):
            ax.text(*points[0], translated, transform=GEO, fontsize=8, weight='bold',
                    color='#a34c30', ha='center', zorder=9, clip_on=True,
                    path_effects=[pe.withStroke(linewidth=3, foreground=SEA)])
        if model is None and label.isdigit() and len(points) == 1 and in_view(points[0], extent, 1):
            ax.text(*points[0], label, transform=GEO, fontsize=9, color=INK, ha="center",
                    zorder=9, clip_on=True, path_effects=[pe.withStroke(linewidth=3, foreground=SEA)])
    plotted = draw_observations(ax, observations or [])
    if model is not None:
        from modelo import samples
        draw_observations(ax, samples(model, extent))
        obs_label = f"GFS 0.25° · Ciclo: {cycle:%d/%m/%Y %H:%M} UTC · Puntos de rejilla pronosticados, no estaciones"
    elif plotted:
        times = [datetime.fromisoformat(row['time']) for row in plotted]
        obs_label = f"Observaciones AWC/NDBC: {min(times):%d/%m %H:%M}–{max(times):%d/%m %H:%M} UTC · {len(plotted)} estaciones/boyas"
    elif forecast_hour:
        obs_label = f"Ciclo base: {cycle:%d/%m/%Y %H:%M} UTC · Pronóstico +{forecast_hour} h · Sin observaciones futuras"
    else:
        obs_label = 'Sin observaciones recientes disponibles en este encuadre'
    fig.text(.035, .878, obs_label, fontsize=8, color=INK)
    fig.text(.965, .878, 'T a 2 m (°C) · presión nivel del mar (hPa) · viento a 10 m (kt)' if model is not None else ('Elementos disponibles en el pronóstico oficial NOAA · OPC' if forecast_hour else '°C arriba izq. · hPa completos arriba der. · barbas en kt · ID debajo'), fontsize=8, color=INK, ha='right')
    title = REGION_NAMES[region]
    fig.patches.append(plt.Rectangle((0, .9), 1, .1, transform=fig.transFigure, color=NAVY, zorder=20))
    fig.text(.035, .966, "FENÓMENOS MEDIA", color=GOLD, fontsize=15, weight="bold", zorder=21)
    fig.text(.035, .922, f"SUPERFICIE · +{forecast_hour} HORAS" if forecast_hour else "ANÁLISIS DE SUPERFICIE", color="white", fontsize=25, weight="bold", zorder=21)
    fig.text(.965, .963, title, color="#c1d3e1", ha="right", fontsize=9.5, zorder=21)
    fig.text(.965, .929, valid.strftime("VÁLIDO  %d.%m.%Y  ·  %H:%M UTC"), color="white", ha="right", fontsize=12, zorder=21)
    legend = fig.add_axes([.035, .075, .93, .035])
    legend.set(xlim=(0, 1), ylim=(0, 1)); legend.axis("off")
    fig.canvas.draw()
    for x, label, kind in [(0, "Frío", "COLD_FRONT"), (.10, "Cálido", "WARM_FRONT"), (.22, "Ocluido", "OCCLUDED_FRONT"), (.35, "Estacionario", "STATIONARY_FRONT"), (.52, "Vaguada", "TROF"), (.65, 'ZCIT', 'ZZZ_LINE'), (.75, 'Monzónica', 'DOUBLE_LINE'), (.89, 'Onda', 'TROPICAL_TROF')]:
        draw_front(legend, np.array([[x, .5], [x+.04, .5]]), kind, scale=.7)
        legend.text(x+.05, .5, label, fontsize=10, color=INK, va="center")
    fig.text(.035, .045, "Isobaras GFS cada 2 hPa · Frentes y ejes tropicales: OPC" if model is not None else "Isobaras en hPa  ·  A: alta presión  ·  B: baja presión", color=INK, fontsize=10)
    fig.text(.965, .045, "CARTOGRAFÍA Y DISEÑO · FENÓMENOS MEDIA", color=INK, fontsize=9, ha="right", weight="bold")
    fig.text(.035, .022, ("Fuentes: NOAA/NCEP · GFS (NOMADS) + NOAA/NWS · OPC" if model is not None else "Fuente: NOAA/NWS · OPC" + ("" if forecast_hour else ", WPC y NHC")) + "  |  Cartografía: Natural Earth", color="#657e90", fontsize=8)
    fig.text(.965, .022, "ARCHIVO HISTÓRICO" if historical else ("Visualización automatizada · campos del modelo y frentes oficiales" if model is not None else "Representación automatizada del producto oficial"), color="#657e90", fontsize=8, ha="right")
    temp = output.with_suffix(".tmp.png")
    fig.savefig(temp, dpi=150)
    plt.close(fig)
    os.replace(temp, output)
    return plotted


def draw_observations(ax, rows):
    positions, plotted = [], []
    # Prefer marine platforms and fuller reports, thin in screen space for readability.
    rows = sorted(rows, key=lambda r: (r['source'] != 'NDBC', -sum(r[k] is not None for k in ['temp', 'pressure', 'knots']), r['id']))
    for row in rows:
        if not in_view((row['lon'], row['lat']), ax.map_extent, .8):
            continue
        x, y = ax.projection.transform_point(row['lon'], row['lat'], GEO)
        p = ax.transData.transform((x, y))
        if any(abs(p[0]-q[0]) < 94 and abs(p[1]-q[1]) < 63 for q in positions):
            continue
        positions.append(p); plotted.append(row)
        ax.plot(x, y, marker='s' if row['source']=='NDBC' else 'o', ms=2.7,
                mfc='white', mec=INK, mew=.65, zorder=11)
        if row['knots'] is not None and row['direction'] is not None:
            radians = np.radians(row['direction'])
            ax.barbs([x], [y], [-row['knots']*np.sin(radians)], [-row['knots']*np.cos(radians)],
                     length=4, linewidth=.55, color=INK, zorder=11)
        for value, offset, color, align in [
            (None if row['temp'] is None else f"{row['temp']:.0f}", (-5, 4), '#b63b36', 'right'),
            (None if row['pressure'] is None else f"{row['pressure']:.1f}", (5, 4), INK, 'left'),
            (row['id'], (0, -9), '#526c7b', 'center')]:
            if value is not None:
                ax.annotate(value, (x, y), xytext=offset, textcoords='offset points',
                            fontsize=5.4, color=color, ha=align, zorder=12, clip_on=True,
                            path_effects=[pe.withStroke(linewidth=2, foreground=SEA)])
    return plotted


def draw_center(ax, symbol, pressure):
    kind = symbol.get("pgenType", "")
    if kind not in {"FILLED_HIGH_PRESSURE_H", "LOW_X_FILLED", "FILLED_LOW_PRESSURE_L"}:
        return
    points = coordinates(symbol)
    if len(points) != 1 or not in_view(points[0], ax.map_extent, 1):
        return
    high = kind == "FILLED_HIGH_PRESSURE_H"
    x, y = ax.projection.transform_point(*points[0], GEO)
    ax.text(x, y, "A" if high else "B", color=COLD if high else WARM,
            fontsize=22, fontweight="bold", ha="center", va="center", zorder=10,
            clip_on=True, path_effects=[pe.withStroke(linewidth=4, foreground=SEA)])
    if pressure.isdigit():
        ax.annotate(pressure, (x, y), xytext=(0, -19), textcoords="offset points",
                    ha="center", fontsize=10, weight="bold", color=INK, zorder=10,
                    clip_on=True, path_effects=[pe.withStroke(linewidth=3, foreground=SEA)])


def run(args):
    if args.input:
        data = args.input.read_bytes()
    else:
        # Use the system trust store through curl (TLS verification stays enabled).
        data = subprocess.run([
            "curl", "--fail", "--silent", "--show-error", "--location",
            "--proto", "=https", "--proto-redir", "=https", "--max-time", "45",
            "--retry", "2", "--max-filesize", "8000000",
            "--user-agent", "FenomenosMedia-SurfaceMaps/1.0", SOURCE,
        ], capture_output=True, check=True, timeout=150).stdout
    layers, valid = parse(data)
    if not args.historical:
        check_age(valid)
    digest = hashlib.sha256(data).hexdigest()
    if args.observations:
        observations = json.loads(args.observations.read_text())
        if not args.historical:
            observations = select_observations(observations, EXTENTS[args.region], datetime.now(timezone.utc))
    else:
        observations = [] if args.historical else fetch_observations(EXTENTS[args.region])
    observation_digest = hashlib.sha256(json.dumps(observations, sort_keys=True).encode()).hexdigest()
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    stamp = valid.strftime("%Y%m%d-%H%M")
    prefix = f"superficie-{args.region}"
    metadata = output / f"{prefix}.json"
    target = output / f"{prefix}{'-historico-' + stamp if args.historical else ''}.png"
    if metadata.exists() and target.exists() and not args.historical:
        previous = json.loads(metadata.read_text())
        if previous.get("valid_utc", "") > valid.isoformat():
            raise ValueError("La fuente retrocedió de ciclo; se conserva el mapa más reciente")
        if previous.get("sha256") == digest and previous.get('observations_sha256') == observation_digest and not args.force:
            print("Sin cambios: " + str(target), flush=True)
            return
    plotted = render(layers, valid, target, args.region, args.historical, observations)
    target.with_suffix('.observations.json').write_text(json.dumps(observations, ensure_ascii=False, indent=2)+'\n')
    # Preserve the exact input for reproducibility.
    (output / f"noaa-{stamp}.xml").write_bytes(data)
    info = {"valid_utc": valid.isoformat(), "generated_utc": datetime.now(timezone.utc).isoformat(),
            "source": SOURCE, "sha256": digest, "image": target.name,
            "region": args.region, "historical": args.historical,
            "observations_sha256": observation_digest, "observations_plotted": plotted,
            "scope": "Isobaras, altas/bajas, frentes, vaguadas, ZCIT, vaguadas monzónicas y observaciones AWC/NDBC; sin avisos marinos",
            "omitted_line_types": sorted({l.get("pgenType") for l in layers['Features'].iter('Line')} -
                                          (FRONT_TYPES | TROPICAL_TYPES))}
    meta_target = target.with_suffix(".json")
    temp = meta_target.with_suffix(".tmp.json")
    temp.write_text(json.dumps(info, ensure_ascii=False, indent=2) + "\n")
    os.replace(temp, meta_target)
    print(str(target), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, help="XML local para reproducción")
    parser.add_argument('--observations', type=Path, help='Observaciones normalizadas JSON para reproducción')
    parser.add_argument("--output", type=Path, default=ROOT / "salida")
    parser.add_argument("--region", choices=EXTENTS, default="tropical")
    parser.add_argument("--historical", action="store_true", help="Permite datos antiguos; escribe una imagen de archivo separada")
    parser.add_argument("--force", action="store_true", help="Regenerar aunque el XML no haya cambiado")
    parser.add_argument("--watch", action="store_true", help="Consultar NOAA cada 30 min mientras este proceso esté abierto")
    args = parser.parse_args()
    if args.watch and (args.input or args.historical):
        parser.error("--watch requiere descarga en vivo")
    while True:
        try:
            run(args)
        except Exception as exc:
            print(f"ERROR: {exc}", flush=True)
            if not args.watch:
                raise SystemExit(1) from exc
        if not args.watch:
            break
        time.sleep(1800)


if __name__ == "__main__":
    main()

