// Katalog: narxlar, rasmlar, yangi/tahrirlangan/o'chirilgan mahsulotlar.
// Hammasi Ifora opaning bot chatidagi PIN qilingan "ifora-catalog.json" hujjatida saqlanadi.
// GET  /api/prices                                         → { prices, images, items, removed }
// POST { initData, action:"check" }                        → { admin }
// POST { initData, action:"save", prices, names }          → narxlarni saqlash
// POST { initData, action:"image", id, name, data }        → rasm (data: base64 JPEG; null — asl rasm)
// POST { initData, action:"product", id|null, fields, data } → yangi mahsulot (id yo'q) yoki tahrirlash
// POST { initData, action:"remove", id }                   → mahsulotni o'chirish
const { checkInitData, ADMIN } = require("./_tg");
const { loadState, saveState, uploadPhoto } = require("./_store");

const ID_RE = /^[a-z0-9-]{1,40}$/i;
const clip = (s, n = 60) => String(s || "").replace(/[\n\r]+/g, " ").trim().slice(0, n);
const out = (st) => ({ ok: true, prices: st.prices, images: st.images, items: st.items, removed: st.removed });

function jpeg(data) {
  if (typeof data !== "string" || data.length > 4_000_000) { const e = new Error("size"); e.code = 413; throw e; }
  const buf = Buffer.from(data, "base64");
  if (buf.length < 1000 || buf[0] !== 0xff || buf[1] !== 0xd8) { const e = new Error("jpeg"); e.code = 400; throw e; }
  return buf;
}

module.exports = async (req, res) => {
  if (req.method === "GET") {
    const st = await loadState().catch((e) => { console.error(e); return { prices: {}, images: {}, items: {}, removed: [] }; });
    res.setHeader("Cache-Control", "s-maxage=10, stale-while-revalidate=50");
    return res.status(200).json(out(st));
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
      return res.status(200).json(out(st));
    }

    if (action === "image") {
      const { id, name, data } = req.body;
      if (!ID_RE.test(id || "")) return res.status(400).json({ ok: false, error: "id" });
      if (name) st.names[id] = clip(name);
      if (data === null) {
        delete st.images[id];
        await saveState(st, `↺ ${st.names[id] || id}: asl rasm qaytarildi`);
      } else {
        st.images[id] = await uploadPhoto(jpeg(data), `📷 ${st.names[id] || id} — yangi rasm`);
        await saveState(st, `📷 ${st.names[id] || id}: rasm yangilandi`);
      }
      return res.status(200).json(out(st));
    }

    if (action === "product") {
      const { id: rawId, fields = {}, data } = req.body;
      const isNew = !rawId;
      const id = isNew ? "p" + Date.now().toString(36) : rawId;
      if (!ID_RE.test(id)) return res.status(400).json({ ok: false, error: "id" });

      const f = {
        name: clip(fields.name, 80),
        subtitle: clip(fields.subtitle, 80),
        description: String(fields.description || "").trim().slice(0, 1000),
        category: /^[a-z0-9-]{1,30}$/i.test(fields.category || "") ? fields.category : "",
        hit: !!fields.hit,
      };
      if (Array.isArray(fields.optValues)) {
        f.optName = clip(fields.optName, 30) || "Variant";
        f.optValues = fields.optValues.map((v) => clip(v, 30)).filter(Boolean).slice(0, 12);
      }
      if (f.name.length < 2) return res.status(400).json({ ok: false, error: "name" });

      if (isNew) {
        const price = Math.round(+fields.price);
        if (!(price > 0 && price < 1e9)) return res.status(400).json({ ok: false, error: "price" });
        if (!data) return res.status(400).json({ ok: false, error: "photo" });
        if (!f.category) return res.status(400).json({ ok: false, error: "category" });
        st.prices[id] = [price];
        f.created = Date.now();
      }
      if (data) st.images[id] = await uploadPhoto(jpeg(data), `📷 ${f.name}`);

      st.items[id] = Object.assign({}, st.items[id] || {}, f);
      st.names[id] = f.name;
      st.removed = (st.removed || []).filter((x) => x !== id);
      await saveState(st, isNew ? `➕ Yangi mahsulot: ${f.name}` : `✏️ ${f.name} tahrirlandi`);
      return res.status(200).json(Object.assign(out(st), { id }));
    }

    if (action === "remove") {
      const { id } = req.body;
      if (!ID_RE.test(id || "")) return res.status(400).json({ ok: false, error: "id" });
      const name = st.names[id] || (st.items[id] && st.items[id].name) || id;
      if (st.items[id] && st.items[id].created) {
        // admin qo'shgan mahsulot — butunlay o'chadi
        delete st.items[id]; delete st.prices[id]; delete st.images[id]; delete st.names[id];
      } else if (!(st.removed || []).includes(id)) {
        st.removed = [...(st.removed || []), id];
      }
      await saveState(st, `🗑 ${name} o'chirildi`);
      return res.status(200).json(out(st));
    }

    return res.status(400).json({ ok: false, error: "action" });
  } catch (e) {
    console.error(e);
    if (e.code) return res.status(e.code).json({ ok: false, error: e.message });
    return res.status(502).json({ ok: false, error: "telegram" });
  }
};
