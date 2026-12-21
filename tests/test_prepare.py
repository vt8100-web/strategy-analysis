"""Run with python -B -m unittest discover -s tests."""

import base64
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools import prepare


class PrepareTests(unittest.TestCase):
    def setUp(self):
        # Exercise atomic replacement on the same filesystem as the checkout.
        tmp = tempfile.TemporaryDirectory(dir=ROOT / "tests")
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve() / "project"
        for folder in ("src", "tools", "private"):
            (self.root / folder).mkdir(parents=True)
        shutil.copy(ROOT / "tools/prepare.py", self.root / "tools/prepare.py")
        self.index = self.root / "index.html"
        self.template = (
            '<!doctype html><link rel="stylesheet" href="src/dashboard.css">'
            '<link rel="stylesheet" href="src/layout.css"><!-- LOCAL_DATA -->'
            '<script src="src/data.js"></script><script src="src/app.js"></script>'
        )
        self.index.write_text(self.template, encoding="utf-8")
        for file, text in [
            ("dashboard.css", "body{color:navy}"), ("layout.css", "main{display:grid}"),
            ("data.js", "const version = 1;"), ("app.js", "render(version);")
        ]:
            (self.root / "src" / file).write_text(text, encoding="utf-8")
        self.portfolio = self.root / "private/portfolio.json"
        self.portfolio.write_bytes('{"name":"Ficción </script><script>alert(1)</script>"}'.encode())
        self.output = self.root / "private/index.html"

    def cli(self, *args, ok=True):
        proc = subprocess.run(
            [sys.executable, "-B", "tools/prepare.py", *args], cwd=self.root,
            capture_output=True, text=True
        )
        self.assertEqual(proc.returncode, 0 if ok else 2, proc.stderr)
        return proc.stdout

    def test_standalone_private_preserves_bytes_inert_and_inlines_assets_in_order(self):
        self.assertIn("Do not share", self.cli("private/portfolio.json"))
        page = self.output.read_text(encoding="utf-8")
        self.assertNotIn("alert(1)", page)
        self.assertNotIn('src/', page)
        self.assertLess(page.index("body{"), page.index("main{"))
        self.assertLess(page.index("const version"), page.index("render(version)"))
        encoded = re.search(r'<script type="application/octet-stream" id="localData">([^<]+)</script>', page)
        self.assertEqual(base64.b64decode(encoded[1], validate=True), self.portfolio.read_bytes())
        self.assertEqual(self.index.read_text(encoding="utf-8"), self.template)

    def test_csv_custom_path_and_rebuild(self):
        csv = self.root / "private/input.csv"
        path = self.root.parent / "offline/report.html"
        for data in [b"first,record\r\n", b"\xef\xbb\xbfsecond,record\n"]:
            csv.write_bytes(data)
            self.cli("private/input.csv", "--output", "../offline/report.html")
            self.assertIn(base64.b64encode(data), path.read_bytes())
        self.assertFalse(self.output.exists())

    def test_demo_does_not_include_portfolio(self):
        self.cli("--demo")
        demo = self.root / "dist/Strategy-Analysis.html"
        page = demo.read_bytes()
        self.assertNotIn(b"localData", page)
        self.assertNotIn(base64.b64encode(self.portfolio.read_bytes()), page)
        self.assertNotIn(b"LOCAL_DATA", page)
        self.cli("--demo", "private/portfolio.json", ok=False)
        self.cli("--demo", "--output", "../file.html", ok=False)
        self.cli(ok=False)
        self.assertEqual(demo.read_bytes(), page)

    def test_rejects_sources_and_unrelated_files(self):
        for name in ("index.html", "src/app.js", "examples/example.html", "dist/Strategy-Analysis.html"):
            with self.subTest(name=name), self.assertRaises(ValueError):
                prepare.build(self.root, self.portfolio, self.root / name)
        self.output.write_bytes(b"owned by a user")
        with self.assertRaises(ValueError):
            prepare.build(self.root, self.portfolio)
        self.assertEqual(self.output.read_bytes(), b"owned by a user")

    def test_failures_leave_last_good_copy_untouched(self):
        prepare.build(self.root, self.portfolio)
        original = self.output.read_bytes()
        with patch.object(prepare.os, "replace", side_effect=OSError), self.assertRaises(OSError):
            prepare.build(self.root, self.portfolio)
        self.assertFalse(list(self.output.parent.glob("*.tmp")))
        with patch.object(prepare, "MAX_BYTES", 3), self.assertRaises(ValueError):
            prepare.build(self.root, self.portfolio)
        for data in (b"", b"\xff\xfe"):
            self.portfolio.write_bytes(data)
            with self.assertRaises(ValueError):
                prepare.build(self.root, self.portfolio)
        self.assertEqual(self.output.read_bytes(), original)


if __name__ == "__main__":
    unittest.main()
