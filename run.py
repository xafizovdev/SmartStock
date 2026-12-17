"""Build or open SmartStock locally. No package installation or web server."""
import argparse
import webbrowser
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build", action="store_true", help="rebuild the standalone HTML")
    parser.add_argument("--no-open", action="store_true", help="skip opening a browser")
    args = parser.parse_args()
    file = Path(__file__).resolve().with_name("SmartStock.html")
    if args.build or not file.exists():
        from tools.build import build

        build()
    print(file)
    if not args.no_open:
        webbrowser.open(file.as_uri(), new=2)


if __name__ == "__main__":
    main()
