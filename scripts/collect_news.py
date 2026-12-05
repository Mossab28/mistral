#!/usr/bin/env python3
"""Build the reproducible official portion of the NVDA event corpus.

EDGAR's acceptanceDateTime is an actual public timestamp.  The NVIDIA archive
only publishes a calendar date, therefore those rows deliberately use 00:00Z
and verified=false: consumers must not mistake a date for an intraday signal.
"""
from __future__ import annotations

import csv
import json
import re
import urllib.request
from datetime import date
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "news.csv"
UA = "Mozilla/5.0 (compatible; NVDA-event-research/1.0)"
START, END = "2026-09-11", "2026-12-04"
HEADERS = ["id", "symbol", "published_at", "available_at", "title", "text", "category", "importance", "source", "verified"]

# Curated material events.  Filing times are EDGAR acceptance times; timestamped
# news URLs are retained as published-source evidence.  An ID-like timestamp in
# a Yahoo URL is a publication timestamp but is not treated as primary proof.
CURATED = [
    {"id":"nvda-leadership-20261112", "symbol":"NVDA", "published_at":"2026-11-12T13:52:41Z", "available_at":"2026-11-12T13:52:41Z", "title":"Jensen Huang resigns; Colette Kress becomes interim CEO", "text":"NVIDIA disclosed Huang's immediate resignation as president, CEO and director; CFO Colette Kress was appointed interim CEO.", "category":"leadership", "importance":"3", "source":"https://www.sec.gov/Archives/edgar/data/1045810/000104581026000082/nvda-20261111.htm", "verified":"true"},
    {"id":"nvda-earnings-20261117", "symbol":"NVDA", "published_at":"2026-11-17T21:20:51Z", "available_at":"2026-11-17T21:20:51Z", "title":"NVIDIA reports Q3 fiscal 2027 results and outlook", "text":"NVIDIA reported Q3 FY27 revenue of $115.8 billion and issued its quarterly financial-results release.", "category":"earnings", "importance":"3", "source":"https://www.sec.gov/Archives/edgar/data/1045810/000104581026000088/nvda-20261117.htm", "verified":"true"},
    {"id":"nvda-return-20261123", "symbol":"NVDA", "published_at":"2026-11-23T13:57:54Z", "available_at":"2026-11-23T13:57:54Z", "title":"Jensen Huang reinstated as NVIDIA CEO", "text":"NVIDIA announced Huang's immediate reinstatement as president, CEO and board member; Kress resumed her CFO role.", "category":"leadership", "importance":"3", "source":"https://www.sec.gov/Archives/edgar/data/1045810/000104581026000090/nvda-20261122.htm", "verified":"true"},
    {"id":"nvda-semafor-20261204", "symbol":"NVDA", "published_at":"2026-12-04T14:34:30Z", "available_at":"2026-12-04T14:34:30Z", "title":"Report says NVIDIA expected to delay its 10-Q", "text":"A Semafor report said NVIDIA was expected to miss its Form 10-Q deadline; the company later filed an NT 10-Q.", "category":"filing", "importance":"3", "source":"https://finance.yahoo.com/news/nvidia-expected-delay-10-q-143430230.html", "verified":"false"},
    {"id":"nvda-nt10q-20261204", "symbol":"NVDA", "published_at":"2026-12-04T21:45:13Z", "available_at":"2026-12-04T21:45:13Z", "title":"NVIDIA files NT 10-Q notice of late filing", "text":"NVIDIA filed an NT 10-Q, formally notifying the SEC that its quarterly report would be late.", "category":"filing", "importance":"3", "source":"https://www.sec.gov/Archives/edgar/data/1045810/000104581026000095/q3fy27nt10-q.htm", "verified":"true"},
    {"id":"nvda-sector-20261105-1639", "symbol":"NVDA", "published_at":"2026-11-05T16:39:27Z", "available_at":"2026-11-05T16:39:27Z", "title":"AI selloff deepens across chip stocks", "text":"A market report described a broad AI and semiconductor selloff, with NVIDIA down about 6% in morning trading.", "category":"sector", "importance":"2", "source":"https://finance.yahoo.com/markets/stocks/articles/ai-selloff-getting-worse-nvidia-163927045.html", "verified":"false"},
    {"id":"nvda-sector-20261105-1821", "symbol":"NVDA", "published_at":"2026-11-05T18:21:01Z", "available_at":"2026-11-05T18:21:01Z", "title":"Semiconductor-sector update reports sharp afternoon losses", "text":"The update reported NVIDIA lower alongside a broad technology and semiconductor selloff.", "category":"sector", "importance":"2", "source":"https://ca.finance.yahoo.com/news/sector-tech-stocks-tumble-thursday-182101545.html", "verified":"false"},
    {"id":"nvda-sector-20261105-2048", "symbol":"NVDA", "published_at":"2026-11-05T20:48:17Z", "available_at":"2026-11-05T20:48:17Z", "title":"Report attributes tech selloff to AI data-center demand concerns", "text":"A market report said NVIDIA and the semiconductor sector were falling amid concern that the AI buildout could slow.", "category":"sector", "importance":"2", "source":"https://finance.yahoo.com/markets/stocks/articles/tech-stocks-suffering-biggest-selloff-204817833.html", "verified":"false"},
    {"id":"nvda-sec-probe-20261120", "symbol":"NVDA", "published_at":"2026-11-20T19:16:00Z", "available_at":"2026-11-20T19:16:00Z", "title":"Reuters reports SEC accounting focus", "text":"Reuters reported that the SEC was probing NVIDIA's accounting practices, citing people briefed on the matter. The Reuters republish timestamp is 14:16 ET, before the late-session acceleration.", "category":"regulatory", "importance":"3", "source":"https://www.investing.com/news/economy-news/exclusiveus-secs-nvidias-probe-is-examining-potential-accounting-issues-sources-say-5042460", "verified":"true"},
    {"id":"nvda-sector-20261120-1445", "symbol":"NVDA", "published_at":"2026-11-20T14:45:00Z", "available_at":"2026-11-20T14:45:00Z", "title":"Yahoo Finance flags worsening post-earnings NVIDIA slide", "text":"A Yahoo Finance live-market update said NVIDIA was down more than 10% since its November 17 earnings report as the AI trade weakened.", "category":"sector", "importance":"2", "source":"https://finance.yahoo.com/markets/live/stock-market-today-friday-november-19-dow-sp-500-nasdaq-anthropic-nvidia-141644188.html", "verified":"true"},
    {"id":"nvda-sector-20261120-1710", "symbol":"NVDA", "published_at":"2026-11-20T17:10:00Z", "available_at":"2026-11-20T17:10:00Z", "title":"Yahoo Finance reports accelerating chip-stock losses", "text":"A Yahoo Finance live-market update reported NVIDIA down 7% and broad double-digit losses among semiconductor peers.", "category":"sector", "importance":"2", "source":"https://finance.yahoo.com/markets/live/stock-market-today-friday-november-19-dow-sp-500-nasdaq-anthropic-nvidia-141644188.html", "verified":"true"},
    {"id":"nvda-senate-20261203", "symbol":"NVDA", "published_at":"2026-12-03T15:00:00Z", "available_at":"2026-12-03T15:00:00Z", "title":"Jensen Huang testifies before Senate Banking Committee", "text":"NVIDIA CEO Jensen Huang testified publicly on U.S. export controls and the company's compliance practices.", "category":"regulatory", "importance":"2", "source":"https://www.cbsnews.com/live-updates/jensen-huang-nvidia-testimony-senate-banking-china-ai-chips/", "verified":"true"},
]


def get(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as response:
        return response.read().decode("utf-8", "replace")


def strip_html(value: str) -> str:
    return re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", " ", value))).strip()


def sec_rows() -> list[dict[str, str]]:
    data = json.loads(get("https://data.sec.gov/submissions/CIK0001045810.json"))["filings"]["recent"]
    rows = []
    for i, filing_date in enumerate(data["filingDate"]):
        if not START <= filing_date <= END:
            continue
        form = data["form"][i]
        accession = data["accessionNumber"][i]
        accepted = data["acceptanceDateTime"][i].replace(".000", "")
        document = data["primaryDocument"][i]
        url = "https://www.sec.gov/Archives/edgar/data/1045810/{}/{}".format(accession.replace("-", ""), document)
        category = "filing"
        importance = "1"
        if form == "8-K":
            category, importance = "regulatory", "3"
        elif form == "NT 10-Q":
            category, importance = "filing", "3"
        elif form.startswith("4"):
            importance = "0"
        rows.append({
            "id": "sec-" + accession.replace("-", "").lower(), "symbol": "NVDA",
            "published_at": accepted, "available_at": accepted,
            "title": "NVIDIA filed Form " + form,
            "text": "NVIDIA filing accepted by EDGAR: Form {} (filed {}).".format(form, filing_date),
            "category": category, "importance": importance, "source": url, "verified": "true",
        })
    return rows


def newsroom_rows() -> list[dict[str, str]]:
    # Ten archive cards/page; this range spans the first 55 pages in Dec. 2026.
    rows, seen = [], set()
    for page in range(1, 65):
        html = get("https://nvidianews.nvidia.com/news?page={}".format(page))
        cards = re.findall(r"<article class=\"index-item.*?</article>", html, re.S)
        if not cards:
            continue
        for card in cards:
            match = re.search(r"index-item-text-info-date\">([A-Za-z]+ \d{2}, 2026)</span>", card)
            link = re.search(r"<a href=\"([^\"]+)\"[^>]*>\s*(?:<[^>]+>)*([^<]+)", card, re.S)
            if not match or not link:
                continue
            published_date = date.fromisoformat(__import__("datetime").datetime.strptime(match.group(1), "%B %d, %Y").date().isoformat()).isoformat()
            if not START <= published_date <= END:
                continue
            url, title = link.group(1), strip_html(link.group(2))
            if url.startswith("/"):
                url = "https://nvidianews.nvidia.com" + url
            if not title or url in seen:
                continue
            seen.add(url)
            low = title.lower()
            category = "product" if any(x in low for x in ("ai", "platform", "robot", "compute", "gpu", "gtc", "network")) else "other"
            rows.append({
                "id": "nvidia-news-" + published_date.replace("-", "") + "-" + str(len(rows) + 1), "symbol": "NVDA",
                "published_at": published_date + "T00:00:00Z", "available_at": published_date + "T00:00:00Z",
                "title": title, "text": "NVIDIA Newsroom published this announcement or blog post on {}.".format(published_date),
                "category": category, "importance": "0", "source": url, "verified": "false",
            })
        # Archive is reverse chronological; stop after a full older page.
        if cards and all(re.search(r"September (0[1-9]|10), 2026", c) for c in cards):
            break
    return rows


def main() -> None:
    manual = []
    if OUT.exists():
        with OUT.open(newline="", encoding="utf-8") as f:
            manual = list(csv.DictReader(f))
    generated = sec_rows() + newsroom_rows() + CURATED
    by_id = {row["id"]: row for row in manual}
    by_id.update({row["id"]: row for row in generated})
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=HEADERS)
        writer.writeheader()
        writer.writerows(sorted(by_id.values(), key=lambda r: (r["available_at"], r["id"])))


if __name__ == "__main__":
    main()
