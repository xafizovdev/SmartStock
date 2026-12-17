"""Functional browser test. Run after tools/build.py. Never needs an external site."""

from pathlib import Path
import csv
import datetime as dt
import os
from tempfile import TemporaryDirectory
import openpyxl
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def example(path):
    rows = [["date", "sku", "name", "units", "stock", "lead", "pack", "incoming"]]
    for i in range(112):
        rows.append(
            [
                dt.date(2026, 1, 1) + dt.timedelta(days=i),
                "AX-07",
                "Green tea, 250 g",
                10,
                13 if i == 111 else None,
                4,
                10,
                0,
            ]
        )
    book = openpyxl.Workbook()
    for row in rows:
        book.active.append(row)
    book.save(path / "test.xlsx")
    with (path / "test.csv").open("w", newline="") as f:
        csv.writer(f).writerows(rows)


def run(p, work):
    example(work)
    br = p.chromium.launch(
        executable_path=os.getenv("CHROMIUM_BIN") or None,
        args=["--disable-dev-shm-usage"],
    )
    pg = br.new_page(viewport={"width": 1370, "height": 960}, accept_downloads=True)
    pg.set_default_timeout(4500)
    errors, requests = [], []
    pg.on("pageerror", lambda e: errors.append(e))
    pg.on(
        "request",
        lambda r: requests.append(r.url) if r.url.startswith("http") else None,
    )
    pg.on(
        "console",
        lambda m: print("console", m.text[:120]) if m.type == "error" else None,
    )
    pg.goto((ROOT / "SmartStock.html").as_uri())

    def act(k):
        pg.locator('[data-do="' + k + '"]:visible').first.click()

    def nav(v):
        pg.locator('nav [data-to="' + v + '"]').click()

    def snap(f):
        if os.getenv("SNAPS"):
            pg.wait_for_timeout(560)
            pg.screenshot(path=os.getenv("SNAPS") + "/" + f + ".png")

    def check_width():
        assert pg.evaluate(
            "document.documentElement.scrollWidth <= window.innerWidth"
        ), pg.viewport_size

    def text(selector):
        return pg.locator(selector).first.inner_text()

    assert "52,392" in text(".metric")
    snap("start")
    for mode in ("Daily", "Weekly"):
        act("cadence")
        assert mode in text(".cadence")
    pg.locator(".trendlink").first.click()
    assert pg.locator("#sku").input_value() == "0"
    nav("dashboard")
    assert pg.locator(".ico").evaluate_all("a=>a.every(e=>e.childElementCount>0)")
    pg.locator("[data-do=h]").first.click()
    assert "13,177" in text(".metric")
    pg.locator("#plot").hover()
    pg.locator("#plot").press("ArrowRight")
    pg.locator("[data-do=h]").last.click()
    pg.locator("#filter").select_option("buy")
    assert pg.locator("tbody tr").count() == 5
    pg.locator("#filter").select_option("all")
    act("next")
    act("prev")
    act("sort")
    pg.keyboard.press("Control+k")
    pg.fill("#query", "Ruby Alarm")
    pg.keyboard.press("Enter")
    pg.fill('input[name="stock"]', "5000")
    assert "0 units" in text("#live")
    snap("details")
    pg.click("#stockform [type=submit]")
    pg.reload()
    assert "4" in text(".alerts h2")
    print("Chart, search, edit, filtering and persistence OK")
    nav("forecast")
    pg.select_option("#sku", "7")
    act("daily")
    assert pg.locator("tbody tr").count() == 28
    snap("forecast")
    with pg.expect_download() as dl:
        act("export")
    assert len(dl.value.path().read_text(encoding="utf-8").splitlines()) == 29
    nav("test")
    snap("validation")
    assert "48.4%" in text("main")
    nav("orders")
    snap("orders")
    with pg.expect_download() as dl:
        act("export")
    assert len(dl.value.path().read_text(encoding="utf-8").splitlines()) == 5
    act("settings")
    pg.fill("#preferences [name=owner]", "Test")
    pg.fill("#preferences [name=review]", "8")
    pg.click("#preferences [type=submit]")
    act("theme")
    act("lang")
    nav("dashboard")
    snap("uz")
    act("theme")
    act("lang")
    nav("data")
    with pg.expect_download() as dl:
        act("template")
    template = dl.value.path().read_bytes()
    assert len(template.splitlines()) == 337
    print("Navigation, CSV download, dark mode and language OK")
    act("import")
    pg.set_input_files(
        "#file",
        {
            "name": "bad.csv",
            "mimeType": "text/csv",
            "buffer": b"date,sku,units\n2024-01-01,X,-1",
        },
    )
    pg.wait_for_selector(".error")
    act("close")
    for extension in ["csv", "xlsx"]:
        act("import")
        pg.set_input_files("#file", work / ("test." + extension))
        pg.wait_for_selector("[data-do=confirm],.error")
        assert pg.query_selector("[data-do=confirm]"), text(".modal")
        act("confirm")
        assert text(".metric b") == "280", text(".metric")
        # lead 4 + review 8 + buffer 2 = 14 days, 140-13 => 13 packs.
        assert "+130" in text(".alertbody")
        nav("forecast")
        assert "23 Apr" in text(".compare")
        nav("data")
        print(extension, "forecast OK")
    act("switch")
    nav("data")
    act("remove")
    act("erase")
    assert "52,392" in text(".metric")
    for width in [1440, 1120, 960, 768, 420, 375, 320]:
        pg.set_viewport_size({"width": width, "height": 880})
        for k in ["dashboard", "orders", "forecast", "inventory", "test", "data"]:
            if width <= 1110:
                pg.locator("header [data-do=menu]").click()
            nav(k)
            check_width()
            if width == 375 and k in ["dashboard", "forecast", "data"]:
                snap("m" + k)
    assert not errors, errors
    assert not requests, requests
    print("All widths passed. Zero external requests or page errors.")
    br.close()


if __name__ == "__main__":
    with sync_playwright() as pw, TemporaryDirectory() as d:
        run(pw, Path(d))
