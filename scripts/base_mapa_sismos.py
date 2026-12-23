#!/usr/bin/env python3
"""Genera img/mapa-sismos-base.svg (tierra, fronteras y estados de EE. UU. y México) con Natural Earth 1:50m.
Solo hace falta si cambia el recuadro. Necesita cartopy y shapely. El recuadro es el mismo BASE de js/monitores/sismos-publico.js."""
from pathlib import Path
import cartopy.io.shapereader as sr
from shapely.geometry import box
O, E, S, N, G = -130, -46, -24, 58, 14
marco = box(O, S, E, N)
def geoms(cat, nombre, filtro=lambda r: True, res='50m'):
    for r in sr.Reader(sr.natural_earth(res, cat, nombre)).records():
        if filtro(r):
            g = r.geometry.intersection(marco).simplify(0.03)
            if not g.is_empty:
                yield from getattr(g, 'geoms', [g])
xy = lambda c: 'L'.join(f'{(x - O) * G:.1f} {(N - y) * G:.1f}' for x, y, *_ in c)
tierra = ''.join(f'M{xy(a.coords)}Z' for g in geoms('physical', 'land') if g.geom_type == 'Polygon' for a in (g.exterior, *g.interiors))
lagos = ''.join(f'M{xy(g.exterior.coords)}Z' for g in geoms('physical', 'lakes') if g.geom_type == 'Polygon' and g.area > 0.25)
lin = lambda gs: ''.join(f'M{xy(g.coords)}' for g in gs if g.geom_type == 'LineString')
paises = lin(geoms('cultural', 'admin_0_boundary_lines_land'))
estados = lin(geoms('cultural', 'admin_1_states_provinces_lines', lambda r: r.attributes.get('ADM0_A3', r.attributes.get('adm0_a3')) in ('USA', 'MEX')))
w, h = (E - O) * G, (N - S) * G
(Path(__file__).resolve().parents[1] / 'img/mapa-sismos-base.svg').write_text(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" preserveAspectRatio="none"><path d="{tierra}" fill="#32496b" stroke="#6f8bb3" stroke-width=".8" fill-rule="evenodd"/>'
    f'<path d="{lagos}" fill="#0d2a47"/><path d="{estados}" fill="none" stroke="#4b6590" stroke-width=".6"/><path d="{paises}" fill="none" stroke="#8aa3c8" stroke-width="1"/></svg>\n')
