"""把 content/readings.txt（分級讀物）與青空文庫作品轉成網站用的 JSON。"""
import json, re
from ja import ROOT, dump, get, mark, pack, tokens
from update_news import strip


def readings():
    out = []
    for block in (ROOT / "content/readings.txt").read_text(encoding="utf-8").split("\n=== ")[1:]:
        head, *lines = block.strip().split("\n")
        rid, lv, title, zh_title = [x.strip() for x in head.split("|")]
        ja = [l[2:].strip() for l in lines if l.startswith("J ")]
        zh = [l[2:].strip() for l in lines if l.startswith("Z ")]
        qs = []
        for l in lines:
            if l.startswith("Q "):
                q, a, b, c, why = [x.strip() for x in l[2:].split("|")]
                qs.append({"q": mark(q), "o": [mark(a), mark(b), mark(c)], "a": why})
        assert len(ja) == len(zh) and qs, rid
        d = pack(ja)
        out.append({"id": rid, "title": title, "tt": tokens(title), "title_zh": zh_title, "zh": zh, "q": qs, **d, "lv": lv})
    dump(ROOT / "data/readings.json", out)
    print("分級讀物", len(out), "篇")


def literature():
    index = []
    for w in json.loads((ROOT / "content/aozora.json").read_text(encoding="utf-8")):
        f = ROOT / "data/lit" / (w["id"] + ".json")
        try:
            if not f.exists():
                h = get(w["url"]).decode("cp932", "replace")
                if w["title"] not in re.search(r"(?is)<title>(.*?)</title>", h)[1]:
                    raise ValueError("標題不符，請檢查網址")
                body = h[h.index('class="main_text"'):]
                body = body[body.index(">") + 1:body.index('class="bibliographical_information"')]
                # 保留底本的標音：<ruby>蓮<rt>はす</rt></ruby> → {蓮|はす}
                body = re.sub(r"(?is)<ruby>\s*<rb>([^<{}|]+)</rb>\s*<rp>[^<]*</rp>\s*<rt>([ぁ-ゖー]+)</rt>.*?</ruby>", r"{\1|\2}", body)
                ps = [t for t in (strip(x) for x in re.split(r"(?i)<br\s*/?>|</?div[^>]*>|</?h\d[^>]*>", body)) if t]
                parts, cur = [], []
                for p in ps:
                    if cur and sum(map(len, cur)) + len(p) > 1200:
                        parts.append(cur); cur = []
                    cur.append(p)
                parts.append(cur)
                dump(f, {**w, "parts": [pack(x) for x in parts]})
            j = json.loads(f.read_text(encoding="utf-8"))
            index.append({**w, "parts": len(j["parts"]), "n": sum(p["n"] for p in j["parts"]), "lv": max((p["lv"] for p in j["parts"]), key=lambda x: -int(x[1]))})
        except Exception as e:
            print(w["title"], "略過：", repr(e))
    dump(ROOT / "data/lit/index.json", index)
    print("文學作品", len(index), "篇")


if __name__ == "__main__":
    readings(); literature()
