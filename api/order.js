// Mini app'dan kelgan buyurtmani Ifora opaga (ADMIN_CHAT_ID) yuboradi va admin panel uchun saqlaydi.
const { tg, checkInitData, ADMIN } = require("./_tg");
const { trackUser } = require("./_store");

const clip = (s, n) => String(s == null ? "" : s).replace(/[\r]/g, "").trim().slice(0, n);
const int = (x, min, max) => { const n = Math.round(+x); return n >= min && n <= max ? n : null; };

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ ok: false });
  const { initData, text, no, items, order } = req.body || {};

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

  // Admin panel uchun buyurtma yozuvi
  const now = Date.now();
  const od = order && typeof order === "object" ? order : {};
  const rec = {
    key: now.toString(36) + Math.random().toString(36).slice(2, 5),
    no: clip(no, 20), t: now, status: "new",
    uid: u.id || null, tgName: clip([u.first_name, u.last_name].filter(Boolean).join(" "), 60), tgUser: clip(u.username, 40),
    name: clip(od.name, 60), phone: clip(od.phone, 30), delivery: clip(od.delivery, 40),
    addr: clip(od.addr, 200), comment: clip(od.comment, 300),
    total: int(od.total, 0, 1e10) || 0,
    items: (Array.isArray(od.items) ? od.items : []).slice(0, 50).map((i) => ({
      id: clip(i.id, 40), name: clip(i.name, 80), opts: clip(i.opts, 80), qty: int(i.qty, 1, 99) || 1, price: int(i.price, 0, 1e9) || 0,
    })),
  };

  // Sotuvlar hisobi + mijozning buyurtmalar soni + buyurtma yozuvi — bitta jim saqlash
  try {
    await trackUser(u, "order", (st, urec) => {
      urec.o = (urec.o || 0) + 1;
      for (const it of (Array.isArray(items) ? items : []).slice(0, 50)) {
        const qty = Math.round(+it.qty);
        if (!/^[a-z0-9-]{1,40}$/i.test(it.id || "") || !(qty > 0 && qty < 100)) continue;
        st.sales[it.id] = (st.sales[it.id] || 0) + qty;
      }
      st.orders = [rec, ...(st.orders || [])].slice(0, 1000);
    });
  } catch (e) { console.error("sales", e); }
  res.status(200).json({ ok: true });
};
