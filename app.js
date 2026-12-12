(() => {
  // =================== helpers ===================
  const tg = window.Telegram && window.Telegram.WebApp;
  const inTG = !!(tg && tg.initData);
  const v61 = !!(inTG && tg.isVersionAtLeast && tg.isVersionAtLeast("6.1"));
  const $ = (s) => document.querySelector(s);
  const view = $("#view");
  const fmt = (n) => n.toLocaleString("ru-RU").replace(/ /g, " ") + " " + CONFIG.currency;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const BASE = JSON.parse(JSON.stringify(PRODUCTS)); // products.js dagi asl ro'yxat
  const byId = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));
  const ORIG_IMG = Object.fromEntries(PRODUCTS.map((p) => [p.id, p.image]));
  const catName = (id) => (CATEGORIES.find((c) => c.id === id) || {}).name || "";
  const haptic = (t = "light") => { if (v61) try { tg.HapticFeedback.impactOccurred(t); } catch (e) {} };
  const notify = (t) => { if (v61) try { tg.HapticFeedback.notificationOccurred(t); } catch (e) {} };
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  const ICON = {
    cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 7h12l-1 13H7L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  };

  // =================== Telegram ===================
  if (tg) {
    tg.ready();
    tg.expand();
    const applyTheme = () => {
      document.documentElement.classList.toggle("dark", tg.colorScheme === "dark");
      if (v61) try { tg.setHeaderColor(tg.colorScheme === "dark" ? "#1b1918" : "#ffffff"); } catch (e) {}
    };
    applyTheme();
    tg.onEvent && tg.onEvent("themeChanged", applyTheme);
    if (v61) tg.BackButton.onClick(() => back());
  }
  if (v61) document.body.classList.add("tg");

  // =================== state ===================
  let cart = store.get("ifora_cart", []); // {key,id,opts,qty} — katalog yuklangach tekshiriladi
  const syncCart = () => { cart = cart.filter((l) => byId[l.id]); };
  let orders = store.get("ifora_orders", []);
  const form = Object.assign({ name: "", phone: "", addr: "", comment: "", delivery: CONFIG.delivery[0].id }, store.get("ifora_form", {}));
  if (inTG && !form.name && tg.initDataUnsafe.user) {
    const u = tg.initDataUnsafe.user;
    form.name = [u.first_name, u.last_name].filter(Boolean).join(" ");
  }
  const ui = { cat: "all", sort: "pop", q: "", sel: null, added: false, lastOrder: null, banners: [] };
  let CATALOG = {}; // serverdan: prices, images, items, removed, banners, sales, settings

  const saveCart = () => store.set("ifora_cart", cart);
  const count = () => cart.reduce((s, l) => s + l.qty, 0);
  // Variant narxi: option'da prices: [...] bo'lsa, tanlangan qiymat narxi olinadi
  const priceOf = (p, opts) => {
    for (const o of p.options) {
      if (o.prices && opts && opts[o.name] != null) {
        const i = o.values.indexOf(opts[o.name]);
        if (i >= 0 && o.prices[i] != null) return o.prices[i];
      }
    }
    return p.price;
  };
  const minPrice = (p) => Math.min(p.price, ...p.options.flatMap((o) => o.prices || []));
  const hasVariants = (p) => p.options.some((o) => o.prices);
  const subtotal = () => cart.reduce((s, l) => s + priceOf(byId[l.id], l.opts) * l.qty, 0);
  const keyOf = (id, opts) => id + "|" + JSON.stringify(opts || {});
  const lineQty = (key) => (cart.find((l) => l.key === key) || {}).qty || 0;
  const qtyOf = (id) => cart.filter((l) => l.id === id).reduce((s, l) => s + l.qty, 0);
  const deliveryObj = () => CONFIG.delivery.find((d) => d.id === form.delivery) || CONFIG.delivery[0];
  const optText = (opts) => Object.entries(opts || {}).map(([k, v]) => `${k}: ${v}`).join(", ");

  function changeQty(key, delta, id, opts) {
    let l = cart.find((x) => x.key === key);
    if (!l && delta > 0) { l = { key, id, opts: opts || {}, qty: 0 }; cart.push(l); }
    if (!l) return;
    l.qty = Math.min(99, l.qty + delta);
    if (delta > 0) ui.bump = true;
    if (l.qty <= 0) cart = cart.filter((x) => x !== l);
    saveCart();
  }

  // =================== routing ===================
  let route = { name: "home" };
  let stack = [];
  function go(name, params = {}, push = true) {
    if (push) stack.push(route);
    route = Object.assign({ name }, params);
    if (name === "product") {
      const p = byId[params.id];
      ui.sel = { id: p.id, qty: 1, opts: Object.fromEntries(p.options.map((o) => [o.name, o.values[0]])) };
      ui.added = false;
    }
    draw();
    window.scrollTo(0, route.scroll || 0);
  }
  function back() {
    const prev = stack.pop();
    if (prev) { route = prev; draw(); window.scrollTo(0, prev.scroll || 0); }
  }
  function tab(name) {
    stack = [];
    route = { name };
    draw(); window.scrollTo(0, 0);
  }
  function refresh() { const y = window.scrollY; draw(); window.scrollTo(0, y); }

  // =================== components ===================
  function priceHTML(p, opts) {
    if (!opts && hasVariants(p)) return `<div class="price">${fmt(minPrice(p))}<small class="unit">dan</small></div>`;
    return `<div class="price">${fmt(opts ? priceOf(p, opts) : p.price)}${p.unit ? `<small class="unit"> / ${esc(p.unit)}</small>` : ""}${p.oldPrice ? `<s>${fmt(p.oldPrice)}</s>` : ""}</div>`;
  }
  function tagHTML(p) {
    if (p.oldPrice) return `<span class="tag sale">−${Math.round((1 - p.price / p.oldPrice) * 100)}%</span>`;
    return p.tag ? `<span class="tag">${esc(p.tag)}</span>` : "";
  }
  function card(p) {
    let action;
    if (p.options.length) {
      const q = qtyOf(p.id);
      action = `<button class="buy ${q ? "in" : ""}" data-open="${p.id}">${q ? `Savatda · ${q} ta` : "Tanlash"}</button>`;
    } else {
      const key = keyOf(p.id), q = lineQty(key);
      action = q
        ? `<div class="step"><button data-dec="${esc(key)}" aria-label="Kamaytirish">−</button><span>${q} ta</span><button data-inc="${esc(key)}" data-pid="${p.id}" aria-label="Ko'paytirish">+</button></div>`
        : `<button class="buy" data-inc="${esc(key)}" data-pid="${p.id}">Savatga</button>`;
    }
    return `<div class="card">
      <button class="ph" data-open="${p.id}">${tagHTML(p)}<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy"></button>
      <button class="nm" data-open="${p.id}"><span class="t">${esc(p.name)}</span><span class="s">${esc(p.subtitle)}</span></button>
      ${priceHTML(p)}${action}</div>`;
  }
  function listFor(cat, sort, q) {
    let list = PRODUCTS.filter((p) => cat === "all" || p.category === cat);
    if (q) {
      const s = q.toLowerCase();
      list = PRODUCTS.filter((p) => [p.name, p.subtitle, p.description, catName(p.category)].join(" ").toLowerCase().includes(s));
    }
    if (sort === "cheap") list = [...list].sort((a, b) => minPrice(a) - minPrice(b));
    if (sort === "exp") list = [...list].sort((a, b) => minPrice(b) - minPrice(a));
    return list;
  }
  const backBtn = () => `<button class="back" data-back aria-label="Orqaga">←</button>`;

  // =================== screens ===================
  const screens = {};

  // Sotuvlar bo'yicha: eng ko'p sotilganlar (serverdagi hisob)
  const salesOf = (id) => ((CATALOG.sales || {})[id] || 0);
  const topSellers = () => PRODUCTS.filter((p) => salesOf(p.id) > 0).sort((a, b) => salesOf(b.id) - salesOf(a.id));
  const priceShort = (p) => (hasVariants(p) ? fmt(minPrice(p)) + "dan" : fmt(p.price));

  // Bannerlar: avtomatik (eng ko'p sotilgan, yangi) + Ifora opa qo'shganlari
  function manualBanners() {
    const src = Array.isArray(CATALOG.banners) ? CATALOG.banners : BANNERS.map((b, i) => Object.assign({ id: "s" + i, src: b.image }, b));
    return src.map((b) => Object.assign({}, b, { image: b.img ? imgUrl(b.img) : b.src }))
      .filter((b) => b.image && (!b.product || byId[b.product]));
  }
  function bannerList() {
    const manual = manualBanners();
    if ((CATALOG.settings || {}).autoBanners === false) return manual;
    const top = topSellers().slice(0, 2).map((p, i) => ({
      auto: true, badge: i === 0 ? "🔥 Eng ko'p sotilgan" : "🔥 Xit", title: p.name,
      text: `${p.subtitle ? p.subtitle + " · " : ""}${priceShort(p)}`, image: p.image, product: p.id,
    }));
    const fresh = PRODUCTS.filter((p) => p.isNew && !top.some((t) => t.product === p.id)).slice(0, 1).map((p) => ({
      auto: true, badge: "✨ Yangi", title: p.name, text: `${p.subtitle ? p.subtitle + " · " : ""}${priceShort(p)}`, image: p.image, product: p.id,
    }));
    return [...top.slice(0, 1), ...fresh, ...manual, ...top.slice(1)].slice(0, 7);
  }

  screens.home = () => {
    const tops = topSellers();
    const hits = [...tops, ...PRODUCTS.filter((p) => p.hit && !tops.includes(p))].slice(0, 8);
    ui.banners = bannerList();
    const cats = CATEGORIES.filter((c) => c.id !== "all" && PRODUCTS.some((p) => p.category === c.id));
    return `
    <header class="hdr">
      <div class="hdr-row">
        <div class="logo">IFORA<small>HANDMADE CANDLES</small></div>
        ${ui.admin ? `<button class="pill" data-go="prices">✏️ Tahrirlash</button>` : ""}
      </div>
      <div class="search">${ICON.search}<input id="q" type="search" placeholder="Sham, sovg'a, rang..." value="${esc(ui.q)}" autocomplete="off"><button class="clr" id="qClr" ${ui.q ? "" : "hidden"} aria-label="Tozalash">✕</button></div>
    </header>

    <div id="homeMain" ${ui.q ? "hidden" : ""}>
      ${ui.banners.length ? `<div class="banners" id="banners">${ui.banners.map((b, i) => `
        <button class="bn" data-banner="${i}"><img src="${esc(b.image)}" alt="">${b.badge ? `<span class="bn-badge">${esc(b.badge)}</span>` : ""}<div><h2>${esc(b.title)}</h2>${b.text ? `<p>${esc(b.text)}</p>` : ""}<span class="go">Ko'rish →</span></div></button>`).join("")}
      </div>
      <div class="dots" id="dots">${ui.banners.length > 1 ? ui.banners.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("") : ""}</div>` : ""}

      <div class="tiles">${cats.map((c) => `
        <button class="tile" data-tile="${c.id}"><div class="c"><img src="${esc(c.image || PRODUCTS.find((p) => p.category === c.id).image)}" alt=""></div>${esc(c.name)}</button>`).join("")}
      </div>

      <div class="usp">
        <div><b>✦</b>Rang va hid tanlovi</div>
        <div><b>❦</b>Qo'lda yasalgan</div>
        <div><b>♡</b>Sovg'aga tayyor</div>
      </div>

      ${hits.length ? `<section class="sec">
        <div class="sec-h"><h3>Xitlar</h3><button class="more" data-tile="all">Hammasi</button></div>
        <div class="rail">${hits.map(card).join("")}</div>
      </section>` : ""}

      <section class="sec" id="catalog">
        <div class="sec-h"><h3>Katalog</h3></div>
        <div class="toolbar">
          <div class="chips">${CATEGORIES.filter((c) => c.id === "all" || cats.includes(c)).map((c) =>
            `<button class="chip ${c.id === ui.cat ? "on" : ""}" data-cat="${c.id}">${esc(c.name)}</button>`).join("")}</div>
          <select class="sort" id="sort" aria-label="Saralash">
            <option value="pop" ${ui.sort === "pop" ? "selected" : ""}>Ommabop</option>
            <option value="cheap" ${ui.sort === "cheap" ? "selected" : ""}>Arzonroq</option>
            <option value="exp" ${ui.sort === "exp" ? "selected" : ""}>Qimmatroq</option>
          </select>
        </div>
        <div class="grid">${listFor(ui.cat, ui.sort).map(card).join("")}</div>
      </section>

      <div class="about">
        <h3>IFORA haqida</h3>
        <p>Shamlarimizni qo'lda, kichik partiyalarda yasaymiz. Toshkent va Olmaliq bo'ylab yetkazamiz, boshqa viloyatlarga Uzpost orqali jo'natamiz.</p>
        <div class="links">
          <button class="pill" data-link="${esc(CONFIG.instagram)}">Instagram</button>
          <button class="pill" data-chat>Telegramda yozish</button>
        </div>
      </div>
      <div class="copy">© ${new Date().getFullYear()} IFORA Handmade Candles</div>
    </div>

    <div id="searchRes" ${ui.q ? "" : "hidden"}>${searchHTML()}</div>`;
  };
  function searchHTML() {
    if (!ui.q) return "";
    const list = listFor("all", "pop", ui.q);
    return `<div class="sec-h" style="padding-top:8px"><h3 style="font-size:22px">Natijalar: ${list.length}</h3></div>
      <div class="grid">${list.length ? list.map(card).join("") : `<div class="empty-s">Hech narsa topilmadi.<br>Boshqa so'z bilan qidirib ko'ring.</div>`}</div>`;
  }

  screens.product = () => {
    const p = byId[route.id], s = ui.sel;
    const related = PRODUCTS.filter((x) => x.id !== p.id && x.category === p.category)
      .concat(PRODUCTS.filter((x) => x.id !== p.id && x.category !== p.category)).slice(0, 6);
    return `
    <div class="pp-img"><img src="${esc(p.image)}" alt="${esc(p.name)}">${tagHTML(p)}<button class="float-back" data-back aria-label="Orqaga">←</button></div>
    <div class="pp">
      <div class="cat">${esc(catName(p.category))}</div>
      <h1>${esc(p.name)}</h1>
      ${priceHTML(p, s.opts)}
      <div class="sub">${esc(p.subtitle)}</div>
      ${p.options.map((o) => `<div class="opt"><h4>${esc(o.name)}</h4><div class="chips">${o.values.map((v) =>
        `<button class="chip ${s.opts[o.name] === v ? "on" : ""}" data-opt="${esc(o.name)}" data-val="${esc(v)}">${esc(v)}</button>`).join("")}</div></div>`).join("")}
      <p class="desc">${esc(p.description)}</p>
      <div class="facts">
        <div><span class="i">✋</span><span>Qo'lda yasalgan<small>Har biri alohida, kichik partiyada</small></span></div>
        <div><span class="i">🎁</span><span>Sovg'aga tayyor qadoq<small>Quti, lenta va vizitka bilan</small></span></div>
        <div><span class="i">🚚</span><span>Yetkazib berish<small>Toshkent, Olmaliq — kuryer; viloyatlarga — Uzpost</small></span></div>
      </div>
    </div>
    ${related.length ? `<section class="sec"><div class="sec-h"><h3>Sizga yoqishi mumkin</h3></div><div class="rail">${related.map(card).join("")}</div></section>` : ""}`;
  };

  screens.cart = () => {
    if (!cart.length) return `<div class="page-h"><h2>Savat</h2></div>
      <div class="empty"><div class="ico">♡</div><div class="big">Savat hozircha bo'sh</div>Vitrinadan yoqqan shamni tanlang.<button class="main-btn center" data-tab="home">Do'konga o'tish</button></div>`;
    return `<div class="page-h"><h2>Savat</h2><span class="cnt">${count()} ta</span></div>
      ${cart.map((l) => {
        const p = byId[l.id];
        return `<div class="line"><img src="${esc(p.image)}" alt="" data-open="${p.id}">
          <div class="info"><h3>${esc(p.name)}</h3><div class="o">${esc(optText(l.opts) || p.subtitle)}</div>
          <div class="bottom"><div class="qty"><button data-dec="${esc(l.key)}" aria-label="Kamaytirish">−</button><span>${l.qty}</span><button data-inc="${esc(l.key)}" data-pid="${p.id}" aria-label="Ko'paytirish">+</button></div>
          <div class="price">${fmt(priceOf(p, l.opts) * l.qty)}</div></div></div></div>`;
      }).join("")}
      <div class="sum">
        <div><span class="m">Mahsulotlar (${count()} ta)</span><span>${fmt(subtotal())}</span></div>
        <div><span class="m">Yetkazib berish</span><span>keyingi qadamda</span></div>
        <div class="total"><span>Jami</span><span>${fmt(subtotal())}</span></div>
      </div>`;
  };

  screens.checkout = () => {
    const d = deliveryObj();
    return `<div class="page-h">${backBtn()}<h2>Rasmiylashtirish</h2></div>
    <div class="mini">${cart.map((l) => `<img src="${esc(byId[l.id].image)}" alt="">`).join("")}</div>
    <form id="form" novalidate>
      <div class="f" id="f-name"><label for="name">Ismingiz</label><input id="name" autocomplete="name" placeholder="Masalan, Dilnoza" value="${esc(form.name)}"><div class="msg">Ismingizni yozing</div></div>
      <div class="f" id="f-phone"><label for="phone">Telefon</label><input id="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+998 90 123 45 67" value="${esc(form.phone)}"><div class="msg">Telefon raqamini to'liq yozing</div></div>
      <div class="f"><label>Yetkazib berish</label><div class="radios">${CONFIG.delivery.map((x) => `
        <button type="button" class="radio ${x.id === form.delivery ? "on" : ""}" data-dl="${x.id}"><span class="dot"></span><span><b>${esc(x.name)}</b><small>${esc(x.note)}${x.price ? " · " + fmt(x.price) : ""}</small></span></button>`).join("")}</div></div>
      <div class="f" id="f-addr" ${form.delivery === "pickup" ? "hidden" : ""}><label for="addr">Manzil</label><textarea id="addr" rows="2" placeholder="Shahar, ko'cha, uy, mo'ljal">${esc(form.addr)}</textarea><div class="msg">Manzilni yozing</div></div>
      <div class="f"><label for="comment">Izoh (ixtiyoriy)</label><textarea id="comment" rows="2" placeholder="Sovg'a uchun, otkritkaga yozuv, qulay vaqt...">${esc(form.comment)}</textarea></div>
    </form>
    <div class="sum">
      <div><span class="m">Mahsulotlar (${count()} ta)</span><span>${fmt(subtotal())}</span></div>
      <div><span class="m">Yetkazib berish</span><span>${d.price ? fmt(d.price) : "kelishiladi"}</span></div>
      <div class="total"><span>Jami</span><span>${fmt(subtotal() + d.price)}</span></div>
    </div>`;
  };

  screens.done = () => {
    const o = ui.lastOrder;
    if (o.sent) return `<div class="done">
      <div class="ico">✓</div>
      <h2>Buyurtma qabul qilindi!</h2>
      <div class="no">№ ${esc(o.no)}</div>
      <div class="steps">
        <div><b>1</b><span>Buyurtmangiz Iforaga yuborildi.</span></div>
        <div><b>2</b><span>Bot chatida tasdiq xabari keladi.</span></div>
        <div><b>3</b><span>Ifora narx va yetkazib berishni tasdiqlash uchun siz bilan bog'lanadi.</span></div>
      </div>
      <button class="main-btn center" data-tab="home">Do'konga qaytish</button>
      <button class="ghost" data-tab="orders">Buyurtmalarim</button>
    </div>`;
    return `<div class="done">
      <div class="ico">✓</div>
      <h2>Buyurtma tayyor!</h2>
      <div class="no">№ ${esc(o.no)}</div>
      <div class="steps">
        <div><b>1</b><span>IFORA bilan Telegram chat ochildi — buyurtma matni yozib qo'yilgan.</span></div>
        <div><b>2</b><span><strong>“Yuborish”</strong> tugmasini bosing.</span></div>
        <div><b>3</b><span>Ifora narx va yetkazib berishni tasdiqlab, sizga javob yozadi.</span></div>
      </div>
      <button class="main-btn center" data-resend="${esc(o.no)}">Chatni qayta ochish</button>
      <button class="ghost" data-copy="${esc(o.no)}">Buyurtma matnini nusxalash</button>
      <button class="ghost" data-tab="home">Do'konga qaytish</button>
    </div>`;
  };

  // Narxlarni tahrirlash (faqat admin ko'radi)
  const priceRows = (p) => {
    const vo = p.options.find((o) => o.prices);
    return vo ? vo.values.map((v, i) => [v, vo.prices[i] || p.price, i]) : [[p.unit ? "1 " + p.unit : "Narxi", p.price, 0]];
  };
  screens.prices = () => `<div class="page-h">${backBtn()}<h2>Mahsulotlar</h2></div>
    <div class="adm-actions">
      <button class="add-new alt" data-aorders>🧾 Buyurtmalar</button><button class="add-new alt" data-users>👥 Foydalanuvchilar</button>
      <button class="add-new" data-edit="new">➕ Yangi mahsulot</button><button class="add-new alt" data-go="banners">🖼 Bannerlar</button></div>
    <p class="hint">📷 Rasmga bosing — rasm almashadi. ✏️ — nom, tavsif, turkum, o'chirish.<br>💰 Narxni yozib, pastdagi «Saqlash»ni bosing. Mijozlar ~1 daqiqada yangilanishni ko'radi.</p>
    ${PRODUCTS.map((p) => `<div class="pe" id="pe-${p.id}">
      <button class="pe-ph" data-photo="${p.id}" aria-label="Rasmni almashtirish"><img src="${esc(p.image)}" alt=""><span>📷</span></button>
      <div class="info"><div class="pe-h"><h3>${esc(p.name)}</h3><button class="pe-edit" data-edit="${p.id}" aria-label="Tahrirlash">✏️</button></div>
      ${p.image !== ORIG_IMG[p.id] ? `<button class="mini-link" data-photoreset="${p.id}">↺ Asl rasmga qaytarish</button>` : ""}
      ${priceRows(p).map(([label, val, i]) => `<label class="pr-row"><span>${esc(label)}</span>
        <input inputmode="numeric" autocomplete="off" data-ppid="${p.id}" data-pi="${i}" value="${val}"><em>so'm</em></label>`).join("")}
      </div></div>`).join("")}
    <div style="height:12px"></div>`;

  async function savePrices() {
    const map = {}, names = {};
    let bad = false;
    document.querySelectorAll("[data-ppid]").forEach((inp) => {
      const n = parseInt(inp.value.replace(/\D/g, ""), 10);
      inp.classList.toggle("bad", !(n > 0));
      if (!(n > 0)) bad = true;
      (map[inp.dataset.ppid] = map[inp.dataset.ppid] || [])[+inp.dataset.pi] = n;
      names[inp.dataset.ppid] = byId[inp.dataset.ppid].name;
    });
    if (bad) { notify("error"); return toast("Narxni to'g'ri yozing"); }
    const btn = document.querySelector("[data-saveprices]");
    if (btn) { btn.disabled = true; btn.textContent = "Saqlanmoqda..."; }
    try {
      const r = await fetch(API + "prices", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ initData: tg.initData, action: "save", prices: map, names }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || r.status);
      applyCatalog(j);
      notify("success"); toast("Narxlar saqlandi ✓");
      back();
    } catch (e) {
      notify("error"); toast("Saqlab bo'lmadi, qayta urinib ko'ring");
      drawChrome();
    }
  }

  // Mahsulot qo'shish / tahrirlash formasi (faqat admin)
  function openEditor(id) {
    const p = id === "new" ? null : byId[id];
    const plainOpt = p && p.options.find((o) => !o.prices);
    ui.draft = {
      id: p ? p.id : null,
      name: p ? p.name : "", subtitle: p ? p.subtitle || "" : "", description: p ? p.description || "" : "",
      category: p ? p.category : (CATEGORIES.find((c) => c.id !== "all") || {}).id,
      price: p ? String(p.price) : "", hit: p ? !!p.hit : false,
      optName: plainOpt ? plainOpt.name : "Rang", optValues: plainOpt ? plainOpt.values.join(", ") : "",
      pricedVariants: !!(p && p.options.some((o) => o.prices)),
      preview: p ? p.image : "", photoData: null,
    };
    go("pedit");
  }
  screens.pedit = () => {
    const d = ui.draft, isNew = !d.id;
    return `<div class="page-h">${backBtn()}<h2>${isNew ? "Yangi mahsulot" : "Tahrirlash"}</h2></div>
    <form class="pform" onsubmit="return false">
      <button type="button" class="pf-photo ${d.preview ? "" : "empty"}" data-dphoto>
        ${d.preview ? `<img src="${esc(d.preview)}" alt="">` : ""}<span>📷 ${d.preview ? "Rasmni almashtirish" : "Rasm tanlang"}</span></button>
      <div class="f" id="pf-name"><label>Nomi</label><input data-df="name" value="${esc(d.name)}" placeholder="Masalan, Lavanda sham" maxlength="80"><div class="msg">Nomini yozing</div></div>
      <div class="f"><label>Qisqa tavsif</label><input data-df="subtitle" value="${esc(d.subtitle)}" placeholder="Masalan, 1 dona, qutida" maxlength="80"></div>
      <div class="f"><label>Turkum</label><div class="chips wrap">${CATEGORIES.filter((c) => c.id !== "all").map((c) =>
        `<button type="button" class="chip ${c.id === d.category ? "on" : ""}" data-dcat="${c.id}">${esc(c.name)}</button>`).join("")}</div></div>
      ${isNew ? `<div class="f" id="pf-price"><label>Narxi (so'm)</label><input data-df="price" inputmode="numeric" value="${esc(d.price)}" placeholder="Masalan, 60000"><div class="msg">Narxni yozing</div></div>`
        : `<p class="hint" style="margin:14px 0 0">💰 Narx — oldingi ekrandagi ro'yxatda o'zgartiriladi.</p>`}
      <div class="f"><label>To'liq tavsif</label><textarea data-df="description" rows="4" maxlength="1000" placeholder="Nimadan yasalgan, o'lchami, qadoqi...">${esc(d.description)}</textarea></div>
      ${d.pricedVariants ? `<p class="hint" style="margin:14px 0 0">Bu mahsulot variantlari narxlari bilan — ro'yxatda tahrirlanadi.</p>` : `
      <div class="f"><label>Variantlar (ixtiyoriy)</label>
        <div class="pf-opt"><input data-df="optName" value="${esc(d.optName)}" placeholder="Rang" maxlength="30">
        <input data-df="optValues" value="${esc(d.optValues)}" placeholder="Oq, Pushti, Qizil" maxlength="300"></div>
        <small class="note">Vergul bilan ajrating. Bo'sh qoldirsangiz — variantsiz.</small></div>`}
      <button type="button" class="pf-toggle ${d.hit ? "on" : ""}" data-dhit><span class="sw"></span>«Xitlar» bo'limida ko'rsatish</button>
      ${isNew ? "" : `<button type="button" class="pf-del" data-ddel>🗑 Mahsulotni o'chirish</button>`}
    </form>`;
  };

  async function adminPost(body) {
    const r = await fetch(API + "prices", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(Object.assign({ initData: tg.initData }, body)),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || String(r.status));
    return j;
  }

  async function saveDraft() {
    const d = ui.draft, isNew = !d.id;
    const price = parseInt(String(d.price).replace(/\D/g, ""), 10);
    const errs = [];
    if (d.name.trim().length < 2) errs.push("name");
    if (isNew && !(price > 0)) errs.push("price");
    document.querySelectorAll(".pform .f").forEach((f) => f.classList.remove("err"));
    errs.forEach((k) => { const f = $("#pf-" + k); if (f) f.classList.add("err"); });
    if (isNew && !d.photoData) { notify("error"); return toast("Rasm tanlang"); }
    if (errs.length) { notify("error"); return toast("Maydonlarni to'ldiring"); }

    const fields = { name: d.name, subtitle: d.subtitle, description: d.description, category: d.category, hit: d.hit, price };
    if (!d.pricedVariants) {
      fields.optName = d.optName;
      fields.optValues = d.optValues.split(",").map((s) => s.trim()).filter(Boolean);
    }
    const btn = document.querySelector("[data-dsave]");
    if (btn) { btn.disabled = true; btn.textContent = "Saqlanmoqda..."; }
    try {
      const j = await adminPost({ action: "product", id: d.id, fields, data: d.photoData || undefined });
      applyCatalog(j);
      notify("success"); toast(isNew ? "Mahsulot qo'shildi ✓" : "Saqlandi ✓");
      back();
    } catch (e) {
      notify("error"); toast(e.message === "size" ? "Rasm juda katta" : "Saqlab bo'lmadi, qayta urinib ko'ring");
      drawChrome();
    }
  }

  async function removeProduct() {
    const d = ui.draft;
    const ask = (msg) => new Promise((res) => {
      if (inTG && tg.isVersionAtLeast && tg.isVersionAtLeast("6.2")) tg.showConfirm(msg, res);
      else res(window.confirm(msg));
    });
    if (!(await ask(`«${d.name}» do'kondan o'chirilsinmi?`))) return;
    try {
      const j = await adminPost({ action: "remove", id: d.id });
      applyCatalog(j); syncCart(); saveCart();
      notify("success"); toast("O'chirildi");
      back();
    } catch (e) { notify("error"); toast("O'chirib bo'lmadi"); }
  }

  // =================== buyurtmalar (admin) ===================
  const OST = { new: "🆕 Yangi", confirmed: "✅ Tasdiqlandi", delivered: "🚚 Yetkazildi", cancelled: "❌ Bekor" };

  function openAdminOrders() {
    ui.ao = null; ui.aoFilter = "all"; ui.aoOpen = null;
    go("aorders");
    adminPost({ action: "orders" })
      .then((j) => { ui.ao = j.orders || []; if (route.name === "aorders") refresh(); })
      .catch(() => { ui.ao = "error"; if (route.name === "aorders") refresh(); });
  }
  screens.aorders = () => {
    const head = `<div class="page-h">${backBtn()}<h2>Buyurtmalar</h2></div>`;
    if (ui.ao === null) return head + `<p class="hint" style="padding:30px 0;text-align:center">Yuklanmoqda...</p>`;
    if (ui.ao === "error") return head + `<p class="hint" style="padding:30px 0;text-align:center">Yuklab bo'lmadi. Orqaga qaytib, qayta oching.</p>`;
    const all = ui.ao;
    const day0 = new Date(); day0.setHours(0, 0, 0, 0);
    const mon0 = new Date(day0); mon0.setDate(1);
    const live = all.filter((o) => o.status !== "cancelled");
    const today = all.filter((o) => o.t >= day0.getTime()).length;
    const month = live.filter((o) => o.t >= mon0.getTime());
    const monthSum = month.reduce((s, o) => s + (o.total || 0), 0);
    const fresh = all.filter((o) => o.status === "new").length;
    const cnt = (s) => all.filter((o) => o.status === s).length;
    const list = ui.aoFilter === "all" ? all : all.filter((o) => o.status === ui.aoFilter);
    return head + `
    <div class="kpis"><div><b>${fresh}</b>Yangi</div><div><b>${today}</b>Bugun</div><div><b>${month.length}</b>Shu oy</div><div><b class="sm">${fmt(monthSum).replace(" " + CONFIG.currency, "")}</b>Oy savdosi</div></div>
    <div class="chips" style="padding:12px 16px 4px">${[["all", "Hammasi", all.length], ...Object.entries(OST).map(([k, v]) => [k, v, cnt(k)])]
      .map(([k, label, n]) => `<button class="chip ${ui.aoFilter === k ? "on" : ""}" data-aof="${k}">${label} · ${n}</button>`).join("")}</div>
    ${list.length ? list.map(orderCard).join("") : `<p class="hint" style="padding:24px 0;text-align:center">${all.length ? "Bu holatda buyurtma yo'q." : "Hali buyurtma yo'q. Yangi buyurtmalar shu yerda chiqadi."}</p>`}
    <p class="hint" style="margin-top:10px">Har bir buyurtma chatingizga ham keladi. Ro'yxat 12.12.2026 dan beri yuritiladi.</p>
    <div style="height:12px"></div>`;
  };
  function orderCard(o) {
    const open = ui.aoOpen === o.key;
    const items = o.items || [];
    return `<div class="ao ${open ? "open" : ""} st-${esc(o.status)}">
      <button class="ao-top" data-aoopen="${esc(o.key)}">
        <div class="r1"><b>№ ${esc(o.no)}</b><span class="pill-st">${OST[o.status] || ""}</span></div>
        <div class="r2">${esc(o.name || o.tgName || "—")} · ${dt(o.t)}</div>
        <div class="r3"><span>${items.map((i) => esc(i.name) + " × " + i.qty).join(", ") || "—"}</span><b>${fmt(o.total || 0)}</b></div>
      </button>
      ${open ? `<div class="ao-body">
        ${o.phone ? `<a class="ao-row" href="tel:${esc(o.phone.replace(/[^\d+]/g, ""))}">📞 ${esc(o.phone)}</a>` : ""}
        ${o.tgUser ? `<button class="ao-row" data-uopen="${esc(o.tgUser)}">💬 @${esc(o.tgUser)} — yozish</button>` : ""}
        <div class="ao-row">🚚 ${esc(o.delivery || "—")}</div>
        ${o.addr ? `<div class="ao-row">📍 ${esc(o.addr)}</div>` : ""}
        ${o.comment ? `<div class="ao-row">💬 ${esc(o.comment)}</div>` : ""}
        <ul class="ao-items">${items.map((i) => `<li><span>${esc(i.name)}${i.opts ? ` <small>(${esc(i.opts)})</small>` : ""} × ${i.qty}</span><b>${fmt(i.price * i.qty)}</b></li>`).join("")}</ul>
        <div class="ao-st">${Object.entries(OST).map(([k, v]) => `<button class="chip ${o.status === k ? "on" : ""}" data-aost="${k}" data-key="${esc(o.key)}">${v}</button>`).join("")}</div>
      </div>` : ""}
    </div>`;
  }
  async function setOrderStatus(key, status) {
    const o = (ui.ao || []).find((x) => x.key === key);
    if (!o || o.status === status) return;
    const prev = o.status;
    o.status = status; refresh();
    try { await adminPost({ action: "orderStatus", key, status }); notify("success"); toast(OST[status]); }
    catch (e) { o.status = prev; refresh(); notify("error"); toast("Saqlab bo'lmadi"); }
  }

  // =================== foydalanuvchilar (admin) ===================
  const SRC = { start: "🤖 /start", app: "🛍 Do'kon", order: "🧾 Buyurtma" };
  const dt = (ts) => { const d = new Date(ts); return d.toLocaleDateString("ru-RU") + " " + d.toTimeString().slice(0, 5); };

  function openUsers() {
    ui.usersData = null; ui.usersQ = "";
    go("users");
    adminPost({ action: "users" })
      .then((j) => { ui.usersData = j; if (route.name === "users") refresh(); })
      .catch(() => { ui.usersData = { error: true }; if (route.name === "users") refresh(); });
  }
  screens.users = () => {
    const D = ui.usersData;
    const head = `<div class="page-h">${backBtn()}<h2>Foydalanuvchilar</h2></div>`;
    if (!D) return head + `<p class="hint" style="padding:30px 0;text-align:center">Yuklanmoqda...</p>`;
    if (D.error) return head + `<p class="hint" style="padding:30px 0;text-align:center">Yuklab bo'lmadi. Orqaga qaytib, qayta oching.</p>`;
    const list = Object.entries(D.users || {}).map(([id, r]) => Object.assign({ id }, r)).sort((a, b) => (b.f || 0) - (a.f || 0));
    const day0 = new Date(); day0.setHours(0, 0, 0, 0);
    const today = list.filter((r) => r.f >= day0.getTime()).length;
    const week = list.filter((r) => r.f >= Date.now() - 7 * 864e5).length;
    const buyers = list.filter((r) => r.o > 0).length;
    const q = (ui.usersQ || "").toLowerCase();
    const shown = q ? list.filter((r) => ((r.n || "") + " " + (r.u || "")).toLowerCase().includes(q)) : list;
    const notify = !!(D.settings || {}).notifyUsers;
    return head + `
    <div class="kpis"><div><b>${list.length}</b>Jami</div><div><b>${today}</b>Bugun</div><div><b>${week}</b>7 kunda</div><div><b>${buyers}</b>Xaridor</div></div>
    <button class="pf-toggle ${notify ? "on" : ""}" data-unotify style="margin:12px 16px 0;width:calc(100% - 32px)"><span class="sw"></span>
      <span>Yangi foydalanuvchi haqida xabar<small class="note" style="margin:2px 0 0">Har yangi odam kirganda chatingizga xabar keladi</small></span></button>
    ${list.length > 8 ? `<div class="search" style="margin:12px 16px 0">${ICON.search}<input id="uq" type="search" placeholder="Ism yoki @username" value="${esc(ui.usersQ || "")}" autocomplete="off"></div>` : ""}
    <div id="ulist">${usersRows(shown)}</div>
    <p class="hint" style="margin-top:12px">Ro'yxatda: botga /start yozganlar, do'konni ochganlar va buyurtma berganlar${list.length ? ` (${dt(Math.min(...list.map((r) => r.f))).split(" ")[0]} dan beri)` : ""}.</p>
    <div style="height:12px"></div>`;
  };
  function usersRows(list) {
    if (!list.length) return `<p class="hint" style="padding:20px 0;text-align:center">Hali hech kim yo'q.</p>`;
    return list.map((r) => `<div class="urow">
      <div class="av">${esc((r.n || r.u || "?").trim().charAt(0).toUpperCase())}</div>
      <div class="info"><h3>${esc(r.n || "—")}${r.o ? ` <span class="ob">🧾 ${r.o}</span>` : ""}</h3>
        <small>${r.u ? `<button class="ulink" data-uopen="${esc(r.u)}">@${esc(r.u)}</button> · ` : ""}${SRC[r.src] || ""}</small>
        <small>Kirgan: ${dt(r.f)}${r.l && r.l - r.f > 3600e3 ? ` · oxirgi: ${dt(r.l)}` : ""}</small></div></div>`).join("");
  }
  async function toggleNotify() {
    const next = !((ui.usersData && ui.usersData.settings) || {}).notifyUsers;
    try {
      const j = await adminPost({ action: "settings", notifyUsers: next });
      applyCatalog(j); ui.usersData.settings = j.settings;
      notify("success"); toast(next ? "Xabarlar yoqildi" : "Xabarlar o'chirildi"); refresh();
    } catch (e) { notify("error"); toast("Saqlab bo'lmadi"); }
  }

  // =================== bannerlar (admin) ===================
  const bannerSeed = () => BANNERS.map((b) => ({ title: b.title, text: b.text, image: b.image, product: b.product || "", category: b.category || "" }));
  const linkOf = (b) => (b.product ? "prod:" + b.product : b.category ? "cat:" + b.category : "");

  screens.banners = () => {
    const auto = (CATALOG.settings || {}).autoBanners !== false;
    const tops = topSellers().slice(0, 5);
    return `<div class="page-h">${backBtn()}<h2>Bannerlar</h2></div>
    <button class="pf-toggle ${auto ? "on" : ""}" data-autob style="margin:4px 16px 0;width:calc(100% - 32px)"><span class="sw"></span>
      <span>Avtomatik bannerlar<small class="note" style="margin:2px 0 0">«🔥 Eng ko'p sotilgan» va «✨ Yangi» — sotuvga qarab o'zi almashadi</small></span></button>
    <div class="stats"><h4>📊 Eng ko'p sotilganlar</h4>${tops.length
      ? tops.map((p, i) => `<div><span>${i + 1}. ${esc(p.name)}</span><b>${salesOf(p.id)} ta</b></div>`).join("")
      : `<p>Hali sotuv yo'q. Buyurtmalar kelgani sari shu yerda chiqadi.</p>`}</div>
    <button class="add-new" data-bedit="new" style="margin-top:14px">➕ Banner qo'shish</button>
    <p class="hint">Sizning bannerlaringiz (avtomatik bannerlar bilan birga aylanadi):</p>
    ${manualBanners().map((b) => `<div class="be">
      <img src="${esc(b.image)}" alt=""><div class="info"><h3>${esc(b.title)}</h3><small>${esc(b.text || "")}</small>
      <small class="lnk">${b.product && byId[b.product] ? "→ " + esc(byId[b.product].name) : b.category ? "→ " + esc(catName(b.category)) : "→ Katalog"}</small></div>
      <button class="pe-edit" data-bedit="${esc(b.id)}" aria-label="Tahrirlash">✏️</button></div>`).join("") || `<p class="hint">Hali banner yo'q.</p>`}
    <div style="height:12px"></div>`;
  };

  function openBanner(id) {
    const b = id === "new" ? null : manualBanners().find((x) => x.id === id);
    ui.bdraft = { id: b ? b.id : null, title: b ? b.title : "", text: b ? b.text || "" : "", link: b ? linkOf(b) : "",
      preview: b ? b.image : "", photoData: null };
    go("bedit");
  }
  screens.bedit = () => {
    const d = ui.bdraft, isNew = !d.id;
    const opt = (v, label) => `<option value="${esc(v)}" ${d.link === v ? "selected" : ""}>${esc(label)}</option>`;
    return `<div class="page-h">${backBtn()}<h2>${isNew ? "Yangi banner" : "Banner"}</h2></div>
    <form class="pform" onsubmit="return false">
      <button type="button" class="pf-photo wide ${d.preview ? "" : "empty"}" data-bphoto>
        ${d.preview ? `<img src="${esc(d.preview)}" alt="">` : ""}<span>📷 ${d.preview ? "Rasmni almashtirish" : "Rasm tanlang (eni kengroq)"}</span></button>
      <div class="f" id="bf-title"><label>Sarlavha</label><input data-bf="title" value="${esc(d.title)}" maxlength="60" placeholder="Masalan, 8-mart uchun sovg'alar"><div class="msg">Sarlavha yozing</div></div>
      <div class="f"><label>Matn (ixtiyoriy)</label><input data-bf="text" value="${esc(d.text)}" maxlength="90" placeholder="Masalan, 20% chegirma, 105 000 so'mdan"></div>
      <div class="f"><label>Bosilganda ochiladi</label><select class="sel" data-bf="link">
        ${opt("", "Katalog")}
        <optgroup label="Turkum">${CATEGORIES.filter((c) => c.id !== "all").map((c) => opt("cat:" + c.id, c.name)).join("")}</optgroup>
        <optgroup label="Mahsulot">${PRODUCTS.map((p) => opt("prod:" + p.id, p.name)).join("")}</optgroup>
      </select></div>
      ${isNew ? "" : `<button type="button" class="pf-del" data-bdel>🗑 Bannerni o'chirish</button>`}
    </form>`;
  };

  async function saveBanner() {
    const d = ui.bdraft, isNew = !d.id;
    $("#bf-title").classList.toggle("err", !d.title.trim());
    if (isNew && !d.photoData) { notify("error"); return toast("Rasm tanlang"); }
    if (!d.title.trim()) { notify("error"); return toast("Sarlavha yozing"); }
    const btn = document.querySelector("[data-bsave]");
    if (btn) { btn.disabled = true; btn.textContent = "Saqlanmoqda..."; }
    try {
      const j = await adminPost({ action: "banner", id: d.id, fields: { title: d.title, text: d.text, link: d.link }, data: d.photoData || undefined, seed: bannerSeed() });
      applyCatalog(j); notify("success"); toast(isNew ? "Banner qo'shildi ✓" : "Saqlandi ✓"); back();
    } catch (e) { notify("error"); toast("Saqlab bo'lmadi, qayta urinib ko'ring"); drawChrome(); }
  }
  async function removeBanner() {
    const d = ui.bdraft;
    const ok = await new Promise((res) => {
      if (inTG && tg.isVersionAtLeast && tg.isVersionAtLeast("6.2")) tg.showConfirm(`«${d.title}» banneri o'chirilsinmi?`, res);
      else res(window.confirm(`«${d.title}» banneri o'chirilsinmi?`));
    });
    if (!ok) return;
    try { applyCatalog(await adminPost({ action: "bannerRemove", id: d.id, seed: bannerSeed() })); notify("success"); toast("O'chirildi"); back(); }
    catch (e) { notify("error"); toast("O'chirib bo'lmadi"); }
  }
  async function toggleAuto() {
    const next = (CATALOG.settings || {}).autoBanners === false;
    try { applyCatalog(await adminPost({ action: "settings", autoBanners: next })); notify("success"); toast(next ? "Avtomatik bannerlar yoqildi" : "Avtomatik bannerlar o'chirildi"); refresh(); }
    catch (e) { notify("error"); toast("Saqlab bo'lmadi"); }
  }

  screens.orders = () => {
    if (!orders.length) return `<div class="page-h"><h2>Buyurtmalar</h2></div>
      <div class="empty"><div class="ico">❦</div><div class="big">Hali buyurtma yo'q</div>Bergan buyurtmalaringiz shu yerda saqlanadi.<button class="main-btn center" data-tab="home">Do'konga o'tish</button></div>`;
    return `<div class="page-h"><h2>Buyurtmalar</h2><span class="cnt">${orders.length} ta</span></div>
      ${orders.map((o) => `<div class="order">
        <div class="top"><span class="no">№ ${esc(o.no)}</span><span class="d">${esc(o.date)}</span></div>
        <ul>${o.items.map((i) => `<li>${esc(i.name)}${i.opts ? " (" + esc(i.opts) + ")" : ""} × ${i.qty}</li>`).join("")}</ul>
        <div class="bottom"><span class="price" style="margin:0">${fmt(o.total)}</span>
          <span style="display:flex;gap:6px"><button class="pill" data-repeat="${esc(o.no)}">Takrorlash</button>${chatReady && !o.sent ? `<button class="pill" data-resend="${esc(o.no)}">Chatda ochish</button>` : ""}</span></div>
      </div>`).join("")}<div style="height:12px"></div>`;
  };

  // =================== chrome (bar, tabs, back) ===================
  function drawChrome() {
    const bar = $("#bar"), tabs = $("#tabs");
    const showTabs = ["home", "cart", "orders"].includes(route.name);
    let barHTML = "";

    if (route.name === "cart" && cart.length) {
      barHTML = `<button class="main-btn" data-go="checkout"><span>Rasmiylashtirish</span><span>${fmt(subtotal())}</span></button>`;
    } else if (route.name === "prices") {
      barHTML = `<button class="main-btn center" data-saveprices>Narxlarni saqlash</button>`;
    } else if (route.name === "bedit") {
      barHTML = `<button class="main-btn center" data-bsave>${ui.bdraft && ui.bdraft.id ? "Saqlash" : "Qo'shish"}</button>`;
    } else if (route.name === "pedit") {
      barHTML = `<button class="main-btn center" data-dsave>${ui.draft && ui.draft.id ? "Saqlash" : "Qo'shish"}</button>`;
    } else if (route.name === "checkout") {
      barHTML = `<button class="main-btn" data-submit><span>Buyurtma berish</span><span>${fmt(subtotal() + deliveryObj().price)}</span></button>`;
    } else if (route.name === "product") {
      const p = byId[route.id], s = ui.sel;
      barHTML = ui.added
        ? `<button class="main-btn dark center" data-tab="cart">Savatga o'tish · ${count()} ta</button>`
        : `<div class="qty"><button data-sq="-1" aria-label="Kamaytirish">−</button><span>${s.qty}</span><button data-sq="1" aria-label="Ko'paytirish">+</button></div>
           <button class="main-btn" data-add><span>Savatga</span><span>${fmt(priceOf(p, s.opts) * s.qty)}</span></button>`;
    }

    bar.innerHTML = barHTML;
    bar.hidden = !barHTML;
    tabs.hidden = !showTabs;
    document.body.classList.toggle("has-bar", !!barHTML);
    document.body.classList.toggle("has-tabs", showTabs);
    tabs.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === route.name));
    const showFab = ["home", "orders"].includes(route.name);
    $("#fab").hidden = !showFab;
    document.body.classList.toggle("has-fab", showFab);
    const fb = $("#fabBadge"); fb.textContent = count(); fb.hidden = !count();
    if (ui.bump && showFab) {
      const f = $("#fab"); f.classList.remove("bump"); void f.offsetWidth; f.classList.add("bump");
    }
    ui.bump = false;

    if (v61) (stack.length ? tg.BackButton.show() : tg.BackButton.hide());
  }

  function draw() {
    view.innerHTML = screens[route.name]();
    drawChrome();
    if (route.name === "home") initHome();
  }

  // =================== home interactions ===================
  let bannerTimer;
  function initHome() {
    const q = $("#q"), clr = $("#qClr");
    q.addEventListener("input", () => {
      ui.q = q.value.trim();
      $("#homeMain").hidden = !!ui.q;
      $("#searchRes").hidden = !ui.q;
      $("#searchRes").innerHTML = searchHTML();
      clr.hidden = !ui.q;
    });
    clr.addEventListener("click", () => { q.value = ""; q.dispatchEvent(new Event("input")); q.focus(); });
    $("#sort").addEventListener("change", (e) => { ui.sort = e.target.value; refresh(); });

    const bn = $("#banners");
    if (!bn || ui.banners.length < 2) return;
    const dots = [...$("#dots").children];
    let idx = 0;
    const step = () => bn.children[0].offsetWidth + 10;
    bn.addEventListener("scroll", () => {
      idx = Math.round(bn.scrollLeft / step());
      dots.forEach((d, i) => d.classList.toggle("on", i === idx));
    }, { passive: true });
    clearInterval(bannerTimer);
    const stop = () => clearInterval(bannerTimer);
    bn.addEventListener("touchstart", stop, { passive: true });
    bn.addEventListener("pointerdown", stop);
    bannerTimer = setInterval(() => {
      if (!document.body.contains(bn)) return stop();
      idx = (idx + 1) % ui.banners.length;
      bn.scrollTo({ left: idx * step(), behavior: "smooth" });
    }, 4500);
  }

  // =================== order ===================
  const chatUrl = (text) => "https://t.me/" + CONFIG.telegramUsername + (text ? "?text=" + encodeURIComponent(text) : "");
  function openChat(text) {
    const url = chatUrl(text);
    if (inTG) tg.openTelegramLink(url); else window.open(url, "_blank");
  }
  function copy(text) {
    const done = () => toast("Nusxalandi");
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => toast("Nusxalab bo'lmadi"));
  }

  function validate() {
    let first = null;
    const mark = (id, bad) => { $("#f-" + id).classList.toggle("err", bad); if (bad && !first) first = $("#" + id); };
    mark("name", form.name.trim().length < 2);
    mark("phone", form.phone.replace(/\D/g, "").length < 9);
    mark("addr", form.delivery !== "pickup" && form.addr.trim().length < 3);
    if (first) { first.focus(); first.scrollIntoView({ block: "center", behavior: "smooth" }); }
    return !first;
  }

  const API = CONFIG.apiBase || "api/";
  const chatReady = !!CONFIG.telegramUsername && CONFIG.telegramUsername !== "IFORA_USERNAME";

  async function sendViaBot(order) {
    if (!inTG) return false;
    try {
      const r = await fetch(CONFIG.orderApi || "api/order", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          initData: tg.initData, text: order.text, no: order.no,
          items: order.items.map((i) => ({ id: i.id, qty: i.qty })),
          order: {
            name: form.name.trim(), phone: form.phone.trim(), delivery: order.delivery,
            addr: form.delivery !== "pickup" ? form.addr.trim() : "", comment: form.comment.trim(), total: order.total,
            items: order.items.map((i) => ({ id: i.id, name: i.name, opts: i.opts, qty: i.qty, price: i.price })),
          },
        }),
      });
      const j = await r.json().catch(() => ({}));
      return r.ok && j.ok;
    } catch (e) { return false; }
  }

  async function submit() {
    if (ui.sending) return;
    if (!validate()) { notify("error"); return; }
    const d = deliveryObj();
    const u = inTG && tg.initDataUnsafe.user;
    const no = "IF-" + String(Date.now()).slice(-6);
    const now = new Date();
    const date = now.toLocaleDateString("ru-RU") + " " + now.toTimeString().slice(0, 5);
    const items = cart.map((l) => ({ id: l.id, name: byId[l.id].name, opts: optText(l.opts), optsRaw: l.opts, qty: l.qty, price: priceOf(byId[l.id], l.opts) }));
    const total = subtotal() + d.price;
    const text = [
      `🕯 Buyurtma № ${no}`,
      "",
      ...items.map((i, n) => `${n + 1}. ${i.name}${i.opts ? " (" + i.opts + ")" : ""} × ${i.qty} = ${fmt(i.price * i.qty)}`),
      "",
      `💰 Jami: ${fmt(total)}${d.price ? "" : " + yetkazib berish"}`,
      "",
      `👤 ${form.name.trim()}${u && u.username ? " (@" + u.username + ")" : ""}`,
      `📞 ${form.phone.trim()}`,
      `🚚 ${d.name}`,
      form.delivery !== "pickup" ? `📍 ${form.addr.trim()}` : null,
      form.comment.trim() ? `💬 ${form.comment.trim()}` : null,
    ].filter((x) => x !== null).join("\n");

    const order = { no, date, items, total, delivery: d.name, text };

    ui.sending = true;
    const btn = document.querySelector("[data-submit]");
    if (btn) { btn.disabled = true; btn.innerHTML = "<span>Yuborilmoqda...</span>"; btn.classList.add("center"); }
    order.sent = await sendViaBot(order);
    ui.sending = false;

    if (!order.sent) {
      if (chatReady) openChat(text);
      else {
        notify("error");
        toast(inTG ? "Yuborib bo'lmadi, qayta urinib ko'ring" : "Buyurtmani Telegram bot ichidan bering");
        drawChrome();
        return;
      }
    }

    orders = [order, ...orders].slice(0, 30);
    store.set("ifora_orders", orders);
    ui.lastOrder = order;
    notify("success");
    cart = []; saveCart();
    stack = [];
    route = { name: "done" };
    draw(); window.scrollTo(0, 0);
  }

  // =================== events ===================
  document.addEventListener("click", (e) => {
    const t = e.target.closest("button, img[data-open]");
    if (!t) return;
    const ds = t.dataset;

    if ("back" in ds) return back();
    if (ds.tab) { haptic(); return tab(ds.tab); }
    if (ds.go) { haptic("medium"); return go(ds.go); }
    if (ds.open) { route.scroll = window.scrollY; haptic(); return go("product", { id: ds.open }); }

    if (ds.inc) {
      const p = byId[ds.pid] || byId[ds.inc.split("|")[0]];
      const line = cart.find((l) => l.key === ds.inc);
      changeQty(ds.inc, 1, p.id, line ? line.opts : {});
      if (!line) toast("Savatga qo'shildi");
      haptic(); return refresh();
    }
    if (ds.dec) { changeQty(ds.dec, -1); haptic(); return refresh(); }

    if (ds.cat) { ui.cat = ds.cat; haptic(); return refresh(); }
    if (ds.tile) {
      ui.cat = ds.tile; haptic(); refresh();
      const c = $("#catalog"); if (c) window.scrollTo({ top: c.offsetTop - 110, behavior: "smooth" });
      return;
    }
    if (ds.banner) {
      const b = ui.banners[+ds.banner]; haptic();
      if (!b) return;
      if (b.product && byId[b.product]) { route.scroll = window.scrollY; return go("product", { id: b.product }); }
      ui.cat = b.category || "all"; refresh();
      const c = $("#catalog"); if (c) window.scrollTo({ top: c.offsetTop - 110, behavior: "smooth" });
      return;
    }

    // product page
    if (ds.opt) { ui.sel.opts[ds.opt] = ds.val; ui.added = false; haptic(); return refresh(); }
    if (ds.sq) { ui.sel.qty = Math.max(1, Math.min(50, ui.sel.qty + +ds.sq)); ui.added = false; haptic(); return drawChrome(); }
    if ("add" in ds) {
      const s = ui.sel;
      changeQty(keyOf(s.id, s.opts), s.qty, s.id, Object.assign({}, s.opts));
      ui.added = true; notify("success"); toast("Savatga qo'shildi");
      return refresh();
    }

    // checkout
    if (ds.dl) { form.delivery = ds.dl; store.set("ifora_form", form); haptic(); return refresh(); }
    if ("submit" in ds) { haptic("medium"); return submit(); }
    if ("saveprices" in ds) { haptic("medium"); return savePrices(); }
    if (ds.photo) { ui.photoFor = ds.photo; photoInput.value = ""; photoInput.click(); return; }
    if (ds.photoreset) { haptic(); return sendImage(ds.photoreset, null); }
    if (ds.edit) { haptic(); route.scroll = window.scrollY; return openEditor(ds.edit); }
    if ("dphoto" in ds) { ui.photoFor = "__draft"; photoInput.value = ""; photoInput.click(); return; }
    if (ds.dcat) { ui.draft.category = ds.dcat; haptic(); return refresh(); }
    if ("dhit" in ds) { ui.draft.hit = !ui.draft.hit; haptic(); return refresh(); }
    if ("dsave" in ds) { haptic("medium"); return saveDraft(); }
    if ("ddel" in ds) { haptic(); return removeProduct(); }
    if (ds.bedit) { haptic(); route.scroll = window.scrollY; return openBanner(ds.bedit); }
    if ("bphoto" in ds) { ui.photoFor = "__banner"; photoInput.value = ""; photoInput.click(); return; }
    if ("bsave" in ds) { haptic("medium"); return saveBanner(); }
    if ("bdel" in ds) { haptic(); return removeBanner(); }
    if ("autob" in ds) { haptic(); return toggleAuto(); }
    if ("users" in ds) { haptic(); route.scroll = window.scrollY; return openUsers(); }
    if ("aorders" in ds) { haptic(); route.scroll = window.scrollY; return openAdminOrders(); }
    if (ds.aof) { ui.aoFilter = ds.aof; ui.aoOpen = null; haptic(); return refresh(); }
    if (ds.aoopen) { ui.aoOpen = ui.aoOpen === ds.aoopen ? null : ds.aoopen; haptic(); return refresh(); }
    if (ds.aost) { haptic("medium"); return setOrderStatus(ds.key, ds.aost); }
    if ("unotify" in ds) { haptic(); return toggleNotify(); }
    if (ds.uopen) { const url = "https://t.me/" + ds.uopen; if (inTG) tg.openTelegramLink(url); else window.open(url, "_blank"); return; }

    // orders
    if (ds.resend) { const o = orders.find((x) => x.no === ds.resend); if (o) openChat(o.text); return; }
    if (ds.copy) { const o = orders.find((x) => x.no === ds.copy); if (o) copy(o.text); return; }
    if (ds.repeat) {
      const o = orders.find((x) => x.no === ds.repeat); if (!o) return;
      o.items.forEach((i) => { if (byId[i.id]) changeQty(keyOf(i.id, i.optsRaw), i.qty, i.id, i.optsRaw); });
      toast("Savatga qo'shildi"); haptic(); return tab("cart");
    }

    // links
    if (ds.link) { if (inTG) tg.openLink(ds.link); else window.open(ds.link, "_blank"); return; }
    if ("chat" in ds) return openChat("");
  });

  document.addEventListener("input", (e) => {
    if (e.target.id === "uq") {
      ui.usersQ = e.target.value.trim();
      const q = ui.usersQ.toLowerCase();
      const list = Object.entries((ui.usersData && ui.usersData.users) || {}).map(([id, r]) => Object.assign({ id }, r))
        .sort((a, b) => (b.f || 0) - (a.f || 0)).filter((r) => !q || ((r.n || "") + " " + (r.u || "")).toLowerCase().includes(q));
      $("#ulist").innerHTML = usersRows(list);
      return;
    }
    if (e.target.dataset && e.target.dataset.bf && ui.bdraft) {
      ui.bdraft[e.target.dataset.bf] = e.target.value;
      const f = e.target.closest(".f"); if (f) f.classList.remove("err");
      return;
    }
    if (e.target.dataset && e.target.dataset.df && ui.draft) {
      ui.draft[e.target.dataset.df] = e.target.value;
      const f = e.target.closest(".f"); if (f) f.classList.remove("err");
      return;
    }
    const id = e.target.id;
    if (["name", "phone", "addr", "comment"].includes(id)) {
      form[id] = e.target.value;
      store.set("ifora_form", form);
      const f = e.target.closest(".f"); if (f) f.classList.remove("err");
    }
  });

  // =================== misc ===================
  let tt;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("on");
    clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 1500);
  }

  // =================== jonli narxlar, rasmlar + admin ===================
  // Server katalogi (narx, rasm, yangi/tahrirlangan/o'chirilgan) + products.js → PRODUCTS
  const imgUrl = (fid) => API + "img?f=" + encodeURIComponent(fid);
  function applyCatalog(j) {
    if (!j) return;
    CATALOG = j;
    const items = j.items || {}, imgs = j.images || {}, removed = new Set(j.removed || []);
    const baseIds = new Set(BASE.map((p) => p.id));
    const WEEK2 = 14 * 24 * 3600 * 1000;
    const fresh = Object.entries(items)
      .filter(([id]) => !baseIds.has(id))
      .sort((a, b) => (b[1].created || 0) - (a[1].created || 0))
      .map(([id, it]) => {
        const recent = Date.now() - (it.created || 0) < WEEK2;
        return { id, name: "", subtitle: "", description: "", category: "", price: 0, image: "", options: [], tag: recent ? "Yangi" : "", isNew: recent };
      });
    const list = fresh.concat(BASE.map((b) => JSON.parse(JSON.stringify(b))));

    for (const p of list) {
      const it = items[p.id];
      if (it) {
        ["name", "subtitle", "description", "category"].forEach((k) => { if (it[k]) p[k] = it[k]; });
        if ("hit" in it) p.hit = !!it.hit;
        if (Array.isArray(it.optValues) && !p.options.some((o) => o.prices)) {
          p.options = it.optValues.length ? [{ name: it.optName || "Variant", values: it.optValues }] : [];
        }
      }
      p.image = imgs[p.id] ? imgUrl(imgs[p.id]) : ORIG_IMG[p.id] || "";
    }
    PRODUCTS.length = 0;
    list.filter((p) => !removed.has(p.id) && p.name && p.image).forEach((p) => PRODUCTS.push(p));
    Object.keys(byId).forEach((k) => delete byId[k]);
    PRODUCTS.forEach((p) => { byId[p.id] = p; });
    applyPrices(j.prices);
  }

  // Rasmni telefonda kichraytirish (1280px, JPEG) — tez yuklanishi uchun
  function resizeImage(file, max = 1280, q = 0.85) {
    return new Promise((resolve, reject) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", q).split(",")[1]);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image")); };
      img.src = url;
    });
  }

  async function sendImage(id, data) {
    const row = document.getElementById("pe-" + id);
    if (row) row.classList.add("busy");
    try {
      const r = await fetch(API + "prices", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ initData: tg.initData, action: "image", id, name: byId[id].name, data }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || r.status);
      // katalogni yangilaymiz, lekin ro'yxatni qayta chizmaymiz — yozilgan (saqlanmagan) narxlar yo'qolmasin
      applyCatalog(j);
      notify("success"); toast(data === null ? "Asl rasm qaytarildi" : "Rasm yangilandi ✓");
      if (row) {
        row.querySelector(".pe-ph img").src = byId[id].image;
        const info = row.querySelector(".info"), old = info.querySelector("[data-photoreset]");
        if (old) old.remove();
        if (byId[id].image !== ORIG_IMG[id]) info.querySelector("h3").insertAdjacentHTML("afterend", `<button class="mini-link" data-photoreset="${id}">↺ Asl rasmga qaytarish</button>`);
      }
    } catch (e) {
      notify("error"); toast(e.message === "size" ? "Rasm juda katta" : "Rasmni yuklab bo'lmadi");
    } finally {
      if (row) row.classList.remove("busy");
    }
  }

  const photoInput = $("#photoInput");
  photoInput.addEventListener("change", async () => {
    const file = photoInput.files && photoInput.files[0], id = ui.photoFor;
    if (!file || !id) return;
    if (id === "__draft" || id === "__banner") {
      try {
        const b64 = await resizeImage(file);
        const d = id === "__draft" ? ui.draft : ui.bdraft;
        d.photoData = b64;
        d.preview = "data:image/jpeg;base64," + b64;
        refresh();
      } catch (e) { notify("error"); toast("Bu rasmni ochib bo'lmadi"); }
      return;
    }
    try { await sendImage(id, await resizeImage(file)); }
    catch (e) { notify("error"); toast("Bu rasmni ochib bo'lmadi"); }
  });

  function applyPrices(map) {
    for (const [id, arr] of Object.entries(map || {})) {
      const p = byId[id];
      if (!p || !Array.isArray(arr) || !arr.length) continue;
      const vo = p.options.find((o) => o.prices);
      if (vo) {
        vo.prices = vo.values.map((_, i) => (arr[i] > 0 ? arr[i] : vo.prices[i]));
        p.price = vo.prices[0];
      } else if (arr[0] > 0) p.price = arr[0];
    }
  }

  let drawn = false;
  const firstDraw = () => { if (!drawn) { drawn = true; syncCart(); draw(); } };
  fetch(API + "prices")
    .then((r) => r.json())
    .then((j) => {
      applyCatalog(j);
      if (drawn) {
        syncCart();
        if (route.name === "product" && !byId[route.id]) tab("home"); else refresh();
      }
    })
    .catch(() => {})
    .finally(firstDraw);
  setTimeout(firstDraw, 1500); // tarmoq sekin bo'lsa ham kutib qolmaslik uchun

  if (inTG) {
    fetch(API + "prices", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ initData: tg.initData, action: "check" }),
    })
      .then((r) => r.json())
      .then((j) => { if (j.admin) { ui.admin = true; if (drawn && route.name === "home") refresh(); } })
      .catch(() => {});
  }
})();
