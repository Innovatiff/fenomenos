import unittest
from datetime import datetime, timedelta, timezone
from publicar import catalog, check_cycle
from generar import parse, EXTENTS, TROPICAL_TYPES, render
from test_generar import fixture


class PublicationTests(unittest.TestCase):
    def test_four_regions_and_official_wave_type(self):
        self.assertEqual(set(EXTENTS), {'tropical', 'mexico', 'caribe', 'atlantico-tropical'})
        self.assertIn('TROPICAL_TROF', TROPICAL_TYPES)

    def test_catalog_rejects_stale_and_future_cycles(self):
        now = datetime(2026, 12, 13, 12, tzinfo=timezone.utc)
        html = ' '.join(['Atlantic_HS_Surface.20261213.0600.F000.xml',
                         'Atlantic_HS_Surface.20261213.0000.F000.xml',
                         'Atlantic_HS_Surface.20261210.0000.F024.xml',
                         'Atlantic_HS_Surface.20261214.0000.F048.xml',
                         'Atlantic_HS_Surface.20261212.1200.F072.xml'])
        found = catalog(html, now)
        self.assertEqual(set(found), {0,72})
        self.assertEqual(found[0][0].hour, 6)
        self.assertEqual(found[72][0].day, 12)

    def test_forecast_requires_dated_cycle_not_legacy_template_date(self):
        raw = fixture(time='2011-01-01T00:00:00Z', hour='f024').replace(b'(F000)', b'(F024)')
        with self.assertRaises(ValueError):
            parse(raw, 24)
        cycle = datetime(2026, 12, 13, tzinfo=timezone.utc)
        _, valid = parse(raw, 24, cycle)
        self.assertEqual(valid, cycle + timedelta(hours=24))
        check_cycle(24, cycle, valid, cycle + timedelta(hours=12))
        with self.assertRaises(ValueError):
            check_cycle(24, cycle, valid, valid)
        with self.assertRaises(ValueError):
            check_cycle(48, cycle, valid, cycle)

    def test_forecast_cannot_display_current_observations(self):
        with self.assertRaises(ValueError):
            render({}, None, None, 'caribe', observations=[{}], forecast_hour=24)
