// Telegram'da saqlangan mahsulot rasmini ko'rsatadi (bot tokeni yashirin qoladi).
// GET /api/img?f=<file_id>  — CDN'da uzoq keshlanadi (file_id o'zgarmas).
const { fileBuffer } = require("./_store");

const TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

module.exports = async (req, res) => {
  const f = String(req.query.f || "");
  if (!/^[A-Za-z0-9_-]{20,250}$/.test(f)) return res.status(400).end();
  try {
    const { buf, path } = await fileBuffer(f);
    const ext = (path.split(".").pop() || "jpg").toLowerCase();
    res.setHeader("Content-Type", TYPES[ext] || "image/jpeg");
    res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
    return res.status(200).send(buf);
  } catch (e) {
    console.error(e);
    return res.status(404).end();
  }
};
