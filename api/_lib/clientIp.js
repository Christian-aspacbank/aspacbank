// Visitor IP for rate limiting.
// www.aspacbank.com is proxied by Cloudflare, so Vercel's x-forwarded-for holds
// a Cloudflare edge address shared by many visitors. Cloudflare puts the real
// visitor address in CF-Connecting-IP. Fall back to x-forwarded-for for
// requests that don't come through Cloudflare (e.g. *.vercel.app).
module.exports = function getClientIp(req) {
  const cf = String(req.headers["cf-connecting-ip"] || "").trim();
  if (cf) return cf;
  const xff = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return xff || req.socket?.remoteAddress || "unknown";
};
