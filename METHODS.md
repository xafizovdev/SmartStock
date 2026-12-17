# Forecasts and evaluation

## Importing store sales

Use **Import sales → Get example CSV**. Replace sample rows with actual sales. Use the final fully observed trading date as the file end. The next day is forecast day one. Keep one row per transaction or daily total. Same-day sales for the same SKU are summed.

| Field | Contract |
| --- | --- |
| date | ISO calendar date YYYY-MM-DD or a standard Excel date in a 1900-system workbook |
| sku | Stable product code. Format as text to preserve leading zeros |
| units | Whole units sold, including zero. Handle returns separately |
| name | Optional display label |
| stock | Optional inventory at the close of the final date. A blank enables forecasts and leaves ordering uncalculated |
| lead | Whole days to delivery, 1–21, default 5 |
| pack | Units per order pack, default 1 |
| incoming | Confirmed units due after the lead interval, default 0. Supply on the last date |

Use UTF-8 CSV or the first sheet of a standard XLSX workbook. Convert complex workbooks to values or CSV. Each SKU needs 42 calendar days, at least seven recorded dates and at least 28 days between the earliest and latest record. At least 90 complete days are preferable. Zero-fill runs from the first recorded day per SKU to the global cutoff. Verify the gap count in the import preview. A discontinued or recently added item may need separate handling. Maxima are 12 MiB per file, 100,000 source rows, 500 products, 3,653 calendar days and 600,000 potential item-days. The XLSX parser also limits uncompressed XML to 32 MiB.

The browser stores one imported daily summary, stock edits and preferences in local storage where supported. Data is local to this browser and may be cleared or unavailable when file paths change. Keep original spreadsheets. On shared devices, delete the import from **Sales data** after use. This is a single-user tool. There is no centralized stock ledger, multi-user authentication, POS synchronization or automatic purchasing. Links to dataset attribution lead to external sites when opened.

## Forecast method

The browser runs the engine in [web/engine.js](web/engine.js). It evaluates each SKU separately in up to five earlier, non-overlapping validation windows. Window length depends on training history. Each candidate sees only the prefix preceding each window.

- Repeat the previous week, a recency-weighted mean by weekday, or a four-week flat mean.
- Fit a ridge regression on up to 84 prior days. Weekday indicators and a damped linear trend use recency weights. The training-only upper cap reduces the influence of bulk transactions.
- Estimate intermittent sales with a bias-corrected Croston method.
- Blend corresponding prior-year weekly sales with current weekday rates when every fold has sufficient history.

The score gives equal weight to absolute errors at the daily and seven-day total levels. A model is selected per SKU, then refit on the prefix for evaluation. After scoring, a separate selection and fit on all observed dates produces 42 daily expectations. The UI displays 7, 14 or 28 days, reserving up to 42 for the longest inventory policy. The error band is the empirical 80th percentile of absolute validation residuals at the displayed frequency. It does not imply 80% future coverage. The same validation periods support selection and estimation of the range, which can be optimistic. Display values are rounded, while calculations use unrounded expectations.

**Ordering.** Target units are the ceiling of demand over lead time, review interval and buffer days. Subtract on-hand and confirmed inbound units, floor at zero and round up to complete packs. The stock trajectory counts inbound only after the lead days. A negative balance represents unmet forecast sales. A shipment arriving too late can raise an alert even if the total inbound quantity eliminates the need for additional packs. Rules do not optimize shelf life, working capital, supplier minimum spend or service level.

## Historical validation

Source and changes are documented in [DATA.md](DATA.md). This UK gift shop includes volatile wholesale purchases. The 24-product demo is a development example. Sales are observed, while on-hand stock and supplier terms are illustrative. Sparse days, closures and changes in availability may distort forecasts. Future promotions and stockout losses are unknown.

For each window the app selects and fits models exclusively from earlier data. The comparison repeats the last observed week through the window. WAPE divides the sum of absolute errors by actual units. Weekly WAPE first aggregates within each SKU in seven-day blocks. Lower values indicate less error. A zero denominator produces a dash.

| Holdout start | End | Daily WAPE | Daily baseline | Weekly WAPE | Weekly baseline |
| --- | --- | ---: | ---: | ---: | ---: |
| 2011-11-11 | 2011-12-08 | 71.95% | 110.37% | 48.40% | 54.02% |
| 2011-10-14 | 2011-11-10 | 81.67% | 94.02% | 51.83% | 60.74% |
| 2011-09-16 | 2011-10-13 | 79.23% | 98.39% | 49.81% | 55.83% |
| 2011-08-19 | 2011-09-15 | 76.97% | 121.54% | 42.80% | 70.53% |
| 2011-07-22 | 2011-08-18 | 78.87% | 95.53% | 50.53% | 54.14% |
| 2011-06-24 | 2011-07-21 | 87.70% | 104.89% | 45.20% | 44.59% |
| **Pooled** | **168 days** | **78.76%** | **103.52%** | **48.51%** | **56.63%** |

The 4,032 SKU-day predictions cover 230,973 observed units. The weekly model result beats the baseline in five of six windows. Errors remain substantial. Check the selected SKU and investigate large orders or holidays before acting. These are retrospective results on a selected historical assortment. They do not establish performance on a new shop.

