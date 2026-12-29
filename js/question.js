import { h, say, speaker } from "./ui.js";
import { shuffle, same, diagnose, norm } from "./engine.js";
import { skillInfo } from "./content.js";
import { store } from "./store.js";
import { reportBtn } from "./report.js";
// Câu tự viết có nhiều cách nói đúng, nên câu không khớp mẫu được Gemini xét lại.
// Câu nghe chép và câu điền một từ chỉ có một đáp án, không cần hỏi.
export const openEnded = x => !x.say && (x.t === "order" || (x.t === "gap" && x.a[0].split(" ").length > 2));
const WAIT = 10000;
async function second(x, r) {
  let timer;
  try {
    const late = new Promise((_, no) => { timer = setTimeout(() => no(Error("Quá lâu")), WAIT); });
    const c = await Promise.race([store.checkTyped({ q: x.q, en: x.en, samples: x.a, answer: r.answer }), late]);
    if (c.ok) return { ok: true, answer: r.answer, expected: r.expected, why: c.why, by: "Gemini", own: true };
    return { ...r, why: c.why, tag: c.tag === "Khác" ? r.tag : c.tag, by: "Gemini", own: true };
  } catch { return { ...r, unsure: true }; } finally { clearTimeout(timer); }
}
// Mỗi dạng bài trả về { body, read() }. read() cho kết quả hoặc null nếu chưa làm.
const kinds = {
  choice(x) {
    let picked = null;
    const btns = x.o.map((o, i) => h("button.opt", { type: "button", "aria-pressed": "false", onclick: () => { picked = i; btns.forEach((b, j) => b.setAttribute("aria-pressed", j === i)); } }, o));
    return { body: h("div.opts", { class: "opts" + (x.o.every(o => o.length < 9) ? " short" : "") }, btns), read: () => picked === null ? null : { ok: picked === x.a, answer: x.o[picked], expected: x.o[x.a] }, lock: () => btns.forEach((b, i) => { b.disabled = true; if (i === x.a) b.classList.add("right"); else if (i === picked) b.classList.add("wrong"); }) };
  },
  gap(x) {
    const long = x.a[0].split(" ").length > 2;
    const inp = h(long ? "textarea.in" : "input.in", { rows: 2, autocomplete: "off", autocapitalize: "off", spellcheck: false, "aria-label": "Câu trả lời của bạn", lang: "en", placeholder: "Gõ câu trả lời" });
    return {
      body: inp, focus: () => inp.focus({ preventScroll: true }), lock: () => inp.disabled = true,
      read() {
        const v = inp.value.trim(); if (!v) return null;
        const ok = same(v, x.a), r = { ok, answer: v, expected: x.a[0] };
        if (!ok && !x.say) Object.assign(r, diagnose(v, x.a));
        if (ok && long && (!/^[A-Z]/.test(v) || (v.length > 8 && v === v.toUpperCase()) || !/[.!?]$/.test(v))) r.tip = `Đúng rồi. Khi viết cả câu, chỉ viết hoa chữ đầu và nhớ dấu cuối câu: ${x.a[0]}`;
        return r;
      },
    };
  },
  order(x) {
    const words = x.a[0].replace(/[.?!]$/, "").split(" "), end = x.a[0].match(/[.?!]$/)?.[0] || "";
    let mix = shuffle(words); if (mix.join() === words.join()) mix = [...words].reverse();
    const used = [], line = h("div.build", { "aria-live": "polite", "aria-label": "Câu của bạn" }), bank = h("div.bank");
    const lower = (w, i) => w === words[0] && !/^(I|Every|English|Monday)$/.test(w) ? w.toLowerCase() : w;
    let locked = false;
    const draw = () => {
      line.replaceChildren(...used.map((i, n) => h("button.word", { type: "button", disabled: locked, "aria-label": "Bỏ " + mix[i], onclick: () => { used.splice(n, 1); draw(); } }, lower(mix[i]))), h("span.en", null, used.length ? end : ""));
      bank.replaceChildren(...mix.map((w, i) => h("button.word", { type: "button", disabled: locked || used.includes(i), onclick: () => { used.push(i); draw(); } }, lower(w))));
    };
    draw();
    return { body: h("div", null, line, bank), lock: () => { locked = true; draw(); }, read() {
      if (used.length < words.length) return null;
      const v = used.map(i => mix[i]).join(" ") + end, ok = same(v, x.a);
      return { ok, answer: v, expected: x.a[0], ...(ok ? {} : { tag: "Trật tự từ" }) };
    } };
  },
  mark(x) {
    const words = x.s.split(" "), on = new Set();
    const btns = words.map((w, i) => h("button.tap", { type: "button", "aria-pressed": "false", onclick: () => { on.has(i) ? on.delete(i) : on.add(i); if (x.a.length === 1 && on.size > 1) { on.clear(); on.add(i); } btns.forEach((b, j) => b.setAttribute("aria-pressed", on.has(j))); } }, w));
    const text = s => [...s].sort((a, b) => a - b).map(i => words[i].replace(/[.?!]$/, "")).join(" ");
    return { body: h("div.taps", { lang: "en" }, btns), lock: () => btns.forEach((b, i) => { b.disabled = true; if (x.a.includes(i)) b.classList.add("right"); else if (on.has(i)) b.classList.add("wrong"); }), read: () => on.size ? { ok: on.size === x.a.length && x.a.every(i => on.has(i)), answer: text(on), expected: text(x.a) } : null };
  },
  sort(x) {
    const items = shuffle(x.i), got = Array(items.length).fill(null);
    const rows = items.map(([w], i) => {
      const bs = x.c.map((c, j) => h("button.pill", { type: "button", "aria-pressed": "false", onclick: () => { got[i] = j; bs.forEach((b, n) => b.setAttribute("aria-pressed", n === j)); } }, c));
      return h("div.sortrow", { role: "group", "aria-label": w }, h("span.en", { lang: "en" }, w), h("div.pills", null, bs));
    });
    return { body: h("div.sort", null, rows), lock: () => rows.forEach((r, i) => { r.classList.add(got[i] === items[i][1] ? "right" : "wrong"); r.querySelectorAll("button").forEach(b => b.disabled = true); }), read() {
      if (got.includes(null)) return null;
      const bad = items.filter((it, i) => got[i] !== it[1]);
      return { ok: !bad.length, answer: bad.map(([w, c]) => `${w}: ${x.c[1 - c] ?? "?"}`).join("; ") || "đúng hết", expected: (bad.length ? bad : items).map(([w, c]) => `${w}: ${x.c[c]}`).join("; ") };
    } };
  },
  match(x) {
    const opts = shuffle(x.p.map(p => p[1]));
    const sels = x.p.map(([l]) => h("select", { "aria-label": "Chọn cho " + l }, h("option", { value: "" }, "Chọn"), opts.map(o => h("option", { value: o }, o))));
    const rows = x.p.map(([l], i) => h("label.sortrow", null, h("span.en", null, l), sels[i]));
    return { body: h("div.sort", null, rows), lock: () => rows.forEach((r, i) => { r.classList.add(sels[i].value === x.p[i][1] ? "right" : "wrong"); sels[i].disabled = true; }), read() {
      if (sels.some(s => !s.value)) return null;
      const bad = x.p.map((p, i) => [p, sels[i].value]).filter(([p, v]) => p[1] !== v);
      return { ok: !bad.length, answer: bad.map(([p, v]) => `${p[0]}: ${v}`).join("; ") || "đúng hết", expected: (bad.length ? bad.map(b => b[0]) : x.p).map(p => `${p[0]}: ${p[1]}`).join("; ") };
    } };
  },
};
export function question(x, onAnswer, onNext) {
  const q = kinds[x.t](x);
  const warn = h("p.hint", { role: "status" });
  const go = h("button.main", { type: "submit" }, "Kiểm tra");
  const out = h("div", { "aria-live": "polite" });
  let done = false;
  const form = h("form.q", { onsubmit: e => {
    e.preventDefault(); if (done) return;
    const r = q.read();
    if (!r) { warn.textContent = "Trả lời xong rồi hãy kiểm tra. Nếu không biết, bấm Chưa biết."; return; }
    if (!r.ok && openEnded(x)) return wait(second(x, r));
    finish(r);
  } },
    h("h2", null, x.q),
    x.say && h("div.listen", null, h("button.play", { type: "button", onclick: () => say(x.say) }, speakerIcon(), "Nghe"), h("button.quiet", { type: "button", onclick: () => say(x.say, true) }, "Nghe chậm")),
    x.en && h("div.cue", null, h("p.en", { lang: "en" }, x.en), x.hear && speaker(x.hear)),
    q.body, warn, h("div.row", null, go, h("button.quiet", { type: "button", onclick: () => !done && finish({ ok: false, answer: "", expected: expected(x), tag: skillInfo(x.k).tag, skip: true }) }, "Chưa biết")), out);
  const lock = () => { done = true; q.lock(); warn.remove(); form.querySelector(".row").remove(); };
  const nextBtn = () => h("button.main", { type: "button", onclick: onNext }, "Tiếp tục");
  // Thêm nhóm lỗi và lời giải thích, trả về phần cần lưu vào nhật ký.
  function complete(r) {
    if (!r.ok) r.tag ||= x.say ? "Nghe" : skillInfo(x.k).tag;
    r.why = r.own ? r.why : [r.why, x.why].filter(Boolean).filter((w, i, a) => a.indexOf(w) === i).join(" ");
    const { own, unsure, ...rest } = r;
    return rest;
  }
  function finish(r) { lock(); onAnswer(complete(r)); result(r); }
  // Gemini đang xem thì người học vẫn đi tiếp được. Kết quả tới sau vẫn được lưu.
  function wait(job) {
    lock();
    onAnswer(job.then(r => { const saved = complete(r); if (form.isConnected) result(r); return saved; }));
    panel("wait", h("h3", null, "Gemini đang xem câu của bạn"), h("p", null, "Bạn cứ làm tiếp. Kết quả sẽ nằm trong phần xem lại bài."));
  }
  function result(r) {
    const { why, own, unsure } = r;
    panel(r.ok ? "ok" : "no",
      h("h3", null, r.ok ? "Đúng" : r.skip ? "Cùng xem đáp án" : "Chưa đúng"),
      !r.ok && h("dl", null,
        !r.skip && [h("dt", null, "Bạn trả lời"), h("dd.en", null, r.answer)],
        h("dt", null, "Câu đúng"), h("dd.en", null, r.expected),
        h("dt", null, "Nhóm lỗi"), h("dd", null, r.tag)),
      x.say && !r.ok && h("p", null, "Bạn vừa nghe: ", h("span.en", null, x.say)),
      r.ok && own && h("p", null, "Cách viết này cũng được. Câu mẫu: ", h("span.en", null, r.expected)),
      r.tip && h("p", null, r.tip), h("p", null, why),
      own && h("p.soft", null, "Gemini đã xem câu này."),
      unsure && h("p.soft", null, "Gemini chưa xem được câu này, nên mình chỉ so với câu mẫu. Nếu bạn viết theo cách khác, câu của bạn vẫn có thể đúng."));
  }
  function panel(kind, ...body) {
    const next = nextBtn();
    out.replaceChildren(h("div.fb", { class: "fb " + kind }, ...body, next, kind !== "wait" && reportBtn(x.id, [x.q, x.en || x.say || x.s, expected(x)].filter(Boolean).join(" | "))));
    next.focus({ preventScroll: true }); next.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  if (x.say) setTimeout(() => form.isConnected && say(x.say), 350);
  else if (matchMedia("(hover: hover)").matches) setTimeout(() => q.focus?.(), 50);
  return form;
}
const speakerIcon = () => speaker("").firstChild;
function expected(x) {
  if (x.t === "choice") return x.o[x.a];
  if (x.t === "mark") return x.a.map(i => x.s.split(" ")[i].replace(/[.?!]$/, "")).join(" ");
  if (x.t === "sort") return x.i.map(([w, c]) => `${w}: ${x.c[c]}`).join("; ");
  if (x.t === "match") return x.p.map(p => p.join(": ")).join("; ");
  return x.a[0];
}
