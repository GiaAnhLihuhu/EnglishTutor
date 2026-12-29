import { marked } from "../vendor/marked.js";
import { shuffle } from "./engine.js";
const BASE = "noi-dung/";
let index;
const cache = new Map();
export async function loadIndex() {
  if (!index) index = await (await get(BASE + "danh-sach.json")).json();
  return index;
}
async function get(url) { const r = await fetch(url); if (!r.ok) throw Error("Không tải được bài học. Kiểm tra mạng rồi thử lại."); return r; }
export function loadLesson(id) {
  if (!cache.has(id)) cache.set(id, (async () => {
    const meta = (await loadIndex()).lessons.find(l => l.id === id);
    if (!meta) throw Error("Không có bài học này.");
    return parse(await (await get(BASE + "bai-hoc/" + encodeURIComponent(meta.file))).text(), meta);
  })().catch(e => { cache.delete(id); throw e; }));
  return cache.get(id);
}
export async function loadAll() {
  const ix = await loadIndex();
  const list = await Promise.all(ix.lessons.map(l => loadLesson(l.id)));
  return new Map(list.map(l => [l.id, l]));
}
const table = s => s.trim().split("\n").slice(2).map(l => l.split("|").slice(1, -1).map(c => c.trim()))
  .filter(r => r.length === 6).map(([word, ipa, type, vi, chunk, eg]) => ({ word, ipa, type, vi, chunk, eg }));
// Chủ đề từ vựng. Người học chỉ thấy chủ đề đã đánh dấu duyet trong ghi chú; admin và chế độ dùng thử thấy hết.
// edits là phần admin sửa trên web, đè lên ghi chú: mở hoặc đóng chủ đề, sửa, thêm, ẩn từ.
const extra = new Map();
export async function loadTopics(edits = []) {
  const base = await fileTopics(), T = new Map(base.map(t => [t.id, { ...t, groups: t.groups.map(g => ({ ...g, words: [...g.words] })) }]));
  for (const { kind, id, data } of edits) if (kind === "topic") {
    if (!T.has(id) && data.title) { T.set(id, { id, title: data.title, custom: true, ready: false, groups: [{ id: 0, title: data.title, words: [] }] }); extra.set("tu-" + id, data.title); }
    if (T.has(id) && typeof data.open === "boolean") T.get(id).ready = data.open;
  }
  for (const { kind, data: w } of edits) {
    const t = kind === "word" && T.get(w.topic); if (!t) continue;
    const g = t.groups.find(g => g.words.some(x => x.key === w.key)), i = g?.words.findIndex(x => x.key === w.key), row = { ...w, chunk: w.chunk || w.word, edited: true };
    if (g) g.words[i] = { ...g.words[i], ...row, group: g.id };
    else {
      let last = t.groups.at(-1); if (!t.custom && last.title !== "Từ thêm") t.groups.push(last = { id: t.groups.length, title: "Từ thêm", words: [] });
      last.words.push({ ...row, group: last.id });
    }
  }
  return [...T.values()].map(t => ({ ...t, words: t.groups.flatMap(g => g.words) }));
}
// Bỏ các từ đã ẩn, dùng cho phía người học.
export const visible = t => { const groups = t.groups.map(g => ({ ...g, words: g.words.filter(w => !w.hidden) })).filter(g => g.words.length).map((g, id) => ({ ...g, id })); return { ...t, groups, words: groups.flatMap(g => g.words) }; };
let files;
const fileTopics = () => files ||= readTopics().catch(e => { files = null; throw e; });
async function readTopics() {
  const ix = await loadIndex();
  return Promise.all((ix.topics || []).map(async m => {
    const [, fm, body] = (await (await get(BASE + "tu-vung/" + encodeURIComponent(m.file))).text()).match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
    const groups = body.split(/^## /m).slice(1).map((p, i) => { const j = p.indexOf("\n"); return { id: i, title: p.slice(0, j).trim(), words: table(p.slice(j + 1)).map(w => ({ ...w, key: w.word.toLowerCase(), topic: m.id, group: i })) }; }).filter(g => g.words.length);
    return { ...m, ready: /^duyet:\s*true\s*$/m.test(fm), groups, words: groups.flatMap(g => g.words) };
  }));
}
function parse(text, meta) {
  const [, fm, body] = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  const tests = /^tests:\s*(.+)$/m.exec(fm)?.[1].split(",").map(s => s.trim()) || [];
  const sec = {};
  for (const part of body.split(/^## /m).slice(1)) { const i = part.indexOf("\n"); sec[part.slice(0, i).trim()] = part.slice(i + 1).trim(); }
  const ex = JSON.parse(/```json\s*\n([\s\S]*?)\n```/.exec(sec["Bài tập"])[1]);
  const words = table(sec["Từ vựng"] || "");
  const L = { ...meta, tests, words, vskill: "tu-" + meta.id, task: ex.task };
  for (const k of ["check", "guided", "free", "review"]) L[k] = (ex[k] || []).map((x, i) => ({ ...x, id: `${meta.id}/${k}/${i}`, k: meta.skill }));
  L.goals = marked.parse(sec["Mục tiêu"] || "");
  L.cards = (sec["Bài giảng"] || "").split(/^### /m).slice(1).map(c => { const i = c.indexOf("\n"); return { title: c.slice(0, i).trim(), html: marked.parse(c.slice(i + 1)) }; });
  L.mistakes = marked.parse(sec["Lỗi hay gặp"] || "");
  return L;
}
// Bài tập từ vựng sinh ra từ bảng Từ vựng trong ghi chú.
export function vocabItems(L, kinds) {
  return L.words.flatMap(w => kinds.map(kind => {
    const base = { id: `${L.id}/tu/${w.word}/${kind}`, k: L.vskill, why: `${w.word} ${w.ipa}: ${w.vi}. Cụm từ: ${w.chunk}.` };
    if (kind === "nghia") {
      const o = shuffle([w.vi, ...shuffle(L.words.filter(x => x.vi !== w.vi)).slice(0, 2).map(x => x.vi)]);
      return { ...base, t: "choice", q: "Từ này nghĩa là gì?", en: w.word, hear: w.word, o, a: o.indexOf(w.vi) };
    }
    if (kind === "nghe") return { ...base, t: "gap", q: "Nghe và gõ lại từ.", say: w.word, a: [w.word] };
    const blank = w.eg.replace(new RegExp("\\b" + w.word + "\\b", "i"), "___");
    return { ...base, t: "gap", q: `Điền từ tiếng Anh có nghĩa: ${w.vi}.`, en: blank.includes("___") ? blank : undefined, a: [w.word] };
  }));
}
// Tìm lại câu hỏi từ mã đã lưu trong nhật ký.
export function findItem(all, id) {
  const [les, sec, ...rest] = id.split("/");
  const L = all.get(les); if (!L) return null;
  if (sec === "tu") { const kind = rest.at(-1), word = rest.slice(0, -1).join("/"); return vocabItems({ ...L, words: L.words }, [kind]).find(x => x.id === `${les}/tu/${word}/${kind}`) || null; }
  return L[sec]?.[+rest[0]] || null;
}
export function poolMaker(all) {
  const m = new Map();
  for (const L of all.values()) if (L.kind === "lesson") { m.set(L.skill, L.review); m.set(L.vskill, vocabItems(L, ["go", "nghe"])); }
  return k => m.get(k) || [];
}
const TAG = { "tu-loai": "Từ loại", "trat-tu-tu": "Trật tự từ", "chu-ngu-dong-tu": "Chủ ngữ và động từ", "so-gio-ngay": "Số, giờ, ngày", "am-cuoi": "Phát âm", "nguyen-am": "Phát âm", "bang-chu-cai": "Phát âm" };
export function skillInfo(k) {
  const L = index.lessons.find(l => l.skill === k || "tu-" + l.id === k), T = !L && index.topics?.find(t => "tu-" + t.id === k);
  if (T) return { name: "Từ vựng: " + T.title, tag: "Từ vựng", lesson: null };
  if (extra.has(k)) return { name: "Từ vựng: " + extra.get(k), tag: "Từ vựng", lesson: null };
  if (!L) return { name: k, tag: "Khác", lesson: null };
  const v = k !== L.skill;
  return { name: v ? "Từ vựng: " + L.title : L.title, tag: v ? "Từ vựng" : TAG[k] || "Ngữ pháp", lesson: L };
}
