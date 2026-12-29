import { h, show, $, toast, peek, ask } from "./ui.js";
import { store, isDemo, waiting, flush } from "./store.js";
import * as learner from "./learner.js";
import * as admin from "./admin.js";
import * as cards from "./cards.js";
import { icon } from "./icons.js";
let me = null;
const NAV = {
  learner: [["#/", "Học", "hoc"], ["#/tu-vung", "Từ vựng", "tu"], ["#/on", "Ôn tập", "on"], ["#/da-lam", "Đã làm", "xong"]],
  admin: [["#/", "Tổng quan"], ["#/nguoi", "Người học"], ["#/giao", "Giao bài"], ["#/cham", "Chấm bài"], ["#/noi-dung", "Nội dung"], ["#/cai-dat", "Cài đặt"]],
};
async function boot() {
  show(h("p.soft", null, "Đang tải"));
  try {
    me = await store.profile();
    if (!me) { nav(); login(); return store.signupOpen().then(open => { if (open !== signup) { signup = open; if (!me && document.querySelector(".login")) login(false, document.querySelector("#em")?.value); } }, () => {}); }
    if (me.role === "locked") { nav(); return show(frame("Chưa vào học được", null, h("p", null, "Tài khoản này đang bị khóa. Tiến độ cũ vẫn được giữ. Nhắn admin nếu bạn cần mở lại."), h("button.main", { onclick: boot }, "Kiểm tra lại"), h("button.second", { onclick: out }, "Đăng xuất"))); }
    if (me.role === "pending") { nav(); return show(frame("Đang chờ admin duyệt", null, h("p", null, "Tài khoản của bạn đã có. Admin cho phép xong là bạn vào học được."), h("button.main", { onclick: boot }, "Kiểm tra lại"), h("button.second", { onclick: out }, "Đăng xuất"))); }
    await (me.role === "admin" ? admin : learner).start(me);
    nav(); route();
  } catch (e) { console.error(e); show(h("h1", null, "Chưa tải được dữ liệu"), h("p", null, "Kiểm tra mạng rồi thử lại. Bài đã làm vẫn còn trên máy."), h("button.main", { onclick: boot }, "Thử lại"), h("button.quiet", { onclick: out }, "Đăng xuất")); }
}
async function out() {
  if (me?.role === "learner" && ((waiting(me.id).length && !await flush(me.id)) || (cards.unsent() && !await cards.flush())) && !confirm("Còn câu trả lời chưa gửi được. Chúng vẫn nằm trên máy này và sẽ gửi khi bạn đăng nhập lại. Đăng xuất?")) return;
  await store.signOut(); me = null; location.hash = "#/"; boot();
}
function nav() {
  const n = $("#nav"), inside = !!(me && NAV[me.role]), adm = me?.role === "admin";
  document.body.classList.toggle("in", inside); document.body.classList.toggle("admin", inside && adm);
  if (!inside) return n.replaceChildren();
  const links = h("nav", { "aria-label": "Mục chính" }, NAV[me.role].map(([href, t, i]) => h("a", { href }, i && icon(i), h("span", null, t))));
  // Ảnh đại diện và tên, bấm vào là mở hồ sơ. Laptop nằm ở đầu menu, điện thoại nằm ở ô cuối của thanh dưới.
  const who = h("a.me", { href: "#/ho-so", "aria-label": `Hồ sơ của ${me.name || "bạn"}` }, learner.face(me), h("span", null, me.name || me.email));
  if (adm) n.replaceChildren(h("div.top", null, h("b.logo", null, "Quản lý lớp"), who), links);
  else n.replaceChildren(who, links, h("a.logo", { href: "#/" }, "Kịch bản tiếng Anh"));
}
// Khung đăng nhập: đầu tím, hai thẻ, phần trắng bên dưới liền với thẻ đang mở.
const frame = (title, tabs, ...body) => h("section.login", null, h("div.head", null, h("b.logo", null, "Kịch bản tiếng Anh"), h("h1", null, title)), tabs && h("div.tabs", null, tabs), h("div.pane", null, body));
let signup = true;
function login(up = false, email = "") {
  if (isDemo) return show(frame("Dùng thử", null, h("p", null, "Bài làm ở đây chỉ lưu trên máy này, không vào tài khoản nào."),
    h("button.main", { onclick: async () => { await store.signInDemo("learner"); boot(); } }, "Vào vai người học"), h("button.second", { onclick: async () => { await store.signInDemo("admin"); boot(); } }, "Vào vai admin")));
  const tab = (t, on) => h("button", { type: "button", "aria-pressed": String(on === up), onclick: () => login(on, em.value) }, t);
  const field = (id, label, props) => { const el = h("input.in", { id, required: true, ...props }); return [el, h("div.field", null, h("label", { htmlFor: id }, label), props.type === "password" ? peek(el) : el)]; };
  const [em, emBox] = field("em", "Email", { type: "email", autocomplete: "username", value: email });
  const [pw, pwBox] = field("pw", "Mật khẩu", up ? { type: "password", autocomplete: "new-password", minLength: 8, placeholder: "Ít nhất 8 ký tự" } : { type: "password", autocomplete: "current-password" });
  const [nm, nmBox] = field("nm", "Tên của bạn", { type: "text", autocomplete: "name", maxLength: 40 });
  const [p2, p2Box] = field("p2", "Nhập lại mật khẩu", { type: "password", autocomplete: "new-password" });
  const msg = h("p.hint", { role: "alert" }), b = h("button.main", null, up ? "Tạo tài khoản" : "Đăng nhập");
  const submit = async e => {
    e.preventDefault(); msg.textContent = "";
    if (up && !nm.value.trim()) return msg.textContent = "Nhập tên của bạn.";
    if (up && pw.value !== p2.value) return msg.textContent = "Hai mật khẩu chưa giống nhau.";
    b.disabled = true;
    try {
      if (!up) { await store.signIn(em.value.trim(), pw.value); return boot(); }
      if (await store.signUp(nm.value.trim(), em.value.trim(), pw.value)) return boot();
      show(frame("Kiểm tra email", null, h("p", null, `Mở thư gửi tới ${em.value.trim()} và bấm vào đường dẫn để xác nhận. Sau đó admin sẽ cho phép bạn vào học.`), h("button.second", { type: "button", onclick: () => login(false, em.value) }, "Về Đăng nhập")));
    } catch (x) { msg.textContent = x.message; b.disabled = false; }
  };
  const lost = h("button.link", { type: "button", onclick: () => lost.replaceWith(h("p.soft", { role: "status" }, "Nhắn admin đặt lại mật khẩu giúp bạn.")) }, "Quên mật khẩu?");
  show(frame(up ? "Cùng bắt đầu nhé" : "Chào mừng bạn trở lại", [tab("Đăng nhập", false), signup && tab("Tạo tài khoản", true)],
    h("form", { onsubmit: submit }, up && nmBox, emBox, pwBox, up ? p2Box : lost, msg, b, up && h("p.soft", null, "Admin duyệt xong là bạn vào học được ngay."))));
}
function route() {
  if (!me || !NAV[me.role]) return;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  cards.leave();
  const [, a = "", b, c, d] = location.hash.split("/");
  document.body.classList.toggle("focus", a === "hoc" || a === "nop" || a === "lam-lai" || a === "the" || (a === "tu-vung" && !!c));
  for (const l of document.querySelectorAll("#nav nav a, #nav .me")) l.toggleAttribute("aria-current", l.getAttribute("href") === "#/" + ({ loi: "on", xem: "da-lam", "lam-lai": "da-lam", hoc: "", nop: "", the: "tu-vung" }[a] ?? a));
  document.querySelector("#nav nav [aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  if (a === "ho-so") return learner.profile(me, () => { nav(); route(); }, out);
  if (me.role === "admin") return a === "nguoi" && c ? admin.personWork(b, c) : a === "nguoi" ? (b ? admin.person(b) : admin.people()) : a === "giao" ? admin.assign() : a === "noi-dung" ? (b ? admin.topic(b, c) : admin.content()) : a === "cai-dat" ? admin.settings() : a === "cham" ? admin.mark() : admin.home();
  return a === "hoc" ? learner.lesson(b) : a === "lam-lai" ? learner.again(b) : a === "nop" ? learner.task(b) : a === "the" ? (b === "quen" ? cards.weakSession() : cards.daily()) : a === "tu-vung" ? (c ? cards.mode(b, c, d) : b ? cards.topic(b) : cards.vocab()) : a === "on" ? learner.review() : a === "loi" ? learner.errors() : a === "da-lam" ? learner.work(b) : a === "xem" ? learner.look(b) : learner.home();
}
// Menu luôn hiện, nên có thể bị bấm giữa chừng. Bản ghi âm chưa nộp thì hỏi lại rồi mới rời trang.
let at = location.hash;
addEventListener("hashchange", async () => {
  if (!learner.unsaved()) { at = location.hash; return route(); }
  const to = location.hash; if (to === at) return;
  history.replaceState(null, "", at);
  if (document.querySelector("dialog")) return;
  if (await ask("Bạn chưa nộp bản ghi âm", "Rời trang này thì bản ghi âm sẽ mất.", "Ở lại", "Bỏ bản ghi")) { history.replaceState(null, "", to); at = to; route(); } else document.activeElement?.blur();
});
addEventListener("beforeunload", e => { if (learner.unsaved()) e.preventDefault(); });
// Đang ôn mà bấm lại chính mục đó thì về đầu mục.
document.addEventListener("click", e => { const l = e.target.closest?.("#nav a"); if (l && l.getAttribute("href") === (location.hash || "#/") && !learner.unsaved()) route(); });
addEventListener("online", () => { if (me?.role === "learner") { flush(me.id); cards.flush(); } });
// Mở lại trang trên máy khác: lấy tiến độ mới nhất, trừ khi đang giữa bài.
document.addEventListener("visibilitychange", async () => {
  if (document.hidden || !me || !NAV[me.role]) return;
  if (/^#\/(hoc|nop|lam-lai|nguoi|cham|giao|noi-dung|cai-dat|ho-so|the)/.test(location.hash) || document.querySelector("form.q, .flash")) return;
  try { await (me.role === "admin" ? admin : learner).refresh(); route(); } catch {}
});
boot();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(e => console.warn(e));
