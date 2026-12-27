import { h, show, pct, when, toast, say, speaker, lessonHtml } from "./ui.js";
import { store, isDemo, queue, flush, waiting, local } from "./store.js";
import { replay, verdict, buildReview, dueSkills, pick, shuffle, STATUS, NEED } from "./engine.js";
import { loadIndex, loadAll, vocabItems, poolMaker, findItem, skillInfo } from "./content.js";
import { question } from "./question.js";

let me, ix, all, pool, events = [], subs = [], st;
export async function start(profile) {
  me = profile;
  [ix, all] = await Promise.all([loadIndex(), loadAll()]);
  pool = poolMaker(all);
  await refresh();
}
export async function refresh() {
  await flush(me.id);
  const [e, s] = await Promise.all([store.events(me.id), store.subs(me.id)]);
  const have = new Set(e.map(x => x.id));
  events = [...e, ...waiting(me.id).filter(x => !have.has(x.id))]; subs = s; calc();
}
const calc = () => st = replay(events, subs);
function log(data) { events.push(queue(me.id, data)); }
const save = async () => { if (!await flush(me.id)) toast("Chưa có mạng. Bài làm đã giữ trên máy và sẽ tự gửi sau."); };
const sessKey = id => `dang-hoc.${me.id}.${id}`;
const nextLesson = () => ix.lessons.find(l => !st.lessons[l.id]);
const lastSub = id => subs.filter(s => s.lesson === id).at(-1);
const unlocked = l => { const i = ix.lessons.indexOf(l); return i === 0 || !!st.lessons[l.id] || !!st.lessons[ix.lessons[i - 1].id]; };
const owed = () => ix.lessons.filter(l => st.lessons[l.id] || st.tests[l.id]).filter(l => { const s = lastSub(l.id); return !s || verdict(s) === "redo"; }).sort((a, b) => !!lastSub(b.id) - !!lastSub(a.id));

const FACES = ["🦊", "🐱", "🐼", "🐰", "🐧", "🦉", "🌻", "🌙", "⭐", "🎬", "🎧", "☕"];
export const face = p => h("span.face", { "aria-hidden": "true" }, p.avatar || (p.name || p.email || "?").trim()[0].toUpperCase());
export const hello = (p, text) => h("div.hello", null, face(p), h("div", null, h("h1", null, `Xin chào, ${p.name || "bạn"}`), h("p", null, text)));
const btn = (href, text, cls = "main") => h("a." + cls, { href }, text);
const rowItem = (title, meta, action, state = "") => h("li", { class: state }, h("div", null, h("b", null, title), meta && h("span", null, meta)), action);
const shown = o => { const l = ix.lessons.find(x => x.id === o.lesson); return l ? l.title : "Ôn tập"; };
// Bài dở có thể nằm trên máy này hoặc trong nhật ký từ máy khác. Lấy bản đi xa hơn.
function resumeOf(id) {
  const here = local.read(sessKey(id)), log = st.open.find(o => o.lesson === id);
  if (!log) return here && here.pos > 0 && !st.lessons[id] ? here : null;
  if (here?.id === log.id && here.pos >= posOf(log)) return here;
  const steps = log.steps.map(([mode, v]) => mode === "card" ? { mode, ...(v === "g" ? { goals: true } : v === "w" ? { words: true } : v === "m" ? { mistakes: true } : { card: v }) } : { mode, x: findItem(all, v) });
  if (steps.some(x => x.mode !== "card" && !x.x)) return here;
  const res = log.steps.filter(([m, v]) => m !== "card" && v in log.answered).map(([mode, v]) => ({ k: findItem(all, v).k, ok: log.answered[v], mode }));
  return { id: log.id, kind: log.kind, lesson: id, steps, pos: posOf(log), res };
}
const posOf = o => o.steps.reduce((p, [m, v], i) => m !== "card" && v in o.answered ? i + 1 : p, 0);
const goResume = id => id === "on" ? "#/on" : "#/hoc/" + id;

export function home() {
  const n = nextLesson(), due = dueSkills(st).length, todo = owed();
  const open = st.open.map(o => resumeOf(o.lesson)).filter(Boolean);
  const cur = n && open.find(o => o.lesson === n.id);
  const others = open.filter(o => o !== cur);
  const doneN = Object.keys(st.lessons).length;
  show(
    h("section.banner", null, hello(me, doneN ? `Bạn đã xong ${doneN} trên ${ix.lessons.length} bài hiện có.` : "Cùng bắt đầu bài đầu tiên nhé."),
      n ? h("div.now", null, h("div", null, h("span", null, `${cur ? "Đang làm dở" : "Bài tiếp theo"}, module ${n.module}`), h("h2", null, n.title),
        cur ? h("progress", { max: cur.steps.length, value: cur.pos, "aria-label": `Đã làm ${cur.pos} trên ${cur.steps.length} bước` }) : h("p", null, n.kind === "test" ? "Cần đúng ít nhất 80%." : due ? "Ôn vài câu bài cũ rồi học bài mới." : "Học mới, luyện tập, rồi tự nói hoặc viết.")),
        btn("#/hoc/" + n.id, cur ? "Làm tiếp" : n.kind === "test" ? "Làm bài kiểm tra" : "Bắt đầu học"))
        : h("div.now", null, h("div", null, h("h2", null, "Bạn đã học hết các bài hiện có"), h("p", null, "Ôn lại trong lúc chờ bài mới.")), btn("#/on", "Ôn tập"))),
    (others.length > 0 || todo.length > 0) && h("section", null, h("h2", null, "Việc còn dở"), h("ul.rows", null,
      others.map(o => rowItem(shown(o), `Đã làm ${o.pos}/${o.steps.length} bước`, btn(goResume(o.lesson), "Làm tiếp", "second"))),
      todo.slice(0, 4).map(l => { const r = lastSub(l.id), T = all.get(l.id).task; return rowItem(l.title, r ? "Bài nộp cần làm lại" : T.kind === "speak" ? "Chưa nộp bài nói" : "Chưa nộp bài viết", btn("#/nop/" + l.id, r ? "Làm lại" : T.kind === "speak" ? "Ghi âm" : "Viết bài", "second")); })),
      todo.length > 4 && h("p.soft", null, `Còn ${todo.length - 4} bài chưa nộp nữa.`)),
    h("section", null, h("h2", null, "Lộ trình"), h("div.path", null, ix.stages.map(stage))));
}
function stage(s) {
  const ls = ix.lessons.filter(l => l.module[0] === String(s.id)), done = ls.filter(l => st.lessons[l.id]).length;
  const mods = ix.modules.filter(m => m.id[0] === String(s.id));
  const head = [h("b", null, `Chặng ${s.id}`), h("span", null, s.title)];
  if (!ls.length) return h("div.stage.later", null, h("div.sum", null, head, h("span.tag", null, "Sắp có")));
  const now = nextLesson();
  const have = mods.filter(m => ls.some(l => l.module === m.id)), later = mods.filter(m => !have.includes(m));
  return h("details.stage", { open: true }, h("summary.sum", null, head, h("span.tag", null, `${done}/${ls.length} bài`)),
    have.map(m => { const ml = ls.filter(l => l.module === m.id), d = ml.filter(l => st.lessons[l.id]).length;
      return h("details.mod", { open: now ? now.module === m.id : false }, h("summary", null, h("b", null, `${m.id} ${m.title}`), h("span.soft", null, `${d}/${ml.length}`)),
        h("ul.rows", null, ml.map(l => {
          const t = st.tests[l.id], ok = !!st.lessons[l.id], can = unlocked(l), r = !ok && resumeOf(l.id);
          const meta = l.kind === "test" ? (ok ? `Đạt ${pct(t?.best ?? st.lessons[l.id].score)}` : t ? `Lần gần nhất ${pct(t.last)}` : "Bài kiểm tra") : ok ? STATUS[st.skills[l.skill]?.status || "learning"] : r ? `Đã làm ${r.pos}/${r.steps.length} bước` : can ? "Sẵn sàng" : "Học xong bài trước để mở";
          return rowItem(l.title, meta, ok ? btn("#/xem/" + l.id, "Xem lại", "second") : can ? btn("#/hoc/" + l.id, r ? "Làm tiếp" : t ? "Làm lại" : "Học") : null, ok ? "done" : can ? "" : "lock");
        }))); }),
    later.length > 0 && h("p.soft", null, "Sắp có: " + later.map(m => m.title.toLowerCase()).join(", ") + "."));
}

// ---- Bài đã làm ----
export function work(tab) {
  const seen = ix.lessons.filter(l => st.lessons[l.id] || st.tests[l.id]).reverse();
  const tabs = h("div.seg", null, h("a", { href: "#/da-lam", "aria-current": !tab }, "Bài học"), h("a", { href: "#/da-lam/nop", "aria-current": !!tab }, `Bài nộp (${subs.length})`));
  if (tab) return show(h("h1", null, "Bài đã làm"), tabs, subs.length ? h("div.cards", null, [...subs].reverse().map(s => subCard(s))) : h("p", null, "Chưa có bài nộp. Cuối mỗi bài học có một bài nói hoặc viết."));
  show(h("h1", null, "Bài đã làm"), tabs, seen.length ? h("ul.rows", null, seen.map(l => {
    const d = st.lessons[l.id], t = st.tests[l.id], s = lastSub(l.id);
    return rowItem(l.title, [`Đúng ${pct(t ? t.last : d.score)}`, d ? when(d.at) : "chưa đạt", s ? `bài nộp: ${SUB[verdict(s)].toLowerCase()}` : "chưa nộp bài"].join(", "), btn("#/xem/" + l.id, "Xem lại", "second"));
  })) : h("p", null, "Làm xong bài đầu tiên, bạn sẽ xem lại được ở đây."));
}
export function look(id) {
  const L = all.get(id); if (!L || !(st.lessons[id] || st.tests[id])) return location.hash = "#/da-lam";
  const s = lastSub(id);
  show(btn("#/da-lam", "Bài đã làm", "back"), h("h1", null, L.title),
    h("div.row", null, h("button.second", { onclick: () => { local.drop(sessKey(id)); fresh = id; location.hash = "#/hoc/" + id; } }, L.kind === "test" ? "Làm lại bài kiểm tra" : "Học lại từ đầu"), L.task && (!s || verdict(s) === "redo") && btn("#/nop/" + id, "Nộp bài")),
    lookBody(L, events, subs));
}
let fresh = null;
// Dùng chung cho người học và admin.
export function lookBody(L, evs, sb) {
  const mine = evs.map(e => ({ at: e.at, ...e.data })).filter(e => e.lesson === L.id).sort((a, b) => a.at < b.at ? -1 : 1);
  const last = mine.filter(e => e.type === "finish").at(-1)?.session;
  const ans = mine.filter(e => e.type === "answer" && e.session === last);
  const wrong = ans.filter(e => !e.ok);
  const one = e => { const x = findItem(all, e.item); return h("li", { class: e.ok ? "ok" : "no" }, h("p", null, h("b", null, e.ok ? "Đúng. " : "Sai. "), x?.q || skillInfo(e.skill).name), x?.en && h("p.en", null, x.en), x?.say && h("div.line", null, h("p.en", null, x.say), speaker(x.say)), x?.s && h("p.en", null, x.s),
    !e.ok && h("p", null, "Trả lời: ", h("span.en.wrongline", null, e.answer || "chưa biết")), h("p", null, "Câu đúng: ", h("span.en", null, e.ok ? e.answer : e.expected)), !e.ok && e.why && h("p.soft", null, e.why)); };
  const ls = sb.filter(s => s.lesson === L.id).reverse();
  return [
    ls.length > 0 && h("section", null, h("h2", null, "Bài đã nộp"), h("div.cards", null, ls.map(s => subCard(s)))),
    h("section", null, h("h2", null, `Câu trả lời lần gần nhất (đúng ${ans.length - wrong.length}/${ans.length})`), wrong.length > 0 ? h("ul.answers", null, wrong.map(one)) : h("p", null, "Lần này không sai câu nào."),
      ans.length > wrong.length && h("details.more", null, h("summary", null, `Xem ${ans.length - wrong.length} câu đúng`), h("ul.answers", null, ans.filter(e => e.ok).map(one)))),
    L.cards.length > 0 && h("section", null, h("h2", null, "Đọc lại bài giảng"), L.cards.map(c => h("details.more", null, h("summary", null, c.title), lessonHtml(c.html))), h("details.more", null, h("summary", null, "Từ vựng"), wordList(L)), h("details.more", null, h("summary", null, "Lỗi hay gặp"), lessonHtml(L.mistakes)))];
}
const wordList = L => h("ul.words", null, L.words.map(w => h("li", null, h("div.line", null, h("p.en", null, w.word), speaker(w.word)), h("p", null, h("b", null, w.vi), h("span.soft", null, ` ${w.type}  ${w.ipa}`)), h("p.en.small", null, w.chunk), h("p.en.small", null, w.eg))));

// ---- Hồ sơ ----
export function profile(p, saved, out) {
  let av = p.avatar || "";
  const name = h("input.in", { id: "pn", maxLength: 40, required: true, value: p.name || "" }), goal = h("textarea.in", { id: "pg", rows: 2, maxLength: 200, value: p.goal || "", placeholder: "Ví dụ: nói chuyện được với người nước ngoài" });
  const pics = ["", ...FACES].map(f => h("button.pic", { type: "button", "aria-pressed": f === av, "aria-label": f ? "Biểu tượng " + f : "Dùng chữ cái đầu của tên", onclick: () => { av = f; pics.forEach((b, i) => b.setAttribute("aria-pressed", ["", ...FACES][i] === f)); } }, f || (p.name || "A")[0].toUpperCase()));
  const m1 = h("p.hint", { role: "status" }), m2 = h("p.hint", { role: "status" }), b1 = h("button.main", null, "Lưu hồ sơ"), b2 = h("button.second", null, "Đổi mật khẩu");
  const p1 = h("input.in", { id: "p1", type: "password", autocomplete: "new-password", minLength: 8, required: true }), p2 = h("input.in", { id: "p2", type: "password", autocomplete: "new-password", required: true });
  show(h("div.line", null, h("h1", null, "Hồ sơ của bạn"), h("button.quiet", { type: "button", onclick: out }, "Đăng xuất")),
    h("form.box", { onsubmit: async e => { e.preventDefault(); const v = { name: name.value.trim(), avatar: av, goal: goal.value.trim() }; if (!v.name) return m1.textContent = "Nhập tên của bạn."; b1.disabled = true; m1.textContent = ""; try { await store.saveMe(v); Object.assign(p, v); toast("Đã lưu hồ sơ."); saved(); } catch (x) { m1.textContent = x.message; } b1.disabled = false; } },
      h("label", { htmlFor: "pn" }, "Tên hiển thị"), name, h("fieldset", null, h("legend", null, "Biểu tượng"), h("div.pics", null, pics)), p.role === "learner" && [h("label", { htmlFor: "pg" }, "Mục tiêu học tiếng Anh"), goal], p.email && h("p.soft", null, `Email đăng nhập: ${p.email}`), m1, b1),
    !isDemo && h("form.box", { onsubmit: async e => { e.preventDefault(); if (p1.value !== p2.value) return m2.textContent = "Hai mật khẩu chưa giống nhau."; b2.disabled = true; m2.textContent = ""; try { await store.newPassword(p1.value); p1.value = p2.value = ""; toast("Đã đổi mật khẩu."); } catch (x) { m2.textContent = x.message; } b2.disabled = false; } },
      h("h2", null, "Đổi mật khẩu"), h("label", { htmlFor: "p1" }, "Mật khẩu mới, ít nhất 8 ký tự"), p1, h("label", { htmlFor: "p2" }, "Nhập lại mật khẩu mới"), p2, m2, b2));
}

const STEP = { review: "Nhớ lại bài cũ", card: "Bài mới", check: "Kiểm tra nhanh", guided: "Luyện tập", free: "Tự tạo câu", task: "Tự làm", redo: "Sửa lỗi", test: "Kiểm tra" };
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
      ...Q("review", buildReview(st, k => k === L.skill || k === L.vskill ? [] : pool(k), 5)),
      { mode: "card", goals: true }, ...L.cards.map((_, i) => ({ mode: "card", card: i })), { mode: "card", words: true },
      ...Q("check", L.check), { mode: "card", mistakes: true },
      ...Q("guided", [...L.guided, ...shuffle(vocabItems(L, ["nghia"])).slice(0, 3)]),
      ...Q("free", [...L.free, ...shuffle(vocabItems(L, ["go"])).slice(0, 3)]),
    ];
    s = { id: crypto.randomUUID(), kind: L.kind, lesson: id, steps, pos: 0, res: [] };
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
  const due = dueSkills(st);
  const intro = Object.values(st.skills).filter(k => k.introduced);
  if (!intro.length) return show(h("h1", null, "Ôn tập"), h("p", null, "Học xong bài đầu tiên thì phần ôn tập sẽ mở ở đây."), h("a.main", { href: "#/" }, "Về trang học"));
  const s = resumeOf("on");
  show(h("h1", null, "Ôn tập"),
    h("p", null, due.length ? `Có ${due.length} mục đến lượt ôn.` : "Chưa có mục nào đến lượt. Bạn vẫn có thể ôn thêm."),
    h("button.main", { onclick: () => { if (s) return run(s); const o = { id: crypto.randomUUID(), kind: "review", lesson: "on", steps: buildReview(st, pool, 10, 6).map(x => ({ mode: "review", x })), pos: 0, res: [] }; begin(o); run(o); } }, s ? "Ôn tiếp" : "Bắt đầu ôn"),
    h("h2", null, "Mức độ nhớ"), skillList(st));
}
export function skillList(st, admin) {
  const ks = Object.values(st.skills).filter(k => k.status !== "new");
  if (!ks.length) return h("p.soft", null, "Chưa có dữ liệu.");
  return h("div.scroll", null, h("table", null, h("thead", null, h("tr", null, ["Nội dung", "Mức độ", "Có gợi ý", "Tự làm", "Ôn lại"].map(t => h("th", null, t)))),
    h("tbody", null, ks.map(k => h("tr", null, h("td", null, skillInfo(k.k).name), h("td", null, h("span.st", { class: "st " + k.status }, STATUS[k.status])), h("td", null, pct(k.g)), h("td", null, pct(k.f)),
      h("td", null, k.due == null ? "–" : k.due <= st.units ? "Lần học tới" : `Sau ${k.due - st.units + 1} lần học`))))));
}

function run(s, L) {
  document.body.classList.add("focus");
  const key = sessKey(s.lesson);
  const persist = () => local.write(key, s);
  const leave = h("a.quiet.exit", { href: s.kind === "review" ? "#/on" : "#/", onclick: e => { if (s.kind === "review") { e.preventDefault(); persist(); review(); } } }, "Lưu và thoát");
  const next = () => { s.pos++; persist(); step(); };
  function redo() {
    // Mỗi điểm sai được làm lại một lần bằng câu khác.
    if (s.redone || s.kind === "test") return false;
    s.redone = true;
    const taken = new Set(s.steps.map(x => x.x?.id));
    const add = [...new Set(s.res.filter(r => !r.ok).map(r => r.k))].slice(0, 4).flatMap(k => pick(pool(k), st.skills[k]?.seen, 1, taken));
    s.steps.push(...add.map(x => ({ mode: "redo", x }))); persist();
    return add.length > 0;
  }
  function step() {
    if (s.pos >= s.steps.length && !redo()) return end();
    const c = s.steps[s.pos], num = s.pos + 1;
    const head = h("header.bar", null, h("div", null, h("b", null, STEP[c.mode]), h("span.soft", null, `${num} / ${s.steps.length}`)), h("progress", { max: s.steps.length, value: s.pos, "aria-label": "Tiến độ bài học" }), leave);
    if (c.mode === "card") return show(head, card(c));
    show(head, question(c.x, r => {
      s.res.push({ k: c.x.k, ok: r.ok, mode: c.mode });
      log({ type: "answer", session: s.id, lesson: s.lesson, skill: c.x.k, item: c.x.id, mode: c.mode, ok: r.ok, answer: r.answer.slice(0, 500), ...(r.ok ? {} : { expected: r.expected, tag: r.tag, why: r.why }) });
      s.pos++; persist(); s.pos--; flush(me.id);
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
    const graded = s.res.filter(r => s.kind === "lesson" ? ["guided", "free", "check"].includes(r.mode) : r.mode !== "redo");
    const right = graded.filter(r => r.ok).length, score = graded.length ? right / graded.length : 1;
    document.body.classList.remove("focus");
    log({ type: "finish", session: s.id, kind: s.kind, lesson: s.lesson, score });
    local.drop(key); calc(); await save();
    const wrong = [...new Set(s.res.filter(r => !r.ok).map(r => r.k))];
    const pass = s.kind !== "test" || score >= NEED.free;
    show(h("section.banner.end", null, h("h1", null, s.kind === "test" ? (pass ? "Đạt bài kiểm tra" : "Chưa đạt lần này") : "Xong rồi"), h("p", null, `Đúng ${right} trên ${graded.length} câu (${pct(score)}).`),
      !pass && h("p", null, "Cần ít nhất 80%. Ôn lại phần dưới đây rồi làm lại, đề lần sau sẽ khác."),
      L?.task && !lastSub(L.id) ? h("a.main", { href: "#/nop/" + L.id }, L.task.kind === "speak" ? "Làm bài nói" : "Làm bài viết") : h("a.main", { href: "#/" }, "Về trang học"), L && pass && h("a.second", { href: "#/xem/" + L.id }, "Xem lại bài vừa làm")),
      wrong.length > 0 && h("section", null, h("h2", null, "Phần cần xem lại"), h("ul.rows", null, wrong.map(k => { const i = skillInfo(k); return rowItem(i.name, "Sẽ gặp lại ở lần học tới", i.lesson && st.lessons[i.lesson.id] ? btn("#/xem/" + i.lesson.id, "Xem lại", "second") : null); }))));
  }
  step();
}

export function errors() {
  const open = st.errors.filter(e => e.state !== "done"), done = st.errors.length - open.length;
  show(h("h1", null, "Sổ lỗi"), h("p", null, st.errors.length ? `Còn ${open.length} lỗi cần luyện, đã sửa được ${done}. Một lỗi được gạch khi bạn làm đúng câu khác ở hai lần học.` : "Chưa có lỗi nào. Khi bạn trả lời sai, câu đó sẽ nằm ở đây kèm lời giải thích."), errorList(st.errors));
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
const SUB = { pending: "Chờ chấm", pass: "Đạt", redo: "Cần làm lại" };
export function subCard(s, extra) {
  const box = h("article.sub", null, h("div.line", null, h("b", null, all?.get(s.lesson)?.title || ix?.lessons.find(l => l.id === s.lesson)?.title || s.lesson), h("span.st", { class: "st " + verdict(s) }, asking.has(s.id) ? "Gemini đang chấm" : SUB[verdict(s)])),
    h("p.soft", null, `${when(s.created_at)}. ${s.prompt}`), s.body && h("p.en.bodytext", null, s.body));
  if (s.audio_path) { const b = h("button.quiet", { type: "button", onclick: async () => { try { b.replaceWith(h("audio", { controls: true, src: await store.audioUrl(s.audio_path) })); } catch { toast("Chưa mở được bản ghi âm. Thử lại sau."); } } }, "Mở bản ghi âm"); box.append(b); }
  const by = (who, status, note, errs) => box.append(h("section.by", null, h("div.line", null, h("h3", null, who), h("span.st", { class: "st " + status }, SUB[status])), note && h("p", null, note), errs?.length > 0 && errorList(errs)));
  if (s.status !== "pending") by("Admin chấm", s.status, s.note, s.errors);
  if (["pass", "redo"].includes(s.ai_status)) by("Gemini chấm", s.ai_status, s.ai_note, s.ai_errors);
  else if (!isDemo && !asking.has(s.id) && s.status === "pending") box.append(h("div.row", null, h("span.soft", null, failed.get(s.id) || "Gemini chưa chấm bài này."), h("button.quiet", { type: "button", onclick: () => askAi(s) }, "Nhờ Gemini chấm")));
  if (extra) box.append(extra);
  return box;
}

export function task(id) {
  const L = all.get(id); if (!L?.task || !(st.lessons[id] || st.tests[id])) return location.hash = "#/";
  const T = L.task, prev = lastSub(id), key = `nhap.${me.id}.${id}`;
  let blob = null, rec = null, stopT = null;
  const checks = T.need.map(n => h("label.check", null, h("input", { type: "checkbox" }), n));
  const msg = h("p.hint", { role: "status" });
  const send = h("button.main", { type: "submit" }, "Nộp bài");
  let field;
  if (T.kind === "write") {
    const count = h("span.soft"), ta = h("textarea.in", { rows: 8, lang: "en", spellcheck: false, autocapitalize: "sentences", "aria-label": "Bài viết", value: local.read(key, "") });
    const upd = () => { const n = ta.value.trim().split(/\s+/).filter(Boolean).length; count.textContent = `${n} từ${T.min ? `, nên có ít nhất ${T.min} từ` : ""}`; local.write(key, ta.value); };
    ta.addEventListener("input", upd); upd();
    field = { el: h("div", null, ta, count), get: () => ta.value.trim() ? { body: ta.value.trim() } : null, empty: "Bạn chưa viết gì." };
  } else {
    const box = h("div.rec"), btn = h("button.play", { type: "button" }, "Bắt đầu ghi âm"), info = h("p.soft", null, "Tối đa 60 giây. Bạn nghe lại được trước khi nộp.");
    box.append(btn, info);
    btn.onclick = async () => {
      if (rec) return rec.stop();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg"].find(t => MediaRecorder.isTypeSupported(t));
        rec = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 48000 });
        const parts = [], t0 = Date.now();
        rec.ondataavailable = e => parts.push(e.data);
        rec.onstop = () => { clearInterval(stopT); stream.getTracks().forEach(t => t.stop()); blob = new Blob(parts, { type: rec.mimeType }); rec = null; btn.textContent = "Ghi âm lại"; box.querySelector("audio")?.remove(); box.append(h("audio", { controls: true, src: URL.createObjectURL(blob) })); info.textContent = "Nghe lại. Nếu chưa ưng, bấm Ghi âm lại."; };
        rec.start(); btn.textContent = "Dừng";
        const tick = () => { const n = Math.round((Date.now() - t0) / 1000); info.textContent = `Đang ghi: ${n} giây`; if (n >= 60 || !box.isConnected) rec?.stop(); };
        stopT = setInterval(tick, 500); tick();
      } catch { info.textContent = "Chưa dùng được micro. Mở cài đặt trình duyệt, cho phép trang này dùng micro rồi bấm lại."; rec = null; }
    };
    field = { el: box, get: () => blob ? {} : null, empty: "Bạn chưa ghi âm." };
  }
  show(h("a.quiet.exit", { href: "#/" }, "Để sau"), h("h1", null, T.kind === "speak" ? "Bài nói" : "Bài viết"), h("p.lead", null, T.q),
    prev && verdict(prev) === "redo" && subCard(prev), prev && verdict(prev) === "pending" && h("p.hint", null, "Bài trước đang chờ chấm. Nộp thêm sẽ tạo một bài mới."),
    h("form.q", { onsubmit: async e => {
      e.preventDefault(); if (rec) { msg.textContent = "Bấm Dừng trước khi nộp."; return; }
      const v = field.get(); if (!v) return msg.textContent = field.empty;
      if (checks.some(c => !c.firstChild.checked)) return msg.textContent = "Tự soát từng ý bên trên rồi đánh dấu trước khi nộp.";
      send.disabled = true; send.textContent = "Đang nộp";
      try {
        const skills = L.kind === "test" ? L.tests : [L.skill];
        const sub = await store.addSub({ id: crypto.randomUUID(), learner_id: me.id, lesson: id, kind: T.kind, prompt: T.q, criteria: T.need, skills, body: "", ...v }, blob);
        subs.push(sub); local.drop(key); calc(); toast("Đã nộp bài."); askAi(sub); location.hash = "#/da-lam/nop";
      } catch (err) { console.warn(err); send.disabled = false; send.textContent = "Nộp bài"; msg.textContent = "Chưa nộp được. Kiểm tra mạng rồi bấm Nộp bài lần nữa."; }
    } }, field.el, h("fieldset", null, h("legend", null, "Tự soát trước khi nộp"), checks), !isDemo && h("p.soft", null, "Bài nộp được gửi cho Google Gemini để chấm. Đừng ghi địa chỉ, số điện thoại hay thông tin riêng tư."), msg, send));
}
export async function initShared() { ix = await loadIndex(); all = await loadAll(); return { ix, all }; }
