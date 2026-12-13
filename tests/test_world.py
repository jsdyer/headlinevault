from datetime import date, datetime, timezone
from io import BytesIO
import json
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile

from scripts import world_news as w


def archive(name, when=None):
    stamp = when or name[:14]
    def row(key, codes, topics, source='1'):
        cells = [''] * 27
        cells[1:5] = [stamp, source, 'example.test', 'https://example.test/' + key]
        cells[7] = topics
        cells[9] = ';'.join('1#A town#' + code + '#X#45#0#1' for code in codes)
        return '\t'.join(cells) + '\n'
    text = row('repeat',['CA','CA','UK'],'ELECTION;ELECTION;') + row(stamp,['CA','QQ'],'HEALTH;')
    if 'translation.' in name:
        text += row('translated' + stamp,['NO'],'NEW_TAG;')
    text += row('other' + stamp,[], '') + row('skip' + stamp,['UK'],'HEALTH;',source='2')
    out = BytesIO()
    with ZipFile(out,'w') as z:
        z.writestr(name[:-4],text)
    return out.getvalue()


def fetch(url):
    if url == w.NAMES:
        return b'CA\tCanada\nUK\tUnited Kingdom\nNO\tNorway\n'
    return archive(url.rsplit('/',1)[1])


class WorldNews(unittest.TestCase):
    def test_unique_article_counts_and_extensibility(self):
        x = w.sample(date(2026,12,6),[2,10,14],fetch)
        self.assertEqual(x['totals'], [10] + [9]*6)
        self.assertEqual(x['unmapped'], ['QQ'])
        self.assertEqual(x['topics'], ['ELECTION','HEALTH','NEW_TAG'])
        self.assertEqual(x['places']['CA']['themes'], {0:1,1:21})
        self.assertEqual(x['places']['CA']['also'], {'UK':1})
        self.assertEqual(x['places']['NO']['themes'], {2:21})
        self.assertEqual(x['places']['UK']['daily'], [1,0,0,0,0,0,0])
        self.assertNotIn('example.test', json.dumps(x))

    def test_reject_bad_time_and_duplicate_slots(self):
        name = w.release_names(date(2026,12,6), [8])[0]
        with self.assertRaises(ValueError):
            list(w.articles(archive(name,'20260608000000'),name))
        for hours in ([], [1,1], [24]):
            with self.assertRaises(ValueError):
                w.release_names(date(2026,12,6), hours)

    def test_isolated_malformed_lines_reported_broken_batches_rejected(self):
        name = w.release_names(date(2026,12,6), [8])[0]
        with ZipFile(BytesIO(archive(name))) as z:
            good = z.read(name[:-4])
        def broken(bad):
            out = BytesIO()
            with ZipFile(out,'w') as z:
                z.writestr(name[:-4], good*30 + b'invalid\n'*bad)
            return out.getvalue()
        quality = {'malformed':0}
        self.assertEqual(len(list(w.articles(broken(1), name, quality))),90)
        self.assertEqual(quality['malformed'],1)
        with self.assertRaises(ValueError):
            list(w.articles(broken(2), name, quality))

    def test_persist_once_and_preserve_on_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root/'settings.json').write_text('{"hoursUTC":[2]}')
            def fail(url):
                if 'translation.' in url:
                    raise OSError('missing batch')
                return fetch(url)
            now = datetime(2026,12,10,tzinfo=timezone.utc)
            w.refresh(now, root, fetch)
            w.refresh(now, root, fail)
            index = root/'editions.json'
            before = index.read_bytes()
            self.assertEqual(json.loads(before)['weeks'],['2026-12-06'])
            with self.assertRaises(OSError):
                w.refresh(now.replace(day=17), root, fail)
            self.assertEqual(index.read_bytes(), before)
            self.assertFalse((root/'editions/2026-12-13.json').exists())
