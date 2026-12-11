"""iOS entrypoint for AGY-Tavern (embedded CPython, BeeWare framework).

Called from Swift (PythonServer.swift):
    start_server(documents_home, bundle_agy_dir) -> port

- AGY-Tavern source (web_ui.py, core/, web/, data/ defaults) ships read-only
  inside the app bundle under Resources/agy (fetched at CI build time from
  https://github.com/qq836629074/AGY-Tavern, MIT).
- All writable state lives in Documents/agy_tavern_home, so covering
  installs / upgrades never lose saves, character cards or API keys.
- First launch seeds Documents/.../data from the bundle defaults;
  later launches only add missing default files, never overwrite user data.
"""

from __future__ import annotations

import os
import shutil
import socket
import sys
import threading
from pathlib import Path

_LOCK = threading.Lock()
_SERVER = None
_PORT = 0


def _free_port(preferred: int = 8765) -> int:
    for port in range(preferred, preferred + 20):
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            s.bind(("127.0.0.1", port))
            return port
        except OSError:
            continue
        finally:
            s.close()
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


def _seed_missing(src: Path, dst: Path) -> None:
    """Copy default data files that don't exist yet; never overwrite."""
    if not src.is_dir():
        return
    for item in src.rglob("*"):
        rel = item.relative_to(src)
        target = dst / rel
        if item.is_dir():
            target.mkdir(parents=True, exist_ok=True)
        elif not target.exists():
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(item, target)


def start_server(home_str: str, bundle_str: str) -> int:
    global _SERVER, _PORT
    with _LOCK:
        if _SERVER is not None and _PORT > 0:
            return _PORT
        home = Path(home_str).resolve()
        bundle = Path(bundle_str).resolve()
        home.mkdir(parents=True, exist_ok=True)
        os.environ["AGY_TAVERN_DATA_ROOT"] = str(home)
        if str(bundle) not in sys.path:
            sys.path.insert(0, str(bundle))

        # Seed/refresh default data without touching user saves.
        _seed_missing(bundle / "data", home / "data")

        import web_ui
        from core.session import TavernStore

        store = TavernStore(home)
        web_ui.TavernRequestHandler.store = store
        # Serve the bundled (read-only) frontend; overlay JS is injected
        # into web/index.html at build time by scripts/prepare_bundle.py.
        web_ui.WEB_DIR = bundle / "web"

        port = _free_port(8765)
        srv = web_ui.ThreadingHTTPServer(("127.0.0.1", port), web_ui.TavernRequestHandler)
        srv.daemon_threads = True
        threading.Thread(target=srv.serve_forever, name="agy-tavern-http", daemon=True).start()
        _SERVER = srv
        _PORT = port
        return port


def get_active_port() -> int:
    return _PORT
