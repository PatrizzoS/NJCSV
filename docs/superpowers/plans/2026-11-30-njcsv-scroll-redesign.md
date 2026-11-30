# NJCSV Scroll Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace NJCSV's five-view dashboard with one scrolling, newspaper-style page whose every displayed fact is computed from the shipped data and tested.

**Architecture:** Pure, DOM-free modules (`format.js`, `facts.js`, `annotations.js`, `county-layout.js`) compute every figure and sentence and are covered by `node --test`. Thin DOM modules render chapters with the vendored D3 and print only strings from `factText()`, each tagged `data-fact="<id>"`. A dev-only Playwright script compares every tagged element with `factText()`.

**Tech Stack:** Vanilla ES modules, D3 (vendored at `public/vendor/d3.min.js`, global `d3`), Node ≥20 `node:test`, self-hosted Libre Franklin woff2, Vercel static build (`scripts/build.mjs`).

**Spec:** `docs/superpowers/specs/2026-11-30-njcsv-scroll-redesign-design.md`

## Global Constraints

- Branch: `redesign/scroll-story`, based on `main`. Do not merge anything from `wip/story-mode-backup`.
- Data files in `public/data/`, `scripts/*.py`, and the models are not modified.
- Existing tests (`tests/analytics.test.mjs`, `counties.test.mjs`, `data.test.mjs`, `insights.test.mjs`, the Python tests) stay unchanged and passing. `public/analytics.js` stays.
- CSP in `vercel.json` is unchanged: no inline `<script>`, no external fonts or scripts. `style-src 'unsafe-inline'` permits `style=` attributes.
- No new runtime or dev dependency in `package.json`. Playwright is used only from an untracked `qa/` script.
- Palette: ink `#14161a`, paper `#ffffff`, Jersey blue `#1f4e8c` (decrease), buff `#e6c88f`, orange `#b4520a` (increase), muted text `#4a4f57`, hairline `#e4e6e9`. Dark mode uses the same roles: paper `#111317`, ink `#eceef1`, blue `#8fb3e8`, orange `#f0a868`, buff `#a08552`, muted `#a9afb8`, hairline `#2a2e35`. All text must reach 4.5:1 contrast.
- Font: Libre Franklin 400/500/600/800 from `public/fonts/`. OFL notice goes in `THIRD_PARTY_NOTICES.md`.
- Banned: uppercase or tracked "eyebrow" labels, 01–05 numbering, bordered cards around figures, accent bars, emoji, Georgia, the old sidebar.
- Every figure, date and factual sentence on the page comes from `factText(facts, id)`. HTML holds only structure, headings that state no fact (such as "Explore the data"), and controls.
- Charts plot observations directly. The only derived series are the labelled 12-month average (Explore) and the index (first observation = 100) in chapter 1.
- Child Support is always labelled "nominal dollars" (statewide) or "cases with orders" (county).
- Touch targets are at least 44 px. Visible focus. Under `prefers-reduced-motion: reduce`, every animation shows its final state immediately.

## Review Focus

1. **A data refresh moves the latest month, a peak, or a year-earlier match.** Headlines must stay true. Tests compute expected values from the JSON instead of only pinning strings (Task 2, `facts recompute after truncation`).
2. **Missing year-earlier value or a zero prior.** Show "n/a", never `NaN%` or `Infinity%`. GA has a published zero for Atlantic in 2021-12 (Task 1 `formatChange` tests; Task 3 `county zero prior is n/a`).
3. **Narrow screens.** At 360 px, "$266.3M", "Cumberland" and "Cape May" tiles, the figure strip and tables must not widen the page (Task 10 check at 360 px).
4. **Theme switch or reduced motion during an animation.** Charts redraw in the new theme's colours, and reduced motion shows the final state (Task 4 `themechange` redraw; Task 10 reduced-motion check).
5. **Keyboard-only use of the crosshair and the county scrubber.** Arrow keys move the month or quarter and the readouts update (Tasks 6 and 7).

---

### Task 1: Formatting, annotations and county layout (pure modules)

**Files:**
- Create: `public/format.js`, `public/annotations.js`, `public/county-layout.js`
- Test: `tests/format.test.mjs`

**Interfaces:**
- Produces:
  - `monthLabel(date: 'YYYY-MM') -> 'June 2026'`
  - `monthShort(date) -> 'Jun 2026'`
  - `yearEarlier(date) -> 'YYYY-MM'`
  - `formatValue(value: number, unit: string) -> string`: en-US grouping. Unit `'Nominal USD'` gives `$266.3M` (millions to 1 decimal).
  - `formatChange(pct: number|null) -> string`: `'−7.5%'` (U+2212) or `'+6.3%'`, 1 decimal; `null`, `NaN` or non-finite gives `'n/a'`.
  - `changeWords(pct: number) -> string`: `'up 74%'` or `'down 79%'` (whole percent from `Math.round(Math.abs(pct))`), or `'unchanged'` when that rounds to 0.
  - `pctChange(now, before) -> number|null`: `null` when `before` is not greater than 0.
  - `ANNOTATIONS: Array<{id, date, label, programs: string[], kind: 'line', source: {text, url}}>`
  - `COUNTY_TILES: Array<{county, col, row}>`

- [ ] **Step 1: Write the failing tests** in `tests/format.test.mjs`:
  - `monthLabel('2026-06') === 'June 2026'`; `monthShort('2013-07') === 'Jul 2013'`; `yearEarlier('2026-06') === '2025-06'`
  - `formatValue(402893,'Households') === '402,893'`; `formatValue(266291043,'Nominal USD') === '$266.3M'`
  - `formatChange(-7.4556) === '−7.5%'`; `formatChange(6.284) === '+6.3%'`; `formatChange(null)`, `formatChange(Infinity)` and `formatChange(NaN)` are all `'n/a'`
  - `changeWords(74.4609) === 'up 74%'`; `changeWords(-79.0914) === 'down 79%'`; `changeWords(0.3) === 'unchanged'`
  - `pctChange(5, 0) === null`
  - `COUNTY_TILES` has 21 entries whose `county` set equals `counties.json.counties` exactly, with no duplicate `(col,row)`
  - every `ANNOTATIONS[i].date` lies between the first and last SNAP observation, and every `programs` entry is a real program id
- [ ] **Step 2: Run** `node --test tests/format.test.mjs`. Expected: FAIL (modules missing).
- [ ] **Step 3: Implement the three modules.** `ANNOTATIONS` holds exactly these two entries:
  - `{id:'reporting-2013', date:'2013-07', label:'Jul 2013: reporting source changed', programs:['snap','tanf','tanfEA'], kind:'line', source:{text:'DFD’s exact note: “Effective July 2013 this data query source was converted to the SDW”.', url:'https://www.nj.gov/humanservices/dfd/news/reports/pdf/cps/2026/CPS_June2026.pdf#page=5'}}`
  - `{id:'covid-2020', date:'2020-03', label:'Mar 2020: COVID-19 national emergency declared', programs:['snap','tanf','ga','tanfEA','gaEA'], kind:'line', source:{text:'Proclamation 9994, March 13, 2020', url:'https://www.federalregister.gov/documents/2020/03/18/2020-05794/declaring-a-national-emergency-concerning-the-novel-coronavirus-disease-covid-19-outbreak'}}`

  `COUNTY_TILES` uses this layout, as rows of `county@col`:
  - row 0: Sussex@1, Passaic@2, Bergen@3
  - row 1: Warren@0, Morris@1, Essex@2, Hudson@3
  - row 2: Hunterdon@1, Somerset@2, Union@3
  - row 3: Mercer@1, Middlesex@2, Monmouth@3
  - row 4: Gloucester@0, Camden@1, Burlington@2, Ocean@3
  - row 5: Salem@0, Cumberland@1, Atlantic@2
  - row 6: Cape May@2
- [ ] **Step 4: Run** `node --test tests/format.test.mjs`. Expected: PASS.
- [ ] **Step 5: Commit**: `git add public/format.js public/annotations.js public/county-layout.js tests/format.test.mjs && git commit -m "feat: add formatting, annotations and county layout modules"`

### Task 2: Program facts and story headlines

**Files:**
- Create: `public/facts.js`
- Test: `tests/facts.test.mjs`

**Interfaces:**
- Consumes: Task 1 exports.
- Produces:
  - `buildFacts({programs, counties, census, censusState, models}) -> Facts`, where each argument is the parsed JSON file.
  - `Facts.asOf: 'YYYY-MM'`
  - `Facts.program(id)` returns `{id, name, unit, noun, frequency, first, latest, prior|null, peak, recentLow, yoyPct|null, fromPeakPct, fromFirstPct, indexed: [{date, value}]}`. `first`, `latest`, `prior`, `peak` and `recentLow` are `{date, value}`. `prior` is the observation dated `yearEarlier(latest.date)`. `peak` is the maximum, with the earliest date winning ties. `recentLow` is the minimum among dates `>= '2015-01'`. `indexed` is `100 * value / first.value`.
  - `noun` map: snap `households`, tanf `families`, ga `cases`, tanfEA `families`, gaEA `cases`, childSupport `dollars`.
  - `Facts.headline.bigPicture`, `.snap` and `.cash`, all strings.

- [ ] **Step 1: Write the failing tests:**
  - **Pinned to the June 2026 data:**
    - `program('snap').peak` deep-equals `{date:'2021-12', value:468377}`
    - `program('tanf').peak` deep-equals `{date:'2011-12', value:41428}`
    - `program('snap').recentLow` deep-equals `{date:'2020-03', value:335017}`
    - `formatChange(program('childSupport').yoyPct) === '−0.2%'`
  - **Exact headline strings:**
    - `headline.bigPicture === 'SNAP is up 74% since December 2008. WFNJ/TANF is down 79% from its December 2011 peak.'`
    - `headline.snap === 'SNAP households peaked at 468,377 in December 2021. In June 2026 there were 402,893, 14% fewer.'`
    - `headline.cash === 'Every cash and emergency program is at least 60% below its peak.'`
  - **`facts recompute after truncation`:** drop the last 12 observations from every monthly program and rebuild. `asOf === '2025-06'`, and `headline.snap` uses that month and value. Every `yoyPct` equals `pctChange` computed in the test straight from the truncated arrays.
  - **Index:** `indexed[0].value === 100` for every program.
- [ ] **Step 2: Run** `node --test tests/facts.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement `buildFacts`.** The headline rules are exact copy:
  - **bigPicture:** `` `SNAP is ${changeWords(snap.fromFirstPct)} since ${monthLabel(snap.first.date)}. WFNJ/TANF is ${changeWords(tanf.fromPeakPct)} from its ${monthLabel(tanf.peak.date)} peak.` ``
    When `tanf.latest` is the peak, the second sentence becomes `` `WFNJ/TANF is at its highest on record.` ``
  - **snap:** `` `SNAP households peaked at ${formatValue(peak)} in ${monthLabel(peak.date)}. In ${monthLabel(latest.date)} there were ${formatValue(latest)}, ${Math.round(Math.abs(fromPeakPct))}% fewer.` ``
    When the latest value is the peak: `` `SNAP households are at their highest on record: ${formatValue(latest)} in ${monthLabel(latest.date)}.` ``
  - **cash** (programs tanf, ga, tanfEA, gaEA):
    - if every `fromPeakPct < 0`: `` `Every cash and emergency program is at least ${k}% below its peak.` ``, where `k = Math.floor(Math.min(...abs fromPeak)/10)*10`;
    - otherwise: `` `${n} of 4 cash and emergency programs are below their peaks.` ``
- [ ] **Step 4: Run** `node --test tests/facts.test.mjs`. Expected: PASS.
- [ ] **Step 5: Commit**: `feat: compute program facts and story headlines`

### Task 3: County and forecast facts, and `factText`

**Files:**
- Modify: `public/facts.js`
- Test: `tests/facts.test.mjs` (append)

**Interfaces:**
- Produces:
  - `Facts.countyDates(programId) -> string[]`: snapshot dates that have a snapshot dated `yearEarlier(date)`, ascending.
  - `Facts.county(programId, date)` returns:
    - `{date, priorDate, unitNoun, rows, down, up, compared, largestFall, largestRise, total}`
    - each row is `{county, value, prior|null, changePct|null, per100|null}`
    - `changePct` is `null` when `prior` is null or 0
    - `per100 = 100*value/census household count`, and only for snap, tanf and ga; otherwise `null`
    - `total` is `{value, prior, changePct, per100}`, using `snapshot.total` and `censusState`'s household count
  - County `unitNoun`: snap `households`, tanf `families`, ga `cases`, tanfEA `families`, gaEA `cases`, childSupport `cases with orders`.
  - `Facts.headline.counties(programId, date)`: `` `${down} of ${compared} counties had fewer ${unitNoun} than a year earlier, and ${up} had more. The largest drop was in ${largestFall.county} (${formatChange(largestFall.changePct)}).` `` When `down === 0`, drop the last sentence and use `` `The largest rise was in …` `` instead.
  - `Facts.forecast(programId)` returns:
    - `{latest, points: [{date, value, lower, upper}], mae: {1, 3, 6}, overallMae, baselineMae, improvementPct, originCount, firstOrigin, lastOrigin}`
    - every value is copied as-is from `models.json`
  - `Facts.headline.forecast(programId)`: `` `The model projects ${formatValue(last.value)} ${noun} in ${monthLabel(last.date)}, ${changeWords(pctChange(last.value, latest.value))} from ${monthLabel(latest.date)}.` ``
  - Band label constant `FORECAST_BAND_LABEL = 'Shaded: the middle 80% of past forecast errors'`. The model uses the 10th–90th percentiles of log errors in `scripts/model.py`.
  - `factText(facts, id: string) -> string`, the single source of rendered fact text. The id grammar is:
    - `asOf`
    - `headline.bigPicture` | `headline.snap` | `headline.cash`
    - `headline.counties.<pid>.<date>` | `headline.forecast.<pid>`
    - `program.<pid>.latest` (formatted value), `program.<pid>.latestDate` (`monthShort`), `program.<pid>.yoy` (`` `${formatChange} from a year earlier` ``), `program.<pid>.peak` (`` `Peak: ${formatValue} in ${monthShort}` ``)
    - `county.<pid>.<date>.<County>.change` (`formatChange`)
    - `forecast.<pid>.mae.<h>` (`` `usually within ${formatValue}` ``)

    An unknown id throws.

- [ ] **Step 1: Append failing tests:**
  - `county('snap','2026-06')`: `down 21`, `up 0`, `compared 21`, `largestFall.county === 'Essex'`
  - `formatChange(largestFall.changePct) === '−11.7%'`
  - `headline.counties('snap','2026-06') === '21 of 21 counties had fewer households than a year earlier, and 0 had more. The largest drop was in Essex (−11.7%).'`
  - `county('ga','2026-06')`: `down 13`, `up 8`
  - **`county zero prior is n/a`:** in `county('ga','2022-12')`, Atlantic's `changePct === null`, and `factText(f,'county.ga.2022-12.Atlantic.change') === 'n/a'`
  - `countyDates('snap')[0] === '2011-03'`, and its last entry is `'2026-06'`
  - `forecast('snap').points.at(-1)` deep-equals `{date:'2026-12', value:397955, lower:387031, upper:409772}`
  - `forecast('snap').mae` deep-equals `{1:3577, 3:5159, 6:7967}`
  - `headline.forecast('snap') === 'The model projects 397,955 households in December 2026, down 1% from June 2026.'`
  - `factText(f,'program.snap.yoy') === '−7.5% from a year earlier'`
  - `factText(f,'nope')` throws
- [ ] **Step 2: Run** `node --test tests/facts.test.mjs`. Expected: FAIL on the new tests.
- [ ] **Step 3: Implement** to the interface above.
- [ ] **Step 4: Run** `npm test`. Expected: all suites PASS, old ones included.
- [ ] **Step 5: Commit**: `feat: add county, forecast facts and factText`

### Task 4: Page shell, theme, fonts, build wiring

**Files:**
- Replace: `public/index.html`, `public/styles.css`
- Create: `public/main.js`, `public/fonts/libre-franklin-{400,500,600,800}.woff2` (or one variable file)
- Delete: `public/app.js`, `public/insights.js`
- Modify: `scripts/build.mjs` (JS list becomes `main.js`, `analytics.js`, `theme.js`, `glossary.js`, `format.js`, `facts.js`, `annotations.js`, `county-layout.js`, plus the chart and section modules from later tasks; add them as they are created), `THIRD_PARTY_NOTICES.md`

**Interfaces:**
- Consumes: `buildFacts`, `factText`
- Produces:
  - `main.js` loads the 5 JSON files used by `buildFacts` (programs, counties, census, census-state, models), calls `buildFacts`, then calls each section's `render(root: HTMLElement, facts, data)`.
  - The sections and their containers are `#big-picture`, `#snap`, `#cash`, `#counties`, `#forecast`, `#explore` and `#sources`.
  - Helper `setFact(el, facts, id)` sets `el.textContent = factText(facts, id)` and `el.dataset.fact = id`. It is exported from `main.js` as `export function setFact`; every later task uses it.
  - `window` `themechange` event, which already exists in `theme.js`: `main.js` re-calls every section's `redraw()` on it and on a debounced resize.
  - Old-hash redirect: `#trends → #big-picture`, `#compare → #cash`, `#models → #forecast`. `#counties` and `#sources` are unchanged.

- [ ] **Step 1: Get the fonts.** In the cloud workspace: `npm pack @fontsource/libre-franklin`. Copy the latin woff2 files for 400/500/600/800 into `public/fonts/`. Add the OFL 1.1 notice and the source to `THIRD_PARTY_NOTICES.md`.
- [ ] **Step 2: Write the shell.**
  - `index.html` contains:
    - a skip link and the header (wordmark "NJCSV", the description "New Jersey family assistance", chapter links Trends/SNAP/Cash/Counties/Forecast/Explore/Sources, an `asOf` span set via `setFact`, and the theme button);
    - seven empty `<section>`s, each with an `<h2>` slot;
    - `#loading` and `#error` states;
    - the footer disclaimer "Independent visualization of public data from the NJ Division of Family Development. Not an official state website."
    - Script tags stay `theme.js` → `vendor/d3.min.js` (defer) → `main.js` (module).
  - `styles.css` holds:
    - the custom-property tokens from Global Constraints (light on `:root`, dark on `[data-theme=dark]`);
    - `@font-face`;
    - a 1200 px reading column;
    - the 3 px ink rule under the header;
    - the type scale (h1/h2 clamp(32px,4.4vw,52px)/28px, body 17px, labels 13–14px);
    - pill toggle buttons;
    - figure-strip and row styles;
    - `.numbers` tables in an `overflow-x:auto` box;
    - `@media (prefers-reduced-motion: reduce)` resets.
- [ ] **Step 3: Verify.**
  - Run `npm test && npm run build && npm run dev`.
  - Open `http://localhost:<port>/`: the header and `asOf` show "June 2026" (`data-fact="asOf"`).
  - The console has no errors.
  - `#trends` lands on `#big-picture`.
  - The theme toggle swaps colours.
- [ ] **Step 4: Commit**: `feat: replace dashboard shell with single-scroll page`

### Task 5: Line chart, chapters 1–2, "show the numbers"

**Files:**
- Create: `public/charts/line.js`, `public/numbers.js`, `public/sections/big-picture.js`, `public/sections/snap.js`

**Interfaces:**
- Produces:
  - `lineChart(container, {series: [{id, label, values: [{date, value}], color, width}], annotations: ANNOTATIONS-filtered, yFormat, ariaLabel, animate: boolean}) -> {redraw(), highlight(id|null)}`. It uses `d3.scaleUtc` and `d3.line` over the raw values (no curve smoothing beyond `d3.curveLinear`). End labels go at the last point. Each annotation is a dashed vertical rule plus its label. The label's `<title>` and the numbers table carry `source.text` and a link.
  - Draw-in uses `stroke-dasharray`/`stroke-dashoffset` with a transition of about 1.8 s. Annotation labels fade in when the transition passes their x position. When `animate` is false or reduced motion is set, the final state shows immediately.
  - `numbersTable(container, {columns, rows, caption}) -> HTMLElement` renders inside `<details><summary>Show the numbers</summary>`. Program rows include source PDF links: `programs.sources[].url`, plus `#page=${page}` and `table` text.
  - `big-picture.render(root, facts, data)`:
    - h1 via `setFact('headline.bigPicture')`, and a dek built from `asOf` and the first date;
    - Both/SNAP/WFNJ/TANF toggle (`aria-pressed`) calling `highlight`;
    - indexed chart of `facts.program('snap'|'tanf').indexed`, `ariaLabel` built from headline text;
    - the figure strip for the 6 programs (`program.<id>.latest`, `latestDate`, `yoy`), coloured blue for negative and orange for positive by sign of `yoyPct`, and muted for `null`.
  - `snap.render`: headline `headline.snap`, the SNAP raw-count chart with extra point labels at `peak` and `recentLow` (text via `factText('program.snap.peak')`), and the numbers table.
- [ ] **Step 1: Implement** `line.js` and `numbers.js`, then the two sections. Every text node that states a figure goes through `setFact`.
- [ ] **Step 2: Verify in the browser.**
  - The chapter 1 headline reads exactly as in the Task 2 test.
  - The SNAP line peaks visibly at Dec 2021.
  - The Jul 2013 and Mar 2020 rules sit at those dates.
  - The toggle works.
  - The SNAP numbers table's first and last rows show `2008-12 230,936` and `2026-06 402,893`, with PDF links.
  - The `themechange` redraw uses the dark colours.
- [ ] **Step 3: Commit**: `feat: add line chart and big-picture and SNAP chapters`

### Task 6: Cash chapter with synced crosshair

**Files:**
- Create: `public/charts/rows.js`, `public/sections/cash.js`

**Interfaces:**
- Produces: `rowsChart(container, {programs: Facts.program[]}) -> {redraw(), setMonth(date|null)}`.
  - Each row has the name, unit, a small line (its own y scale), `program.<id>.latest` and `program.<id>.yoy`.
  - Pointer move over any row calls `setMonth`. A vertical rule appears at that date on every row, and each row shows its value for that month, formatted with `formatValue`. Rows with no observation for that month show "n/a".
  - The rows group is focusable (`tabindex=0`, `role="group"`, `aria-label`). ←/→ step one month, Home/End jump, and Esc clears.
  - An `aria-live="polite"` line announces the month and the values.
- [ ] **Step 1: Implement**, with headline `headline.cash` and a numbers table per program.
- [ ] **Step 2: Verify.**
  - Hovering one row moves the rule on all four.
  - Keyboard: Tab to the group, ← moves back to `2026-05`, and the readouts match the JSON for that month.
- [ ] **Step 3: Commit**: `feat: add cash assistance rows with synced crosshair`

### Task 7: Counties tile map and scrubber

**Files:**
- Create: `public/charts/tiles.js`, `public/sections/counties.js`

**Interfaces:**
- Consumes: `COUNTY_TILES`, `Facts.countyDates`, `Facts.county`, `headline.counties`.
- Produces: `tileMap(container, {facts, programId, date}) -> {redraw(), set({programId, date})}`
  - CSS grid with 7 rows × 4 columns.
  - Colour comes from a diverging scale on `changePct`, clamped at ±(the max abs over all counties and dates for that program, rounded up to 5).
  - Each tile shows the county name and `county.<pid>.<date>.<County>.change`. Null shows neutral hatching plus "n/a".
- **Controls:**
  - a program `<select>` (SNAP, WFNJ/TANF, General Assistance);
  - a `<input type="range">` over `countyDates(pid)` indices, labelled with `monthShort`;
  - a Play/Pause button that steps every 700 ms, stops at the end, pauses on focus or hover inside the map, and is hidden under reduced motion;
  - a legend;
  - the `counties.json.zeroValueNote` text;
  - a headline via `headline.counties.<pid>.<date>` that updates with the controls.
- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify.**
  - Default SNAP, June 2026: 21 tiles, all blue.
  - The headline matches the Task 3 test.
  - GA at Dec 2022 shows Atlantic "n/a".
  - The range slider moves with the arrow keys.
  - Play runs to the end and stops.
- [ ] **Step 3: Commit**: `feat: add county tile map with quarter scrubber`

### Task 8: Forecast chapter

**Files:**
- Create: `public/sections/forecast.js`

**Interfaces:**
- Consumes: `lineChart` (Task 5), `Facts.forecast`, `headline.forecast`, `FORECAST_BAND_LABEL`.
- Produces:
  - A program `<select>` over the five monthly programs.
  - A chart of the last 18 observed months plus `points`. The band is drawn from `lower`/`upper` as returned, joined at the last observation, and labelled `FORECAST_BAND_LABEL`. The forecast line is dashed.
  - A 3-row table built from `forecast.<pid>.mae.1|3|6`.
  - `<details>` "How the forecast works" holds a plain-language paragraph plus `originCount`, `firstOrigin`–`lastOrigin`, `overallMae` against `baselineMae` and `improvementPct`, all via `factText`. Add ids `forecast.<pid>.backtest` producing:

    `` `Tested from ${originCount} starting points, ${monthShort(firstOrigin)}–${monthShort(lastOrigin)}: average miss ${formatValue(overallMae)}, against ${formatValue(baselineMae)} for a same-month-last-year guess (${Math.round(improvementPct)}% smaller).` ``

    Add a test to `tests/facts.test.mjs` pinning SNAP's text:

    `'Tested from 18 starting points, Jul 2024–Dec 2025: average miss 5,846, against 14,906 for a same-month-last-year guess (61% smaller).'`
- [ ] **Step 1: Write the `forecast.snap.backtest` test, run it (FAIL), implement in `facts.js`, run it (PASS).**
- [ ] **Step 2: Implement the section.** Verify that the SNAP band ends at 387,031–409,772 for Dec 2026 (check via the numbers table).
- [ ] **Step 3: Commit**: `feat: add forecast chapter`

### Task 9: Explore and Sources sections, glossary

**Files:**
- Create: `public/sections/explore.js`, `public/sections/sources.js`
- Modify: `public/glossary.js` (only remove entries for removed panels if they error; keep `setupDefinitions`, `defineTerms` and the 'reporting source changed' entry)

**Interfaces:**
- **Explore, program block:**
  - a program picker for all 6 programs;
  - a time range `<select>` (Full history, Last 10 years, Last 5 years, Last 2 years);
  - a "12-month average" checkbox that adds a series labelled "12-month average" (mean of the trailing 12 observations; `null` for the first 11; monthly programs only, disabled for Child Support);
  - `lineChart`;
  - `numbersTable` shown open;
  - "Download CSV" builds `date,value,unit,source,page,table` from the observations through a `Blob` URL and `<a download="njcsv-<id>.csv">`.
- **Explore, county block:**
  - program `<select>` for all 6 (Child Support labelled "cases with orders");
  - a snapshot `<select>` over all snapshot dates;
  - a table with columns County, Value, Change from a year earlier, Per 100 households;
  - a first pinned row "New Jersey total";
  - a CSV download `njcsv-counties-<id>-<date>.csv`.
- **Sources:**
  - the methods summary: 3 short paragraphs on data origin, models and limitations, with any figures via `factText`;
  - the quality notes, listed from `programs.json.qualityNotes` and `counties.json.qualityNotes` (rendered as returned, report id first);
  - both `ANNOTATIONS` with `source.text` and link;
  - the report library from `programs.sources`, grouped by `reportDate` year, newest first.
- Call `setupDefinitions()` once after all sections render. Glossary terms are wrapped on first use per section, as the current app does.
- [ ] **Step 1: Implement both sections.**
- [ ] **Step 2: Verify.**
  - The CSV for SNAP has 211 data rows plus a header, and its last line starts `2026-06,402893`.
  - The county CSV for SNAP 2026-06 has 22 data rows (total plus 21 counties).
  - Child Support county values are labelled "cases with orders".
  - The report library count equals `programs.sources.length` (66).
- [ ] **Step 3: Commit**: `feat: add explore and sources sections`

### Task 10: Motion, responsive and accessibility pass

**Files:**
- Create: `public/motion.js`
- Modify: section modules, `styles.css`

**Interfaces:**
- Produces: `onFirstVisible(el, callback)`, an `IntersectionObserver` at threshold 0.35 that fires once. Under reduced motion it fires immediately and the charts get `animate:false`. Chapters 1, 2 and 5 draw in on first visibility, and chapter 4 doesn't autoplay.
- Program switches in chapter 1 and Explore transition paths over 500 ms with `d3.transition` (no path morph library).
- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify** at 360, 768 and 1280 px widths, in both themes:
  - `document.documentElement.scrollWidth <= innerWidth`;
  - no clipped labels on the "$266.3M", "Cumberland" or "Cape May" tiles;
  - with reduced motion emulated, every line is fully drawn at load;
  - the theme toggle mid-draw ends with the correct colours;
  - every control is reachable by Tab, with a visible focus ring.
- [ ] **Step 3: Commit**: `feat: scroll-triggered motion and responsive polish`

### Task 11: Fact check, docs, final verification

**Files:**
- Create (untracked; `qa/` is not committed): `qa/facts-check.mjs`
- Modify: `README.md`

- [ ] **Step 1: Write `qa/facts-check.mjs`.** It runs with Playwright installed via `npm i --no-save playwright` in a scratch folder, outside the repo's `package.json`. It:
  - serves `dist/`;
  - imports `buildFacts`/`factText` from `dist/` and the JSON from `dist/data/`;
  - opens the page at 1280 px;
  - for every `[data-fact]`, asserts `textContent.trim() === factText(facts, id)`;
  - also drives the county slider to 3 dates and the forecast select to 2 programs and rechecks;
  - fails if there are fewer than 40 tagged elements or any console error.
- [ ] **Step 2: Run** `npm test && npm run build && node qa/facts-check.mjs`. Expected: all tests PASS, then `facts-check: N tagged facts matched, 0 mismatches` with N ≥ 40.
- [ ] **Step 3: Update `README.md`**: describe the one-page structure, the accuracy rules (`facts.js`, `factText`, `data-fact`, `qa/facts-check.mjs`), where editorial annotations live, and the removed panels.
- [ ] **Step 4: Take screenshots** of each chapter at 1280 px in light and dark, and at 360 px, for the hand-off.
- [ ] **Step 5: Commit**: `docs: describe single-scroll page and accuracy checks`
