"""Rebuild the portable, fully offline application. Requires Python 3.10+."""

from pathlib import Path
import base64
import re

ROOT = Path(__file__).resolve().parents[1]
web = ROOT / "web"


def load(name):
    return (web / name).read_text(encoding="utf-8")


def script(s):
    return (
        "<script>\n" + re.sub(r"</script", r"<\\/script", s, flags=re.I) + "\n</script>"
    )


def build():
    font = base64.b64encode((web / "assets/inter.woff2").read_bytes()).decode()
    css = load("style.css").replace("FONTDATA", font)
    scripts = [load("vendor/" + lib + ".js") for lib in ["papaparse", "fflate"]]
    scripts += [
        "const DEMO="
        + load("../data/retail.json")
        + ";\nconst icons="
        + load("assets/icons.json")
        + ";"
    ]
    scripts += [load(name + ".js") for name in ["engine", "import", "chart", "app"]]
    licenses = "\n\n".join(
        p.name + "\n" + p.read_text(encoding="utf-8")
        for p in sorted(web.glob("*/*LICENSE*"))
    )
    credit = load("../DATA.md")
    html = (
        load("shell.html")
        .replace("/*CSS*/", css)
        .replace("<!--SCRIPTS-->", "\n".join(map(script, scripts)))
    )
    html = html.replace(
        "</body>",
        "<!--\n" + (credit + "\n\n" + licenses).replace("--", "–") + "\n-->\n</body>",
    )
    (ROOT / "SmartStock.html").write_text(html, encoding="utf-8")
    print("SmartStock.html", len(html.encode()), "bytes")


if __name__ == "__main__":
    build()
