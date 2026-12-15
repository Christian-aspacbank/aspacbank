// /api/vitals-report: run daily by Vercel Cron (see "crons" in vercel.json)
// at 00:00 UTC = 8:00 AM Manila.
//
//  - Every day: if yesterday's typical (p75) LCP, INP or CLS on mobile or
//    desktop was "poor" with enough visits to be meaningful, send an alert.
//    The same problem is alerted at most once a week, and the alert re-arms
//    once the metric recovers.
//  - Mondays: send the weekly summary (last 7 days vs the 7 days before).
//
// Manual test (needs the secret): GET /api/vitals-report?weekly=1
//   with header  Authorization: Bearer <CRON_SECRET>
//
// Env: CRON_SECRET (required), VITALS_REPORT_TO (comma-separated recipients),
//      MAIL_FROM, AZURE_* (shared with api/submit.js), UPSTASH_REDIS_* ,
//      VITALS_MIN_SAMPLES (optional, default 50).
const {
  redis,
  METRICS,
  DEVICES,
  manilaDate,
  dayKey,
  summarize,
  formatValue,
} = require("./_lib/vitals");
const { sendMail, parseRecipients } = require("./_lib/graphMail");

const CORE = Object.keys(METRICS).filter((k) => METRICS[k].core);
const ALL = Object.keys(METRICS);
const SITE = "https://www.aspacbank.com";
const COLORS = { good: "#0a7c2f", ni: "#a15c00", poor: "#b3261e" };
const LABELS = { good: "Good", ni: "Needs improvement", poor: "Poor" };
const NAMES = {
  LCP: "Loading (LCP)",
  INP: "Responsiveness (INP)",
  CLS: "Visual stability (CLS)",
  FCP: "First content (FCP)",
  TTFB: "Server response (TTFB)",
};

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

async function loadRange(fromDaysAgo, toDaysAgo) {
  const dates = [];
  for (let d = fromDaysAgo; d <= toDaysAgo; d++) dates.push(manilaDate(d));

  const out = {};
  for (const name of ALL) {
    out[name] = {};
    for (const device of DEVICES) {
      const hashes = await Promise.all(dates.map((dt) => redis.hgetall(dayKey(dt, name, device))));
      out[name][device] = summarize(name, hashes);
    }
  }
  const pageHashes = await Promise.all(dates.map((dt) => redis.hgetall(`vitals:${dt}:poorpages`)));
  const pages = new Map();
  for (const h of pageHashes) {
    for (const [k, v] of Object.entries(h || {})) pages.set(k, (pages.get(k) || 0) + Number(v));
  }
  const topPoor = [...pages.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);

  const targetHashes = await Promise.all(dates.map((dt) => redis.hgetall(`vitals:${dt}:clstargets`)));
  const targets = new Map();
  for (const h of targetHashes) {
    for (const [k, v] of Object.entries(h || {})) targets.set(k, (targets.get(k) || 0) + Number(v));
  }
  const topShifts = [...targets.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  return { dates, data: out, topPoor, topShifts };
}

function shiftTargetsList(topShifts) {
  if (!topShifts.length) return "<p>No element data yet.</p>";
  return `<ol>${topShifts
    .map(([k, count]) => {
      const i = k.indexOf(" ");
      const path = k.slice(0, i);
      const target = k.slice(i + 1);
      return `<li><a href="${esc(SITE + path)}">${esc(path)}</a> — <code>${esc(target)}</code>: ${count} poor visit${count === 1 ? "" : "s"}</li>`;
    })
    .join("")}</ol>`;
}

function badge(rating) {
  if (!rating) return '<span style="color:#666">No data</span>';
  return `<span style="color:${COLORS[rating]};font-weight:bold">${LABELS[rating]}</span>`;
}

function pct(part, n) {
  return n ? `${Math.round((part / n) * 100)}%` : "–";
}

function trend(name, now, before) {
  if (now.p75 == null || before.p75 == null) return "";
  const diff = now.p75 - before.p75;
  const tolerance = METRICS[name].step;
  if (Math.abs(diff) < tolerance) return "≈ same";
  // Lower is better for every metric.
  return diff < 0
    ? `<span style="color:${COLORS.good}">better (was ${formatValue(name, before.p75)})</span>`
    : `<span style="color:${COLORS.poor}">worse (was ${formatValue(name, before.p75)})</span>`;
}

function metricTable(week, prev, minSamples) {
  const rows = [];
  for (const name of ALL) {
    for (const device of DEVICES) {
      const s = week.data[name][device];
      const lowSample = s.n > 0 && s.n < minSamples;
      rows.push(`<tr>
        <td style="padding:6px 8px;border-bottom:1px solid #eee">${NAMES[name]}${METRICS[name].core ? "" : ' <span style="color:#888">(diagnostic)</span>'}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #eee">${device}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right"><b>${formatValue(name, s.p75)}</b></td>
        <td style="padding:6px 8px;border-bottom:1px solid #eee">${badge(s.rating)}${lowSample ? ' <span style="color:#888">(few visits)</span>' : ""}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">${pct(s.good, s.n)} / ${pct(s.poor, s.n)}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">${s.n}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #eee">${trend(name, s, prev.data[name][device])}</td>
      </tr>`);
    }
  }
  return `<table style="border-collapse:collapse;font-size:13px;width:100%">
    <tr style="background:#f3f6f3;text-align:left">
      <th style="padding:6px 8px">Metric</th><th style="padding:6px 8px">Device</th>
      <th style="padding:6px 8px;text-align:right">Typical (p75)</th><th style="padding:6px 8px">Rating</th>
      <th style="padding:6px 8px;text-align:right">Good / Poor visits</th><th style="padding:6px 8px;text-align:right">Visits</th>
      <th style="padding:6px 8px">vs previous week</th>
    </tr>${rows.join("")}</table>`;
}

function poorPagesList(topPoor) {
  if (!topPoor.length) return "<p>No pages had poor Core Web Vitals visits. 🎉</p>";
  return `<ol>${topPoor
    .map(([k, count]) => {
      const [name, path] = k.split(" ");
      return `<li><a href="${esc(SITE + path)}">${esc(path)}</a> — ${esc(NAMES[name] || name)}: ${count} poor visit${count === 1 ? "" : "s"}</li>`;
    })
    .join("")}</ol>`;
}

const FOOTER = `<p style="color:#666;font-size:12px;margin-top:24px">
  "Typical (p75)" means 75% of visits were this fast or faster; this is the value Google uses.
  Good thresholds: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1. Data is anonymous and comes from real
  visitors' browsers via /api/vitals. Pages are the page the visitor first landed on.</p>`;

function wrap(title, inner) {
  return `<div style="font-family:Segoe UI,Arial,sans-serif;color:#1a1a1a;max-width:820px">
    <h2 style="color:#1c3a1c;margin:0 0 4px">${esc(title)}</h2>${inner}${FOOTER}</div>`;
}

async function checkAlerts(minSamples) {
  const date = manilaDate(1);
  const problems = [];
  for (const name of CORE) {
    for (const device of DEVICES) {
      const s = summarize(name, [await redis.hgetall(dayKey(date, name, device))]);
      const flagKey = `vitals:alerted:${name}:${device}`;
      if (s.rating === "good") await redis.del(flagKey); // re-arm after recovery
      if (s.rating !== "poor" || s.n < minSamples) continue;
      // Alert once per 7 days for the same metric + device.
      const fresh = await redis.set(flagKey, date, { nx: true, ex: 7 * 86400 });
      if (fresh) problems.push({ name, device, s });
    }
  }
  if (!problems.length) return null;

  const pages = await redis.hgetall(`vitals:${date}:poorpages`);
  const topPoor = Object.entries(pages || {})
    .map(([k, v]) => [k, Number(v)])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  const items = problems
    .map(
      ({ name, device, s }) =>
        `<li><b>${NAMES[name]}</b> on <b>${device}</b>: typical ${formatValue(name, s.p75)} (${badge("poor")}),
         ${pct(s.poor, s.n)} of ${s.n} visits were poor.</li>`
    )
    .join("");
  return {
    subject: `⚠️ ASPAC website speed alert — ${problems.map((p) => `${p.name} ${p.device}`).join(", ")} poor on ${date}`,
    html: wrap(
      `Website speed alert for ${date}`,
      `<p>Real visitors had a poor experience yesterday:</p><ul>${items}</ul>
       <h3>Pages with the most poor visits</h3>${poorPagesList(topPoor)}
       <p>Common causes: a newly added large image or video, a slow third-party script, or a slow API/server.
       You won't get another alert for the same problem for 7 days; it re-arms once the metric is good again.</p>`
    ),
  };
}

async function weeklySummary(minSamples) {
  const week = await loadRange(1, 7);
  const prev = await loadRange(8, 14);
  const from = week.dates[week.dates.length - 1];
  const to = week.dates[0];

  const worst = CORE.flatMap((n) => DEVICES.map((d) => week.data[n][d].rating)).filter(Boolean);
  const overall = !worst.length ? null : worst.includes("poor") ? "poor" : worst.includes("ni") ? "ni" : "good";

  return {
    subject: `ASPAC website speed — weekly summary ${from} to ${to}: ${overall ? LABELS[overall] : "no data"}`,
    html: wrap(
      `Weekly website speed summary`,
      `<p style="margin-top:0;color:#444">${from} to ${to} (Manila time). Overall: ${badge(overall)}</p>
       ${metricTable(week, prev, minSamples)}
       <h3>Pages with the most poor visits this week</h3>${poorPagesList(week.topPoor)}
       <h3>What moved (poor visual stability)</h3>
       <p style="color:#444;margin-top:0">The page element that shifted the most during poor-CLS visits, as a CSS selector.</p>
       ${shiftTargetsList(week.topShifts)}`
    ),
  };
}

module.exports = async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("vitals-report: CRON_SECRET is not set.");
    return res.status(500).json({ ok: false });
  }
  if (req.headers.authorization !== `Bearer ${secret}`) return res.status(401).end();
  if (!redis) return res.status(500).json({ ok: false, error: "Redis not configured" });

  const to = parseRecipients(process.env.VITALS_REPORT_TO);
  const from = process.env.MAIL_FROM || "no-reply@aspacbank.com";
  const minSamples = Number(process.env.VITALS_MIN_SAMPLES) || 50;
  if (!to.length) return res.status(500).json({ ok: false, error: "VITALS_REPORT_TO not set" });

  try {
    const sent = [];
    const alert = await checkAlerts(minSamples);
    if (alert) {
      await sendMail({ from, to, ...alert });
      sent.push("alert");
    }

    // Monday in Manila (cron runs at 08:00 Manila), or forced for testing.
    const manilaDay = new Date(Date.now() + 8 * 3600 * 1000).getUTCDay();
    const forceWeekly = String(req.query?.weekly || "") === "1";
    if (manilaDay === 1 || forceWeekly) {
      await sendMail({ from, to, ...(await weeklySummary(minSamples)) });
      sent.push("weekly");
    }

    return res.status(200).json({ ok: true, sent });
  } catch (err) {
    console.error("vitals-report error:", err);
    return res.status(500).json({ ok: false });
  }
};
