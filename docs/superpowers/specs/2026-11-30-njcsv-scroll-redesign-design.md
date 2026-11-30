# NJCSV scroll redesign: design

Date: 2026-11-30
Status: draft for review
Repo: `PatrizzoS/NJCSV` (local: `C:\Users\seanp\git\current\NJCSV`)

## Intent and why

NJCSV is a portfolio project. It works, but it reads as AI-generated. The signs are a navy dashboard theme, a fixed sidebar with numbered items (01–05), a small uppercase label above every heading, every number in its own bordered card, default-looking charts, and copy that describes the page ("Follow the reach of…") instead of saying what the data shows.

The goal is a page that looks as if a newspaper graphics desk made it on purpose. It tells the story of New Jersey family assistance from 2008 to 2026 in one scroll, and every number in it is exactly right. The statistics are real public data from NJ DFD reports, so **accuracy matters more than anything visual.**

Visual reference: the "NJCSV — trends page, redesigned" and "NJCSV — counties + forecast" mockups (https://claude.ai/artifact/4paYn61qqWseHt3P87KL3b). Use them for the look only. **Their chart shapes and headline were traced by eye and are wrong**; for example, SNAP actually peaked in Dec 2021, not around 2013. Nothing in the build may copy a number or a shape from the mockups.

## Goals

- One scrolling page: about six chapters, then a compact "Explore the data" section, then sources.
- The light look from the mockup: white background, near-black ink, Libre Franklin, New Jersey blue (`#1f4e8c`) and buff (`#e6c88f`), with orange (`#b4520a`) for increases. A dark mode keeps the same design with dark colors.
- Every number, date and sentence that states a fact is **computed at runtime from the shipped data files** by a pure, tested module. Nothing factual is typed into HTML or JS by hand.
- Purposeful motion: lines draw in as their chapter scrolls into view, notes appear as the line reaches their date, small charts share a crosshair, and the county map plays through the quarters. All of it is turned off under `prefers-reduced-motion`.
- Every chart can show its numbers as a table and links to its source report.

## Non-goals

- No changes to the data pipeline (`scripts/*.py`, `scripts/*.mjs` apart from the build file list), the data files in `public/data/`, or the models.
- No framework, bundler or new runtime dependency. It stays vanilla ES modules plus the vendored D3 (`public/vendor/d3.min.js`).
- No restyle of Regulaton or Argument.ai.
- The uncommitted Story-mode work saved on branch `wip/story-mode-backup` is **not** the base. `main` (which matches the live site) is the base. That branch can be consulted for ideas such as `story-facts.js`, but nothing is merged from it.

## Anti-goals (failure even if it works)

- Any displayed figure that disagrees with `public/data/*.json`, or any sentence whose claim isn't true of the data, such as "near its peak" when it is 14% below.
- A hand-drawn or interpolated chart shape. Charts plot observations only.
- Rebuilding the current site in new colors: the same 25 panels, cards and eyebrow labels with a new palette.
- Motion that delays reading. No scroll-jacking, pinning that traps the reader, or count-up number tickers.
- Breaking the CSP in `vercel.json`: `script-src 'self'`, no external fonts, no inline scripts.

## Constraints

- **CSP:** scripts only from self, styles may be inline, fonts must be self-hosted. Libre Franklin is added as `public/fonts/` woff2 files (variable or 400/500/600/800) from `@fontsource/libre-franklin` or Google Fonts, with its OFL licence added to `THIRD_PARTY_NOTICES.md`.
- **Build:** `scripts/build.mjs` copies `public/` to `dist/` and runs a syntax check over a fixed list of JS files. That list must be updated for any new or removed modules.
- **Tests:** `npm test` (`node --test tests/*.test.mjs`) must pass. The existing data tests, including the June 2026 values (SNAP 402,893, TANF 8,662, GA 17,655, TANF EA 1,759, GA EA 3,256, Child Support 266,291,043), stay unchanged. Python tests are unaffected.
- **Data facts to respect:**
  - Monthly series run Dec 2008 to Jun 2026, 211 observations each. Child Support is quarterly, Q1 2009 to Q2 2026, in **nominal** dollars, and must be labelled that way.
  - County data: 66 report-month snapshots per program, Mar 2010 to Jun 2026, all 21 counties. Child Support county data counts cases with orders, not dollars. `counties.json` has a `zeroValueNote` that must still be shown.
  - `programs.json.qualityNotes` and the July 2013 reporting-source change must stay visible. The July 2013 note keeps DFD's exact wording and its PDF link, as the current app does.
  - Every observation carries `source`, `page` and `table`. The "show the numbers" tables and tooltips link to that PDF.
  - `models.json` has, for each monthly program, a forecast with empirical error bands and backtest MAE by horizon. The forecast chapter uses those values as they are. It never draws its own band.
- **Accessibility:** 44 px touch targets, visible focus, text contrast of at least 4.5:1 in both themes, each chart has an `aria-label` summarising it plus the table alternative, and increase and decrease differ in lightness as well as hue (blue against orange).
- **Responsive:** readable from 360 px to 1600 px. Charts redraw on resize, as now.

## Approaches considered

1. **Restyle in place:** a new `styles.css` and cleaned-up markup over the current five-view app. Lowest risk, but it keeps the dashboard structure.
2. **New look for Story only:** Story gets the new design and Explorer keeps the old one. Smaller, but the site feels like two products.
3. **One scrolling page (chosen).** Replace the multi-view app with a single scroll: story chapters, then a compact Explore section, then sources. This has the most impact as a portfolio piece. It means rewriting most of the view code, so the accuracy rules below are what keep it safe.

Within approach 3, the scope chosen is **story chapters plus a compact Explore section**. The alternatives were story only, which loses the county drill-down and the downloads, or every current panel in one scroll, which is too long and reads as a restyle.

## The page

Top to bottom. Chapter anchors are plain `#name` hashes.

**Header.** A thin bar with the "NJCSV" wordmark, a short description, text links to the chapters (no numbers), the "Data through {asOf}" label (computed) and a theme toggle. It is not a sidebar and has no uppercase labels.

**1. The big picture (`#big-picture`).** A headline that states the main contrast in the data, built from computed facts. For example, with the current data: SNAP is up 74% since Dec 2008, while TANF is down 79% from its Dec 2011 peak. Below it is an indexed chart (first observation = 100) of SNAP against WFNJ/TANF across the full range. It has a "Both / SNAP / WFNJ/TANF" highlight toggle, a note on the July 2013 reporting change at its real date, and a labelled band for the start of the pandemic. Under the chart is a strip of figures for the five monthly programs plus Child Support, each showing the latest value, its unit, and the change from a year earlier, with direction colours.

**2. SNAP (`#snap`).** SNAP households over time, with notes placed at the computed peak (date and value) and the computed low since 2015. The copy covers the change from the peak and from a year earlier.

**3. Cash assistance (`#cash`).** WFNJ/TANF, GA, TANF EA and GA EA as rows of small charts. Each row has the name, unit, a small line chart, the latest value and the change from a year earlier. Hovering or tapping one row puts the same month on every row (synced crosshair), and a value readout appears per row. The headline is computed, for example from each program's decline from its peak.

**4. Counties (`#counties`).** A grid of 21 tiles placed roughly where each county sits. The positions are a hand-authored layout constant, which is not data, so it is allowed. Tiles are coloured by the change from a year earlier for the selected program, using a diverging blue / neutral / orange scale with a legend. Each tile shows the county name and its percentage. A play button and slider step through the snapshots whose year-earlier snapshot exists. The headline is computed: how many counties fell and how many rose, and which county had the largest change. A program selector for SNAP, TANF and GA is included, along with the zero-value note.

**5. What's next (`#forecast`).** The six-month SNAP forecast from `models.json`, using the model's own error band. A program selector covers the five monthly programs. A small table gives the typical miss at 1, 3 and 6 months (backtest MAE). A collapsed "How the forecast works" section has a plain-language explanation and the backtest summary (origins, MAE against the seasonal-naive baseline). Model weights, planning signals, the county outlook treemap, the heatmap and the anomaly list are dropped from the page.

**6. Explore the data (`#explore`).** A compact reference section:
- a program picker, the full-history chart with time-range filter and 12-month average, the observations table and a CSV download (today's Trends functionality);
- a county table (state total plus 21 counties) for the selected program and snapshot, with value, change from a year earlier, value per 100 households (from census data, where the program allows) and a CSV download.

**7. Sources (`#sources`).** A short methods summary, quality notes, the July 2013 note, the report library links, and the disclaimer that this is an independent visualization and not an official state website.

**Old links.** Map the current hashes `#trends`, `#compare`, `#counties`, `#models` and `#sources` to the nearest new anchor.

## How accuracy is enforced

- A new pure module, `public/facts.js`, with no DOM access, takes the parsed data files and returns every number, date and claim the page shows: headlines, notes, the figure strip, county counts, forecast summaries.
- **Headline wording comes from computed values with explicit rules.** Example: "down {n}% from its {Month YYYY} peak", where `n` is rounded to a whole percent. There are no qualitative words like "near" or "most" unless a stated, tested threshold supports them, for example "most counties" only when more than half did so.
- `tests/facts.test.mjs` checks each fact against a value computed separately in the test from the raw JSON, plus pinned June 2026 values (SNAP Dec 2021 peak 468,377; TANF Dec 2011 peak 41,428; and so on). A data refresh that changes a fact then fails loudly in the pinned tests, and those are updated on purpose.
- Charts plot `observations` directly. There is no smoothing, apart from the optional 12-month average in Explore, which is labelled.
- Every chart has a "Show the numbers" disclosure: a table built from the same series it plots, with source PDF, page and table links.
- Unit labels come from `program.unit`. Child Support always says "nominal dollars."
- The verification step for the build includes comparing every figure in the rendered page against `facts.js` output and the JSON.

## How it's built

- Replace `public/index.html`, `public/styles.css` and most of `public/app.js` with the new page. Split by chapter where that helps, such as `chapters/*.js`, and keep files reasonably sized.
- Reuse what still applies from `analytics.js`, `insights.js` and `glossary.js` (glossary tooltips for SNAP, TANF and so on, defined once). Remove modules and tests that only served removed panels, and update `build.mjs`'s file list to match.
- Motion: an `IntersectionObserver` marks a chapter as active once. The line draws with `stroke-dashoffset`, and notes fade in when the draw reaches their x position. Program switches transition the line. The county map steps through the quarters with `requestAnimationFrame` or an interval, pauses on hover or focus, and has a keyboard-operable slider. All motion is disabled under `prefers-reduced-motion`, which shows the final state.
- Theme: CSS custom properties with light as the default, dark via the existing `theme.js` toggle and system preference.

## Decided

- Approach 3, scope "story chapters plus Explore" (decided with the project owner).
- Start from `main`. The Story work is set aside on `wip/story-mode-backup` (decided with the project owner).
- Data accuracy outranks visual ideas (project owner).
- My calls, open to correction: the chapter list and order above; the palette and Libre Franklin; dropping the compare view, household squares, weights, planning signals, treemap, heatmap and anomaly list; keeping per-100-households as a county-table column.

## Questions from the review, settled

- **Pandemic marker (my call).** Editorial annotations live in one small hand-authored constant, `public/annotations.js`, and each carries its date, label and a public source link. This is the only factual content allowed outside the data files. Rather than a band, which would mean asserting an end date, chapter 1 shows a single dated marker: "Mar 2020: COVID-19 national emergency declared". A test checks that every annotation date falls inside the series range.
- **Other sites.** Regulaton and Argument.ai are separate repositories and deployments, and they share no files with NJCSV. The files here can be replaced freely.
- **Checking the rendered figures (my call).** The automated guarantee is `tests/facts.test.mjs` in `npm test`. On top of that, every rendered fact is tagged `data-fact="<id>"`, and a dev-only Playwright script under `qa/` (untracked, as the current `qa/` scripts are) loads the built page and checks each tagged element's text against `facts.js`. This is run as part of verification. It is not added to `npm test` or to the dependencies.
- **Mockups.** The builder can open the mockup link. What to take from them, in words:
  - one reading column about 1200 px wide;
  - headlines left-aligned above full-width charts;
  - notes placed directly on the chart, with a dashed rule at the date;
  - the figure strip as an unboxed row under a 1 px black rule, with no cards;
  - small charts as table-like rows with hairline dividers;
  - 3 px black rule under the header;
  - pill-shaped toggles in black outline, filled black when selected.
- **Small calls (mine):**
  - county tiles show "n/a" with a note where the year-earlier value is zero or missing;
  - Child Support is left off the county map but kept in the Explore county table, labelled as cases with orders;
  - the forecast band uses the level `models.json` provides, with that level stated in its label.

## Left to the builder

- Exact chart sizes, spacing and breakpoints within the constraints above.
- Final headline sentences, within the computed-wording rules.
- The easing and duration of the draw-in and transitions.
- How to split the new JS into files.
- The county tile layout coordinates, provided every county appears exactly once and the layout roughly matches geography.
