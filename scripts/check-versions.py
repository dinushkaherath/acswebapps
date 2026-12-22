#!/usr/bin/env python3
"""Verify version strings agree across registry, service workers and pages.

Single source of truth per app is the VERSION/CACHE string in apps/<id>/sw.js.
The same string must appear as:
  - data-version on the #acswebapps-updater script in apps/<id>/index.html
    (skipped for the two apps whose index.html is too large to edit inline;
    their worker injects the updater UI with the version instead), and
  - version: in the app's assets/apps.js registry entry.
Home: sw.js VERSION == data-version in index.html.

Run from the repo root:  python3 scripts/check-versions.py
Exit code 1 with a list of mismatches, 0 when everything agrees.
When bumping an app: increment the trailing number in sw.js, index.html
data-version, and the registry version together.
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Apps whose index.html carries no inline updater (worker injects it).
INJECTED = {"bible-connections", "show-songs"}
# Registry id -> folder, where they differ.
FOLDER = {"big-text": "show-songs", "verses": "show-words", "tunes": "tune"}


def read(path):
    with open(os.path.join(ROOT, path), encoding="utf-8", errors="ignore") as f:
        return f.read()


def sw_version(path):
    m = re.search(r'(?:VERSION|CACHE)\s*=\s*["\']([A-Za-z0-9:._-]*-v\d+)["\']', read(path))
    return m.group(1) if m else None


def main():
    problems = []
    home_sw = sw_version("sw.js")
    m = re.search(r'data-version="([^"]+)"', read("index.html"))
    if not m or m.group(1) != home_sw:
        problems.append(f"home: sw.js {home_sw} != index.html {m.group(1) if m else None}")

    registry = {}
    for rid, ver in re.findall(r'id:\s*"([^"]+)",\s*\n\s*version:\s*"([^"]+)"', read("assets/apps.js")):
        registry[FOLDER.get(rid, rid)] = ver

    apps_dir = os.path.join(ROOT, "apps")
    for app in sorted(os.listdir(apps_dir)):
        sw = os.path.join(apps_dir, app, "sw.js")
        if not os.path.isfile(sw):
            continue  # redirect stubs (open-dict, timer) have no version
        version = sw_version(os.path.join("apps", app, "sw.js"))
        if app not in INJECTED:
            m = re.search(r'id="acswebapps-updater" data-version="([^"]+)"',
                          read(os.path.join("apps", app, "index.html")))
            if not m or m.group(1) != version:
                problems.append(f"{app}: sw.js {version} != index.html {m.group(1) if m else None}")
        if app in registry and registry[app] != version:
            problems.append(f"{app}: sw.js {version} != registry {registry[app]}")
        print(f"{app}: {version}")

    if problems:
        print("\nMISMATCHES:")
        for p in problems:
            print(" -", p)
        return 1
    print("\nAll versions agree.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
