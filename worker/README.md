# Premium unlock Worker (draft)

This directory is a draft Cloudflare Worker. It is not deployed. Jekyll excludes `worker/` in `_config.yml`, so GitHub Pages does not publish it.

The Worker checks a Gumroad license, then returns the paid "Monthly and seasonal jobs" HTML. That HTML is not in this repository. Do not commit it, a Gumroad product id, a license key, or a `.dev.vars` file.

## What the site does

`seasonal-jobs.html` shows the title, a short intro, the section headings, and blurred lorem-ipsum filler. The filler is not the job list.

`seasonal-jobs.js` (a blocking script before the GoatCounter tag):

- Reads `?key=` (a Gumroad redirect), puts it in the license field, then removes it with `history.replaceState` before GoatCounter can see the query string.
- POSTs `{ "license_key": "..." }` to `UNLOCK_ENDPOINT` when that constant is an `https` URL.
- If `UNLOCK_ENDPOINT` is empty or not an `https` URL, the page says "Unlock isn't live yet." and does not call the network.
- On success, sanitizes the returned HTML (text plus `p`, `br`, `ul`, `ol`, `li`, `strong`, `em`, `b`, `i`, `h2`, `h3`, `h4`, `a`, `blockquote`) and replaces the filler.
- Saves a working key in `localStorage` under **`ownchickens.premiumLicenseKey`** so a returning buyer stays unlocked. "Forget my key on this device" deletes that item.

`UNLOCK_ENDPOINT` in `seasonal-jobs.js` is empty on purpose. `UNLOCK_CONNECT_ORIGIN` in `tools/layout.py` is empty too, so the Content-Security-Policy `connect-src` does not list a placeholder host.

## HTTP API

Browser `POST` with `Content-Type: application/json` and `Origin: https://ownchickens.com`:

```json
{ "license_key": "XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX" }
```

Success:

```json
{ "ok": true, "sections": { "daily-jobs": "<p>…</p>", "weekly-jobs": "<p>…</p>", "spring": "<p>…</p>", "summer": "<p>…</p>", "fall": "<p>…</p>", "winter": "<p>…</p>" } }
```

`sections` replaces the filler under the matching heading. The slot names are `daily-jobs`, `weekly-jobs`, `spring`, `summer`, `fall`, and `winter`.

Or one fragment, which replaces the whole locked block:

```json
{ "ok": true, "html": "<h2>…</h2><p>…</p>" }
```

Failure codes (no license key and no Gumroad purchase object in the body):

| HTTP | `code` | When |
| --- | --- | --- |
| 400 | `invalid` | Missing or malformed key |
| 403 | `invalid` | Gumroad rejected the key, or the purchase is refunded, disputed, chargebacked, cancelled, or ended |
| 403 | `unavailable` | `Origin` is not `https://ownchickens.com` |
| 503 | `unavailable` | `GUMROAD_PRODUCT_ID` is unset, or the KV/secret content is missing |
| 502 | `unavailable` | Gumroad could not be reached or did not return JSON |

`OPTIONS` is answered for `https://ownchickens.com` only. Other origins are not given CORS headers.

The Gumroad call is `POST https://api.gumroad.com/v2/licenses/verify` with form fields `product_id`, `license_key`, and `increment_uses_count=false` (opening the page does not burn a use). The buyer email and the rest of the purchase object are not returned to the browser and are not logged.

## Content in KV or a secret

Prefer a KV namespace bound as `PREMIUM_KV`. Put the JSON (or an HTML string) at key `seasonal-jobs`.

If that key is empty, the Worker uses the secret `PREMIUM_HTML`.

Example shape only. This is placeholder filler, not the job list. Keep the real file off this repo:

```json
{
  "sections": {
    "daily-jobs": "<p>Placeholder filler. Lorem ipsum dolor sit amet.</p>",
    "weekly-jobs": "<p>Placeholder filler. Lorem ipsum dolor sit amet.</p>",
    "spring": "<p>Placeholder filler. Lorem ipsum dolor sit amet.</p>",
    "summer": "<p>Placeholder filler. Lorem ipsum dolor sit amet.</p>",
    "fall": "<p>Placeholder filler. Lorem ipsum dolor sit amet.</p>",
    "winter": "<p>Placeholder filler. Lorem ipsum dolor sit amet.</p>"
  }
}
```

## When you are ready to deploy

Do not deploy this from the draft. Copy a Wrangler config outside the published site, for example:

```toml
name = "ownchickens-unlock"
main = "unlock-worker.js"
compatibility_date = "2026-12-01"

# npx wrangler secret put GUMROAD_PRODUCT_ID
# Do not write the product id into this file.

[[kv_namespaces]]
binding = "PREMIUM_KV"
id = "REPLACE_WITH_NAMESPACE_ID"
```

Then, from a checkout that is allowed to deploy:

```sh
npx wrangler kv namespace create PREMIUM_KV
npx wrangler secret put GUMROAD_PRODUCT_ID
npx wrangler kv key put --binding=PREMIUM_KV seasonal-jobs --path ./seasonal-jobs.json
npx wrangler deploy
```

`seasonal-jobs.json` in that last command is a local file. Do not commit it. `worker/.dev.vars` and `.wrangler/` are gitignored.

Point Gumroad's after-purchase redirect at:

`https://ownchickens.com/seasonal-jobs.html?key=` plus the license key.

The page reads the `key` parameter and strips it from the address bar.

## Turn the page on

1. Set `UNLOCK_ENDPOINT` in `seasonal-jobs.js` to the Worker `https` URL.
2. Set `UNLOCK_CONNECT_ORIGIN` in `tools/layout.py` to that origin only (`https://host`, no path).
3. Run `python3 tools/sync_layout.py` so `connect-src` allows that host.
4. Remove `<meta name="robots" content="noindex">` when the page should be indexed, and drop `seasonal-jobs.html` from `SITEMAP_WHILE_NOINDEX` in `tools/build_sitemap.py` (the normal sitemap rule will keep the URL).
5. Add the nav, footer, or guides link in a later change. It is intentionally unlisted until then.

Until step 1, the Buy button stays `href="#gumroad-starter-tba"` and the price shown on the page is $9.99.
