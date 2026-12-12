"""Collect small, dated public series and render the source view offline."""
import json
import math
import time
import os
from datetime import date, datetime, timedelta, timezone
from html import escape
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[1]


class SourceError(ValueError):
    """A safe, public error message."""


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


_last_query = None


def request(url, headers=None, params=None, body=None, xml=False):
    global _last_query
    # The normal Media Cloud account allows two searches per minute.
    # Pace both the weekly samples and the full-collection counts.
    if _last_query is not None:
        time.sleep(max(0, 32 - (time.monotonic() - _last_query)))
    _last_query = time.monotonic()
    if params:
        url += "?" + urlencode(params)
    headers = {"User-Agent": "CoolCode source collection (+https://coolcode.ca/)", **(headers or {})}
    data = None if body is None else json.dumps(body).encode()
    if data is not None:
        headers["Content-Type"] = "application/json"
    try:
        with build_opener(NoRedirect).open(Request(url, headers=headers, data=data), timeout=75) as response:
            raw = response.read(6_000_001)
    except HTTPError as exc:
        raise SourceError(f"HTTP {exc.code}") from None
    except (OSError, URLError):
        raise SourceError("connection unavailable") from None
    if not raw or len(raw) > 6_000_000:
        raise SourceError("empty or oversized response")
    if xml:
        return raw
    try:
        return json.loads(raw)
    except ValueError:
        raise SourceError("response was not JSON") from None


def number(value):
    try:
        if value is None or isinstance(value, bool):
            raise ValueError
        result = float(value)
        if not math.isfinite(result):
            raise ValueError
        return int(result) if result.is_integer() else result
    except (ValueError, TypeError):
        raise SourceError("unexpected numeric field") from None

SECTION = "coverage"


def coverage(settings, key, now):
    # Leave the current partial week and the last three days out of comparisons.
    cutoff = now.date() - timedelta(days=3)
    end = cutoff - timedelta(days=cutoff.weekday() + 1)
    start = end - timedelta(days=83)
    combined = {}
    for term in settings["terms"]:
        raw = request("https://search.mediacloud.org/api/search/count-over-time",
                      {"Authorization": "Token " + key}, {"q": term, "cs": settings["collection_id"],
                      "platform": "onlinenews-mediacloud", "start": start.isoformat(), "end": end.isoformat()})
        points = {}
        for row in raw["count_over_time"]["counts"]:
            day = date.fromisoformat(row["date"][:10])
            if day in points or not start <= day <= end:
                raise SourceError("unexpected daily coverage interval")
            count, total = number(row["count"]), number(row["total_count"])
            if not (isinstance(count, int) and isinstance(total, int) and 0 <= count <= total):
                raise SourceError("invalid daily story count")
            points[day] = (count, total)
        if len(points) != 84:
            raise SourceError("incomplete twelve-week series")
        rows = []
        for i in range(12):
            week = start + timedelta(days=i * 7)
            counts = [points[week + timedelta(days=j)] for j in range(7)]
            matching, indexed = map(sum, zip(*counts))
            rows.append([week.isoformat(), matching, indexed, round(100 * matching / indexed, 2) if indexed else None])
        combined[term] = rows
    return [{"title": term.capitalize(), "note": settings["collection_name"] + " · Monday–Sunday. A story can match more than one query.",
             "headers": ["Week starting", "Matching stories", "All indexed stories", "Share (%)"], "rows": rows}
            for term, rows in combined.items()]


READERS = {"mediacloud": ("MEDIA_CLOUD_API_KEY", coverage, 7)}

def search_sample(settings, destination, key, now):
    """Keep local word membership only. No text, story identifiers, URLs or search logs."""
    import re
    import unicodedata
    target = destination / "title-index.json"
    cutoff = now.date() - timedelta(days=3)
    end = cutoff - timedelta(days=cutoff.weekday() + 1)
    first = end - timedelta(days=83)
    weeks = {}
    if target.exists():
        old = json.loads(target.read_text())
        if old["collection"] == settings["collection_id"]:
            weeks = {w["start"]: w for w in old["weeks"] if first.isoformat() <= w["start"] <= end.isoformat()}
    # Keep each complete week independently. A quota response can then resume
    # on a later run without repeating successful requests.
    for offset in reversed(range(12)):
        start = first + timedelta(weeks=offset)
        if start.isoformat() in weeks:
            continue
        result = request("https://search.mediacloud.org/api/search/sample",
                         {"Authorization": "Token " + key},
                         {"q":"*", "cs":settings["collection_id"], "platform":"onlinenews-mediacloud",
                          "start":start.isoformat(), "end":(start + timedelta(days=6)).isoformat(),
                          "limit":1000})
        stories = result["sample"]
        if not isinstance(stories, list) or len(stories) > 1000:
            raise SourceError("unexpected story result")
        index = {}
        size = 0
        for item in stories:
            title = item.get("title")
            if not isinstance(title, str) or not title.strip():
                continue
            words = set(re.findall(r"[^\W_]+", unicodedata.normalize("NFKC", title).lower()))
            if not words:
                continue
            for word in sorted(words):
                if len(word) <= 70:
                    index.setdefault(word, []).append(size)
            size += 1
        if size < 10:
            raise SourceError("too few searchable titles")
        weeks[start.isoformat()] = {"start":start.isoformat(), "size":size, "words":index}
        print("Title index", start.isoformat(), size, "sampled news titles")
        tmp = target.with_suffix(".tmp")
        tmp.write_text(json.dumps({"collection":settings["collection_id"], "weeks":[weeks[k] for k in sorted(weeks)]},
                                  ensure_ascii=False, separators=(",", ":")) + "\n")
        tmp.replace(target)


def main():
    directory = ROOT / "web" / SECTION
    settings = json.loads((directory / "settings.json").read_text())
    destination = directory / "captures"
    destination.mkdir(exist_ok=True)
    now = datetime.now(timezone.utc)
    if token := os.environ.get("MEDIA_CLOUD_API_KEY"):
        try:
            search_sample(settings, destination, token, now)
        except (OSError, ValueError, TypeError, KeyError, AttributeError) as exc:
            reason = str(exc) if isinstance(exc, SourceError) else type(exc).__name__
            print(f"::warning::Headline sample unavailable ({reason}). Retained completed weeks.")
    for source, (binding, reader, interval) in READERS.items():
        target = destination / (source + ".json")
        if target.exists():
            prior = json.loads(target.read_text())
            if len(prior["tables"][0]["rows"]) >= 12 and now - datetime.fromisoformat(prior["checked"]) < timedelta(days=interval):
                print(f"{source}: retained current public capture")
                continue
        status_path = destination / (source + "-status.json")
        status = json.loads(status_path.read_text()) if status_path.exists() else {}
        if status.get("error") and now - datetime.fromisoformat(status["attempted"]) < timedelta(hours=12):
            continue
        if not os.environ.get(binding):
            print(f"::warning::{source}: missing {binding}")
            continue
        try:
            data = reader(settings, os.environ[binding], now)
            if not data or not all(part.get("headers") and part.get("rows") for part in data):
                raise SourceError("no usable public rows")
        except SourceError as exc:
            error = str(exc)
        except (ValueError, TypeError, KeyError, IndexError, AttributeError, OSError) as exc:
            detail = f": {exc.args[0]}" if isinstance(exc, KeyError) and str(exc.args[0]).isidentifier() else ""
            error = f"unexpected {type(exc).__name__}{detail}"
        else:
            error = ""
        if error or status.get("error"):
            status_path.write_text(json.dumps({"attempted": now.isoformat(timespec="seconds"), "error": error}) + "\n")
        if error:
            print(f"::warning::{source}: {error}. Last good capture retained.")
            continue
        record = {"checked": now.isoformat(timespec="seconds"), "source": source, "tables": data}
        pending = target.with_suffix(".tmp")
        pending.write_text(json.dumps(record, ensure_ascii=False, indent=2, allow_nan=False) + "\n")
        pending.replace(target)
        print(f"{source}: verified {sum(len(t['rows']) for t in data)} public rows")


def chart_panel(table, source):
    records = sorted(table["rows"], key=lambda row: row[0])
    columns = [3, 1]
    header = table["headers"]
    series = {"rows": records, "headers": header, "columns": columns, "source": source, "title": table["title"]}
    payload = json.dumps(series, ensure_ascii=False, allow_nan=False).replace("<", "\\u003c")
    return ('<div class="series-chart"><script type="application/json">' + payload + '</script>'
            '<div class="chart-controls"></div><div class="chart-picture"></div><p class="chart-reading" aria-live="polite"></p>'
            '<p class="chart-range"></p></div>')


def tables(view, source):
    path = view / SECTION / "captures" / (source + ".json")
    state = path.with_name(source + "-status.json")
    attempt = json.loads(state.read_text()) if state.exists() else {}
    note = ""
    if attempt.get("error"):
        note = (f'<p class="datum">The source did not return a verified table on {escape(attempt["attempted"][:10])} UTC. '
                'The collector will retry.</p>')
    if not path.exists():
        return note or '<p class="datum">Awaiting the first verified capture.</p>' 
    record = json.loads(path.read_text())
    text = [note, f'<p class="datum">Source checked {escape(record["checked"][:10])} UTC</p>']
    for table in record["tables"]:
        text.append(f'<h2>{escape(table["title"])}</h2><p>{escape(table["note"])}</p>')
        text.append(chart_panel(table, source))
        text.append('<details><summary>See the underlying figures</summary>')
        text.append('<div class="data-scroll" tabindex="0" role="region" aria-label="Scrollable data table"><table><thead><tr>')
        for header in table["headers"]:
            text.append(f'<th scope="col">{escape(header)}</th>')
        text.append("</tr></thead><tbody>")
        for row in table["rows"]:
            text.append("<tr>")
            for i, value in enumerate(row):
                label = escape(str(value)) if value is not None else "Unavailable"
                text.append(f'<th scope="row">{label}</th>' if i == 0 else f"<td>{label}</td>")
            text.append("</tr>")
        text.append("</tbody></table></div></details>")
    return "".join(text)


def publish_views(site):
    for page in (site / SECTION).rglob("index.html"):
        html = page.read_text()
        for source in READERS:
            marker = f"<!-- capture:{source} -->"
            if marker in html:
                html = html.replace(marker, tables(site, source))
        page.write_text(html)


if __name__ == "__main__":
    main()
