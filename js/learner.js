import { h, show, pct, when, toast, say, speaker, lessonHtml, peek } from "./ui.js";
import { store, isDemo, SETTINGS, queue, flush, waiting, local } from "./store.js";
import { replay, verdict, buildReview, dueSkills, pick, shuffle, STATUS, NEED } from "./engine.js";
import { loadIndex, loadAll, loadTopics, visible, vocabItems, poolMaker, findItem, skillInfo } from "./content.js";
import { question } from "./question.js";
import { recorder } from "./recorder.js";
import * as cards from "./cards.js";
import { reportAs } from "./report.js";
import { DAILY } from "./deck.js";
import { icon, dot } from "./icons.js";
import { streak, week, badges } from "./badges.js";

let me, ix, all, pool, events = [], subs = [], st, conf = SETTINGS, notes = [], tops = [];
export async function start(profile) {
  me = profile;
  [ix, all] = await Promise.all([loadIndex(), loadAll()]);
  pool = poolMaker(all);
  reportAs(me.id);
  // Chưa tải được chủ đề thì bài học vẫn mở bình thường.
  // Phần admin sửa trên web cũng vậy: chưa chạy bản cập nhật 4 thì dùng nguyên ghi chú.
  const edits = await store.content().catch(() => []);
  tops = (await loadTopics(edits).catch(e => (console.warn(e), []))).filter(t => t.ready || isDemo).map(visible).filter(t => t.words.length);
  cards.setup(me, all, tops, { log: d => { log(d); calc(); flush(me.id); }, done: () => Object.keys(st?.lessons || {}) });
  await refresh();
}
export async function refresh() {
  await flush(me.id);
  const [e, s] = await Promise.all([store.events(me.id), store.subs(me.id), cards.refresh()]);
  const [c, g, n] = await Promise.all([store.settings().catch(() => SETTINGS), store.assignments(me.id).catch(() => []), store.notices().catch(() => [])]);
  conf = c; setGiven(g); notes = n.filter(x => !x.learner_id || x.learner_id === me.id);
  const have = new Set(e.map(x => x.id));
  events = [...e, ...waiting(me.id).filter(x => !have.has(x.id))]; subs = s; calc();
}
const calc = () => st = replay(events, subs);
function log(data) { events.push(queue(me.id, data)); }
const save = async () => { if (!await flush(me.id)) toast("Chưa có mạng. Bài làm đã giữ trên máy và sẽ tự gửi sau."); };
const sessKey = id => `dang-hoc.${me.id}.${id}`;
const nextLesson = () => ix.lessons.find(l => !st.lessons[l.id]);
const lastSub = id => subs.filter(s => s.lesson === id).at(-1);
const unlocked = l => { const i = ix.lessons.indexOf(l); return i === 0 || !!st.lessons[l.id] || !!st.lessons[ix.lessons[i - 1].id] || !!me.open_lessons?.includes(l.id) || given.some(a => a.kind === "lesson" && a.ref === l.id); };
// ---- Bài admin giao. Bài viết và nói được nộp với mã "giao:" cộng mã bài giao.
let given = [];
export const setGiven = list => given = list;
const G = "giao:";
const givenOf = id => id?.startsWith(G) ? given.find(a => G + a.id === id) : null;
export const titleOf = id => { const a = givenOf(id); return a ? (a.kind === "speak" ? "Bài nói được giao" : "Bài viết được giao") : id?.startsWith(G) ? "Bài được giao" : ix?.lessons.find(l => l.id === id)?.title || id; };
const givenTask = a => ({ id: G + a.id, kind: "giao", title: titleOf(G + a.id), cards: [], words: [], task: { kind: a.kind, q: a.prompt, need: ["Làm đúng đề bài", a.kind === "speak" ? "Nói rõ từng câu" : "Câu nào cũng có chủ ngữ và động từ"] } });
// Trạng thái của một bài giao: { done, meta, href, act, title }.
export function givenState(a, { st, subs, count }) {
  if (a.kind === "write" || a.kind === "speak") {
    const s = subs.filter(s => s.lesson === G + a.id).at(-1), redo = s && verdict(s) === "redo";
    return { title: a.prompt, done: !!s && !redo, sent: s, meta: redo ? "Có góp ý, muốn thì sửa lại" : s ? SUB[verdict(s)] : a.kind === "speak" ? "Bài nói" : "Bài viết", href: "#/nop/" + G + a.id, act: redo ? "Sửa lại" : a.kind === "speak" ? "Ghi âm" : "Viết", pic: a.kind === "speak" ? "mic" : "but" };
  }
  if (a.kind === "lesson") { const d = st.lessons[a.ref]; return { title: titleOf(a.ref), done: !!d && d.at > a.created_at, meta: "Bài học", href: "#/hoc/" + a.ref, act: "Học", pic: "hoc" }; }
  const c = count(a.ref); return c && { title: "Từ vựng: " + c.title, done: c.have >= c.all, meta: `${c.have}/${c.all} từ`, href: "#/tu-vung/" + a.ref, act: "Học", pic: "tu" };
}
export const dueText = due => { if (!due) return ""; const d = new Date(due + "T00:00"), n = Math.round((d - new Date(new Date().toDateString())) / 864e5); return n < 0 ? `quá hạn ${-n} ngày` : n === 0 ? "hạn hôm nay" : n === 1 ? "hạn ngày mai" : `hạn ${d.getDate()}/${d.getMonth() + 1}`; };
const topicCount = id => { const t = tops.find(t => t.id === id); return t && { title: t.title, have: cards.learned(t), all: t.words.length }; };
const seenKey = () => "da-xem." + me.id;
const results = () => conf.tell_results ? subs.filter(s => s.status !== "pending" && s.reviewed_at > (local.read(seenKey(), {}).marks || "")) : [];
const owed = () => ix.lessons.filter(l => st.lessons[l.id] || st.tests[l.id]).filter(l => { const s = lastSub(l.id); return !s || verdict(s) === "redo"; }).sort((a, b) => !!lastSub(b.id) - !!lastSub(a.id));

// Hình đại diện là chữ cái đầu của tên trên một màu nền tự chọn.
const COLORS = { c1: "Vàng", c2: "Tím nhạt", c3: "Hồng", c4: "Xanh lá", c5: "Xanh dương", c6: "Cam" };
const letter = p => (p.name || p.email || "?").trim()[0].toUpperCase();
export const face = p => h("span.face", { class: "face " + (COLORS[p.avatar] ? p.avatar : "c1"), "aria-hidden": "true" }, letter(p));
const fire = n => h("span.fire", null, icon("lua"), n);
const btn = (href, text, cls = "main") => h("a." + cls, { href }, text);
const rowItem = (title, meta, action, state = "", pic) => h("li", { class: state }, pic && dot(pic), h("div", null, h("b", null, title), meta && h("span", null, meta)), action);
const shown = o => o.lesson === "on" ? "Ôn tập" : titleOf(o.lesson);
// Bài dở có thể nằm trên máy này hoặc trong nhật ký từ máy khác. Lấy bản đi xa hơn.
function resumeOf(id) {
  const here = local.read(sessKey(id)), log = st.open.find(o => o.lesson === id);
  if (!log) return here && here.pos > 0 && !st.lessons[id] ? here : null;
  if (here?.id === log.id && here.pos >= posOf(log)) return here;
  const steps = log.steps.map(([mode, v]) => mode === "card" ? { mode, ...(v === "g" ? { goals: true } : v === "w" ? { words: true } : v === "m" ? { mistakes: true } : { card: v }) } : { mode, x: findItem(all, v) });
  if (steps.some(x => x.mode !== "card" && !x.x)) return here;
  return { id: log.id, kind: log.kind, lesson: id, steps, pos: posOf(log) };
}
const posOf = o => o.steps.reduce((p, [m, v], i) => m !== "card" && v in o.answered ? i + 1 : p, 0);
const goResume = id => id === "on" ? "#/on" : "#/hoc/" + id;

const earned = () => badges({ st, subs, rows: cards.list(), lessons: ix.lessons });
export function home() {
  const n = nextLesson(), due = dueSkills(st).length, todo = owed(), run = streak(st.days);
  const open = st.open.map(o => resumeOf(o.lesson)).filter(Boolean);
  const cur = n && open.find(o => o.lesson === n.id);
  const others = open.filter(o => o !== cur);
  const doneN = Object.keys(st.lessons).length;
  const mine = given.map(a => [a, givenState(a, { st, subs, count: topicCount })]).filter(([, s]) => s && !s.done).sort(([a], [b]) => (a.due || "9") < (b.due || "9") ? -1 : 1);
  const fresh = results(), seen = local.read(seenKey(), {}), note = notes.filter(x => !(seen.notes || []).includes(x.id)).sort((a, b) => a.created_at < b.created_at ? 1 : -1);
  const tasks = [
    fresh.length > 0 && rowItem("Admin đã chấm bài", fresh.length > 1 ? `${fresh.length} bài có kết quả mới` : titleOf(fresh[0].lesson), btn("#/da-lam/nop", "Xem", "second"), "", "xong"),
    ...mine.map(([a, s]) => rowItem(s.title, ["Admin giao", dueText(a.due), s.meta.toLowerCase()].filter(Boolean).join(", "), btn(s.href, s.act, "second"), "given", s.pic)),
    ...cards.today(rowItem),
    ...others.map(o => rowItem(shown(o), `Đã làm ${o.pos}/${o.steps.length} bước`, btn(goResume(o.lesson), "Làm tiếp", "second"), "", "hoc")),
    ...todo.slice(0, 3).map(l => { const r = lastSub(l.id), T = all.get(l.id).task, say = T.kind === "speak"; return rowItem(l.title, r ? "Có góp ý, muốn thì sửa lại" : say ? "Chưa nộp bài nói" : "Chưa nộp bài viết", btn("#/nop/" + l.id, r ? "Sửa lại" : say ? "Ghi âm" : "Viết", "second"), "", say ? "mic" : "but"); })].filter(Boolean);
  show(
    h("section.banner.hero", null, h("div", null, h("h1", null, `Chào ${me.name || "bạn"}`), h("p", null, doneN ? `Bạn đã xong ${doneN} trên ${ix.lessons.length} bài` : "Cùng bắt đầu bài đầu tiên nhé")), run > 0 && h("span", { role: "img", "aria-label": `${run} ngày liên tiếp` }, fire(run))),
    h("div.cols.trio", null, h("div", null,
      note.length > 0 && h("section.panel.note", null, h("h2", null, "Lời nhắn từ admin"), note.slice(0, 3).map(x => h("p", null, x.body)), h("button.second", { type: "button", onclick: () => { local.write(seenKey(), { ...local.read(seenKey(), {}), notes: notes.map(x => x.id) }); home(); } }, "Đã đọc")),
      n ? h("section.panel.now", null, h("div.line", null, h("div", null, h("p.soft", null, `${cur ? "Đang làm dở" : "Bài tiếp theo"}, module ${n.module}`), h("h2", null, n.title)), dot(n.kind === "test" ? "xong" : "hoc")),
        cur ? h("div.prog", null, h("progress", { max: cur.steps.length, value: cur.pos, "aria-label": `Đã làm ${cur.pos} trên ${cur.steps.length} bước` }), h("b", null, `${cur.pos}/${cur.steps.length}`)) : h("p", null, n.kind === "test" ? "Được bao nhiêu điểm cũng học tiếp được." : due ? "Ôn vài câu bài cũ rồi học bài mới." : "Học mới, luyện tập, rồi tự nói hoặc viết."),
        btn("#/hoc/" + n.id, cur ? "Làm tiếp" : n.kind === "test" ? "Làm bài kiểm tra" : "Bắt đầu học"))
        : h("section.panel.now", null, h("h2", null, "Bạn đã học hết các bài hiện có"), h("p", null, "Ôn lại trong lúc chờ bài mới."), btn("#/on", "Ôn tập")),
      tasks.length > 0 && h("section.panel.today", null, h("h2", null, "Hôm nay"), h("ul.rows", null, tasks), todo.length > 3 && h("p.soft", null, `Còn ${todo.length - 3} bài chưa nộp nữa trong mục Đã làm.`))),
      h("div", null,
        h("section.panel", null, h("div.line", null, h("h2", null, "Tuần này"), run > 1 && fire(`${run} ngày liên tiếp`)), h("div.week", null, week(st.days).map(d => h("div", { class: d.today ? "now" : "", role: "img", "aria-label": `${d.name}: ${d.on ? "đã học" : "chưa học"}` }, h("i", { class: d.on ? "on" : "" }, d.on && icon("check")), d.name)))),
        h("section.panel", null, h("h2", null, "Lộ trình"), h("div.path", null, ix.stages.map(stage))))));
}
function stage(s) {
  const ls = ix.lessons.filter(l => l.module[0] === String(s.id)), done = ls.filter(l => st.lessons[l.id]).length;
  const mods = ix.modules.filter(m => m.id[0] === String(s.id));
  const head = [h("b.num", { "aria-label": `Chặng ${s.id}` }, s.id), h("span", null, s.title)];
  if (!ls.length) return h("div.stage.later", null, h("div.sum", null, head, h("span.tag", null, "Sắp có")));
  const now = nextLesson();
  const have = mods.filter(m => ls.some(l => l.module === m.id)), later = mods.filter(m => !have.includes(m));
  return h("details.stage", { open: true }, h("summary.sum", null, head, h("span.tag", null, `${done}/${ls.length} bài`), h("progress", { max: ls.length, value: done, "aria-label": `Đã xong ${done} trên ${ls.length} bài` })),
    have.map(m => { const ml = ls.filter(l => l.module === m.id), d = ml.filter(l => st.lessons[l.id]).length;
      return h("details.mod", { open: now ? now.module === m.id : false }, h("summary", null, h("b", null, `${m.id} ${m.title}`), h("span.soft", null, `${d}/${ml.length}`)),
        h("ul.rows", null, ml.map(l => {
          const t = st.tests[l.id], ok = !!st.lessons[l.id], can = unlocked(l), r = !ok && resumeOf(l.id);
          const meta = l.kind === "test" ? (t ? `Đúng ${pct(t.best)}${t.best < NEED.free ? ", nên ôn thêm" : ""}` : "Bài kiểm tra") : ok ? STATUS[st.skills[l.skill]?.status || "learning"] : r ? `Đã làm ${r.pos}/${r.steps.length} bước` : can ? "Sẵn sàng" : "Học xong bài trước để mở";
          return rowItem(l.title, meta, ok ? btn("#/xem/" + l.id, "Xem lại", "second") : can ? btn("#/hoc/" + l.id, r ? "Làm tiếp" : "Học") : null, ok ? "done" : can ? "" : "lock");
        }))); }),
    later.length > 0 && h("p.soft", null, "Sắp có: " + later.map(m => m.title.toLowerCase()).join(", ") + "."));
}

// ---- Bài đã làm ----
export function work(tab) {
  const seen = ix.lessons.filter(l => st.lessons[l.id] || st.tests[l.id]).reverse();
  const tabs = h("div.seg", null, h("a", { href: "#/da-lam", "aria-current": !tab }, "Bài học"), h("a", { href: "#/da-lam/nop", "aria-current": !!tab }, `Bài nộp (${subs.length})`));
  if (tab && subs.length) local.write(seenKey(), { ...local.read(seenKey(), {}), marks: subs.map(s => s.reviewed_at || "").sort().at(-1) });
  if (tab) return show(h("h1", null, "Bài đã làm"), tabs, subs.length ? h("div.cards", null, [...subs].reverse().map(s => subCard(s, fixBtn(s)))) : h("p", null, "Chưa có bài nộp. Cuối mỗi bài học có một bài nói hoặc viết."));
  show(h("h1", null, "Bài đã làm"), tabs, seen.length ? h("ul.rows.panel", null, seen.map(l => {
    const d = st.lessons[l.id], t = st.tests[l.id], s = lastSub(l.id);
    return rowItem(l.title, [`Đúng ${pct(t ? t.last : d.score)}`, d && when(d.at), s ? `bài nộp: ${SUB[verdict(s)].toLowerCase()}` : "chưa nộp bài"].filter(Boolean).join(", "), h("div.row", null, s && verdict(s) === "redo" && btn("#/nop/" + l.id, "Sửa bài nộp"), btn("#/xem/" + l.id, "Xem lại", "second")));
  })) : h("p", null, "Làm xong bài đầu tiên, bạn sẽ xem lại được ở đây."));
}
export function look(id) {
  const L = all.get(id); if (!L || !(st.lessons[id] || st.tests[id])) return location.hash = "#/da-lam";
  const s = lastSub(id);
  show(btn("#/da-lam", "Bài đã làm", "back"), h("h1", null, L.title),
    h("div.row", null, h("button.second", { onclick: () => { local.drop(sessKey(id)); fresh = id; location.hash = "#/hoc/" + id; } }, L.kind === "test" ? "Làm lại bài kiểm tra" : "Học lại từ đầu"), wrongOf(id).length > 0 && btn("#/lam-lai/" + id, "Làm lại câu sai", "second"), L.task && (!s || verdict(s) === "redo") && btn("#/nop/" + id, s ? "Sửa bài nộp" : "Nộp bài")),
    lookBody(L, events, subs, fixBtn));
}
let fresh = null;
// Các câu sai ở lần làm gần nhất. Làm lại là tùy chọn, không ảnh hưởng tới việc mở bài sau.
function wrongOf(id) {
  const mine = events.filter(e => e.data.lesson === id), end = mine.filter(e => e.data.type === "finish").at(-1)?.data.session;
  return mine.filter(e => e.data.type === "answer" && e.data.session === end && !e.data.ok).map(e => findItem(all, e.data.item)).filter(Boolean);
}
export function again(id) {
  const xs = all.get(id) ? wrongOf(id) : [];
  if (!xs.length) return location.hash = "#/da-lam";
  run({ id: crypto.randomUUID(), kind: "redo", lesson: id, steps: xs.map(x => ({ mode: "redo", x })), pos: 0 }, all.get(id));
}
// Dùng chung cho người học và admin.
export function lookBody(L, evs, sb, fix) {
  const mine = evs.map(e => ({ at: e.at, ...e.data })).filter(e => e.lesson === L.id).sort((a, b) => a.at < b.at ? -1 : 1);
  const last = mine.filter(e => e.type === "finish").at(-1)?.session;
  const ans = mine.filter(e => e.type === "answer" && e.session === last);
  const wrong = ans.filter(e => !e.ok);
  const one = e => { const x = findItem(all, e.item); return h("li", { class: e.ok ? "ok" : "no" }, h("p", null, h("b", null, e.ok ? "Đúng. " : "Sai. "), x?.q || skillInfo(e.skill).name), x?.en && h("p.en", null, x.en), x?.say && h("div.line", null, h("p.en", null, x.say), speaker(x.say)), x?.s && h("p.en", null, x.s),
    !e.ok && h("p", null, "Trả lời: ", h("span.en.wrongline", null, e.answer || "chưa biết")), h("p", null, "Câu đúng: ", h("span.en", null, e.ok ? e.answer : e.expected)), (!e.ok || e.by) && e.why && h("p.soft", null, e.why), e.by && h("p.soft", null, "Gemini đã xem câu này.")); };
  const ls = sb.filter(s => s.lesson === L.id).reverse();
  return [
    ls.length > 0 && h("section", null, h("h2", null, "Bài đã nộp"), h("div.cards", null, ls.map(s => subCard(s, fix && fix(s))))),
    h("section", null, h("h2", null, `Câu trả lời lần gần nhất (đúng ${ans.length - wrong.length}/${ans.length})`), wrong.length > 0 ? h("ul.answers", null, wrong.map(one)) : h("p", null, "Lần này không sai câu nào."),
      ans.length > wrong.length && h("details.more", null, h("summary", null, `Xem ${ans.length - wrong.length} câu đúng`), h("ul.answers", null, ans.filter(e => e.ok).map(one)))),
    L.cards.length > 0 && h("section", null, h("h2", null, "Đọc lại bài giảng"), L.cards.map(c => h("details.more", null, h("summary", null, c.title), lessonHtml(c.html))), h("details.more", null, h("summary", null, "Từ vựng"), wordList(L)), h("details.more", null, h("summary", null, "Lỗi hay gặp"), lessonHtml(L.mistakes)))];
}
const wordList = L => h("ul.words", null, L.words.map(w => h("li", null, h("div.line", null, h("p.en", null, w.word), speaker(w.word)), h("p", null, h("b", null, w.vi), h("span.soft", null, ` ${w.type}  ${w.ipa}`)), h("p.en.small", null, w.chunk), h("p.en.small", null, w.eg))));

// ---- Hồ sơ ----
export function profile(p, saved, out) {
  let av = COLORS[p.avatar] ? p.avatar : "c1";
  const name = h("input.in", { id: "pn", maxLength: 40, required: true, value: p.name || "" }), goal = h("textarea.in", { id: "pg", rows: 2, maxLength: 200, value: p.goal || "", placeholder: "Ví dụ: nói chuyện được với người nước ngoài" });
  const pics = Object.entries(COLORS).map(([c, t]) => h("button.pic", { type: "button", class: "pic " + c, "aria-pressed": c === av, "aria-label": "Màu " + t.toLowerCase(), onclick: () => { av = c; pics.forEach(b => b.setAttribute("aria-pressed", b.classList.contains(c))); } }, letter(p)));
  const many = h("select", { id: "pd" }, [5, 10, 15, 20].map(n => h("option", { value: n, selected: n === (p.daily_new ?? DAILY) }, `${n} từ`)));
  const m1 = h("p.hint", { role: "status" }), m2 = h("p.hint", { role: "status" }), b1 = h("button.main", null, "Lưu hồ sơ"), b2 = h("button.main", null, "Lưu mật khẩu mới");
  const p1 = h("input.in", { id: "p1", type: "password", autocomplete: "new-password", minLength: 8, required: true }), p2 = h("input.in", { id: "p2", type: "password", autocomplete: "new-password", required: true });
  // Phần đổi mật khẩu đóng sẵn, bấm mới mở.
  const openPw = h("button.second", { type: "button", onclick: () => toggle(true) }, "Đổi mật khẩu"), pwBox = pwForm();
  const toggle = on => { pwBox.hidden = !on; openPw.hidden = on; m2.textContent = ""; if (on) p1.focus(); else { p1.value = p2.value = ""; openPw.focus(); } };
  const mine = p.role === "learner" && st && ix ? progressBox() : null;
  show(h("div.hello", null, face(p), h("div", null, h("h1", null, p.name || "Hồ sơ của bạn"), p.goal && h("p", null, p.goal))), h("div", { class: mine ? "cols half" : "cols one" }, mine && h("div", null, mine), h("div", null,
    h("h2", null, "Cài đặt"),
    h("form.box", { onsubmit: async e => { e.preventDefault(); const v = { name: name.value.trim(), avatar: av, goal: goal.value.trim() }; if (!v.name) return m1.textContent = "Nhập tên của bạn."; b1.disabled = true; m1.textContent = ""; try { await store.saveMe(v); Object.assign(p, v); if (p.role === "learner" && +many.value !== (p.daily_new ?? DAILY)) { await store.setDaily(+many.value); p.daily_new = +many.value; } toast("Đã lưu hồ sơ."); saved(); } catch (x) { m1.textContent = x.message; } b1.disabled = false; } },
      h("label", { htmlFor: "pn" }, "Tên hiển thị"), name, h("fieldset", null, h("legend", null, "Màu đại diện"), h("div.pics", null, pics)), p.role === "learner" && [h("label", { htmlFor: "pg" }, "Mục tiêu học tiếng Anh"), goal, h("label", { htmlFor: "pd" }, "Số từ mới mỗi ngày"), many], p.email && h("p.soft", null, `Email đăng nhập: ${p.email}`), m1, b1),
    h("div.row", null, !isDemo && openPw, h("button.second", { type: "button", onclick: out }, icon("ra"), "Đăng xuất")), !isDemo && pwBox)));
  function pwForm() { return h("form.box", { hidden: true, onsubmit: async e => { e.preventDefault(); if (p1.value !== p2.value) return m2.textContent = "Hai mật khẩu chưa giống nhau."; b2.disabled = true; m2.textContent = ""; try { await store.newPassword(p1.value); p1.value = p2.value = ""; toast("Đã đổi mật khẩu."); toggle(false); } catch (x) { m2.textContent = x.message; } b2.disabled = false; } },
      h("h2", null, "Đổi mật khẩu"), h("label", { htmlFor: "p1" }, "Mật khẩu mới, ít nhất 8 ký tự"), peek(p1), h("label", { htmlFor: "p2" }, "Nhập lại mật khẩu mới"), peek(p2), m2, h("div.row", null, b2, h("button.quiet", { type: "button", onclick: () => toggle(false) }, "Hủy"))); }
}

function progressBox() {
  const bs = earned(), got = bs.filter(b => b.ok).length, n = Object.keys(st.lessons).length, w = cards.tallyAll();
  // Huy hiệu đã có nằm trước, còn lại xếp theo mức gần đạt nhất.
  const order = [...bs].sort((a, b) => b.ok - a.ok || b.have / b.need - a.have / a.need);
  return [h("section.stagebox", null, h("div.line", null, h("h2", null, "Tiến độ"), h("b", null, `${n}/${ix.lessons.length} bài`)), h("progress", { max: ix.lessons.length, value: n, "aria-label": `Đã xong ${n} trên ${ix.lessons.length} bài` }), h("div.line", null, h("span", null, `${w.known} từ đã nhớ`), h("span", null, `${w.learning} từ đang học`))),
    h("section", null, h("div.line", null, h("h2", null, "Huy hiệu"), h("span.soft", null, `${got}/${bs.length}`)), h("ul.badges", null, order.map(b => h("li", { class: b.ok ? "ok" : "" }, h("span.medal", null, icon(b.icon)), h("b", null, b.name), h("small", null, b.ok ? b.how : `${b.how} (${b.have}/${b.need})`)))))];
}

const STEP = { review: "Nhớ lại bài cũ", card: "Bài mới", check: "Kiểm tra nhanh", guided: "Luyện tập", free: "Tự tạo câu", task: "Tự làm", redo: "Làm lại câu sai", test: "Kiểm tra" };
export async function lesson(id) {
  const L = all.get(id), meta = ix.lessons.find(l => l.id === id);
  if (!L) return location.hash = "#/";
  if (!unlocked(meta)) { toast("Học xong bài trước để mở bài này."); return location.hash = "#/"; }
  let s = fresh === id ? null : resumeOf(id) || local.read(sessKey(id));
  fresh = null;
  if (!s) {
    const Q = (mode, xs) => xs.map(x => ({ mode, x }));
    let steps;
    if (L.kind === "test") {
      const v = ix.lessons.filter(l => l.module === L.module && l.kind === "lesson").map(l => "tu-" + l.id);
      steps = Q("test", shuffle([...L.tests.flatMap(k => pick(pool(k), st.skills[k]?.seen, 3)), ...v.flatMap(k => pick(pool(k), st.skills[k]?.seen, 1))]));
    } else steps = [
      ...Q("review", buildReview(st, k => k === L.skill || k === L.vskill ? [] : k.startsWith("tu-") ? cards.weakFirst(pool(k)) : pool(k), 5)),
      { mode: "card", goals: true }, ...L.cards.map((_, i) => ({ mode: "card", card: i })), { mode: "card", words: true },
      ...Q("check", L.check), { mode: "card", mistakes: true },
      ...Q("guided", [...L.guided, ...shuffle(vocabItems(L, ["nghia"])).slice(0, 3)]),
      ...Q("free", [...L.free, ...shuffle(vocabItems(L, ["go"])).slice(0, 3)]),
    ];
    s = { id: crypto.randomUUID(), kind: L.kind, lesson: id, steps, pos: 0 };
    begin(s);
  }
  run(s, L);
}
// Ghi lại đề đã mở để làm tiếp được trên máy khác.
function begin(s) {
  local.write(sessKey(s.lesson), s);
  log({ type: "start", session: s.id, kind: s.kind, lesson: s.lesson, steps: s.steps.map(c => [c.mode, c.x ? c.x.id : c.goals ? "g" : c.words ? "w" : c.mistakes ? "m" : c.card]) });
  flush(me.id);
}
export function review() {
  document.body.classList.remove("focus");
  const due = dueSkills(st), intro = Object.values(st.skills).some(k => k.introduced), bad = st.errors.filter(e => e.state !== "done").length;
  const s = intro && resumeOf("on");
  const go = () => { if (s) return run(s); const o = { id: crypto.randomUUID(), kind: "review", lesson: "on", steps: buildReview(st, pool, 10, 6).map(x => ({ mode: "review", x })), pos: 0 }; begin(o); run(o); };
  show(h("h1", null, "Ôn tập"), h("div.cols.half", null, h("div", null, cards.hubTop()),
    h("ul.rows.panel", null,
      intro && rowItem("Bài cũ", s ? `Đang ôn dở, đã làm ${s.pos}/${s.steps.length} câu` : due.length ? `${due.length} phần đến lượt ôn` : "Chưa có phần nào đến lượt, vẫn ôn thêm được", h("button.second", { type: "button", onclick: go }, s ? "Ôn tiếp" : "Ôn bài")),
      cards.weakRow(rowItem),
      rowItem("Sổ lỗi", bad ? `${bad} lỗi cần luyện` : "Chưa có lỗi nào cần luyện", btn("#/loi", "Xem lỗi", "second")))),
    intro && h("details.more", null, h("summary", null, "Mức độ nhớ từng phần"), skillList(st)));
}
export function skillList(st, admin) {
  const ks = Object.values(st.skills).filter(k => k.status !== "new");
  if (!ks.length) return h("p.soft", null, "Chưa có dữ liệu.");
  return h("div.scroll", null, h("table", null, h("thead", null, h("tr", null, ["Nội dung", "Mức độ", "Có gợi ý", "Tự làm", "Ôn lại"].map(t => h("th", null, t)))),
    h("tbody", null, ks.map(k => h("tr", null, h("td", null, skillInfo(k.k).name), h("td", null, h("span.st", { class: "st " + k.status }, STATUS[k.status])), h("td", null, pct(k.g)), h("td", null, pct(k.f)),
      h("td", null, k.due == null ? "–" : k.due <= st.units ? "Lần học tới" : `Sau ${k.due - st.units + 1} lần học`))))));
}

const marking = new Map(); // câu đang chờ Gemini, theo từng lần học
function run(s, L) {
  document.body.classList.add("focus");
  const key = sessKey(s.lesson);
  const persist = () => { if (s.kind !== "redo") local.write(key, s); };
  const leave = h("a.exit", { href: s.kind === "review" ? "#/on" : s.kind === "redo" ? "#/xem/" + s.lesson : "#/", onclick: e => { if (s.kind === "review") { e.preventDefault(); persist(); review(); } } }, "Lưu và thoát");
  const next = () => { s.pos++; persist(); step(); };
  function step() {
    if (s.pos >= s.steps.length) return end();
    const c = s.steps[s.pos], num = s.pos + 1;
    const head = h("header.bar", null, h("div", null, h("b", null, STEP[c.mode]), h("span.soft", null, `${num} / ${s.steps.length}`)), h("progress", { max: s.steps.length, value: s.pos, "aria-label": "Tiến độ bài học" }), leave);
    if (c.mode === "card") return show(head, card(c));
    const keep = r => { log({ type: "answer", session: s.id, lesson: s.lesson, skill: c.x.k, item: c.x.id, mode: c.mode, ok: r.ok, answer: r.answer.slice(0, 500), ...(r.by && { by: r.by }), ...(r.ok ? r.by && { why: r.why } : { expected: r.expected, tag: r.tag, why: r.why }) }); cards.fromLesson(c.x.id, r.ok); flush(me.id); };
    show(head, question(c.x, r => {
      const at = s.pos;
      s.pos++; persist(); s.pos--;
      if (!(r instanceof Promise)) return keep(r);
      const set = marking.get(s.id) || marking.set(s.id, new Set()).get(s.id);
      const job = r.then(v => { keep(v); if (s.pos !== at) toast(v.ok ? "Gemini đã xem câu trước: đúng rồi." : "Gemini đã xem câu trước: chưa đúng. Xem lại ở cuối bài."); }).finally(() => set.delete(job));
      set.add(job);
    }, next));
  }
  function card(c) {
    const go = h("button.main", { onclick: next }, "Tiếp tục");
    if (c.goals) return h("article.card", null, h("h1", null, L.title), h("p", null, "Sau bài này, bạn sẽ:"), lessonHtml(L.goals), go);
    if (c.mistakes) return h("article.card", null, h("h1", null, "Lỗi hay gặp"), lessonHtml(L.mistakes), go);
    if (c.words) return h("article.card", null, h("h1", null, "Từ mới"), wordList(L), go);
    const k = L.cards[c.card];
    return h("article.card", null, h("h1", null, k.title), lessonHtml(k.html), go);
  }
  async function end() {
    const wait = marking.get(s.id), here = location.hash;
    if (wait?.size) { show(h("h1", null, "Xong rồi"), h("p", null, "Gemini đang xem nốt câu cuối, chỉ mất vài giây.")); await Promise.all(wait); }
    const res = events.map(e => e.data).filter(e => e.type === "answer" && e.session === s.id);
    const graded = res.filter(r => s.kind === "lesson" ? ["guided", "free", "check"].includes(r.mode) : s.kind === "redo" || r.mode !== "redo");
    const right = graded.filter(r => r.ok).length, score = graded.length ? right / graded.length : 1;
    if (s.kind !== "redo") { log({ type: "finish", session: s.id, kind: s.kind, lesson: s.lesson, score }); local.drop(key); }
    const had = new Set(earned().filter(b => b.ok).map(b => b.id));
    calc(); const fresh = earned().filter(b => b.ok && !had.has(b.id)); await save();
    if (location.hash !== here) return;
    document.body.classList.remove("focus");
    const wrong = [...new Set(res.filter(r => !r.ok).map(r => r.skill))];
    const low = s.kind === "test" && score < NEED.free, todo = s.kind !== "redo" && L?.task && !lastSub(L.id);
    show(h("section.banner.end", null, h("h1", null, s.kind === "redo" ? "Làm lại xong" : "Xong rồi"), h("p", null, `Đúng ${right} trên ${graded.length} câu (${pct(score)}).`),
      low && h("p", null, "Bạn vẫn học tiếp được. Các phần sai sẽ quay lại trong những lần ôn sau."),
      fresh.length > 0 && h("ul.badges", null, fresh.map(b => h("li.ok", null, h("span.medal", null, icon(b.icon)), h("b", null, b.name), h("small", null, "Huy hiệu mới")))),
      h("div.row", null, todo && btn("#/nop/" + L.id, L.task.kind === "speak" ? "Làm bài nói" : "Làm bài viết"), btn("#/", todo ? "Để sau, về trang học" : "Về trang học", todo ? "second" : "main"), L && btn("#/xem/" + L.id, "Xem lại bài vừa làm", "second"))),
      wrong.length > 0 && h("section", null, h("h2", null, "Phần cần xem lại"), L && s.kind !== "redo" && h("p", null, "Muốn thì bạn làm lại ngay, hoặc để lúc khác trong mục Đã làm."), h("ul.rows", null, wrong.map(k => { const i = skillInfo(k); return rowItem(i.name, "Sẽ gặp lại ở lần ôn tới", i.lesson && st.lessons[i.lesson.id] ? btn("#/xem/" + i.lesson.id, "Xem lại", "second") : null); })),
        L && s.kind !== "redo" && btn("#/lam-lai/" + L.id, "Làm lại câu sai", "second")));
  }
  step();
}

export function errors() {
  const open = st.errors.filter(e => e.state !== "done"), done = st.errors.length - open.length;
  show(btn("#/on", "Ôn tập", "back"), h("h1", null, "Sổ lỗi"), h("p", null, st.errors.length ? `Còn ${open.length} lỗi cần luyện, đã sửa được ${done}. Một lỗi được gạch khi bạn làm đúng câu khác ở hai lần học.` : "Chưa có lỗi nào. Khi bạn trả lời sai, câu đó sẽ nằm ở đây kèm lời giải thích."), errorList(st.errors));
}
export function errorList(list, max = 100) {
  const S = { open: "Chưa ôn", doing: "Đang ôn", done: "Đã sửa" };
  return h("ul.errs", null, list.slice(0, max).map(e => h("li", { class: e.state }, h("div.line", null, h("b", null, e.tag || "Khác"), e.state && h("span.soft", null, `${S[e.state]}${e.by ? `, ${e.by} ghi` : ""}`)),
    e.answer && h("p.en.wrongline", null, e.answer), h("p.en", null, e.expected), e.why && h("p", null, e.why))));
}

const asking = new Set(), failed = new Map();
// Bài đã được lưu trước. Gemini lỗi thì bài vẫn còn và admin vẫn chấm được.
async function askAi(s) {
  if (isDemo) return;
  const redraw = () => dispatchEvent(new Event("hashchange"));
  const here = () => /^#\/(da-lam|xem|cham|nguoi)/.test(location.hash) && !document.querySelector(".marker fieldset");
  asking.add(s.id); failed.delete(s.id); if (here()) redraw();
  try { Object.assign(s, await store.aiMark(s.id)); if (st) calc(); }
  catch (e) { failed.set(s.id, e.message); }
  asking.delete(s.id); if (here()) redraw();
}
const SUB = { pending: "Chờ chấm", pass: "Đạt", redo: "Nên sửa lại" };
export function subCard(s, extra) {
  const box = h("article.sub", null, h("div.line", null, h("b", null, titleOf(s.lesson)), h("span.st", { class: "st " + verdict(s) }, asking.has(s.id) ? "Gemini đang chấm" : SUB[verdict(s)])),
    h("p.soft", null, `${when(s.created_at)}. ${s.prompt}`), s.body && h("p.en.bodytext", null, s.body));
  if (s.audio_path) { const b = h("button.quiet", { type: "button", onclick: async () => { try { b.replaceWith(h("audio", { controls: true, src: await store.audioUrl(s.audio_path) })); } catch { toast("Chưa mở được bản ghi âm. Thử lại sau."); } } }, "Mở bản ghi âm"); box.append(b); }
  const by = (who, status, note, errs) => box.append(h("section.by", null, h("div.line", null, h("h3", null, who), h("span.st", { class: "st " + status }, SUB[status])), note && h("p", null, note), errs?.length > 0 && errorList(errs)));
  if (s.status !== "pending") by("Admin chấm", s.status, s.note, s.errors);
  if (["pass", "redo"].includes(s.ai_status)) by("Gemini chấm", s.ai_status, s.ai_note, s.ai_errors);
  else if (!isDemo && (conf.ai_first || !me) && !asking.has(s.id) && s.status === "pending") box.append(h("div.row", null, h("span.soft", null, failed.get(s.id) || "Gemini chưa chấm bài này."), h("button.quiet", { type: "button", onclick: () => askAi(s) }, "Nhờ Gemini chấm")));
  if (extra) box.append(extra);
  return box;
}

// Bài nộp gần nhất của một bài học, nếu có góp ý, mở thẳng chỗ sửa lại.
const fixBtn = s => verdict(s) === "redo" && lastSub(s.lesson) === s && (!s.lesson.startsWith(G) || givenOf(s.lesson)) && btn("#/nop/" + s.lesson, s.kind === "speak" ? "Ghi âm lại bài này" : "Sửa lại bài này");
let field;
// Bản ghi âm chưa nộp chỉ nằm trên trang này. Bài viết thì đã có bản nháp tự lưu.
export const unsaved = () => !!field?.dirty?.();
export function task(id) {
  const a = givenOf(id), L = a ? givenTask(a) : all.get(id); if (!L?.task || !(a || st.lessons[id] || st.tests[id])) return location.hash = "#/";
  const T = L.task, prev = lastSub(id), key = `nhap.${me.id}.${id}`;
  const checks = T.need.map(n => h("label.check", null, h("input", { type: "checkbox" }), n));
  const msg = h("p.hint", { role: "status" });
  const send = h("button.main", { type: "submit" }, "Nộp bài");
  if (T.kind === "write") {
    const count = h("span.soft"), ta = h("textarea.in", { rows: 8, lang: "en", spellcheck: false, autocapitalize: "sentences", "aria-label": "Bài viết", value: local.read(key, "") || (prev && verdict(prev) === "redo" ? prev.body : "") });
    const upd = () => { const n = ta.value.trim().split(/\s+/).filter(Boolean).length; count.textContent = `${n} từ${T.min ? `, nên có ít nhất ${T.min} từ` : ""}`; local.write(key, ta.value); };
    ta.addEventListener("input", upd); upd();
    field = { el: h("div", null, ta, count), get: () => ta.value.trim() ? { body: ta.value.trim() } : null, empty: "Bạn chưa viết gì." };
  } else {
    field = recorder();
  }
  show(h("a.back", { href: "#/" }, "Để sau"), h("h1", null, T.kind === "speak" ? "Bài nói" : "Bài viết"), h("p.lead", null, T.q),
    prev && verdict(prev) === "redo" && subCard(prev), prev && verdict(prev) === "pending" && h("p.hint", null, "Bài trước đang chờ chấm. Nộp thêm sẽ tạo một bài mới."),
    h("form.q", { onsubmit: async e => {
      e.preventDefault(); if (send.disabled) return;
      const v = field.get(), blob = field.blob?.(); if (!v) return msg.textContent = field.empty;
      if (T.kind === "write" && checks.some(c => !c.firstChild.checked)) return msg.textContent = "Tự soát từng ý bên trên rồi đánh dấu trước khi nộp.";
      send.disabled = true; send.textContent = "Đang nộp"; field.busy?.(true);
      try {
        const skills = a ? [] : L.kind === "test" ? L.tests : [L.skill];
        const sub = await store.addSub({ id: crypto.randomUUID(), learner_id: me.id, lesson: id, kind: T.kind, prompt: T.q, criteria: T.need, skills, body: "", ...v }, blob);
        subs.push(sub); local.drop(key); calc(); field.saved?.(); toast("Đã nộp bài."); if (conf.ai_first) askAi(sub); if (location.hash === "#/nop/" + id) location.hash = "#/da-lam/nop";
      } catch (err) { console.warn(err); send.disabled = false; send.textContent = "Nộp bài"; field.busy?.(false); msg.textContent = "Chưa nộp được. Kiểm tra mạng rồi bấm Nộp bài lần nữa."; }
    } }, T.kind === "speak" && h("div", null, h("b", null, "Nhớ có đủ các ý này"), h("ul", null, T.need.map(n => h("li", null, n)))), field.el, T.kind === "write" && h("fieldset", null, h("legend", null, "Tự soát trước khi nộp"), checks), !isDemo && conf.ai_first && h("p.soft", null, "Bài nộp được gửi cho Google Gemini để chấm. Đừng ghi địa chỉ, số điện thoại hay thông tin riêng tư."), msg, field.actions ? field.actions(send) : send));
}
export const shareConf = c => conf = c;
export async function initShared() { ix = await loadIndex(); all = await loadAll(); return { ix, all }; }
