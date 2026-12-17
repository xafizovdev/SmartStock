"""Rebuild the daily demo from the official UCI ZIP. See DATA.md for attribution."""

import io
import json
import sys
import zipfile
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
# Display names, illustrative opening days of cover.
CATALOG = {
    "85099B": ("Retrospot Tote", 2),
    "22423": ("Regency Cake Stand", 24),
    "85123A": ("Heart Tea Light", 15),
    "20725": ("Retro Lunch Bag", 24),
    "84879": ("Ceramic Bird", 18),
    "21212": ("Retro Cake Cases", 21),
    "22197": ("Popcorn Box", 25),
    "22697": ("Sage Tea Cup", 4),
    "22727": ("Ruby Alarm Clock", 1),
    "22960": ("Jam Making Set", 27),
    "82482": ("Ivory Photo Frame", 23),
    "47566": ("Party Bunting", 20),
    "22666": ("Pantry Recipe Box", 18),
    "22386": ("Blush Polka Tote", 24),
    "22699": ("Rose Tea Cup", 23),
    "22457": ("Slate Heart Board", 27),
    "22728": ("Blush Alarm Clock", 22),
    "20728": ("Motor Lunch Bag", 16),
    "22384": ("Pink Lunch Bag", 18),
    "21080": ("Party Napkins", 25),
    "22178": ("Glass Tea Light", 22),
    "22969": ("Jam Jar Candle", 29),
    "21232": ("Berry Trinket Box", 20),
    "21731": ("Mushroom Lamp", 3),
}


def build(x):
    days = pd.date_range("2009-12-01", "2011-12-08")
    x = x.loc[
        (x.Quantity > 0)
        & (x.Price > 0)
        & (x.InvoiceDate < "2011-12-09")
        & x.StockCode.isin(CATALOG)
    ].copy()
    x["day"] = x.InvoiceDate.dt.normalize()
    items = []
    for i, (sku, (name, cover)) in enumerate(CATALOG.items()):
        part = x.loc[x.StockCode == sku]
        daily = (
            part.groupby("day")
            .Quantity.sum()
            .reindex(days[days >= part.day.min()], fill_value=0)
        )
        items.append(
            dict(
                sku=sku,
                name=name,
                y=daily.astype(int).tolist(),
                stock=round(cover * daily.iloc[-28:].mean()),
                lead=4 + i % 4,
                pack=[6, 4, 12][i % 3],
            )
        )
    demo = dict(
        name="UCI Online Retail II",
        demo=True,
        start=str(days[0].date()),
        end=str(days[-1].date()),
        rows=len(x),
        items=items,
    )
    (ROOT / "data" / "retail.json").write_text(
        json.dumps(demo, separators=(",", ":")), encoding="utf-8"
    )
    print(len(x), len(items), sum(sum(i["y"]) for i in items))


if __name__ == "__main__":
    with zipfile.ZipFile(sys.argv[1]) as z:
        sheets = pd.read_excel(
            io.BytesIO(z.read("online_retail_II.xlsx")),
            engine="calamine",
            dtype={"StockCode": str},
            sheet_name=None,
        )
        a, b = sheets.values()
        build(
            pd.concat(
                [a.loc[a.InvoiceDate < b.InvoiceDate.min().normalize()], b],
                ignore_index=True,
            )
        )
