"""Build an atomic manifest of four regions x four official surface products."""
import argparse
from datetime import datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path
import re
import shutil
import tempfile
from generar import parse, check_age, render, EXTENTS, TROPICAL_TYPES, FRONT_TYPES
from observaciones import download, fetch
from modelo import fetch as fetch_model

BASE = 'https://ftp.opc.ncep.noaa.gov/pgen/'
HOURS = (0, 24, 48, 72)
VERSION = 'surface-v3'


def catalog(html, now):
    found = {h: [] for h in HOURS}
    for name, day, clock, hour in re.findall(
            r'(Atlantic_HS_Surface\.(\d{8})\.(\d{4})\.F(\d{3})\.xml)', html):
        h = int(hour)
        if h not in found:
            continue
        cycle = datetime.strptime(day + clock, '%Y%m%d%H%M').replace(tzinfo=timezone.utc)
        age = (now-cycle).total_seconds()/3600
        if -1 <= age <= (12 if h == 0 else 36):
            found[h].append((cycle, name))
    # Choose the newest available cycle for each horizon; dates are always shown.
    return {h: max(set(rows)) for h, rows in found.items() if rows}


def check_cycle(hour, cycle, valid, now):
    if valid != cycle + timedelta(hours=hour):
        raise ValueError('Validez incompatible con ciclo/plazo')
    age = (now-cycle).total_seconds()/3600
    if not -1 <= age <= (12 if hour == 0 else 36):
        raise ValueError('Ciclo antiguo o futuro')
    if hour and valid <= now:
        raise ValueError('Pronóstico vencido')


def build(output):
    now = datetime.now(timezone.utc)
    sources = catalog(download(BASE).decode(), now)
    output.mkdir(parents=True, exist_ok=True)
    path = output/'index.json'
    previous = json.loads(path.read_text()) if path.exists() else {}
    previous_products = previous.get('products', {})
    products = dict(previous_products)
    errors = []
    observations = None
    if 0 in sources:
        try:
            observations = fetch(EXTENTS['tropical'])
        except Exception as exc:
            errors.append('Observaciones no disponibles: '+type(exc).__name__)
    with tempfile.TemporaryDirectory(prefix='fm-surface-') as staging:
        staging = Path(staging)
        for hour in HOURS:
            try:
                if hour not in sources:
                    raise ValueError('No hay archivo oficial reciente')
                cycle, filename = sources[hour]
                raw = download(BASE+filename)
                layers, valid = parse(raw, hour, cycle=cycle)
                check_cycle(hour, cycle, valid, now)
                if hour == 0:
                    check_age(valid, now)
                rows = (observations or []) if hour == 0 else []
                model = fetch_model(cycle, valid, hour) if hour else None
                renderer = Path(__file__).with_name('generar.py').read_bytes()
                renderer += Path(__file__).with_name('modelo.py').read_bytes()
                input_hash = hashlib.sha256(raw+json.dumps(rows, sort_keys=True).encode()+VERSION.encode()+renderer+(model['sha256'].encode() if model else b'')).hexdigest()
                for region in EXTENTS:
                    key = f'{region}-{hour:03d}'
                    old = previous_products.get(key, {})
                    if old.get('cycle_utc', '') > cycle.isoformat():
                        raise ValueError('Retroceso de ciclo')
                    if old.get('input_sha256') == input_hash and (output/old['image']).is_file():
                        continue
                    image = f'{key}-{input_hash[:16]}.png'
                    plotted = render(layers, valid, staging/image, region,
                                     observations=rows, forecast_hour=hour, cycle=cycle, model=model)
                    shutil.copyfile(staging/image, output/image)
                    products[key] = {
                        'region': region, 'forecast_hour': hour, 'image': image,
                        'cycle_utc': cycle.isoformat(), 'valid_utc': valid.isoformat(),
                        'generated_utc': now.isoformat(), 'source_url': BASE+filename,
                        'model_source_url': model['source_url'] if model else None,
                        'model': 'NOAA/NCEP GFS 0.25°' if model else None,
                        'model_grid_points': int(model['pressure'].size) if model else 0,
                        'expires_utc': min(cycle+timedelta(hours=36), valid).isoformat() if hour else (valid+timedelta(hours=12)).isoformat(),
                        'input_sha256': input_hash, 'observation_count': len(plotted),
                        'observations_status': 'not_applicable' if hour else ('available' if plotted else 'unavailable'),
                        'waves_in_source': sum(l.get('pgenType') == 'TROPICAL_TROF' for l in layers['Features'].iter('Line')),
                        'omitted_line_types': sorted({l.get('pgenType') for l in layers['Features'].iter('Line')}-(FRONT_TYPES|TROPICAL_TYPES)),
                    }
                    print(f'Generado {key}: {valid.isoformat()}', flush=True)
            except Exception as exc:
                errors.append(f'+{hour}h: {type(exc).__name__}: {exc}')
                print(errors[-1], flush=True)
    if not products:
        raise RuntimeError('No se pudo generar ningún producto')
    manifest = {'schema_version': 1, 'checked_utc': now.isoformat(), 'products': products, 'errors': errors}
    temporary = output/'index.tmp.json'
    temporary.write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n')
    temporary.replace(path)
    # Keep current and prior-generation images so in-flight readers remain valid.
    keep = {p['image'] for p in products.values()} | {p['image'] for p in previous_products.values()}
    for candidate in output.glob('*.png'):
        if re.fullmatch(r'(tropical|mexico|caribe|atlantico-tropical)-(000|024|048|072)-[0-9a-f]{16}\.png', candidate.name) and candidate.name not in keep:
            candidate.unlink()
    if errors:
        print('Algunos datos no se actualizaron; se conservan los anteriores con su fecha.', flush=True)
    return manifest


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--output', type=Path, required=True)
    args = cli.parse_args()
    build(args.output)
