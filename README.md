# SmartStock

**[Open SmartStock in your browser](https://xafizovdev.github.io/SmartStock/)**

An offline inventory planner for small shops.

A buyer has 56 clocks in stock. The supplier takes four days to deliver. Will the clocks last until then? The demo predicts a shortage on 11 December, before the shipment arrives. Increasing the order alone would leave that gap. The buyer also needs an earlier shipment.

## Try it

[Download SmartStock.html](https://github.com/xafizovdev/SmartStock/raw/refs/heads/main/SmartStock.html) and open the saved file in a browser. No server or account is required.

[Download the source ZIP](https://github.com/xafizovdev/SmartStock/archive/refs/heads/main.zip) · [Windows and VS Code instructions in Uzbek](BOSHLASH.md).

1. In **Overview**, switch between daily and weekly sales. Click a small chart in the products table to inspect one item.
2. Open **Ruby Alarm Clock** in the list of projected stockouts. Change the lead time or stock count to see the new order quantity.
3. Open **Backtesting** to see when forecasts missed real sales. **Order plan** exports a CSV for review.

To use your own history, open **Import sales** and download the example. The minimum columns are `date`, `sku` and `units`. Include at least 42 days. The app treats missing days after an item's first record as zero sales. Check gaps before importing. Keep your original files. The browser retains one imported summary and stock edits locally.

## How well does it work?

The demo uses 24 products from [UCI Online Retail II](DATA.md). Stock and supplier terms are examples. Six consecutive 28-day tests cover 4,032 item-day forecasts.

| WAPE | SmartStock | Repeat last week |
| --- | ---: | ---: |
| Weekly units by product | 48.51% | 56.63% |
| Daily units by product | 78.76% | 103.52% |

Lower error is better. The weekly baseline won one of the six periods. Large wholesale orders made daily quantities particularly hard to predict. Check performance on your own store before purchasing.

[Model selection, input format and all six test windows](METHODS.md)

## Development

The release includes the built HTML, source modules and local dependencies. Edit the sources in web/ and rebuild. GitHub Pages serves the published copy of SmartStock.html as index.html from the gh-pages branch. Changes to main need a separate publication step. The Python launcher uses only the standard library.

```sh
python run.py --build --no-open
node --test tests/forecast.test.js
node tools/audit.js
```

Run the optional end-to-end test using Python 3.12 and Playwright. It creates temporary sales files, tests both import paths, navigation, keyboard search, edits, persistence, exports and responsive widths, and checks for outbound requests.

```sh
python -m pip install playwright openpyxl
python -m playwright install chromium
python tests/ui.py
```

To regenerate the anonymized aggregate fixture, download the [official UCI ZIP](https://archive.ics.uci.edu/static/public/502/online+retail+ii.zip) and run the following from the project root.

```sh
python -m pip install pandas==2.2.3 python-calamine==0.4.0
python tools/prepare_demo.py path/to/online-retail-ii.zip
python run.py --build --no-open
```

To refresh the SVG subset, install `@phosphor-icons/core@2.1.1` in a temporary folder and pass its package directory to `python tools/icons.py`. Rebuild the HTML after refreshing icons.

## Licenses

Application source is under the included MIT license. Daily demo data is adapted from Chen, D. (2012), Online Retail II, UCI, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Local assets include Inter Variable, [Phosphor Icons 2.1.1](https://github.com/phosphor-icons/core), Papa Parse 5.5.3 and fflate 0.8.2. License texts accompany the assets in web/assets and web/vendor and are embedded in the standalone file.
