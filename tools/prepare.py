"""Build a standalone Strategy Analysis dashboard using only the Python standard library."""

import argparse
import base64
import os
from pathlib import Path
import re
import tempfile


ROOT = Path(__file__).resolve().parents[1]
MAX_BYTES = 64 * 1024 * 1024
PLACEHOLDER = "<!-- LOCAL_DATA -->"
ASSETS = re.compile(
    r'<link rel="stylesheet" href="src/([\w.-]+\.css)">'
    r'|<script src="src/([\w.-]+\.js)"></script>'
)


def dashboard(root, data_file):
    template = (root / "index.html").read_text(encoding="utf-8-sig")
    if template.count(PLACEHOLDER) != 1 or 'id="localData"' in template:
        raise ValueError("Expected one empty LOCAL_DATA slot in index.html.")

    def inline(match):
        path = root / "src" / (match[1] or match[2])
        if path.resolve().parent != root / "src":
            raise ValueError("Only project assets in src/ can be bundled.")
        tag = "style" if match[1] else "script"
        source = path.read_text(encoding="utf-8-sig")
        if "</" + tag in source.lower():
            raise ValueError(f"Escape literal closing {tag} tags in {path.name} before bundling.")
        return f"<{tag}>\n{source}\n</{tag}>"

    # Check the template before injecting any code or data into it.
    if not ASSETS.search(template) or re.search(
        r"<script\b[^>]*\bsrc\s*=|<link\b[^>]*\bstylesheet\b", ASSETS.sub("", template), re.I
    ):
        raise ValueError("Expected local stylesheet and script tags from src/.")

    payload = ""
    if data_file is not None:
        if data_file.suffix.lower() not in {".json", ".csv"} or not data_file.is_file():
            raise ValueError("Select a portfolio JSON or CSV file.")
        with data_file.open("rb") as handle:
            raw = handle.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            raise ValueError("Maximum file size is 64 MiB.")
        if not raw.decode("utf-8-sig").strip():
            raise ValueError("The portfolio is empty.")
        # Data stays inert. The browser runs the same validation as a manual import.
        encoded = base64.b64encode(raw).decode("ascii")
        payload = f'<script type="application/octet-stream" id="localData">{encoded}</script>'
    return ASSETS.sub(inline, template).replace(PLACEHOLDER, payload)


def build(root, data_file=None, output=None):
    root = root.resolve()
    demo = data_file is None
    folder = root / ("dist" if demo else "private")
    if folder.resolve() != folder:
        raise ValueError(f"Use a regular {folder.name}/ directory inside the project.")
    if demo and output is not None:
        raise ValueError("--output applies only to private dashboards.")
    target = output or folder / ("Strategy-Analysis.html" if demo else "index.html")
    if target.is_symlink() or target.suffix.lower() != ".html":
        raise ValueError("Choose a regular .html output file.")
    target = target.resolve()
    if root in target.parents and folder not in target.parents:
        raise ValueError(f"Inside the project, output must be under {folder.name}/.")

    kind = "DEMO" if demo else "PRIVATE - contains portfolio data. Do not share"
    marker = f"<!-- Strategy Analysis by VTCRYPTO | tools/prepare.py | {kind} -->"
    if target.exists():
        with target.open("rb") as previous:
            if previous.readline(256).rstrip() != marker.encode("ascii"):
                raise ValueError("Refusing to replace an unrelated file. Choose a new output name.")

    html = dashboard(root, data_file)
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w", encoding="utf-8", dir=target.parent, suffix=".tmp", delete=False
        ) as handle:
            temporary = Path(handle.name)
            handle.write(marker + "\n")
            handle.write(html)
        os.replace(temporary, target)
    finally:
        if temporary is not None and temporary.exists():
            temporary.unlink()
    return target


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("portfolio", nargs="?", type=Path, help="UTF-8 JSON or CSV file")
    parser.add_argument("--output", type=Path, help="Private HTML destination outside the project or in private/")
    parser.add_argument("--demo", action="store_true", help="Build a synthetic demo under dist/")
    args = parser.parse_args()
    if args.demo == (args.portfolio is not None):
        parser.error("Choose either a portfolio file or --demo.")
    try:
        target = build(ROOT, args.portfolio, args.output)
    except (ValueError, OSError) as error:
        parser.error(str(error))
    print(f"Open {target}")
    if not args.demo:
        print("Private dashboard. Do not share this HTML. Verify the import in your browser.")


if __name__ == "__main__":
    main()
