import { h, show, pct, when, toast } from "./ui.js";
import { store, isDemo } from "./store.js";
import { replay, STATUS, NEED, localDay } from "./engine.js";
import { skillInfo, loadTopics } from "./content.js";
import { adminStats, wordMap } from "./cards.js";
import { initShared, skillList, errorList, subCard, hello, face, lookBody } from "./learner.js";
let me, all, evs = new Map();
let ix, people = [], data = new Map(), subs = [], dict = new Map(), reps = [], decks = new Map();
export async function start(p) { me = p; ({ ix, all } = await initShared()); dict = wordMap(all, await loadTopics().catch(() => [])); await refresh(); }
export async function refresh() {
  [people, subs] = await Promise.all([store.people(), store.subs()]);
  const ls = people.filter(p => p.role === "learner");
  // Chưa chạy bản cập nhật 3 thì hai phần này để trống.
  reps = await store.reports().catch(() => []);
  decks = new Map(await Promise.all(ls.map(async p => [p.id, await store.cards(p.id).catch(() => null)])));
  const ev = await Promise.all(ls.map(p => store.events(p.id)));
  evs = new Map(ls.map((p, i) => [p.id, ev[i]]));
  data = new Map(ls.map((p, i) => [p.id, replay(ev[i], subs.filter(s => s.learner_id === p.id))]));
}
const name = p => p.name || p.email;
const nowAt = st => ix.lessons.find(l => !st.lessons[l.id]);
const pend = id => subs.filter(s => s.status === "pending" && (!id || s.learner_id === id));
export const pendingCount = () => pend().length;

export function home() {
  const ls = people.filter(p => p.role === "learner"), wait = people.filter(p => p.role === "pending");
  show(h("section.banner", null, hello(me, ls.length ? `Bạn đang theo dõi ${ls.length} người học.` : "Chưa có người học nào."),
      pend().length > 0 && h("div.now", null, h("div", null, h("h2", null, `${pend().length} bài bạn chưa chấm`), h("p", null, "Bài bạn không chấm sẽ dùng kết quả của Gemini.")), h("a.main", { href: "#/cham" }, "Chấm bài"))),
    h("h2", null, "Người học"),
    ls.length ? h("div.scroll", null, h("table", null, h("thead", null, h("tr", null, ["Tên", "Đang học", "Bài đã xong", "Tỷ lệ đúng", "Lỗi chưa sửa", "Học gần nhất"].map(t => h("th", null, t)))),
      h("tbody", null, ls.map(p => { const st = data.get(p.id), n = nowAt(st); return h("tr", null, h("td", null, h("a", { href: "#/nguoi/" + p.id }, name(p))), h("td", null, n ? `${n.module} ${n.title}` : "Hết bài hiện có"), h("td", null, `${Object.keys(st.lessons).length}/${ix.lessons.length}`), h("td", null, st.answers ? pct(st.right / st.answers) : "–"), h("td", null, st.errors.filter(e => e.state !== "done").length), h("td", null, when(st.lastAt))); })))) : h("p", null, "Chưa có người học. Tạo tài khoản trong Supabase, mục Authentication, rồi quay lại đây để cho phép học."),
    wait.length > 0 && h("section", null, h("h2", null, "Tài khoản chờ cho phép"), wait.map(p => {
      const inp = h("input.in", { placeholder: "Tên hiển thị", "aria-label": "Tên hiển thị cho " + p.email });
      return h("form.inline", { onsubmit: async e => { e.preventDefault(); if (!inp.value.trim()) return inp.focus(); try { await store.setPerson(p.id, { role: "learner", name: inp.value.trim() }); await refresh(); toast("Đã cho phép học."); home(); } catch { toast("Chưa lưu được. Thử lại."); } } }, h("span", null, p.email), inp, h("button.main", null, "Cho phép học"));
    })));
}
export async function person(id) {
  const p = people.find(x => x.id === id), st = data.get(id); if (!st) return location.hash = "#/";
  const tags = {}; st.errors.forEach(e => tags[e.tag || "Khác"] = (tags[e.tag || "Khác"] || 0) + 1);
  const top = Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 8), max = top[0]?.[1] || 1;
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); return [d, st.days[localDay(d)] || 0]; }), dm = Math.max(1, ...days.map(d => d[1]));
  const ta = h("textarea.in", { rows: 4, "aria-label": "Ghi chú", placeholder: "Chỉ admin thấy ghi chú này" });
  store.note(id).then(t => ta.value = t).catch(() => { ta.disabled = true; ta.placeholder = "Chưa tải được ghi chú. Tải lại trang để thử lại."; });
  const cnt = {}; Object.values(st.skills).forEach(k => cnt[k.status] = (cnt[k.status] || 0) + 1);
  show(h("a.back", { href: "#/" }, "Tất cả người học"), h("div.hello", null, face(p), h("div", null, h("h1", null, name(p)), p.goal && h("p", null, `Mục tiêu: ${p.goal}`))),
    h("dl.facts", null, [["Số lần học", st.units], ["Bài đã xong", `${Object.keys(st.lessons).length}/${ix.lessons.length}`], ["Tỷ lệ đúng", st.answers ? pct(st.right / st.answers) : "–"], ["Thành thạo", cnt.mastered || 0], ["Cần ôn lại", cnt.review || 0], ["Học gần nhất", when(st.lastAt)]].map(([a, b]) => h("div", null, h("dt", null, a), h("dd", null, b)))),
    h("section", null, h("h2", null, "Số câu trả lời trong 14 ngày"), h("div.days", { role: "img", "aria-label": days.map(([d, n]) => `${d.getDate()}/${d.getMonth() + 1}: ${n}`).join(", ") }, days.map(([d, n]) => h("div", { title: `${d.getDate()}/${d.getMonth() + 1}: ${n} câu` }, h("span", null, n || ""), h("i", { style: `height:${n / dm * 72}px` }), h("small", null, d.getDate()))))),
    h("section", null, h("h2", null, "Lỗi hay gặp nhất"), top.length ? h("ul.bars", null, top.map(([t, n]) => h("li", null, h("span", null, t), h("i", { style: `width:${n / max * 100}%` }), h("b", null, n)))) : h("p.soft", null, "Chưa có lỗi nào.")),
    h("section", null, h("h2", null, "Mức độ từng phần"), skillList(st, true)),
    deckBox(decks.get(id)),
    h("section", null, h("h2", null, "Bài đã làm"), h("ul.rows", null, ix.lessons.filter(l => st.lessons[l.id] || st.tests[l.id]).map(l => h("li", null, h("div", null, h("b", null, l.title), h("span", null, `Đúng ${pct(st.tests[l.id] ? st.tests[l.id].last : st.lessons[l.id].score)}${st.tests[l.id]?.last < NEED.free ? ", dưới mức 80%" : ""}`)), h("a.second", { href: `#/nguoi/${id}/${l.id}` }, "Xem bài làm"))))),
    h("section", null, h("h2", null, "Bài đã nộp"), subs.filter(s => s.learner_id === id).reverse().map(s => s.status === "pending" ? marker(s) : subCard(s)), !subs.some(s => s.learner_id === id) && h("p.soft", null, "Chưa nộp bài nào.")),
    h("section", null, h("h2", null, "Sổ lỗi"), errorList(st.errors, 30)),
    h("section", null, h("h2", null, "Ghi chú"), ta, h("button.main", { onclick: async () => { try { await store.saveNote(id, ta.value); toast("Đã lưu ghi chú."); } catch { toast("Chưa lưu được. Thử lại."); } } }, "Lưu ghi chú")));
}
export function personWork(id, lid) {
  const p = people.find(x => x.id === id), L = all.get(lid); if (!p || !L || !evs.has(id)) return location.hash = "#/";
  show(h("a.back", { href: "#/nguoi/" + id }, name(p)), h("h1", null, L.title), lookBody(L, evs.get(id), subs.filter(s => s.learner_id === id)));
}
export function mark() {
  const list = pend();
  show(h("h1", null, "Chấm bài"), list.length > 0 && h("p", null, "Kết quả của bạn được ưu tiên hơn Gemini. Bài bạn không chấm sẽ dùng kết quả của Gemini."), !list.length && h("p", null, "Bạn đã chấm hết các bài."), reportBox(), list.map(s => h("div.box", null, h("h2", null, name(people.find(p => p.id === s.learner_id) || { name: "Người học" })), marker(s))));
}
function deckBox(list) {
  if (!list) return null;
  const s = adminStats(list, dict);
  return h("section", null, h("h2", null, "Thẻ từ"), s.total ? [h("dl.facts", null, [["Đã học", s.total], ["Đã nhớ", s.known], ["Cần ôn hôm nay", s.due], ["Ôn trong hôm nay", s.today]].map(([a, b]) => h("div", null, h("dt", null, a), h("dd", null, b)))), s.weak.length > 0 && h("p", null, "Từ hay quên: ", h("span.en", null, s.weak.map(w => w.word).join(", ")))] : h("p.soft", null, "Chưa ôn thẻ nào."));
}
function reportBox() {
  if (!reps.length) return null;
  return h("section", null, h("h2", null, `Nội dung bị báo lỗi (${reps.length})`), reps.map(r => h("article.sub", null, h("div.line", null, h("b", null, r.kind), h("span.soft", null, when(r.created_at))), h("p.en", null, r.content), r.note && h("p", null, r.note), h("p.soft", null, `${name(people.find(p => p.id === r.learner_id) || { name: "Người học" })}, mã ${r.item}`),
    h("button.second", { type: "button", onclick: async () => { try { await store.closeReport(r.id); reps = reps.filter(x => x !== r); toast("Đã đánh dấu xử lý xong."); mark(); } catch (e) { toast(e.message); } } }, "Đã sửa xong"))));
}
const TAGS = ["Thiếu -s/-es", "To be", "Thiếu từ", "Trật tự từ", "Từ loại", "Từ vựng", "Chính tả", "Dấu câu, viết hoa", "Phát âm", "Thì", "Giới từ", "Khác"];
function marker(s) {
  const rows = h("div"), note = h("textarea.in", { rows: 3, "aria-label": "Nhận xét", placeholder: "Nhận xét ngắn cho người học" });
  const add = () => rows.append(h("fieldset.err", null, h("legend", null, "Một lỗi"), h("input.in", { placeholder: "Câu sai", "aria-label": "Câu sai" }), h("input.in", { placeholder: "Câu đúng", "aria-label": "Câu đúng" }), h("select", { "aria-label": "Nhóm lỗi" }, TAGS.map(t => h("option", null, t))), h("input.in", { placeholder: "Vì sao sai", "aria-label": "Vì sao sai" }), h("button.quiet", { type: "button", onclick: e => e.target.closest("fieldset").remove() }, "Bỏ lỗi này")));
  const done = status => async () => {
    const errors = [...rows.children].map(r => { const [a, b, t, w] = r.querySelectorAll("input,select"); return { answer: a.value.trim(), expected: b.value.trim(), tag: t.value, why: w.value.trim() }; }).filter(e => e.expected);
    if (status === "redo" && !note.value.trim() && !errors.length) return toast("Ghi nhận xét hoặc thêm một lỗi để người học biết cần sửa gì.");
    try { await store.mark(s.id, { status, note: note.value.trim(), errors, reviewed_at: new Date().toISOString() }); await refresh(); toast(status === "pass" ? "Đã chấm: Đạt." : "Đã chấm: Nên sửa lại."); dispatchEvent(new Event("hashchange")); } catch { toast("Chưa lưu được. Thử lại."); }
  };
  return subCard(s, h("div.marker", null, rows, h("button.quiet", { type: "button", onclick: add }, "Thêm lỗi"), note, h("div.row", null, h("button.main", { onclick: done("pass") }, "Đạt"), h("button.second", { onclick: done("redo") }, "Nên sửa lại"))));
}
