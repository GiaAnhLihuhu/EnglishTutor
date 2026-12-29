// Lịch ôn và mức thành thạo. Mọi trạng thái được tính lại từ nhật ký trả lời,
// nên điện thoại và máy tính luôn ra cùng một kết quả.
export const GAPS = [1, 3, 6, 12, 20];
export const NEED = { guided: 0.85, free: 0.8 };
export const STATUS = {
  new: "Chưa học", learning: "Đang học", practicing: "Đang luyện",
  review: "Cần ôn lại", provisional: "Tạm vững", mastered: "Thành thạo",
};
// Admin đã chấm thì theo admin, chưa chấm thì theo Gemini.
export const verdict = s => s.status !== "pending" ? s.status : ["pass", "redo"].includes(s.ai_status) ? s.ai_status : "pending";
const last = (a, n) => a.slice(-n);
const rate = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;

export function replay(events, subs = []) {
  const st = { units: 0, skills: {}, lessons: {}, tests: {}, errors: [], open: [], answers: 0, right: 0, days: {}, lastAt: null };
  const sessions = {};
  const skill = k => st.skills[k] ||= { k, introduced: false, guided: [], free: [], seen: {}, step: 0, due: null, passes: 0, fresh: false, lastFail: false, lastUnit: 0 };
  const list = [...events].sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1);
  for (const { at, data: e } of list) {
    st.lastAt = at;
    // Một buổi ôn thẻ chỉ góp vào số câu trong ngày. Lịch của từng từ nằm ở bảng thẻ.
    if (e.type === "cards") { const day = localDay(at); st.days[day] = (st.days[day] || 0) + e.n; continue; }
    const s = sessions[e.session] ||= { review: {}, touched: new Set(), lesson: e.lesson, answered: {} };
    if (e.type === "start") { Object.assign(s, { id: e.session, at, kind: e.kind, steps: e.steps }); continue; }
    if (e.type === "answer") { const day = localDay(at); st.days[day] = (st.days[day] || 0) + 1; s.answered[e.item] = e.ok; s.lastAt = at; }
    if (e.type === "answer") {
      const k = skill(e.skill);
      const fresh = !k.seen[e.item];
      k.seen[e.item] = at;
      st.answers++; if (e.ok) st.right++;
      if (e.mode === "guided" || e.mode === "check") k.guided.push(+e.ok);
      if (e.mode === "free" || e.mode === "review" || e.mode === "test") k.free.push(+e.ok);
      if (e.mode === "review" || e.mode === "test") (s.review[e.skill] ||= []).push({ ok: e.ok, fresh });
      else if (e.mode !== "redo") s.touched.add(e.skill);
      if (e.ok) {
        // Sửa được bằng một câu khác thì lỗi cũ tiến thêm một bậc.
        for (const x of st.errors) if (x.skill === e.skill && x.state !== "done" && x.item !== e.item && x.session !== e.session) {
          if (!x.fixedIn.includes(e.session)) x.fixedIn.push(e.session);
          x.state = x.fixedIn.length >= 2 ? "done" : "doing";
        }
      } else {
        st.errors.push({ at, lesson: e.lesson, skill: e.skill, item: e.item, session: e.session, answer: e.answer, expected: e.expected, tag: e.tag, why: e.why, state: "open", fixedIn: [] });
      }
    } else if (e.type === "finish" && !s.done) {
      s.done = true;
      st.units++;
      const U = st.units;
      for (const [id, rs] of Object.entries(s.review)) {
        const k = skill(id);
        k.introduced = true; k.lastUnit = U;
        if (rs.every(r => r.ok)) {
          k.passes++; k.lastFail = false; k.fresh ||= rs.some(r => r.fresh);
          k.step = Math.min(k.step + 1, GAPS.length - 1);
        } else { k.lastFail = true; k.step = 0; }
        k.due = U - 1 + GAPS[k.step];
      }
      for (const id of s.touched) if (!s.review[id]) {
        const k = skill(id);
        k.introduced = true; k.lastUnit = U; k.step = 0; k.due = U; 
      }
      if (e.kind === "lesson") st.lessons[e.lesson] = { at, score: e.score };
      if (e.kind === "test") {
        const t = st.tests[e.lesson] ||= { tries: 0, best: 0 };
        t.tries++; t.best = Math.max(t.best, e.score); t.last = e.score;
        // Điểm nào cũng được học tiếp. Phần sai vẫn quay lại trong lịch ôn và chưa tính là thành thạo.
        st.lessons[e.lesson] = { at, score: e.score };
      }
    }
  }
  // Bài dở: lần mở gần nhất của mỗi bài, nếu chưa làm xong.
  const newest = {};
  for (const s of Object.values(sessions)) if (s.steps && (!newest[s.lesson] || newest[s.lesson].at < s.at)) newest[s.lesson] = s;
  st.open = Object.values(newest).filter(s => !s.done && Object.keys(s.answered).length).sort((a, b) => a.lastAt < b.lastAt ? 1 : -1);
  const approved = new Set(subs.filter(s => verdict(s) === "pass").flatMap(s => s.skills));
  for (const k of Object.values(st.skills)) {
    k.g = rate(last(k.guided, 10)); k.f = rate(last(k.free, 10)); k.approved = approved.has(k.k);
    k.status = statusOf(k);
  }
  for (const s of subs) for (const [i, x] of (s.errors?.length ? s.errors : s.ai_errors || []).entries())
    st.errors.push({ at: s.errors?.length ? s.reviewed_at : s.ai_at, lesson: s.lesson, skill: s.skills[0], item: s.id + i, answer: x.answer, expected: x.expected, tag: x.tag, why: x.why, state: "open", fixedIn: [], by: s.errors?.length ? "admin" : "Gemini" });
  st.errors.sort((a, b) => a.at < b.at ? 1 : -1);
  return st;
}

export function statusOf(k) {
  if (!k.introduced) return k.guided.length || k.free.length ? "learning" : "new";
  if (k.lastFail) return "review";
  // Phần từ vựng không có bài tự viết riêng, nên không cần chờ chấm.
  const produced = k.approved || k.k.startsWith("tu-");
  if ((k.g !== null && k.g < NEED.guided) || k.f === null) return "learning";
  if (k.f < NEED.free || !produced) return "practicing";
  return k.passes >= 2 && k.fresh ? "mastered" : "provisional";
}

export function dueSkills(st) {
  return Object.values(st.skills).filter(k => k.introduced && k.due !== null && k.due <= st.units)
    .sort((a, b) => a.due - b.due || (a.f ?? 0) - (b.f ?? 0));
}

// Ưu tiên câu chưa gặp, sau đó tới câu gặp lâu nhất.
export function pick(pool, seen, n, taken = new Set(), rnd = Math.random) {
  const out = shuffle(pool.filter(x => !taken.has(x.id)), rnd)
    .sort((a, b) => (seen?.[a.id] || "") < (seen?.[b.id] || "") ? -1 : (seen?.[a.id] || "") > (seen?.[b.id] || "") ? 1 : 0)
    .slice(0, n);
  out.forEach(x => taken.add(x.id));
  return out;
}

export function buildReview(st, poolOf, max, min = 3, rnd = Math.random) {
  const taken = new Set(), out = [];
  const add = (id, n = 1) => pick(poolOf(id), st.skills[id]?.seen, n, taken, rnd).forEach(x => out.length < max && out.push(x));
  const err = st.errors.find(x => x.state !== "done" && x.skill && poolOf(x.skill).length);
  if (err) add(err.skill);
  const due = dueSkills(st);
  for (const k of due) add(k.k);
  const older = Object.values(st.skills).filter(k => k.introduced).sort((a, b) => a.lastUnit - b.lastUnit);
  for (let r = 0; r < 3 && out.length < min; r++) for (const k of older) if (out.length < min) add(k.k);
  return out;
}

export function shuffle(a, rnd = Math.random) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function localDay(at) {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ---- Chấm câu gõ tay và gọi tên lỗi ----
const SHORT = [[/\bcan't\b/g, "can not"], [/\bcannot\b/g, "can not"], [/n't\b/g, " not"], [/\bi'm\b/g, "i am"], [/'re\b/g, " are"], [/\b(he|she|it|that|what|where|who|name)'s\b/g, "$1 is"]];
export function norm(s) {
  s = String(s).normalize("NFC").toLowerCase().replace(/[’‘`]/g, "'");
  for (const [a, b] of SHORT) s = s.replace(a, b);
  return s.replace(/[.,!?;"“”]/g, " ").replace(/\s+/g, " ").trim();
}
const dist = (a, b) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
  return d[a.length][b.length];
};
export const same = (x, accepted) => accepted.some(a => norm(a) === norm(x));
const BE = ["am", "is", "are"];
export function diagnose(answer, accepted) {
  const n = norm(answer);
  if (!n) return { tag: "Chưa trả lời", why: "Bạn để trống câu này." };
  const best = [...accepted].sort((a, b) => dist(norm(a), n) - dist(norm(b), n))[0];
  const A = n.split(" "), B = norm(best).split(" ");
  const miss = B.filter(w => !A.includes(w)), extra = A.filter(w => !B.includes(w));
  if (!miss.length && !extra.length && A.length === B.length) return { tag: "Trật tự từ", why: "Đủ từ rồi nhưng sai thứ tự." };
  if (miss.length === 1 && extra.length === 1) {
    const [m, x] = [miss[0], extra[0]];
    if (BE.includes(m) && BE.includes(x)) return { tag: "To be", why: `Chủ ngữ này đi với "${m}", không đi với "${x}".` };
    if (m === x + "s" || m === x + "es") return { tag: "Thiếu -s/-es", why: `"${x}" cần thêm đuôi: "${m}".` };
    if (x === m + "s" || x === m + "es") return { tag: "Thừa -s/-es", why: `Ở đây dùng "${m}", không thêm đuôi.` };
    if (m === x + "ly" || x === m + "ly") return { tag: "Từ loại", why: `Vị trí này cần "${m}", không phải "${x}".` };
    if (m.length > 2 && dist(m, x) <= (m.length > 5 ? 2 : 1)) return { tag: "Chính tả", why: `Viết đúng là "${m}".` };
    return { tag: "Chọn từ", why: `Chỗ này cần "${m}", không phải "${x}".` };
  }
  if (miss.length && !extra.length) {
    if (miss.some(w => BE.includes(w))) return { tag: "To be", why: `Câu đang thiếu "${miss.join(" ")}".` };
    return { tag: "Thiếu từ", why: `Câu đang thiếu "${miss.join(" ")}".` };
  }
  if (extra.length && !miss.length) return { tag: "Thừa từ", why: `Câu đang thừa "${extra.join(" ")}".` };
  return { tag: "Cấu trúc câu", why: "Câu khác với mẫu ở nhiều chỗ. So từng từ với câu đúng nhé." };
}
