# Headline Vault

[Open Headline Vault](https://coolcode.ca/headlinevault/) — search historic newspaper pages, inspect original scans and export a research trail.

<!-- coolcode:guide -->
Try Guess the year to see when hockey overtook lacrosse in English books. Word Timeline uses a fictional front page and Google Books frequencies. Return to the newspaper archive to check what papers printed at the time.

In Old News Oddities, open the sea serpent reports and choose Surprise me. Compare the wording with the original scan, save a clipping and try the same phrase across a different decade.
Search any topic with dates, publication place or a newspaper LCCN; pin useful pages and save a JSON receipt or CSV. Saved starting searches load instantly; live searches query the Library of Congress. If a browser cannot read its response, open the exact source JSON and import it locally with its search URL. OCR matches and newspaper claims need checking against the original page.
Use This day 100 years ago to browse the same calendar date a century earlier; select a reference date, newspaper or town, then search OCR words if needed. A blank query is allowed with a date or publication filter. Copy page citations with their original Library of Congress links, or copy a search link that restores filters without searching automatically. The retained collection is shared through data/newspapers.json for other CoolCode newspaper tools. Coverage remains digitized U.S. newspapers, including cross-border reporting; it is not a Canadian newspaper collection.
 Coverage counts digitized issues for the three named titles. A missing day can reflect publication schedules or gaps in the digitized collection. UBC hosts the scans and full-text search, and each issue carries its own rights statement. To see how many issues survive from a decade, select the town and search the decade label such as 1910s.

Search Australian newspapers with Trove from the optional panel beside the main search. How did Australian papers cover the same story? The National Library of Australia supplies these references through Trove. Open a headline to read the page and check its rights. The U.S. filters apply only to the U.S. archive.
In Modern news coverage, compare two topics in the same samples of U.S. national headlines. Choose all or any words per topic and check how many headlines matched both. Open Full collection to check your own topic over any available 12 weeks. Keep the result in this tab and compare a second topic across the same weeks. Check full collection sends your words and period through CoolCode to Media Cloud once. It does not start tracking a topic. Sample comparisons stay on your device. The sample and the two saved examples refresh weekly, keeping the latest twelve complete weeks.
In World news, try Election for Canada and the United Kingdom. Each bar shows the fraction of articles mentioning that place that also carry the tag. Change either place or search the week’s GDELT tags. Check how often both places appear together and which days account for their coverage. The locations come from article text and may differ from the publisher’s country.
<!-- /coolcode:guide -->

## Old News Oddities

[Open the newspaper shelves](https://coolcode.ca/headlinevault/oldnews-oddities/) or jump to [reports of mysterious airships](https://coolcode.ca/headlinevault/oldnews-oddities/topics/mystery-airship-reports/). The four opening topics and the extra Halifax search retain their own dates, original scans and clippings exports. An article documents what a paper printed. A sighting still needs corroboration.

[The Oddities guide](merged/oldnews-oddities/README.md) describes editing the shelves. Their source lives under `merged/oldnews-oddities/`. Both modes use the same search client, Halifax evidence, fallback code, Library request safeguards and topic page builder. The combined build preserves the `oldnews-oddities` reporting ID, existing query parameters and section anchors. Clippings and pins stay in the open page. Export your list before switching views.

[Refresh Old News Oddities](.github/workflows/refresh-oddities.yml) checks all shelves on Wednesday at 09:27 UTC. Run it manually to collect just those searches. Changes to the configuration or watchlist trigger a check of the saved edition. The workflow validates every shelf, commits only the checked data and requests a combined build. The [schedule guard](.github/workflows/schedule-guard.yml) covers both refresh workflows and Pages.

Only [Check and publish](.github/workflows/pages.yml) deploys the site. Choose `offline` for a manual publication from retained data. This takes precedence over `refresh_data`. Every main publication starts from current main, builds both modes in one artifact and checks that the revision is still current before deployment. Published shelf dates are available in [the source receipt](https://coolcode.ca/headlinevault/oldnews-oddities/data/shelf.json).

## World news

[The GDELT Project](https://www.gdeltproject.org/) publishes [Global Knowledge Graph](https://www.gdeltproject.org/data.html) archives. The new [World news](https://coolcode.ca/headlinevault/world/) view uses no credentials. Only aggregate counts and a tag dictionary are saved. The browser requests one weekly file from this site. Tag searches and place choices stay local unless the visitor shares a link.

* Each Thursday the existing workflow runs `python scripts/world_news.py` for the Sunday at least three complete UTC days earlier. It pairs original and translated GKG 2.1 batches from `https://data.gdeltproject.org/gdeltv2/YYYYMMDDHH0000.[translation.]gkg.csv.zip` for each of seven dates. See the [field guide](https://data.gdeltproject.org/documentation/GDELT-Global_Knowledge_Graph_Codebook-V2.1.pdf) and [country codes](https://data.gdeltproject.org/api/v2/guides/LOOKUP-COUNTRIES.TXT).
* Web records use the first exact document URL seen that week, with an in-memory digest for deduplication. Distinct V1Locations country codes and V1Themes tags count once per document. A document can count toward many places, including both compared places. Unmapped codes have no place row. The country list uses short names for GV (Guinea), LO (Slovakia), VM (Vietnam), IV (Côte d’Ivoire), WZ (Eswatini) and MK (North Macedonia) to correct ambiguous or historical lookup labels. Daily denominators include every sampled web document first seen that day. Classifications can be wrong, similar stories can recur under different URLs, and sample slots leave large parts of each day out.
* `web/world/editions.json` indexes immutable `editions/YYYY-MM-DD.json` files by Sunday. Each has UTC dates, hours, all daily totals, a sorted tag dictionary and country rows. A row gives daily place counts, weekly shared counts by other place and counts keyed by the tag’s numeric dictionary index. Consumers should look up a tag in each edition separately.
* To extend, edit `web/world/settings.json`. For example, add 14 to hoursUTC to include two more releases per day in future samples. Change first, second, topic and suggestions to existing codes for new examples. Places and tags come from the data. Rebuild with `python3 scripts/build.py` and run the tests below. Push to main to publish. Actions → Headline Vault → Run workflow with refresh_data checked also collects an eligible week if missing. A missing archive, a timestamp mismatch or over 1% malformed rows in any batch stops publication and leaves the last good edition in place. Blank lines are ignored. Isolated malformed lines are excluded and the count is shown for that week.

## Use it

The reading room steps through pages already loaded in this tab. Select a title to open the Library of Congress scan, or choose **View in results** for the page details and OCR excerpt. Pinning a page here also pins its result card. **Show pinned pages only** narrows both views, including pages pinned during earlier searches. **Clear fields** leaves results and pins intact. The century date preview also runs locally until you choose **Browse 100 years earlier**.

1. Load a saved starting search or enter your own words. Choose an exact phrase, all/any words or a proximity search.
2. Narrow dates, state/city of publication, exact newspaper title or LCCN. These fields are not restricted to a demonstration list.
3. **Search the archive** sends the form through the CoolCode newspaper endpoint to the public loc.gov API. Previous results stay available during slow/failed requests. The Library currently allows 20 JSON requests/minute; the app spaces requests at least 3.5 seconds and has a bounded 90-second timeout.
4. Open **Page & OCR** to inspect the full original. Results are newspaper *pages*, not isolated articles. An opening OCR excerpt may not contain the matched phrase.
5. Pin pages, then save a research receipt or CSV. With no pins, the export contains the current result page. Pins can span searches. Receipts preserve page links, query, retrieval date and source metadata; importing a receipt happens locally and preserves existing pins.

A source count is the Library's count for that query, not a count of verified events or all newspaper coverage. More than 100,000 matches should be narrowed before deep pagination. Do not infer absence from an empty search.

## When a live search fails

If the Library returns a temporary HTTP 502, 503 or 504, the browser can repeat
the same search once after eight seconds. Each attempt has its configured
time limit. A retry can extend the full search by at most 30 seconds, including
the wait. With the default settings the first attempt has up to 90 seconds
and the whole search has up to 120 seconds. Redirects stop the request
without forwarding private access details. The browser skips the retry when
the original time is almost up, the service sends
a Retry-After header, or the Library requests verification. Rate limits also
stop the search. Each attempt goes through the shared service, so recovery
leaves the first failure eligible for logging. Results can come from its cache.

The shared service can report source errors or rate limits. Retry after the indicated interval. Earlier results and pins stay available, and both recovery links keep the **attempted query and result page**, including a failed next-page request.

Open **Bring in results from the Library website**:

1. **Open source JSON for this search** opens the exact query directly at the official Library website. If it returns JSON, save that response as a `.json` file. If it shows verification or an error, follow the Library's instructions; an HTML page is not search data.
2. Keep the complete source JSON URL with the saved file. Paste it in **Exact source JSON URL**, or choose **Use the linked search URL** when the file came from the current link, then choose **Import Library JSON**. The URL supplies the query, dates, filters, page and page size; the importer checks the response's page information against it. Unsupported or ambiguous URLs are rejected.
3. Read the imported pages, pin them, and export normally. Imports do not send file contents anywhere or clear earlier pins. Their displayed date is explicitly **import date**, not an invented source retrieval/capture time. Saved app receipts remain importable.

Live searches use the same Library gallery view as Old News Oddities. Matching
queries can share a cached response across the two tools. The Library's reported
total can vary between captures. Older JSON search URLs without a view setting
still work for imports.

The API request uses the Library's documented `at=results,pagination` projection to avoid unnecessary response fields. This reduces transferred data; it cannot guarantee service availability or faster query execution. No proxy or Cloudflare change is required for the local import option.

## Expand or customize

Edit [`web/config.json`](web/config.json). `defaults` controls the initial form. The `collections` array defines convenient saved starting searches; it does **not** limit live searches or require a code change when its length changes. For example append:

```json
{"id":"halifax","label":"Halifax in 1917","description":"Contemporary U.S. reporting about Halifax.","query":"Halifax explosion","operation":"PHRASE","start":"1917-12-01","end":"1917-12-31"}
```

`state`, `city`, `title`, `lccn` and `sort` can also be set per collection. Titles must match the Library's spelling; LCCN is usually a more stable newspaper identifier. `pageSize` is configurable from 1–100; there is no fixed collection count. Keep `minimumRequestIntervalMs` at least 3000 (default 3500), and `requestTimeoutMs` at most 120000.

Changing config and pushing to `main` publishes the new starting-search choices. A newly added search works live immediately; to populate or refresh its saved capture:

```sh
python3 scripts/collect.py --collection halifax
# Or refresh every configured collection:
python3 scripts/collect.py
node --test tests/*.test.mjs merged/oldnews-oddities/tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 -m unittest discover -s merged/oldnews-oddities/tests -v
python3 scripts/build.py
```

Commit `web/config.json` and the generated `web/data/captures.json`, then push. Alternatively use **Actions → Headline Vault · Check and publish → Run workflow**, enable **Refresh saved searches, Media Cloud counts and the GDELT sample**, and run it on `main`. Collection writes only after all selected requests succeed; a failed refresh does not overwrite the last usable file. The default build is offline. Collection is owner-triggered, not a daily archive scrape. Reload an open browser tab to see a newly published configuration/capture.

## Source, rights and privacy

- [Chronicling America](https://www.loc.gov/collections/chronicling-america/), Library of Congress / National Digital Newspaper Program. The modern loc.gov API replaced the legacy Chronicling America API in 2025. No account or key is required.
- [Official newspaper query guide](https://github.com/LibraryOfCongress/data-exploration/blob/master/loc.gov%20JSON%20API/Chronicling_America/README.md), [API rate limits](https://www.loc.gov/apis/json-and-yaml/working-within-limits/), [rights and access](https://www.loc.gov/collections/chronicling-america/about-this-collection/rights-and-access/).
- The Library believes collection newspapers are public domain or have no known restrictions. Check the individual original for reuse; the app does not provide a new blanket licence for third-party material.
- Coverage is digitized **U.S. newspapers**, potentially reporting on Canadian subjects. It is not a complete Canadian newspaper archive. Historic text can be inaccurate or offensive.
- An explicit search sends fields through the CoolCode newspaper endpoint to the Library. It shares recent results for up to an hour. Page thumbnails load from the Library. Pins and imported receipts stay in the tab.

## Development

Source: `web/`. Configuration: `web/config.json`. Saved search data: `web/data/captures.json`. Collector: `scripts/collect.py` (standard library). Tests cover parameter encoding, receipt validation, safe URLs, CSV exports, configurable collection expansion, exact raw JSON import context and timestamps, failure messages, and failure-safe collection. GitHub Actions runs the offline tests/build and a browser smoke check before GitHub Pages publication. Generated `dist/` is not committed.

## Date browsing and shared newspaper collection

Use a blank OCR query with a date, town, paper or LCCN to browse pages rather than matching an artificial word. **This day 100 years ago** uses the selected reference date minus100 calendar years, clamping February29 to February28 if needed. Its source is still Chronicling America’s U.S. newspapers; coverage and title dates vary. The selected current paper/town filters remain active.

Paper and town selectors are derived from all retained captures, not a fixed list; custom inputs accept other supported papers. Copy a page citation for the original scan, exact source date and page number, or copy the query link to reproduce its filters. Shared links restore filters but do not silently send a live search. OCR search happens at the provider; excerpts may not contain the match, and a scan should be checked before quotation.

Every offline build derives `data/newspapers.json` (`coolcode.newspaper-collection.v1`) from the actual retained captures. It exposes paper/LCCN/place metadata and absolute config/capture URLs for reuse by Old News Oddities. Consumers must retain each capture’s own `capturedAt`, source URL, query and coverage, rather than substituting the manifest maximum date. No API key or new collector schedule is needed. Update starting searches in `web/config.json`, run `python3 scripts/collect.py` or its existing manual workflow refresh, validate and publish. The generated manifest updates with that build.

## Optional Library of Congress exemption header

If the Library has issued an access-exemption User-Agent, add an **Actions repository secret** named `LOC_USER_AGENT` under **Settings → Secrets and variables → Actions → New repository secret**. The value is the exact one-line value supplied by the Library: email, one space, then the supplied token. Do not include `LOC_USER_AGENT=`, `User-Agent:`, quotes, a JSON object or a newline. Never put the value in `web/`, `config.json`, a commit, an Actions variable or a browser request.

The newspaper workflows pass this secret only to the archive and Oddities collector steps. `scripts/loc_http.py` sends it only to HTTPS `loc.gov` or `www.loc.gov` on the normal HTTPS port. All redirects are rejected before any private header is forwarded. Network errors use sanitized messages; raw response bodies and headers are not logged. A response echoing the header or token is discarded before it could become a published capture. Without this optional secret, the collector uses its ordinary public User-Agent; it may still encounter the provider's verification challenge.

After adding the secret, manually run the existing Pages workflow with **Refresh saved searches, Media Cloud counts and the GDELT sample** enabled for the archive or run **Refresh Old News Oddities** for the discovery shelves. A normal code push remains an offline/config-change build and does not prove private-header collection succeeded. The existing request intervals and atomic last-good-capture behavior remain in force. For interactive searches, add the same one-line value as an encrypted Cloudflare Worker secret named `LOC_USER_AGENT` on `coolcode-visitor-api`. Deploy the Worker with its `/api/newspapers/search` route. The app sends search parameters to CoolCode. The Worker attaches the issued header to the fixed Chronicling America HTTPS endpoint, rejects redirects, and shares cached results for an hour. Original-source links and downloaded citations continue to point to the Library.

## Searchable examples

The offline build publishes selected saved searches as static pages with their own titles, original-scan citations and capture dates. Each page links to the complete tool with that capture already selected. The featured searches are declared in `scripts/topic_pages.py`.

When the provider declines or delays a search, the tool checks the currently published saved pages for the same filters and terms. It shows these partial matches separately with their original capture dates. Halifax (exact phrase, 1800–1930) is queued for the next full collector refresh.


### Verified Halifax newspaper pages

A submitted search also checks the saved collection as soon as it starts. Four individually reviewed front pages cover the Halifax explosion on December 7–8, 1917. The two New York citations open digitized PDFs at the Library of Congress. The Oregon pages link to University of Oregon Libraries’ Historic Oregon Newspapers, which marks these scans as public domain. Short excerpts support matching, and each citation displays its publication date and archive. The complete live search runs separately and its totals come from the live response. `web/verified-pages.mjs` holds this reviewed evidence separately from scheduled receipts so a later refresh preserves it.

The [1917 Halifax Explosion newspaper front pages](https://coolcode.ca/headlinevault/search/halifax-explosion-1917/) page provides four original scans in static HTML and opens the editable Halifax search with its dates filled in.

## BC historical newspaper issues by town and date

Browse digitized issues from Abbotsford, Bella Coola and New Westminster. Enter a month and day such as 05-06 to see that date across years. Select an issue to open its pages at UBC. [Open the collection](https://coolcode.ca/headlinevault/bc-newspapers/).

Edit the source URLs and example in `feature.json`. Run `python3 scripts/refresh_feature.py` to rebuild the saved collection, then run the normal project tests and build. Source dates and field definitions appear beside the results.

After all three UBC inventories validate, `bc-newspapers/status.json` records the time of that check, including repeat checks that find no changes. The issue dates come from UBC.

## Optional Trove search

Only an explicit submission or example sends the separate query to the shared CoolCode Worker at `/api/headlinevault/trove`. It uses a server secret, limits requests and returns up to ten linked records. Results stay out of saved data and exports. The source link also works during outages.

## Modern news coverage

Open [Modern news coverage](https://coolcode.ca/headlinevault/coverage/) in the navigation. The Headline sample tab searches locally against weekly samples of up to 1,000 headlines returned by Media Cloud’s search/sample API for the U.S. national collection. The inverted index stores word membership per week, with no public story IDs or article text. The collector retains complete weeks for up to twelve weeks.

Enter one topic or add a second topic to compare. **All words** requires each whole word in any order. **Any word** lets you group alternatives such as `Canada Canadian`. Matching ignores capitalization and punctuation. The period menu offers all available weeks and shorter windows of four or eight weeks when available. Each line divides matches by that week's sample size. The summary uses the total sample for the selected period. The weekly table shows the overlap so a headline that mentions both topics can be counted just once in the combined total.

Sample searches stay in the browser. To explore other collections or periods, open **Search beyond this sample** and copy a generated [title query](https://www.mediacloud.org/documentation/query-guide) into [Media Cloud Advanced Search](https://search.mediacloud.org/). Choose sources and dates there. Results may differ because the archive and matching rules differ. This handoff sends no search automatically and uses no Worker or client credential.

Housing and wildfire are editorial examples queried separately via count-over-time across all indexed stories in the collection. Choose a week to see matches and the collection total, or switch between share and counts. The archive retains the previous complete capture if a weekly interval is incomplete.

### Full collection searches

Open [Full collection](https://coolcode.ca/headlinevault/coverage/?view=full) and enter a topic of up to eight words and 80 characters. You can use letters, digits, spaces, hyphens, apostrophes and periods. Choose **All words**, **Any word** or **Exact phrase**. The Worker quotes each word before joining with AND or OR, or quotes the whole phrase. Choose the latest twelve Monday–Sunday weeks or a window ending up to 103 weeks earlier. The latest end date allows three complete days for indexing. Older topics or weeks may have gaps.

Only **Check full collection** submits the topic, match rule and optional Sunday to the shared CoolCode Worker at `POST /api/headlinevault/counts`. It queries Media Cloud’s U.S. national collection (34412234). Opening the tab, switching measures and viewing a week send no queries. The browser omits credentials and referrers and keeps terms out of URLs and browser storage. The Worker may cache aggregates for up to six hours. The checked time applies to the returned counts. The chart shows each week's matches divided by that week's indexed stories. The summary divides the total matches by all indexed stories over twelve weeks. The sample uses headline text and a different denominator, so compare only within each view.

A visitor can keep one full-collection result in memory while checking a second. The end date stays fixed during comparison. Matching weekly dates and indexed story totals are required before the lines share a chart. A weekly housing or wildfire series is available instantly when those checks pass. Both series can include the same story, and aggregate counts cannot tell us the overlap. Reloading clears the visitor search. No extra requests are made to keep or restore results.

The Worker needs its own `MEDIA_CLOUD_API_KEY` secret. The Pages build secret cannot enable live requests. If the service is unavailable or rate limited, use **Headline sample** or copy a title query from that tab for Media Cloud. The sample treats exact phrases as all words in any order. No failed query retries automatically.

Keep the fixed collection, window and validation in `web/coverage/full.mjs` aligned with the Worker when expanding coverage. Update both before adding a new collection. Use `node --test tests/*.test.mjs`, `python3 -m unittest discover -s tests -v`, `python3 scripts/build.py` and `python3 tests/browser_smoke.py` to verify the integration locally. The browser checks intercept the Worker, including unavailable and rate-limited cases. Push to main to publish the site through Pages. The Worker deploys separately.

### Refreshing modern coverage

The Pages workflow runs on Thursday at 07:39 UTC. Each new Monday–Sunday interval becomes eligible after three full days of indexing. The collector compares all twelve week starts, topics and collection ID with the expected set. A delayed run can therefore catch up even if the previous check was less than seven days ago. Completed random samples stay fixed until they age out. New and missing weeks are fetched separately. The schedule guard includes this workflow.

The main build uses the `MEDIA_CLOUD_API_KEY` GitHub Actions secret. Edit `web/coverage/settings.json` to configure the collection and topics. Use `python3 scripts/source_views.py` or dispatch the Pages workflow on main to collect missing weeks and update due story counts. For a fresh count of the same period use `REFRESH_DATA=true python3 scripts/source_views.py`. The workflow option **Refresh saved searches, Media Cloud counts and the GDELT sample** also refreshes the historical Library of Congress searches. Leave it unchecked to avoid those separate requests.

[Coverage freshness](https://coolcode.ca/headlinevault/coverage/captures/freshness.json) records `checked` in UTC only when the samples and all story tables cover the same twelve expected weeks. The `through` date is the final Sunday and `stories_checked` is the source check time for the story counts. A partial refresh or unchanged rebuild keeps the last successful timestamp. Public captures live in `web/coverage/captures/`. The collector handles the samples and saved examples. Visitor requests use the separate Worker.

## Word Timeline section

[Open Word Timeline](https://coolcode.ca/headlinevault/wordtimeline/) · [Source, inputs and refresh instructions](merged/wordtimeline/README.md) · [Original revision](https://github.com/jsdyer/wordtimeline/tree/d90992ca8445249e218f86d7b14d9e80deecc248)

Maintain this section in `merged/wordtimeline/`. The host build runs its offline build before publishing both tools together. Existing URLs under `/wordtimeline/` redirect to the same relative paths in the section. Keep its original counter ID, saved settings and data filenames so Headline Vault can report the two sections separately and together. The archived repository holds earlier commits. This section has no scheduled collector.

```sh
(cd merged/wordtimeline && node --test tests/*.test.mjs && python3 -m unittest discover -s tests && python3 scripts/build.py && python3 tests/browser_smoke.py)
python3 scripts/build.py
```
