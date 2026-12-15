// /api/vitals: receives anonymous Core Web Vitals from visitors' browsers
// (sent by src/reportWebVitals.ts with navigator.sendBeacon) and adds them to
// daily totals in Upstash Redis. Reports are emailed by /api/vitals-report.
const crypto = require("crypto");
const getClientIp = require("./_lib/clientIp");
const {
  redis,
  METRICS,
  DEVICES,
  KEEP_DAYS,
  bucketIndex,
  rate,
  manilaDate,
  dayKey,
} = require("./_lib/vitals");

const ALLOWED_ORIGINS = new Set(["https://www.aspacbank.com", "https://aspacbank.com"]);
const RATE_MAX_PER_MIN = 20;

function isAllowedOrigin(value) {
  if (!value) return false;
  try {
    const { origin, hostname } = new URL(value);
    if (ALLOWED_ORIGINS.has(origin)) return true;
    if (hostname.endsWith(".vercel.app")) return true; // preview deployments
    return (
      process.env.NODE_ENV !== "production" &&
      (hostname === "localhost" || hostname === "127.0.0.1")
    );
  } catch {
    return false;
  }
}

function parseBody(req) {
  const b = req.body;
  if (b && typeof b === "object" && !Buffer.isBuffer(b)) return b;
  try {
    return JSON.parse(Buffer.isBuffer(b) ? b.toString("utf8") : String(b || ""));
  } catch {
    return null;
  }
}

/** Keep only a clean pathname: no query string, no fragment, bounded length. */
function cleanPath(p) {
  if (typeof p !== "string" || p[0] !== "/") return null;
  const path = p.split(/[?#]/)[0].slice(0, 100);
  return /^[\w\-./%~]*$/.test(path) ? path.toLowerCase() : null;
}

/** CLS attribution selector from web-vitals: printable ASCII, no spaces, bounded. */
function cleanTarget(t) {
  if (typeof t !== "string") return null;
  const s = t.slice(0, 120);
  return /^[\x21-\x7e]+$/.test(s) ? s : null;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }
  if (!isAllowedOrigin(req.headers.origin || req.headers.referer)) {
    return res.status(403).end();
  }
  // Collection is optional: without Redis configured, accept and drop.
  if (!redis) return res.status(204).end();

  const body = parseBody(req);
  const path = cleanPath(body?.path);
  const device = DEVICES.includes(body?.device) ? body.device : null;
  const metrics = Array.isArray(body?.metrics) ? body.metrics.slice(0, 10) : [];
  if (!path || !device || metrics.length === 0) return res.status(400).end();

  try {
    // Light abuse protection. The IP is only hashed into a 60-second key.
    const ip = getClientIp(req);
    const ipKey = `vitals:rl:${crypto.createHash("sha256").update(ip).digest("hex").slice(0, 16)}`;
    const hits = await redis.incr(ipKey);
    if (hits === 1) await redis.expire(ipKey, 60);
    if (hits > RATE_MAX_PER_MIN) return res.status(429).end();

    const date = manilaDate();
    const ttl = KEEP_DAYS * 86400;
    const p = redis.pipeline();
    const seen = new Set();

    for (const m of metrics) {
      const name = m?.name;
      const value = Number(m?.value);
      if (!METRICS[name] || seen.has(name)) continue;
      if (!Number.isFinite(value) || value < 0 || value > METRICS[name].max * 10) continue;
      seen.add(name);

      const key = dayKey(date, name, device);
      const rating = rate(name, value); // computed here, not trusted from the client
      p.hincrby(key, "n", 1);
      p.hincrby(key, rating, 1);
      p.hincrby(key, `b${bucketIndex(name, value)}`, 1);
      p.expire(key, ttl);

      if (rating === "poor" && METRICS[name].core) {
        const pagesKey = `vitals:${date}:poorpages`;
        p.hincrby(pagesKey, `${name} ${path}`, 1);
        p.expire(pagesKey, ttl);

        // Which element moved, for poor visual stability (see weekly report).
        const target = name === "CLS" ? cleanTarget(m?.target) : null;
        if (target) {
          const targetsKey = `vitals:${date}:clstargets`;
          p.hincrby(targetsKey, `${path} ${target}`, 1);
          p.expire(targetsKey, ttl);
        }
      }
    }

    if (seen.size) await p.exec();
    return res.status(204).end();
  } catch (err) {
    console.error("vitals ingest error:", err);
    return res.status(204).end(); // never surface errors to visitors
  }
};
