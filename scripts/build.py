#!/usr/bin/env python3
import argparse
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OWNER = "SawaMEN"
EXCLUDED = {OWNER.lower(), f"{OWNER.lower()}.github.io", ".github"}
CHANGELOG = re.compile(r"^(changelog|change[-_]log|changes|release[-_ ]?notes|history)(\.[a-z]+)?$", re.I)


def github(resource, *, missing=None):
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "SawaMEN-GitHub-Pages",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    token = os.environ.get("CATALOG_GITHUB_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(f"https://api.github.com/{resource}", headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        if error.code == 404 and missing is not None:
            return missing
        raise RuntimeError(f"GitHub API {error.code} for {resource}") from error


def is_public_project(repo):
    return (
        repo["owner"]["login"].casefold() == OWNER.casefold()
        and not repo["private"]
        and repo.get("visibility") == "public"
        and repo["name"].casefold() not in EXCLUDED
    )


def release_record(release):
    notes = (release.get("body") or "").replace("\r\n", "\n").strip()
    if len(notes) > 4000:
        notes = notes[:4000].rsplit("\n", 1)[0].strip() or notes[:4000]
        notes += "\n\n…"

    return {
        "tag": release["tag_name"],
        "title": release["name"] or release["tag_name"],
        "date": release["published_at"],
        "url": release["html_url"],
        "preview": release["prerelease"],
        "notes": notes,
        "assets": [
            {"name": file["name"], "url": file["browser_download_url"], "bytes": file["size"]}
            for file in release["assets"]
            if file["state"] == "uploaded"
        ],
    }


def project_record(repo, releases, entries):
    version_records = [
        release_record(release)
        for release in releases
        if not release["draft"] and release["published_at"]
    ]
    version_records.sort(key=lambda release: release["date"], reverse=True)

    return {
        "name": repo["name"],
        "description": repo["description"] or "",
        "url": repo["html_url"],
        "branch": repo["default_branch"],
        "language": repo["language"] or "",
        "pushed": repo["pushed_at"] or "",
        "fork": repo["fork"],
        "archived": repo["archived"],
        "hasIssues": repo["has_issues"],
        "changelog": next(
            (entry["html_url"] for entry in entries if entry["type"] == "file" and CHANGELOG.match(entry["name"])),
            None,
        ),
        "releases": version_records,
    }


def fetch_project(repo):
    resource = f"repos/{OWNER}/{urllib.parse.quote(repo['name'], safe='')}"
    releases = github(f"{resource}/releases?per_page=5")
    entries = github(f"{resource}/contents", missing=[])
    return project_record(repo, releases, entries)


def refresh_catalog():
    repos = []
    page_number = 1
    while True:
        page = github(f"users/{OWNER}/repos?type=owner&per_page=100&page={page_number}")
        repos.extend(repo for repo in page if is_public_project(repo))
        if len(page) < 100:
            break
        page_number += 1

    if not repos:
        raise RuntimeError("GitHub returned an empty public catalog")

    with ThreadPoolExecutor(max_workers=5) as workers:
        projects = list(workers.map(fetch_project, repos))

    return {"updatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"), "projects": projects}


def build_page(catalog, output_directory):
    descriptions = json.loads((ROOT / "catalog/descriptions.json").read_text(encoding="utf-8"))
    for project in catalog["projects"]:
        project["editorial"] = descriptions.get(project["name"], {})

    site = ROOT / "site"
    template = (site / "index.html").read_text(encoding="utf-8")
    styles = (site / "styles.css").read_text(encoding="utf-8")
    application = (site / "app.js").read_text(encoding="utf-8")
    # Keep release notes inert even if the Markdown includes HTML or closing script tags.
    data = json.dumps(catalog, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    page = (
        template.replace("<style data-styles></style>", f"<style>\n{styles}</style>")
        .replace("<script data-app></script>", f"<script>\n{application}</script>")
        .replace('<script type="application/json" id="catalog"></script>', f'<script type="application/json" id="catalog">{data}</script>')
    )
    output_directory.mkdir(parents=True, exist_ok=True)
    (output_directory / "index.html").write_text(page, encoding="utf-8")
    print(f"Built {len(catalog['projects'])} public projects in {output_directory / 'index.html'}")


def main():
    parser = argparse.ArgumentParser(description="Build the SawaMEN GitHub Pages site")
    parser.add_argument("--refresh", action="store_true", help="Fetch the current public catalog from GitHub")
    parser.add_argument("--output", type=Path, default=ROOT / "_site")
    args = parser.parse_args()
    snapshot = ROOT / "catalog/snapshot.json"
    catalog = refresh_catalog() if args.refresh else json.loads(snapshot.read_text(encoding="utf-8"))
    build_page(catalog, args.output)


if __name__ == "__main__":
    main()
