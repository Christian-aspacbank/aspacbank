// Shared helpers for real-visitor Core Web Vitals collection and reporting.
// Files under api/_lib are not exposed as Vercel functions (underscore prefix).
//
// Storage model (Upstash Redis), one hash per day + metric + device:
//   vitals:<YYYY-MM-DD>:<METRIC>:<device>
//     n        total samples
//     good|ni|poor   counts by Google's rating
//     b<i>     histogram bucket counts (used to estimate the 75th percentile)
//   vitals:<YYYY-MM-DD>:poorpages   field "<METRIC> <path>" -> poor count
// Only anonymous numbers and the landing-page path are stored. No IPs,
// cookies, user agents or identifiers.
const { Redis } = require("@upstash/redis");

const redis =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
      })
    : null;

// Google's thresholds (https://web.dev/articles/vitals). good <= [0], poor > [1].
// step/max define the histogram used to estimate p75.
const METRICS = {
  LCP: { unit: "ms", good: 2500, poor: 4000, step: 100, max: 20000, core: true },
  INP: { unit: "ms", good: 200, poor: 500, step: 25, max: 5000, core: true },
  CLS: { unit: "", good: 0.1, poor: 0.25, step: 0.01, max: 2, core: true },
  FCP: { unit: "ms", good: 1800, poor: 3000, step: 100, max: 20000, core: false },
  TTFB: { unit: "ms", good: 800, poor: 1800, step: 50, max: 10000, core: false },
};
const DEVICES = ["mobile", "desktop"];
const KEEP_DAYS = 60;

function bucketIndex(name, value) {
  const m = METRICS[name];
  return Math.min(Math.floor(value / m.step), Math.floor(m.max / m.step));
}

function rate(name, value) {
  const m = METRICS[name];
  if (value <= m.good) return "good";
  if (value <= m.poor) return "ni";
  return "poor";
}

/** Calendar date in the Philippines (UTC+8), offset by `daysAgo`. */
function manilaDate(daysAgo = 0) {
  const d = new Date(Date.now() + 8 * 3600 * 1000 - daysAgo * 86400 * 1000);
  return d.toISOString().slice(0, 10);
}

function dayKey(date, name, device) {
  return `vitals:${date}:${name}:${device}`;
}

/** Merge several day-hashes into one summary with an estimated p75. */
function summarize(name, hashes) {
  const m = METRICS[name];
  const total = { n: 0, good: 0, ni: 0, poor: 0 };
  const buckets = new Map();
  for (const h of hashes) {
    if (!h) continue;
    for (const [k, v] of Object.entries(h)) {
      const num = Number(v) || 0;
      if (k in total) total[k] += num;
      else if (k[0] === "b") {
        const i = Number(k.slice(1));
        buckets.set(i, (buckets.get(i) || 0) + num);
      }
    }
  }
  let p75 = null;
  if (total.n > 0) {
    const target = total.n * 0.75;
    let cum = 0;
    for (const i of [...buckets.keys()].sort((a, b) => a - b)) {
      cum += buckets.get(i);
      if (cum >= target) {
        p75 = (i + 1) * m.step; // upper edge of the bucket
        break;
      }
    }
  }
  return { ...total, p75, rating: p75 == null ? null : rate(name, p75) };
}

function formatValue(name, v) {
  if (v == null) return "–";
  return METRICS[name].unit === "ms"
    ? v >= 1000
      ? `${(v / 1000).toFixed(2)} s`
      : `${Math.round(v)} ms`
    : v.toFixed(2);
}

module.exports = {
  redis,
  METRICS,
  DEVICES,
  KEEP_DAYS,
  bucketIndex,
  rate,
  manilaDate,
  dayKey,
  summarize,
  formatValue,
};
