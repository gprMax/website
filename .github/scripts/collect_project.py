#!/usr/bin/env python3
"""
Refresh _data/project.yml: what the home page quotes about the project
itself (the latest release, and the GitHub star count).

Both come from public endpoints, so no secret is needed; GITHUB_TOKEN
is used for the GitHub call when present only because unauthenticated
requests from shared runners are rate-limited.

Deliberately forgiving, unlike collect_traffic.py: a source that cannot be
reached keeps its previous value and the run still succeeds. A stale star
count is harmless; failing the job would also stop the traffic commit,
and traffic data is lost for good after 14 days.
"""

import datetime as dt
import json
import os
import re
import sys
import urllib.request

REPO = os.environ.get("PROJECT_REPO", "gprMax/gprMax")
PACKAGE = os.environ.get("PROJECT_PACKAGE", "gprMax")
PATH = "_data/project.yml"

HEADER = """\
# What the home page quotes about the project. Written daily by
# .github/scripts/collect_project.py (the stats workflow) -- edit that,
# not this. A source that could not be reached keeps its last value.
#   version  latest release on PyPI
#   stars    GitHub stars on {repo}
"""


def get(url, token=None):
    headers = {"User-Agent": "gprMax-website-stats", "Accept": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def read_existing():
    data = {}
    if os.path.exists(PATH):
        with open(PATH) as fh:
            for line in fh:
                m = re.match(r'^(\w+):\s*"?([^"#\n]*?)"?\s*$', line)
                if m:
                    data[m.group(1)] = m.group(2)
    return data


def main():
    old = read_existing()
    new = dict(old)

    sources = {
        "stars": lambda: int(get(f"https://api.github.com/repos/{REPO}",
                                 os.environ.get("GITHUB_TOKEN"))["stargazers_count"]),
        "version": lambda: str(get(f"https://pypi.org/pypi/{PACKAGE}/json")["info"]["version"]),
    }
    for key, fetch in sources.items():
        try:
            value = fetch()
        except Exception as e:                       # network, rate limit, schema
            print(f"{key}: kept {old.get(key, 'nothing')} ({type(e).__name__}: {e})", file=sys.stderr)
            continue
        if key != "version" and value <= 0:
            print(f"{key}: ignored implausible value {value}", file=sys.stderr)
            continue
        new[key] = str(value)

    changed = any(new.get(k) != old.get(k) for k in sources)
    if not changed and os.path.exists(PATH):
        print(f"{PATH}: no change")
        return
    new["updated"] = dt.datetime.now(dt.timezone.utc).date().isoformat()

    with open(PATH, "w") as fh:
        fh.write(HEADER.format(repo=REPO))
        fh.write(f'updated: "{new["updated"]}"\n')
        if "version" in new:
            fh.write(f'version: "{new["version"]}"\n')
        if "stars" in new:
            fh.write(f'stars: {new["stars"]}\n')
    print(f"{PATH}: " + ", ".join(f"{k}={new[k]}" for k in sources if k in new))


if __name__ == "__main__":
    main()
