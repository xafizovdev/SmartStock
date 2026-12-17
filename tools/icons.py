"""Extract the pinned Phosphor SVG subset. Run only when refreshing icons."""

import json
import re
import shutil
import sys
from pathlib import Path

assets = Path(__file__).resolve().parents[1] / "web" / "assets"
library = Path(sys.argv[1])
assert json.loads((library / "package.json").read_text())["version"] == "2.1.1"
names = {
    "layout-dashboard": "squares-four",
    "chart-spline": "chart-line-up",
    "boxes": "package",
    "shopping-bag": "shopping-cart-simple",
    "chart-no-axes-combined": "chart-bar",
    "settings": "gear-six",
    "circle-help": "question",
    "menu": "list",
    "search": "magnifying-glass",
    "chevron-down": "caret-down",
    "chevron-left": "caret-left",
    "chevron-right": "caret-right",
    "calendar-days": "calendar-blank",
    "sliders-horizontal": "sliders-horizontal",
    "package-open": "package",
    "arrow-up-down": "arrows-down-up",
    "list-filter": "funnel-simple",
    "file-spreadsheet": "file-xls",
    "trash-2": "trash",
    "circle-check": "check-circle",
    "cloud-upload": "cloud-arrow-up",
    "shield-check": "shield-check",
}
for name in "database upload download x arrow-right globe moon sun bell info arrow-up-right arrow-down-right arrow-up arrow-down package storefront stack caret-up-down user-circle calendar-dots".split():
    names[name] = name
icons = {}
for key, name in names.items():
    for weight in (
        ["regular", "fill"]
        if key
        in (
            "layout-dashboard",
            "chart-spline",
            "boxes",
            "shopping-bag",
            "chart-no-axes-combined",
            "database",
            "stack",
        )
        else ["regular"]
    ):
        suffix = "" if weight == "regular" else "-" + weight
        svg = (library / "assets" / weight / (name + suffix + ".svg")).read_text()
        icons[key + suffix] = re.search(r"<svg[^>]*>(.*?)</svg>", svg, re.S).group(1)
(assets / "icons.json").write_text(json.dumps(icons, indent=2))
shutil.copyfile(library / "LICENSE", assets / "Phosphor-LICENSE.txt")
