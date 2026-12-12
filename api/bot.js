// Telegram webhook: /start, /id va boshqa xabarlarga javob.
const { tg, appUrl, SECRET, ADMIN, ADMIN_USERNAME } = require("./_tg");
const { trackUser } = require("./_store");

const shopButton = (url) => ({ inline_keyboard: [[{ text: "🕯 Do'konni ochish", web_app: { url } }]] });

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(200).send("IFORA bot ishlayapti");
  if (req.headers["x-telegram-bot-api-secret-token"] !== SECRET()) return res.status(401).end();

  const msg = req.body && req.body.message;
  if (!msg || !msg.chat || msg.chat.type !== "private") return res.status(200).end();

  const chatId = msg.chat.id;
  const text = (msg.text || "").trim();
  const url = appUrl(req);

  try {
    if (text.startsWith("/start")) {
      const name = (msg.from && msg.from.first_name) || "";
      await tg("sendMessage", {
        chat_id: chatId,
        text:
          `Assalomu alaykum${name ? ", " + name : ""}! 🕯\n\n` +
          "IFORA — qo'lda yasalgan shamlar va sovg'a qutilari.\n\n" +
          "Pastdagi tugmani bosing, yoqqan shamni tanlang va bir necha soniyada buyurtma bering.\n\n" +
          "🚚 Toshkent va Olmaliq bo'ylab yetkazamiz, viloyatlarga Uzpost orqali.",
        reply_markup: shopButton(url),
      });
    } else if (text === "/id") {
      await tg("sendMessage", { chat_id: chatId, text: `Sizning chat ID: ${chatId}` });
    } else {
      await tg("sendMessage", {
        chat_id: chatId,
        text: "Buyurtma berish uchun do'konni oching 👇\nSavollar bo'lsa, buyurtmada izoh qoldiring — Ifora siz bilan bog'lanadi.",
        reply_markup: shopButton(url),
      });
    }

    // Buyurtmalar keladigan akkaunt (ADMIN_USERNAME) botga yozsa — tanib olamiz
    const uname = ((msg.from && msg.from.username) || "").toLowerCase();
    if (!ADMIN() && (text.startsWith("/start") || text === "/id")) {
      console.log(`IFORA_SENDER id=${chatId} username=${uname || "-"} via=${text.split(" ")[0]}`);
    }
    if (ADMIN_USERNAME() && uname === ADMIN_USERNAME()) {
      console.log(`IFORA_ADMIN_CHAT_ID=${chatId}`);
      const linked = ADMIN() === String(chatId);
      await tg("sendMessage", {
        chat_id: chatId,
        text: linked
          ? "🔔 Siz IFORA buyurtmalari ulangan akkauntsiz. Yangi buyurtmalar shu chatga keladi."
          : "🔐 Siz IFORA admini sifatida tanildingiz. Ulash tugagach, buyurtmalar shu chatga kela boshlaydi.",
      });
    }
  } catch (e) {
    console.error(e);
  }
  // Botga kirganlarni qayd etish (faqat /start — har xabarda emas)
  if (text.startsWith("/start")) {
    try { await trackUser(msg.from, "start"); } catch (e) { console.error("track", e); }
  }
  res.status(200).end();
};
