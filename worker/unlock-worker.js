/*
 * Draft Cloudflare Worker for Own Chickens premium unlock. Not deployed.
 *
 * The browser POSTs { "license_key": "..." }. This Worker checks that key
 * with Gumroad, then returns HTML that lives in Worker KV or a Worker secret.
 * Do not put the product id, a license key, or the paid HTML in this file.
 *
 * Env:
 *   GUMROAD_PRODUCT_ID   Gumroad product id (secret or var, not committed)
 *   PREMIUM_KV           KV namespace. Key "seasonal-jobs" holds the content.
 *   PREMIUM_HTML         Optional secret used when the KV key is empty.
 *
 * KV / secret value, one of:
 *   {"sections":{"daily-jobs":"<p>…</p>","weekly-jobs":"<p>…</p>","spring":"<p>…</p>","summer":"<p>…</p>","fall":"<p>…</p>","winter":"<p>…</p>"}}
 *   {"html":"<h2>…</h2><p>…</p>"}
 *   or an HTML string. The browser sanitizes it again.
 *
 * CORS allows only https://ownchickens.com.
 */

const ALLOWED_ORIGIN = "https://ownchickens.com";
const GUMROAD_VERIFY = "https://api.gumroad.com/v2/licenses/verify";
const KV_KEY = "seasonal-jobs";
const MAX_BODY = 2000;
const MAX_CONTENT = 200000;

function corsHeaders(origin) {
  if (origin !== ALLOWED_ORIGIN) return {};
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    Vary: "Origin",
  };
}

function jsonResponse(request, status, body) {
  const headers = Object.assign(
    {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
    corsHeaders(request.headers.get("Origin"))
  );
  return new Response(JSON.stringify(body), { status, headers });
}

function keyShapeOk(key) {
  return typeof key === "string" && /^[A-Za-z0-9-]{8,80}$/.test(key);
}

function purchaseDisqualified(purchase) {
  if (!purchase || typeof purchase !== "object") return false;
  return (
    purchase.refunded === true ||
    purchase.disputed === true ||
    purchase.chargebacked === true ||
    purchase.cancelled === true ||
    purchase.ended === true
  );
}

function payloadFromStored(stored) {
  const text = String(stored || "");
  if (!text.trim() || text.length > MAX_CONTENT) return null;
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) {
    let data;
    try {
      data = JSON.parse(trimmed);
    } catch (err) {
      return null;
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    const payload = { ok: true };
    if (typeof data.html === "string" && data.html.trim()) payload.html = data.html;
    if (data.sections && typeof data.sections === "object" && !Array.isArray(data.sections)) {
      const sections = {};
      for (const name of Object.keys(data.sections)) {
        const value = data.sections[name];
        if (typeof value === "string" && value.trim() && /^[a-z0-9-]{1,40}$/.test(name)) {
          sections[name] = value;
        }
      }
      if (Object.keys(sections).length) payload.sections = sections;
    }
    return payload.html || payload.sections ? payload : null;
  }
  return { ok: true, html: text };
}

async function loadPremium(env) {
  const kv = env && env.PREMIUM_KV;
  if (kv && typeof kv.get === "function") {
    const stored = await kv.get(KV_KEY);
    if (typeof stored === "string" && stored.trim()) return stored;
  }
  if (env && typeof env.PREMIUM_HTML === "string" && env.PREMIUM_HTML.trim()) {
    return env.PREMIUM_HTML;
  }
  return "";
}

async function readLicenseKey(request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY) return "";
  let data;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    return "";
  }
  if (!data || typeof data !== "object") return "";
  return String(data.license_key || "").trim();
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    if (origin !== ALLOWED_ORIGIN) {
      return jsonResponse(request, 403, { ok: false, code: "unavailable" });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
          Vary: "Origin",
          "Cache-Control": "no-store",
        },
      });
    }

    if (request.method !== "POST") {
      return jsonResponse(request, 405, { ok: false, code: "unavailable" });
    }

    const licenseKey = await readLicenseKey(request);
    if (!keyShapeOk(licenseKey)) {
      return jsonResponse(request, 400, { ok: false, code: "invalid" });
    }

    const productId = String((env && env.GUMROAD_PRODUCT_ID) || "").trim();
    if (!productId) {
      return jsonResponse(request, 503, { ok: false, code: "unavailable" });
    }

    let gumroadResponse;
    try {
      gumroadResponse = await fetch(GUMROAD_VERIFY, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: new URLSearchParams({
          product_id: productId,
          license_key: licenseKey,
          increment_uses_count: "false",
        }),
      });
    } catch (err) {
      return jsonResponse(request, 502, { ok: false, code: "unavailable" });
    }

    let gumroad;
    try {
      gumroad = await gumroadResponse.json();
    } catch (err) {
      return jsonResponse(request, 502, { ok: false, code: "unavailable" });
    }

    if (!gumroad || gumroad.success !== true || purchaseDisqualified(gumroad.purchase)) {
      return jsonResponse(request, 403, { ok: false, code: "invalid" });
    }

    const stored = await loadPremium(env);
    const payload = payloadFromStored(stored);
    if (!payload) {
      return jsonResponse(request, 503, { ok: false, code: "unavailable" });
    }
    return jsonResponse(request, 200, payload);
  },
};
