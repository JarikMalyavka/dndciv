#!/usr/bin/env python3
"""Build independent player/ and gm/ folders from the root sources."""
import json
import re
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parent.parent
SHARED = [
    "data/rules.json", "scripts/icons.js", "scripts/game.js", "scripts/boot.js", "scripts/appearance.js",
    "scripts/lifecycle.js", "styles/common.css", "styles/epochs.css", "styles/icon.svg",
    "styles/atlas.svg", "styles/world-mask.png",
]
ROLES = {
    "player": ("Хаб игрока.html", ["scripts/player.js", "scripts/profile.js", "scripts/saves.js", "styles/player.css", "biomes.png", "country_map.png"]),
    "gm": ("Справочник ГМа.html", ["scripts/gm.js", "styles/gm.css"]),
}


def page_copy(text):
    # Generated editions have no country catalogue or dependency on the other edition.
    text = re.sub(r'<a\b[^>]*\bhref=["\'](?:countries/[^"\']*|Хаб игрока\.html|Справочник ГМа\.html)["\'][^>]*>.*?</a>', "", text, flags=re.I | re.S)
    if 'src="scripts/lifecycle.js"' not in text:
        text = text.replace("</head>", '  <script src="scripts/lifecycle.js" defer></script>\n</head>')
    return text


def safe_name(name):
    return isinstance(name, str) and bool(name) and "\\" not in name and not PurePosixPath(name).is_absolute() and all(part not in ("", ".", "..") for part in name.split("/"))


def source_bytes(source, name):
    if not safe_name(name):
        raise ValueError("invalid source name: " + name)
    path = source / name
    try:
        path.resolve(strict=True).relative_to(source)
    except (OSError, ValueError):
        raise ValueError("source is outside root: " + str(path)) from None
    relative = Path()
    for part in PurePosixPath(name).parts:
        relative /= part
        if (source / relative).is_symlink():
            raise ValueError("source symlink is not supported: " + str(source / relative))
    if not path.is_file():
        raise ValueError("source file is missing: " + str(path))
    return path.read_bytes()


def build(source=ROOT, output=ROOT):
    source, output = Path(source).resolve(), Path(output).resolve()
    plans = []
    for role, (entry, assets) in ROLES.items():
        files = {"index.html": page_copy(source_bytes(source, entry).decode("utf-8")).encode("utf-8")}
        for asset in SHARED + assets:
            files[asset] = source_bytes(source, asset)
        files["launcher.py"] = source_bytes(source, "scripts/launcher.py")
        files["start.bat"] = source_bytes(source, "scripts/start.bat")
        files["bootstrap.ps1"] = source_bytes(source, "scripts/bootstrap.ps1")
        destination = output / role
        old_files = set()
        if destination.is_symlink():
            raise ValueError("refusing output symlink: " + str(destination))
        manifest_path = destination / ".package.json"
        if manifest_path.exists():
            if manifest_path.is_symlink():
                raise ValueError("refusing manifest symlink")
            previous = json.loads(manifest_path.read_text(encoding="utf-8"))
            if previous.get("role") != role or not isinstance(previous.get("files"), list) or not all(safe_name(name) for name in previous["files"]):
                raise ValueError("invalid previous package manifest: " + str(manifest_path))
            old_files = set(previous["files"])
        elif destination.exists() and any(destination.iterdir()):
            raise ValueError("refusing nonempty folder without generated manifest: " + str(destination))
        for name in set(files) | old_files:
            target = destination / name
            for part in (target, *target.parents):
                if part == destination:
                    break
                if part.is_symlink():
                    raise ValueError("refusing output symlink: " + str(part))
            if target.exists() and (name not in old_files or not target.is_file()):
                raise ValueError("refusing to overwrite unowned path: " + str(target))
        plans.append((role, destination, files, old_files))
    for role, destination, files, old_files in plans:
        destination.mkdir(parents=True, exist_ok=True)
        for name, data in files.items():
            target = destination / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        for name in old_files - set(files):
            (destination / name).unlink(missing_ok=True)
        (destination / ".package.json").write_text(json.dumps({"role": role, "files": sorted(files)}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"Built {destination} ({len(files)} files)")


if __name__ == "__main__":
    try:
        build()
    except (OSError, ValueError) as error:
        raise SystemExit(f"Packaging failed: {error}")
