"""Prepare the fixed edition from Google's official chart embeds. Standard library only."""
import datetime as dt
import hashlib
import json
import math
import re
import sys
import time
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
EMBED = "https://books.google.com/ngrams/interactive_chart?"
CONFIG = json.loads((ROOT/"web/edition.json").read_text())


def source(corpus, terms):
    return EMBED + urlencode(dict(content=",".join(terms),year_start=CONFIG["start"],
                                   year_end=CONFIG["end"],corpus=corpus,smoothing=0))


def extract(html, terms):
    block = re.search(r'<script id="ngrams-data" type="application/json">(.*?)</script>',html,re.S)
    if not block:
        raise ValueError("Google Books chart is missing")
    rows = json.loads(block[1])
    values = {}
    for row in rows:
        label = row["ngram"]
        a = row["timeseries"]
        if (label in values or row["type"] != "NGRAM"
            or len(a) != CONFIG["end"] - CONFIG["start"] + 1
            or not all(type(x) in (int,float) and math.isfinite(x) and 0 <= x <= 1 for x in a)):
            raise ValueError("Unexpected values for "+label)
        values[label] = [float(f"{n*1e6:.9g}") for n in a]
    if set(values) != set(terms):
        raise ValueError(f"Requested {terms}, received {list(values)}")
    return values


def run(cache):
    cache.mkdir(exist_ok=True,parents=True)
    data = {"start":CONFIG["start"],"end":CONFIG["end"],"corpora":{},"sources":[]}
    errors = []
    for lang, label, *terms in CONFIG["groups"]:
        link = source(lang,terms)
        dest = cache/(hashlib.sha256(link.encode()).hexdigest()+".html")
        try:
            if not dest.is_file():
                req = Request(link,headers={"User-Agent":"CoolCode Word Timeline (https://coolcode.ca/wordtimeline/)"})
                time.sleep(1.5)
                with urlopen(req,timeout=35) as res:
                    html = res.read().decode()
                extract(html,terms)
                dest.write_text(html)
            values = extract(dest.read_text(), terms)
            print(label,len(values),flush=True)
            bucket = data["corpora"].setdefault(lang,{})
            if set(values).intersection(bucket):
                raise ValueError("Duplicate words")
            bucket.update(values)
            data["sources"].append(dict(label=label, url=link, saved=dt.datetime.fromtimestamp(dest.stat().st_mtime,dt.timezone.utc).date().isoformat()))
        except Exception as e:
            errors.append(label)
            print(label, e,flush=True)
    if errors:
        raise SystemExit(f"No changes. Review {errors}")
    p = ROOT/"web/words.json"
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n")
    tmp.replace(p)


if __name__ == "__main__":
    run(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/".cache")
