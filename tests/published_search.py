"""Test the published Halifax newspaper search without contacting LOC or the search Worker."""
import asyncio
from urllib.parse import parse_qs, urlsplit
from playwright.async_api import async_playwright

BASE = "https://coolcode.ca"
ARTICLE = BASE + "/headlinevault/search/halifax-explosion-1917/"


async def saved_links(page, reviewed):
    # Each tool also carries its own rotating shelf of saved searches.
    # Verify every cited scan even when the current shelf adds more matches.
    panel = page.locator("#saved-fallback")
    assert await panel.is_visible()
    links = await panel.locator("li a").evaluate_all("links => links.map(a => a.href)")
    assert reviewed.issubset(links), reviewed.difference(links)
    return links


async def verify():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        page = await browser.new_page(service_workers="block")
        blocked = asyncio.Event()
        release = asyncio.Event()
        requests = []

        async def restrict(route):
            url = urlsplit(route.request.url)
            if url.hostname == "coolcode-visitor-api.jeffdyer.workers.dev" and url.path == "/api/newspapers/search":
                requests.append(parse_qs(url.query))
                blocked.set()
                await release.wait()
                await route.fulfill(status=503, json={"error": {"code": "source_unavailable"}})
            elif url.hostname == "coolcode.ca" and url.path.startswith("/headlinevault/"):
                await route.continue_()
            else:
                await route.abort()

        await page.route("**/*", restrict)
        response = await page.goto(ARTICLE)
        assert response and response.status == 200
        assert await page.locator('link[rel="canonical"]').count() == 1
        assert await page.locator('link[rel="canonical"]').get_attribute("href") == ARTICLE
        reviewed = set(await page.locator("ol li a").evaluate_all("links => links.map(a => a.href)"))
        assert len(reviewed) == 4
        await page.get_by_role("link", name="Open and edit the Halifax newspaper search").click()
        assert await page.locator('link[rel="canonical"]').count() == 1
        assert await page.locator('link[rel="canonical"]').get_attribute("href") == BASE + "/headlinevault/"
        await page.locator("#saved-fallback li").first.wait_for()
        await saved_links(page, reviewed)
        assert await page.locator("#query").input_value() == "Halifax"
        assert not requests
        for name in ("headlinevault", "oldnews-oddities"):
            if name == "headlinevault":
                await page.locator("#query").fill("halifax")
                await page.locator("#search-button").click()
            else:
                await page.goto(BASE + "/headlinevault/oldnews-oddities/")
                assert await page.locator('body').get_attribute("data-tool") == name
                assert await page.locator('link[rel="canonical"]').get_attribute("href") == page.url
                await page.wait_for_function("document.querySelector('#topics').children.length > 0")
                await page.locator("#query").fill("halifax")
                await page.locator("#operator").select_option("PHRASE")
                await page.locator("#fromYear").fill("1800")
                await page.locator("#toYear").fill("1930")
                await page.locator("#searchSubmit").click()
            await asyncio.wait_for(blocked.wait(), timeout=12)
            query = requests[-1]
            assert [query[key][0] for key in ("qs","ops","start_date","end_date")] == ["halifax","PHRASE","1800-01-01","1930-12-31"]
            assert query["st"] == ["gallery"]
            pending = await saved_links(page, reviewed)
            assert await page.get_by_role("link",name="The Evening Post, front page").is_visible()
            release.set()
            await page.wait_for_function("document.querySelector('#status').textContent.includes('could not complete')")
            assert await saved_links(page, reviewed) == pending
            print(f"{name} retained all {len(pending)} matches including the four cited scans")
            blocked.clear()
            release.clear()
        await browser.close()


if __name__ == "__main__":
    asyncio.run(verify())
