// Bộ thẻ từ: mỗi từ có một lịch ôn riêng theo ngày, tính bằng thuật toán FSRS.
import { fsrs, createEmptyCard, Rating } from "../vendor/ts-fsrs.js";
import { localDay, shuffle } from "./engine.js";
// Tắt fuzz để số ngày ghi trên nút đúng bằng số ngày thật.
const F = fsrs({ request_retention: 0.93, maximum_interval: 120, enable_fuzz: false, enable_short_term: false });
const R = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, known: Rating.Easy };
export const DAILY = 10;
// Bốn cách hỏi, khó dần: nhìn nghĩa, nghe, tự gõ, điền vào câu.
export const KINDS = ["lat", "nghe", "go", "cau"];
export const keyOf = w => w.toLowerCase();
const revive = c => ({ ...c, due: new Date(c.due), last_review: c.last_review ? new Date(c.last_review) : undefined });

export function rate(row, word, r, now = new Date(), extra = {}) {
  const c = F.next(row ? revive(row.data.c) : createEmptyCard(now), now, R[r]).card, lv = row?.data.lv ?? 0;
  // Quên thì ngày mai gặp lại, dù trước đó đã nhớ lâu tới đâu.
  if (r === "again") c.due = new Date(now.getTime() + 864e5);
  const next = r === "again" ? Math.max(0, lv - 1) : r === "hard" ? lv : r === "known" ? 2 : Math.min(3, lv + 1);
  return { word, due: c.due.toISOString(), at: now.toISOString(), data: { ...row?.data, ...extra, c, lv: next, first: row?.data.first || now.toISOString() } };
}
export const daysTo = (row, r, now = new Date()) => Math.max(1, Math.round((new Date(rate(row, "", r, now).due) - now) / 864e5));
export const isDue = (row, now = new Date()) => !!row && localDay(row.due) <= localDay(now);
// Câu trả lời ngoài buổi ôn thẻ. Sai thì kéo từ về ôn sớm, đúng thì chỉ tính khi từ đã đến hạn.
export function feed(row, ok, now = new Date()) {
  if (!row || (ok && !isDue(row, now))) return null;
  if (!ok && row.data.miss === localDay(now)) return null;
  return rate(row, row.word, ok ? "good" : "again", now, ok ? {} : { miss: localDay(now) });
}
export const STATE = { new: "Chưa học", learning: "Đang học", known: "Đã nhớ" };
export const stateOf = row => !row ? "new" : row.data.c.stability >= 7 && row.data.c.state === 2 ? "known" : "learning";
export const isWeak = row => !!row && row.data.c.lapses >= 2 && stateOf(row) !== "known";

// Việc của hôm nay: thẻ đến hạn trước, từ mới sau.
// words: Map(khóa, từ). Từ trong bài đã học xong được đưa vào trước từ của chủ đề.
export function plan(words, rows, { daily = DAILY, now = new Date(), done = new Set() } = {}) {
  const today = localDay(now), mine = [...rows.values()].filter(r => words.has(r.word));
  const due = mine.filter(r => isDue(r, now)).sort((a, b) => a.due < b.due ? -1 : 1).map(r => words.get(r.word));
  const newToday = mine.filter(r => !r.data.known && localDay(r.data.first) === today).length;
  const left = Math.max(0, daily - newToday);
  const free = [...words.values()].filter(w => !rows.has(w.key));
  const lesson = free.filter(w => w.lesson && done.has(w.lesson)), topic = free.filter(w => w.topic);
  const last = mine.filter(r => words.get(r.word).topic).sort((a, b) => a.data.first < b.data.first ? 1 : -1)[0];
  const cur = last && words.get(last.word).topic;
  const queue = [...lesson, ...topic.filter(w => w.topic === cur), ...topic.filter(w => w.topic !== cur)];
  const tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate() + 1);
  return { due, fresh: queue.slice(0, left), left, newToday, waiting: queue.length, tomorrow: mine.filter(r => localDay(r.due) === localDay(tomorrow)).length };
}

// ---- Câu hỏi ----
const ALT = { colour: "color", colourful: "colorful", favourite: "favorite", grey: "gray" };
const SKILL = w => w.lesson ? "tu-" + w.lesson : "tu-" + w.topic;
const hole = (text, word) => text.replace(new RegExp("(^|[^\\w'])" + word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\w])", "i"), "$1___");
export function ask(w, kind) {
  const base = { id: `the/${w.key}/${kind}`, k: SKILL(w), why: `${w.word} ${w.ipa}: ${w.vi}. Cụm từ: ${w.chunk}.`, a: [w.word, ...(ALT[w.key] ? [ALT[w.key]] : [])] };
  const eg = hole(w.eg, w.word);
  if (kind === "cau" && eg.includes("___")) return { ...base, t: "gap", q: `Điền từ có nghĩa: ${w.vi}.`, en: eg };
  if (kind === "nghe") return { ...base, t: "gap", q: "Nghe và gõ lại từ.", say: w.word };
  return { ...base, t: "gap", q: `Viết từ tiếng Anh có nghĩa: ${w.vi}. Từ này bắt đầu bằng chữ ${w.word[0]}.` };
}
// Nghĩa gần nhau thì không đặt cạnh nhau, để câu trắc nghiệm chỉ có một đáp án đúng.
const parts = vi => vi.toLowerCase().replace(/\(.*?\)/g, "").split(/[,;]/).map(s => s.trim()).filter(Boolean);
export function quiz(w, pool, rnd = Math.random) {
  const mine = parts(w.vi), used = new Set(mine), o = [w.vi];
  for (const x of shuffle(pool, rnd)) {
    const p = parts(x.vi);
    if (x.key === w.key || p.some(v => used.has(v))) continue;
    p.forEach(v => used.add(v)); o.push(x.vi);
    if (o.length === 4) break;
  }
  const mix = shuffle(o, rnd);
  return { id: `the/${w.key}/biet`, k: SKILL(w), why: `${w.word} ${w.ipa}: ${w.vi}. Cụm từ: ${w.chunk}.`, t: "choice", q: "Từ này nghĩa là gì?", en: w.word, hear: w.word, o: mix, a: mix.indexOf(w.vi) };
}
