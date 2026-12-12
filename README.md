# IFORA — Telegram Mini App

Mijoz Telegram ichida katalogni ko'radi, savatga qo'shadi, ism/telefon/manzilni yozadi.
"Buyurtma berish" bosilganda tayyor buyurtma matni bilan **Ifora opaning Telegram chati** ochiladi —
mijoz faqat "Yuborish"ni bosadi. Server kerak emas.

## Fayllar

| Fayl | Nima uchun |
|---|---|
| `products.js` | **Faqat shu faylni o'zgartirasiz**: Telegram username, mahsulotlar, narxlar, rasmlar, yetkazib berish |
| `images/` | Mahsulot rasmlari |
| `index.html`, `app.js` | Ilovaning o'zi (tegmasangiz ham bo'ladi) |

## 1. Sozlash

`products.js` ichida:

1. `telegramUsername: "IFORA_USERNAME"` → Ifora opaning Telegram username'i (`@` belgisisiz).
2. Narxlar (`price`) hozircha taxminiy — to'g'irlab chiqing.
3. Rasmlar: yangi rasmni `images/` papkaga qo'ying va mahsulotdagi `image: "images/fayl-nomi.jpg"` ni o'zgartiring.
   Eng yaxshisi tik (4:5) rasm, ~1000px, 200 KB dan kichik.
4. Yangi mahsulot qo'shish — bitta `{ ... }` blokini nusxalab, `id` ni boshqacha qiling.
5. `hit: true` — mahsulot vitrinadagi "Xitlar" bo'limiga chiqadi.
6. `oldPrice: 200000` — chegirma: eski narx chizilgan holda va "−10%" belgisi bilan chiqadi.
7. `BANNERS` — tepadagi aylanadigan bannerlar (sarlavha, matn, rasm, bosilganda qaysi turkum yoki mahsulot ochilishi).

## Do'kon tarkibi

- **Do'kon (vitrina):** qidiruv, bannerlar, turkumlar, "Xitlar", katalog (turkum filtri + narx bo'yicha saralash), IFORA haqida.
- **Mahsulot sahifasi:** katta rasm, variant tanlash (rang/hid), soni, "Sizga yoqishi mumkin".
- **Savat → Rasmiylashtirish:** ism, telefon, yetkazib berish, manzil, izoh.
- **Buyurtmalar:** mijozning oldingi buyurtmalari, "Takrorlash" va "Chatda ochish" tugmalari.

Buyurtma raqami (`IF-123456`) bilan tayyor xabar Ifora opaning Telegram chatida ochiladi.

## Hozirgi holat (joylangan)

- Mini app va bot serveri: https://ifora-shop.vercel.app (Vercel)
- Bot: https://t.me/Iforacandles_bot — /start'ga javob beradi, menyuda "Do'kon" tugmasi, IFORA logotipi.
- Buyurtmalar bot orqali Ifora opaning chatiga keladi (`api/order.js`), mijozga tasdiq xabari boradi.
- Vercel sozlamalari (Environment Variables): `BOT_TOKEN`, `WEBHOOK_SECRET`, `ADMIN_CHAT_ID`
  (Ifora opa botga `/id` yozsa, bot uning chat ID raqamini aytadi).
- O'zgartirish kiritgach: `npx vercel deploy --prod` (sayt) va `git push` (GitHub nusxasi).

## Mahsulotlarni boshqarish (dasturchisiz)

1. Ifora opa (admin akkaunt) botda **Do'kon**ni ochadi — tepada **✏️ Tahrirlash** tugmasi chiqadi (mijozlarga ko'rinmaydi).
2. **➕ Yangi mahsulot qo'shish:** rasm, nom, qisqa tavsif, turkum, narx, to'liq tavsif, variantlar (masalan Rang: Oq, Pushti),
   "Xitlar"da ko'rsatish. Yangi mahsulot 2 hafta "Yangi" belgisi bilan va katalog boshida chiqadi.
3. **✏️ (har mahsulot yonida):** nom, tavsif, turkum, variantlar, xit, rasm — yoki **🗑 o'chirish**.
4. **Rasm:** ro'yxatda rasmga bosadi → telefondan tanlaydi → darhol saqlanadi. "↺ Asl rasmga qaytarish" ham bor.
5. **Narx:** ro'yxatda yangi narxni yozadi va **Narxlarni saqlash**ni bosadi. Mijozlar ~1 daqiqada yangilanishni ko'radi.
4. Hammasi bot chatidagi 📌 pin qilingan **ifora-catalog.json** hujjatida saqlanadi (rasmlar — Telegram serverlarida).
   **Uni o'chirmang va boshqa xabarni pin qilmang.** Har o'zgarishda yangi hujjat keladi — bu tarix ham bo'ladi.

## Buyurtmalar (admin panel)

✏️ Tahrirlash → 🧾 Buyurtmalar: yangi / bugun / shu oy soni va oy savdosi (bekor qilinganlarsiz).
Holat bo'yicha filtr: 🆕 Yangi, ✅ Tasdiqlandi, 🚚 Yetkazildi, ❌ Bekor. Buyurtmaga bosilsa — telefon (qo'ng'iroq),
@username (yozish), manzil, izoh, mahsulotlar va holatni o'zgartirish tugmalari. Oxirgi 1000 ta buyurtma saqlanadi.
Har bir buyurtma Telegram chatga ham keladi. Hisob 2026-12-12 dan.

## Foydalanuvchilar

✏️ Tahrirlash → 👥 Foydalanuvchilar: jami, bugun, 7 kunda, xaridorlar soni va ro'yxat (ism, @username,
qayerdan kelgan: /start, do'kon yoki buyurtma; kirgan sanasi, buyurtmalar soni). @username bosilsa — chat ochiladi.
"Yangi foydalanuvchi haqida xabar" yoqilsa, har yangi odam kirganda chatga xabar keladi.
Ro'yxat faqat adminga ko'rinadi va ochiq API'da chiqmaydi. Hisob 2026-12-12 dan boshlangan.

## Bannerlar

- **Avtomatik:** har buyurtmada sotilgan mahsulotlar sanaladi (jim, chatga xabar tushmaydi). Vitrinada o'zi
  «🔥 Eng ko'p sotilgan», «🔥 Xit» (2-o'rin) va «✨ Yangi» (oxirgi 2 haftada qo'shilgan) bannerlari chiqadi.
  "Xitlar" bo'limi ham eng ko'p sotilganlardan boshlanadi. ✏️ Tahrirlash → 🖼 Bannerlar'da o'chirib qo'yish mumkin.
- **Qo'lda:** ✏️ Tahrirlash → 🖼 Bannerlar → ➕ Banner qo'shish: rasm, sarlavha, matn, bosilganda qaysi
  turkum/mahsulot ochilishi. Har bir bannerni ✏️ bilan tahrirlash yoki o'chirish mumkin.
- Bannerlar 4,5 soniyada o'zi aylanadi.

`products.js` — boshlang'ich (zaxira) katalog. Turkumlar ro'yxati va narxli variantlar
(masalan pion: to'plam / dona) hali kod orqali.
- Bot nomi, tavsifi, logotipi va menyu tugmasi: GitHub → Actions → "Setup Telegram bot" → Run workflow
  (sozlamalar `.github/workflows/setup-bot.yml` ichida, token `BOT_TOKEN` secret'da).

## 2. Boshqa joyga joylash (ixtiyoriy)

Telegram mini app faqat `https://` manzilda ishlaydi. Eng osoni:

- **Netlify Drop**: https://app.netlify.com/drop — `miniapp` papkasini sudrab tashlang, manzil olasiz
  (masalan `https://ifora-shop.netlify.app`).
- yoki GitHub Pages / Vercel.

## 3. Telegram botga ulash

1. Telegramda **@BotFather** → `/newbot` → bot nomi (masalan `IFORA Candles`) va username (`ifora_candles_bot`).
2. `/mybots` → botni tanlang → **Bot Settings → Configure Mini App → Enable Mini App** → 2-qadamdagi https manzilni yuboring.
3. Shu yerda **Menu Button** ni ham o'sha manzilga qo'ying — bot chatida pastda "Do'kon" tugmasi chiqadi.
4. Tayyor: `https://t.me/ifora_candles_bot` havolasini Instagram bio'ga qo'ying.

## Kompyuterda ko'rish

```bash
python -m http.server 8766 --directory miniapp
```

So'ng brauzerda http://localhost:8766 oching.
