# NJCSV — New Jersey Civil Statistics Visualizations

A separate, Vercel-ready site for exploring New Jersey Division of Family Development programs. It uses actual statewide CPS report values, with a source PDF, table, and page attached to each observation. It is an independent analysis, not an official state website.

## The page

One scrolling page with seven chapters, linked from the header (old `#trends`, `#compare` and `#models` links redirect to the nearest chapter):

1. **The big picture** (`#big-picture`): SNAP against WFNJ/TANF, each indexed to 100 at its first month, with a Both / SNAP / WFNJ/TANF highlight, and a strip of latest figures for the five monthly programs plus Child Support.
2. **SNAP** (`#snap`): monthly households since December 2008, with the peak and the low since 2015 labelled.
3. **Cash assistance** (`#cash`): WFNJ/TANF, General Assistance and the two Emergency Assistance series as aligned rows with a shared crosshair (arrow keys move it).
4. **Counties** (`#counties`): a 21-county tile map coloured by change from a year earlier, with a quarter slider and Play/Pause (hidden under reduced motion).
5. **What's next** (`#forecast`): the model's six-month forecast for any monthly program, its empirical 80% error band, the typical miss at 1, 3 and 6 months, and a collapsed "How the forecast works".
6. **Explore the data** (`#explore`): any program over a chosen range with an optional, labelled 12-month average, the observations table and a CSV download; and a county table for any program and snapshot (Child Support as cases with orders) with its own CSV.
7. **Sources** (`#sources`): a methods summary, the editorial notes with their sources, the published quality notes, and the report library grouped by year.

Every line chart and the cash rows have a "Show the numbers" table with a source link for each value. County tables and the county map link the report page and table for the snapshot shown. Light and dark themes follow the system setting and can be toggled. Lines draw in when their chapter scrolls into view. Charts are never left blank: under `prefers-reduced-motion`, without IntersectionObserver, or when printing, every chart shows its final state.

## Accuracy rules

These are real NJ Division of Family Development statistics, so accuracy comes before anything visual.

- **`public/facts.js`** is a pure module (no DOM). `buildFacts(data)` computes every number, date and claim the page shows from the JSON in `public/data/`: headlines, figures, county counts, forecast summaries, methods text.
- **`factText(facts, id)`** is the only way text that states a fact reaches the page. Ids look like `headline.snap`, `obs.snap.2026-06`, `county.ga.2022-12.Atlantic.change` or `forecast.snap.backtest`; an unknown id throws.
- **`data-fact`**: `setFact(el, facts, id)` (`public/set-fact.js`) sets the text and tags the element with its id. HTML holds only structure, headings that state no fact, and controls. Axis tick labels and the slider's month label are scale labels and are exempt.
- **Charts plot observations directly**, with straight segments. The only derived series are the chapter-1 index (first month = 100) and the labelled 12-month average in Explore. The forecast band is taken from `models.json` as published.
- **Missing comparisons read "n/a"**, never `NaN%` or `Infinity%` (for example GA Atlantic, December 2022, whose year-earlier value is a published zero).
- **`tests/facts.test.mjs`** pins headline strings and recomputes them after truncating the data, so a refresh cannot leave a stale claim.
- **`qa/facts-check.mjs`** (untracked, see below) opens the built page and checks every `[data-fact]` element against `factText`, including after moving the county slider and switching the forecast program.

**Editorial annotations** are the one exception to "everything from the data": `public/annotations.js` holds the July 2013 reporting-source change and the March 2020 COVID-19 emergency, each with its date, label and public source link. A test checks that their dates fall inside the series.

**Removed from the page** (the data and model outputs are unchanged and still in `public/data/`): the separate Comparison view (separate scales, adult/child composition, EA ratios), the household squares, learned model weights, statistical planning signals, the county outlook treemap, the year-over-year heatmap and the anomaly list.

## Run and build

Requires Node.js 20 or newer. The site has **no npm runtime dependencies**, account requirements, API keys, or inference charges. D3 7.9.0 is vendored locally.

```sh
npm run dev
```

Open `http://127.0.0.1:4317`. To verify and build:

```sh
npm test
npm run build
npm run preview
```

To check every tagged fact on the built page, install Playwright outside the repo (it is not a project dependency), then run the check:

```sh
# once, in a scratch folder outside the repo
npm i --no-save playwright && npx playwright install chromium
# from the repo
npm run build
PLAYWRIGHT_DIR=/path/to/scratch node qa/facts-check.mjs
```

It prints `facts-check: N tagged facts matched, 0 mismatches` or exits 1 with each mismatch. `PLAYWRIGHT_DIR=/path/to/scratch node qa/print-check.mjs` checks that no chart is ever left blank: without IntersectionObserver, under print media, and after `beforeprint`. `qa/` is gitignored, so keep a copy of the script if you clone fresh.

The production build is `dist/`. Normal builds use the checked-in data snapshot; they do not download reports or train models.

## Deploy to Vercel

The included `vercel.json` specifies the static build and output, with security headers. No Python environment is required on Vercel.

**Git workflow:** push this project to a Git repository, import it in Vercel, and use the repository root as the project root. Framework preset: **Other**. Build command: `npm run build`. Output directory: `dist`. The included configuration supplies these settings.

**CLI workflow:** from this project directory:

```sh
npx vercel
```

Follow the Vercel sign-in/project prompts and check the preview URL. Publish when ready:

```sh
npx vercel --prod
```

See [Vercel deployment documentation](https://vercel.com/docs/deployments) and [project configuration](https://vercel.com/docs/project-configuration). This project is ready to deploy; it has not been published to a Vercel account.

## Data sources and preparation

Official report indexes:

- [Current Program Statistics](https://www.nj.gov/humanservices/dfd/news/reports/cps.shtml)
- [CPS archive](https://www.nj.gov/humanservices/dfd/news/reports/cps_archives.shtml)

`public/data/programs.json` is the complete, source-linked snapshot, retrieved October 3, 2026. Tables 1, 5, 8, and 10 provide the monthly statewide series. Table 12 supplies quarterly child-support collections. December reports include overlapping monthly histories; the newest downloaded report wins for duplicate observations. March, June, September, and December reports supply quarterly Child Support data. Text-searchable reports from 2010 onward are used; their lookback tables extend the monthly series to December 2008 and quarterly series to March 2009. Scanned earlier reports are excluded.

The pipeline fails on malformed monthly rows, missing monthly dates, negative counts, or incomplete coverage. Component inconsistencies in published GA totals are recorded while the official total is retained. The source snapshot contains seven distinct such reporting months. Some older reports label General Assistance as “persons,” while later ones label it “cases”; this limits comparisons. July 2013 query-source conversion is also documented by DFD for TANF, SNAP, and TANF EA. The CPS reports do not contain general child-care enrollment; narrow post-TANF childcare statistics are not represented as a full-program series.

`public/data/counties.json` uses county tables 2 (TANF), 7 (SNAP), 9 (TANF EA), and 11 (GA and GA EA), plus the Child Support cases-with-orders table. Snapshots describe March, June, September, and December; they are not quarterly totals or a complete monthly series. County rows are preserved from each report, without filling intervening months. Shares use the sum of county rows, and annual changes use downloaded snapshots. Standalone dashes in numeric source cells are treated as published zeros. Three differences between county sums and the reconciled statewide history are disclosed in the dataset and on the affected county views. Counts are not population-adjusted.

`public/data/census.json` comes directly from the [official 2024 ACS 5-year Summary Files](https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/), using tables B11001, B17017, B19013, and B25010. The preparation script streams each source and retains its 21 NJ county rows with an extract hash. It needs no Census API key. Median income is expressed in 2024 inflation-adjusted dollars. Household poverty uses the B17017 household universe.

The ACS denominator is a **fixed 2020–2024 period estimate**, not a June 2026 count or a period-matched historical household series. Older snapshot ratios explicitly describe comparison with this later reference. SNAP and ACS household definitions differ, so SNAP percentages are approximate. TANF families, GA cases, EA units, and Child Support cases are shown per 100 estimated households; these are not percentages of unique households served. Program populations overlap. The displayed denominator-only uncertainty range divides the caseload by the household estimate plus/minus its published 90% margin of error; it excludes administrative reporting uncertainty and definition differences.

To redownload the fixed ACS release independently: `python scripts/prepare_census.py --download`. Normal refresh reuses cached Census extracts when present. A newer ACS vintage requires deliberately updating the year and reviewing comparability.

To explicitly refresh locally, install Python 3.11+ dependencies and run:

```sh
python -m pip install -r requirements.txt
npm run data:refresh
python -m unittest discover -s tests -p "test_*.py"
npm test
npm run build
```

Source downloads are cached in ignored `sources/`. Refresh redownloads PDFs to capture revisions, extracts their text, prepares data, and retrains all models. Review quality notes before publishing a refreshed snapshot. If DFD changes its table structure, the extractor may need adjustment. This is an explicit refresh workflow, not an automatically scheduled service.

## ML methodology

`scripts/model.py` implements ridge regression in NumPy. Features are log-count lags at 1, 2, 3, 6, and 12 months, trailing 3- and 12-month means, and annual sine/cosine features. Each fit uses at most 84 recent training targets. Standardization uses training data only; the intercept is not penalized, and regularization strength is fixed at 1. Forecasts are recursively generated for six months.

Validation uses 18 rolling forecast origins, with six fully observed future months at every origin. Each model is fitted using only observations before the origin, and is compared to a seasonal naive prediction (the same month one year earlier). The site reports mean absolute error by horizon and overall, and mean absolute percentage error from the 108 rounded predictions. It does not use random splits or tune parameters against its reported test results. Four of five monthly models outperform the baseline in this snapshot; TANF Emergency Assistance does not. The forecast chapter shows the typical miss at 1, 3 and 6 months and, under "How the forecast works", the overall miss against the baseline.

The displayed empirical 80% band uses the 10th and 90th percentiles of historical log forecast errors for each horizon, expanded if necessary to include the central forecast and bounded at zero. Eighteen overlapping origins are a small dependent sample: this is an exploratory error range, not a calibrated guarantee of future coverage.

Anomaly scores compare one-step log prediction residuals with the median and scaled median absolute deviation of the previous 36 residuals, after a 24-residual warm-up. Flags require an absolute score of at least 3.5. Scores use earlier residuals only. Flags are statistical deviations, not determinations of fraud, errors, causes, or changes in underlying need.

Backtests use the reconciled historical series available now, rather than real-time archived vintages. No policy, economic, population, or labor-market features enter the statewide monthly model. Census demographics enter only the separate county model. Forecasts are exploratory and are not official projections, eligibility recommendations, or budget estimates. Monthly models do not include Child Support's quarterly dollar series. Counts overlap across programs and must not be added to estimate unique people.

Learned weights (coefficients for standardized inputs predicting log counts, not causal feature importance), anomaly flags and fit diagnostics stay in `models.json` but are not shown on the page. Historical k-means group data is retained in the Census snapshot but is not used in the page or forecasts.

`scripts/county_model.py` fits a separate pooled quarterly ridge growth model across all 21 counties. Nine features include last-quarter growth, year-over-year growth, recent average growth, two seasonal terms, counts relative to households, log household count, relative log median income, and average household size. Poverty is not a predictor. At most 16 quarterly origins per county train each fit; standardization uses training data only and ridge strength is 10. Two-quarter predictions (September and December 2026) are recursive. County totals are independent of the statewide monthly forecasts.

`census-history.json` supplies official 2015–2019 ACS county estimates. It is used from March 2021, after the release, until December 2025. The 2020–2024 release enters from March 2026, after its January 2026 publication. Future releases are excluded from earlier origins. Updated source extracts are not exact archived real-time vintages. `census-state.json` includes the official NJ household total (3,507,701), its margin of error, and state median income. The household total matches the sum of all 21 county estimates; medians are never averaged into a state median.

Eight rolling origins × two-quarter horizons × 21 counties test each county model. The same model without the four Census inputs provides a direct test of whether demographics help. In this snapshot they reduce SNAP county mean absolute error by 6.4%, but increase error for TANF (1.7%), GA (25.1%), TANF EA (12.0%) and GA EA (5.3%). These findings are in `county-models.json`; the county model is not shown on the page. Added inputs do not guarantee better forecasts.

Each county’s eight historical log forecast errors are applied to its new prediction, with scenarios paired by validation origin across counties. The 10th–90th percentile range is expanded to contain the point forecast. The planning rule flags an increase or decrease when at least six of eight scenarios exceed the selected change threshold; a zero observed count receives insufficient-reference status. Frequencies are not calibrated probabilities and the scenarios are dependent. They support review of service capacity, not eligibility, causal policy claims or estimates of unmet need. The downloadable evidence records model inputs, as-of dates, threshold, rule, counts and source paths. The pipeline runs locally and is reproducible from the published inputs.

## Project structure

```text
public/                Deployable HTML, styles, favicon
  main.js              Loads data, builds facts, renders each chapter
  facts.js             Every number, date and claim (pure; tested)
  set-fact.js          setFact(): text + data-fact tag
  annotations.js       The two editorial annotations, with sources
  motion.js            Scroll-triggered draw-in, reduced-motion aware
  charts/              line, rows (cash) and tiles (counties) charts
  sections/            One module per chapter: render(root, facts, data), redraw()
  data/programs.json   Source-linked actual observations and quality notes
  data/counties.json   All 21 counties across published report snapshots
  data/census.json     Official ACS estimates, margins of error and learned groups
  data/models.json     Monthly forecasts, residual flags, and rolling backtests
  data/county-models.json  Census-informed quarterly forecasts and validation
  data/census-state.json   Official statewide ACS estimates
  data/census-history.json Earlier ACS county vintage for as-of validation
  vendor/d3.min.js     Pinned chart library, served locally
scripts/               Static build/server and reproducible Python pipeline
tests/                 Facts, formatting, chart helpers, data integrity, model-output and temporal-feature tests
qa/                    Untracked browser checks (facts-check.mjs)
vercel.json            Static Vercel hosting configuration
```

No live backend, database, private user data, external model API, or external font service is required.
