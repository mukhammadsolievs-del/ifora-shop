// Katalog: narxlar va rasmlar (Ifora opaning bot chatidagi PIN hujjatda saqlanadi).
// GET  /api/prices                                   → { prices, images }
// POST { initData, action:"check" }                  → { admin }
// POST { initData, action:"save", prices, names }    → narxlarni saqlaydi
// POST { initData, action:"image", id, name, data }  → mahsulot rasmini almashtiradi (data: base64 JPEG; null — asl rasmga qaytarish)
const { checkInitData, ADMIN } = require("./_tg");
const { loadState, saveState, uploadPhoto } = require("./_store");

const ID_RE = /^[a-z0-9-]{1,40}$/i;
const clip = (s) => String(s || "").replace(/[\n\r]/g, " ").slice(0, 60);

module.exports = async (req, res) => {
  if (req.method === "GET") {
    const st = await loadState().catch((e) => { console.error(e); return { prices: {}, images: {} }; });
    res.setHeader("Cache-Control", "s-maxage=10, stale-while-revalidate=50");
    return res.status(200).json({ ok: true, prices: st.prices, images: st.images });
  }
  if (req.method !== "POST") return res.status(405).json({ ok: false });

  const { initData, action } = req.body || {};
  const auth = checkInitData(initData);
  const isAdmin = !!(auth && auth.user && ADMIN() && String(auth.user.id) === ADMIN());
  if (action === "check") return res.status(200).json({ ok: true, admin: isAdmin });
  if (!isAdmin) return res.status(403).json({ ok: false, error: "not_admin" });

  try {
    const st = await loadState();

    if (action === "save") {
      const { prices, names } = req.body;
      let n = 0;
      for (const [id, arr] of Object.entries(prices || {})) {
        if (!ID_RE.test(id) || !Array.isArray(arr)) continue;
        const nums = arr.map((x) => Math.round(+x)).filter((x) => x > 0 && x < 1e9).slice(0, 10);
        if (!nums.length) continue;
        st.prices[id] = nums; n++;
        if (names && names[id]) st.names[id] = clip(names[id]);
      }
      if (!n) return res.status(400).json({ ok: false, error: "empty" });
      await saveState(st, "💰 Narxlar yangilandi");
      return res.status(200).json({ ok: true, prices: st.prices, images: st.images });
    }

    if (action === "image") {
      const { id, name, data } = req.body;
      if (!ID_RE.test(id || "")) return res.status(400).json({ ok: false, error: "id" });
      if (name) st.names[id] = clip(name);
      if (data === null) {
        delete st.images[id];
        await saveState(st, `↺ ${st.names[id] || id}: asl rasm qaytarildi`);
      } else {
        if (typeof data !== "string" || data.length > 4_000_000) return res.status(413).json({ ok: false, error: "size" });
        const buf = Buffer.from(data, "base64");
        if (buf.length < 1000 || buf[0] !== 0xff || buf[1] !== 0xd8) return res.status(400).json({ ok: false, error: "jpeg" });
        st.images[id] = await uploadPhoto(buf, `📷 ${st.names[id] || id} — yangi rasm`);
        await saveState(st, `📷 ${st.names[id] || id}: rasm yangilandi`);
      }
      return res.status(200).json({ ok: true, prices: st.prices, images: st.images });
    }

    return res.status(400).json({ ok: false, error: "action" });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ ok: false, error: "telegram" });
  }
};
