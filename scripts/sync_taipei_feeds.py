#!/usr/bin/env python3
"""
台北市信義區西村里・7/24 公開資訊自動審查與同步腳本
監控來源（每 6 小時由 GitHub Actions 自動執行）：
  1. 臺北市鄰里服務網（西村里專區）：經費公告、里公布欄、里鄰工作會報
  2. Google News RSS（公開新聞監控：「鄭鴻麗 西村里」/「信義區 西村里」）

內建功能：
  - 自動比對高敏感政見關鍵字（睦鄰、資源回收、監視器、幼兒園、都更、充電樁、跨年、福袋等）
  - 與上一版 synced-feeds.js 比對，偵測到「新增公開項目」時，可透過環境變數自動推播至 Telegram / Discord：
      TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID
      或 DISCORD_WEBHOOK_URL
"""

import html as html_lib
import json
import os
import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime

BASE_URL = "https://li.taipei/"
XICUN_HOME = "https://li.taipei/cp.aspx?n=F836E18842FCE2FA"

FEEDS = [
    {
        "key": "budget",
        "label": "經費公告",
        "url": "https://li.taipei/News.aspx?n=162DE844F7EE9F6C&sms=22C3979E4EC1D3CF",
        "limit": 20,
    },
    {
        "key": "bulletin",
        "label": "里公布欄",
        "url": "https://li.taipei/News.aspx?n=201C9A10F3BFA297&sms=EF042250E10B7F6C",
        "limit": 15,
    },
    {
        "key": "meetings",
        "label": "工作會報",
        "url": "https://li.taipei/News.aspx?n=62F94D90910A7641&sms=60F627357A938927",
        "limit": 15,
    },
]

NEWS_RSS_URL = (
    "https://news.google.com/rss/search?q="
    + urllib.parse.quote('"鄭鴻麗" "西村里" OR ("信義區" "西村里" 里長)')
    + "&hl=zh-TW&gl=TW&ceid=TW:zh-Hant"
)

WATCH_KEYWORDS = [
    "睦鄰",
    "資源回收",
    "監視器",
    "幼兒園",
    "都更",
    "充電樁",
    "跨年",
    "福袋",
    "忠駝",
    "鄭鴻麗",
    "照明",
    "水溝",
    "外牆",
    "志工",
]


def match_keywords(text: str):
    return [kw for kw in WATCH_KEYWORDS if kw in text]


def roc_to_iso(roc_date: str) -> str:
    m = re.match(r"^(\d{2,3})-(\d{1,2})-(\d{1,2})$", roc_date.strip())
    if not m:
        return roc_date.strip()
    year = int(m.group(1)) + 1911
    return f"{year:04d}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"


def fetch_text(url: str) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; XicunWatchSync/2.0)",
            "Accept-Language": "zh-TW,zh;q=0.9",
        },
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def parse_news_table(raw_html: str, feed_key: str, feed_label: str, limit: int):
    items = []
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", raw_html, re.S | re.I)
    for row in rows:
        link_m = re.search(r'<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', row, re.S | re.I)
        if not link_m:
            continue
        href = html_lib.unescape(link_m.group(1)).strip()
        if not (
            "News_Content.aspx" in href
            or "Download.ashx" in href
            or href.startswith("http")
        ):
            continue

        title = re.sub(r"<[^>]+>", "", link_m.group(2))
        title = html_lib.unescape(title).strip()
        title = re.sub(r"\s+", " ", title)
        if not title or len(title) < 3:
            continue

        date_m = re.search(r"(\d{2,3}-\d{2}-\d{2})", row)
        roc_date = date_m.group(1) if date_m else ""
        iso_date = roc_to_iso(roc_date) if roc_date else ""

        full_url = href if href.startswith("http") else (BASE_URL + href.lstrip("/"))
        is_pdf = ".pdf" in full_url.lower() or "download.ashx" in full_url.lower()

        items.append(
            {
                "feed": feed_key,
                "feedLabel": feed_label,
                "rocDate": roc_date,
                "date": iso_date,
                "title": title,
                "url": full_url,
                "isPdf": is_pdf,
                "matchedKeywords": match_keywords(title),
            }
        )
        if len(items) >= limit:
            break
    return items


def fetch_google_news(limit: int = 8):
    items = []
    raw_xml = fetch_text(NEWS_RSS_URL)
    root = ET.fromstring(raw_xml)
    for item in root.findall(".//item")[:limit]:
        title = (item.findtext("title") or "").strip()
        link = (item.findtext("link") or "").strip()
        pub_raw = (item.findtext("pubDate") or "").strip()
        iso_date = ""
        if pub_raw:
            try:
                iso_date = parsedate_to_datetime(pub_raw).strftime("%Y-%m-%d")
            except Exception:
                iso_date = ""
        if not title or not link:
            continue
        items.append(
            {
                "feed": "news",
                "feedLabel": "新聞監控",
                "rocDate": "",
                "date": iso_date,
                "title": title,
                "url": link,
                "isPdf": False,
                "matchedKeywords": match_keywords(title),
            }
        )
    return items


def load_previous_urls(out_path: str) -> set:
    if not os.path.exists(out_path):
        return set()
    try:
        raw = open(out_path, encoding="utf-8").read()
        body = raw.split("window.XICUN_SYNCED_FEEDS = ", 1)[1].rstrip(";\n ")
        prev = json.loads(body)
        return {it.get("url") for it in prev.get("items", []) if it.get("url")}
    except Exception:
        return set()


def send_alerts(new_items):
    if not new_items:
        return
    lines = [f"🔔 西村里 7/24 審查雷達偵測到 {len(new_items)} 筆新公開資料："]
    for it in new_items[:6]:
        kws = f" [{'/'.join(it['matchedKeywords'])}]" if it.get("matchedKeywords") else ""
        lines.append(f"• [{it['feedLabel']}] {it.get('date', '')}{kws}\n  {it['title'][:70]}\n  {it['url']}")
    msg = "\n".join(lines)

    tg_token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    tg_chat = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
    if tg_token and tg_chat:
        try:
            data = urllib.parse.urlencode({"chat_id": tg_chat, "text": msg}).encode("utf-8")
            urllib.request.urlopen(
                urllib.request.Request(f"https://api.telegram.org/bot{tg_token}/sendMessage", data=data),
                timeout=10,
            )
            print("[NOTIFY] Sent Telegram alert")
        except Exception as e:
            print(f"[NOTIFY ERR] Telegram: {e}")

    discord_url = os.environ.get("DISCORD_WEBHOOK_URL", "").strip()
    if discord_url:
        try:
            data = json.dumps({"content": msg}).encode("utf-8")
            urllib.request.urlopen(
                urllib.request.Request(
                    discord_url,
                    data=data,
                    headers={"Content-Type": "application/json", "User-Agent": "XicunWatchBot/1.0"},
                ),
                timeout=10,
            )
            print("[NOTIFY] Sent Discord alert")
        except Exception as e:
            print(f"[NOTIFY ERR] Discord: {e}")


def main():
    tw_tz = timezone(timedelta(hours=8))
    synced_at = datetime.now(tw_tz).strftime("%Y-%m-%d %H:%M")

    out_path = os.path.abspath(
        os.path.join(os.path.dirname(__file__), "..", "synced-feeds.js")
    )
    prev_urls = load_previous_urls(out_path)

    all_items = []
    feed_status = []

    for f in FEEDS:
        try:
            raw = fetch_text(f["url"])
            parsed = parse_news_table(raw, f["key"], f["label"], f["limit"])
            all_items.extend(parsed)
            feed_status.append({"key": f["key"], "label": f["label"], "url": f["url"], "count": len(parsed), "ok": True})
            print(f"[OK] {f['label']}: fetched {len(parsed)} items")
        except Exception as exc:
            feed_status.append({"key": f["key"], "label": f["label"], "url": f["url"], "count": 0, "ok": False, "error": str(exc)})
            print(f"[ERR] {f['label']}: {exc}")

    try:
        news_items = fetch_google_news(limit=8)
        all_items.extend(news_items)
        feed_status.append({"key": "news", "label": "新聞監控", "url": NEWS_RSS_URL, "count": len(news_items), "ok": True})
        print(f"[OK] 新聞監控: fetched {len(news_items)} items")
    except Exception as exc:
        feed_status.append({"key": "news", "label": "新聞監控", "url": NEWS_RSS_URL, "count": 0, "ok": False, "error": str(exc)})
        print(f"[ERR] 新聞監控: {exc}")

    all_items.sort(key=lambda x: x.get("date") or "", reverse=True)

    new_items = [it for it in all_items if prev_urls and it.get("url") not in prev_urls]
    if new_items:
        print(f"[NEW] Detected {len(new_items)} new item(s)")
        send_alerts(new_items)

    payload = {
        "sourceName": "臺北市鄰里服務網（西村里專區）＋ 公開新聞監控",
        "sourceUrl": XICUN_HOME,
        "syncedAt": synced_at,
        "feeds": feed_status,
        "items": all_items,
    }

    with open(out_path, "w", encoding="utf-8") as fp:
        fp.write("// Auto-generated by scripts/sync_taipei_feeds.py — DO NOT EDIT MANUALLY\n")
        fp.write("window.XICUN_SYNCED_FEEDS = ")
        json.dump(payload, fp, ensure_ascii=False, indent=2)
        fp.write(";\n")

    print(f"Wrote {len(all_items)} items to {out_path}")


if __name__ == "__main__":
    main()
