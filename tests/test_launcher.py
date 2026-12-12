import http.client
import importlib.util
import json
import socket
import tempfile
import threading
import time
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"


def load(name):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


launcher = load("launcher")
packager = load("package")


class PackageTests(unittest.TestCase):
    def fixture_source(self, root):
        for name in packager.SHARED:
            path = root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(name, encoding="utf-8")
        for role, (entry, assets) in packager.ROLES.items():
            (root / entry).write_text(
                '<head></head><a href="countries/index.html">countries</a><a href="Хаб игрока.html">player</a><a href="Справочник ГМа.html">gm</a>',
                encoding="utf-8",
            )
            for name in assets:
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(f"{role}/{name}", encoding="utf-8")
        (root / "scripts" / "launcher.py").write_text("# launcher", encoding="utf-8")
        (root / "scripts" / "start.bat").write_text("@echo off", encoding="utf-8")

    def test_builds_independent_role_folders_and_injects_lifecycle(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / "source"
            output = Path(temp) / "output"
            root.mkdir()
            self.fixture_source(root)
            packager.build(root, output)
            for role in packager.ROLES:
                folder = output / role
                manifest = json.loads((folder / ".package.json").read_text(encoding="utf-8"))
                html = (folder / "index.html").read_text(encoding="utf-8")
                self.assertEqual(role, manifest["role"])
                self.assertIn('src="scripts/lifecycle.js"', html)
                self.assertNotIn("countries/", html)
                self.assertNotIn("Хаб игрока.html", html)
                self.assertNotIn("Справочник ГМа.html", html)
                self.assertTrue((folder / "launcher.py").is_file())
                self.assertTrue((folder / "start.bat").is_file())
            self.assertFalse((output / "player" / "scripts" / "gm.js").exists())
            self.assertFalse((output / "gm" / "scripts" / "player.js").exists())

    def test_refuses_unowned_output_and_symlinked_source(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / "source"
            output = Path(temp) / "output"
            root.mkdir()
            self.fixture_source(root)
            (output / "player").mkdir(parents=True)
            (output / "player" / "personal-file.txt").write_text("keep", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "nonempty folder"):
                packager.build(root, output)
            (output / "player" / "personal-file.txt").unlink()
            (output / "player").rmdir()
            target = root / "outside.js"
            target.write_text("outside", encoding="utf-8")
            (root / "scripts" / "game.js").unlink()
            (root / "scripts" / "game.js").symlink_to(target)
            with self.assertRaisesRegex(ValueError, "symlink"):
                packager.build(root, output)


class LauncherTests(unittest.TestCase):
    def package(self, root, role="player"):
        (root / "scripts").mkdir()
        (root / "index.html").write_text("<h1>ok</h1>", encoding="utf-8")
        (root / "scripts" / "app.js").write_text("ok", encoding="utf-8")
        (root / ".package.json").write_text(json.dumps({"role": role, "files": ["index.html", "scripts/app.js"]}), encoding="utf-8")

    def server(self, root, **timings):
        server = launcher.LocalServer(root, 0, **timings)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.shutdown)
        self.addCleanup(server.server_close)
        self.addCleanup(thread.join, 1)
        return server

    def request(self, server, method, path, body=None, headers=None):
        connection = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=2)
        connection.request(method, path, body=body, headers=headers or {})
        response = connection.getresponse()
        status, data = response.status, response.read()
        connection.close()
        return status, data

    def test_http_validation_and_allowlisted_files(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.package(root)
            server = self.server(root)
            status, body = self.request(server, "GET", "/__lifecycle/config")
            self.assertEqual(200, status)
            token = json.loads(body)["token"]
            self.assertEqual(200, self.request(server, "GET", "/scripts/app.js")[0])
            self.assertEqual(404, self.request(server, "GET", "/.package.json")[0])
            self.assertEqual(404, self.request(server, "GET", "/%2e%2e/launcher.py")[0])
            self.assertEqual(403, self.request(server, "GET", "/", headers={"Host": "localhost:1"})[0])
            payload = json.dumps({"token": token, "tab": "abcdefgh", "sequence": 1, "visible": True})
            post_headers = {"Origin": server.origin, "Content-Type": "text/plain"}
            self.assertEqual(204, self.request(server, "POST", "/__lifecycle/heartbeat", payload, post_headers)[0])
            self.assertEqual(403, self.request(server, "POST", "/__lifecycle/close", payload, {"Origin": "https://attacker.invalid", "Content-Type": "text/plain"})[0])
            bad = json.dumps({"token": "wrong", "tab": "abcdefgh", "sequence": 2, "visible": True})
            self.assertEqual(403, self.request(server, "POST", "/__lifecycle/heartbeat", bad, post_headers)[0])

    def test_state_handles_reload_multiple_tabs_and_startup_timeout(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.package(root)
            server = launcher.LocalServer(root, 0, startup=0.01, grace=0, active=0.01)
            self.assertFalse(server.should_exit())
            time.sleep(0.02)
            self.assertTrue(server.should_exit())
            self.assertTrue(server.update_tab("abcdefgh", 1, True, False))
            self.assertTrue(server.update_tab("ijklmnop", 1, True, False))
            self.assertTrue(server.close_tab("abcdefgh", 2))
            self.assertTrue(server.update_tab("abcdefgh", 1, True, False))  # stale pagehide/heartbeat cannot revive a tab
            self.assertFalse(server.should_exit())  # second tab keeps the server alive
            self.assertTrue(server.close_tab("ijklmnop", 2))
            self.assertTrue(server.should_exit())
            server.server_close()

    def test_disconnect_after_visibility_change_and_lease_race(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.package(root)
            server = launcher.LocalServer(root, 0, grace=0)
            self.addCleanup(server.server_close)
            server.update_tab("abcdefgh", 2, False, False)
            lease = server.open_lease("abcdefgh", 1, True)
            self.assertIsNotNone(lease)  # visibility can arrive before the lease request
            server.update_tab("abcdefgh", 3, True, False)
            server.close_lease("abcdefgh", lease, 1)
            self.assertTrue(server.should_exit())  # lost pagehide must not leave a 120-second ghost
            self.assertIsNone(server.open_lease("abcdefgh", 1, True))

    def test_stream_leases_and_busy_ports(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.package(root)
            first = launcher.LocalServer(root, 0, grace=0)
            self.addCleanup(first.server_close)
            lease = first.open_lease("abcdefgh", 1, True)
            self.assertIsNotNone(lease)
            self.assertFalse(first.should_exit())
            first.close_tab("abcdefgh", 2)
            self.assertTrue(lease.is_set())
            self.assertTrue(first.should_exit())
            with socket.socket() as reserved:
                reserved.bind(("127.0.0.1", 0))
                with self.assertRaises(OSError):
                    launcher.LocalServer(root, reserved.getsockname()[1])


if __name__ == "__main__":
    unittest.main()
