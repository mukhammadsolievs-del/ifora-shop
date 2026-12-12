// Mini app'dan kelgan buyurtmani Ifora opaga (ADMIN_CHAT_ID) yuboradi.
const { tg, checkInitData, ADMIN } = require("./_tg");
const { trackUser } = require("./_store");

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ ok: false });
  const { initData, text, no, items } = req.body || {};

  const auth = checkInitData(initData);
  if (!auth) return res.status(401).json({ ok: false, error: "auth" });
  if (!ADMIN()) {
    // Admin hali ulanmagan: kim buyurtma berganini logga yozamiz (egasi ulash uchun)
    const fu = auth.user || {};
    console.log(`IFORA_SENDER id=${fu.id} username=${fu.username || "-"} via=order`);
    return res.status(503).json({ ok: false, error: "no_admin" });
  }
  if (typeof text !== "string" || !text.trim() || text.length > 3500) return res.status(400).json({ ok: false, error: "bad" });

  const u = auth.user || {};
  const who = [
    "",
    "— Telegram —",
    [u.first_name, u.last_name].filter(Boolean).join(" ") + (u.username ? ` (@${u.username})` : ""),
    u.id ? `ID: ${u.id}` : "",
  ].filter((x) => x !== "").join("\n");

  const sent = await tg("sendMessage", { chat_id: ADMIN(), text: text + "\n" + who });
  if (!sent.ok) {
    console.error("admin send failed", sent);
    return res.status(502).json({ ok: false, error: "send" });
  }

  // Mijozga tasdiq (xato bo'lsa ham buyurtma qabul qilingan)
  if (u.id) {
    await tg("sendMessage", {
      chat_id: u.id,
      text: `✅ Buyurtmangiz qabul qilindi${no ? " (№ " + String(no).slice(0, 20) + ")" : ""}.\nIfora tez orada narx va yetkazib berishni tasdiqlash uchun siz bilan bog'lanadi. Rahmat! 🕯`,
    }).catch(() => {});
  }

  // Sotuvlar hisobi (avtomatik bannerlar, xitlar) + mijozning buyurtmalar soni — bitta jim saqlash
  try {
    await trackUser(u, "order", (st, rec) => {
      rec.o = (rec.o || 0) + 1;
      for (const it of (Array.isArray(items) ? items : []).slice(0, 50)) {
        const qty = Math.round(+it.qty);
        if (!/^[a-z0-9-]{1,40}$/i.test(it.id || "") || !(qty > 0 && qty < 100)) continue;
        st.sales[it.id] = (st.sales[it.id] || 0) + qty;
      }
    });
  } catch (e) { console.error("sales", e); }
  res.status(200).json({ ok: true });
};
