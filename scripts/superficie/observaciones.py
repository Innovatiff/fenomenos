"""Latest AWC METAR + NDBC observations, with explicit times and missing values."""
from datetime import datetime, timezone
import json
import math
import re
import subprocess

BUOYS = 'https://www.ndbc.noaa.gov/data/latest_obs/latest_obs.txt'


def download(url):
    return subprocess.run(['curl', '--fail', '--silent', '--show-error', '--location',
                           '--proto', '=https', '--proto-redir', '=https', '--max-time', '45',
                           '--retry', '2', '--max-filesize', '8000000', url],
                          capture_output=True, check=True, timeout=150).stdout


def number(value, low, high):
    try:
        value = float(value)
        return value if math.isfinite(value) and low <= value <= high else None
    except (TypeError, ValueError):
        return None


def metars(data):
    result = []
    for row in json.loads(data):
        if not row.get('obsTime') or row.get('lat') is None or row.get('lon') is None:
            continue
        # Altimeter/QNH is NOT sea-level pressure. Only decode an explicit SLP remark.
        match = re.search(r'\bSLP(\d{3})\b', row.get('rawOb', ''))
        pressure = None
        if match:
            code = int(match[1])
            pressure = (900 if code >= 500 else 1000) + code / 10
        result.append(dict(id=row['icaoId'], source='AWC', lat=row['lat'], lon=row['lon'],
                           time=datetime.fromtimestamp(row['obsTime'], timezone.utc).isoformat(),
                           temp=number(row.get('temp'), -80, 60),
                           pressure=number(pressure, 850, 1100),
                           direction=number(row.get('wdir'), 0, 360),
                           knots=number(row.get('wspd'), 0, 250)))
    return result


def buoys(data):
    lines = data.decode().splitlines()
    if not lines or not lines[0].startswith('#STN'):
        raise ValueError('NDBC: cabecera inválida')
    names = lines[0].lstrip('#').split()
    result = []
    for line in lines[2:]:
        if not line.strip() or line.startswith('#'):
            continue
        row = dict(zip(names, line.split()))
        try:
            valid = datetime(*[int(row[k]) for k in ['YYYY','MM','DD','hh','mm']], tzinfo=timezone.utc)
            speed = number(row.get('WSPD'), 0, 120)
            result.append(dict(id=row['STN'], source='NDBC', lat=float(row['LAT']), lon=float(row['LON']),
                               time=valid.isoformat(), temp=number(row.get('ATMP'), -80, 60),
                               pressure=number(row.get('PRES'), 850, 1100),
                               direction=number(row.get('WDIR'), 0, 360),
                               knots=None if speed is None else speed * 1.94384449))
        except (KeyError, ValueError):
            continue
    return result


def select(rows, extent, now):
    latest = {}
    for row in rows:
        age = (now - datetime.fromisoformat(row['time'])).total_seconds()
        if not (-300 <= age <= 7200):
            continue
        if not (extent[0] < row['lon'] < extent[1] and extent[2] < row['lat'] < extent[3]):
            continue
        if all(row[k] is None for k in ['temp', 'pressure', 'knots']):
            continue
        key = row['source'], row['id']
        if key not in latest or row['time'] > latest[key]['time']:
            latest[key] = row
    return sorted(latest.values(), key=lambda r: (r['source'], r['id']))


def fetch(extent):
    west, east, south, north = extent
    url = f'https://aviationweather.gov/api/data/metar?bbox={south},{west},{north},{east}&format=json&hours=2'
    rows = metars(download(url)) + buoys(download(BUOYS))
    return select(rows, extent, datetime.now(timezone.utc))

