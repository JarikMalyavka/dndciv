import hashlib
import http.client
import importlib.util
import json
import re
import shutil
import socket
import subprocess
import tempfile
import threading
import time
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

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
        (root / "scripts" / "bootstrap.ps1").write_text("# bootstrap", encoding="utf-8")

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
                self.assertEqual("# bootstrap", (folder / "bootstrap.ps1").read_text(encoding="utf-8"))
            self.assertFalse((output / "player" / "scripts" / "gm.js").exists())
            self.assertFalse((output / "gm" / "scripts" / "player.js").exists())

    def test_root_launchers_build_and_select_the_role(self):
        with tempfile.TemporaryDirectory(prefix="DnD Civ ") as temp:
            root = Path(temp)
            self.fixture_source(root)
            (root / "scripts" / "package.py").write_bytes((SCRIPTS / "package.py").read_bytes())
            for role in packager.ROLES:
                with self.subTest(role=role), patch.object(launcher, "__file__", str(root / "scripts" / "launcher.py")), patch.object(launcher, "run") as run, patch("sys.argv", ["launcher.py", "--role", role, "--no-browser"]):
                    self.assertEqual(0, launcher.main())
                    run.assert_called_once_with(root / role, open_browser=False)
                    self.assertEqual(role, launcher.package_files(root / role)[0])
                bat = (SCRIPTS.parent / f"{role}.bat").read_text(encoding="utf-8")
                self.assertEqual(f'@call "%~dp0scripts\\start.bat" --role {role}', bat.strip())

    def test_root_launch_reports_packaging_failure_without_starting_server(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.fixture_source(root)
            (root / "scripts" / "package.py").write_bytes((SCRIPTS / "package.py").read_bytes())
            (root / "player").mkdir()
            personal = root / "player" / "save.json"
            personal.write_text("keep", encoding="utf-8")
            with patch.object(launcher, "__file__", str(root / "scripts" / "launcher.py")), patch.object(launcher, "run") as run, patch("sys.argv", ["launcher.py", "--role", "player"]), patch("sys.stderr") as stderr:
                self.assertEqual(1, launcher.main())
                run.assert_not_called()
                self.assertIn("refusing nonempty folder", stderr.write.call_args_list[0].args[0])
            self.assertEqual("keep", personal.read_text(encoding="utf-8"))

    def test_standalone_launch_still_uses_its_own_folder(self):
        with patch.object(launcher, "run") as run, patch("sys.argv", ["launcher.py"]):
            self.assertEqual(0, launcher.main())
            run.assert_called_once_with(SCRIPTS, open_browser=True)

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


@unittest.skipUnless(shutil.which("powershell.exe"), "requires Windows PowerShell")
class BootstrapTests(unittest.TestCase):
    def test_download_verification_and_existing_folder_protection(self):
        for scenario in ("valid", "tampered", "existing"):
            with self.subTest(scenario=scenario), tempfile.TemporaryDirectory(prefix="DnD Civ ") as temp:
                root = Path(temp)
                archive = root / "fixture.zip"
                with zipfile.ZipFile(archive, "w") as fixture:
                    fixture.writestr("python.exe", "test runtime")
                digest = hashlib.sha256(archive.read_bytes()).hexdigest()
                script = (SCRIPTS / "bootstrap.ps1").read_text(encoding="utf-8")
                (root / "bootstrap.ps1").write_text(re.sub(r"[a-f0-9]{64}", digest, script), encoding="utf-8")
                (root / "test.ps1").write_text('''
param([string]$Bootstrap, [string]$Fixture)
function Invoke-WebRequest {
    param([switch]$UseBasicParsing, [string]$Uri, [string]$OutFile)
    Copy-Item -LiteralPath $Fixture -Destination $OutFile
}
& $Bootstrap
exit $LASTEXITCODE
''', encoding="utf-8")
                runtime = root / ".runtime"
                if scenario == "tampered":
                    archive.write_bytes(b"corrupted download")
                if scenario == "existing":
                    runtime.mkdir()
                    (runtime / "personal.txt").write_text("keep", encoding="utf-8")
                result = subprocess.run(["powershell.exe", "-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(root / "test.ps1"), str(root / "bootstrap.ps1"), str(archive)], capture_output=True, text=True, timeout=30)
                self.assertEqual(0 if scenario == "valid" else 1, result.returncode, result.stdout + result.stderr)
                self.assertEqual([], list(root.glob(".runtime-*")))
                if scenario == "valid":
                    self.assertEqual("test runtime", (runtime / "python.exe").read_text(encoding="utf-8"))
                elif scenario == "tampered":
                    self.assertFalse(runtime.exists())
                    self.assertIn("SHA-256", result.stdout)
                else:
                    self.assertEqual("keep", (runtime / "personal.txt").read_text(encoding="utf-8"))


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
