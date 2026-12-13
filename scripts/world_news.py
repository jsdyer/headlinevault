"""Observe public GDELT releases. Publish counts only, never article content or identifiers."""
from collections import Counter
from datetime import datetime, timedelta, timezone
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
import time
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from zipfile import ZipFile

BASE = "https://data.gdeltproject.org/gdeltv2/"
NAMES = "https://data.gdeltproject.org/api/v2/guides/LOOKUP-COUNTRIES.TXT"
ROOT = Path(__file__).resolve().parents[1] / "web/world"
MB = 1024 * 1024
TAG = re.compile(r"[A-Z0-9_]{2,150}")


def download(url):
    for attempt in range(3):
        try:
            req = Request(url, headers={"User-Agent": "CoolCode Headline Vault (https://coolcode.ca/headlinevault/)"})
            with urlopen(req, timeout=35) as source:
                data = source.read(36 * MB + 1)
                if len(data) > 36 * MB or not data:
                    raise ValueError("Missing or unexpectedly large GDELT file")
                return data
        except OSError as error:
            if attempt == 2 or isinstance(error, HTTPError) and error.code in (400, 401, 403, 404):
                raise
            time.sleep(3 * (attempt + 1))


def release_names(day, hours):
    if not hours or len(set(hours)) != len(hours) or any(type(h) is not int or h not in range(24) for h in hours):
        raise ValueError("Choose distinct UTC release hours between 0 and 23")
    return [f"{day:%Y%m%d}{hour:02}0000.{lang}gkg.csv.zip"
            for hour in sorted(hours) for lang in ("", "translation.")]


def articles(data, name, quality=None):
    with ZipFile(BytesIO(data)) as archive:
        if archive.namelist() != [name[:-4]] or archive.infolist()[0].file_size > 160 * MB:
            raise ValueError("Unexpected GKG archive")
        with archive.open(name[:-4]) as handle:
            skipped, total = 0, 0
            for line in handle:
                if not line.strip():
                    continue
                total += 1
                cells = line.rstrip(b"\r\n").split(b"\t")
                if len(cells) != 27:
                    skipped += 1
                    continue
                if cells[1] != name[:14].encode():
                    raise ValueError("Unexpected GKG observation time")
                # SourceCollectionIdentifier = 1 indicates a web document.
                if cells[2] != b"1" or not cells[4].startswith((b"https://", b"http://")):
                    continue
                # V1Themes and V1Locations contain the distinct tags and geocodes.
                labels = {t for t in cells[7].decode("ascii", "replace").split(";") if TAG.fullmatch(t)}
                codes = set()
                for loc in cells[9].split(b";"):
                    fields = loc.split(b"#")
                    if len(fields) == 7 and re.fullmatch(b"[A-Z]{2}", fields[2]):
                        codes.add(fields[2].decode())
                yield sha256(cells[4]).digest(), codes, labels
            if not total or skipped * 100 > total:
                raise ValueError("Unexpected GKG record format in " + name)
            if quality is not None:
                quality["malformed"] += skipped


def sample(end, hours, fetch=download):
    if end.weekday() != 6:
        raise ValueError("A sample ends on Sunday UTC")
    names = dict(line.split("\t") for line in fetch(NAMES).decode("utf-8").splitlines() if line)
    if not names or not all(re.fullmatch("[A-Z]{2}", k) and v for k, v in names.items()):
        raise ValueError("Invalid GDELT geography list")
    # The lookup has historic names and lists Equatorial Guinea twice.
    # Use the codes in the GKG location fields and current short names.
    for code, name in {"GV": "Guinea", "LO": "Slovakia", "VM": "Vietnam",
                       "IV": "Côte d’Ivoire", "WZ": "Eswatini", "MK": "North Macedonia"}.items():
        if code in names:
            names[code] = name
    totals, located, topics, together = [0] * 7, {}, {}, {}
    seen, ignored = set(), set()
    quality = {"malformed": 0}
    # Files are consumed in timestamp order. Only the first occurrence of
    # an exact web URL is counted, including across both streams.
    with ThreadPoolExecutor(max_workers=2) as pool:
        for i in range(7):
            files = release_names(end - timedelta(days=6-i), hours)
            for name, data in zip(files, pool.map(lambda path: fetch(BASE + path), files)):
                n = 0
                for key, codes, tags in articles(data, name, quality):
                    n += 1
                    if key in seen:
                        continue
                    seen.add(key)
                    totals[i] += 1
                    ignored.update(codes - names.keys())
                    places = codes.intersection(names)
                    for place in places:
                        located.setdefault(place, [0] * 7)[i] += 1
                        together.setdefault(place, Counter()).update(places - {place})
                        topics.setdefault(place, Counter()).update(tags)
                if not n:
                    raise ValueError("No web records in " + name)
    if not all(totals) or not located or not any(topics.values()):
        raise ValueError("Incomplete week or no classified coverage")
    tags = sorted({t for counter in topics.values() for t in counter})
    index = {t: i for i, t in enumerate(tags)}
    by_place = {}
    for place, counts in sorted(located.items()):
        by_place[place] = {
            "name": names[place], "daily": counts,
            "also": dict(sorted(together[place].items())),
            "themes": {index[k]: v for k, v in sorted(topics[place].items())},
        }
    return {"start": str(end - timedelta(days=6)), "end": str(end), "hours": sorted(hours),
            "totals": totals, "topics": tags, "places": by_place, "unmapped": sorted(ignored),
            "malformed": quality["malformed"]}


def save(path, obj):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    tmp.replace(path)


def refresh(now, root=ROOT, fetch=download):
    # Allow three complete days after Sunday before selecting a week.
    day = now.date() - timedelta(days=4)
    end = day - timedelta(days=(day.weekday()+1) % 7)
    config = json.loads((root / "settings.json").read_text())
    path = root / "editions" / f"{end}.json"
    if not path.exists():
        record = sample(end, config["hoursUTC"], fetch)
        if "CA" not in record["places"] or len(record["places"]) < 2:
            raise ValueError("Coverage comparison is unavailable")
        path.parent.mkdir(exist_ok=True)
        save(path, record)
    weeks = sorted((x.stem for x in path.parent.glob("????-??-??.json")), reverse=True)
    save(root / "editions.json", {"checked_at": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "weeks": weeks})
    print("Verified GDELT edition through", end)


if __name__ == "__main__":
    refresh(datetime.now(timezone.utc))
