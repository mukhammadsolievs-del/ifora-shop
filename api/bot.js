// Telegram webhook: /start, /id va boshqa xabarlarga javob.
const { tg, appUrl, SECRET } = require("./_tg");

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
  } catch (e) {
    console.error(e);
  }
  res.status(200).end();
};
