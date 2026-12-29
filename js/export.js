import { STATUS, NEED, localDay, verdict } from "./engine.js";
export function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type: type + ";charset=utf-8" })), a = document.createElement("a");
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1e4);
}
// Ô bắt đầu bằng = + - @ được thêm dấu nháy để bảng tính không hiểu là công thức.
const cell = v => { const s = typeof v === "number" ? String(v) : String(v ?? "").replace(/^[=+\-@\t\r]/, "'$&"); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const csv = rows => "\ufeff" + rows.map(r => r.map(cell).join(",")).join("\r\n");
export const fileName = p => `Tiến độ ${(p.name || "người học").replace(/[\\/:*?"<>|#^[\]]/g, " ").trim()}.md`;
const line = s => String(s ?? "").replace(/\s+/g, " ").replace(/\|/g, "\\|").trim(), pc = x => x == null ? "" : Math.round(x * 100) + "%";
export function noteOf(p, { st, ix, subs, deck, titleOf, skillInfo }) {
  const bad = st.errors.filter(e => e.state !== "done").slice(0, 30), done = ix.lessons.filter(l => st.lessons[l.id]), next = ix.lessons.find(l => !st.lessons[l.id]);
  const V = { pass: "đạt", redo: "nên sửa lại" }, table = (head, rows) => [`| ${head.join(" | ")} |`, `|${" --- |".repeat(head.length)}`, ...rows.map(r => `| ${r.map(line).join(" | ")} |`)].join("\n");
  return ["---", `cap-nhat: ${localDay(new Date())}`, `bai-da-xong: ${done.length}`, `tong-so-bai: ${ix.lessons.length}`, `tu-da-nho: ${deck.known}`, "---", `# ${fileName(p).slice(0, -3)}`, "",
    "Tệp này do web tạo ra, lần tải sau sẽ thay toàn bộ. Ghi chú riêng thì viết ở tệp khác. Lộ trình nằm ở [[Learning map]].", "",
    p.goal && `Mục tiêu: ${line(p.goal)}`, "", `- Đang học: ${next ? `${next.module} ${next.title}` : "hết bài hiện có"}`, `- Tỷ lệ đúng: ${st.answers ? pc(st.right / st.answers) : "chưa có"}`, `- Học gần nhất: ${st.lastAt ? localDay(st.lastAt) : "chưa học"}`, `- Thẻ từ: ${deck.total} đã học, ${deck.known} đã nhớ, ${deck.due} cần ôn`, "",
    "## Bài đã xong", done.length ? table(["Bài", "Ngày", "Đúng"], done.map(l => [`${l.module} ${l.title}`, localDay(st.lessons[l.id].at), pc(st.lessons[l.id].score)])) : "Chưa có.", "",
    "## Mức độ nhớ", Object.values(st.skills).some(k => k.status !== "new") ? table(["Phần", "Mức độ", "Tự làm"], Object.values(st.skills).filter(k => k.status !== "new").map(k => [skillInfo(k.k).name, STATUS[k.status], pc(k.f)])) : "Chưa có.", "",
    "## Từ hay quên", deck.weak.length ? deck.weak.map(w => `- ${line(w.word)}: ${line(w.vi)}`).join("\n") : "Chưa có.", "",
    "## Lỗi cần sửa", bad.length ? bad.map(e => `- ${line(e.tag || "Khác")}: ${e.answer ? `"${line(e.answer)}", đúng là ` : ""}"${line(e.expected)}"`).join("\n") : "Chưa có.", "",
    "## Bài đã nộp", subs.length ? subs.map(s => `- ${localDay(s.created_at)}, ${line(titleOf(s.lesson))} (${s.kind === "speak" ? "nói" : "viết"}): ${V[verdict(s)] || "chưa chấm"}`).join("\n") : "Chưa có.", ""].filter(x => x || x === "").join("\n");
}
