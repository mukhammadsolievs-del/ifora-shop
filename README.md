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

- Mini app: https://mukhammadsolievs-del.github.io/ifora-shop/ (GitHub Pages)
- Bot: https://t.me/Iforacandles_bot — menyuda "Do'kon" tugmasi, IFORA logotipi, tavsif.
- O'zgartirish kiritgach `git add -A`, `git commit`, `git push` qiling, ~1 daqiqada saytda yangilanadi.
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
