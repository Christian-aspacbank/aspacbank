// Shared Upstash Redis client (null when not configured).
// Accepts both naming schemes: UPSTASH_REDIS_REST_* (Upstash console) and
// KV_REST_API_* (added automatically by the Vercel Marketplace integration).
const { Redis } = require("@upstash/redis");

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

module.exports = url && token ? new Redis({ url, token }) : null;
