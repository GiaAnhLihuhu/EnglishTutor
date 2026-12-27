export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split(".");
  const el = document.createElement(name || "div");
  if (cls.length) el.className = cls.join(" ");
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v; // chỉ dùng cho bài học trong repo, không dùng cho dữ liệu người dùng
    else if (k in el && k !== "list" && k !== "role") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat(9).filter(x => x != null && x !== false));
  return el;
}
export const $ = s => document.querySelector(s);
export function show(...kids) { const m = $("#app"); m.replaceChildren(...kids.flat(9).filter(Boolean)); window.scrollTo(0, 0); }
export const pct = x => x == null ? "–" : Math.round(x * 100) + "%";
export function when(at) {
  if (!at) return "Chưa học";
  const d = new Date(at), now = new Date();
  const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 864e5);
  const t = d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  return days === 0 ? "Hôm nay " + t : days === 1 ? "Hôm qua " + t : d.toLocaleDateString("vi-VN");
}
let timer;
export function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("on");
  clearTimeout(timer); timer = setTimeout(() => t.classList.remove("on"), 4000);
}
let voice = null;
function findVoice() {
  const v = speechSynthesis.getVoices().filter(x => /^en[-_](GB|US)/i.test(x.lang));
  voice = v.find(x => /google|samantha|daniel|natural|siri/i.test(x.name)) || v[0] || null;
}
export const canSpeak = "speechSynthesis" in window;
if (canSpeak) { findVoice(); speechSynthesis.addEventListener?.("voiceschanged", findVoice); }
export function say(text, slow) {
  if (!canSpeak) return toast("Trình duyệt này không có giọng đọc. Thử mở bằng Chrome hoặc Safari.");
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = voice?.lang || "en-GB"; if (voice) u.voice = voice;
  u.rate = slow ? 0.6 : 0.88;
  u.onerror = e => { if (!["interrupted", "canceled"].includes(e.error)) toast("Chưa phát được tiếng. Kiểm tra âm lượng rồi bấm lại."); };
  speechSynthesis.speak(u);
}
const ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12"/></svg>';
export const speaker = (text, label = "Nghe") => h("button.speak", { type: "button", "aria-label": `${label}: ${text}`, html: ICON, onclick: e => { e.stopPropagation(); say(text); } });
// Dòng > trong bài giảng: dòng đầu là tiếng Anh, phần sau là tiếng Việt.
export function lessonHtml(html) {
  const el = h("div.prose", { html });
  for (const q of el.querySelectorAll("blockquote")) {
    const [en, ...vi] = (q.querySelector("p")?.innerHTML || "").split("\n");
    const line = h("p.en", { html: en });
    q.replaceChildren(h("div.line", null, line, speaker(line.textContent)), h("p.vi", { html: vi.join(" ") }));
  }
  el.querySelectorAll("em").forEach(e => e.className = "en");
  el.querySelectorAll("table").forEach(t => { const w = h("div.scroll"); t.replaceWith(w); w.append(t); });
  return el;
}
