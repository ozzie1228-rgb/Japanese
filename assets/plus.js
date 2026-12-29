// =====================================================================
// 擴充模組：前測、今日計畫、間隔複習、閱讀（分級讀物／文學／時事）
// 沿用 index.html 的資料與工具函式（VOCAB、GRAMMAR、GLIST、S、W、rb、esc、btnSpeak …）
// 文章格式：每段是陣列，元素為純字串，或 [標音, 原形, 讀音, 正規形, 專有名詞?]
// =====================================================================
S.srs = S.srs || {}; S.extra = S.extra || {}; S.log = S.log || {}; S.readDone = S.readDone || {}; S.pace = S.pace || 30;

const GAPS = [1, 3, 7, 14, 30, 60, 120];
const PACE = { 15:{ n:8, r:20 }, 30:{ n:15, r:40 }, 60:{ n:30, r:80 } };
const BTN = 'px-5 py-3 rounded-2xl bg-matcha text-white font-bold text-sm', BTN2 = 'px-5 py-3 rounded-2xl bg-sand border border-borderWarm font-bold text-sm';
const CARD = 'bg-card border border-borderWarm rounded-3xl p-5 sm:p-6';
const today = () => dayKey(new Date());
const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return dayKey(d); };
const log = () => S.log[today()] = S.log[today()] || {};
function mark(k, n = 1){ log()[k] = (log()[k] || 0) + n; const ks = Object.keys(S.log).sort(); while (ks.length > 400) delete S.log[ks.shift()]; saveState(); }
const store = { };
async function loadJSON(u){ if (store[u]) return store[u]; const r = await fetch(u, { cache:'no-cache' }); if (!r.ok) throw new Error(r.status); return store[u] = await r.json(); }

// ---------------- 查字 ----------------
const DICT = new Map(), KDICT = new Map();
LEVELS.forEach(l => (VOCAB[l.id] || []).forEach(w => { const o = { w:w[0], r:w[0].endsWith('する') ? w[1] : w[1].replace(/する$/, ''), zh:w[2], lv:l.id }, k = w[0].replace(/[〜～]/g, ''); if (!DICT.has(k)) DICT.set(k, o); if (!KDICT.has(w[1])) KDICT.set(w[1], o); }));
function look(t, gl){ return DICT.get(t[1]) || DICT.get(t[3]) || (!hasKanji(t[1]) && KDICT.get(t[1])) || { w:t[1], r:t[2], zh:(gl || {})[t[1]] || '', lv:null }; }
const srsKey = o => (o.lv || 'X') + ':' + o.w;
// 低於目前級別的字視為學過
function knows(o){ const k = srsKey(o), s = S.srs[k]; if (s) return s.b >= 2; if (S.vbox[k] !== undefined) return S.vbox[k] >= 2; return !!o.lv && LV_INDEX(o.lv) < LV_INDEX(S.level); }
function wordOf(k){ const i = k.indexOf(':'), lv = k.slice(0, i), w = k.slice(i + 1); if (lv === 'X') return S.extra[w] ? { w, ...S.extra[w], lv:null } : null; const v = (VOCAB[lv] || []).find(x => x[0] === w); return v ? { w:v[0], r:v[1], zh:v[2], lv } : null; }
function grade(k, q){ // q：0 忘了、1 記得、2 很熟
  const s = S.srs[k] || { b:-1 }; s.b = q ? Math.min(s.b + q, GAPS.length - 1) : 0; s.d = addDays(q ? GAPS[Math.max(0, s.b)] : 1); S.srs[k] = s;
  if (!k.startsWith('X:')) S.vbox[k] = q ? Math.min(s.b + 1, 4) : 0; saveState();
}
function study(o){ const k = srsKey(o); if (!o.lv) S.extra[o.w] = { r:o.r, zh:o.zh }; if (!S.srs[k]) S.srs[k] = { b:0, d:addDays(1) }; saveState(); }
const dueKeys = () => Object.keys(S.srs).filter(k => S.srs[k].d <= today() && wordOf(k)).sort((a, b) => S.srs[a].d < S.srs[b].d ? -1 : 1);
const hash = s => { let h = 7; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return Math.imul(h ^ (h >>> 15), 2654435761) >>> 0; };
function freshWords(n){ // 打散五十音順序，避免連續背到相似的字
  const had = new Set();   // 同形異音的字共用一張卡
  return (VOCAB[S.level] || []).filter(w => !had.has(w[0]) && had.add(w[0]) && S.vbox[S.level + ':' + w[0]] === undefined && !S.srs[S.level + ':' + w[0]]).sort((a, b) => hash(a[0]) - hash(b[0])).slice(0, n).map(w => ({ w:w[0], r:w[1], zh:w[2], lv:S.level }));
}

// =====================================================================
// 今日計畫
// =====================================================================
const TASKS = () => {
  const L = log(), p = PACE[S.pace], g = GRAMMAR.filter(x => x.lv === S.level), nx = g.find(x => !S.gdone[x.id]), due = dueKeys().length, left = Math.max(0, p.n - (L.new || 0));
  return [
    { ic:'🔁', t:'複習到期的字', d:due ? `${due} 個字等你` : '今天沒有到期的字', ok:!due, go:'startCards("due")', b:'複習' },
    { ic:'📚', t:`學 ${p.n} 個新單字`, d:`${S.level}，今天已學 ${Math.min(L.new || 0, p.n)} 個`, ok:!left || !freshWords(1).length, go:'startCards("new")', b:'開始' },
    { ic:'🧱', t:'一課文法', d:nx ? `下一課：${nx.p}` : `${S.level} 核心課都學完了，接著看完整清單`, ok:!!L.gram, go:nx ? `gramId="${nx.id}";gramMode="core";renderGrammar();switchTab("grammar")` : 'gramMode="list";renderGrammar();switchTab("grammar")', b:'上課' },
    { ic:'📖', t:`讀一篇 ${S.level} 的時事`, d:'附生詞、慣用語、文法和口語說法', ok:!!L.read, go:'readTab="news";openRead()', b:'閱讀' },
    { ic:'💬', t:'標準語和口語，練 5 題', d:'課本怎麼教，日本人平常怎麼說', ok:!!L.reg, go:'startReg()', b:'練習' },
    { ic:'🗣️', t:'開口跟讀一段對話', d:'生活日語。放慢聽一次，再同步念出來', ok:!!L.speak, go:'mark("speak");switchTab("scen")', b:'跟讀' },
    { ic:'🎯', t:'十題測驗', d:'單字、文法、情境、聽力混合', ok:!!L.quiz, go:'startQuiz();switchTab("quiz")', b:'測驗' },
  ];
};
let trial = null, cards = null;
function known(){ let n = 0; LEVELS.forEach(l => (VOCAB[l.id] || []).forEach(w => { if (knows({ w:w[0], lv:l.id })) n++; })); return n; }
function renderToday(){
  const el = $('sec-today'); if (trial) return renderTrial(); if (cards) return renderCards();
  const ts = TASKS(), done = ts.filter(t => t.ok).length, all = LEVELS.reduce((a, l) => a + VOCAB[l.id].length, 0), k = known(), per = PACE[S.pace].n, days = Math.ceil((all - k) / per);
  const end = new Date(); end.setDate(end.getDate() + days);
  const need = !S.place ? `<div class="${CARD} !bg-matchaLight !border-matcha/40">
      <h2 class="text-xl font-bold">先測程度，再排計畫</h2>
      <p class="text-sm mt-2">從 N5 逐級變難，卡關就停，最多 30 題。會測單字和文法，不會就按「不知道」。</p>
      <div class="flex flex-wrap gap-2 mt-4"><button class="${BTN}" onclick="startTrial()">開始前測</button><button class="${BTN2}" onclick="zeroStart()">完全沒學過，從五十音開始</button></div></div>` : '';
  const pl = S.place, planNote = pl ? (pl.zero ? '從五十音開始。假名認得差不多後，就照下面的清單走。' : `前測結果：${pl.lv}，單字 ${pl.v[0]}/${pl.v[1]}、文法 ${pl.g[0]}/${pl.g[1]}。${pl.g[0] / pl.g[1] < pl.v[0] / pl.v[1] ? '文法較弱，每天的文法課別跳過。' : pl.v[0] / pl.v[1] < pl.g[0] / pl.g[1] ? '單字較弱，優先把新字和複習做完。' : '單字和文法差不多，照清單平均前進。'}`) : '';
  el.innerHTML = `${need}
  <div class="${CARD}">
    <div class="flex flex-wrap items-end justify-between gap-3"><div><h2 class="text-xl sm:text-2xl font-bold">${done === ts.length ? '今天全部完成了' : `今天還有 ${ts.length - done} 件事`}</h2>${planNote ? `<p class="text-sm text-sumi/75 mt-1 max-w-xl">${planNote}</p>` : ''}</div>
      <label class="text-sm font-bold">每天 <select onchange="S.pace=+this.value;saveState();renderToday()" class="px-3 py-2 rounded-xl border border-borderWarm bg-card">${[15, 30, 60].map(x => `<option value="${x}" ${x === S.pace ? 'selected' : ''}>${x} 分鐘</option>`).join('')}</select></label></div>
    <div class="mt-4 divide-y divide-borderWarm">${ts.map(t => `<div class="flex items-center gap-3 py-3"><span class="text-xl w-8 text-center">${t.ok ? '✅' : t.ic}</span><div class="flex-1 min-w-0"><div class="font-bold ${t.ok ? 'text-sumi/50' : ''}">${t.t}</div><div class="text-sm text-sumi/70">${esc(t.d)}</div></div><button onclick='${t.go}' class="px-4 py-2 rounded-xl text-sm font-bold ${t.ok ? 'bg-sand text-sumi/60' : 'bg-matcha text-white'}">${t.b}</button></div>`).join('')}</div>
    ${pl && pl.zero && !S.kanaOk ? `<button class="${BTN2} mt-3" onclick="switchTab('kana')">先練五十音</button> <button class="${BTN2} mt-3" onclick="S.kanaOk=1;saveState();renderToday()">我會假名了</button>` : ''}
  </div>
  <div class="${CARD}"><h2 class="text-lg font-bold">從入門到能讀日文文章</h2>
    <div class="space-y-3 mt-4">${LEVELS.map(l => { const w = VOCAB[l.id], n = w.filter(x => knows({ w:x[0], lv:l.id })).length, r = { N5:'短句、訊息、店家對話', N4:'短文、告示、簡單故事', N3:'生活文章、時事標題', N2:'新聞、商務信件', N1:'社論、評論、文學作品' }[l.id];
      return `<div><div class="flex justify-between gap-3 text-sm"><span><strong>${l.id}</strong>　讀得懂：${r}</span><span class="text-sumi/65 whitespace-nowrap">${n.toLocaleString()} / ${w.length.toLocaleString()}</span></div><div class="h-2.5 bg-sand rounded-full overflow-hidden mt-1"><div class="h-full bg-matcha" style="width:${n / w.length * 100}%"></div></div></div>`; }).join('')}</div>
    <p class="text-sm text-sumi/75 mt-4">照每天 ${per} 個新字的速度，大約 ${end.getFullYear()} 年 ${end.getMonth() + 1} 月會把 N1 以內的字都學過一輪。閱讀能力靠大量讀，說得流利則要找真人對話，這個網站無法代替。</p>
    ${pl ? `<button class="mt-3 text-sm font-bold text-matcha underline min-h-[44px]" onclick="startTrial()">重新做前測</button>` : ''}
  </div>`;
}
function zeroStart(){ S.place = { zero:1, lv:'N5', t:Date.now() }; saveState(); setLevel('N5'); switchTab('kana'); }

// ---------------- 前測：每級單字 3、文法 3，答對 4 題以上才升級 ----------------
function trialSet(lv){
  const vl = VOCAB[lv], v = shuffle(vl).slice(0, 3).map(w => ({ k:'v', jp:w[0], sub:LV_INDEX(lv) < 2 && hasKanji(w[0]) ? w[1] : '', o:[w[2], ...shuffle(vl.filter(x => x[2] !== w[2])).slice(0, 3).map(x => x[2])] }));
  const g = shuffle(GRAMMAR.filter(x => x.lv === lv)).slice(0, 3).map(x => ({ k:'g', jp:x.q.s, o:x.q.o }));
  return [...v, ...g].map(q => ({ ...q, lv, ord:shuffle(q.o.map((_, i) => i)) }));
}
function startTrial(){ trial = { at:0, q:trialSet('N5'), i:0, a:[] }; switchTab('today'); }
function renderTrial(){
  const q = trial.q[trial.i];
  $('sec-today').innerHTML = `<div class="${CARD} max-w-2xl mx-auto space-y-5"><div class="flex justify-between text-sm font-bold"><span class="text-matcha">前測・${q.lv}　${q.k === 'v' ? '單字' : '文法'}</span><span>第 ${trial.i + 1} 題</span></div>
    <div><p class="text-sm text-sumi/70 mb-2">${q.k === 'v' ? '這個字是什麼意思？' : '選出適合填入空格的答案：'}</p><div lang="ja" class="text-2xl font-bold leading-loose">${rb(q.jp)}</div>${q.sub ? `<div lang="ja" class="text-matcha font-bold">${esc(q.sub)}</div>` : ''}</div>
    <div class="grid gap-2.5">${q.ord.map(i => `<button ${q.k === 'g' ? 'lang="ja"' : ''} onclick="answerTrial(${i === 0 ? 1 : 0})" class="text-left px-4 py-3 rounded-2xl border border-borderWarm hover:border-matcha font-bold">${rb(q.o[i])}</button>`).join('')}</div>
    <div class="flex justify-between"><button class="${BTN2}" onclick="answerTrial(0)">不知道</button><button class="text-sm text-sumi/60 min-h-[44px]" onclick="trial=null;renderToday()">先離開</button></div></div>`;
}
function answerTrial(ok){
  trial.a.push(ok); trial.i++;
  if (trial.i === trial.q.length) {
    const s = trial.a.slice(-6).reduce((a, b) => a + b, 0);
    if (s >= 4 && trial.at < 4) { trial.at++; trial.q.push(...trialSet(LEVELS[trial.at].id)); }
    else { const sc = k => { const r = trial.q.map((q, i) => [q.k, trial.a[i]]).filter(x => x[0] === k); return [r.reduce((a, x) => a + x[1], 0), r.length]; };
      const lv = LEVELS[trial.at].id; S.place = { lv, v:sc('v'), g:sc('g'), t:Date.now() }; trial = null; saveState(); setLevel(lv); showToast(`建議從 ${lv} 開始`, '🎯'); }
  }
  renderToday(); window.scrollTo(0, 0);
}

// ---------------- 字卡：新字與到期複習 ----------------
function startCards(mode){
  const p = PACE[S.pace], q = mode === 'new' ? freshWords(Math.max(0, p.n - (log().new || 0)) || 5) : dueKeys().slice(0, p.r).map(wordOf);
  if (!q.length) { showToast(mode === 'new' ? `${S.level} 的新字都學過了，可以升級` : '今天沒有到期的字', '✅'); return; }
  cards = { mode, q, i:0, flip:false, n:q.length }; switchTab('today');
}
function renderCards(){
  const c = cards, el = $('sec-today');
  if (c.i >= c.q.length) { cards = null; showToast(c.mode === 'new' ? '新字學完了，明天會再考你' : '複習完成', '🎉'); return renderToday(); }
  const o = c.q[c.i], show = c.mode === 'new' && !c.q[c.i].again || c.flip;
  el.innerHTML = `<div class="max-w-md mx-auto space-y-4"><div class="flex justify-between text-sm font-bold"><span class="text-matcha">${c.mode === 'new' ? '新單字' : '複習'}　${o.lv || '自選'}</span><span>${c.i + 1} / ${c.q.length}</span></div>
    <div class="bg-card border-2 border-matcha/40 rounded-3xl min-h-[260px] p-6 flex flex-col items-center justify-center text-center gap-3">
      <div lang="ja" class="text-4xl font-bold leading-loose">${show || W.furigana ? vRuby([o.w, o.r]) : esc(o.w)}</div>
      ${show ? `<div class="text-xl font-bold">${esc(o.zh) || '（沒有釋義）'}</div>${W.romaji ? `<div class="text-sm text-matcha">${toRomaji(o.r.replace(/[〜～]/g, ''))}</div>` : ''}${btnSpeak(vSpeak([o.w, o.r]))}` : `<div class="text-sm text-sumi/60">${W.furigana ? '先說出意思，再看答案' : '先說出讀音和意思，再看答案'}</div>`}</div>
    ${show ? (c.mode === 'new' && !o.again ? `<div class="grid grid-cols-2 gap-3"><button class="${BTN2}" onclick="cardGo(2)">早就會了</button><button class="${BTN}" onclick="cardGo(1)">記一下，下一個</button></div>`
      : `<div class="grid grid-cols-3 gap-2"><button class="${BTN2} !text-terracotta" onclick="cardGo(0)">忘了</button><button class="${BTN2}" onclick="cardGo(1)">記得</button><button class="${BTN}" onclick="cardGo(2)">很熟</button></div>`)
      : `<button class="${BTN} w-full" onclick="cards.flip=true;renderCards()">看答案</button>`}
    <button class="w-full text-sm text-sumi/60 min-h-[44px]" onclick="cards=null;renderToday()">先到這裡</button></div>`;
}
function cardGo(q){
  const c = cards, o = c.q[c.i], k = srsKey(o);
  if (c.mode === 'new' && !o.again) { mark('new'); if (q === 2) { S.srs[k] = { b:3, d:addDays(14) }; S.vbox[k] = 4; saveState(); } else { S.srs[k] = { b:0, d:addDays(1) }; S.vbox[k] = 0; saveState(); c.q.push({ ...o, again:1 }); } }
  else if (c.mode === 'new') { if (!q) c.q.push(o); else { S.vbox[k] = 1; saveState(); } }   // 當天回想，間隔從明天起算
  else { if (!o.again) { grade(k, q); mark('rev'); } if (!q) c.q.push({ ...o, again:1 }); }
  c.i++; c.flip = false; renderCards();
}

// =====================================================================
// 閱讀：分級讀物／文學／時事
// =====================================================================
let readTab = 'news', art = null, hiNew = true, newsDay = null;
function openRead(){ art = null; switchTab('read'); }
const cover = a => { let k = 0, n = 0; a.p.forEach(p => p.forEach(t => { if (Array.isArray(t) && !t[4]) { n++; if (knows(look(t, a.gl))) k++; } })); return n ? Math.round(k / n * 100) : 0; };
const plainOf = p => p.map(t => raw(Array.isArray(t) ? t[0] : t)).join('');
const inline = ts => ts.map(t => rb(Array.isArray(t) ? t[0] : t)).join('');
const lvTag = lv => `<span class="text-xs font-bold px-2 py-0.5 rounded-full bg-matchaLight text-matcha">${lv}</span>`;
async function renderRead(){
  const el = $('sec-read'); if (art) return renderArticle();
  const tabs = [['news', '日本時事'], ['graded', '分級短文'], ['lit', '文學作品']];
  const head = `<div class="flex flex-wrap items-center gap-2">${tabs.map(([k, n]) => `<button onclick="readTab='${k}';renderRead()" class="px-4 py-2 rounded-2xl text-sm font-bold border ${readTab === k ? 'bg-matcha text-white border-matcha' : 'bg-card border-borderWarm'}">${n}</button>`).join('')}</div>`;
  const at = readTab; el.innerHTML = head + `<p class="py-8 text-sumi/60">載入中…</p>`;
  let body;
  try { body = await ({ graded:listGraded, news:listNews, lit:listLit })[at](); }
  catch (e) { body = `<div class="${CARD}"><p class="font-bold">${location.protocol === 'file:' ? '請從網站開啟，直接開檔案無法載入文章。' : '這裡暫時沒有內容。'}</p><p class="text-sm text-sumi/70 mt-1">文章由 GitHub Actions 每天更新，第一次執行完成後就會出現。</p></div>`; }
  if (readTab === at && !art) el.innerHTML = head + body;
}
const row = (go, title, sub, right, done) => `<button onclick='${go}' class="w-full text-left bg-card border border-borderWarm hover:border-matcha rounded-2xl p-4 flex items-center justify-between gap-3"><div class="min-w-0"><div lang="ja" class="font-bold text-lg leading-loose">${done ? '✅ ' : ''}${title}</div><div class="text-sm text-sumi/70">${sub}</div></div><div class="shrink-0 text-right text-sm">${right}</div></button>`;
async function listGraded(){
  const r = (await loadJSON('data/readings.json')).filter(x => x.lv === S.level);
  return `<h3 class="font-bold text-lg">${S.level} 短文</h3><div class="grid md:grid-cols-2 gap-3">${r.map(x => row(`openArt("graded","${x.id}")`, inline(x.tt), `${esc(x.title_zh)}・${x.n} 字`, `認得 ${cover(x)}%`, S.readDone['g:' + x.id])).join('')}</div>`;
}
async function listNews(){
  const lv = S.level, list = await loadJSON(`data/levels/${lv}.json`), days = [...new Set(list.map(a => a.date))];
  let more = '';
  try { more = await listRaw(lv); } catch (e) {}
  return `<div><h3 class="font-bold text-lg">${lv} 程度的日本時事</h3><p class="text-sm text-sumi/70 mt-1">依日文新聞改寫成 ${lv} 的字和句型。想看其他難度，切換上方的級別。</p></div>
    ${days.map(d => `<h4 class="font-bold text-matcha">${esc(d)}</h4><div class="grid md:grid-cols-2 gap-3">${list.filter(a => a.date === d).map(a => row(`openArt("lv","${esc(a.id)}")`, inline(a.tt), `${esc(a.title_zh)}・${a.n} 字`, `認得 ${cover(a)}%`, S.readDone['v:' + a.date + a.id])).join('')}</div>`).join('') || '<p>這一級還沒有文章。</p>'}${more}`;
}
function levelOf(ts){ // 85% 以上的字落在該級以內
  const c = ts.filter(t => Array.isArray(t) && !t[4]).map(t => look(t, {}).lv); let k = 0;
  for (const l of LEVELS) { k += c.filter(x => x === l.id).length; if (c.length && k / c.length >= .85) return l.id; } return 'N1';
}
async function listRaw(lv){ // 未改寫的原文與 NHK 標題，也只列出同級的
  const ix = await loadJSON('data/news/index.json'); newsDay = newsDay || ix.days[0].d;
  const n = await loadJSON(`data/news/${newsDay}.json`), heads = n.heads.map((h, i) => [h, i]).filter(([h]) => levelOf(h.t) === lv), cats = [...new Set(heads.map(([h]) => h.cat))], arts = n.articles.map((a, i) => [a, i]).filter(([a]) => a.lv === lv);
  return `${arts.length ? `<h3 class="font-bold text-lg pt-3">未改寫的原文</h3><div class="grid md:grid-cols-2 gap-3">${arts.map(([a, i]) => row(`openArt("news",${i})`, inline(a.tt), `${esc(a.name)}・${esc(a.date)}・${a.n} 字`, `認得 ${cover(a)}%`, S.readDone['n:' + a.url])).join('')}</div>` : ''}
    ${heads.length ? `<div class="${CARD}"><h3 class="font-bold text-lg">NHK 標題</h3><p class="text-sm text-sumi/70 mt-1">標題常省略助詞和句尾。點字查意思，內文請到 NHK 閱讀（可能需要登入或收信契約）。</p>${cats.map(c => `<h4 class="font-bold text-matcha mt-4">${esc(c)}</h4>${heads.filter(([h]) => h.cat === c).map(([h, i]) => `<div class="flex items-start gap-2 py-2 border-b border-borderWarm/70"><p lang="ja" class="flex-1 leading-loose">${words(h.t, {}, 'h' + i)}</p>${btnSpeak(plainOf(h.t))}<a class="text-sm text-matcha underline py-1.5" href="${/^https?:/.test(h.url) ? esc(h.url) : '#'}" target="_blank" rel="noopener">原文</a></div>`).join('')}`).join('')}</div>` : ''}`;
}
async function listLit(){
  if (S.level !== 'N1') return `<div class="${CARD}"><p class="font-bold">文學作品是 N1 程度</p><p class="text-sm text-sumi/70 mt-1">你現在是 ${S.level}，先讀同級的時事和短文。想先挑戰，把上方級別切到 N1。</p></div>`;
  const d = await loadJSON('data/lit/index.json'); if (!d.length) throw 0;
  return `<p class="text-sm text-sumi/75">著作權已過期的日本近代短篇，出自青空文庫。用字較舊，難度約 N1。</p><div class="grid md:grid-cols-2 gap-3">${d.map(w => { const n = Array.from({ length:w.parts }, (_, i) => S.readDone[`l:${w.id}:${i}`]).filter(Boolean).length; return row(`openArt("lit","${w.id}",${Math.min(n, w.parts - 1)})`, rb(w.rt || w.title), `<span lang="ja">${rb(w.ra || w.author)}</span>・${esc(w.zh)}`, `${w.n.toLocaleString()} 字<br>${n} / ${w.parts} 段`, n === w.parts); }).join('')}</div>`;
}
async function openArt(kind, id, part = 0){
  try {
    if (kind === 'graded') { const a = (await loadJSON('data/readings.json')).find(x => x.id === id); art = { ...a, key:'g:' + id, by:'本站撰寫的分級讀物' }; }
    else if (kind === 'lv') { const a = (await loadJSON(`data/levels/${S.level}.json`)).find(x => x.id === id); art = { ...a, key:'v:' + a.date + a.id, by:`依「${a.src}」的內容改寫成 ${a.lv} 程度（${a.lic}），${a.auto ? '由開源 AI 模型自動改寫，未經人工校對' : '改寫與解說由 AI 撰寫'}。` }; }
    else if (kind === 'news') { const a = (await loadJSON(`data/news/${newsDay}.json`)).articles[id]; art = { ...a, key:'n:' + a.url, by:`出典：${a.name}（${a.lic}）。加上標音與段落節錄，由本站加工。` }; }
    else { const w = await loadJSON(`data/lit/${id}.json`); art = { ...w.parts[part], key:`l:${id}:${part}`, tt:[(w.rt || w.title) + (w.parts.length > 1 ? `（${part + 1} / ${w.parts.length}）` : '')], url:w.url, by:`${w.author}。底本：青空文庫。`, next:part + 1 < w.parts.length ? [id, part + 1] : null }; }
  } catch (e) { showToast('文章載入失敗，請稍後再試', '⚠️'); return; }
  renderRead(); window.scrollTo(0, 0);
}
// 每個實詞都是可點的按鈕；W0 登錄表記住點到哪個字
let W0 = {};
function words(ts, gl, pre){ return ts.map((t, i) => { if (!Array.isArray(t)) return rb(t); const id = pre + '-' + i; W0[id] = [t, gl]; const o = look(t, gl), u = hiNew && !t[4] && !knows(o); return `<span role="button" tabindex="0" data-w="${id}" class="cursor-pointer rounded ${u ? 'border-b-2 border-terracotta/60' : ''}">${rb(t[0])}</span>`; }).join(''); }
function patterns(a){ // 對照完整文法清單，找出文中出現的句型
  const txt = a.p.map(plainOf).join('\n'), hit = [];
  LEVELS.slice(1).forEach(l => (GLIST[l.id] || []).forEach(g => { const cores = raw(g[0]).replace(/（.*?）/g, '').split(/[／/]/).map(s => s.replace(/[〜～\s]/g, '')).filter(s => s.length >= 3 && !/[A-Za-z＋]/.test(s)); const c = cores.find(c => txt.includes(c)); if (c) hit.push([l.id, g, c]); }));
  return hit.sort((x, y) => LV_INDEX(y[0]) - LV_INDEX(x[0])).slice(0, 8);
}
function renderArticle(){
  const a = art, ps = a.p, zh = a.zh;
  $('sec-read').innerHTML = `<button onclick="art=null;renderRead()" class="text-sm font-bold text-matcha min-h-[44px]">← 回到列表</button>
  <article class="${CARD} max-w-3xl"><div class="flex flex-wrap items-center gap-2 mb-2">${lvTag(a.lv)}<span class="text-sm text-sumi/70">你認得 ${cover(a)}% 的字</span></div>
    <h2 lang="ja" class="text-2xl font-bold leading-loose">${inline(a.tt)}</h2>
    <div class="flex flex-wrap gap-2 my-3"><button onclick="toggleWheel('furigana')" class="px-3 py-2 rounded-xl text-sm font-bold border border-borderWarm ${W.furigana ? 'bg-matchaLight' : ''}">標音${W.furigana ? '開' : '關'}</button><button onclick="hiNew=!hiNew;renderArticle()" class="px-3 py-2 rounded-xl text-sm font-bold border border-borderWarm ${hiNew ? 'bg-matchaLight' : ''}">標出生字</button></div>
    <div class="space-y-5">${ps.map((p, i) => `<div class="flex gap-2 items-start"><div class="flex-1 min-w-0"><p lang="ja" class="text-lg leading-[2.3]">${words(p, a.gl, i)}</p>${zh ? `<details class="mt-1"><summary class="text-sm text-matcha font-bold cursor-pointer">對照中文</summary><p class="text-sm mt-1">${esc(zh[i])}</p></details>` : ''}</div>${btnSpeak(plainOf(p), 0.9)}</div>`).join('')}</div>
    <p class="text-xs text-sumi/60 mt-6">${esc(a.by)}${a.url ? ` <a class="underline" href="${/^https?:/.test(a.url) ? esc(a.url) : '#'}" target="_blank" rel="noopener">看原文</a>` : ''}</p>
  </article>
  ${studyPanel(a)}
  <div class="${CARD} max-w-3xl" id="aq"></div>`;
  a.qs = a.qs || makeQs(a); renderAq();
}
// 讀後學習：生詞、慣用語、文法、標準語與口語。時事改寫稿有寫好的解說，其他文章由字表和文法清單自動整理
function autoVocab(a){ const seen = new Set(), out = []; a.p.forEach(p => p.forEach(t => { if (!Array.isArray(t) || t[4]) return; const o = look(t, a.gl); if (o.zh && !seen.has(o.w) && (!o.lv || LV_INDEX(o.lv) >= LV_INDEX(a.lv) || !knows(o))) { seen.add(o.w); out.push(o); } })); return out.slice(0, 20); }
const vocabOf = a => a.words = a.words || (a.vocab ? a.vocab.map(([m, w, r, zh]) => ({ m, ...(DICT.get(w) || { w, r, lv:null }), zh })) : autoVocab(a));
function studyPanel(a){
  const v = vocabOf(a), box = (t, b) => `<div class="${CARD} max-w-3xl"><h3 class="font-bold text-lg">${t}</h3>${b}</div>`;
  const g = a.grammar ? a.grammar : patterns(a).map(([lv, x]) => [x[0], x[1], '接續：' + x[2], x[3], x[4]]);
  return (v.length ? box('生詞', `<button class="${BTN2} mt-3" onclick="studyAll()">全部加入複習</button><div class="divide-y divide-borderWarm mt-2">${v.map((o, i) => `<div class="flex items-center gap-3 py-2.5"><div class="flex-1 min-w-0"><span lang="ja" class="text-lg font-bold leading-loose">${o.m ? rb(o.m) : vRuby([o.w, o.r])}</span><span class="ml-3">${esc(o.zh)}</span></div>${btnSpeak(o.r)}${S.srs[srsKey(o)] ? '<span class="text-xs text-matcha font-bold w-14 text-center">已加入</span>' : `<button class="text-sm font-bold text-matcha underline w-14 min-h-[44px]" onclick="study(vocabOf(art)[${i}]);keepScroll()">加入</button>`}</div>`).join('')}</div>`) : '')
    + (a.idioms ? box('慣用語', a.idioms.map(([w, zh, n]) => `<div class="mt-3"><strong lang="ja" class="text-lg leading-loose">${rb(w)}</strong>　${esc(zh)}<p class="text-sm text-sumi/75">${esc(n)}</p></div>`).join('')) : '')
    + (g.length ? box('文法', g.map(([p, m, n, e, zh]) => `<div class="mt-4"><strong lang="ja" class="text-lg leading-loose text-matcha">${rb(p)}</strong>　<strong>${esc(m)}</strong><p class="text-sm text-sumi/75">${esc(n)}</p><p lang="ja" class="leading-loose mt-1">${rb(e)}</p><p class="text-sm">${esc(zh)}</p></div>`).join('') + (a.grammar ? '' : '<p class="text-xs text-sumi/60 mt-3">以文字比對找出，例句取自文法清單，偶爾會誤認。</p>')) : '')
    + (a.talk ? box('新聞這樣寫，日本人這樣說', a.talk.map(([st, c, n]) => `<div class="grid sm:grid-cols-2 gap-x-4 gap-y-1 mt-4"><div><span class="text-xs text-sumi/60">標準語</span><p lang="ja" class="leading-loose">${rb(st)}</p></div><div><span class="text-xs text-terracotta font-bold">口語</span><p lang="ja" class="font-bold leading-loose">${rb(c)}</p></div><p class="sm:col-span-2 text-sm text-sumi/75">${esc(n)}</p></div>`).join('')) : '');
}
function keepScroll(){ const y = scrollY; renderArticle(); scrollTo(0, y); }
function studyAll(){ vocabOf(art).forEach(study); keepScroll(); showToast('生詞都加入複習了，明天開始考你', '📌'); }
function makeQs(a){
  const out = (a.q || []).map(q => ({ h:rb(q.q), ja:1, o:q.o, a:q.a }));
  const pool = vocabOf(a).map(o => ({ o, u:!knows(o) }));
  shuffle(pool).sort((x, y) => y.u - x.u).slice(0, 4).forEach(({ o }) => { const d = shuffle((VOCAB[o.lv || S.level] || []).filter(w => w[2] !== o.zh && w[0] !== o.w)).slice(0, 2).map(w => w[2]); out.push({ h:o.m ? rb(o.m) : vRuby([o.w, o.r]), tip:'這個字在文中是什麼意思？', o:[o.zh, ...d], a:`${o.r}：${o.zh}`, k:o }); });
  return out.map(q => ({ ...q, ord:shuffle(q.o.map((_, i) => i)) }));
}
function renderAq(){
  const a = art, n = a.qs.length, d = a.qs.filter(q => q.got !== undefined).length;
  $('aq').innerHTML = `<h3 class="font-bold text-lg">讀懂了嗎？</h3><div class="space-y-6 mt-4">${a.qs.map((q, i) => `<div><p class="text-sm text-sumi/70">${q.tip || '根據文章選出答案：'}</p><p lang="ja" class="font-bold leading-loose">${q.h}</p><div class="grid gap-2 mt-2">${q.ord.map(j => `<button ${q.got !== undefined ? 'disabled' : ''} onclick="answerAq(${i},${j})" ${q.ja ? 'lang="ja"' : ''} class="text-left px-4 py-2.5 rounded-xl border font-bold leading-loose ${q.got === undefined ? 'border-borderWarm hover:border-matcha' : j === 0 ? 'bg-matcha text-white border-matcha' : j === q.got ? 'border-terracotta text-terracotta line-through' : 'border-borderWarm text-sumi/50'}">${rb(q.o[j])}</button>`).join('')}</div>${q.got !== undefined ? `<p class="text-sm mt-2">${esc(q.a)}</p>` : ''}</div>`).join('')}</div>
    ${d === n ? `<div class="mt-6 flex flex-wrap items-center gap-3"><p class="font-bold">答對 ${a.qs.filter(q => q.got === 0).length} / ${n}。答錯的字已加入複習。</p>${a.next ? `<button class="${BTN}" onclick="openArt('lit','${a.next[0]}',${a.next[1]})">讀下一段</button>` : ''}<button class="${BTN2}" onclick="art=null;renderRead()">回到列表</button></div>` : ''}`;
}
function answerAq(i, j){ const q = art.qs[i]; if (q.got !== undefined) return; q.got = j; if (j && q.k) study(q.k); if (art.qs.every(x => x.got !== undefined) && !art.logged) { art.logged = 1; S.readDone[art.key] = today(); mark('read'); } renderAq(); }

// ---------------- 查字卡 ----------------
function openWord(id){
  const [t, gl] = W0[id], o = look(t, gl), k = srsKey(o), m = $('word-sheet');
  m.innerHTML = `<div class="max-w-xl mx-auto p-5"><div class="flex items-start justify-between gap-3"><div><div lang="ja" class="text-2xl font-bold leading-loose">${vRuby([o.w, o.r])}</div><div class="text-lg">${t[4] && !o.zh ? '專有名詞' : esc(o.zh) || '字表沒有收錄這個字'}</div><div class="text-sm text-sumi/65 mt-1">${o.lv ? o.lv + ' 單字' : t[4] ? '' : 'JLPT 字表外'}</div></div><div class="flex gap-2">${btnSpeak(o.r)}<button aria-label="關閉" onclick="closeWord()" class="w-9 h-9 rounded-full bg-sand font-bold">✕</button></div></div>
    <div class="flex flex-wrap gap-2 mt-3">${S.srs[k] ? '<span class="text-sm font-bold text-matcha py-2">已在複習清單</span>' : o.zh ? `<button class="${BTN}" onclick="study(look(...W0['${id}']));closeWord();showToast('已加入複習，明天會考你','📌')">加入複習</button>` : ''}
    ${o.lv && !knows(o) ? `<button class="${BTN2}" onclick="S.srs['${esc(k)}']={b:3,d:addDays(14)};S.vbox['${esc(k)}']=4;saveState();closeWord();renderRead()">我認得這個字</button>` : ''}<a class="${BTN2}" href="https://jisho.org/search/${encodeURIComponent(o.w)}" target="_blank" rel="noopener">查 Jisho 字典</a></div></div>`;
  m.classList.remove('hidden');
}
function closeWord(){ $('word-sheet').classList.add('hidden'); }
document.addEventListener('click', e => { const w = e.target.closest('[data-w]'); if (w) openWord(w.dataset.w); else if (!e.target.closest('#word-sheet')) closeWord(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeWord(); if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.w) { e.preventDefault(); openWord(e.target.dataset.w); } });

// ---------------- 進度匯出／匯入（換裝置用） ----------------
function exportProgress(){ const u = URL.createObjectURL(new Blob([JSON.stringify(S)], { type:'application/json' })), a = document.createElement('a'); a.href = u; a.download = `kotonoha-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
async function importProgress(inp){ try { const j = JSON.parse(await inp.files[0].text()); if (!j || typeof j.vbox !== 'object' || !Array.isArray(j.visits)) throw 0; Object.assign(S, j); saveState(); location.reload(); } catch (e) { showToast('這不是 Kotonoha 的進度檔', '⚠️'); } inp.value = ''; }

// =====================================================================
// 標準語與口語
// =====================================================================
const CONTRACT = [['〜ている','〜てる','食[た]べている → 食[た]べてる'],['〜てしまう','〜ちゃう／〜じゃう','飲[の]んでしまう → 飲[の]んじゃう'],['〜ておく','〜とく','買[か]っておく → 買[か]っとく'],['〜なければ','〜なきゃ','行[い]かなければ → 行[い]かなきゃ'],['〜なくては','〜なくちゃ','寝[ね]なくては → 寝[ね]なくちゃ'],['〜ては／〜では','〜ちゃ／〜じゃ','見[み]てはだめ → 見[み]ちゃだめ'],['〜という／〜とは','〜って','林[りん]さんという人[ひと] → 林[りん]さんって人[ひと]'],['〜のだ／〜のです','〜んだ／〜んです','好[す]きなのだ → 好[す]きなんだ'],['〜らない','〜んない','わからない → わかんない'],['それは／これは','そりゃ／こりゃ','それはそうだ → そりゃそうだ'],['すごい（形容詞語尾 〜い）','〜え／促音','すごい → すげえ、高[たか]い → たっか'],['は・が・を','（省略）','ご飯[はん]を食[た]べた → ご飯[はん]食[た]べた']];
const SLANG = [['推[お]し','最喜歡的偶像或角色'],['コスパ','性價比'],['ドタキャン','臨時取消'],['サボる','蹺課、偷懶'],['ググる','上網搜尋'],['レンチン','用微波爐加熱'],['ハマる','沉迷'],['へこむ','沮喪'],['ドン引[び]き','傻眼、倒彈'],['テンション','情緒、興致'],['バイト','打工'],['おごる','請客'],['ぶっちゃけ','老實說'],['詰[つ]んだ','完蛋了'],['バズる','爆紅'],['空気[くうき]を読[よ]む','察言觀色'],['爆睡[ばくすい]','睡死'],['ワンチャン','搞不好有機會'],['エモい','令人感動、有感觸'],['チャリ','腳踏車']];
let regQ = null, rq = '';
async function renderReg(){
  const el = $('sec-reg'); if (regQ) return renderRegQ();
  let d; try { d = await loadJSON('data/register.json'); } catch (e) { el.innerHTML = '<p>載入失敗，請重新整理。</p>'; return; }
  el.innerHTML = `<div class="${CARD}"><h2 class="text-xl sm:text-2xl font-bold">課本這樣教，日本人這樣說</h2><p class="text-sm text-sumi/75 mt-1">同一個意思，考試考標準語，朋友聊天說口語，對長輩和客戶又是另一種。下面是 ${S.level} 該會的說法。</p>
    <div class="flex flex-wrap gap-2 mt-4"><button class="${BTN}" onclick="startReg()">練 5 題</button><input id="reg-q" value="${esc(rq)}" oninput="rq=this.value;regList()" placeholder="搜尋全部級別" aria-label="搜尋說法" class="flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-borderWarm bg-card"></div></div>
    <div id="reg-list" class="space-y-3"></div>
    <details class="${CARD}"><summary class="font-bold text-lg cursor-pointer">口語縮短規則（不分級）</summary><p class="text-sm text-sumi/75 mt-2">聽不懂日劇，多半是因為這些縮短。</p>${CONTRACT.map(([a, b, e]) => `<div class="grid grid-cols-2 sm:grid-cols-3 gap-x-4 py-2.5 border-b border-borderWarm/70"><span lang="ja">${rb(a)}</span><strong lang="ja" class="text-terracotta">${rb(b)}</strong><span lang="ja" class="col-span-2 sm:col-span-1 text-sm leading-loose">${rb(e)}</span></div>`).join('')}</details>
    <details class="${CARD}"><summary class="font-bold text-lg cursor-pointer">課本少教的流行語（不分級）</summary><div class="grid sm:grid-cols-2 gap-x-6 mt-2">${SLANG.map(([a, z]) => `<div class="flex justify-between gap-3 py-2 border-b border-borderWarm/70"><strong lang="ja" class="leading-loose">${rb(a)}</strong><span>${esc(z)}</span></div>`).join('')}</div></details>`;
  regList();
}
function regList(){
  const q = rq.trim(), d = store['data/register.json'].filter(x => q ? [x.s, x.zh, x.n, raw(x.std), raw(x.cas), raw(x.pol), kanaOf(x.std), kanaOf(x.cas)].join(' ').includes(q) : x.lv === S.level);
  const col = (n, t, c) => `<div><span class="text-xs font-bold ${c}">${n}</span><div class="flex items-start gap-2"><p lang="ja" class="flex-1 text-lg font-bold leading-loose">${rb(t)}</p>${btnSpeak(t)}</div></div>`;
  $('reg-list').innerHTML = d.map(x => `<div class="${CARD}"><p class="text-sm font-bold">${q ? lvTag(x.lv) + ' ' : ''}${esc(x.s)}　<span class="font-normal text-sumi/70">${esc(x.zh)}</span></p><div class="grid md:grid-cols-3 gap-x-5 gap-y-2 mt-2">${col('標準語（課本、檢定）', x.std, 'text-matcha')}${col('日本人平常說', x.cas, 'text-terracotta')}${col('對長輩、職場', x.pol, 'text-sumi/60')}</div><p class="text-sm text-sumi/75 mt-2">${esc(x.n)}</p></div>`).join('') || '<p>找不到符合的說法。</p>';
}
async function startReg(){
  let d; try { d = (await loadJSON('data/register.json')).filter(x => x.lv === S.level); } catch (e) { showToast('載入失敗，請稍後再試', '⚠️'); return; }
  regQ = { i:0, ok:0, q:shuffle(d).slice(0, 5).map((x, i) => { const k = i % 2 ? 'pol' : 'cas', o = [x[k], ...shuffle(d.filter(y => y !== x && y[k] !== x[k])).slice(0, 2).map(y => y[k])]; return { x, k, o, ord:shuffle([0, 1, 2]) }; }) };
  switchTab('reg');
}
function renderRegQ(){
  const r = regQ, el = $('sec-reg');
  if (r.i >= r.q.length) { mark('reg'); const ok = r.ok; regQ = null; showToast(`答對 ${ok} / 5`, '💬'); return renderReg(); }
  const q = r.q[r.i], x = q.x, d = q.got !== undefined;
  el.innerHTML = `<div class="${CARD} max-w-2xl mx-auto space-y-4"><div class="flex justify-between text-sm font-bold"><span class="text-matcha">${x.lv}・${esc(x.s)}</span><span>${r.i + 1} / 5</span></div>
    <div><span class="text-xs text-sumi/60">標準語</span><p lang="ja" class="text-2xl font-bold leading-loose">${rb(x.std)}</p></div><p class="font-bold">${q.k === 'cas' ? '和朋友聊天時，日本人會怎麼說？' : '對長輩或在職場，該怎麼說？'}</p>
    <div class="grid gap-2.5">${q.ord.map(j => `<button lang="ja" ${d ? 'disabled' : ''} onclick="regQ.q[regQ.i].got=${j};if(!${j})regQ.ok++;renderRegQ()" class="text-left px-4 py-3 rounded-2xl border font-bold leading-loose ${!d ? 'border-borderWarm hover:border-matcha' : j === 0 ? 'bg-matcha text-white border-matcha' : j === q.got ? 'border-terracotta text-terracotta line-through' : 'border-borderWarm text-sumi/50'}">${rb(q.o[j])}</button>`).join('')}</div>
    ${d ? `<p class="text-sm">${esc(x.zh)}　${esc(x.n)}</p><div class="flex gap-2 items-center"><button class="${BTN}" onclick="regQ.i++;renderRegQ()">${r.i < 4 ? '下一題' : '完成'}</button>${btnSpeak(q.o[0])}</div>` : ''}
    <button class="text-sm text-sumi/60 min-h-[44px]" onclick="regQ=null;renderReg()">先離開</button></div>`;
}

// =====================================================================
// 全站標音：原有課程中沒有標音的日文，依 furi.js 補上假名
// =====================================================================
function addFuri(root){
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), todo = []; let n;
  while (n = w.nextNode()) { const p = n.parentElement; if (!p || !/[㐀-鿿々]/.test(n.data) || p.closest('ruby,script,option,select,textarea')) continue;
    if (p.closest('[lang=ja]')) { const k = n.data.trim(); if (FURI[k]) todo.push([n, n.data.replace(k, () => '\u0001'), [FURI[k]]]); }
    else if (n.data.includes('「')) { const got = []; const t = n.data.replace(/「([^「」]*)」/g, (m, x) => FURI[x] ? (got.push(FURI[x]), '「\u0001」') : m); if (got.length) todo.push([n, t, got]); } }
  todo.forEach(([n, t, got]) => { const s = document.createElement('span'); s.innerHTML = t.split('\u0001').map((x, i) => esc(x) + (i < got.length ? `<span lang="ja">${rb(got[i])}</span>` : '')).join(''); n.replaceWith(s); });
}
if (typeof FURI === 'object') { let q = false; new MutationObserver(() => { if (q) return; q = true; requestAnimationFrame(() => { q = false; addFuri($('main')); }); }).observe($('main'), { childList:true, subtree:true }); }
