// Katalog: narxlar, rasmlar, yangi/tahrirlangan/o'chirilgan mahsulotlar.
// Hammasi Ifora opaning bot chatidagi PIN qilingan "ifora-catalog.json" hujjatida saqlanadi.
// GET  /api/prices                                         → { prices, images, items, removed }
// POST { initData, action:"check" }                        → { admin }
// POST { initData, action:"save", prices, names }          → narxlarni saqlash
// POST { initData, action:"image", id, name, data }        → rasm (data: base64 JPEG; null — asl rasm)
// POST { initData, action:"product", id|null, fields, data } → yangi mahsulot (id yo'q) yoki tahrirlash
// POST { initData, action:"remove", id }                   → mahsulotni o'chirish
const { checkInitData, ADMIN } = require("./_tg");
const { loadState, saveState, saveQuiet, uploadPhoto, trackUser } = require("./_store");

const STATUS = { new: "🆕 Yangi", confirmed: "✅ Tasdiqlandi", delivered: "🚚 Yetkazildi", cancelled: "❌ Bekor" };

const ID_RE = /^[a-z0-9-]{1,40}$/i;
const clip = (s, n = 60) => String(s || "").replace(/[\n\r]+/g, " ").trim().slice(0, n);
const out = (st) => ({
  ok: true, prices: st.prices, images: st.images, items: st.items, removed: st.removed,
  banners: st.banners, sales: st.sales, settings: st.settings,
});

// Bannerlar hali saqlanmagan bo'lsa — products.js dagi boshlang'ich bannerlardan nusxa
function seedBanners(seed) {
  return (Array.isArray(seed) ? seed : []).slice(0, 10).map((b, i) => ({
    id: "s" + i,
    title: clip(b.title, 60), text: clip(b.text, 90),
    src: /^images\/[\w.-]{1,80}$/.test(b.image || "") ? b.image : "",
    product: ID_RE.test(b.product || "") ? b.product : "",
    category: ID_RE.test(b.category || "") ? b.category : "",
  })).filter((b) => b.title && b.src);
}
function setLink(b, link) {
  const m = String(link || "").match(/^(cat|prod):([a-z0-9-]{1,40})$/i);
  b.product = m && m[1] === "prod" ? m[2] : "";
  b.category = m && m[1] === "cat" ? m[2] : "";
}

function jpeg(data) {
  if (typeof data !== "string" || data.length > 4_000_000) { const e = new Error("size"); e.code = 413; throw e; }
  const buf = Buffer.from(data, "base64");
  if (buf.length < 1000 || buf[0] !== 0xff || buf[1] !== 0xd8) { const e = new Error("jpeg"); e.code = 400; throw e; }
  return buf;
}

module.exports = async (req, res) => {
  if (req.method === "GET") {
    const st = await loadState().catch((e) => { console.error(e); return { prices: {}, images: {}, items: {}, removed: [], banners: null, sales: {}, settings: {} }; });
    res.setHeader("Cache-Control", "s-maxage=10, stale-while-revalidate=50");
    return res.status(200).json(out(st));
  }
  if (req.method !== "POST") return res.status(405).json({ ok: false });

  const { initData, action } = req.body || {};
  const auth = checkInitData(initData);
  const isAdmin = !!(auth && auth.user && ADMIN() && String(auth.user.id) === ADMIN());
  if (action === "check") {
    // Do'kon ochildi — foydalanuvchini qayd etamiz (yangi bo'lsa yoki 12 soatdan keyin)
    if (auth && auth.user) { try { await trackUser(auth.user, "app"); } catch (e) { console.error("track", e); } }
    return res.status(200).json({ ok: true, admin: isAdmin });
  }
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

    if (action === "banner") {
      const { id: rawId, fields = {}, data, seed } = req.body;
      if (!Array.isArray(st.banners)) st.banners = seedBanners(seed);
      const isNew = !rawId;
      const b = isNew ? { id: "b" + Date.now().toString(36) } : st.banners.find((x) => x.id === rawId);
      if (!b) return res.status(404).json({ ok: false, error: "id" });
      b.title = clip(fields.title, 60);
      b.text = clip(fields.text, 90);
      setLink(b, fields.link);
      if (!b.title) return res.status(400).json({ ok: false, error: "title" });
      if (data) { b.img = await uploadPhoto(jpeg(data), `🖼 Banner: ${b.title}`); delete b.src; }
      if (isNew && !b.img) return res.status(400).json({ ok: false, error: "photo" });
      if (isNew) st.banners.unshift(b);
      await saveState(st, isNew ? `🖼 Yangi banner: ${b.title}` : `🖼 Banner tahrirlandi: ${b.title}`);
      return res.status(200).json(out(st));
    }

    if (action === "bannerRemove") {
      const { id, seed } = req.body;
      if (!Array.isArray(st.banners)) st.banners = seedBanners(seed);
      const b = st.banners.find((x) => x.id === id);
      if (!b) return res.status(404).json({ ok: false, error: "id" });
      st.banners = st.banners.filter((x) => x !== b);
      await saveState(st, `🗑 Banner o'chirildi: ${b.title}`);
      return res.status(200).json(out(st));
    }

    // Xizmat: bannerlarni products.js dagi boshlang'ich holatga qaytarish, sinov sotuvlarini tozalash
    if (action === "maintenance") {
      if (req.body.resetBanners) st.banners = null;
      (Array.isArray(req.body.salesRemove) ? req.body.salesRemove : []).forEach((id) => { delete st.sales[id]; });
      (Array.isArray(req.body.usersRemove) ? req.body.usersRemove : []).forEach((id) => { delete st.users[String(id)]; });
      if (Array.isArray(req.body.ordersRemove)) st.orders = (st.orders || []).filter((o) => !req.body.ordersRemove.includes(o.no));
      if (req.body.salesSub && typeof req.body.salesSub === "object") {
        for (const [id, n] of Object.entries(req.body.salesSub)) {
          if (st.sales[id]) { st.sales[id] = Math.max(0, st.sales[id] - Math.round(+n || 0)); if (!st.sales[id]) delete st.sales[id]; }
        }
      }
      await saveState(st, "🛠 Xizmat: tiklash");
      return res.status(200).json(out(st));
    }

    if (action === "settings") {
      const s = Object.assign({}, st.settings), notes = [];
      if ("autoBanners" in req.body) { s.autoBanners = !!req.body.autoBanners; notes.push(`avtomatik bannerlar ${s.autoBanners ? "yoqildi" : "o'chirildi"}`); }
      if ("notifyUsers" in req.body) { s.notifyUsers = !!req.body.notifyUsers; notes.push(`yangi foydalanuvchi xabari ${s.notifyUsers ? "yoqildi" : "o'chirildi"}`); }
      st.settings = s;
      await saveState(st, "⚙️ " + (notes.join(", ") || "Sozlamalar"));
      return res.status(200).json(out(st));
    }

    // Buyurtmalar — faqat admin uchun
    if (action === "orders") {
      return res.status(200).json({ ok: true, orders: (st.orders || []).slice(0, 500) });
    }
    if (action === "orderStatus") {
      const { key, status } = req.body;
      if (!STATUS[status]) return res.status(400).json({ ok: false, error: "status" });
      const o = (st.orders || []).find((x) => x.key === key);
      if (!o) return res.status(404).json({ ok: false, error: "key" });
      o.status = status; o.st = Date.now();
      await saveQuiet(st, `🧾 № ${o.no}: ${STATUS[status]}`);
      return res.status(200).json({ ok: true, order: o });
    }

    // Foydalanuvchilar ro'yxati — faqat admin uchun (ochiq GET'da hech qachon chiqmaydi)
    if (action === "users") {
      return res.status(200).json({ ok: true, users: st.users || {}, settings: st.settings || {} });
    }

    return res.status(400).json({ ok: false, error: "action" });
  } catch (e) {
    console.error(e);
    if (e.code) return res.status(e.code).json({ ok: false, error: e.message });
    return res.status(502).json({ ok: false, error: "telegram" });
  }
};
