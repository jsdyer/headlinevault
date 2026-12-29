"""Check the local comparison and private hand-off at wide and narrow widths."""
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import os
import threading
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
screens = root / "browser-checks"
screens.mkdir(exist_ok=True)
server = ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root/'dist')))
threading.Thread(target=server.serve_forever,daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}/"

with sync_playwright() as driver:
    browser = driver.chromium.launch(executable_path=os.getenv("WORD_CHROMIUM") or None)
    for width in (1280, 350, 320):
        page=browser.new_page(viewport={"width":width,"height":920})
        page.set_default_timeout(45000)
        errors, requests = [], []
        page.on("pageerror",lambda err: errors.append(str(err)))
        def route(r):
            if r.request.url.startswith(base):
                return r.continue_()
            requests.append(r.request.url)
            return r.fulfill(status=200,content_type="text/html",body="<p>Official comparison</p>")
        page.route("**/*",route)
        page.goto(base)
        page.wait_for_selector('#graph polyline')
        assert "1902" in page.inner_text("#discovery")
        assert not requests
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.screenshot(path=str(screens/f"{width}.png"),full_page=True)
        page.locator('#examples button').last.click()
        assert "Montréal" in page.inner_text("#heading")
        page.click('#scale')
        page.focus('#scrubber')
        page.keyboard.press('End')
        assert page.inner_text("#year")=='2022'
        page.click('#share')
        page.reload()
        page.wait_for_selector('#graph polyline')
        assert page.inner_text('#year')=='2022'
        assert page.locator('#scale').get_attribute('aria-pressed')=='true'
        page.click('#annual summary')
        page.wait_for_selector('#tbody tr')
        assert page.locator('#tbody tr').count()==223
        with page.expect_download():
            page.click('#download')
        page.select_option('#lang','en')
        page.fill('#first','maple tree')
        page.fill('#second','apple tree')
        assert not requests
        page.click('#submit')
        page.wait_for_selector('iframe')
        page.frame_locator('iframe').get_by_text('Official comparison').wait_for()
        assert len(requests)==1 and requests[0].startswith('https://books.google.com/ngrams/interactive_chart?')
        assert "maple+tree%2Capple+tree" in requests[0]
        assert page.locator('#fallback').get_attribute('href').startswith("https://books.google.com/ngrams/graph?")
        page.click('#share')
        page.reload()
        page.wait_for_selector('#external-note')
        assert not page.locator('iframe').count() and len(requests)==1
        assert not errors,errors
        assert not page.locator('#gazette').is_visible()
        page.goto(base+'#issue=double&view=play')
        page.wait_for_selector('#years-box button')
        for i,year in enumerate([1901,1939,1966,1895,1946,2018,1987,1885]):
            assert page.locator('#issues').input_value()==str(i)
            assert not page.locator('#answers').is_visible()
            page.locator('#years-box button', has_text=str(year)).press('Enter')
            assert 'Exactly right' in page.inner_text('#ask')
            assert str(year) in page.inner_text('#stamp')
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            if i==0:
                assert '23.44' in page.inner_text('#readings')
            if i<7:page.click('#next-paper')
        assert '8 / 8' in page.inner_text('#record')
        page.click('#next-paper')
        assert page.inner_text('#record')=='Your turn'
        page.goto(base+'#issue=double&view=answer')
        page.wait_for_selector('#chart-links button')
        assert page.inner_text('#record')=='Answer'
        page.locator('#chart-links button').first.click()
        assert page.input_value('#smooth')=='0'
        assert page.input_value('#second')=='Toronto'
        assert page.inner_text('#year')=='1901'
        page.click('#lead button')
        assert '1901' in page.inner_text('#lead')
        page.goto(base+'#issue=missing&view=answer')
        page.wait_for_selector('#invalid')
        assert page.is_hidden('#answers')
        assert len(requests)==1 and not errors, errors
        page.close()
    browser.close()
server.shutdown()
