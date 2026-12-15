# Website Speed Monitoring and Accessibility Updates

Live on www.aspacbank.com since **2026-11-27** (commits `176199f` to `2dfc16b` on `master`).

This document covers:

1. [What was added](#1-what-was-added)
2. [How the speed data is collected](#2-how-the-speed-data-is-collected)
3. [How to read the weekly email](#3-how-to-read-the-weekly-email)
4. [Configuration](#4-configuration)
5. [Operations and troubleshooting](#5-operations-and-troubleshooting)

---

## 1. What was added

### 1.1 Accessibility and speed fixes

| Area           | Change                                                                                                                                                         | Reason                                                            |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Brand green    | Text and buttons use `#3a7a38` (Tailwind `primary` / `aspac-green`). The original `#459243` is kept as `brand` for decoration only.                            | `#459243` on white failed the WCAG 2.1 AA contrast ratio (4.5:1). |
| Keyboard focus | Visible `ring-primary` / `ring-gray-900` focus rings, with `ring-offset-2` on green buttons.                                                                   | Focus rings were too faint to see.                                |
| Moving content | Hero slideshow has a pause/play button and pauses on hover. The news ticker pauses on hover or focus. Animation is off for users with "reduce motion" enabled. | WCAG 2.2.2 (Pause, Stop, Hide).                                   |
| Contact dialog | Focus stays inside the dialog and **Esc** closes it.                                                                                                           | Keyboard and screen-reader support.                               |
| Images         | Recompressed: branch photos 9.3 MB → 2.2 MB, page photos 4.7 MB → 0.65 MB, balance sheet 2.3 MB → 0.74 MB.                                                     | Faster loading (LCP), especially on mobile data.                  |
| Image sizes    | `width` / `height` set on 25 images.                                                                                                                           | Prevents layout shift (CLS) while images load.                    |
| Videos         | Load only when scrolled into view; no autoplay with reduced motion.                                                                                            | Saves data on first load.                                         |
| Hero image     | Preloaded with `fetchpriority="high"`.                                                                                                                         | Faster LCP on the homepage.                                       |
| Ticker link    | External links open in a new tab.                                                                                                                              | The Google Maps link opened the 404 page.                         |
| Page loading placeholder | The placeholder shown while a lazy-loaded page downloads is a full screen tall (`App.tsx`, was half a screen). Added 2026-12. | The footer appeared mid-screen on phones and then jumped down when the page arrived, causing poor mobile CLS (0.47) on /branches, /loans and other lazy pages. |

### 1.2 Inquire Now (APDS) form fix

- Since commit `228c831` (Nov 6), the form posted to `/api/v1/loan-applications` on the website itself, which returned 404. Every submission failed.
- The form now posts to **`/api/submit`** (Vercel function), which verifies Cloudflare Turnstile and emails the application to `MAIL_TO`.
- When the loan API is ready, set `REACT_APP_LOAN_API_URL` in Vercel and the form switches to it with no code change. See `src/components/ApplyNowModal.tsx`.

### 1.3 Speed monitoring (new)

| File                     | Role                                                                            |
| ------------------------ | ------------------------------------------------------------------------------- |
| `src/reportWebVitals.ts` | Measures speed in visitors' browsers and sends it to `/api/vitals`.             |
| `api/vitals.js`          | Validates measurements and adds them to daily totals in Redis.                  |
| `api/vitals-report.js`   | Sends the weekly summary and alert emails.                                      |
| `api/_lib/vitals.js`     | Metric thresholds, storage keys, p75 calculation.                               |
| `api/_lib/graphMail.js`  | Sends email through Microsoft Graph.                                            |
| `api/_lib/redis.js`      | Shared Upstash Redis client. Accepts `UPSTASH_REDIS_REST_*` or `KV_REST_API_*`. |
| `api/_lib/clientIp.js`   | Visitor IP for rate limiting. Uses Cloudflare's `CF-Connecting-IP`.             |
| `vercel.json` → `crons`  | Runs `/api/vitals-report` daily at 00:00 UTC (08:00 Manila).                    |

### 1.4 Security and configuration cleanup

- `.env.production` (contained a real secret) is no longer tracked in Git. All `.env*` files are ignored except `.env.example`.
- `.env.example` lists every variable name the code uses, with no values.
- Secrets in Vercel are stored as **Secret** type, which can't be viewed after saving.
- Form rate limiting (`/api/submit`) now uses Redis, shared across all Vercel instances.

---

## 2. How the speed data is collected

```
Visitor opens a page on www.aspacbank.com
   │  ① Browser measures five metrics (Google's web-vitals library, v4)
   ▼
Visitor leaves the page or switches tab
   │  ② One small message → POST /api/vitals (navigator.sendBeacon)
   ▼
/api/vitals validates and adds it to the day's counters
   │  ③ Stored in Upstash Redis, kept 60 days
   ▼
Vercel Cron, every day 08:00 Manila → /api/vitals-report
   │  ④ Mondays: weekly summary. Any day: alert if a core metric is poor
   ▼
Email via Microsoft Graph, MAIL_FROM → VITALS_REPORT_TO
```

### ① What is measured

| Metric                               | Meaning                                                      | Good     | Poor     |
| ------------------------------------ | ------------------------------------------------------------ | -------- | -------- |
| **LCP**: Loading                     | Time until the main image or text block is shown             | ≤ 2.5 s  | > 4 s    |
| **INP**: Responsiveness              | Delay between a tap or click and the screen updating         | ≤ 200 ms | > 500 ms |
| **CLS**: Visual stability            | How much content moves unexpectedly (score; 0 = no movement) | ≤ 0.1    | > 0.25   |
| FCP: First content _(diagnostic)_    | Time until anything is shown                                 | ≤ 1.8 s  | > 3 s    |
| TTFB: Server response _(diagnostic)_ | Time until the server starts responding                      | ≤ 0.8 s  | > 1.8 s  |

LCP, INP and CLS are Google's **Core Web Vitals**, which are used in search ranking. Values between Good and Poor are rated "Needs improvement". Thresholds come from <https://web.dev/articles/vitals>.

### ② What each visit sends

```json
{
  "path": "/branches",
  "device": "mobile",
  "metrics": [
    { "name": "LCP", "value": 3120 },
    { "name": "CLS", "value": 0.31 }
  ]
}
```

- **path**: the page the visitor _landed on_, without the query string.
- **device**: `mobile` if the screen is 767 px wide or less, otherwise `desktop`.
- **target** (CLS only): a short CSS selector of the element that moved the most, for example `footer.relative>div.relative`. Produced by the web-vitals attribution build. It contains tag and class names only, never page text or user data.
- One message per page visit, sent when the page is hidden. CLS and INP keep only their final value.
- **Not sent:** cookies, names, visitor IDs, user agents, or query strings.
- Data is only sent from production builds.

### ③ What `/api/vitals` does

1. Accepts only `POST` from `www.aspacbank.com`, `aspacbank.com` or `*.vercel.app`. Other origins get 403.
2. Validates the path, device and metric values. Invalid input gets 400.
3. Rate limits to 20 messages per minute per visitor. The IP is hashed into a 60-second key and never stored.
4. Rates each value on the server, and increments these Redis counters:

| Key                               | Fields                                                                    |
| --------------------------------- | ------------------------------------------------------------------------- |
| `vitals:<date>:<METRIC>:<device>` | `n` (visits), `good` / `ni` / `poor` (counts), `b<i>` (histogram buckets) |
| `vitals:<date>:poorpages`         | `"<METRIC> <path>"` → number of poor visits                               |
| `vitals:<date>:clstargets`        | `"<path> <selector>"` → number of poor-CLS visits where that element moved the most |

Dates are Manila calendar days (UTC+8). Only totals are stored, never individual visits. Keys expire after 60 days.

Histogram bucket widths: LCP and FCP 100 ms, INP 25 ms, CLS 0.01, TTFB 50 ms.

### ④ What `/api/vitals-report` does

Called daily by Vercel Cron with `Authorization: Bearer <CRON_SECRET>`.

- **Alert check (every day):** for yesterday, if any core metric on a device is rated Poor **and** has at least `VITALS_MIN_SAMPLES` visits (default 50), send an alert. Each problem alerts at most once per 7 days, and the flag clears when the metric recovers.
- **Weekly summary (Mondays, Manila time):** totals for the last 7 days (Monday to Sunday) compared with the 7 days before, the pages with the most poor visits, and the elements that moved most during poor-CLS visits.

---

## 3. How to read the weekly email

| Column                              | Meaning                                                                                                                                                                      |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Typical (p75)**                   | 75% of visits were this fast or faster. This is the value Google uses. Estimated from the histogram's bucket upper edge, so it can be pessimistic by up to one bucket width. |
| **Rating**                          | The p75 value compared with the thresholds in section 2 ①.                                                                                                                   |
| **Good / Poor visits**              | Share of individual visits rated Good and Poor. The remainder is "Needs improvement".                                                                                        |
| **(few visits)**                    | The row has fewer than `VITALS_MIN_SAMPLES` (50) visits and isn't reliable yet.                                                                                              |
| **Visits**                          | Number of measured visits for that metric and device.                                                                                                                        |
| **vs previous week**                | Change in p75 compared with the week before.                                                                                                                                 |
| **Pages with the most poor visits** | Landing pages with the most Poor-rated visits, by metric.                                                                                                                    |
| **What moved (poor visual stability)** | For poor-CLS visits, the element that shifted the most, as a CSS selector, with its page and count. Match the tag and class names to find it in the code. |

**Overall rating:** the worst rating among the core metrics (LCP, INP, CLS) on either device.

**Caution with small samples:** the first report (2026-11-23 to 2026-11-29) covered about 3 days and 2–32 visits per row, including test visits. Use at least one full week of data before acting.

---

## 4. Configuration

Set in **Vercel → project `aspacbank-wesbite` → Settings → Environment Variables**. This project serves www.aspacbank.com. Names only are listed in `.env.example`.

| Variable                                                    | Type              | Used by                       | Purpose                                                                            |
| ----------------------------------------------------------- | ----------------- | ----------------------------- | ---------------------------------------------------------------------------------- |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN`                      | Secret            | vitals, vitals-report, submit | Upstash Redis. Added automatically by the Upstash integration (`aspacbank-redis`). |
| `VITALS_REPORT_TO`                                          | Config            | vitals-report                 | Recipients of the summary and alerts. Comma or semicolon separated.                |
| `CRON_SECRET`                                               | Secret            | vitals-report                 | Authenticates the cron call. Vercel sends it automatically.                        |
| `VITALS_MIN_SAMPLES`                                        | Config (optional) | vitals-report                 | Minimum visits before a row is trusted or an alert fires. Default 50.              |
| `MAIL_FROM`                                                 | Config            | submit, vitals-report         | Sending mailbox.                                                                   |
| `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` | Config / Secret   | submit, vitals-report         | Microsoft Graph app used to send email.                                            |
| `MAIL_TO`                                                   | Config            | submit                        | Recipient of Inquire Now applications.                                             |
| `TURNSTILE_SECRET_KEY`                                      | Secret            | submit                        | Cloudflare Turnstile verification.                                                 |
| `REACT_APP_TURNSTILE_SITE_KEY`                              | Config            | Front end (build time)        | Turnstile widget.                                                                  |
| `REACT_APP_LOAN_API_URL`                                    | Config (optional) | Front end (build time)        | When set, Inquire Now posts to the loan API instead of `/api/submit`.              |
| `GENERATE_SOURCEMAP`                                        | Config            | Build                         | Keep `false` so readable source code isn't published.                              |

**Notes**

- Only `aspacbank-wesbite` has `CRON_SECRET`. The other Vercel projects that deploy this repo (`aspacbank`, `aspacbank2`, `aspacbank-3v7f`) also run the cron, but it stops immediately without the secret. Don't add `CRON_SECRET` to them, or the summary is sent more than once.
- Changes to environment variables take effect only after a redeploy.
- The Hobby plan allows one cron run per day, and the exact time varies within the hour.

---

## 5. Operations and troubleshooting

### Send the weekly summary manually

PowerShell (use `curl.exe`, not `curl`):

```powershell
curl.exe -H "Authorization: Bearer <CRON_SECRET>" "https://www.aspacbank.com/api/vitals-report?weekly=1"
```

Expected response: `{"ok":true,"sent":["weekly"]}`. Don't paste the secret into chats, tickets or documents.

### Responses

| Response                         | Meaning                                | Fix                                                                                    |
| -------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------- |
| `401`                            | Missing or wrong secret.               | Check `CRON_SECRET`. If lost, set a new value in Vercel and redeploy.                  |
| `500` `{"ok":false}`             | `CRON_SECRET` not set in this project. | Add it and redeploy.                                                                   |
| `500` `Redis not configured`     | Redis variables missing.               | Connect `aspacbank-redis` under Storage, then redeploy.                                |
| `500` `VITALS_REPORT_TO not set` | No recipients.                         | Add the variable and redeploy.                                                         |
| No email, but `ok:true`          | Graph or mailbox issue.                | Check Vercel Logs for `/api/vitals-report` and the Azure app's `Mail.Send` permission. |

### Check that data is being collected

- Vercel → `aspacbank-wesbite` → **Logs**, filter by `/api/vitals`. Requests return `204`. The endpoint also returns `204` when storage fails (so visitors never see errors), so look for logged error messages too.
- Upstash console (Storage → `aspacbank-redis` → Open in Upstash → Data Browser): keys like `vitals:2026-12-01:LCP:mobile`.

### Known limitations

- Previews on `*.vercel.app` can't pass Cloudflare Turnstile (error 110200), so Inquire Now can't be tested there.
- Preview visits also send speed data into the same Redis database, which adds a few samples.
- Paths are recorded exactly as visited, so `/branches` and `/branches/` appear separately.
- Element attribution is recorded for CLS only. For slow loading (LCP) the report shows the page but not which element was slow.
- iPhone Safari doesn't report CLS or INP, so those rows mostly reflect Android and desktop visitors and have fewer visits than LCP, FCP and TTFB.
