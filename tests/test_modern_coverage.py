import sys
import unittest
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import source_views as views


class ModernCoverage(unittest.TestCase):
    def test_weekly_share_uses_indexed_count_and_requires_complete_dates(self):
        now = datetime(2026, 12, 11, tzinfo=timezone.utc)
        def capture(url, headers, params):
            start = date.fromisoformat(params["start"])
            rows = [{"date": (start + timedelta(days=i)).isoformat(), "count": i % 2, "total_count": i % 2 + 1}
                    for i in range((date.fromisoformat(params["end"]) - start).days + 1)]
            return {"count_over_time": {"counts": rows}}
        settings = {"terms": ["housing"], "collection_name": "Example", "collection_id": 1}
        with patch.object(views, "request", side_effect=capture):
            table, = views.coverage(settings, "fixture", now)
        self.assertEqual(len(table["rows"]), 12)
        self.assertEqual(table["rows"][0][1:], [3, 10, 30.0])
        with patch.object(views, "request", return_value={"count_over_time": {"counts": []}}):
            with self.assertRaisesRegex(views.SourceError, "incomplete"):
                views.coverage(settings, "fixture", now)

class SampleTests(unittest.TestCase):
    def test_search_index_has_only_weekly_word_membership(self):
        from tempfile import TemporaryDirectory
        from pathlib import Path
        from datetime import datetime, timezone
        from unittest.mock import patch
        import json
        now = datetime(2026, 12, 12, tzinfo=timezone.utc)
        with TemporaryDirectory() as temp, patch.object(views.time, 'sleep'), patch.object(views, 'request') as req:
            req.return_value = {'sample':[{'title':'Climate, climate policy', 'url':'https://example.org'}]*20}
            for _ in range(2):
                views.search_sample({'collection_id':1}, Path(temp), 'fixture', now)
            self.assertEqual(req.call_count, 12)
            text = (Path(temp)/'title-index.json').read_text()
            self.assertNotIn('example.org', text)
            week = json.loads(text)['weeks'][0]
            self.assertEqual(week['words']['climate'], list(range(20)))
