// Katalog holati (narxlar, rasmlar, nomlar) Ifora opaning bot chatida
// PIN qilingan "ifora-catalog.json" hujjatida saqlanadi. Rasmlar — Telegram file_id.
const { tg, TOKEN, ADMIN } = require("./_tg");

const OLD_HEAD = "📌 IFORA narxlari";
const FILE_NAME = "ifora-catalog.json";

// Eski format (matnli pin xabar) — moslik uchun
function parseText(text) {
  if (!text || !text.startsWith(OLD_HEAD)) return null;
  const prices = {};
  for (const raw of text.split("\n")) {
    const line = raw.split("#")[0].trim();
    const m = line.match(/^([a-z0-9-]{1,40}):\s*([\d\s/]+)$/i);
    if (!m) continue;
    const arr = m[2].split("/").map((s) => parseInt(s.replace(/\s/g, ""), 10)).filter((n) => n > 0);
    if (arr.length) prices[m[1]] = arr;
  }
  return prices;
}

async function fileBuffer(file_id) {
  const f = await tg("getFile", { file_id });
  if (!f.ok) throw new Error("getFile: " + f.description);
  const r = await fetch(`https://api.telegram.org/file/bot${TOKEN()}/${f.result.file_path}`);
  if (!r.ok) throw new Error("download " + r.status);
  return { buf: Buffer.from(await r.arrayBuffer()), path: f.result.file_path };
}

async function loadState() {
  const empty = { prices: {}, images: {}, names: {}, items: {}, removed: [] };
  if (!ADMIN()) return empty;
  const r = await tg("getChat", { chat_id: ADMIN() });
  const pm = r.ok && r.result && r.result.pinned_message;
  if (!pm) return empty;
  if (pm.document && pm.document.file_name === FILE_NAME) {
    const { buf } = await fileBuffer(pm.document.file_id);
    const j = JSON.parse(buf.toString("utf8"));
    return { prices: j.prices || {}, images: j.images || {}, names: j.names || {}, items: j.items || {}, removed: j.removed || [] };
  }
  const p = parseText(pm.text);
  return p ? { ...empty, prices: p } : empty;
}

async function tgForm(method, form) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN()}/${method}`, { method: "POST", body: form });
  return r.json();
}

function caption(state, note) {
  const when = new Date().toLocaleString("ru-RU", { timeZone: "Asia/Tashkent" });
  const fmt = (n) => n.toLocaleString("ru-RU").replace(/ /g, " ");
  const removed = new Set(state.removed || []);
  const lines = Object.entries(state.prices).filter(([id]) => !removed.has(id)).map(([id, a]) => `• ${state.names[id] || id}: ${a.map(fmt).join(" / ")}`);
  return [
    "📌 IFORA katalogi — bu xabarni o'chirmang va boshqa xabarni pin qilmang.",
    `${note} · ${when}`,
    "",
    ...lines,
  ].join("\n").slice(0, 1024);
}

async function saveState(state, note) {
  const form = new FormData();
  form.append("chat_id", ADMIN());
  form.append("caption", caption(state, note));
  form.append("disable_notification", "true");
  const json = JSON.stringify({
    prices: state.prices, images: state.images, names: state.names,
    items: state.items || {}, removed: state.removed || [], updated: new Date().toISOString(),
  }, null, 1);
  form.append("document", new Blob([json], { type: "application/json" }), FILE_NAME);
  const sent = await tgForm("sendDocument", form);
  if (!sent.ok) throw new Error("sendDocument: " + sent.description);
  const pin = await tg("pinChatMessage", { chat_id: ADMIN(), message_id: sent.result.message_id, disable_notification: true });
  if (!pin.ok) throw new Error("pin: " + pin.description);
}

async function uploadPhoto(buf, cap) {
  const form = new FormData();
  form.append("chat_id", ADMIN());
  form.append("caption", cap.slice(0, 1024));
  form.append("disable_notification", "true");
  form.append("photo", new Blob([buf], { type: "image/jpeg" }), "photo.jpg");
  const sent = await tgForm("sendPhoto", form);
  if (!sent.ok) throw new Error("sendPhoto: " + sent.description);
  const sizes = sent.result.photo || [];
  return sizes[sizes.length - 1].file_id; // eng katta o'lcham
}

module.exports = { loadState, saveState, uploadPhoto, fileBuffer };
