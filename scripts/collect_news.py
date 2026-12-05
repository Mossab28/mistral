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
from datetime import date, datetime, timezone
from html import unescape
from pathlib import Path
from zoneinfo import ZoneInfo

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
    {"id":"nvda-semafor-20261204", "symbol":"NVDA", "published_at":"2026-12-04T14:34:30Z", "available_at":"2026-12-04T14:20:00Z", "title":"Report says NVIDIA expected to delay its 10-Q", "text":"Reuters, citing Semafor, reported before the U.S. open that NVIDIA was expected to miss its Form 10-Q deadline; the company later filed an NT 10-Q. The Yahoo repost appeared at 14:34:30Z.", "category":"filing", "importance":"3", "source":"https://zlio.com/story/100433-nvidia-likely-to-delay-quarterly-financial-report-shares-fall.html", "verified":"false"},
    {"id":"nvda-nt10q-20261204", "symbol":"NVDA", "published_at":"2026-12-04T21:45:13Z", "available_at":"2026-12-04T21:45:13Z", "title":"NVIDIA files NT 10-Q notice of late filing", "text":"NVIDIA filed an NT 10-Q, formally notifying the SEC that its quarterly report would be late.", "category":"filing", "importance":"3", "source":"https://www.sec.gov/Archives/edgar/data/1045810/000104581026000095/q3fy27nt10-q.htm", "verified":"true"},
    {"id":"nvda-sector-20261105-1639", "symbol":"NVDA", "published_at":"2026-11-05T16:39:27Z", "available_at":"2026-11-05T16:39:27Z", "title":"AI selloff deepens across chip stocks", "text":"A market report described a broad AI and semiconductor selloff, with NVIDIA down about 6% in morning trading.", "category":"sector", "importance":"2", "source":"https://finance.yahoo.com/markets/stocks/articles/ai-selloff-getting-worse-nvidia-163927045.html", "verified":"false"},
    {"id":"nvda-sector-20261105-1821", "symbol":"NVDA", "published_at":"2026-11-05T18:21:01Z", "available_at":"2026-11-05T18:21:01Z", "title":"Semiconductor-sector update reports sharp afternoon losses", "text":"The update reported NVIDIA lower alongside a broad technology and semiconductor selloff.", "category":"sector", "importance":"2", "source":"https://ca.finance.yahoo.com/news/sector-tech-stocks-tumble-thursday-182101545.html", "verified":"false"},
    {"id":"nvda-sector-20261105-2048", "symbol":"NVDA", "published_at":"2026-11-05T20:48:17Z", "available_at":"2026-11-05T20:48:17Z", "title":"Report attributes tech selloff to AI data-center demand concerns", "text":"A market report said NVIDIA and the semiconductor sector were falling amid concern that the AI buildout could slow.", "category":"sector", "importance":"2", "source":"https://finance.yahoo.com/markets/stocks/articles/tech-stocks-suffering-biggest-selloff-204817833.html", "verified":"false"},
    {"id":"nvda-sec-probe-20261120", "symbol":"NVDA", "published_at":"2026-11-20T19:16:00Z", "available_at":"2026-11-20T19:16:00Z", "title":"Reuters reports SEC accounting focus", "text":"Reuters reported that the SEC was probing NVIDIA's accounting practices, citing people briefed on the matter. The Reuters republish timestamp is 14:16 ET, before the late-session acceleration.", "category":"regulatory", "importance":"3", "source":"https://www.investing.com/news/economy-news/exclusiveus-secs-nvidias-probe-is-examining-potential-accounting-issues-sources-say-5042460", "verified":"true"},
    {"id":"nvda-sector-20261120-1445", "symbol":"NVDA", "published_at":"2026-11-20T14:45:00Z", "available_at":"2026-11-20T14:45:00Z", "title":"Yahoo Finance flags worsening post-earnings NVIDIA slide", "text":"A Yahoo Finance live-market update said NVIDIA was down more than 10% since its November 17 earnings report as the AI trade weakened.", "category":"sector", "importance":"2", "source":"https://finance.yahoo.com/markets/live/stock-market-today-friday-november-19-dow-sp-500-nasdaq-anthropic-nvidia-141644188.html", "verified":"true"},
    {"id":"nvda-sector-20261120-1710", "symbol":"NVDA", "published_at":"2026-11-20T17:10:00Z", "available_at":"2026-11-20T17:10:00Z", "title":"Yahoo Finance reports accelerating chip-stock losses", "text":"A Yahoo Finance live-market update reported NVIDIA down 7% and broad double-digit losses among semiconductor peers.", "category":"sector", "importance":"2", "source":"https://finance.yahoo.com/markets/live/stock-market-today-friday-november-19-dow-sp-500-nasdaq-anthropic-nvidia-141644188.html", "verified":"true"},
    {"id":"nvda-senate-20261203", "symbol":"NVDA", "published_at":"2026-12-03T15:00:00Z", "available_at":"2026-12-03T15:00:00Z", "title":"Jensen Huang testifies before Senate Banking Committee", "text":"NVIDIA CEO Jensen Huang testified publicly on U.S. export controls and the company's compliance practices.", "category":"regulatory", "importance":"2", "source":"https://www.cbsnews.com/live-updates/jensen-huang-nvidia-testimony-senate-banking-china-ai-chips/", "verified":"true"},
]

# Secondary feeds with a displayed US-market timestamp.  These are intentionally
# `verified=false`: the feed is a reproducible timestamped secondary source, not
# an issuer/EDGAR timestamp.  Oct. 21 is EDT (UTC-4).
TIMESTAMPED_FEED = "https://new.streetinsider.com/dr/quote.php?q=NVDA"
TIMESTAMPED = """\
2026-10-21|05:34 AM|NVIDIA Introduces DSX POD AI Factories to Accelerate Europe’s Infrastructure Deployment|product
2026-10-21|05:35 AM|European Ecosystem Builds World’s Most Efficient AI Factories With NVIDIA DSX|partnership
2026-10-21|05:48 AM|NVIDIA Launches OpenShell Reference Architecture for Safe AI Agents|product
2026-10-21|06:00 AM|Nvidia unveils OpenShell architecture for secure AI agent deployment|product
2026-10-21|06:05 AM|Nvidia unveils DSX POD modular AI factory design for 2027 delivery|product
2026-10-21|06:06 AM|Nvidia expands DSX AI factory platform across Europe with new tools|product
2026-10-21|06:11 AM|NVIDIA, Nokia and Leading Telecom Operators Turn Networks Into Distributed Intelligence Platforms|partnership
2026-10-21|06:13 AM|Healthcare and Life Sciences Leaders Build on NVIDIA to Advance Drug Discovery and Expand Patient Care|partnership
2026-10-21|06:14 AM|European Mobility Leaders Build Safe Vehicles and Robotaxi Fleets on NVIDIA Hyperion|partnership
2026-10-21|06:16 AM|European automakers adopt NVIDIA Hyperion for autonomous vehicles|partnership
2026-10-21|06:13 AM|Nvidia and partners debut protein design model RFD4-Proteina|partnership
2026-10-21|06:20 AM|NVIDIA Advances Isaac Platform for General-Purpose Robotics With New Reference Humanoid, Frameworks, Simulation Pipelines and Data|product
2026-10-21|06:22 AM|Nvidia expands Isaac robotics platform with humanoid and new tools|product
2026-10-21|06:33 AM|NVIDIA and Supply Chain Partners Expand Capacity to Accelerate AI Infrastructure Buildout|partnership
2026-10-21|07:30 AM|Sereact, NVIDIA, Nebius, CEVA Logistics and Zalando Close the Training Loop for Robotic Returns Handling|partnership
2026-10-21|07:32 AM|Nokia and Nvidia expand AI-RAN platform toward 5G deployment|partnership
2026-10-21|07:47 AM|CrowdStrike and Nvidia expand AI agent security to hardware level|partnership
2026-10-21|08:13 AM|Google Cloud and Nvidia announce Vera Rubin-based A5X instances|partnership
2026-10-20|05:07 AM|ByteDance, Alibaba and Tencent Have Ordered More Than 3 Million Nvidia RTX Pro 5500 Graphics Cards - Reuters|sector
2026-10-20|05:55 AM|ByteDance, Alibaba and Tencent order $35 billion of Nvidia chips: Reuters|sector
2026-10-20|03:32 PM|Anthropic To Spend More Than $600B On Compute - WSJ|macro
2026-10-20|03:38 PM|Amazon stockpiles Nvidia AI hardware ahead of power availability - Business Insider|sector
2026-10-20|07:49 PM|Nvidia In Talks For Further Investment In Firmus: The Information|partnership
2026-10-19|10:24 AM|Nvidia wins CPU business from Modal, previously exclusive to AMD and Intel|partnership
2026-10-19|12:04 PM|Deepseek, Huawei Working On New AI Chip Designs - The Information|sector
2026-10-19|02:00 PM|NVIDIA Runs Record Simulation of Fault-Tolerant Quantum Computing at Jülich Supercomputing Centre|product
2026-10-19|02:08 PM|DeepSeek teams up with Huawei to challenge Nvidia|sector
2026-10-16|08:00 AM|NVIDIA RTX Spark PCs Available Today — A New Beginning for Windows PCs|product
2026-10-16|09:00 AM|Correction in this popular sector presents an attractive opportunity: UBS|analyst
"""

YAHOO_TIMESTAMPED = """\
2026-09-28|03:09:42 PM|Nvidia boosts share buyback by record $150B as AI boom fuels growth|partnership|https://finance.yahoo.com/markets/stocks/articles/nvidia-boosts-share-buyback-record-150942986.html
2026-10-01|12:41:24 PM|NVIDIA Stock Price to Rally Another 52%, Predicts Cantor Fitzgerald|analyst|https://finance.yahoo.com/markets/stocks/articles/nvidia-stock-price-rally-another-124124347.html
2026-10-01|06:05:50 PM|Nvidia stock gets fair-value boost as AI demand and analyst views shift|analyst|https://uk.finance.yahoo.com/news/nvidia-nvda-stock-gets-fair-220550617.html
2026-10-02|07:02:09 AM|Nvidia returns as Morgan Stanley’s Top Pick on attractive valuation|analyst|https://sg.finance.yahoo.com/news/nvidia-returns-morgan-stanley-top-110209395.html/
2026-10-02|11:12:04 AM|Nvidia Well Positioned as AI Bottleneck Shifts, Morgan Stanley Says|analyst|https://ca.finance.yahoo.com/news/nvidia-well-positioned-ai-bottleneck-151204721.html
2026-10-02|12:49:34 PM|NVDA Stock Hits Record High After Morgan Stanley Names Nvidia Top Pick|analyst|https://finance.yahoo.com/markets/stocks/articles/nvda-stock-back-morgan-stanley-124934015.html
2026-10-02|03:58:18 PM|Morgan Stanley Has Strong Message For Nvidia Stock Investors|analyst|https://uk.finance.yahoo.com/news/morgan-stanley-strong-message-nvidia-195818641.html
2026-10-07|02:30:21 PM|NVIDIA Just Hit a New Buy Point. Morgan Stanley Raised Its Target.|analyst|https://finance.yahoo.com/markets/stocks/articles/nvidia-just-hit-buy-point-143021491.html
2026-10-26|07:02:17 AM|Seaport Reiterates Sell Rating On Nvidia Stock Over Data Center Infrastructure Bottlenecks|analyst|https://finance.yahoo.com/markets/stocks/articles/seaport-reiterates-sell-rating-nvidia-070217074.html
2026-10-29|01:00:02 PM|Seaport Reiterates Its Sell Rating on Nvidia Stock as Competition Is Mounting|analyst|https://finance.yahoo.com/markets/stocks/articles/seaport-reiterates-sell-rating-nvidia-130002491.html
"""


def timestamped_rows() -> list[dict[str, str]]:
    rows = []
    for kind, data in (("feed", TIMESTAMPED), ("yahoo", YAHOO_TIMESTAMPED)):
        for n, line in enumerate(data.strip().splitlines(), 1):
            fields = line.split("|")
            day, local_time, title, category = fields[:4]
            source = fields[4] if len(fields) == 5 else TIMESTAMPED_FEED
            time_format = "%Y-%m-%d %I:%M:%S %p" if local_time.count(":") == 2 else "%Y-%m-%d %I:%M %p"
            local = datetime.strptime(day + " " + local_time, time_format).replace(tzinfo=ZoneInfo("America/New_York"))
            at = local.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            rows.append({"id": "nvda-%s-%s" % (kind, n), "symbol": "NVDA", "published_at": at, "available_at": at,
                         "title": title, "text": "Timestamped market-news item: %s." % title,
                         "category": category, "importance": "1", "source": source, "verified": "false"})
    return rows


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
    generated = sec_rows() + newsroom_rows() + CURATED + timestamped_rows()
    by_id = {row["id"]: row for row in manual}
    by_id.update({row["id"]: row for row in generated})
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=HEADERS)
        writer.writeheader()
        writer.writerows(sorted(by_id.values(), key=lambda r: (r["available_at"], r["id"])))


if __name__ == "__main__":
    main()
