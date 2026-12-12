// Bir martalik sozlash: webhook va "Do'kon" menyu tugmasini shu serverga ulaydi.
// Chaqirish: /api/setup?key=<WEBHOOK_SECRET>
const { tg, appUrl, SECRET } = require("./_tg");

module.exports = async (req, res) => {
  if (!SECRET() || req.query.key !== SECRET()) return res.status(401).json({ ok: false });
  const url = appUrl(req);
  const webhook = await tg("setWebhook", {
    url: url + "api/bot",
    secret_token: SECRET(),
    allowed_updates: ["message"],
    drop_pending_updates: false,
  });
  const menu = await tg("setChatMenuButton", { menu_button: { type: "web_app", text: "Do'kon", web_app: { url } } });
  const info = await tg("getWebhookInfo");
  res.status(200).json({ app: url, webhook, menu, info: info.result && { url: info.result.url, pending: info.result.pending_update_count, error: info.result.last_error_message || null } });
};
