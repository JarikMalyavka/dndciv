#!/usr/bin/env python3
"""Dependency-free launcher for one generated DnD Civ package."""
import argparse
import json
import mimetypes
import re
import runpy
import secrets
import sys
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path, PurePosixPath
from urllib.parse import unquote, urlsplit

PORTS = {"player": 8765, "gm": 8766}
SERVABLE = {".html", ".css", ".js", ".json", ".png", ".svg"}


def package_files(root):
    manifest = json.loads((root / ".package.json").read_text(encoding="utf-8"))
    if manifest.get("role") not in PORTS or not isinstance(manifest.get("files"), list):
        raise ValueError("invalid package manifest")
    files = set()
    for name in manifest["files"]:
        if not isinstance(name, str) or "\\" in name:
            raise ValueError("invalid package filename")
        path = PurePosixPath(name)
        if path.is_absolute() or not path.parts or any(part in {".", ".."} for part in name.split("/")):
            raise ValueError("invalid package filename")
        if path.suffix in SERVABLE:
            files.add(name)
    if "index.html" not in files:
        raise ValueError("package has no index.html")
    return manifest["role"], files


class LocalServer(ThreadingHTTPServer):
    allow_reuse_address = False
    daemon_threads = True

    def __init__(self, root, port, startup=30, grace=5, active=120):
        self.root = Path(root).resolve()
        self.role, self.files = package_files(self.root)
        self.token = secrets.token_urlsafe(32)
        self.startup_deadline = time.monotonic() + startup
        self.grace = grace
        self.active = active
        self.tabs = {}
        self.leases = {}
        self.lock = threading.Lock()
        self.seen_tab = False
        self.empty_since = None
        super().__init__(("127.0.0.1", port), Handler)
        self.origin = f"http://127.0.0.1:{self.server_port}"
        self.timeout = 0.25

    def update_tab(self, tab, sequence, visible, closing):
        now = time.monotonic()
        with self.lock:
            self.tabs = {key: value for key, value in self.tabs.items() if value[2] + 120 > now}
            previous = self.tabs.get(tab)
            if previous and sequence <= previous[0]:
                return True
            if not previous and len(self.tabs) >= 512:
                return False
            self.tabs[tab] = (sequence, not closing, now if closing else now + self.active)
            self.seen_tab = True
            if not closing:
                self.empty_since = None
        return True

    def open_lease(self, tab, sequence, visible):
        now = time.monotonic()
        with self.lock:
            previous = self.tabs.get(tab)
            if previous and sequence <= previous[0] and not previous[1]:
                return None
            sequence = max(sequence, previous[0] if previous else sequence)
            if not previous and len(self.tabs) >= 512:
                return None
            old_lease = self.leases.get(tab)
            if old_lease:
                old_lease.set()
            lease = threading.Event()
            self.leases[tab] = lease
            self.tabs[tab] = (sequence, True, now + self.active)
            self.seen_tab = True
            self.empty_since = None
        return lease

    def close_lease(self, tab, lease, sequence):
        with self.lock:
            if self.leases.get(tab) is not lease:
                return
            del self.leases[tab]
            previous = self.tabs.get(tab)
            if previous:
                self.tabs[tab] = (max(sequence, previous[0]), False, time.monotonic())

    def close_tab(self, tab, sequence):
        with self.lock:
            previous = self.tabs.get(tab)
            if previous and sequence <= previous[0]:
                return True
            lease = self.leases.pop(tab, None)
            if lease:
                lease.set()
            self.tabs[tab] = (sequence, False, time.monotonic())
            self.seen_tab = True
        return True

    def should_exit(self):
        now = time.monotonic()
        with self.lock:
            if not self.seen_tab:
                return now >= self.startup_deadline
            if self.leases or any(open_tab and deadline > now for _, open_tab, deadline in self.tabs.values()):
                self.empty_since = None
                return False
            if self.empty_since is None:
                self.empty_since = now
            return now - self.empty_since >= self.grace


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def setup(self):
        super().setup()
        self.connection.settimeout(3)

    def log_message(self, *_):
        pass

    def reply(self, status, body=b"", content_type="text/plain; charset=utf-8"):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True
        if self.command != "HEAD":
            try:
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def local_request(self, post=False):
        if self.headers.get("Host") != self.server.origin.removeprefix("http://"):
            return False
        if self.headers.get("Sec-Fetch-Site") not in (None, "none", "same-origin"):
            return False
        origin = self.headers.get("Origin")
        return origin == self.server.origin if post else origin in (None, self.server.origin)

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        if not self.local_request():
            return self.reply(403)
        try:
            path = unquote(urlsplit(self.path).path, errors="strict")
        except (UnicodeError, ValueError):
            return self.reply(400)
        if path == "/__lifecycle/config":
            return self.reply(200, json.dumps({"token": self.server.token}).encode(), "application/json")
        name = "index.html" if path == "/" else path[1:]
        if not path.startswith("/") or "\\" in name or name not in self.server.files:
            return self.reply(404)
        candidate = self.server.root / name
        try:
            resolved = candidate.resolve(strict=True)
            resolved.relative_to(self.server.root)
            if any(part.is_symlink() for part in (candidate, *candidate.parents) if part != self.server.root):
                return self.reply(404)
            body = resolved.read_bytes()
        except (OSError, ValueError):
            return self.reply(404)
        content_type = {".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml"}.get(resolved.suffix)
        content_type = content_type or mimetypes.guess_type(name)[0] or "application/octet-stream"
        if resolved.suffix in {".html", ".css", ".js", ".json", ".svg"}:
            content_type += "; charset=utf-8"
        self.reply(200, body, content_type)

    def lifecycle_data(self):
        try:
            if self.headers.get("Transfer-Encoding"):
                raise ValueError("chunked body not supported")
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 1024:
                raise ValueError("invalid body length")
            if self.headers.get("Content-Type", "").split(";", 1)[0].strip() not in ("text/plain", "application/json"):
                raise ValueError("invalid body type")
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict) or set(data) != {"token", "tab", "sequence", "visible"}:
                raise ValueError("invalid lifecycle request")
            if not isinstance(data["token"], str) or not secrets.compare_digest(data["token"].encode("utf-8"), self.server.token.encode("ascii")):
                return None, 403
            if not isinstance(data["tab"], str) or not re.fullmatch(r"[A-Za-z0-9_-]{8,80}", data["tab"]):
                raise ValueError("invalid tab")
            if type(data["sequence"]) is not int or not 0 < data["sequence"] < 2**53 or type(data["visible"]) is not bool:
                raise ValueError("invalid sequence or visibility")
        except (ValueError, UnicodeError, OSError):
            return None, 400
        return data, None

    def stream_lease(self, data):
        lease = self.server.open_lease(data["tab"], data["sequence"], data["visible"])
        if lease is None:
            return self.reply(409)
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.end_headers()
        self.close_connection = True
        try:
            self.wfile.write(b": connected\n\n")
            self.wfile.flush()
            while not lease.wait(15):
                self.wfile.write(b": lease\n\n")
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            self.server.close_lease(data["tab"], lease, data["sequence"])

    def do_POST(self):
        if not self.local_request(post=True):
            return self.reply(403)
        if self.path not in ("/__lifecycle/heartbeat", "/__lifecycle/close", "/__lifecycle/lease"):
            return self.reply(404)
        data, error = self.lifecycle_data()
        if error:
            return self.reply(error)
        if self.path == "/__lifecycle/lease":
            return self.stream_lease(data)
        if self.path.endswith("/close"):
            self.server.close_tab(data["tab"], data["sequence"])
        elif not self.server.update_tab(data["tab"], data["sequence"], data["visible"], False):
            return self.reply(429)
        self.reply(204)


def run(root, open_browser=True, port=None, **timings):
    role, _ = package_files(root)
    port = PORTS[role] if port is None else port
    try:
        server = LocalServer(root, port, **timings)
    except OSError as error:
        raise RuntimeError(f"Cannot start on 127.0.0.1:{port}. Port may be busy; close the other launcher or program yourself. No process was stopped. ({error})") from error
    with server:
        print(f"DnD Civ {role}: {server.origin}/", flush=True)
        print("Close all site tabs to stop (normally ~5 seconds), or press Ctrl+C.", flush=True)
        if open_browser:
            try:
                if not webbrowser.open(server.origin + "/"):
                    print("Browser did not open. Open the address above within 30 seconds.", flush=True)
            except webbrowser.Error as error:
                print(f"Browser did not open: {error}. Open the address above within 30 seconds.", flush=True)
        try:
            while not server.should_exit():
                server.handle_request()
        except KeyboardInterrupt:
            pass
    print("Local server stopped.", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-browser", action="store_true", help="print the URL without opening a browser")
    parser.add_argument("--role", choices=PORTS, help="build and launch a role from the source project")
    args = parser.parse_args()
    try:
        root = Path(__file__).resolve().parent
        if args.role:
            runpy.run_path(str(root / "package.py"))["build"]()
            root = root.parent / args.role
        run(root, open_browser=not args.no_browser)
    except (OSError, ValueError, RuntimeError) as error:
        print(f"Launch failed: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
