"""把 content/ 的分級時事、標準語與口語對照、全站標音表，轉成網站資料。
python scripts/build_levels.py --check content/levels/2026-12-29.json  只檢查一個檔（不寫入）"""
import json, re, sys
from ja import LEVELS, ROOT, dump, hira, level_of, mark, mark_ja, mark_mixed, pack, ruby, tokens

DATE = re.compile(r"\d{4}-\d\d-\d\d")
SRC = ROOT / "content/levels"
MIN_IN = {"N5": .72, "N4": .70, "N3": .62, "N2": .68, "N1": 0}   # 該級以內單字的最低比例


def flat(ts):
    return [t for p in ts for t in p if isinstance(t, list) and not t[4]]


def plain(ts):
    return "".join(re.sub(r"\[[^\]]*\]", "", t if isinstance(t, str) else t[0]) for t in ts)


def word(w, r):
    return ruby(w, hira(r))


def article(a, day):
    """檢查格式與難度，回傳 (網站資料, 問題清單)"""
    err = []
    need = {"id": str, "lv": str, "title": str, "title_zh": str, "src": str, "url": str, "lic": str, "ja": list, "zh": list, "vocab": list, "idioms": list, "grammar": list, "talk": list, "q": list}
    if a.get("auto"):  # 自動改寫稿：文法由網站比對清單，慣用語可省略
        a = {"idioms": [], "grammar": [], **a}
    for k, t in need.items():
        if not isinstance(a.get(k), t) or not a[k] and not (a.get("auto") and k in ("idioms", "grammar")):
            return None, [f"缺少或格式錯誤：{k}"]
    for k, n in (("vocab", 3), ("idioms", 3), ("grammar", 5), ("talk", 3), ("q", 5)):
        if any(not isinstance(x, list) or len(x) != n or not all(isinstance(s, str) and s for s in x) for x in a[k]):
            return None, [f"{k} 每項要有 {n} 個非空字串"]
    if a["lv"] not in LEVELS: err.append("lv 必須是 N5–N1")
    if len(a["ja"]) != len(a["zh"]): err.append("ja 和 zh 段數不同")
    if not re.match(r"https://", a["url"]): err.append("url 必須是 https")
    if any(len({x[1], x[2], x[3]}) != 3 for x in a["q"]): err.append("題目選項重複")
    if err:
        return None, err
    body = pack(a["ja"])
    own = {v[0] for v in a["vocab"]}
    lim = LEVELS.index(a["lv"])
    ts = flat(body["p"])
    ok = lambda t: (level_of(t) and LEVELS.index(level_of(t)) <= lim)
    known = sum(1 for t in ts if ok(t) or any(t[1] in o or t[3] in o for o in own))
    share = sum(1 for t in ts if ok(t)) / max(1, len(ts))
    left = sorted({t[1] for t in ts if not ok(t) and not any(t[1] in o or t[3] in o for o in own)})
    if a["lv"] != "N1" and share < MIN_IN[a["lv"]] - (.15 if a.get("auto") else 0):
        err.append(f"太難：{a['lv']} 以內的字只有 {share:.0%}")
    if a["lv"] in ("N5", "N4") and left:
        err.append("這些超出等級的字要列進 vocab，或換簡單的字：" + "、".join(left))
    maxlen = {"N5": 200, "N4": 320, "N3": 450, "N2": 600, "N1": 900}[a["lv"]]
    if body["n"] > maxlen: err.append(f"太長：{body['n']} 字，上限 {maxlen}")
    gl = {v[0]: v[2] for v in a["vocab"]} | body["gl"]
    out = {"id": a["id"], "lv": a["lv"], "title": a["title"], "tt": tokens(a["title"]), "title_zh": a["title_zh"], "src": a["src"], "url": a["url"], "lic": a["lic"], "date": day,
           "p": body["p"], "n": body["n"], "gl": gl, "zh": a["zh"],
           "vocab": [[word(w, r), w, r, z] for w, r, z in a["vocab"]],
           "idioms": [[mark(w), z, n] for w, z, n in a["idioms"]],
           "grammar": [[mark_ja(p).replace("末[まつ]に", "末[すえ]に"), m, n, mark(e), z] for p, m, n, e, z in a["grammar"]],
           "talk": [[mark(s), mark(c), n] for s, c, n in a["talk"]],
           "q": [{"q": mark(q), "o": [mark(x) for x in o], "a": w} for q, *o, w in a["q"]]}
    if a.get("auto"):
        out["auto"] = 1
        for k in ("idioms", "grammar"):
            if not a[k]: del out[k]
    print(f"  {a['lv']} {a['id']}：{share:.0%} 在等級內，{body['n']} 字；其他超出的字 {len(left)}")
    return out, err


def check(path):
    bad = 0
    items = json.loads(path.read_text(encoding="utf-8"))
    out = []
    for a in items:
        r, err = article(a, path.stem)
        if err:
            bad += 1
            print("✗", a.get("id"), *err, sep="\n    ")
        if r and not err:
            out.append(r)
    return out, bad


def levels():
    allitems = []
    for f in sorted(SRC.glob("20*.json"), reverse=True)[:120]:
        if DATE.fullmatch(f.stem):
            try:
                allitems += check(f)[0]
            except Exception as e:
                print("::warning::", f.name, repr(e))
    for lv in LEVELS:
        dump(ROOT / f"data/levels/{lv}.json", [a for a in allitems if a["lv"] == lv][:60])
        print(lv, sum(a["lv"] == lv for a in allitems), "篇")


def register():
    out = []
    for l in (ROOT / "content/register.txt").read_text(encoding="utf-8").split("\n")[1:]:
        if not l.strip():
            continue
        f = re.split(r"\|(?![^{}]*\})", l)
        assert len(f) == 7, l
        out.append({"lv": f[0], "s": f[1], "std": mark(f[2]), "cas": mark(f[3]), "pol": mark(f[4]), "zh": f[5], "n": f[6]})
    dump(ROOT / "data/register.json", out)
    print("標準語與口語", len(out), "組")


def furigana():
    """原有課程裡沒標音的日文 → 標音（content/ja_texts.json 由 index.html 的資料擷取）"""
    fix = json.loads((ROOT / "content/furi_fix.json").read_text(encoding="utf-8"))
    m = {s: fix.get(s) or re.sub(r"形\[(かたち|がた)\]", "形[けい]", mark_ja(s)) for s in json.loads((ROOT / "content/ja_texts.json").read_text(encoding="utf-8"))}
    for x in json.loads((ROOT / "content/ja_mixed.json").read_text(encoding="utf-8")):
        m.setdefault(x, mark_mixed(x))
    m = {k: v for k, v in m.items() if v != k}
    (ROOT / "assets/furi.js").write_text("// 自動產生，請勿手改（scripts/build_levels.py）\nconst FURI = " + json.dumps(m, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print("全站標音", len(m), "句")


if __name__ == "__main__":
    if "--check" in sys.argv:
        from pathlib import Path
        sys.exit(1 if check(Path(sys.argv[-1]))[1] else 0)
    levels(); register(); furigana()
