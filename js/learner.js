import { h, show, pct, when, toast, say, speaker, lessonHtml } from "./ui.js";
import { store, isDemo, queue, flush, waiting, local } from "./store.js";
import { replay, verdict, buildReview, dueSkills, pick, shuffle, STATUS, NEED } from "./engine.js";
import { loadIndex, loadAll, vocabItems, poolMaker, skillInfo } from "./content.js";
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
const owed = () => ix.lessons.filter(l => st.lessons[l.id] || st.tests[l.id]).filter(l => { const s = lastSub(l.id); return !s || verdict(s) === "redo"; });

export function home() {
  const n = nextLesson(), due = dueSkills(st).length, todo = owed();
  const resume = n && local.read(sessKey(n.id));
  show(
    h("section.next", null, n ? [
      h("p", null, `Module ${n.module}`),
      h("h1", null, n.title),
      h("p", null, n.kind === "test" ? "Bài kiểm tra trộn cả module. Cần đúng ít nhất 80%." : due ? `Bắt đầu bằng ${Math.min(5, Math.max(3, due))} câu ôn bài cũ, rồi học bài mới.` : "Học bài mới, luyện tập, rồi tự nói hoặc viết."),
      h("a.main", { href: "#/hoc/" + n.id }, resume ? "Học tiếp bài đang dở" : n.kind === "test" ? "Làm bài kiểm tra" : "Bắt đầu học"),
    ] : [h("h1", null, "Bạn đã học hết các bài hiện có"), h("p", null, "Trong lúc chờ bài mới, hãy ôn lại để nhớ lâu hơn."), h("a.main", { href: "#/on" }, "Ôn tập")]),
    todo.length > 0 && h("section", null, h("h2", null, "Bài tự làm cần nộp"), h("ul.list", null, todo.map(l => h("li", null, h("a", { href: "#/nop/" + l.id }, l.title), h("span.soft", null, lastSub(l.id) ? "Cần làm lại" : "Chưa nộp"))))),
    h("section", null, h("h2", null, "Lộ trình"), ix.stages.map(s => stage(s))));
}
function stage(s) {
  const mods = ix.modules.filter(m => m.id[0] === String(s.id));
  const have = mods.filter(m => ix.lessons.some(l => l.module === m.id));
  const done = ix.lessons.filter(l => l.module[0] === String(s.id) && st.lessons[l.id]).length;
  const total = ix.lessons.filter(l => l.module[0] === String(s.id)).length;
  return h("details.stage", { open: have.length > 0 }, h("summary", null, h("b", null, `Chặng ${s.id}`), h("span", null, s.title), h("span.soft", null, total ? `${done}/${total} bài` : "Sắp có")),
    mods.map(m => {
      const ls = ix.lessons.filter(l => l.module === m.id);
      return h("div.mod", null, h("h3", null, `${m.id} ${m.title}`), ls.length ? h("ul.list", null, ls.map(l => {
        const sk = st.skills[l.skill], t = st.tests[l.id];
        const label = l.kind === "test" ? (st.lessons[l.id] ? "Đạt " + pct(t?.best ?? st.lessons[l.id].score) : t ? `Lần gần nhất ${pct(t.last)}` : "") : st.lessons[l.id] ? STATUS[sk?.status || "learning"] : "";
        return h("li", null, unlocked(l) ? h("a", { href: "#/hoc/" + l.id }, l.title) : h("span.soft", null, l.title), h("span.soft", null, label || (unlocked(l) ? "Đang mở" : "Chưa mở")));
      })) : h("p.soft", null, "Chưa có bài."));
    }));
}

const STEP = { review: "Nhớ lại bài cũ", card: "Bài mới", check: "Kiểm tra nhanh", guided: "Luyện tập", free: "Tự tạo câu", task: "Tự làm", redo: "Sửa lỗi", test: "Kiểm tra" };
export async function lesson(id) {
  const L = all.get(id), meta = ix.lessons.find(l => l.id === id);
  if (!L) return location.hash = "#/";
  if (!unlocked(meta)) { toast("Học xong bài trước để mở bài này."); return location.hash = "#/"; }
  let s = local.read(sessKey(id));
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
  }
  run(s, L);
}
export function review() {
  document.body.classList.remove("focus");
  const due = dueSkills(st);
  const intro = Object.values(st.skills).filter(k => k.introduced);
  if (!intro.length) return show(h("h1", null, "Ôn tập"), h("p", null, "Học xong bài đầu tiên thì phần ôn tập sẽ mở ở đây."), h("a.main", { href: "#/" }, "Về trang học"));
  const s = local.read(sessKey("on"));
  show(h("h1", null, "Ôn tập"),
    h("p", null, due.length ? `Có ${due.length} mục đến lượt ôn.` : "Chưa có mục nào đến lượt. Bạn vẫn có thể ôn thêm."),
    h("button.main", { onclick: () => run(s || { id: crypto.randomUUID(), kind: "review", lesson: "on", steps: buildReview(st, pool, 10, 6).map(x => ({ mode: "review", x })), pos: 0, res: [] }) }, s ? "Ôn tiếp" : "Bắt đầu ôn"),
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
  const leave = h("a.quiet", { href: s.kind === "review" ? "#/on" : "#/", onclick: e => { if (s.kind === "review") { e.preventDefault(); persist(); review(); } } }, "Lưu và thoát");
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
    if (c.words) return h("article.card", null, h("h1", null, "Từ mới"), h("ul.words", null, L.words.map(w => h("li", null, h("div.line", null, h("p.en", null, w.word), speaker(w.word)), h("p", null, h("b", null, w.vi), h("span.soft", null, ` ${w.type}  ${w.ipa}`)), h("p.en.small", null, w.chunk), h("p.en.small", null, w.eg)))), go);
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
    show(h("section.next", null, h("h1", null, s.kind === "test" ? (pass ? "Đạt bài kiểm tra" : "Chưa đạt lần này") : "Xong rồi"), h("p", null, `Đúng ${right} trên ${graded.length} câu (${pct(score)}).`),
      !pass && h("p", null, "Cần ít nhất 80%. Ôn lại phần dưới đây rồi làm lại, đề lần sau sẽ khác."),
      L?.task && !lastSub(L.id) ? h("a.main", { href: "#/nop/" + L.id }, L.task.kind === "speak" ? "Làm bài nói" : "Làm bài viết") : h("a.main", { href: "#/" }, "Về trang học")),
      wrong.length > 0 && h("section", null, h("h2", null, "Phần cần xem lại"), h("ul.list", null, wrong.map(k => { const i = skillInfo(k); return h("li", null, i.lesson ? h("a", { href: "#/hoc/" + i.lesson.id }, i.name) : i.name, h("span.soft", null, "Sẽ gặp lại ở lần học tới")); }))));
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
  const here = () => /^#\/(bai-nop|cham|nguoi)/.test(location.hash) && !document.querySelector(".marker fieldset");
  asking.add(s.id); failed.delete(s.id); if (here()) redraw();
  try { Object.assign(s, await store.aiMark(s.id)); if (st) calc(); }
  catch (e) { failed.set(s.id, e.message); }
  asking.delete(s.id); if (here()) redraw();
}
const SUB = { pending: "Chờ chấm", pass: "Đạt", redo: "Cần làm lại" };
export function mySubs() {
  show(h("h1", null, "Bài nộp"), !subs.length && h("p", null, "Chưa có bài nào. Cuối mỗi bài học có một bài nói hoặc viết để nộp."), h("div", null, [...subs].reverse().map(s => subCard(s))));
}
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
  show(h("a.quiet", { href: "#/" }, "Để sau"), h("h1", null, T.kind === "speak" ? "Bài nói" : "Bài viết"), h("p.lead", null, T.q),
    prev && verdict(prev) === "redo" && subCard(prev), prev && verdict(prev) === "pending" && h("p.hint", null, "Bài trước đang chờ chấm. Nộp thêm sẽ tạo một bài mới."),
    h("form.q", { onsubmit: async e => {
      e.preventDefault(); if (rec) { msg.textContent = "Bấm Dừng trước khi nộp."; return; }
      const v = field.get(); if (!v) return msg.textContent = field.empty;
      if (checks.some(c => !c.firstChild.checked)) return msg.textContent = "Tự soát từng ý bên trên rồi đánh dấu trước khi nộp.";
      send.disabled = true; send.textContent = "Đang nộp";
      try {
        const skills = L.kind === "test" ? L.tests : [L.skill];
        const sub = await store.addSub({ id: crypto.randomUUID(), learner_id: me.id, lesson: id, kind: T.kind, prompt: T.q, criteria: T.need, skills, body: "", ...v }, blob);
        subs.push(sub); local.drop(key); calc(); toast("Đã nộp bài."); askAi(sub); location.hash = "#/bai-nop";
      } catch (err) { console.warn(err); send.disabled = false; send.textContent = "Nộp bài"; msg.textContent = "Chưa nộp được. Kiểm tra mạng rồi bấm Nộp bài lần nữa."; }
    } }, field.el, h("fieldset", null, h("legend", null, "Tự soát trước khi nộp"), checks), !isDemo && h("p.soft", null, "Bài nộp được gửi cho Google Gemini để chấm. Đừng ghi địa chỉ, số điện thoại hay thông tin riêng tư."), msg, send));
}
export async function initShared() { ix = await loadIndex(); all = await loadAll(); return { ix, all }; }
