import type { Metric } from "web-vitals";
import type { CLSMetricWithAttribution } from "web-vitals/attribution";

// `target`: for CLS only, a short CSS selector of the element that moved the
// most (from web-vitals' attribution build). No text or user data.
type Sample = { name: Metric["name"]; value: number; target?: string };

/**
 * Real-visitor Core Web Vitals (web-vitals v4: LCP, INP, CLS, FCP, TTFB).
 *
 * - With a callback, every metric is passed to it (handy in development:
 *   `reportWebVitals(console.log)`).
 * - Without one, in production builds, metrics are batched and sent once, when
 *   the page is hidden or closed, to /api/vitals using navigator.sendBeacon.
 *   Only anonymous numbers, the landing-page path, and "mobile"/"desktop" are
 *   sent. No cookies, IDs, query strings, or personal data.
 */
const reportWebVitals = (onPerfEntry?: (metric: Metric) => void) => {
  const send = onPerfEntry ?? (process.env.NODE_ENV === "production" ? beaconSender() : null);
  if (!send) return;

  import("web-vitals/attribution").then(({ onCLS, onINP, onLCP, onFCP, onTTFB }) => {
    onCLS(send);
    onINP(send);
    onLCP(send);
    onFCP(send);
    onTTFB(send);
  });
};

function beaconSender() {
  if (typeof navigator === "undefined" || !navigator.sendBeacon) return null;

  // Metrics describe the page the visitor landed on (LCP/CLS are measured
  // for the initial load), so record that path rather than later SPA routes.
  const path = window.location.pathname;
  const device = window.matchMedia("(max-width: 767px)").matches ? "mobile" : "desktop";
  const queue = new Map<string, Sample>();

  const flush = () => {
    if (!queue.size) return;
    const body = JSON.stringify({ path, device, metrics: Array.from(queue.values()) });
    queue.clear();
    try {
      navigator.sendBeacon("/api/vitals", new Blob([body], { type: "application/json" }));
    } catch {
      /* never break the page over analytics */
    }
  };

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  window.addEventListener("pagehide", flush);

  // Keep only the latest value per metric (CLS/INP update during the visit).
  return (metric: Metric) => {
    const sample: Sample = { name: metric.name, value: metric.value };
    if (metric.name === "CLS") {
      const target = (metric as CLSMetricWithAttribution).attribution?.largestShiftTarget;
      if (target) sample.target = target.slice(0, 120);
    }
    queue.set(metric.name, sample);
  };
}

export default reportWebVitals;
