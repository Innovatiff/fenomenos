import unittest
from datetime import datetime, timedelta, timezone
from generar import parse, check_age
from generar import projected, GEO
import cartopy.crs as ccrs
import numpy as np
import xml.etree.ElementTree as ET
from types import SimpleNamespace
from observaciones import metars, buoys, select
import json


def fixture(time="2026-12-07T18:00:00Z", hour="f000"):
    lines = '<Line><Point Lon="-50" Lat="30"/><Point Lon="-40" Lat="40"/></Line>' * 10
    return (f'<Products><Product type="Atlantic_HS_Surface(F000)">'
            f'<Layer name="Isobars"><Contours time1="{time}" forecastHour="{hour}">{lines}</Contours></Layer>'
            '<Layer name="Features"/></Product></Products>').encode()


class SurfaceTests(unittest.TestCase):
    def test_dateline_does_not_remove_caribbean_isobar(self):
        line = ET.fromstring('<Line smoothFactor="2"><Point Lon="-60" Lat="20"/><Point Lon="-80" Lat="19"/><Point Lon="-177" Lat="17"/><Point Lon="171" Lat="18"/></Line>')
        ax = SimpleNamespace(map_extent=(-119, 0, 0, 36), projection=ccrs.Mercator())
        xy = projected(ax, line)
        expected = ax.projection.transform_point(-80, 19, GEO)
        self.assertTrue(len(xy) > 2)
        self.assertTrue(np.any(np.linalg.norm(xy-expected, axis=1) < .01))
        self.assertTrue(np.isfinite(xy).all())

    def test_metar_pressure_not_altimeter(self):
        base = dict(icaoId='TEST', obsTime=1796680800, lat=18, lon=-70, altim=1013,
                    temp=27, wdir='VRB', wspd=4, rawOb='METAR TEST Q1013')
        row = metars(json.dumps([base]))[0]
        self.assertIsNone(row['pressure'])
        self.assertIsNone(row['direction'])
        base['rawOb'] += ' RMK SLP123'
        self.assertAlmostEqual(metars(json.dumps([base]))[0]['pressure'], 1012.3)

    def test_ndbc_units_missing_and_freshness(self):
        data = b'#STN LAT LON YYYY MM DD hh mm WDIR WSPD PRES ATMP\n#units\n41001 18 -70 2026 12 07 22 00 90 10 1012.4 MM\n'
        row = buoys(data)[0]
        self.assertIsNone(row['temp'])
        self.assertAlmostEqual(row['knots'], 19.4384449)
        self.assertEqual(row['pressure'], 1012.4)
        extent = (-119, 0, 0, 36)
        self.assertEqual(len(select([row, row], extent, datetime(2026, 12, 7, 23, tzinfo=timezone.utc))), 1)
        self.assertEqual(select([row], extent, datetime(2026, 12, 8, 2, tzinfo=timezone.utc)), [])

    def test_valid_time_from_source(self):
        _, valid = parse(fixture())
        self.assertEqual(valid, datetime(2026, 12, 7, 18, tzinfo=timezone.utc))

    def test_stale_and_future_rejected(self):
        _, valid = parse(fixture())
        check_age(valid, valid + timedelta(hours=5))
        for now in [valid + timedelta(hours=13), valid - timedelta(hours=2)]:
            with self.assertRaises(ValueError):
                check_age(valid, now)

    def test_forecast_is_not_an_analysis(self):
        with self.assertRaises(ValueError):
            parse(fixture(hour="f024"))

    def test_bad_input_rejected(self):
        for data in [b'<html>unavailable</html>', fixture().replace(b'Lat="30"', b'Lat="nan"'),
                     b'<!DOCTYPE Products>' + fixture(), fixture().replace(b'Isobars', b'Missing')]:
            with self.assertRaises(ValueError):
                parse(data)


if __name__ == '__main__':
    unittest.main()

