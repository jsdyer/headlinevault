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
