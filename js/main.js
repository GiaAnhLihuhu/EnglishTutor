import { h, show, $, toast } from "./ui.js";
import { store, isDemo, waiting, flush } from "./store.js";
import * as learner from "./learner.js";
import * as admin from "./admin.js";
import * as cards from "./cards.js";
let me = null;
const NAV = { learner: [["#/", "Học", "M4 5.5C7 4 10 4.5 12 6c2-1.5 5-2 8-.5V19c-3-1.5-6-1-8 .5C10 18 7 17.500 4 19zM12 6v13"], ["#/tu-vung", "Từ vựng", "M8 8h12v12H8zM4 16V4h12"], ["#/on", "Ôn tập", "M5 12a7 7 0 1 1 2 5M5 12l-2-2.500M5 12l2.800-2"], ["#/da-lam", "Đã làm", "M5 4h14v16H5zM8.500 12l2.500 2.500 4.500-5"]], admin: [["#/", "Người học", "M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14.500c2 .8 3 2.800 3 5.500"], ["#/cham", "Chấm bài", "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"]] };
async function boot() {
  show(h("p.soft", null, "Đang tải"));
  try {
    me = await store.profile();
    if (!me) { nav(); return login(); }
    if (me.role === "pending") { nav(); return show(h("h1", null, "Tài khoản đang chờ cho phép"), h("p", null, "Admin cần cho phép tài khoản này trước khi bạn vào học."), h("button.main", { onclick: boot }, "Kiểm tra lại"), h("button.quiet", { onclick: out }, "Đăng xuất")); }
    await (me.role === "admin" ? admin : learner).start(me);
    nav(); route();
  } catch (e) { console.error(e); show(h("h1", null, "Chưa tải được dữ liệu"), h("p", null, "Kiểm tra mạng rồi thử lại. Bài đã làm vẫn còn trên máy."), h("button.main", { onclick: boot }, "Thử lại"), h("button.quiet", { onclick: out }, "Đăng xuất")); }
}
async function out() {
  if (me?.role === "learner" && ((waiting(me.id).length && !await flush(me.id)) || (cards.unsent() && !await cards.flush())) && !confirm("Còn câu trả lời chưa gửi được. Chúng vẫn nằm trên máy này và sẽ gửi khi bạn đăng nhập lại. Đăng xuất?")) return;
  await store.signOut(); me = null; location.hash = "#/"; boot();
}
function nav() {
  const n = $("#nav");
  n.replaceChildren(...(me && NAV[me.role] ? [...NAV[me.role].map(([href, t, d]) => h("a", { href, html: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg><span>${t}</span>` }))] : []));
  $("#who").replaceChildren(...(me ? [NAV[me.role] && h("a.me", { href: "#/ho-so", "aria-label": "Hồ sơ của bạn" }, learner.face(me), h("span", null, "Hồ sơ"))] : []));
  document.body.classList.toggle("in", !!(me && NAV[me.role]));
}
function login() {
  if (isDemo) return show(h("section.login", null, h("h1", null, "Dùng thử"), h("p", null, "Bài làm ở đây chỉ lưu trên máy này, không vào tài khoản nào."),
    h("button.main", { onclick: async () => { await store.signInDemo("learner"); boot(); } }, "Vào vai người học"), h("button.second", { onclick: async () => { await store.signInDemo("admin"); boot(); } }, "Vào vai admin")));
  const em = h("input.in", { type: "email", autocomplete: "username", required: true, id: "em" }), pw = h("input.in", { type: "password", autocomplete: "current-password", required: true, id: "pw" });
  const msg = h("p.hint", { role: "alert" }), b = h("button.main", null, "Đăng nhập");
  show(h("section.login", null, h("h1", null, "Đăng nhập"), h("form.q", { onsubmit: async e => { e.preventDefault(); b.disabled = true; msg.textContent = ""; try { await store.signIn(em.value.trim(), pw.value); boot(); } catch (x) { msg.textContent = x.message; b.disabled = false; } } },
    h("label", { htmlFor: "em" }, "Email"), em, h("label", { htmlFor: "pw" }, "Mật khẩu"), pw, msg, b), h("p.soft", null, "Quên mật khẩu? Nhờ admin đặt lại giúp bạn.")));
}
function route() {
  if (!me || !NAV[me.role]) return;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  cards.leave();
  const [, a = "", b, c, d] = location.hash.split("/");
  document.body.classList.toggle("focus", a === "hoc" || a === "nop" || a === "lam-lai" || a === "the" || (a === "tu-vung" && !!c));
  for (const l of document.querySelectorAll("#nav a")) l.toggleAttribute("aria-current", l.getAttribute("href") === "#/" + (a === "loi" ? "on" : a === "xem" ? "da-lam" : a));
  if (a === "ho-so") return learner.profile(me, () => { nav(); route(); }, out);
  if (me.role === "admin") return a === "nguoi" && c ? admin.personWork(b, c) : a === "nguoi" ? admin.person(b) : a === "cham" ? admin.mark() : admin.home();
  return a === "hoc" ? learner.lesson(b) : a === "lam-lai" ? learner.again(b) : a === "nop" ? learner.task(b) : a === "the" ? (b === "quen" ? cards.weakSession() : cards.daily()) : a === "tu-vung" ? (c ? cards.mode(b, c, d) : b ? cards.topic(b) : cards.vocab()) : a === "on" ? learner.review() : a === "loi" ? learner.errors() : a === "da-lam" ? learner.work(b) : a === "xem" ? learner.look(b) : learner.home();
}
addEventListener("hashchange", route);
addEventListener("online", () => { if (me?.role === "learner") { flush(me.id); cards.flush(); } });
// Mở lại trang trên máy khác: lấy tiến độ mới nhất, trừ khi đang giữa bài.
document.addEventListener("visibilitychange", async () => {
  if (document.hidden || !me || !NAV[me.role]) return;
  if (/^#\/(hoc|nop|lam-lai|nguoi|cham|ho-so|the)/.test(location.hash) || document.querySelector("form.q, .flash")) return;
  try { await (me.role === "admin" ? admin : learner).refresh(); route(); } catch {}
});
boot();
