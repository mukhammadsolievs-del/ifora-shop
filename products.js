// =====================================================================
//  IFORA mini app — SOZLAMALAR VA MAHSULOTLAR
//  Faqat shu faylni o'zgartirsangiz yetadi.
// =====================================================================

const CONFIG = {
  // Buyurtmalar bot orqali Ifora opaga keladi (server: api/order).
  // Zaxira: bot ishlamasa, shu Telegram username chatiga matn bilan ochiladi (@ belgisisiz).
  telegramUsername: "IFORA_USERNAME",

  // Instagram sahifa
  instagram: "https://www.instagram.com/candles_by_ifora/",

  // Katalog tepasidagi katta rasm
  heroImage: "images/love-box.jpg",

  currency: "so'm",

  // Yetkazib berish turlari. price = 0 bo'lsa "kelishiladi" deb chiqadi.
  delivery: [
    { id: "tashkent", name: "Toshkent bo'ylab", note: "Kuryer orqali", price: 0 },
    { id: "olmaliq",  name: "Olmaliq bo'ylab",  note: "Kuryer orqali", price: 0 },
    { id: "uzpost",   name: "Uzpost",           note: "Boshqa viloyatlarga", price: 0 },
    { id: "pickup",   name: "O'zim olib ketaman", note: "Manzil kelishiladi", price: 0 },
  ],
};

// Turkumlar (id → nomi, rasm)
const CATEGORIES = [
  { id: "all",    name: "Hammasi" },
  { id: "gift",   name: "Sovg'a qutilari", image: "images/love-box.jpg" },
  { id: "figure", name: "Shaklli shamlar", image: "images/heart-cube.jpg" },
  { id: "jar",    name: "Bankadagi",       image: "images/jar.jpg" },
];

// Vitrina tepasidagi aylanadigan bannerlar.
// category — bosilganda shu turkum ochiladi; product — shu mahsulot ochiladi
const BANNERS = [
  { title: "Sevganlaringizga tayyor sovg'a", text: "Lentali qutilar — tayyor sovg'a", image: "images/love-box.jpg", category: "gift" },
  { title: "Pionlar qutisi — yangi", text: "Qo'lda yasalgan 3 ta pion sham", image: "images/peony-box.jpg", product: "peony-box" },
  { title: "To'y va bayramlarga", text: "Romashka shamlar mehmonlar uchun", image: "images/daisy.jpg", product: "daisy" },
];

// ---------------------------------------------------------------------
//  MAHSULOTLAR
//  image  — rasm fayli (miniapp/images/ papkasiga qo'ying)
//  price  — boshlang'ich narx so'mda. Haqiqiy narxlarni Ifora opa do'konning o'zida
//           "✏️ Narxlar" tugmasi orqali o'zgartiradi — ular shu yerdagi narxdan ustun turadi.
//  unit   — narx birligi, masalan "dona" → "50 000 so'm / dona" (ixtiyoriy)
//  oldPrice — chegirmadan oldingi narx (ixtiyoriy, chizilgan bo'lib chiqadi)
//  hit    — true bo'lsa "Xitlar" bo'limida ko'rinadi
//  tag    — rasm ustidagi belgi ("Bestseller", "Yangi", ...) yoki ""
//  options — mijoz tanlaydigan variantlar (hid, rang). Kerak bo'lmasa []
//            Variantga qarab narx o'zgarsa: prices: [narx1, narx2, ...]
// ---------------------------------------------------------------------
const PRODUCTS = [
  {
    id: "love-box",
    name: "“I love you” sovg'a qutisi",
    subtitle: "3 ta sham, lentali quti",
    category: "gift",
    price: 140000,
    tag: "Bestseller",
    hit: true,
    image: "images/love-box.jpg",
    description: "Ikkita gilosli yurak sham va pion sham, shaffof qopqoqli pushti qutida. “I love you” lentasi bilan bog'lanadi, sovg'aga tayyor.",
    options: [],
  },
  {
    id: "peony-box",
    name: "Pionlar qutisi",
    subtitle: "To'plam yoki donalab",
    category: "gift",
    price: 105000,
    tag: "Yangi",
    hit: true,
    image: "images/peony-box.jpg",
    description: "Qo'lda yasalgan pion shamlar. To'plamda 3 ta sham yurakchali lenta bilan bezatilgan shaffof qutida keladi. Donalab ham olish mumkin.",
    // prices — har bir variantning narxi (values bilan bir xil tartibda)
    options: [{ name: "Turi", values: ["To'plam (3 ta, qutida)", "1 dona"], prices: [105000, 35000] }],
  },
  {
    id: "love-set",
    name: "“Muhabbat” to'plami",
    subtitle: "4 ta sham, gips patnis bilan",
    category: "gift",
    price: 220000,
    tag: "Sovg'a",
    image: "images/love-set.jpg",
    description: "Quchoqlashgan juftlik, qo'llardagi yurak va ikkita to'rli yurak sham, gipsdan yasalgan patnisda.",
    options: [],
  },
  {
    id: "heart-cube",
    name: "Yurakli kub sham",
    subtitle: "1 dona",
    category: "figure",
    price: 50000,
    unit: "dona",
    tag: "",
    hit: true,
    image: "images/heart-cube.jpg",
    description: "Kichik yurakchalardan iborat kub shaklidagi sham. Interyerga ham, sovg'aga ham mos.",
    options: [{ name: "Rang", values: ["Oq", "Pushti", "Qizil"] }],
  },
  {
    id: "heart-cake",
    name: "Yurak-tort sham",
    subtitle: "Atirgullar bilan",
    category: "figure",
    price: 90000,
    tag: "",
    image: "images/heart-cake.jpg",
    description: "Tort ko'rinishidagi yurak sham, ustida uchta krem-atirgul. Tug'ilgan kun va bayramlar uchun.",
    options: [],
  },
  {
    id: "daisy",
    name: "Romashka sham",
    subtitle: "Tayoqchada, 1 dona",
    category: "figure",
    price: 20000,
    unit: "dona",
    tag: "",
    image: "images/daisy.jpg",
    description: "Tayoqchadagi romashka sham, fatin va lenta bilan o'ralgan. Mehmonlarga kichik sovg'a sifatida ko'plab buyurtma qilinadi.",
    options: [],
  },
  {
    id: "jar",
    name: "Shisha bankadagi sham",
    subtitle: "Yog'och qopqoq bilan",
    category: "jar",
    price: 75000,
    unit: "dona",
    tag: "",
    hit: true,
    image: "images/jar.jpg",
    description: "Ikki rangli sham shisha bankada, ustida dengiz chig'anoqlari. Yog'och qopqoq bilan.",
    options: [{ name: "Hid", values: ["Vanil", "Lavanda", "Qahva", "Hidsiz"] }],
  },
];
