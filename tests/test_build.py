import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build import ROOT, build, metadata


class BuildTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        shutil.copytree(ROOT / "web", self.root / "web")
        shutil.copytree(ROOT / "merged", self.root / "merged", ignore=shutil.ignore_patterns("__pycache__"))
        (self.root / "scripts").mkdir()
        shutil.copyfile(ROOT / "scripts/loc_http.py", self.root / "scripts/loc_http.py")
        shutil.copyfile(ROOT / "tool.json", self.root / "tool.json")
        shutil.copyfile(ROOT / "README.md", self.root / "README.md")

    def edit(self, **changes):
        tool = json.loads((self.root / "tool.json").read_text())
        tool.update(changes)
        (self.root / "tool.json").write_text(json.dumps(tool))

    def test_build_is_scoped_to_web_and_escapes_metadata(self):
        (self.root / "private.txt").write_text("must not publish")
        self.edit(title='<img src=x onerror="bad()">')
        build(self.root)
        page = (self.root / "dist/index.html").read_text()
        self.assertIn('&lt;img', page)
        self.assertNotIn('<img src=x onerror=', page)
        self.assertNotIn('{{', page)
        self.assertIn('href="./style.css"', page)
        self.assertFalse((self.root / "dist/private.txt").exists())
        self.assertTrue((self.root / "dist/.nojekyll").exists())

    def test_merged_shelves_keep_links_and_separate_metrics(self):
        build(self.root)
        dist = self.root / "dist"
        nested = dist / "oldnews-oddities"
        for page in (dist / "index.html", dist / "world/index.html", dist / "coverage/index.html"):
            self.assertIn("oldnews-oddities/", page.read_text())
        for name in ("saved-search.mjs", "verified-pages.mjs", "newspaper-search.mjs"):
            self.assertEqual((dist / name).read_bytes(), (nested / name).read_bytes())
        self.assertEqual((dist / "data/captures.json").read_bytes(), (ROOT / "web/data/captures.json").read_bytes())
        self.assertEqual((nested / "data/shelf.json").read_bytes(),
                         (ROOT / "merged/oldnews-oddities/web/data/shelf.json").read_bytes())
        for path in ("", "topics/sea-serpent-sightings/", "topics/mystery-airship-reports/",
                     "topics/perpetual-motion-machines/"):
            html = (nested / path / "index.html").read_text()
            self.assertEqual(html.count("/assets/tool-metrics.js"), 1)
            self.assertIn('data-tool="oldnews-oddities"', html)
            self.assertIn(f'rel="canonical" href="https://coolcode.ca/headlinevault/oldnews-oddities/{path}"', html)
            self.assertNotIn("{{", html)
        self.assertIn("report/?tool=oldnews-oddities", (nested / "index.html").read_text())
        self.assertFalse((nested / "scripts").exists())

    def test_broken_shelf_cannot_replace_either_edition(self):
        build(self.root)
        archives = [self.root / "dist" / name for name in ("oldnews-oddities/data/shelf.json", "data/captures.json")]
        before = [file.read_bytes() for file in archives]
        (self.root / "merged/oldnews-oddities/web/data/shelf.json").write_text("{}")
        with self.assertRaisesRegex(ValueError, "shelf"):
            build(self.root)
        self.assertEqual(before, [file.read_bytes() for file in archives])

    def test_reporting_is_scoped_to_initialized_coolcode_tools(self):
        for owner, slug, enabled in [
            ("jsdyer", "coolcode-tool-template", False),
            ("another-owner", "my-tool", False),
            ("jsdyer", "my-tool", True),
        ]:
            with self.subTest(owner=owner, slug=slug):
                self.edit(id=slug, url=f"/{slug}/", source=f"https://github.com/{owner}/{slug}")
                build(self.root)
                page = (self.root / "dist/index.html").read_text()
                self.assertEqual('/assets/tool-metrics.js' in page, enabled)
                self.assertEqual(f'https://coolcode.ca/report/?tool={slug}' in page, enabled)
                self.assertNotIn("{{", page)

    def test_url_matches_tool_id(self):
        self.edit(url="/different/")
        with self.assertRaises(ValueError): metadata(self.root)

    def test_requires_a_source_sentence_and_a_guide_note(self):
        (self.root / "README.md").write_text("# A tool")
        with self.assertRaisesRegex(ValueError, "README note"):
            metadata(self.root)
        self.edit(data_info={"mode": "local", "detail": ""})
        with self.assertRaisesRegex(ValueError, "homepage card"):
            metadata(self.root)

    def test_browser_access_is_explicit(self):
        self.edit(access="install")
        with self.assertRaisesRegex(ValueError, "immediately usable"):
            metadata(self.root)

    def test_failed_build_keeps_existing_output(self):
        build(self.root)
        existing = (self.root / "dist/index.html").read_bytes()
        self.edit(source="javascript:bad()")
        with self.assertRaises(ValueError): build(self.root)
        self.assertEqual((self.root / "dist/index.html").read_bytes(), existing)


if __name__ == "__main__": unittest.main()
