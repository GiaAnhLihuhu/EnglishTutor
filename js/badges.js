import { localDay } from "./engine.js";
import { stateOf } from "./deck.js";
const back = (d, n) => { const x = new Date(d); x.setDate(x.getDate() - n); return x; };
// Chuỗi ngày: hôm nay chưa học thì chuỗi của hôm qua vẫn còn, hết hôm nay mới mất.
export function streak(days, now = new Date()) {
  let i = days[localDay(now)] ? 0 : 1, n = 0;
  while (days[localDay(back(now, i))]) { n++; i++; }
  return n;
}
export function bestStreak(days) {
  let best = 0;
  for (const d of Object.keys(days)) {
    const [y, m, dd] = d.split("-").map(Number), at = new Date(y, m - 1, dd, 12);
    if (days[localDay(back(at, 1))]) continue;
    let n = 1; while (days[localDay(back(at, -n))]) n++;
    best = Math.max(best, n);
  }
  return best;
}
// Bảy ngày trong tuần này, bắt đầu từ thứ Hai.
export function week(days, now = new Date()) {
  const mon = back(now, (now.getDay() + 6) % 7), today = localDay(now);
  return ["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((name, i) => { const k = localDay(back(mon, -i)); return { name, on: !!days[k], today: k === today }; });
}
export function badges({ st, subs, rows, lessons }) {
  const run = bestStreak(st.days), words = rows.length, known = rows.filter(r => stateOf(r) === "known").length;
  const done = Object.keys(st.lessons).length, fixed = st.errors.filter(e => e.state === "done").length;
  const stage0 = lessons.filter(l => l.module[0] === "0");
  const B = (id, icon, name, how, have, need) => ({ id, icon, name, how, have: Math.min(have, need), need, ok: have >= need });
  return [
    B("bai1", "hoc", "Bài đầu tiên", "Học xong một bài", done, 1),
    B("ngay3", "lua", "3 ngày liền", "Học ba ngày liên tiếp", run, 3),
    B("noi1", "mic", "Bài nói đầu", "Nộp một bài nói", subs.filter(s => s.kind === "speak").length, 1),
    B("viet1", "but", "Bài viết đầu", "Nộp một bài viết", subs.filter(s => s.kind === "write").length, 1),
    B("tu30", "tu", "30 từ", "Học 30 thẻ từ", words, 30),
    B("ngay7", "lich", "7 ngày liền", "Học bảy ngày liên tiếp", run, 7),
    B("dung100", "dich", "100 câu đúng", "Trả lời đúng 100 câu trong bài", st.right, 100),
    B("sua10", "sua", "Sửa 10 lỗi", "Luyện xong 10 lỗi trong Sổ lỗi", fixed, 10),
    B("tu100", "sach", "100 từ", "Học 100 thẻ từ", words, 100),
    B("nho50", "sao", "Nhớ 50 từ", "Có 50 từ đã nhớ", known, 50),
    B("chang0", "cup", "Xong chặng 0", "Học xong mọi bài của chặng 0", stage0.filter(l => st.lessons[l.id]).length, stage0.length || 1),
    B("ngay30", "lua", "30 ngày liền", "Học ba mươi ngày liên tiếp", run, 30),
  ];
}
