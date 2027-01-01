"""Optional read-only preflight. Pass the jorpago2 directory printed by --firma-uv."""

from argparse import ArgumentParser
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.robotparser import RobotFileParser
from xml.etree import ElementTree

ORIGIN = "https://www.uv.es"
SITE = ORIGIN + "/jorpago2/"
AGENTS = ("Googlebot", "Bingbot", "OAI-SearchBot", "PerplexityBot")


def destinations(root):
    sitemap = ElementTree.parse(root / "sitemap.xml")
    pages = [el.text for el in sitemap.findall(".//{*}loc")]
    feeds = [SITE + file.relative_to(root).as_posix() for file in root.rglob("feed.xml")]
    if not pages or len(feeds) != 3 or any(not page.startswith(SITE) for page in pages):
        raise SystemExit("Pass the jorpago2 directory of a Firma UV rehearsal.")
    return [*pages, *feeds, SITE + "sitemap.xml"]


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    urls = destinations(parser.parse_args().root)
    # This file only applies to the host root. Do not fetch any draft pages
    # or simulate requests from crawlers. A permitted path is not a ranking.
    url = ORIGIN + "/robots.txt"
    with urlopen(Request(url, headers={"User-Agent": "Firma-Preflight/1.0"}), timeout=15) as response:
        rules = response.read().decode("utf-8-sig")
    if "user-agent:" not in rules.lower():
        raise SystemExit("Unexpected response from " + url)
    robots = RobotFileParser(url)
    robots.parse(rules.splitlines())
    failed = False
    for agent in AGENTS:
        blocked = [address for address in urls if not robots.can_fetch(agent, address)]
        print(agent, len(urls) - len(blocked), "of", len(urls), "paths allowed")
        for address in blocked:
            failed = True
            print("  Blocked", address)
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
