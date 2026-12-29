import { h, show, pct, when, toast, ask } from "./ui.js";
import { store, isDemo, SETTINGS } from "./store.js";
import { replay, STATUS, NEED, localDay, verdict } from "./engine.js";
import { skillInfo, loadTopics } from "./content.js";
import { adminStats, wordMap } from "./cards.js";
import { initShared, skillList, errorList, subCard, face, lookBody, titleOf, setGiven, givenState, dueText, shareConf } from "./learner.js";
import { dot } from "./icons.js";
import { download, csv, noteOf, fileName } from "./export.js";
let me, all, evs = new Map();
let ix, people = [], admins = [], data = new Map(), subs = [], dict = new Map(), tops = [], reps = [], decks = new Map(), given = [], notes = [], edits = [], conf = SETTINGS, off = false;
export async function start(p) { me = p; ({ ix, all } = await initShared()); await refresh(); }
export async function refresh() {
  off = false;
  // Chưa chạy bản cập nhật 3 hoặc 4 thì các phần này để trống, phần còn lại vẫn dùng được.
  const soft = (job, empty) => job.catch(e => { if (e.off) off = true; else console.warn(e); return empty; });
  [people, subs, admins, reps, given, notes, edits, conf] = await Promise.all([store.people(), store.subs(), store.admins().catch(() => []), store.reports().catch(() => []), soft(store.assignments(), []), soft(store.notices(), []), soft(store.content(), []), soft(store.settings(), SETTINGS)]);
  setGiven(given); shareConf(conf);
  tops = await loadTopics(edits).catch(() => []); dict = wordMap(all, tops);
  const ls = people.filter(p => p.role === "learner");
  const [cs, ev] = await Promise.all([Promise.all(ls.map(p => store.cards(p.id).catch(() => null))), Promise.all(ls.map(p => store.events(p.id)))]);
  decks = new Map(ls.map((p, i) => [p.id, cs[i]]));
  evs = new Map(ls.map((p, i) => [p.id, ev[i]]));
  data = new Map(ls.map((p, i) => [p.id, replay(ev[i], subs.filter(s => s.learner_id === p.id))]));
}
// Lưu, tải lại số liệu, rồi vẽ lại màn hình đang mở.
async function act(job, msg, redraw = () => dispatchEvent(new Event("hashchange"))) {
  try { await job(); await refresh(); if (msg) toast(msg); redraw(); return true; } catch (e) { console.warn(e); toast(e.message || "Chưa lưu được. Thử lại."); return false; }
}
const needSql = () => off && h("p.panel.note", { role: "status" }, "Vài phần chưa chạy được vì Supabase chưa có bản cập nhật 4. Mở SQL Editor, dán tệp cap-nhat-4.sql rồi bấm Run.");
const opt = (value, text, sel) => h("option", { value, selected: value === sel }, text);
const label = (text, el) => h("label.lab", null, h("span", null, text), el);
const remind = p => act(() => store.addNotice({ learner_id: p.id, body: `${p.name || "Bạn"} ơi, mấy hôm nay chưa học rồi. Vào làm một bài ngắn nhé.` }), `Đã nhắc ${name(p)}. Lời nhắn hiện khi mở web.`);
const name = p => p.name || p.email;
const nowAt = st => ix.lessons.find(l => !st.lessons[l.id]);
const pend = id => subs.filter(s => s.status === "pending" && (!id || s.learner_id === id));
const learners = () => people.filter(p => p.role === "learner");
const item = (title, meta, action) => h("li", null, h("div", null, h("b", null, title), h("span", null, meta)), action);
const go = (href, text) => h("a.second", { href }, text);
const idle = st => st.lastAt ? Math.round((new Date(new Date().toDateString()) - new Date(new Date(st.lastAt).toDateString())) / 864e5) : null;

export function home() {
  const ls = learners(), wait = people.filter(p => p.role === "pending"), todo = pend();
  const from = Date.now() - 7 * 864e5, week = [...evs.values()].flat().filter(e => new Date(e.at) >= from).map(e => e.data);
  const ans = week.filter(e => e.type === "answer"), sum = [["Bài học", week.filter(e => e.type === "finish" && e.kind !== "review").length], ["Câu trả lời", ans.length], ["Thẻ từ", week.filter(e => e.type === "cards").reduce((n, e) => n + e.n, 0)], ["Bài nộp", subs.filter(s => new Date(s.created_at) >= from).length]];
  const away = ls.map(p => [p, idle(data.get(p.id))]).filter(([, d]) => d >= 3);
  const num = (pic, n, text, href) => h(href ? "a.num1" : "div.num1", href && { href }, dot(pic), h("div", null, h("b", null, n), h("span", null, text)));
  show(h("h1.sr", null, "Tổng quan"), needSql(),
    h("div.nums", null, num("nhom", ls.length, "người học", "#/nguoi"), num("but", todo.length, "bài chưa chấm", "#/cham"), num("duyet", wait.length, "chờ duyệt"), num("co", reps.length, "lỗi được báo", "#/noi-dung")),
    h("div.cols", null,
      h("section.panel", null, h("h2", null, "Cần bạn xử lý"), wait.length + todo.length + away.length ? h("ul.rows", null,
        wait.map(p => { const inp = h("input.in", { placeholder: "Tên hiển thị", "aria-label": "Tên hiển thị cho " + p.email, value: p.name || "", required: true });
          return h("li.wait", null, h("form.inline", { onsubmit: async e => { e.preventDefault(); if (!inp.value.trim()) return inp.focus(); try { await store.setPerson(p.id, { role: "learner", name: inp.value.trim() }); await refresh(); toast("Đã cho phép học."); home(); } catch { toast("Chưa lưu được. Thử lại."); } } }, h("div", null, h("b", null, p.email), h("span", null, "Muốn vào học, tạo tài khoản " + when(p.created_at).toLowerCase())), h("div.row", null, inp, h("button.main", null, "Duyệt"), h("button.second", { type: "button", onclick: async () => await ask("Từ chối tài khoản này?", `${p.email} sẽ không vào học được. Bạn mở lại được trong mục Người học.`, "Để sau", "Từ chối") && act(() => store.setPerson(p.id, { role: "locked" }), "Đã từ chối.") }, "Từ chối")))); }),
        todo.slice(0, 4).map(s => item(`Bài ${s.kind === "speak" ? "nói" : "viết"} của ${who(s.learner_id)}`, `${titleOf(s.lesson)}, nộp ${when(s.created_at).toLowerCase()}`, go("#/cham", "Chấm"))),
        away.map(([p, d]) => item(`${name(p)} chưa học ${d} ngày`, nowAt(data.get(p.id))?.title ? `Đang dừng ở bài ${nowAt(data.get(p.id)).title}` : "Đã hết bài hiện có", h("div.row", null, !notes.some(n => n.learner_id === p.id && localDay(n.created_at) === localDay(new Date())) && h("button.second", { type: "button", onclick: () => remind(p) }, "Nhắc học"), go("#/nguoi/" + p.id, "Xem"))))) : h("p", null, "Không có việc nào đang chờ."),
        todo.length > 4 && h("p.soft", null, `Còn ${todo.length - 4} bài nữa trong mục Chấm bài.`)),
      h("section.panel", null, h("h2", null, "7 ngày qua"), h("dl.facts", null, sum.map(([a, b]) => h("div", null, h("dt", null, a), h("dd", null, b)))), ans.length > 0 && h("p", null, `Trả lời đúng ${pct(ans.filter(e => e.ok).length / ans.length)} số câu.`))));
}
const who = id => name(people.find(p => p.id === id) || { name: "Người học" });
export function content() {
  const title = h("input.in", { maxLength: 60, required: true, placeholder: "Ví dụ: Đồ ăn" });
  show(h("h1.sr", null, "Nội dung"), needSql(), h("div.cols", null,
    h("section.panel", null, h("h2", null, "Chủ đề từ vựng"), tops.length ? h("ul.rows", null, tops.map(t => { const n = t.words.filter(w => !w.hidden).length;
      return item(t.title, `${n} từ, ${t.ready ? "đang mở cho người học" : "chưa mở"}`, h("div.row", null, go("#/noi-dung/" + t.id, "Sửa"), h("button", { type: "button", class: t.ready ? "second" : "main", onclick: () => openTopic(t, !t.ready) }, t.ready ? "Đóng" : "Duyệt và mở"))); })) : h("p", null, "Chưa tải được danh sách chủ đề."),
      h("form.form", { onsubmit: e => { e.preventDefault(); if (!title.value.trim()) return title.focus(); const id = "W" + Date.now().toString(36); act(() => store.saveContent([{ kind: "topic", id, data: { title: title.value.trim(), open: false } }]), "Đã thêm chủ đề. Giờ thêm từ vào nhé.", () => location.hash = "#/noi-dung/" + id); } }, h("h3", null, "Thêm chủ đề"), h("div.row.nowrap", null, title, h("button.second", null, "Thêm"))),
      h("p.soft", null, "Chỗ sửa trên web được ưu tiên hơn ghi chú trong Obsidian.")),
    reportBox() || h("section.panel", null, h("h2", null, "Lỗi được báo"), h("p", null, "Chưa có ai báo lỗi nào."))));
}
const topicEdit = id => edits.find(e => e.kind === "topic" && e.id === id)?.data || {};
function openTopic(t, open) {
  // Câu trắc nghiệm cần ba nghĩa khác nhau để chọn.
  if (open && t.words.filter(w => !w.hidden).length < 4) return toast("Chủ đề cần ít nhất 4 từ rồi mới mở được.");
  return act(() => store.saveContent([{ kind: "topic", id: t.id, data: { ...topicEdit(t.id), open } }]), open ? `Đã mở chủ đề ${t.title}.` : `Đã đóng chủ đề ${t.title}.`);
}
const FIELDS = [["ipa", "Phiên âm"], ["type", "Từ loại"], ["vi", "Nghĩa"], ["chunk", "Cụm từ"], ["eg", "Câu ví dụ"]];
const wordRow = (t, w, patch = {}) => ({ kind: "word", id: `${t.id}/${w.key}`, data: { topic: t.id, key: w.key, word: w.word, ...Object.fromEntries(FIELDS.map(([k]) => [k, w[k] || ""])), hidden: !!w.hidden, ...patch } });
// Mỗi dòng một từ, các phần cách nhau bằng dấu |. Bắt buộc có từ và nghĩa.
export function parseWords(text, t) {
  const good = [], bad = [], seen = new Set(t.words.map(w => w.key));
  for (const line of text.split("\n").map(l => l.trim()).filter(Boolean)) {
    const [word = "", vi = "", ipa = "", type = "", chunk = "", eg = ""] = line.replace(/^\||\|$/g, "").split(/[|\t]/).map(x => x.trim()), key = word.toLowerCase();
    if (!word || !vi || word.length > 60 || line.length > 800) bad.push(`${line.slice(0, 60)}: cần có từ và nghĩa`);
    else if (seen.has(key)) bad.push(`${word}: đã có trong chủ đề`);
    else { seen.add(key); good.push(wordRow(t, { key, word, vi, ipa, type, chunk, eg })); }
  }
  return { good, bad };
}
export function topic(id, focusKey) {
  const t = tops.find(t => t.id === id); if (!t) return location.hash = "#/noi-dung";
  const want = focusKey && decodeURIComponent(focusKey), here = () => topic(id);
  const row = w => {
    const open = () => { const ins = FIELDS.map(([k, l]) => [k, l, h("input.in", { value: w[k] || "", maxLength: 300, required: k === "vi" })]);
      const f = h("form.form", { onsubmit: e => { e.preventDefault(); act(() => store.saveContent([wordRow(t, w, Object.fromEntries(ins.map(([k, , el]) => [k, el.value.trim()])))]), `Đã sửa từ ${w.word}.`, here); } }, h("h3", { lang: "en" }, w.word), ins.map(([, l, el]) => label(l, el)), h("div.row", null, h("button.main", null, "Lưu"), h("button.second", { type: "button", onclick: () => li.replaceChildren(...view()) }, "Hủy")));
      li.replaceChildren(f); f.querySelector("input").focus({ preventScroll: true }); };
    const view = () => [h("div", null, h("b", { lang: "en" }, w.word), h("span", null, [w.vi, w.ipa, w.type].filter(Boolean).join(", ")), w.eg && h("span", { lang: "en" }, w.eg)), h("div.row", null, h("button.second", { type: "button", "aria-label": "Sửa từ " + w.word, onclick: open }, "Sửa"), h("button.second", { type: "button", "aria-label": (w.hidden ? "Hiện từ " : "Ẩn từ ") + w.word, onclick: () => act(() => store.saveContent([wordRow(t, w, { hidden: !w.hidden })]), w.hidden ? `Đã hiện lại từ ${w.word}.` : `Đã ẩn từ ${w.word}.`, here) }, w.hidden ? "Hiện" : "Ẩn"))].map(x => (x.querySelectorAll(":empty").forEach(e => e.remove()), x));
    const li = h("li", { class: w.hidden ? "lock" : "" }, view());
    if (want === w.key) setTimeout(() => { open(); li.scrollIntoView({ block: "center" }); });
    return li;
  };
  const ta = h("textarea.in", { rows: 6, placeholder: "apple | quả táo | /ˈæpl/ | danh từ | a red apple | I eat an apple." }), msg = h("p.hint", { role: "status" });
  show(h("a.back", { href: "#/noi-dung" }, "Nội dung"), h("div.line", null, h("h1", null, t.title), h("button", { type: "button", class: t.ready ? "second" : "main", onclick: () => openTopic(t, !t.ready) }, t.ready ? "Đóng chủ đề" : "Duyệt và mở")), needSql(),
    h("div.cols", null, h("div", null, t.groups.filter(g => g.words.length).map(g => h("section.panel", null, h("h2", null, g.title), h("ul.rows", null, g.words.map(row)))), !t.words.length && h("p.panel", null, "Chủ đề này chưa có từ nào.")),
      h("form.panel.form", { onsubmit: e => { e.preventDefault(); const { good, bad } = parseWords(ta.value, t); if (!good.length) return msg.textContent = bad.length ? `Chưa thêm được. ${bad.join(". ")}.` : "Nhập ít nhất một từ.";
        act(() => store.saveContent(good), `Đã thêm ${good.length} từ.${bad.length ? ` Bỏ qua ${bad.length} dòng: ${bad.join("; ")}.` : ""}`, here); } },
        h("h2", null, "Thêm từ"), h("p.soft", null, "Mỗi dòng một từ, theo thứ tự: từ | nghĩa | phiên âm | từ loại | cụm từ | câu ví dụ. Chỉ từ và nghĩa là bắt buộc."), ta, msg, h("button.main", null, "Thêm từ"))));
}
function list() {
  const ls = learners();
  const locked = people.filter(p => p.role === "locked");
  const table = () => [["Tên", "Email", "Bài đã xong", "Tổng số bài", "Tỷ lệ đúng (%)", "Lỗi chưa sửa", "Từ đã học", "Từ đã nhớ", "Bài đã nộp", "Học gần nhất"], ...ls.map(p => { const st = data.get(p.id), c = adminStats(decks.get(p.id) || [], dict); return [p.name, p.email, Object.keys(st.lessons).length, ix.lessons.length, st.answers ? Math.round(st.right / st.answers * 100) : "", st.errors.filter(e => e.state !== "done").length, c.total, c.known, subs.filter(s => s.learner_id === p.id).length, st.lastAt ? localDay(st.lastAt) : ""]; })];
  show(h("h1.sr", null, "Người học"), needSql(), h("section.panel", null, h("div.line", null, h("h2", null, "Người học"), ls.length > 0 && h("button.second", { type: "button", onclick: () => download(`tien-do-${localDay(new Date())}.csv`, csv(table()), "text/csv") }, "Tải bảng CSV")),
    ls.length ? h("div.scroll", null, h("table", null, h("thead", null, h("tr", null, ["Tên", "Đang học", "Bài đã xong", "Tỷ lệ đúng", "Lỗi chưa sửa", "Học gần nhất"].map(t => h("th", { scope: "col" }, t)))),
      h("tbody", null, ls.map(p => { const st = data.get(p.id), n = nowAt(st); return h("tr", null, h("td", null, h("a.who", { href: "#/nguoi/" + p.id }, face(p), name(p))), h("td", null, n ? `${n.module} ${n.title}` : "Hết bài hiện có"), h("td", null, `${Object.keys(st.lessons).length}/${ix.lessons.length}`), h("td", null, st.answers ? pct(st.right / st.answers) : "–"), h("td", null, st.errors.filter(e => e.state !== "done").length), h("td", null, when(st.lastAt))); })))) : h("p", null, "Chưa có người học nào. Khi có người tạo tài khoản, bạn sẽ thấy ở mục Tổng quan để duyệt.")),
    locked.length > 0 && h("section.panel", null, h("h2", null, "Đang khóa hoặc đã từ chối"), h("ul.rows", null, locked.map(p => item(name(p), p.email || "", h("button.second", { type: "button", onclick: () => act(() => store.setPerson(p.id, { role: "learner" }), `Đã mở khóa cho ${name(p)}.`) }, "Mở khóa"))))));
}
const shut = p => ask(`Khóa tài khoản ${name(p)}?`, "Người này không vào học được cho tới khi bạn mở khóa. Tiến độ vẫn được giữ.", "Để sau", "Khóa").then(ok => ok && act(() => store.setPerson(p.id, { role: "locked" }), "Đã khóa tài khoản.", () => location.hash = "#/nguoi"));
export { list as people };
export async function person(id) {
  const p = people.find(x => x.id === id), st = data.get(id); if (!st) return location.hash = "#/nguoi";
  const tags = {}; st.errors.forEach(e => tags[e.tag || "Khác"] = (tags[e.tag || "Khác"] || 0) + 1);
  const top = Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 8), max = top[0]?.[1] || 1;
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); return [d, st.days[localDay(d)] || 0]; }), dm = Math.max(1, ...days.map(d => d[1]));
  const ta = h("textarea.in", { rows: 4, "aria-label": "Ghi chú", placeholder: "Chỉ admin thấy ghi chú này" });
  store.note(id).then(t => ta.value = t).catch(() => { ta.disabled = true; ta.placeholder = "Chưa tải được ghi chú. Tải lại trang để thử lại."; });
  const cnt = {}; Object.values(st.skills).forEach(k => cnt[k.status] = (cnt[k.status] || 0) + 1);
  show(h("a.back", { href: "#/nguoi" }, "Tất cả người học"), h("div.hello", null, face(p), h("div", null, h("h1", null, name(p)), p.goal && h("p", null, `Mục tiêu: ${p.goal}`))),
    h("dl.facts.panel", null, [["Số lần học", st.units], ["Bài đã xong", `${Object.keys(st.lessons).length}/${ix.lessons.length}`], ["Tỷ lệ đúng", st.answers ? pct(st.right / st.answers) : "–"], ["Thành thạo", cnt.mastered || 0], ["Cần ôn lại", cnt.review || 0], ["Học gần nhất", when(st.lastAt)]].map(([a, b]) => h("div", null, h("dt", null, a), h("dd", null, b)))),
    needSql(), h("div.cols", null, h("div", null,
    h("section.panel", null, h("h2", null, "Số câu trả lời trong 14 ngày"), h("div.days", { role: "img", "aria-label": days.map(([d, n]) => `${d.getDate()}/${d.getMonth() + 1}: ${n}`).join(", ") }, days.map(([d, n]) => h("div", { title: `${d.getDate()}/${d.getMonth() + 1}: ${n} câu` }, h("span", null, n || ""), h("i", { style: `height:${n / dm * 72}px` }), h("small", null, d.getDate()))))),
    h("section.panel", null, h("h2", null, "Lỗi hay gặp nhất"), top.length ? h("ul.bars", null, top.map(([t, n]) => h("li", null, h("span", null, t), h("i", { style: `width:${n / max * 100}%` }), h("b", null, n)))) : h("p.soft", null, "Chưa có lỗi nào.")),
    h("section.panel", null, h("h2", null, "Mức độ từng phần"), skillList(st, true)),
    deckBox(decks.get(id)),
    h("section.panel", null, h("h2", null, "Bài đã làm"), h("ul.rows", null, ix.lessons.filter(l => st.lessons[l.id] || st.tests[l.id]).map(l => h("li", null, h("div", null, h("b", null, l.title), h("span", null, `Đúng ${pct(st.tests[l.id] ? st.tests[l.id].last : st.lessons[l.id].score)}${st.tests[l.id]?.last < NEED.free ? ", dưới mức 80%" : ""}`)), h("a.second", { href: `#/nguoi/${id}/${l.id}` }, "Xem bài làm"))))),
    h("section.panel", null, h("h2", null, "Bài đã nộp"), subs.filter(s => s.learner_id === id).reverse().map(s => marked(s)), !subs.some(s => s.learner_id === id) && h("p.soft", null, "Chưa nộp bài nào.")),
    h("section.panel", null, h("h2", null, "Sổ lỗi"), errorList(st.errors, 30)),
    ), h("div", null, manage(p),
    h("section.panel", null, h("h2", null, "Ghi chú"), ta, h("button.main", { onclick: async () => { try { await store.saveNote(id, ta.value); toast("Đã lưu ghi chú."); } catch { toast("Chưa lưu được. Thử lại."); } } }, "Lưu ghi chú")))));
}
function manage(p) {
  const nm = h("input.in", { value: p.name || "", maxLength: 40, required: true }), n = p.daily_new ?? 10, many = h("select", null, [...new Set([0, 5, 10, 15, 20, 30, n])].sort((a, b) => a - b).map(x => opt(String(x), `${x} từ`, String(n))));
  const st = data.get(p.id), ahead = ix.lessons.filter((l, i) => i && !st.lessons[l.id] && !st.lessons[ix.lessons[i - 1].id]), boxes = ahead.map(l => [l.id, h("input", { type: "checkbox", checked: !!p.open_lessons?.includes(l.id) })]);
  const say = h("textarea.in", { rows: 2, maxLength: 500, placeholder: "Ví dụ: tối nay ôn lại bài số và giờ nhé." }), pw = h("div");
  return [h("form.panel.form", { onsubmit: e => { e.preventDefault(); if (!nm.value.trim()) return nm.focus(); const v = { name: nm.value.trim() }; if (+many.value !== n) v.daily_new = +many.value; const open = boxes.filter(([, b]) => b.checked).map(([id]) => id), old = (p.open_lessons || []).filter(id => ahead.some(l => l.id === id)); if (open.join() !== old.join()) v.open_lessons = open; act(() => store.setPerson(p.id, v), "Đã lưu."); } },
      h("h2", null, "Quản lý"), label("Tên hiển thị", nm), label("Số từ mới mỗi ngày", many), ahead.length > 0 && h("details.plain", null, h("summary", null, "Mở sẵn bài để học trước"), boxes.map(([id, b], i) => h("label.check", null, b, `${ahead[i].module} ${ahead[i].title}`))), h("button.main", null, "Lưu")),
    h("form.panel.form", { onsubmit: e => { e.preventDefault(); if (!say.value.trim()) return say.focus(); act(() => store.addNotice({ learner_id: p.id, body: say.value.trim() }), "Đã gửi. Lời nhắn hiện khi mở web."); } }, h("h2", null, "Nhắn cho người học"), say, h("button.second", null, "Gửi lời nhắn")),
    h("section.panel", null, h("h2", null, "Tài khoản"), h("div.row", null, h("button.second", { type: "button", onclick: () => saveNote(p) }, "Tải tiến độ cho Obsidian"), h("button.second", { type: "button", onclick: () => tempPassword(p, pw) }, "Đặt mật khẩu tạm"), h("button.second", { type: "button", onclick: () => shut(p) }, "Khóa tài khoản")), pw)];
}
const saveNote = p => download(fileName(p), noteOf(p, { st: data.get(p.id), ix, subs: subs.filter(s => s.learner_id === p.id), deck: adminStats(decks.get(p.id) || [], dict), titleOf, skillInfo }), "text/markdown");
async function tempPassword(p, box) {
  if (!await ask(`Đặt mật khẩu tạm cho ${name(p)}?`, "Mật khẩu cũ sẽ không dùng được nữa.", "Để sau", "Đặt mật khẩu")) return;
  const abc = "abcdefghjkmnpqrstuvwxyz23456789", pw = [...crypto.getRandomValues(new Uint32Array(10))].map(n => abc[n % abc.length]).join("");
  try { await store.setPassword(p.id, pw); } catch (e) { return toast(e.message); }
  box.replaceChildren(h("p", { role: "status" }, "Mật khẩu tạm: ", h("b.code", null, pw)), h("p.soft", null, "Chỉ hiện một lần. Gửi riêng cho người học và nhắc đổi lại trong Hồ sơ."));
}

// ---- Giao bài ----
const countOf = uid => ref => { const t = tops.find(t => t.id === ref), rows = new Set((decks.get(uid) || []).map(r => r.word)), ws = t?.words.filter(w => !w.hidden); return t && { title: t.title, have: ws.filter(w => rows.has(w.key)).length, all: ws.length }; };
export function assign() {
  const ls = learners(), to = h("select", null, ls.length > 1 && opt("", "Mọi người học"), ls.map(p => opt(p.id, name(p)))), kind = h("select", { onchange: () => swap() }, [["write", "Viết bài"], ["speak", "Ghi âm bài nói"], ["lesson", "Học một bài"], ["topic", "Học một chủ đề từ vựng"]].map(([v, t]) => opt(v, t)));
  const prompt = h("textarea.in", { rows: 3, maxLength: 1000, placeholder: "Ví dụ: viết 5 câu về gia đình bạn." }), les = h("select", null, ix.lessons.map(l => opt(l.id, `${l.module} ${l.title}`))), top = h("select", null, tops.filter(t => t.ready).map(t => opt(t.id, t.title))), due = h("input.in", { type: "date", min: localDay(new Date()) }), body = h("div"), msg = h("p.hint", { role: "status" });
  const swap = () => body.replaceChildren(kind.value === "lesson" ? label("Bài học", les) : kind.value === "topic" ? label("Chủ đề", top) : label("Đề bài", prompt)); swap();
  const all1 = h("textarea.in", { rows: 2, maxLength: 500, placeholder: "Ví dụ: cuối tuần này ôn lại bài cũ nhé." });
  const rows = given.map(a => ({ a, p: people.find(p => p.id === a.learner_id), s: data.has(a.learner_id) && givenState(a, { st: data.get(a.learner_id), subs: subs.filter(s => s.learner_id === a.learner_id), count: countOf(a.learner_id) }) })).filter(r => r.p).sort((x, y) => !!x.s?.done - !!y.s?.done || (x.a.due || "9").localeCompare(y.a.due || "9"));
  show(h("h1.sr", null, "Giao bài"), needSql(), h("div.cols", null,
    h("section.panel", null, h("h2", null, "Bài đã giao"), rows.length ? h("ul.rows", null, rows.map(({ a, p, s }) => item(s?.title || titleOf(a.ref), [name(p), s?.done ? (s.sent ? "đã nộp" : "đã xong") : dueText(a.due) || "không có hạn", !s?.done && s?.meta.toLowerCase()].filter(Boolean).join(", "),
      h("div.row", null, h("span", { class: "st " + (s?.done ? "pass" : dueText(a.due).startsWith("quá") ? "redo" : "pending") }, s?.done ? "Xong" : dueText(a.due).startsWith("quá") ? "Trễ hạn" : "Chưa làm"), h("button.quiet", { type: "button", onclick: async () => await ask("Bỏ bài đã giao này?", "Bài đã nộp, nếu có, vẫn được giữ.", "Để lại", "Bỏ") && act(() => store.dropAssignment(a.id), "Đã bỏ.") }, "Bỏ"))))) : h("p", null, "Chưa giao bài nào.")),
    h("div", null, h("form.panel.form", { onsubmit: e => { e.preventDefault(); const k = kind.value, own = k === "write" || k === "speak"; if (!ls.length) return msg.textContent = "Chưa có người học nào."; if (own && !prompt.value.trim()) return msg.textContent = "Ghi đề bài trước đã."; if (k === "topic" && !top.value) return msg.textContent = "Chưa có chủ đề nào đang mở.";
      act(() => store.addAssignments((to.value ? [to.value] : ls.map(p => p.id)).map(learner_id => ({ learner_id, kind: k, ref: k === "lesson" ? les.value : k === "topic" ? top.value : "", prompt: own ? prompt.value.trim() : "", due: due.value || null }))), "Đã giao bài."); } },
      h("h2", null, "Giao bài mới"), label("Cho ai", to), label("Việc cần làm", kind), body, label("Hạn, để trống nếu không cần", due), msg, h("button.main", null, "Giao bài")),
      h("form.panel.form", { onsubmit: e => { e.preventDefault(); if (!all1.value.trim()) return all1.focus(); act(() => store.addNotice({ learner_id: null, body: all1.value.trim() }), "Đã gửi cho mọi người học."); } }, h("h2", null, "Lời nhắn"), label("Nhắn cho mọi người học", all1), h("button.second", null, "Gửi lời nhắn"),
        notes.length > 0 && h("ul.rows", null, notes.slice(0, 5).map(n => item(n.body, `${n.learner_id ? who(n.learner_id) : "Mọi người học"}, ${when(n.created_at).toLowerCase()}`, h("button.quiet", { type: "button", onclick: () => act(() => store.dropNotice(n.id), "Đã xóa lời nhắn.") }, "Xóa"))))))));
}

// ---- Cài đặt ----
const SWITCH = [["signup_open", "Cho phép tự tạo tài khoản", "Tắt thì trang đăng nhập ẩn phần Tạo tài khoản."], ["approve_first", "Tài khoản mới phải chờ duyệt", "Nên để bật. Tắt thì ai có đường dẫn web cũng vào học được và dùng lượt chấm Gemini của bạn."], ["ai_first", "Gemini chấm trước", "Tắt thì bài nộp chỉ chờ bạn chấm."], ["tell_results", "Báo khi có kết quả chấm", "Người học thấy bài vừa chấm trong mục Hôm nay."]];
export function settings() {
  const ls = learners(), pick = h("select", { "aria-label": "Người được thêm làm admin" }, ls.map(p => opt(p.id, name(p))));
  const toggle = ([k, t, d]) => { const b = h("input", { type: "checkbox", role: "switch", checked: conf[k], disabled: off, onchange: async () => { if (k === "approve_first" && !b.checked && !await ask("Bỏ bước duyệt?", d.replace("Nên để bật. ", ""), "Giữ bước duyệt", "Bỏ bước duyệt")) return b.checked = true; if (!await act(() => store.saveSettings({ [k]: b.checked }), "Đã lưu.", () => {})) b.checked = !b.checked; } }); return h("label.check.sw", null, b, h("span", null, h("b", null, t), h("span.soft", null, d))); };
  show(h("h1.sr", null, "Cài đặt"), needSql(), h("div.cols.half", null,
    h("section.panel", null, h("h2", null, "Chung"), SWITCH.map(toggle)),
    h("div", null,
      h("section.panel", null, h("h2", null, "Admin"), h("ul.rows", null, (admins.length ? admins : [me]).map(p => item(name(p), p.id === me.id ? "Bạn" : p.email, p.id !== me.id && h("button.second", { type: "button", onclick: async () => await ask(`Bỏ quyền admin của ${name(p)}?`, "Người này trở lại làm người học.", "Để lại", "Bỏ quyền") && act(() => store.setPerson(p.id, { role: "learner" }), "Đã bỏ quyền admin.") }, "Bỏ quyền")))),
        ls.length > 0 && h("div.row", null, pick, h("button.second", { type: "button", onclick: async () => { const p = ls.find(p => p.id === pick.value); if (await ask(`Cho ${name(p)} làm admin?`, "Admin xem được bài của mọi người, chấm bài, khóa tài khoản và đổi cài đặt.", "Để sau", "Cho làm admin")) act(() => store.setPerson(p.id, { role: "admin" }), `${name(p)} đã là admin.`); } }, "Thêm admin"))),
      h("section.panel", null, h("h2", null, "Xuất dữ liệu"), h("p", null, "Tệp có thông tin riêng của người học. Cất trong thư mục rieng-tu, thư mục này không được đưa lên GitHub."),
        h("div.row", null, h("button.second", { type: "button", onclick: () => download(`sao-luu-${localDay(new Date())}.json`, JSON.stringify({ at: new Date().toISOString(), people, events: Object.fromEntries(evs), cards: Object.fromEntries(decks), submissions: subs, reports: reps, assignments: given, notices: notes, content: edits, settings: conf }, null, 1), "application/json") }, "Tải bản sao lưu")),
        ls.length > 0 && [h("h3", null, "Tiến độ cho Obsidian"), h("ul.rows", null, ls.map(p => item(name(p), "Bài đã xong, mức độ nhớ, từ hay quên, lỗi cần sửa", h("button.second", { type: "button", onclick: () => saveNote(p) }, "Tải tệp"))))]))));
}
export function personWork(id, lid) {
  const p = people.find(x => x.id === id), L = all.get(lid); if (!p || !L || !evs.has(id)) return location.hash = "#/";
  show(h("a.back", { href: "#/nguoi/" + id }, name(p)), h("h1", null, L.title), lookBody(L, evs.get(id), subs.filter(s => s.learner_id === id)));
}
let filter = { done: false, who: "", kind: "" };
export function mark() {
  const f = filter, set = p => { Object.assign(f, p); mark(); };
  const list = subs.filter(s => (s.status !== "pending") === f.done && (!f.who || s.learner_id === f.who) && (!f.kind || s.kind === f.kind)); if (f.done) list.sort((a, b) => a.reviewed_at < b.reviewed_at ? 1 : -1);
  const seg = (t, done) => h("button", { type: "button", "aria-pressed": String(f.done === done), onclick: () => set({ done }) }, t);
  show(h("h1.sr", null, "Chấm bài"), h("div.filter", null, h("div.seg", null, seg(`Chưa chấm (${pend().length})`, false), seg(`Đã chấm (${subs.length - pend().length})`, true)),
      h("select", { "aria-label": "Lọc theo người học", onchange: e => set({ who: e.target.value }) }, opt("", "Mọi người học", f.who), learners().map(p => opt(p.id, name(p), f.who))), h("select", { "aria-label": "Lọc theo loại bài", onchange: e => set({ kind: e.target.value }) }, [["", "Mọi loại bài"], ["write", "Bài viết"], ["speak", "Bài nói"]].map(([v, t]) => opt(v, t, f.kind)))),
    h("p", null, list.length ? "Kết quả của bạn được ưu tiên hơn Gemini. Bài bạn không chấm sẽ dùng kết quả của Gemini." : f.who || f.kind ? "Không có bài nào khớp bộ lọc." : f.done ? "Bạn chưa chấm bài nào." : "Bạn đã chấm hết các bài."),
    h("div.cards", null, list.slice(0, 60).map(s => h("div.box", null, h("h2", null, who(s.learner_id)), marked(s)))));
}
// Bài đã chấm có nút Chấm lại, mở lại khung chấm với nhận xét cũ.
function marked(s) {
  if (s.status === "pending") return marker(s);
  const box = h("div", null, subCard(s, h("button.second", { type: "button", onclick: () => box.replaceChildren(marker(s)) }, "Chấm lại")));
  return box;
}
function deckBox(list) {
  if (!list) return null;
  const s = adminStats(list, dict);
  return h("section.panel", null, h("h2", null, "Thẻ từ"), s.total ? [h("dl.facts", null, [["Đã học", s.total], ["Đã nhớ", s.known], ["Cần ôn hôm nay", s.due], ["Ôn trong hôm nay", s.today]].map(([a, b]) => h("div", null, h("dt", null, a), h("dd", null, b)))), s.weak.length > 0 && h("p", null, "Từ hay quên: ", h("span.en", null, s.weak.map(w => w.word).join(", ")))] : h("p.soft", null, "Chưa ôn thẻ nào."));
}
const fixLink = r => { const key = r.item.startsWith("the/") && r.item.slice(4).replace(/\/(lat|nghe|go|cau)$/, ""), t = key && tops.find(t => t.words.some(w => w.key === key)); return t && go(`#/noi-dung/${t.id}/${encodeURIComponent(key)}`, "Sửa từ này"); };
function reportBox() {
  if (!reps.length) return null;
  return h("section.panel", null, h("h2", null, `Lỗi được báo (${reps.length})`), reps.map(r => h("article.sub", null, h("div.line", null, h("b", null, r.kind), h("span.soft", null, when(r.created_at))), h("p.en", null, r.content), r.note && h("p", null, r.note), h("p.soft", null, `${name(people.find(p => p.id === r.learner_id) || { name: "Người học" })}, mã ${r.item}`),
    h("div.row", null, fixLink(r), h("button.second", { type: "button", onclick: async () => { try { await store.closeReport(r.id); reps = reps.filter(x => x !== r); toast("Đã đánh dấu xử lý xong."); content(); } catch (e) { toast(e.message); } } }, "Đã sửa xong")))));
}
const TAGS = ["Thiếu -s/-es", "To be", "Thiếu từ", "Trật tự từ", "Từ loại", "Từ vựng", "Chính tả", "Dấu câu, viết hoa", "Phát âm", "Thì", "Giới từ", "Khác"];
function marker(s) {
  const rows = h("div"), note = h("textarea.in", { rows: 3, "aria-label": "Nhận xét", placeholder: "Nhận xét ngắn cho người học", value: s.note || "" });
  const add = (x = {}) => rows.append(h("fieldset.err", null, h("legend", null, "Một lỗi"), h("input.in", { placeholder: "Câu sai", "aria-label": "Câu sai", value: x.answer || "" }), h("input.in", { placeholder: "Câu đúng", "aria-label": "Câu đúng", value: x.expected || "" }), h("select", { "aria-label": "Nhóm lỗi" }, TAGS.map(t => opt(t, t, x.tag))), h("input.in", { placeholder: "Vì sao sai", "aria-label": "Vì sao sai", value: x.why || "" }), h("button.quiet", { type: "button", onclick: e => e.target.closest("fieldset").remove() }, "Bỏ lỗi này")));
  const done = status => async () => {
    const errors = [...rows.children].map(r => { const [a, b, t, w] = r.querySelectorAll("input,select"); return { answer: a.value.trim(), expected: b.value.trim(), tag: t.value, why: w.value.trim() }; }).filter(e => e.expected);
    if (status === "redo" && !note.value.trim() && !errors.length) return toast("Ghi nhận xét hoặc thêm một lỗi để người học biết cần sửa gì.");
    try { await store.mark(s.id, { status, note: note.value.trim(), errors, reviewed_at: new Date().toISOString() }); await refresh(); toast(status === "pass" ? "Đã chấm: Đạt." : "Đã chấm: Nên sửa lại."); dispatchEvent(new Event("hashchange")); } catch { toast("Chưa lưu được. Thử lại."); }
  };
  if (s.status !== "pending") (s.errors || []).forEach(add);
  return subCard(s, h("div.marker", null, rows, h("button.quiet", { type: "button", onclick: () => add() }, "Thêm lỗi"), note, h("div.row", null, h("button.main", { onclick: done("pass") }, "Đạt"), h("button.second", { onclick: done("redo") }, "Nên sửa lại"))));
}
