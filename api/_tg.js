// Umumiy yordamchilar: Telegram API va sozlamalar (Vercel environment variables).
const crypto = require("crypto");

const env = (k) => (process.env[k] || "").trim();
const TOKEN = () => env("BOT_TOKEN");
const SECRET = () => env("WEBHOOK_SECRET");
const ADMIN = () => env("ADMIN_CHAT_ID");
const ADMIN_USERNAME = () => env("ADMIN_USERNAME").replace(/^@/, "").toLowerCase();

async function tg(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN()}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  return r.json();
}

function appUrl(req) {
  return env("APP_URL") || `https://${req.headers["x-forwarded-host"] || req.headers.host}/`;
}

// Telegram Mini App initData tekshiruvi (soxta buyurtmalardan himoya)
function checkInitData(initData) {
  if (!initData) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");
  const dataCheck = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(TOKEN()).digest();
  const calc = crypto.createHmac("sha256", secret).update(dataCheck).digest("hex");
  const a = Buffer.from(calc), b = Buffer.from(hash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const authDate = +params.get("auth_date") || 0;
  if (Date.now() / 1000 - authDate > 24 * 3600) return null; // 24 soatdan eski
  try { return { user: JSON.parse(params.get("user") || "null") }; } catch (e) { return { user: null }; }
}

module.exports = { tg, appUrl, checkInitData, SECRET, ADMIN, ADMIN_USERNAME, TOKEN };
