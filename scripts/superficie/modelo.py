"""Official NOAA GFS fields with verified GRIB cycle, validity, levels and coverage."""
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
import hashlib
import numpy as np
from observaciones import download

FIELDS = {'prmsl': ('meanSea', 0, 'Pa'), '2t': ('heightAboveGround', 2, 'K'),
          '10u': ('heightAboveGround', 10, 'm s**-1'), '10v': ('heightAboveGround', 10, 'm s**-1')}


def decode(path, cycle, valid):
    import eccodes as ec
    result = {}
    with path.open('rb') as stream:
        while (message := ec.codes_grib_new_from_file(stream)) is not None:
            try:
                get = lambda k: ec.codes_get(message, k)
                name = get('shortName')
                if name not in FIELDS:
                    continue
                if name in result or tuple(get(k) for k in ['typeOfLevel','level','units']) != FIELDS[name]:
                    raise ValueError('Campo GFS duplicado o nivel/unidades incorrectos')
                def stamp(date, time):
                    return datetime.strptime(f'{int(get(date)):08d}{int(get(time)):04d}', '%Y%m%d%H%M').replace(tzinfo=timezone.utc)
                if stamp('dataDate','dataTime') != cycle or stamp('validityDate','validityTime') != valid or get('stepType') != 'instant':
                    raise ValueError('El campo GFS no coincide con ciclo/validez')
                shape = (int(get('Nj')), int(get('Ni')))
                lat = ec.codes_get_array(message, 'latitudes').reshape(shape)
                lon = (ec.codes_get_array(message, 'longitudes').reshape(shape)+180)%360-180
                data = ec.codes_get_values(message).reshape(shape)
                if not np.isfinite(data).all() or np.any(np.abs(data)>1e10):
                    raise ValueError('Campo GFS incompleto')
                if 'lon' in result and (not np.array_equal(lon,result['lon']) or not np.array_equal(lat,result['lat'])):
                    raise ValueError('Rejillas GFS distintas')
                result.update(lon=lon, lat=lat)
                result[name] = data
            finally:
                ec.codes_release(message)
    if not set(FIELDS) <= result.keys():
        raise ValueError('Faltan campos GFS')
    if result['lon'].min()>-119 or result['lon'].max()<0 or result['lat'].min()>0 or result['lat'].max()<36:
        raise ValueError('GFS no cubre toda la región tropical')
    result['pressure'] = result.pop('prmsl')/100
    result['temp'] = result.pop('2t')-273.15
    result['u'] = result.pop('10u')*1.94384449
    result['v'] = result.pop('10v')*1.94384449
    if not (850 < result['pressure'].min() <= result['pressure'].max() < 1100):
        raise ValueError('Presión GFS fuera de rango')
    return result


def fetch(cycle, valid, hour):
    params = dict(file=f'gfs.t{cycle:%H}z.pgrb2.0p25.f{hour:03d}',
                  dir=f'/gfs.{cycle:%Y%m%d}/{cycle:%H}/atmos',
                  lev_mean_sea_level='on', lev_2_m_above_ground='on', lev_10_m_above_ground='on',
                  var_PRMSL='on', var_TMP='on', var_UGRD='on', var_VGRD='on',
                  subregion='', leftlon=-120, rightlon=0, toplat=37, bottomlat=-1)
    url = 'https://nomads.ncep.noaa.gov/cgi-bin/filter_gfs_0p25.pl?'+urlencode(params)
    cache = Path(__file__).parent/'.cache'/'gfs'
    cache.mkdir(parents=True, exist_ok=True)
    path = cache/f'{cycle:%Y%m%d%H}-f{hour:03d}.grib2'
    if not path.exists():
        raw = download(url)
        if not raw.startswith(b'GRIB') or not raw.endswith(b'7777'):
            raise ValueError('NOAA no devolvió un GRIB completo')
        path.write_bytes(raw)
    result = decode(path, cycle, valid)
    result.update(source_url=url, sha256=hashlib.sha256(path.read_bytes()).hexdigest())
    return result


def samples(model, extent):
    """Readable regular model-grid samples; these are not weather stations."""
    west,east,south,north = extent
    step = 3 if east-west < 40 else 8
    rows=[]
    for latitude in np.arange(south+1.5,north-1,step):
        for longitude in np.arange(west+1.5,east-1,step):
            j,i=np.unravel_index(np.argmin((model['lat']-latitude)**2+(model['lon']-longitude)**2),model['lat'].shape)
            u,v=model['u'][j,i],model['v'][j,i]
            rows.append(dict(id='',source='GFS',lat=float(model['lat'][j,i]),lon=float(model['lon'][j,i]),
                             temp=float(model['temp'][j,i]),pressure=float(model['pressure'][j,i]),
                             knots=float(np.hypot(u,v)),direction=float(np.degrees(np.arctan2(-u,-v))%360)))
    return rows
