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
  const empty = { prices: {}, images: {}, names: {}, items: {}, removed: [], banners: null, sales: {}, settings: {}, users: {}, orders: [] };
  if (!ADMIN()) return empty;
  const r = await tg("getChat", { chat_id: ADMIN() });
  const pm = r.ok && r.result && r.result.pinned_message;
  if (!pm) return empty;
  if (pm.document && pm.document.file_name === FILE_NAME) {
    const { buf } = await fileBuffer(pm.document.file_id);
    const j = JSON.parse(buf.toString("utf8"));
    return {
      prices: j.prices || {}, images: j.images || {}, names: j.names || {}, items: j.items || {}, removed: j.removed || [],
      banners: Array.isArray(j.banners) ? j.banners : null, sales: j.sales || {}, settings: j.settings || {},
      users: j.users || {}, orders: Array.isArray(j.orders) ? j.orders : [],
      _pin: pm.message_id,
    };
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
  const usersN = Object.keys(state.users || {}).length;
  return [
    "📌 IFORA katalogi — bu xabarni o'chirmang va boshqa xabarni pin qilmang.",
    `${note} · ${when}`,
    usersN ? `👥 Foydalanuvchilar: ${usersN}` : "",
    "",
    ...lines,
  ].join("\n").slice(0, 1024);
}

function stateFile(state) {
  const json = JSON.stringify({
    prices: state.prices, images: state.images, names: state.names,
    items: state.items || {}, removed: state.removed || [],
    banners: state.banners || null, sales: state.sales || {}, settings: state.settings || {},
    users: state.users || {}, orders: state.orders || [],
    updated: new Date().toISOString(),
  }, null, 1);
  return new Blob([json], { type: "application/json" });
}

// Admin o'zgarishi: yangi hujjat yuborib, pin qiladi (chatda tarix qoladi)
async function saveState(state, note) {
  const form = new FormData();
  form.append("chat_id", ADMIN());
  form.append("caption", caption(state, note));
  form.append("disable_notification", "true");
  form.append("document", stateFile(state), FILE_NAME);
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

// Jim saqlash (sotuvlar hisobi): pin qilingan hujjatning o'zini almashtiradi — chatga yangi xabar tushmaydi
async function saveQuiet(state, note) {
  if (!state._pin) return saveState(state, note);
  const form = new FormData();
  form.append("chat_id", ADMIN());
  form.append("message_id", String(state._pin));
  form.append("media", JSON.stringify({ type: "document", media: "attach://doc", caption: caption(state, note) }));
  form.append("doc", stateFile(state), FILE_NAME);
  const r = await tgForm("editMessageMedia", form);
  if (!r.ok) return saveState(state, note);
}

// Foydalanuvchini qayd etish: yangi bo'lsa qo'shadi, ism/username/oxirgi kirishni yangilaydi.
// mutate(st, rec) — qo'shimcha o'zgarish (masalan buyurtma sotuvlari) shu saqlashga qo'shiladi.
async function trackUser(u, src, mutate) {
  if (!u || !u.id || !ADMIN()) return null;
  const st = await loadState();
  const now = Date.now(), key = String(u.id);
  const isNew = !st.users[key];
  const rec = st.users[key] || { f: now, src };
  let changed = isNew;
  const name = [u.first_name, u.last_name].filter(Boolean).join(" ").replace(/[\n\r]/g, " ").slice(0, 60);
  const uname = String(u.username || "").slice(0, 40);
  if (rec.n !== name || (rec.u || "") !== uname) { rec.n = name; rec.u = uname; changed = true; }
  if (!rec.l || now - rec.l > 12 * 3600 * 1000) { rec.l = now; changed = true; }
  if (mutate) { mutate(st, rec); changed = true; }
  st.users[key] = rec;
  if (changed) await saveQuiet(st, isNew ? "👤 Yangi foydalanuvchi" : "📊 Yangilandi");
  if (isNew && st.settings.notifyUsers) {
    await tg("sendMessage", {
      chat_id: ADMIN(), disable_notification: true,
      text: `👤 Yangi foydalanuvchi: ${name || "—"}${uname ? " (@" + uname + ")" : ""}\nJami: ${Object.keys(st.users).length}`,
    }).catch(() => {});
  }
  return { isNew };
}

module.exports = { loadState, saveState, saveQuiet, uploadPhoto, fileBuffer, trackUser };
