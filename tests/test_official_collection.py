import json
from datetime import datetime, timezone
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import feature_io

class OfficialCollectionTests(unittest.TestCase):
    def test_repeat_live_check_updates_its_receipt_when_issue_rows_match(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            config = {'route': 'issues', 'columns': ['Issue'], 'facet': 0}
            (root / 'feature.json').write_text(json.dumps(config))
            rows = [['Issue 1']]
            def collect(get, cfg):
                return rows, '1920'
            with (patch.object(feature_io, 'ROOT', root), patch.object(feature_io, 'build_feature'),
                  patch.dict('os.environ', {'COOLCODE_SOURCE_CACHE': ''}),
                  patch.object(feature_io, 'datetime') as clock):
                clock.now.return_value = datetime(2026, 12, 2, 9, tzinfo=timezone.utc)
                feature_io.refresh(collect)
                record_file = root / 'web/issues/records.json'
                original = record_file.read_bytes()
                clock.now.return_value = datetime(2026, 12, 2, 11, tzinfo=timezone.utc)
                feature_io.refresh(collect)
                self.assertEqual(original, record_file.read_bytes())
                status = json.loads((record_file.parent / 'status.json').read_text())
                self.assertEqual(status['checked_at'], '2026-12-02T11:00:00+00:00')

    def test_capture_matches_published_columns_and_dates(self):
        cfg=json.loads((ROOT/'feature.json').read_text())
        target=ROOT/'web'/cfg['route']
        data=json.loads((target/'records.json').read_text())
        self.assertTrue(data['period'] and data['checked'] and data['rows'])
        self.assertEqual(data['columns'],cfg['columns'])
        self.assertTrue(all(len(row)==len(cfg['columns']) for row in data['rows']))
        self.assertIn('https://coolcode.ca/'+cfg['repo']+'/'+cfg['route']+'/',(target/'index.html').read_text())
