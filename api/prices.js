// Narxlar: Ifora opaning bot chatidagi PIN qilingan xabarda saqlanadi.
// GET  /api/prices                         → { prices: { id: [narx, ...] } }
// POST /api/prices { initData, action:"check" } → { admin: true/false }
// POST /api/prices { initData, action:"save", prices, names } → yangi narxlar xabarini yuborib, pin qiladi
const { tg, checkInitData, ADMIN } = require("./_tg");

const HEAD = "📌 IFORA narxlari";

function parse(text) {
  if (!text || !text.startsWith(HEAD)) return null;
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

async function load() {
  if (!ADMIN()) return {};
  const r = await tg("getChat", { chat_id: ADMIN() });
  const pm = r.ok && r.result && r.result.pinned_message;
  return (pm && parse(pm.text)) || {};
}

module.exports = async (req, res) => {
  if (req.method === "GET") {
    const prices = await load().catch(() => ({}));
    res.setHeader("Cache-Control", "s-maxage=10, stale-while-revalidate=50");
    return res.status(200).json({ ok: true, prices });
  }
  if (req.method !== "POST") return res.status(405).json({ ok: false });

  const { initData, action, prices, names } = req.body || {};
  const auth = checkInitData(initData);
  const isAdmin = !!(auth && auth.user && ADMIN() && String(auth.user.id) === ADMIN());
  if (action === "check") return res.status(200).json({ ok: true, admin: isAdmin });
  if (!isAdmin) return res.status(403).json({ ok: false, error: "not_admin" });

  const clean = {};
  for (const [id, arr] of Object.entries(prices || {})) {
    if (!/^[a-z0-9-]{1,40}$/i.test(id) || !Array.isArray(arr)) continue;
    const nums = arr.map((n) => Math.round(+n)).filter((n) => n > 0 && n < 1e9).slice(0, 10);
    if (nums.length) clean[id] = nums;
  }
  if (!Object.keys(clean).length) return res.status(400).json({ ok: false, error: "empty" });

  const label = (id) => String((names && names[id]) || "").replace(/[#\n]/g, " ").slice(0, 60);
  const when = new Date().toLocaleString("ru-RU", { timeZone: "Asia/Tashkent" });
  const text = [
    HEAD,
    "Bu xabarni o'chirmang va boshqa xabarni pin qilmang — do'kon narxlari shu yerdan olinadi.",
    `Yangilandi: ${when}`,
    "",
    ...Object.entries(clean).map(([id, a]) => `${id}: ${a.join(" / ")}${label(id) ? "  # " + label(id) : ""}`),
  ].join("\n");

  const sent = await tg("sendMessage", { chat_id: ADMIN(), text, disable_notification: true });
  if (!sent.ok) return res.status(502).json({ ok: false, error: "send" });
  const pin = await tg("pinChatMessage", { chat_id: ADMIN(), message_id: sent.result.message_id, disable_notification: true });
  if (!pin.ok) return res.status(502).json({ ok: false, error: "pin" });
  res.status(200).json({ ok: true, prices: clean });
};
