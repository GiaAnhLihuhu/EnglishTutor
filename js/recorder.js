import { h } from "./ui.js";
// Ghi âm: bấm nút để bắt đầu rồi bấm lần nữa để dừng, hoặc giữ phím cách trên máy tính.
// Bản ghi chỉ nằm trên máy cho tới khi người học bấm Nộp bài.
const MAX = 60, MIN = 1; // giây
const MIC = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11v1a6 6 0 0 0 12 0v-1M12 18v3"/></svg>`;
const STOP = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10H7z"/></svg>`;
export function recorder() {
  const keys = matchMedia("(hover: hover)").matches;
  const guide = keys ? "Giữ phím cách để nói, thả ra là dừng. Bạn cũng có thể bấm nút." : "Bấm một lần để nói, bấm lần nữa để dừng.";
  let blob = null, url = null, rec = null, opening = false, holding = false, timer = null, locked = false;
  const mic = h("button.mic", { type: "button", onclick: () => rec ? rec.stop() : start(false) });
  const info = h("p", { role: "status" }), player = h("div"), box = h("div.rec", null, mic, info, player);
  const retry = h("button.second", { type: "button", onclick: () => start(false) }, "Ghi lại");
  const row = h("div.row");

  function draw(text) {
    const on = !!rec, ready = !!blob && !on && !opening;
    mic.innerHTML = on ? STOP : MIC;
    mic.setAttribute("aria-label", on ? "Dừng ghi âm" : "Bắt đầu ghi âm");
    mic.classList.toggle("on", on); mic.disabled = opening; mic.hidden = ready;
    player.hidden = !ready; row.hidden = !ready;
    info.textContent = text ?? (ready ? `Nghe lại rồi nộp, hoặc ghi lại.${keys ? " Giữ phím cách cũng ghi lại được." : ""}` : guide);
  }
  async function start(byKey) {
    if (rec || opening || locked) return;
    opening = true; holding = byKey; draw("Đang mở micro");
    player.querySelector("audio")?.pause();
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    const asked = Date.now();
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      opening = false;
      const drop = () => stream.getTracks().forEach(t => t.stop());
      if (!box.isConnected) return drop();
      // Hộp xin quyền micro làm mất sự kiện thả phím, nên chờ người học giữ phím lại từ đầu.
      if (byKey && Date.now() - asked > 1500) { drop(); return draw("Micro đã sẵn sàng. Giữ phím cách để nói."); }
      if (byKey && !holding) { drop(); return draw("Giữ phím cách trong lúc nói, nói xong mới thả ra."); }
      // Safari ghi và phát lại mp4 ổn định nhất, trình duyệt khác dùng webm.
      const webm = "audio/webm;codecs=opus", types = "GestureEvent" in window ? ["audio/mp4", webm] : [webm, "audio/mp4", "audio/ogg"];
      const type = types.find(t => MediaRecorder.isTypeSupported(t));
      const me = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 48000 }), parts = [], t0 = Date.now();
      me.ondataavailable = e => e.data.size && parts.push(e.data);
      me.onstop = () => {
        clearInterval(timer); drop(); rec = null;
        const long = Date.now() - t0 >= MIN * 1000 && parts.length;
        if (!box.isConnected) return;
        if (!long) return draw(`Bản ghi ngắn quá nên chưa lưu. ${byKey ? "Giữ phím cách trong lúc nói." : "Bấm nút, nói xong rồi mới bấm dừng."}`);
        if (url) URL.revokeObjectURL(url);
        blob = new Blob(parts, { type: me.mimeType || type || "audio/webm" }); url = URL.createObjectURL(blob);
        // Bỏ chọn trình phát sau khi bấm, để phím cách vẫn dùng để ghi âm.
        const audio = h("audio", { controls: true, src: url, onplay: () => audio.blur() });
        player.replaceChildren(audio); draw();
        if (document.activeElement === mic || document.activeElement === retry) document.activeElement.blur();
      };
      me.start(); rec = me;
      const tick = () => { const n = Math.floor((Date.now() - t0) / 1000); if (!box.isConnected || n >= MAX) return me.state !== "inactive" && me.stop(); info.textContent = `Đang ghi ${n} giây. ${byKey ? "Thả phím cách để dừng." : "Bấm để dừng."}`; };
      draw(""); timer = setInterval(tick, 250); tick();
    } catch (e) {
      stream?.getTracks().forEach(t => t.stop()); opening = false; rec = null;
      draw(e.name === "NotFoundError" ? "Máy này chưa có micro." : "Chưa dùng được micro. Mở cài đặt trình duyệt, cho phép trang này dùng micro rồi thử lại.");
    }
  }
  // Phím cách chỉ ghi âm khi con trỏ không nằm ở ô nhập, nút hay liên kết khác.
  const free = t => t === mic || t === retry || !t?.closest?.("input,textarea,select,button,a,summary,audio,[contenteditable]");
  const letGo = () => { if (!holding) return; holding = false; if (rec) rec.stop(); };
  function key(e) {
    if (!box.isConnected) { if (attached) detach(); return; }
    if (e.type === "keydown") {
      if (e.code !== "Space" || e.ctrlKey || e.metaKey || e.altKey || locked || !(holding || free(e.target))) return;
      e.preventDefault(); // không cuộn trang, không bấm nút đang chọn
      if (!e.repeat && !holding && !rec) start(true);
    } else if (e.code === "Space" && (holding || free(e.target))) { e.preventDefault(); letGo(); }
  }
  let attached = false;
  const detach = () => { attached = false; removeEventListener("keydown", key); removeEventListener("keyup", key); removeEventListener("blur", letGo); };
  addEventListener("keydown", key); addEventListener("keyup", key); addEventListener("blur", letGo);
  setTimeout(() => attached = true); // sau khi khối ghi âm đã nằm trên trang
  draw();
  return {
    el: box, get: () => blob && !rec && !opening ? {} : null, blob: () => blob, empty: "Bạn chưa ghi âm.",
    actions(send) { row.append(send, retry); return row; },
    busy(v) { locked = v; retry.disabled = v; },
  };
}
