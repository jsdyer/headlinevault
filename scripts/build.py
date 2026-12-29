#!/usr/bin/env python3
"""Build a browser tool using Python's standard library; no network required."""
from html import escape
from topic_pages import write_examples
from newspaper_collection import manifest as newspaper_manifest
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")


ODDITIES = "oldnews-oddities"
SHARED_ASSETS = ("newspaper-search.mjs", "saved-search.mjs", "verified-pages.mjs")


def metadata(root=ROOT, *, nested=False):
    tool = json.loads((root / "tool.json").read_text(encoding="utf-8"))
    required = {"id", "title", "description", "category", "tags", "icon", "url", "source", "hosting", "access", "data_info"}
    if not isinstance(tool, dict) or set(tool) != required:
        raise ValueError("tool.json has missing or unknown fields")
    for key in required - {"tags", "data_info"}:
        if not isinstance(tool[key], str) or not tool[key].strip():
            raise ValueError(f"tool.json: {key} must be a nonempty string")
    if nested and tool["id"] != ODDITIES:
        raise ValueError("The merged newspaper mode must preserve its original ID")
    expected = f"/headlinevault/{ODDITIES}/" if nested else f'/{tool["id"]}/'
    if not SLUG.fullmatch(tool["id"]) or tool["url"] != expected or tool["hosting"] != "project":
        raise ValueError("Use a lowercase tool ID, matching /id/ URL and project hosting")
    if not isinstance(tool["tags"], list) or not all(isinstance(t, str) and t.strip() for t in tool["tags"]):
        raise ValueError("tags must be an array of nonempty strings")
    if tool["access"] != "browser":
        raise ValueError("This starter produces an immediately usable browser tool; use access: browser")
    info = tool["data_info"]
    if (not isinstance(info, dict) or info.get("mode") not in ("snapshot", "live", "local", "reference", "mixed")
            or not isinstance(info.get("detail"), str) or not info["detail"].strip()):
        raise ValueError("Describe the tool's inputs for its homepage card in data_info")
    guide = (root / "README.md").read_text(encoding="utf-8")
    begin, end = "<!-- coolcode:guide -->", "<!-- /coolcode:guide -->"
    if guide.count(begin) != 1 or guide.count(end) != 1 or not guide.partition(begin)[2].partition(end)[0].strip() or guide.index(begin) > guide.index(end):
        raise ValueError("Include a practical README note between the coolcode:guide markers")
    source = urlsplit(tool["source"])
    if source.scheme != "https" or not source.hostname or source.username is not None or any(c.isspace() for c in tool["source"]) or "\\" in tool["source"]:
        raise ValueError("source must be an HTTPS URL without credentials or whitespace")
    return tool


def render_index(stage, tool):
    index = stage / "index.html"
    page = index.read_text(encoding="utf-8")
    for token, key in {"TITLE": "title", "DESCRIPTION": "description", "TOOL_ID": "id", "SOURCE_URL": "source"}.items():
        placeholder = "{{" + token + "}}"
        if placeholder not in page:
            raise ValueError(f"Missing template placeholder: {placeholder}")
        page = page.replace(placeholder, escape(tool[key], quote=True))
    slug = tool["id"]
    project = ("headlinevault/tree/main/merged/" + slug) if slug == ODDITIES else slug
    on_coolcode = (
        slug != "coolcode-tool-template"
        and tool["source"].rstrip("/") == f"https://github.com/jsdyer/{project}"
    )
    reporting = {
        "{{VISIT_COUNTER}}": '<script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script>',
        "{{ISSUE_LINK}}": f'<a href="https://coolcode.ca/report/?tool={slug}" referrerpolicy="no-referrer">Report an issue</a>',
    }
    for placeholder, markup in reporting.items():
        if placeholder not in page:
            raise ValueError(f"Missing template placeholder: {placeholder}")
        page = page.replace(placeholder, markup if on_coolcode else "")
    if re.search(r"\{\{[A-Z_]+\}\}", page):
        raise ValueError("Unresolved template placeholder in web/index.html")
    page = page.replace("<!-- SEARCH_EXAMPLES -->", write_examples(stage, tool))
    index.write_text(page, encoding="utf-8")


def build_oddities(root, stage):
    """Validate both retained editions before replacing any published files."""
    mode = root / "merged" / ODDITIES
    tool = metadata(mode, nested=True)
    web = mode / "web"
    if mode.is_symlink() or web.is_symlink() or any(p.is_symlink() for p in web.rglob("*")):
        raise ValueError("Oddities source must not contain symlinks")
    shelf = json.loads((web / "data/shelf.json").read_text())
    if (shelf.get("schemaVersion") != 1 or not shelf.get("topics")
            or not all(t.get("records") for t in shelf["topics"])):
        raise ValueError("Retained newspaper shelf is invalid")
    check = subprocess.run([sys.executable, str(mode / "scripts/collect.py"), "--needs-refresh"],
                           capture_output=True, text=True, check=True)
    if check.stdout.strip() != "false":
        raise ValueError("Refresh the Oddities shelf after changing its configuration")
    destination = stage / ODDITIES
    shutil.copytree(web, destination)
    for name in SHARED_ASSETS:
        shutil.copy2(stage / name, destination / name)
    render_index(destination, tool)


def build(root=ROOT):
    from source_views import publish_views
    tool = metadata(root)
    output = root / "dist"
    if output.is_symlink():
        raise ValueError("dist must not be a symlink")
    web = root / "web"
    if web.is_symlink() or any(p.is_symlink() for p in web.rglob("*")):
        raise ValueError("web/ must not contain symlinks")
    with tempfile.TemporaryDirectory(prefix="coolcode-tool-") as temporary:
        stage = Path(temporary) / "site"
        shutil.copytree(web, stage)
        publish_views(stage)
        if (stage / 'data/captures.json').exists():
            shared=newspaper_manifest(json.loads((stage / 'data/captures.json').read_text()))
            (stage / 'data/newspapers.json').write_text(json.dumps(shared,ensure_ascii=False,indent=2)+'\n')
        render_index(stage, tool)
        if tool["id"] == "headlinevault":
            build_oddities(root, stage)
            section = root / "merged/wordtimeline"
            subprocess.run([sys.executable, "scripts/build.py"], cwd=section, check=True)
            shutil.copytree(section / "dist", stage / "wordtimeline", ignore=shutil.ignore_patterns(".nojekyll"))
        (stage / ".nojekyll").touch()
        if output.exists():
            shutil.rmtree(output)
        shutil.copytree(stage, output)
    print(f'Built dist/ for {tool["id"]}')


if __name__ == "__main__":
    try:
        build()
    except (OSError, ValueError) as exc:
        raise SystemExit(f"Build failed: {exc}")
