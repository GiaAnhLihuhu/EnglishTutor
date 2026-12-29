import { h, show, say, speaker, toast } from "./ui.js";
import { store, local, OFF } from "./store.js";
import { localDay, shuffle } from "./engine.js";
import { rate, feed, plan, ask, quiz, daysTo, isDue, isWeak, stateOf, keyOf, KINDS, STATE, DAILY } from "./deck.js";
import { question } from "./question.js";
import { reportBtn } from "./report.js";
import { svg } from "./icons.js";

let me, topics = [], words = new Map(), rows = new Map(), done, log, off = false;
const pend = () => "the.cho-gui." + me.id;
const MAX = 30; // số thẻ tối đa trong một buổi, để buổi học không quá dài
export function setup(profile, all, tops, hooks) {
  me = profile; topics = tops; ({ done, log } = hooks); words = new Map();
  for (const L of all.values()) for (const w of L.words || []) words.set(keyOf(w.word), { ...w, key: keyOf(w.word), lesson: L.id, group: L.title });
  for (const t of topics) for (const w of t.words) if (!words.has(w.key)) words.set(w.key, w);
}
export async function refresh() {
  await flush();
  let list = [];
  try { list = await store.cards(me.id); off = false; } catch (e) { if (!e.off) throw e; off = true; }
  rows = new Map(list.map(r => [r.word, r]));
  for (const r of Object.values(local.read(pend(), {}))) if (!rows.has(r.word) || rows.get(r.word).at <= r.at) rows.set(r.word, r);
}
// Thẻ được giữ trên máy trước rồi mới gửi. Mỗi từ chỉ cần giữ trạng thái mới nhất.
let timer, busy = null;
function save(row) {
  rows.set(row.word, row); local.write(pend(), { ...local.read(pend(), {}), [row.word]: row });
  clearTimeout(timer); timer = setTimeout(flush, 1500);
}
export function flush() {
  if (busy) return busy;
  clearTimeout(timer);
  const id = me.id, key = pend();
  busy = (async () => {
    try {
      for (let part; (part = Object.values(local.read(key, {})).slice(0, 100)).length;) {
        await store.saveCards(id, part);
        const now = local.read(key, {});
        for (const r of part) if (now[r.word]?.at === r.at) delete now[r.word];
        local.write(key, now);
      }
      return true;
    } catch (e) { off ||= !!e.off; console.warn("Chưa gửi được thẻ:", e.message); return false; }
  })();
  busy.finally(() => busy = null);
  return busy;
}
export const unsent = () => Object.keys(local.read(pend(), {})).length;

// Trả lời đúng hay sai một từ trong bài học cũng đổi lịch của thẻ đó.
export function fromLesson(item, ok) {
  const m = /^[^/]+\/tu\/(.+)\/[^/]+$/.exec(item), row = m && rows.get(keyOf(m[1])), next = row && feed(row, ok);
  if (next) save(next);
}
// Khi mở bài mới, phần nhớ lại ưu tiên những từ đang yếu hoặc đến hạn.
export function weakFirst(pool) {
  const hot = pool.filter(x => { const r = rows.get(keyOf(x.id.split("/")[2] || "")); return r && (isDue(r) || isWeak(r)); });
  return hot.length ? hot : pool;
}
const todayPlan = () => plan(words, rows, { daily: me.daily_new ?? DAILY, done: new Set(done()) });
const weak = () => [...rows.values()].filter(r => words.has(r.word) && isWeak(r)).map(r => words.get(r.word));
const link = (href, text, cls = "main") => h("a." + cls, { href }, text);
const line = p => [p.due.length && `${p.due.length} thẻ cần ôn`, p.fresh.length && `${p.fresh.length} từ mới`].filter(Boolean).join(", ");
const offNote = () => off && h("p.hint", null, OFF + " Trong lúc chờ, thẻ chỉ lưu trên máy này.");

export const list = () => [...rows.values()].filter(r => words.has(r.word));
export const learned = t => t.words.filter(w => rows.has(w.key)).length;
export const tallyAll = () => { const c = { known: 0, learning: 0 }; list().forEach(r => c[stateOf(r)]++); return c; };
// Việc thẻ từ của hôm nay cho trang học. Ôn hết rồi thì hiện dấu đã xong.
export function today(item) {
  const p = todayPlan(), n = p.due.length + p.fresh.length, did = list().some(r => localDay(r.at) === localDay(new Date()));
  if (n) return [item("Thẻ từ", line(p), link("#/the", "Ôn thẻ", "second"), "", "tu")];
  return did ? [item("Thẻ từ", "Đã ôn xong hôm nay", h("span.tick", { role: "img", "aria-label": "Đã xong", html: svg("check") }), "", "tu")] : [];
}
export function hubTop() {
  const p = todayPlan(), n = p.due.length + p.fresh.length;
  return [offNote(), h("section.banner.solid", null,
    h("h2.big", null, n ? "Thẻ từ hôm nay" : words.size && rows.size ? "Hôm nay đã ôn xong thẻ" : "Chưa có thẻ nào"),
    h("p", null, n ? line(p) + "." : rows.size ? (p.tomorrow ? `Ngày mai có ${p.tomorrow} thẻ cần ôn.` : "Ngày mai chưa có thẻ nào đến hạn.") : "Học xong một bài hoặc chọn một chủ đề, từ mới sẽ vào đây."),
    h("div.row", null, n ? link("#/the", "Ôn thẻ") : link("#/tu-vung", "Chọn chủ đề từ vựng")))];
}
export function weakRow(item) { const n = weak().length; return n ? item("Từ hay quên", `${n} từ đã quên từ hai lần trở lên`, link("#/the/quen", "Luyện", "second")) : null; }

// ---- Từ vựng theo chủ đề ----
function lessonTopic() {
  const d = new Set(done()), by = new Map();
  for (const w of words.values()) if (w.lesson && d.has(w.lesson)) by.set(w.group, [...(by.get(w.group) || []), w]);
  const groups = [...by].map(([title, ws], id) => ({ id, title, words: ws }));
  return groups.length ? { id: "bai", title: "Từ trong bài đã học", groups, words: groups.flatMap(g => g.words) } : null;
}
const find = id => id === "bai" ? lessonTopic() : topics.find(t => t.id === id);
const count = ws => { const c = { new: 0, learning: 0, known: 0 }; ws.forEach(w => c[stateOf(rows.get(w.key))]++); return c; };
// Thanh tiến độ hai màu: đã nhớ và đang học.
const meter = ws => { const c = count(ws), n = ws.length; return h("div.meter", { role: "img", "aria-label": `${c.known} từ đã nhớ, ${c.learning} từ đang học, ${c.new} từ chưa học` }, h("i.k", { style: `flex:${c.known / n}` }), h("i.l", { style: `flex:${c.learning / n}` }), h("i.n", { style: `flex:${c.new / n}` })); };
const tally = ws => { const c = count(ws); return c.new === ws.length ? `${ws.length} từ, chưa học` : [c.known && `${c.known} đã nhớ`, c.learning && `${c.learning} đang học`, c.new && `${c.new} chưa học`].filter(Boolean).join(", "); };
export function vocab() {
  const mine = lessonTopic();
  const row = t => h("li", null, h("a.topic", { href: "#/tu-vung/" + t.id }, h("b", null, t.title), h("span", null, tally(t.words)), meter(t.words)));
  show(h("h1", null, "Từ vựng"), offNote(),
    topics.length ? h("section", null, h("h2", null, "Chủ đề A1"), h("ul.topics", null, topics.map(row))) : h("p", null, "Chủ đề mới đang được soát. Từ trong bài học vẫn ôn được bình thường."),
    mine && h("section", null, h("h2", null, "Từ lộ trình của bạn"), h("ul.topics", null, row(mine))));
}
export function topic(id) {
  const T = find(id); if (!T) return location.hash = "#/tu-vung";
  const c = count(T.words), next = T.groups.find(g => g.words.some(w => !rows.has(w.key))), have = T.words.filter(w => rows.has(w.key)).length, at = "#/tu-vung/" + id;
  const n = next ? next.words.filter(w => !rows.has(w.key)).length : 0;
  show(link("#/tu-vung", "Từ vựng", "back"), h("h1", null, T.title), h("div.tally.panel", null, meter(T.words), h("p.soft", null, tally(T.words))),
    n > 0 && h("p", null, `Nhóm tiếp theo: ${next.title.toLowerCase()}.`),
    h("div.row", null, n > 0 && link(`${at}/hoc/${next.id}`, `Học ${n} từ mới`), have > 0 && link(at + "/luyen", "Luyện tập", n ? "second" : "main"), c.new > 0 && link(at + "/biet", "Kiểm tra từ đã biết", "second")),
    h("section", null, h("h2", null, "Các nhóm từ"), T.groups.map(g => h("details.more", { open: g === next }, h("summary", null, h("span", null, g.title), h("span.soft", null, tally(g.words))),
      h("ul.words", null, g.words.map(w => h("li", null, h("div.line", null, h("p.en", { lang: "en" }, w.word), h("div.row", null, h("span.st", { class: "st " + (stateOf(rows.get(w.key)) === "known" ? "mastered" : stateOf(rows.get(w.key)) === "learning" ? "provisional" : "") }, STATE[stateOf(rows.get(w.key))]), speaker(w.word))), h("p", null, h("b", null, w.vi), h("span.soft", null, ` ${w.type}  ${w.ipa}`)), h("p.en.small", { lang: "en" }, w.eg)))),
      g !== next && g.words.some(w => !rows.has(w.key)) && link(`${at}/hoc/${g.id}`, "Học nhóm này", "second")))));
}

// ---- Một buổi thẻ ----
let live = null;
// Rời màn hình giữa chừng vẫn ghi lại số thẻ đã ôn.
export function leave() {
  if (!live) return;
  document.removeEventListener("keydown", live.key);
  if (live.n) { log({ type: "cards", session: live.id, n: live.n, right: live.right, fresh: live.fresh }); flush(); }
  live = null;
}
export function daily() {
  const p = todayPlan(), due = p.due.slice(0, MAX), fresh = p.fresh.slice(0, Math.max(0, MAX - due.length));
  open("Thẻ từ hôm nay", [...due.map(card), ...fresh.map(newCard)], "#/on");
}
export function weakSession() { open("Từ hay quên", practice(weak()), "#/on"); }
export function mode(id, m, gid) {
  const T = find(id), back = "#/tu-vung/" + id; if (!T) return location.hash = "#/tu-vung";
  const ws = gid === undefined ? T.words : T.groups[gid]?.words || [];
  if (m === "hoc") return open("Từ mới", ws.filter(w => !rows.has(w.key)).slice(0, 12).map(newCard), back);
  if (m === "biet") { const pool = [...words.values()]; return open("Từ đã biết", shuffle(ws.filter(w => !rows.has(w.key))).slice(0, 20).map(w => ({ w, step: "quiz", x: quiz(w, [...shuffle(T.words), ...pool]) })), back); }
  open("Luyện tập", practice(ws.filter(w => rows.has(w.key))), back);
}
const card = w => ({ w, step: "ask", kind: KINDS[rows.get(w.key)?.data.lv ?? 0] });
// Từ trong bài đã học thì hỏi luôn. Từ của chủ đề thì giới thiệu trước, vài thẻ sau mới hỏi.
const newCard = w => w.lesson ? card(w) : { w, step: "intro" };
// Luyện thêm: lấy 10 từ yếu nhất, luân phiên nghe chép, gõ từ và điền câu.
const practice = ws => shuffle([...ws].sort((a, b) => rows.get(a.key).data.c.stability - rows.get(b.key).data.c.stability).slice(0, 10)).map((w, i) => ({ w, step: "extra", kind: ["nghe", "cau", "go"][i % 3] }));

function open(title, queue, back) {
  leave();
  if (!queue.length) { toast("Phần này hiện không có thẻ nào."); return location.hash = back; }
  const s = live = { id: crypto.randomUUID(), n: 0, right: 0, fresh: 0, known: 0, key: () => {} }, all = new Set(queue.map(q => q.w.key)), over = new Set(), forgot = new Set();
  const isQuiz = queue[0].step === "quiz";
  document.body.classList.add("focus");
  const setKey = f => { document.removeEventListener("keydown", s.key); s.key = f; document.addEventListener("keydown", f); };
  const later = (item, gap) => queue.splice(Math.min(gap, queue.length), 0, item);
  const step = () => {
    if (live !== s) return;
    setKey(() => {});
    const it = queue.shift(); if (!it) return end();
    const head = h("header.bar", null, h("div", null, h("b", null, title), h("span.soft", null, `${over.size} / ${all.size}`)), h("progress", { max: all.size, value: over.size, "aria-label": "Tiến độ" }), h("a.exit", { href: back }, "Thoát"));
    if (it.step === "intro") return show(head, intro(it));
    if (it.step === "quiz") return show(head, question(it.x, r => { s.n++; over.add(it.w.key); if (r.ok) { s.right++; s.known++; save(rate(null, it.w.key, "known", new Date(), { known: true })); } }, step));
    if (it.step === "ask" && (it.kind === "lat" || it.kind === "nghe") || it.flip) return show(head, flip(it));
    show(head, question(ask(it.w, it.kind), r => judge(it, r.ok ? "good" : "again"), step));
  };
  // Lần trả lời đầu quyết định lịch ôn. Các lần gặp lại trong buổi chỉ để nhớ thêm.
  function judge(it, r) {
    const { w } = it, row = rows.get(w.key), bad = r === "again";
    if (it.step !== "retry") {
      s.n++; if (!bad) s.right++; if (!row) s.fresh++;
      if (it.step === "extra") { const f = feed(row, !bad); if (f) save(f); }
      else save(rate(row, w.key, r));
    }
    if (bad) forgot.add(w.key);
    if (bad && (it.tries || 0) < 3) later({ ...it, step: "retry", flip: it.flip || it.kind === "lat" || it.kind === "nghe" && it.step === "ask", tries: (it.tries || 0) + 1 }, 4);
    else over.add(w.key);
  }
  function intro(it) {
    const { w } = it;
    const next = () => { later({ w, step: "ask", kind: "lat" }, 3); step(); };
    setKey(e => { if (e.key === "Enter" && !e.target.closest?.("button,a,input,select")) { e.preventDefault(); next(); } });
    setTimeout(() => el.isConnected && say(w.word), 250);
    const el = h("article.flash.new", null, h("div.face1", null, h("p.word1", { lang: "en" }, w.word), speaker(w.word), h("p.soft", null, `${w.ipa}  ${w.type}`)), back1(w),
      h("div.row", null, h("button.main", { type: "button", onclick: next }, "Tiếp tục"), h("button.quiet", { type: "button", onclick: () => { save(rate(null, w.key, "known", new Date(), { known: true })); s.n++; s.right++; over.add(w.key); step(); } }, "Mình biết từ này rồi")), rep(w));
    return el;
  }
  function flip(it) {
    const { w } = it, row = rows.get(w.key), ear = it.kind === "nghe";
    let shown = false, gone = false;
    const go = r => { if (gone) return; gone = true; judge(it, r); step(); };
    const RATE = it.step === "retry" ? [["again", "Quên", "gặp lại ngay"], ["good", "Nhớ", "đi tiếp"]] : [["again", "Quên", "gặp lại ngay"], ...["hard", "good"].map(r => { const d = daysTo(row, r); return [r, r === "hard" ? "Khó" : "Nhớ", d === 1 ? "ôn ngày mai" : `ôn sau ${d} ngày`]; })];
    const cover = h("button.cover", { type: "button", onclick: reveal }, "Xem nghĩa");
    const answer = h("div.answer", { inert: true }, ear && h("p.word1", { lang: "en" }, w.word), ear && h("p.soft", null, w.ipa), back1(w));
    const rates = h("div.rates", { inert: true, class: "rates n" + RATE.length }, RATE.map(([r, t, sub]) => h("button", { type: "button", class: "rate " + r, onclick: () => go(r) }, h("b", null, t), h("span", null, sub))));
    const face1 = ear ? h("div.face1", null, h("p.soft", null, "Nghe rồi nhớ lại nghĩa"), h("button.mic.ear", { type: "button", "aria-label": "Nghe lại", onclick: () => say(w.word) }, speaker("").firstChild)) : h("div.face1", null, h("p.word1", { lang: "en" }, w.word), speaker(w.word), h("p.soft", null, w.ipa));
    const el = h("article.flash", { "aria-live": "polite" }, face1, h("div.under", null, answer, cover));
    function reveal() { if (shown) return; shown = true; el.classList.add("open"); answer.inert = rates.inert = false; cover.tabIndex = -1; cover.setAttribute("aria-hidden", "true"); if (!ear) say(w.word); rates.lastChild.focus({ preventScroll: true }); }
    setKey(e => {
      if (e.target.closest?.("input,select,textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!shown && (e.key === " " || e.key === "Enter") && !e.target.closest?.("a,.speak,.ear,.link")) { e.preventDefault(); reveal(); }
      else if (shown && RATE[+e.key - 1]) { e.preventDefault(); go(RATE[+e.key - 1][0]); }
    });
    swipe(el, () => shown && !gone, right => go(right ? "good" : "again"));
    if (ear) setTimeout(() => el.isConnected && say(w.word), 250);
    return h("div.deck", null, el, rates, h("p.soft.tip", null, "Vuốt trái là quên, vuốt phải là nhớ."), rep(w));
  }
  async function end() {
    const n = s.n, right = s.right, known = s.known; leave(); const here = location.hash;
    document.body.classList.remove("focus");
    const sent = await flush(); if (!sent && !off) toast("Chưa có mạng. Thẻ đã giữ trên máy và sẽ tự gửi sau.");
    if (location.hash !== here) return;
    const p = todayPlan(), more = back === "#/on" && p.due.length;
    show(offNote(), h("section.banner.end", null, h("h1", null, "Xong rồi"),
      h("p", null, isQuiz ? (known ? `Bạn đã biết ${known} trên ${n} từ. Những từ đó sẽ được hỏi lại sau ít ngày cho chắc.` : "Các từ này đều mới. Mình học dần từng nhóm nhé.") : `Nhớ ${right} trên ${n} thẻ.`),
      !isQuiz && p.tomorrow > 0 && h("p", null, `Ngày mai có ${p.tomorrow} thẻ cần ôn.`),
      h("div.row", null, more ? h("button.main", { type: "button", onclick: daily }, `Ôn tiếp ${p.due.length} thẻ`) : null, link(back, back === "#/on" ? "Về Ôn tập" : "Về chủ đề", more ? "second" : "main"))),
      forgot.size > 0 && h("section", null, h("h2", null, "Từ vừa quên"), h("ul.words", null, [...forgot].map(k => words.get(k)).map(w => h("li", null, h("div.line", null, h("p.en", { lang: "en" }, w.word), speaker(w.word)), h("p", null, w.vi))))));
  }
  step();
}
const back1 = w => h("div.back1", null, h("p.mean", null, w.vi), h("p.en", { lang: "en" }, w.chunk), h("div.line", null, h("p.en", { lang: "en" }, w.eg), speaker(w.eg, "Nghe câu ví dụ")));
const rep = w => reportBtn("the/" + w.key, `${w.word} | ${w.ipa} | ${w.vi} | ${w.eg}`);

// Vuốt thẻ: khi ngón tay còn chạm, thẻ đi đúng theo tay. Thả ra mới quyết định.
function swipe(el, ready, done) {
  let id = null, x0, y0, dx = 0, drag = false, last = { t: 0, v: 0, x: 0 };
  const rest = () => { el.style.transition = "transform .22s cubic-bezier(.23,1,.32,1)"; el.style.transform = ""; el.classList.remove("to-good", "to-again"); drag = false; id = null; };
  el.addEventListener("pointerdown", e => { if (!ready() || id !== null || e.button || e.target.closest("button,a")) return; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; dx = 0; last = { t: e.timeStamp, v: 0, x: x0 }; });
  el.addEventListener("pointermove", e => {
    if (e.pointerId !== id) return;
    dx = e.clientX - x0;
    if (!drag) { if (Math.abs(dx) < 8) return; if (Math.abs(e.clientY - y0) > Math.abs(dx)) { id = null; return; } drag = true; el.setPointerCapture(id); el.style.transition = "none"; }
    if (e.timeStamp > last.t) last = { v: (e.clientX - last.x) / (e.timeStamp - last.t), t: e.timeStamp, x: e.clientX };
    el.style.transform = `translateX(${dx}px)`;
    el.classList.toggle("to-good", dx > 24); el.classList.toggle("to-again", dx < -24);
  });
  el.addEventListener("pointerup", e => {
    if (e.pointerId !== id) return;
    if (!drag) { id = null; return; }
    const v = e.timeStamp - last.t > 50 ? 0 : last.v, back = v * dx < 0 && Math.abs(v) > .2;
    if (back || !(Math.abs(dx) > el.offsetWidth * .35 || Math.abs(v) > .5)) return rest();
    const right = dx > 0, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm) return done(right);
    el.style.transition = "transform .18s cubic-bezier(.23,1,.32,1)"; el.style.transform = `translateX(${right ? innerWidth : -innerWidth}px)`;
    setTimeout(() => done(right), 160);
  });
  el.addEventListener("pointercancel", e => { if (e.pointerId === id) rest(); });
}
export function adminStats(list, map) {
  const r = list.filter(x => map.has(x.word));
  return { total: r.length, known: r.filter(x => stateOf(x) === "known").length, due: r.filter(x => isDue(x)).length, weak: r.filter(isWeak).map(x => map.get(x.word)), today: r.filter(x => localDay(x.at) === localDay(new Date())).length };
}
export const wordMap = (all, tops) => new Map([...[...all.values()].flatMap(L => L.words || []), ...tops.flatMap(t => t.words)].map(w => [keyOf(w.word), w]));
