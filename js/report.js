import { h, toast } from "./ui.js";
import { store } from "./store.js";
let uid = null;
export const reportAs = id => uid = id;
const KINDS = ["Nghĩa sai", "Phát âm sai", "Câu ví dụ hoặc câu hỏi sai", "Đáp án của mình cũng đúng", "Khác"];
// Nút mở ra một biểu mẫu nhỏ ngay tại chỗ, gửi về cho admin xem.
export function reportBtn(item, content) {
  const box = h("div.report");
  const closed = () => box.replaceChildren(h("button.link", { type: "button", onclick: open }, "Báo lỗi"));
  function open() {
    const kind = h("select", { "aria-label": "Lỗi gì" }, KINDS.map(k => h("option", null, k))), note = h("input.in", { maxLength: 500, placeholder: "Ghi thêm nếu cần", "aria-label": "Ghi thêm" });
    const send = h("button.second", { type: "button", onclick: async () => {
      send.disabled = true;
      try { await store.report({ id: crypto.randomUUID(), learner_id: uid, item: item.slice(0, 200), content: content.slice(0, 500), kind: kind.value, note: note.value.trim() }); box.replaceChildren(h("p.soft", { role: "status" }, "Đã gửi cho admin. Cảm ơn bạn.")); }
      catch (e) { send.disabled = false; toast(e.message); }
    } }, "Gửi báo lỗi");
    // Enter trong ô ghi chú không được bấm nhầm nút của câu hỏi.
    note.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); send.click(); } });
    box.replaceChildren(h("div.reportform", null, h("b", null, "Phần này sai ở đâu?"), kind, note, h("div.row", null, send, h("button.quiet", { type: "button", onclick: closed }, "Hủy"))));
    kind.focus();
  }
  closed();
  return uid ? box : null;
}
