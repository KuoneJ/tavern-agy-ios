#!/usr/bin/env python3
"""CI-only: assemble app bundle resources.

1. Copies AGY-Tavern (fetched in CI from GitHub, MIT) into
   Tavern/Resources/agy/ preserving LICENSE + attribution.
2. Injects overlay/minimax_mvu.js into web/index.html.
3. Copies overlay/ios_entry.py next to web_ui.py.
4. Unpacks BeeWare Python stdlib into Tavern/Resources/python-home/
   (PYTHONHOME) from Vendor/Python.xcframework.
Run from repo root: python3 scripts/prepare_bundle.py
"""
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AGY_SRC = ROOT / "vendor" / "agy-tavern"
DEST = ROOT / "Tavern" / "Resources" / "agy"
XCF = ROOT / "Vendor" / "Python.xcframework"
PYHOME = ROOT / "Tavern" / "Resources" / "python-home"
PYVER = "3.13"


def main() -> int:
    if not (AGY_SRC / "web_ui.py").exists():
        print("vendor/agy-tavern missing; CI must clone AGY-Tavern first", file=sys.stderr)
        return 1
    if DEST.exists():
        shutil.rmtree(DEST)
    DEST.mkdir(parents=True)
    for name in ("web_ui.py", "tavern.py", "core", "web", "data", "LICENSE"):
        src = AGY_SRC / name
        if not src.exists():
            print(f"missing upstream {name}", file=sys.stderr)
            return 1
        if src.is_dir():
            shutil.copytree(src, DEST / name,
                            ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
        else:
            shutil.copy2(src, DEST / name)
    (DEST / "ATTRIBUTION.md").write_text(
        "Based on AGY-Tavern by qq836629074 (MIT License, see LICENSE).\n"
        "Upstream: https://github.com/qq836629074/AGY-Tavern\n"
        "iOS shell, MiniMax voice overlay and MVU panel added in this repo.\n",
        encoding="utf-8")

    shutil.copy2(ROOT / "overlay" / "ios_entry.py", DEST / "ios_entry.py")
    shutil.copy2(ROOT / "overlay" / "minimax_mvu.js", DEST / "web" / "minimax_mvu.js")
    index = DEST / "web" / "index.html"
    html = index.read_text(encoding="utf-8")
    tag = '<script src="/minimax_mvu.js?v=1"></script>'
    if "minimax_mvu.js" not in html:
        html = html.replace("</body>", tag + "\n</body>") if "</body>" in html else html + tag
        index.write_text(html, encoding="utf-8")

    # BeeWare stdlib -> PYTHONHOME (lib/python3.13 + lib-dynload)
    stdlib = XCF / "lib" / f"python{PYVER}"
    if not stdlib.is_dir():
        print(f"BeeWare stdlib not found at {stdlib}", file=sys.stderr)
        return 1
    if PYHOME.exists():
        shutil.rmtree(PYHOME)
    (PYHOME / "lib").mkdir(parents=True)
    shutil.copytree(stdlib, PYHOME / "lib" / f"python{PYVER}",
                    ignore=shutil.ignore_patterns("__pycache__", "test", "tests",
                                                  "idlelib", "tkinter", "turtledemo"))
    # arch-specific extension modules live in the device slice
    for cand in (XCF / "ios-arm64" / "Python.framework" / "lib" / f"python{PYVER}" / "lib-dynload",
                 XCF / "ios-arm64" / "lib" / f"python{PYVER}" / "lib-dynload"):
        if cand.is_dir():
            shutil.copytree(cand, PYHOME / "lib" / f"python{PYVER}" / "lib-dynload",
                            dirs_exist_ok=True)
            break
    print("bundle prepared:", DEST, PYHOME)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
