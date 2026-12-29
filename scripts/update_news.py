"""每日時事。
全文：只取授權允許轉載的來源（公共データ利用規約、CC BY、CC BY-SA）。
標題：NHK 只存標題與連結，不存內文。
任何來源失敗都不影響其他來源；全部失敗時保留舊資料。"""
import datetime as dt, html, json, os, re, sys, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from ja import LEVELS, ROOT, dump, get, pack, tokens

OUT = ROOT / "data" / "news"
JST = dt.timezone(dt.timedelta(hours=9))
NOW = dt.datetime.now(JST)
KEEP_DAYS, PER_SOURCE, MAX_CHARS = 90, 2, 1400

PDL = "公共データ利用規約（第1.0版）"
FEEDS = [  # id, 名稱, RSS, 授權, 內文在 RSS 裡嗎
    ("kantei", "首相官邸", "https://www.kantei.go.jp/index-jnews.rdf", PDL, False),
    ("digital", "デジタル庁", "https://www.digital.go.jp/rss/news.xml", PDL, False),
    ("gv", "Global Voices 日本語", "https://jp.globalvoices.org/feed/", "CC BY 3.0", True),
]
NHK = [("主要", "cat0"), ("社会", "cat1"), ("科学・文化", "cat3"), ("政治", "cat4"), ("経済", "cat5"), ("国際", "cat6")]


def strip(s):
    s = re.sub(r"(?is)<(script|style|figure|table|nav|footer|header|aside)\b.*?</\1>", "", s)
    s = re.sub(r"(?i)<(rt|rp)>.*?</\1>", "", s)
    return re.sub(r"[ \t\u3000\r\n]+", " ", html.unescape(re.sub(r"<[^>]+>", "", s))).strip()


def paragraphs(h):
    """取含句號、以日文為主的段落。"""
    out, n = [], 0
    for p in re.findall(r"(?is)<p\b[^>]*>(.*?)</p>", re.sub(r"(?i)<br\s*/?>", "</p><p>", h)):
        t = strip(p)
        if len(t) < 25 or "。" not in t or len(re.findall(r"[ぁ-ゖ]", t)) < len(t) * 0.2:
            continue
        if re.search(r"JavaScript|Cookie|クッキー|著作権|お問い合わせ", t):
            continue
        if n and n + len(t) > MAX_CHARS:
            break
        out.append(t[:MAX_CHARS]); n += len(t)
    return out


def local(tag):
    return tag.rsplit("}", 1)[-1]


def feed(url):
    items = []
    for it in ET.fromstring(get(url)).iter():
        if local(it.tag) not in ("item", "entry"):
            continue
        d = {}
        for c in it:
            k = local(c.tag)
            d.setdefault(k, (c.text or c.get("href") or "").strip())
        items.append(d)
    return items


def day_of(d):
    s = d.get("pubDate") or d.get("date") or d.get("updated") or ""
    try:
        from email.utils import parsedate_to_datetime
        return parsedate_to_datetime(s).astimezone(JST).date().isoformat()
    except Exception:
        return s[:10] if re.match(r"\d{4}-\d\d-\d\d", s) else NOW.date().isoformat()


def article(src, name, lic, title, url, date, paras):
    return {"src": src, "name": name, "lic": lic, "title": title, "tt": tokens(title), "url": url, "date": date, **pack(paras)}


def from_feeds(seen):
    for sid, name, url, lic, inline in FEEDS:
        got = 0
        try:
            for d in feed(url)[:15]:
                link, title = d.get("link", ""), strip(d.get("title", ""))
                if got >= PER_SOURCE or not link.startswith("https://") and not link.startswith("http://") or link in seen:
                    continue
                if link.lower().endswith(".pdf"):
                    continue
                try:
                    ps = paragraphs(d.get("encoded") or d.get("content") or "") if inline else paragraphs(get(link).decode("utf-8", "replace"))
                except Exception as e:
                    print(name, link, repr(e)); continue
                if sum(map(len, ps)) < 120:
                    continue
                yield article(sid, name, lic, title, link, day_of(d), ps); got += 1
        except Exception as e:
            print(name, "失敗：", repr(e))
        print(name, got, "篇")


def from_wikipedia(seen):
    """維基百科：昨天閱讀量高的條目導言，多半是時事人物與事件。"""
    got = 0
    for back in (1, 2):
        d = (NOW - dt.timedelta(days=back)).date()
        try:
            top = json.loads(get(f"https://wikimedia.org/api/rest_v1/metrics/pageviews/top/ja.wikipedia/all-access/{d:%Y/%m/%d}"))
            names = [a["article"] for a in top["items"][0]["articles"] if ":" not in a["article"] and a["article"] != "メインページ"][:40]
            pages = []
            for k in (0, 20):
                q = urllib.parse.urlencode({"action": "query", "format": "json", "prop": "extracts|categories", "exintro": 1, "explaintext": 1, "exlimit": 20, "cllimit": "max", "redirects": 1, "titles": "|".join(names[k:k + 20])})
                pages += json.loads(get("https://ja.wikipedia.org/w/api.php?" + q)).get("query", {}).get("pages", {}).values()
            order = {n.replace("_", " "): i for i, n in enumerate(names)}
            for p in sorted(pages, key=lambda p: order.get(p["title"], 99)):
                url = "https://ja.wikipedia.org/wiki/" + urllib.parse.quote(p["title"])
                cats = " ".join(c["title"] for c in p.get("categories", []))
                # 避開成人內容、犯罪與維護分類，學習素材用不到
                if url in seen or re.search(r"AV女優|ポルノ|殺人|性犯罪|自殺|死刑|死去した|曖昧さ回避", cats + p["title"]):
                    continue
                ps = [t.strip() for t in p.get("extract", "").split("\n") if "。" in t and len(t) > 25]
                ps = [re.sub(r"（[^（）]*）", "", t) for t in ps][:4]
                if sum(map(len, ps)) < 200:
                    continue
                yield article("wiki", "ウィキペディア日本語版", "CC BY-SA 4.0", p["title"], url, d.isoformat(), ps); got += 1
                if got > PER_SOURCE:
                    break
            break
        except Exception as e:
            print("ウィキペディア 失敗：", repr(e))
    print("ウィキペディア", got, "篇")


def headlines():
    if os.environ.get("SKIP_NHK") == "true":
        return []
    out, seen = [], set()
    for cat, f in NHK:
        try:
            for d in feed(f"https://www.nhk.or.jp/rss/news/{f}.xml")[:6]:
                t, u = strip(d.get("title", "")), d.get("link", "")
                if t and t not in seen and re.match(r"https?://", u):
                    seen.add(t); out.append({"cat": cat, "t": tokens(t), "raw": t, "url": u, "date": day_of(d)})
        except Exception as e:
            print("NHK", cat, "失敗：", repr(e))
    print("NHK", len(out), "則標題")
    return out[:30]


def main():
    files = sorted(OUT.glob("20*.json"))
    seen = {a["url"] for f in files for a in json.loads(f.read_text(encoding="utf-8"))["articles"]}
    today = OUT / f"{NOW:%Y-%m-%d}.json"
    old = json.loads(today.read_text(encoding="utf-8")) if today.exists() else {"articles": [], "heads": []}
    arts = old["articles"]
    if len(arts) < 8:
        for a in [*from_feeds(seen), *from_wikipedia(seen)]:
            arts.append(a)
    heads = headlines() or old["heads"]
    if not arts and not heads:
        print("::warning::今天沒有抓到任何內容，保留舊資料")
        return
    arts.sort(key=lambda a: LEVELS.index(a["lv"]))
    dump(today, {"date": f"{NOW:%Y-%m-%d}", "updated": NOW.isoformat(timespec="minutes"), "articles": arts, "heads": heads})
    limit = f"{NOW - dt.timedelta(days=KEEP_DAYS):%Y-%m-%d}"
    for f in OUT.glob("20*.json"):
        if f.stem < limit:
            f.unlink()
    days = []
    for f in sorted(OUT.glob("20*.json"), reverse=True):
        j = json.loads(f.read_text(encoding="utf-8"))
        days.append({"d": f.stem, "n": len(j["articles"]), "h": len(j["heads"])})
    dump(OUT / "index.json", {"days": days, "updated": NOW.isoformat(timespec="minutes")})


if __name__ == "__main__":
    sys.exit(main())
