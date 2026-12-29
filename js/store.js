import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";
export const isDemo = !SUPABASE_URL || !SUPABASE_KEY || new URLSearchParams(globalThis.location?.search || "").has("thu") || !globalThis.location;
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
export const local = { read, write, drop: k => { try { localStorage.removeItem(k); } catch {} } };

export const SETTINGS = { signup_open: true, approve_first: true, ai_first: true, tell_results: true };
function demo() {
  const P = [{ id: "demo-hv", email: "", name: "Người học thử", role: "learner" }, { id: "demo-ad", email: "", name: "Admin", role: "admin" }];
  return {
    async profile() { const p = P.find(p => p.id === read("demo.who")); return p ? { ...p, ...read("demo.me." + p.id, {}) } : null; },
    async saveMe(p) { const k = "demo.me." + read("demo.who"); write(k, { ...read(k, {}), ...p }); },
    async newPassword() { throw Error("Chế độ dùng thử không có mật khẩu."); },
    async signInDemo(role) { write("demo.who", role === "admin" ? "demo-ad" : "demo-hv"); },
    async signUp() { throw Error("Chế độ dùng thử không tạo tài khoản."); },
    async signOut() { local.drop("demo.who"); },
    async events(uid) { return read("demo.events", []).filter(e => e.learner_id === uid); },
    async addEvents(rows) { if (!write("demo.events", [...read("demo.events", []), ...rows])) throw Error("Bộ nhớ máy đã đầy."); },
    async subs(uid) { return read("demo.subs", []).filter(s => !uid || s.learner_id === uid); },
    async addSub(sub, blob) {
      if (blob) sub.audio_path = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
      const row = { status: "pending", note: "", errors: [], created_at: new Date().toISOString(), reviewed_at: null, audio_path: null, ...sub };
      if (!write("demo.subs", [...read("demo.subs", []), row])) throw Error("Bộ nhớ máy đã đầy.");
      return row;
    },
    async aiMark() { throw Error("Chế độ dùng thử không có Gemini."); },
    async checkTyped() { throw Error("Chế độ dùng thử không có Gemini."); },
    async mark(id, patch) { write("demo.subs", read("demo.subs", []).map(s => s.id === id ? { ...s, ...patch } : s)); },
    async audioUrl(p) { return p; },
    async people() { return P.filter(p => p.role !== "admin").map(p => ({ ...p, ...read("demo.me." + p.id, {}) })); },
    async setPerson(id, patch) { const k = "demo.me." + id; write(k, { ...read(k, {}), ...patch }); },
    async admins() { return P.filter(p => p.role === "admin"); },
    async setPassword() { throw Error("Chế độ dùng thử không có mật khẩu."); },
    async signupOpen() { return true; },
    async settings() { return { ...SETTINGS, ...read("demo.settings", {}) }; },
    async saveSettings(p) { write("demo.settings", { ...read("demo.settings", {}), ...p }); },
    async assignments(uid) { return read("demo.given", []).filter(a => !uid || a.learner_id === uid); },
    async addAssignments(rows) { write("demo.given", [...read("demo.given", []), ...rows.map(r => ({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ref: "", prompt: "", due: null, ...r }))]); },
    async dropAssignment(id) { write("demo.given", read("demo.given", []).filter(a => a.id !== id)); },
    async notices() { return read("demo.notices", []); },
    async addNotice(r) { write("demo.notices", [...read("demo.notices", []), { id: crypto.randomUUID(), created_at: new Date().toISOString(), learner_id: null, ...r }]); },
    async dropNotice(id) { write("demo.notices", read("demo.notices", []).filter(a => a.id !== id)); },
    async content() { return read("demo.content", []); },
    async saveContent(rows) { const m = new Map(read("demo.content", []).map(r => [r.kind + r.id, r])); for (const r of rows) m.set(r.kind + r.id, r); write("demo.content", [...m.values()]); },
    async note(uid) { return read("demo.note." + uid, ""); },
    async saveNote(uid, body) { write("demo.note." + uid, body); },
    async cards(uid) { return Object.values(read("demo.cards." + uid, {})); },
    async saveCards(uid, rows) { const all = read("demo.cards." + uid, {}); for (const r of rows) all[r.word] = r; if (!write("demo.cards." + uid, all)) throw Error("Bộ nhớ máy đã đầy."); },
    async setDaily(n) { const k = "demo.me." + read("demo.who"); write(k, { ...read(k, {}), daily_new: n }); },
    async report(r) { write("demo.reports", [...read("demo.reports", []), { done: false, created_at: new Date().toISOString(), ...r }]); },
    async reports() { return read("demo.reports", []).filter(r => !r.done); },
    async closeReport(id) { write("demo.reports", read("demo.reports", []).map(r => r.id === id ? { ...r, done: true } : r)); },
  };
}

const need = n => `Phần này chưa được bật. Nhờ admin chạy tệp cap-nhat-${n}.sql trong Supabase.`;
export const OFF = need(3);
function remote() {
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  // Supabase trả tối đa 1000 dòng mỗi lần, nên đọc theo trang.
  const all = async make => { const out = []; for (let i = 0; ; i += 1000) { const d = ok(await make().range(i, i + 999)); out.push(...d); if (d.length < 1000) return out; } };
  // Bảng của bản cập nhật 3. Chưa chạy tệp SQL thì báo rõ, các phần khác vẫn chạy.
  const MISSING = ["PGRST205", "PGRST202", "PGRST204", "42P01", "42883", "42703"];
  const partOf = n => ({ data, error }) => {
    if (error) { const off = MISSING.includes(error.code); throw Object.assign(Error(off ? need(n) : "Chưa lưu được. Kiểm tra mạng rồi thử lại."), { off }); }
    return data;
  };
  const part = partOf(3), part4 = partOf(4);
  const all1 = async make => { const out = []; for (let i = 0; ; i += 1000) { const r = await make().range(i, i + 999); if (r.error) return r; out.push(...r.data); if (r.data.length < 1000) return { data: out }; } };
  return {
    async profile() {
      const { data: { session } } = await sb.auth.getSession();
      if (!session) return null;
      return ok(await sb.from("profiles").select("*").eq("id", session.user.id).maybeSingle())
        || { id: session.user.id, email: session.user.email, name: "", role: "pending" };
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw Error(error.code === "invalid_credentials" ? "Email hoặc mật khẩu chưa đúng." : "Chưa đăng nhập được. Kiểm tra mạng rồi thử lại.");
    },
    // Trả về true nếu vào được ngay, false nếu còn phải xác nhận email.
    async signUp(name, email, password) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: location.origin + location.pathname } });
      const used = "Email này đã có tài khoản. Bấm thẻ Đăng nhập.";
      if (error) throw Error({ signup_disabled: "Admin chưa mở phần tạo tài khoản.", email_provider_disabled: "Admin chưa mở phần tạo tài khoản.", user_already_exists: used, email_exists: used, weak_password: "Mật khẩu này quá dễ đoán. Thử mật khẩu dài hơn.", email_address_invalid: "Email này chưa đúng.", validation_failed: "Email này chưa đúng.",
        email_address_not_authorized: "Chưa gửi được email xác nhận. Nhờ admin tạo tài khoản giúp bạn.", over_email_send_rate_limit: "Hệ thống đang gửi quá nhiều email. Thử lại sau một giờ." }[error.code] || "Chưa tạo được tài khoản. Kiểm tra mạng rồi thử lại.");
      if (data.user && !data.user.identities?.length) throw Error(used);
      return !!data.session;
    },
    async saveMe(p) {
      const { error } = await sb.rpc("update_my_profile", { new_name: p.name, new_avatar: p.avatar, new_goal: p.goal });
      if (error) throw Error(error.code === "PGRST202" ? "Phần hồ sơ chưa được bật. Nhờ admin chạy tệp cap-nhat-supabase.sql trong Supabase." : "Chưa lưu được. Kiểm tra mạng rồi thử lại.");
    },
    async newPassword(password) {
      const { error } = await sb.auth.updateUser({ password });
      if (error) throw Error({ same_password: "Mật khẩu mới phải khác mật khẩu đang dùng.", weak_password: "Mật khẩu này quá dễ đoán. Thử mật khẩu dài hơn.", reauthentication_needed: "Đăng xuất, đăng nhập lại rồi đổi mật khẩu." }[error.code] || "Chưa đổi được mật khẩu. Thử lại sau.");
    },
    async signOut() { await sb.auth.signOut({ scope: "local" }); },
    async events(uid) { return all(() => sb.from("events").select("id,learner_id,at,data").eq("learner_id", uid).order("at").order("id")); },
    async addEvents(rows) { ok(await sb.from("events").upsert(rows, { onConflict: "id", ignoreDuplicates: true })); },
    async subs(uid) { return all(() => { let q = sb.from("submissions").select("*").order("created_at").order("id"); return uid ? q.eq("learner_id", uid) : q; }); },
    async addSub(sub, blob) {
      if (blob) {
        const type = blob.type.split(";")[0];
        const path = `${sub.learner_id}/${sub.id}.${type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm"}`;
        ok(await sb.storage.from("ghi-am").upload(path, blob, { contentType: type }));
        sub.audio_path = path;
      }
      return ok(await sb.from("submissions").insert(sub).select().single());
    },
    async aiMark(id) {
      const { data, error } = await sb.functions.invoke("cham-bai", { body: { id } });
      if (!error) return data.submission;
      let code = ""; try { code = (await error.context.json()).error; } catch {}
      throw Error({ "het-luot": "Gemini đã hết lượt chấm cho bài này hoặc cho hôm nay.", "dang-cham": "Gemini đang chấm bài này. Đợi một chút rồi mở lại." }[code] || "Gemini chưa chấm được bài này.");
    },
    async checkTyped(check) {
      const { data, error } = await sb.functions.invoke("cham-bai", { body: { check } });
      if (error || typeof data?.check?.ok !== "boolean") throw Error("Gemini chưa xét được câu này.");
      return data.check;
    },
    async mark(id, patch) { ok(await sb.from("submissions").update(patch).eq("id", id)); },
    async audioUrl(p) { return ok(await sb.storage.from("ghi-am").createSignedUrl(p, 3600)).signedUrl; },
    async people() { return (await all(() => sb.from("profiles").select("*").order("created_at").order("id"))).filter(p => p.role !== "admin"); },
    // Khóa tài khoản và mở sẵn bài cần bản cập nhật 4. Mã 23514 là quyền "locked" chưa có trong bảng.
    async setPerson(id, patch) { const r = await sb.from("profiles").update(patch).eq("id", id); part4(["23514", "42501"].includes(r.error?.code) ? { error: { code: "42P01" } } : r); },
    async admins() { return ok(await sb.from("profiles").select("*").eq("role", "admin").order("created_at")); },
    async setPassword(id, pw) { part4(await sb.rpc("admin_set_password", { target: id, new_password: pw })); },
    async signupOpen() { return part4(await sb.rpc("signup_open")); },
    async settings() { return { ...SETTINGS, ...part4(await sb.from("settings").select("signup_open,approve_first,ai_first,tell_results").maybeSingle()) }; },
    async saveSettings(p) { part4(await sb.from("settings").update(p).eq("id", true)); },
    async assignments(uid) { return part4(await all1(() => { const q = sb.from("assignments").select("*").order("created_at").order("id"); return uid ? q.eq("learner_id", uid) : q; })); },
    async addAssignments(rows) { part4(await sb.from("assignments").insert(rows)); },
    async dropAssignment(id) { part4(await sb.from("assignments").delete().eq("id", id)); },
    async notices() { return part4(await sb.from("notices").select("*").order("created_at", { ascending: false }).limit(50)); },
    async addNotice(r) { part4(await sb.from("notices").insert(r)); },
    async dropNotice(id) { part4(await sb.from("notices").delete().eq("id", id)); },
    async content() { return part4(await all1(() => sb.from("content_edits").select("kind,id,data").order("kind").order("id"))); },
    async saveContent(rows) { part4(await sb.from("content_edits").upsert(rows, { onConflict: "kind,id" })); },
    async note(uid) { return ok(await sb.from("teacher_notes").select("body").eq("learner_id", uid).maybeSingle())?.body || ""; },
    async cards(uid) { return part(await all1(() => sb.from("cards").select("word,due,at,data").eq("learner_id", uid).order("word"))); },
    async saveCards(uid, rows) { part(await sb.rpc("save_cards", { cards_in: rows })); },
    async setDaily(n) { part(await sb.rpc("set_daily_new", { n })); },
    async report(r) { part(await sb.from("reports").insert(r)); },
    async reports() { return part(await sb.from("reports").select("*").eq("done", false).order("created_at").limit(200)); },
    async closeReport(id) { part(await sb.from("reports").update({ done: true }).eq("id", id)); },
    async saveNote(uid, body) { ok(await sb.from("teacher_notes").upsert({ learner_id: uid, body, updated_at: new Date().toISOString() })); },
  };
}
export const store = isDemo ? demo() : remote();

// Câu trả lời được giữ trên máy trước, rồi mới gửi đi. Mất mạng cũng không mất bài.
const qk = uid => "cho-gui." + uid;
let sending = null;
export function queue(uid, data) {
  const row = { id: crypto.randomUUID(), learner_id: uid, at: new Date().toISOString(), data };
  write(qk(uid), [...read(qk(uid), []), row]);
  return row;
}
export const waiting = uid => read(qk(uid), []);
export function flush(uid) {
  if (sending) return sending;
  const job = (async () => {
    try {
      for (let rows; (rows = waiting(uid).slice(0, 200)).length;) {
        await store.addEvents(rows);
        const sent = new Set(rows.map(r => r.id));
        write(qk(uid), waiting(uid).filter(r => !sent.has(r.id)));
      }
      return true;
    } catch (e) { console.warn("Chưa gửi được:", e.message); return false; }
  })();
  sending = job;
  job.finally(() => { if (sending === job) sending = null; });
  return job;
}
