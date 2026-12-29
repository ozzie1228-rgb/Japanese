"""共用：斷詞、標音、分級、查字典。文章格式與網站的 漢字[讀音] 寫法一致。"""
import io, json, os, re, tarfile, urllib.request, zipfile
from pathlib import Path
from sudachipy import dictionary, tokenizer

ROOT = Path(__file__).resolve().parent.parent
LEVELS = ["N5", "N4", "N3", "N2", "N1"]
UA = {"User-Agent": "kotonoha-learning-site/1.0 (+https://github.com/ozzie1228-rgb/Japanese)"}
COUNTER = {"日": {0: "にち", **{n: "か" for n in (2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 20, 24)}}, "人": {0: "にん"}, "月": {0: "がつ"}, "年": {0: "ねん"}, "時": {0: "じ"}}
_tok = dictionary.Dictionary(dict="core").create()
KANJI = r"[々〆ヶ㐀-䶿一-鿿]"
# 斷詞器常讀錯、或教材慣用讀法不同的詞
FIX = [(re.compile(rf"(?<![十百千〇一二三四五六七八九]){k}"), v) for k, v in {
    "九時": "くじ", "七時": "しちじ", "四時": "よじ", "四人": "よにん", "七人": "しちにん", "一人": "ひとり", "二人": "ふたり",
    "二日": "ふつか", "三日": "みっか", "四日": "よっか", "五日": "いつか", "六日": "むいか", "七日": "なのか", "八日": "ようか", "九日": "ここのか", "十日": "とおか",
    "四月": "しがつ", "七月": "しちがつ", "九月": "くがつ"}.items()] + [(re.compile(k), v) for k, v in {
    "明日": "あした", "日本(?![一-鿿])": "にほん", "何時(?=[にからま])": "なんじ", "何(?=を)": "なに", "(?<![一-鿿])私(?![一-鿿])": "わたし", "(?<![十百千〇一-九])一回": "いっかい", "台北": "たいぺい", "何か": "なにか"}.items()]
SKIP = {"こと", "よう", "もの", "ため", "よる", "とき", "ところ", "つく", "つつ", "そう", "ある", "する", "いう", "はず", "わけ", "すむ", "しれる"}
CONTENT = {"名詞", "動詞", "形容詞", "副詞", "形状詞", "連体詞", "接続詞", "感動詞"}


def get(url, timeout=30):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
        return r.read()


def hira(s):
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)


def ruby(surface, reading):
    """取り引き＋とりひき → 取[と]り引[ひ]き"""
    if not re.search(KANJI, surface) or not reading:
        return surface
    parts = re.findall(rf"{KANJI}+|[^々〆ヶ㐀-䶿一-鿿]+", surface)
    pat = "".join("(.+?)" if re.match(KANJI, p) else re.escape(hira(p)) for p in parts)
    m = re.fullmatch(pat, reading)
    if not m:
        return f"{surface}[{reading}]" if re.fullmatch(rf"{KANJI}+", surface) else surface
    g = iter(m.groups())
    return "".join(f"{p}[{next(g)}]" if re.match(KANJI, p) else p for p in parts)


KANA = {}
ZH = json.loads((ROOT / "content/glossary.json").read_text(encoding="utf-8"))


def load_vocab():
    """從 index.html 讀出既有單字表：{詞: 級別}"""
    s = (ROOT / "index.html").read_text(encoding="utf-8")
    block = s[s.index("const VOCAB_RAW = {"):s.index("const VOCAB = {}")]
    out = {}
    for lv, body in re.findall(r"(N[1-5])\s*:\s*`([^`]*)`", block):
        for line in body.strip().split("\n"):
            w = line.split("|")
            for k in (w[0], w[1] if w[0] == w[1] else None):
                if k:
                    out.setdefault(k.strip("〜～"), lv)
            KANA.setdefault(w[1], lv)  # 文章寫成假名時（きれい＝奇麗）用讀音對
    # 舊制字表漏收或寫法不同、但初級一定會學的詞
    for w in "日本 日本人 日本語 台湾 東京 そして ほか 一回 終わる 会社 人たち 始める 大変 楽しい 分かる インターネット テレビ番組".split():
        out[w] = "N5"
    if len(out) < 5000:
        raise SystemExit(f"單字表讀取異常，只有 {len(out)} 字")
    return out


VOCAB = load_vocab()


def tokens(text):
    """回傳 list：純字串（助詞、標點）或 [標音, 原形, 讀音, 正規形, 專有名詞?]
    文字中可用 {漢字|讀音} 指定讀音。"""
    spans, plain, pos0 = [], "", 0
    for m in re.finditer(r"\{([^|{}]+)\|([^|{}]+)\}", text):
        plain += text[pos0:m.start()]
        spans.append((len(plain), len(plain) + len(m[1]), m[2]))
        plain += m[1]; pos0 = m.end()
    plain += text[pos0:]
    for rx, rd in FIX:
        for m in rx.finditer(plain):
            if all(m.end() <= a or m.start() >= b for a, b, _ in spans):
                spans.append((*m.span(), rd))
    ms = list(_tok.tokenize(plain, tokenizer.Tokenizer.SplitMode.B))
    out, i, prev = [], 0, ""

    def add(t):
        if isinstance(t, str) and out and isinstance(out[-1], str):
            out[-1] += t
        else:
            out.append(t)

    while i < len(ms):
        m = ms[i]
        fix = next((x for x in spans if x[0] == m.begin()), None)
        if fix:
            k = i
            while k < len(ms) and ms[k].end() < fix[1]:
                k += 1
            if k < len(ms) and ms[k].end() == fix[1]:
                w, base = plain[fix[0]:fix[1]], m.dictionary_form() if k == i else plain[fix[0]:fix[1]]
                proper = int(m.part_of_speech()[1] == "固有名詞")
                add(ruby(w, fix[2]) if w[0] in "一二三四五六七八九十" else [ruby(w, fix[2]), base, fix[2] if base == w else hira(m.reading_form()), base, proper])
                prev += w; i = k + 1
                continue
        i += 1
        s, pos = m.surface(), m.part_of_speech()
        num, prev = re.search(r"[0-9０-９]+$", prev), prev + s
        rt = ruby(s, hira(m.reading_form()).replace("いちせん", "いっせん"))
        if m.dictionary_form() == "言う":
            rt = rt.replace("[ゆ]", "[い]")
        if num and s in COUNTER:  # 斷詞器常把 28日 標成「か」
            rt = f"{s}[{COUNTER[s].get(int(num[0]), COUNTER[s][0])}]"
        content = pos[0] in CONTENT and pos[1] not in ("数詞", "非自立可能") and re.search(r"[ぁ-ゖァ-ヺ一-鿿]", s)
        if pos[0] in ("動詞", "形容詞") and pos[1] == "非自立可能" and re.search(KANJI, s):
            content = True
        base = m.dictionary_form()
        if content and base not in SKIP:
            br = "いう" if base == "言う" else hira("".join(x.reading_form() for x in _tok.tokenize(base)))
            add([rt, base, br, m.normalized_form(), int(pos[1] == "固有名詞")])
        else:
            add(rt)
    return out


def mark(s):
    """整句標音：漢字[讀音]…"""
    return "".join(t if isinstance(t, str) else t[0] for t in tokens(s))


def mark_ja(s):
    """括號裡的中文註解不標音"""
    return "".join(x if x.startswith("（") and not re.search(r"[ぁ-ゖァ-ヺ]", x) else mark(x) for x in re.split(r"(（[^）]*）)", s))


def mark_mixed(s):
    """中日夾雜的接續說明：只標帶送假名、且在字表裡的日文詞"""
    return "".join(ruby(m.surface(), "いう" if m.surface() == "言う" else hira(m.reading_form())) if re.search(KANJI, m.surface()) and m.surface() != "去る" and re.search(r"[ぁ-ゖ]", m.surface()) and (m.dictionary_form() in VOCAB or m.normalized_form() in VOCAB) else m.surface() for m in _tok.tokenize(s, tokenizer.Tokenizer.SplitMode.B))


def level_of(tok):
    return VOCAB.get(tok[1]) or VOCAB.get(tok[3]) or (KANA.get(tok[1]) if not re.search(KANJI, tok[1]) else None)


def grade(paras):
    """最低的級別，使該級以內的字涵蓋 85% 以上的實詞（專有名詞不計）。"""
    ts = [t for p in paras for t in p if isinstance(t, list) and not t[4]]
    if not ts:
        return "N1"
    acc = 0
    for lv in LEVELS:
        acc += sum(level_of(t) == lv for t in ts)
        if acc / len(ts) >= 0.85:
            return lv
    return "N1"


_jm = None


def jmdict():
    """JMdict 英文釋義（字表以外的詞才會用到）。下載失敗時略過。"""
    global _jm
    if _jm is not None:
        return _jm
    _jm = {}
    cache = ROOT / ".cache" / "jmdict.json"
    try:
        if cache.exists():
            _jm = json.loads(cache.read_text(encoding="utf-8"))
            return _jm
        h = dict(UA)
        if os.environ.get("GITHUB_TOKEN"):
            h["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]
        req = urllib.request.Request("https://api.github.com/repos/scriptin/jmdict-simplified/releases/latest", headers=h)
        rel = json.loads(urllib.request.urlopen(req, timeout=30).read())
        url = next(a["browser_download_url"] for a in rel["assets"] if re.match(r"jmdict-eng-\d.*\.(tgz|zip)$", a["name"]))
        raw = get(url, 180)
        if url.endswith(".zip"):
            z = zipfile.ZipFile(io.BytesIO(raw)); data = json.loads(z.read(z.namelist()[0]))
        else:
            t = tarfile.open(fileobj=io.BytesIO(raw)); data = json.load(t.extractfile(next(m for m in t if m.isfile())))
        for w in data["words"]:
            g = "; ".join(x["text"] for s in w["sense"][:2] for x in s["gloss"][:2])
            common = any(k.get("common") for k in w["kanji"] + w["kana"])
            for k in (w["kanji"] or w["kana"]):
                if common or k["text"] not in _jm:
                    _jm[k["text"]] = g[:120]
        cache.parent.mkdir(exist_ok=True)
        cache.write_text(json.dumps(_jm, ensure_ascii=False), encoding="utf-8")
    except Exception as e:  # 沒有英文釋義仍可閱讀
        print("JMdict 略過：", repr(e))
    return _jm


def pack(paras_text):
    """段落文字 → {p: 斷詞段落, lv: 難度, n: 字數, gl: 補充釋義}"""
    ps = [tokens(t) for t in paras_text]
    gl = {}
    for t in (t for p in ps for t in p if isinstance(t, list) and not t[4] and not level_of(t)):
        g = ZH.get(t[1]) or jmdict().get(t[1]) or jmdict().get(t[3])
        if g:
            gl[t[1]] = g
    return {"p": ps, "lv": grade(ps), "n": sum(len(re.sub(r"\{([^|{}]+)\|[^{}]+\}", r"\1", t)) for t in paras_text), "gl": gl}


def dump(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
