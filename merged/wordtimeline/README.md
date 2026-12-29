**[This section now runs in Headline Vault](https://coolcode.ca/headlinevault/wordtimeline/).** Run the commands below from `merged/wordtimeline/`. Publish through the [host build](../../README.md). The original address remains a permanent shortcut.

# Word Timeline

[Compare words and phrases in books](https://coolcode.ca/wordtimeline/)

<!-- coolcode:guide -->
Guess the year Toronto passed Montreal in English books. A second pair of words changed places in the very same year. Compare the figures on the front page, then open either chart to check the year and follow the lead through 2022. Play eight stories or try your own comparison. For words outside the saved collection you can choose to load the Google Books chart or follow its link.
<!-- /coolcode:guide -->

## The Word Gazette

[Play the missing year](https://coolcode.ca/wordtimeline/#issue=double&view=play) or [check the answer](https://coolcode.ca/wordtimeline/#issue=double&view=answer). The game turns the saved book frequencies into fictional illustrated newspaper front pages. Each story asks for the first year of a lead that holds every year through 2022. The previous year must have a different leader. A tie immediately before the final run disqualifies the pair. The answer uses annual figures before rounding. The table highlights the higher value for each pair in each year. The two opening pairs switch in 1901. In 1900, Montreal appeared 22.82 times per million words and Toronto 22.71. The following year Toronto reached 23.44 and Montreal 22.92.

A chart button uses the original spelling and case, turns smoothing off, selects the year and starts the chart eleven years earlier. A separate button beside a saved same-length comparison can jump to the start of its final lead in the selected interval. The original explorer also reports the first switch between two leads lasting five or more years using the current smoothing. That method gives 1902 for the initial city chart at ±3 years. In the annual data the final change came a year earlier.

Scores stay in page memory. Issue links carry only a story ID and the play or answer view. Opening a shared answer gives no points. The chart share link remains separate. The entire game works offline once the local edition loads.

## Source and limits

[Google Books Ngram Viewer](https://books.google.com/ngrams) supplies both the saved frequencies and optional chart embeds. Its [guide and reuse statement](https://books.google.com/ngrams/info) describe the corpora and limitations. The 2024 edition runs through 2022. The English and French collections include books published around the world. Place names do not identify the origin of the books. A title, a person and a place may share a name. Changes in publication, selection, optical character recognition and sparse early coverage can change the pattern.

The saved chart multiplies each original proportion by a million. A phrase is divided by all word sequences of the same length in that year and corpus. Compare levels for equal-length terms only. Smoothing averages neighbouring yearly proportions within the selected period. Each year gets the same weight. The table and CSV retain original values. The peak is the first year with the largest displayed value in that interval. The selected historical examples are a fixed edition.

The browser loads the index from this site. Local terms stay on the device unless you choose to share them or follow a link. Optional embedded charts send your search terms, book corpus, years and smoothing to Google Books only after a button press. Google may process technical information about the request and runs its own analytics in the embed. Shared links restore external queries as a preview only. The fragment belongs to the reader and is omitted from the page request. There are no API keys or separate server routes. These chart frequencies can also support vocabulary history and dated book comparisons. Join on corpus, term, case, n-gram length and publication year.

## Expand or customize

- Add an entry to `issues` in `web/edition.json` with a stable ID, short section title, corpus key, three distinct candidate years and one or more [winner, previous leader] pairs. Provide a matching symbol with a 420 × 136 viewBox in `web/gazette.svg`. Use equal-length terms from the same corpus. The browser calculates the year from the data and skips issues if the pairs no longer switch together or the choices omit the result. Review the tests, labels and linked quiz examples if an edition changes.

- Edit `web/edition.json`. Each group contains the corpus code, a unique label, and a list of distinct terms in that language. The first two terms form the suggested pair. Choose up to ten terms per source request. The source supports phrases up to seven words. Verify any new corpus names against the official viewer before adding them to the language selector.
- Run `python3 scripts/collect.py` to read the official Google chart embeds for those groups. Previously checked source pages are kept in an ignored local cache keyed by full query URL. For a fresh edition use a new empty cache path outside the project, as in `python3 scripts/collect.py ../word-capture-2`. The importer validates each year and requested term, preserving the existing edition if a group fails. Source URLs and acquisition dates remain in `web/words.json`. Review counts, corpus versions, changed date limits and examples before replacing a fixed edition. Earlier editions remain in Git history. No background collection is needed for the fixed period.
- Run `node --test tests/*.test.mjs`, `python3 -m unittest discover -s tests -v` and `python3 scripts/build.py`. Preview with `python3 -m http.server --directory dist`. Install test requirements from `tests/browser-requirements.txt`, use `python3 -m playwright install chromium` and run `python3 tests/browser_smoke.py` for desktop and phone checks.
- Commit the reviewed configuration, data and tests together. Push to main for the offline Pages build, check and deployment, or run the existing Pages workflow. Changes to the tool catalogue also require synchronizing the hub manifest and README guide. No secrets, scheduled jobs or new permissions are required.
