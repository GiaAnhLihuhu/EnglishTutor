import { h, show, $, toast } from "./ui.js";
import { store, isDemo, waiting, flush } from "./store.js";
import * as learner from "./learner.js";
import * as admin from "./admin.js";
let me = null;
const NAV = { learner: [["#/", "Học"], ["#/on", "Ôn tập"], ["#/loi", "Sổ lỗi"], ["#/bai-nop", "Bài nộp"]], admin: [["#/", "Người học"], ["#/cham", "Chấm bài"]] };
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
  if (me && waiting(me.id).length && !await flush(me.id) && !confirm("Còn câu trả lời chưa gửi được. Chúng vẫn nằm trên máy này và sẽ gửi khi bạn đăng nhập lại. Đăng xuất?")) return;
  await store.signOut(); me = null; location.hash = "#/"; boot();
}
function nav() {
  const n = $("#nav");
  n.replaceChildren(...(me && NAV[me.role] ? [...NAV[me.role].map(([href, t]) => h("a", { href }, t))] : []));
  $("#who").replaceChildren(...(me ? [h("span", null, me.name), h("button.quiet", { onclick: out }, "Đăng xuất")] : []));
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
  const [, a = "", b] = location.hash.split("/");
  document.body.classList.toggle("focus", a === "hoc" || a === "nop");
  for (const l of document.querySelectorAll("#nav a")) l.toggleAttribute("aria-current", l.getAttribute("href") === "#/" + a);
  if (me.role === "admin") return a === "nguoi" ? admin.person(b) : a === "cham" ? admin.mark() : admin.home();
  return a === "hoc" ? learner.lesson(b) : a === "nop" ? learner.task(b) : a === "on" ? learner.review() : a === "loi" ? learner.errors() : a === "bai-nop" ? learner.mySubs() : learner.home();
}
addEventListener("hashchange", route);
addEventListener("online", () => me?.role === "learner" && flush(me.id));
// Mở lại trang trên máy khác: lấy tiến độ mới nhất, trừ khi đang giữa bài.
document.addEventListener("visibilitychange", async () => {
  if (document.hidden || !me || !NAV[me.role]) return;
  if (/^#\/(hoc|nop|nguoi|cham)/.test(location.hash) || document.querySelector("form.q")) return;
  try { await (me.role === "admin" ? admin : learner).refresh(); route(); } catch {}
});
boot();
