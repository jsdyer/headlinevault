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


class RefreshTests(unittest.TestCase):
    def test_sunday_becomes_eligible_after_three_full_days(self):
        wednesday = datetime(2026, 12, 16, 23, 59, tzinfo=timezone.utc)
        thursday = wednesday + timedelta(minutes=1)
        self.assertEqual(views.week_starts(wednesday)[-1], date(2026, 11, 30))
        self.assertEqual(views.week_starts(thursday)[-1], date(2026, 12, 7))

    def test_schedule_manual_refresh_and_joint_freshness(self):
        import json
        import os
        from tempfile import TemporaryDirectory

        def fixture(url, headers, params):
            if url.endswith("/sample"):
                return {"sample": [{"title": "A headline"}] * 20}
            start = date.fromisoformat(params["start"])
            rows = [{"date": (start + timedelta(days=i)).isoformat(), "count": 3, "total_count": 30}
                    for i in range(84)]
            return {"count_over_time": {"counts": rows}}

        settings = {"collection_id": 1, "collection_name": "Test", "terms": ["housing", "wildfire"]}
        first = datetime(2026, 12, 12, 12, tzinfo=timezone.utc)
        next_run = datetime(2026, 12, 17, 7, 39, tzinfo=timezone.utc)
        with TemporaryDirectory() as temp, patch.object(views, "ROOT", Path(temp)), \
                patch.dict(os.environ, {"MEDIA_CLOUD_API_KEY": "fixture", "REFRESH_DATA": "false"}), \
                patch.object(views, "request", side_effect=fixture) as request:
            base = Path(temp) / "web" / "coverage"
            base.mkdir(parents=True)
            (base / "settings.json").write_text(json.dumps(settings))
            marker = base / "captures" / "freshness.json"
            views.main(first)
            self.assertEqual(request.call_count, 14)
            self.assertEqual(json.loads(marker.read_text())["through"], "2026-12-06")
            stamp = marker.read_text()
            request.reset_mock()
            views.main(first + timedelta(days=1))
            request.assert_not_called()
            self.assertEqual(marker.read_text(), stamp)

            # Less than seven days since the previous capture but a new week is due.
            views.main(next_run)
            self.assertEqual(request.call_count, 3)
            self.assertEqual(json.loads(marker.read_text())["through"], "2026-12-13")
            self.assertEqual(json.loads(marker.read_text())["headlines"], 240)

            # A manual recheck does not redraw twelve random samples.
            request.reset_mock()
            with patch.dict(os.environ, {"REFRESH_DATA": "true"}):
                views.main(next_run + timedelta(hours=1))
            self.assertEqual(request.call_count, 2)
            self.assertTrue(all(c.args[0].endswith("count-over-time") for c in request.call_args_list))

            # Counts alone cannot advance a joint freshness timestamp.
            previous = marker.read_text()
            def sample_failure(url, headers, params):
                if url.endswith("/sample"):
                    raise views.SourceError("sample unavailable")
                return fixture(url, headers, params)
            request.side_effect = sample_failure
            later = next_run + timedelta(weeks=1)
            # Keep this simulated outage out of GitHub Actions workflow annotations.
            with patch("builtins.print") as logged:
                views.main(later)
            self.assertTrue(any("Headline sample unavailable" in call.args[0] for call in logged.call_args_list))
            self.assertEqual(marker.read_text(), previous)
            request.side_effect = fixture
            request.reset_mock()
            views.main(later + timedelta(hours=1))
            self.assertEqual(request.call_count, 1)
            self.assertEqual(json.loads(marker.read_text())["through"], "2026-12-20")
