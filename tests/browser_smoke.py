"""Exercise the built starter at a project subpath in Chromium."""
from datetime import date, timedelta
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / "dist", Path(temporary) / "example-tool")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temporary))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.getenv("CHROME_BIN"))
                page = browser.new_page(viewport={"width": 1280, "height": 1000})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.route("https://coolcode-visitor-api.jeffdyer.workers.dev/**",lambda route:route.abort())
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/")
                page.locator("#word-game").press("Enter")
                page.wait_for_selector("#years-box button")
                assert page.url.endswith("/wordtimeline/#issue=sport&view=play")
                assert page.locator("body").get_attribute("data-tool-id") == "wordtimeline"
                assert page.locator("#parent-tool").get_attribute("href") == "/headlinevault/"
                assert "lacrosse" in page.inner_text("#headlines")
                page.get_by_role("button", name="1895", exact=True).press("Enter")
                assert "Exactly right" in page.inner_text("#ask")
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/")
                page.route("**/api/headlinevault/trove",lambda r:r.fulfill(headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type"},json={"rows":[{"title":"Source match","url":"https://trove.nla.gov.au/record","info":"Source date"}]}))
                page.click("#other-collection summary")
                page.locator("#other-collection [data-example]").first.click()
                page.wait_for_selector("#other-collection li a")
                assert page.inner_text("#other-collection li a")=="Source match"
                page.fill("#other-query","changed")
                assert page.locator("#other-collection li").count()==0
                page.click("#other-collection summary")
                page.wait_for_selector(".record")
                initial = page.locator(".record").count()
                assert initial > 0
                assert page.locator('#browse-paper option').count() > 1
                assert page.locator('#browse-town option').count() > 1
                assert page.get_by_role('button',name='Copy page citation').count() == initial
                page.locator('#reference-date').fill('2000-02-29')
                assert page.inner_text('#paper-day') == '1900-02-28'
                assert page.is_disabled('#earlier')
                if initial > 1:
                    page.click('#later')
                    scan = page.locator('.record .scan').nth(1)
                    assert page.get_attribute('#sheet-title','href') == scan.get_attribute('href')
                    page.click('#preview-pin')
                    assert page.inner_text('#pin-count') == '1'
                    page.click('#see-sheet')
                    assert scan.evaluate('(n) => n === document.activeElement')
                    page.check('#pinned-only')
                    assert page.inner_text('#folio') == '1 of 1 pinned'
                    page.click('#preview-pin')
                    assert page.is_visible('#no-sheets') and not page.is_visible('#reader')
                    page.uncheck('#pinned-only')
                page.click('#clear-fields')
                assert not page.input_value('#query') and not page.input_value('#start')
                assert page.locator('.record').count() == initial
                page.click('#load-capture')
                attempts = []

                def temporary_failure(route):
                    attempts.append(route.request.url)
                    if len(attempts) == 1:
                        route.fulfill(status=503, json={"error": {
                            "code": "loc_http_503",
                            "message": "The Library of Congress returned HTTP 503 for this search."
                        }})
                    else:
                        route.fulfill(json={'fetched_at':'2026-11-25T12:00:00Z','data':{'results':[],'pagination':{'of':0}}})

                page.route("https://coolcode-visitor-api.jeffdyer.workers.dev/api/newspapers/search**", temporary_failure)
                page.locator('#century-search').click()
                page.wait_for_function("document.querySelector('#status').textContent.includes('HTTP 503')")
                page.wait_for_function("document.querySelector('#status').textContent.includes('Loaded 0')")
                assert len(attempts) == 2 and attempts[0] == attempts[1]
                assert "after one retry" in page.locator("#status").inner_text()
                assert page.locator('#start').input_value() == '1900-02-28'
                assert page.locator('#query').input_value() == ''
                page.locator('#load-capture').click()
                page.unroute('https://coolcode-visitor-api.jeffdyer.workers.dev/api/newspapers/search**')
                page.locator(".record button").first.click()
                assert page.locator("#pin-count").inner_text() == "1"
                page.locator("#pinned-only").check()
                assert page.locator(".record").count() == 1
                page.locator("#pinned-only").uncheck()
                page.locator("#query").fill("Halifax explosion")
                assert "qs=Halifax" in page.locator("#source-search").get_attribute("href")
                with page.expect_download() as download:
                    page.locator("#export-json").click()
                assert download.value.suggested_filename.endswith(".json")
                page.locator("#recovery summary").click()
                assert page.locator("#source-json-url").input_value() == ""
                page.locator("#start").fill("1917-12-06")
                page.locator("#end").fill("1917-12-31")
                page.locator("#use-source-json").click()
                source = page.locator("#source-json-url").input_value()
                assert "qs=Halifax" in source
                raw = {"results": [{"id": "https://www.loc.gov/resource/sn12345678/1917-12-10/ed-1/?sp=2", "url": "https://www.loc.gov/resource/sn12345678/1917-12-10/ed-1/?sp=2", "title": "Imported Halifax report", "date": "1917-12-10"}], "pagination": {"current": 1, "perpage": 12, "of": 18, "next": source.replace("sp=1", "sp=2")}}
                page.locator("#source-json-url").fill(source.replace("www.loc.gov", "evil.example"))
                page.locator("#source-import").set_input_files({"name": "source.json", "mimeType": "application/json", "buffer": json.dumps(raw).encode()})
                page.wait_for_function("document.querySelector('#status').textContent.includes('Could not import source JSON')")
                assert page.locator(".record").count() == initial
                assert page.locator("#pin-count").inner_text() == "1"
                page.locator("#use-source-json").click()
                page.locator("#source-import").set_input_files({"name": "source.json", "mimeType": "application/json", "buffer": json.dumps(raw).encode()})
                page.wait_for_function("document.querySelector('#mode').textContent === 'IMPORTED SOURCE JSON'")
                assert page.locator(".record").count() == 1
                assert page.locator(".record h3").inner_text() == "Imported Halifax report"
                assert page.locator("#date-kind").inner_text() == "import date (UTC)"
                assert page.locator("#pin-count").inner_text() == "1"
                # Change the form, then paginate the imported query: recovery must describe the attempted page.
                page.locator("#query").fill("unrelated form edit")
                assert page.locator("#source-json-url").input_value() == source
                def declined(route):
                    assert page.locator("#source-import").is_disabled()
                    assert page.locator("#import").is_disabled()
                    route.fulfill(status=403, content_type="text/html", body="declined")
                page.route("https://coolcode-visitor-api.jeffdyer.workers.dev/api/newspapers/search**", declined)
                # Respect the request spacing after the earlier century-date lookup.
                page.wait_for_timeout(3600)
                page.locator("#next").click()
                page.wait_for_function("document.querySelector('#status').textContent.includes('HTTP 403')")
                assert page.locator("#saved-fallback").is_visible()
                assert "saved pages" in page.locator("#saved-fallback").inner_text()
                assert "sp=2" in page.locator("#source-json").get_attribute("href")
                assert "qs=Halifax" in page.locator("#source-json").get_attribute("href")
                assert "sp=2" in page.locator("#source-search").get_attribute("href")
                assert page.locator(".record").count() == 1
                assert page.locator(".record h3").inner_text() == "Imported Halifax report"
                assert page.locator("#pin-count").inner_text() == "1"
                page.locator("#pinned-only").check()
                assert page.locator(".record").count() == 1
                assert page.locator(".record h3").inner_text() != "Imported Halifax report"
                page.locator("#pinned-only").uncheck()
                page.locator("#query").fill("Halifax")
                page.locator("#start").fill("1800-01-01")
                page.locator("#end").fill("1930-12-31")
                page.locator('details.advanced summary').click()
                for selector in ["#state","#city","#title","#lccn"]:
                    page.locator(selector).fill("")
                page.wait_for_timeout(3600)
                page.locator("#search-button").click()
                page.get_by_role("link",name="The Evening Post, front page").wait_for()
                assert page.get_by_role("link",name="Morning Oregonian, front page").is_visible()
                page.screenshot(path=str(screenshots / "desktop.png"), full_page=True)
                page.set_viewport_size({"width": 390, "height": 844})
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                page.screenshot(path=str(screenshots / "mobile.png"), full_page=True)
                # Each indexable example has real source links before script execution.
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/search/canadian-railways-1900/")
                assert page.locator("ol a[href^='https://www.loc.gov/']").count() > 0
                assert page.locator("link[rel='canonical']").get_attribute("href") == "https://coolcode.ca/headlinevault/search/canadian-railways-1900/"
                page.get_by_role("link", name="Open this search and change filters").click()
                page.wait_for_function("document.querySelector('#query')?.value === 'Canadian railway'")
                assert page.locator(".record").count() > 0
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/search/halifax-explosion-1917/")
                assert page.locator("ol li a").count() == 4
                assert page.locator("link[rel='canonical']").get_attribute("href") == "https://coolcode.ca/headlinevault/search/halifax-explosion-1917/"
                page.get_by_role("link",name="Open and edit the Halifax newspaper search").click()
                page.get_by_role("link",name="The Evening Post, front page").wait_for()
                assert page.locator("#query").input_value() == "Halifax"
                assert page.locator("#saved-fallback ol li").count() == 4
                # World news uses a retained real edition so future defaults may change.
                page.get_by_role('link',name='World news').click()
                page.wait_for_selector('#shares>div')
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/world/#week=2026-12-06&a=CA&b=UK&tag=ELECTION")
                page.wait_for_function("document.querySelector('#shares').innerText.includes('94 of 1,684')")
                assert '223 of 5,012' in page.inner_text('#shares')
                assert '333 articles' in page.inner_text('#overlap')
                assert page.locator('#counts tr').count() == 7
                page.select_option('#second','AS')
                page.fill('#find','housing prices')
                page.locator('#choices button').first.click()
                assert 'ECON_HOUSING_PRICES' in page.inner_text('#topic')
                page.click('#share')
                page.reload()
                page.wait_for_selector('#shares>div')
                assert page.input_value('#second') == 'AS'
                if page.locator('#week option').count() > 1:
                    older = page.locator('#week option').last.get_attribute('value')
                    page.select_option('#week', older)
                    page.wait_for_function('week => document.querySelector("#sampling").innerText.includes(week)',arg=older)
                    page.select_option('#week', '2026-12-06')
                    page.wait_for_function("document.querySelector('#sampling').innerText.includes('2026-12-06')")
                assert 'ECON_HOUSING_PRICES' in page.inner_text('#topic')
                page.click('#swap')
                assert page.input_value('#second') == 'CA'
                page.select_option('#first','CA')
                assert page.input_value('#second') == 'AS'
                page.locator('#related button').first.click()
                assert page.input_value('#second') != 'AS'
                page.set_viewport_size({"width": 320, "height": 844})
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                page.screenshot(path=str(screenshots / "world-mobile.png"), full_page=True)
                page.set_viewport_size({"width": 390, "height": 844})
                # Exercise the local news comparison against a stable sample.
                weeks = [{"start":f"2026-01-{i:02d}", "size":10,
                          "words":{"canada":[1,2],"canadian":[2,3],"mexico":[3,4]}}
                         for i in [1,8,15,22,29]]
                page.route("**/captures/title-index.json",lambda r:r.fulfill(json={"weeks":weeks}))
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/coverage/")
                page.wait_for_selector("#custom-chart svg")
                page.fill("#topic", "Canada Canadian")
                page.fill("#topic-compare", "Mexico")
                page.select_option("#rule","any")
                page.select_option("#period","4")
                assert "4 matched both topics and 16 matched at least one" in page.inner_text("#search-status")
                assert page.locator("#custom-chart svg path").count() == 2
                assert page.locator("#custom-rows tr").count() == 4
                assert "12 of 40" in page.inner_text("#search-status")
                page.click("#custom-counts summary")
                page.click("#more-news summary")
                assert 'article_title:"canada" OR article_title:"canadian"' in page.inner_text("#queries")
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                page.click("#feature-mode")
                assert page.locator("#features svg").count() >= 2
                page.click("#search-mode")
                assert page.input_value("#topic-compare") == "Mexico"
                assert page.input_value("#period") == "4"
                # Opening the full collection and editing fields must never forward a search.
                posts = []
                def counts(route):
                    headers = {"Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"Content-Type",
                               "Access-Control-Allow-Methods":"POST, OPTIONS", "Access-Control-Expose-Headers":"Retry-After"}
                    if route.request.method == "OPTIONS":
                        return route.fulfill(status=204, headers=headers)
                    request = route.request
                    assert request.method == "POST" and "referer" not in request.headers
                    assert request.url.endswith("/api/headlinevault/counts")
                    query = request.post_data_json
                    posts.append(query)
                    if len(posts) == 2:
                        return route.fulfill(status=429, headers={**headers,"Retry-After":"32"}, json={"error":{"code":"rate_limit"}})
                    if len(posts) == 3:
                        return route.fulfill(status=503, headers=headers, json={"error":{"code":"not_configured"}})
                    end = date.fromisoformat(query["end"])
                    rows = [[str(end-timedelta(days=83-i*7)), i, 100] for i in range(12)]
                    route.fulfill(headers=headers, json={"data":{"collection":34412234, "rows":rows}, "fetched_at":"2026-04-02T00:00:00Z"})
                page.route("**/api/headlinevault/counts",counts)
                page.click("#live-mode")
                assert page.input_value("#live-topic") == "Canada Canadian"
                assert page.input_value("#live-rule") == "any"
                page.fill("#live-topic","stars *")
                page.click("#live-submit")
                assert "letter or number" in page.inner_text("#live-status")
                page.fill("#live-topic","space station")
                page.select_option("#live-rule","phrase")
                selected = page.select_option("#live-end",index=2)[0]
                assert not posts
                page.click("#live-submit")
                page.wait_for_selector("#live-chart svg", timeout=5000)
                assert posts == [{"query":"space station", "mode":"phrase", "end":selected}]
                assert "66 of 1,200 indexed stories (5.5%)" in page.inner_text("#live-status")
                assert page.locator("#live-rows tr").count() == 12
                page.select_option("#live-chart label:first-child select", "1")
                assert "High 11" in page.inner_text("#live-chart .chart-range")
                page.click("#live-counts summary")
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                page.click("#search-mode")
                assert page.input_value("#topic-compare") == "Mexico"
                page.click("#live-mode")
                assert page.input_value("#live-topic") == "space station"
                page.click("#live-submit")
                page.wait_for_function("document.querySelector('#live-status').textContent.includes('32 seconds')",timeout=5000)
                assert not page.is_visible("#live-chart")
                page.click("#live-submit")
                page.wait_for_function("document.querySelector('#live-status').textContent.includes('not connected')",timeout=5000)
                assert len(posts)==3 and "space" not in page.url
                page.click("#live-submit")
                page.click("#keep-topic")
                assert page.is_disabled("#live-end") and page.input_value("#live-end")==selected
                assert len(posts)==4
                page.fill("#live-topic","space flight")
                page.click("#live-submit")
                page.wait_for_selector("#comparison-summary")
                assert len(posts)==5 and posts[-1]["end"]==selected
                assert page.locator("#live-chart path").count()==2
                assert "same count in 12" in page.inner_text("#comparison-summary")
                assert page.locator("#live-head th").count()==4
                assert "Both" not in page.inner_text("#live-head")
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                page.click("#restore-kept")
                assert page.input_value("#live-topic")=="space station"
                page.click("#unkeep")
                assert len(posts)==5 and page.is_enabled("#live-end")
                assert "space" not in page.url
                page.click("#search-mode")
                page.fill("#topic-compare", "Canadian CANADA")
                page.press("#topic-compare","Enter")
                assert "same words" in page.inner_text("#search-status")
                assert not page.is_visible("#custom-chart")
                page.fill("#topic", "missing")
                page.fill("#topic-compare", "Mexico")
                page.press("#topic-compare","Enter")
                assert "0 of 40" in page.inner_text("#search-status")
                assert page.is_visible("#custom-chart")
                page.fill("#topic-compare", "")
                page.press("#topic","Enter")
                assert "No sampled" in page.inner_text("#search-status")
                assert not page.is_visible("#custom-chart")
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/coverage/?view=full")
                page.wait_for_selector("#live-topic")
                assert not page.input_value("#live-topic")
                assert "one-time" in page.inner_text("#live-consent")
                assert "latest 12 complete weeks" in page.inner_text("main")
                assert len(posts)==5
                page.fill("#live-topic","Canada")
                page.click("#use-sample")
                page.wait_for_selector("#custom-chart svg")
                assert len(posts)==5
                assert not errors, errors
                browser.close()
            print("Browser checks passed: project subpath, real saved pages, pins, export, custom query, raw source import/rejection, recovery pagination, failure retention and mobile layout")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
