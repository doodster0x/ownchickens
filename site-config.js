/*
 * Own Chickens site configuration. This is the ONE place to plug in
 * third-party services. GoatCounter is configured in each page head; the
 * rest is blank and the site works normally while it is blank. See README.md "Configuration".
 */
window.OWN_CHICKENS_CONFIG = {
  affiliates: {
    // TODO(Amazon Associates): add your Associates tracking ID, e.g. "ownchickens-20".
    // While empty, Amazon links are plain search links with no tracking.
    amazonTag: "",
  },

  analytics: {
    // GoatCounter (privacy-friendly, no cookies, and it does not use local
    // storage) is added directly to the <head> of every page (see
    // tools/sync_layout.py), so nothing is needed here. The only local
    // storage on this site is a buyer's premium license key, and only after
    // they unlock: ownchickens.premiumLicenseKey in seasonal-jobs.js.
    // 404.html counts as /404 instead of the missing URL. Leave provider
    // empty to avoid counting visits twice. This loader
    // remains for trying another provider instead (remove the GoatCounter
    // tag first):
    //   Plausible:   provider "plausible",   scriptSrc "https://plausible.io/js/script.js"
    //   Cloudflare Web Analytics: provider "cloudflare",
    //                scriptSrc "https://static.cloudflareinsights.com/beacon.min.js",
    //                cloudflareToken "YOUR_TOKEN"
    provider: "",
    scriptSrc: "",
    domain: "ownchickens.com",
    goatcounterEndpoint: "",
    cloudflareToken: "",
  },

  corrections: {
    // "Report a correction" and "Suggest this city for verification" open this
    // Google Form (not a Sheet, and not GitHub). script.js prefills cityField
    // from data-correction and pageField from the canonical URL. An unverified
    // ZIP prefills cityField with "Suggest for verification: City, ST (ZIP #####)"
    // and pageField with the current page URL, including ?zip= when the lookup set it.
    // zip-lookup.js calls the same correctionFormUrl helper.
    formUrl: "https://docs.google.com/forms/d/e/1FAIpQLSfeKAgc_Ygk5JD1HukCmLEK2rX2bShZrj4eB3xPDtbqC4N3iA/viewform",
    cityField: "entry.2005206954",
    pageField: "entry.921637805",
    // TODO(optional): set a monitored inbox, e.g. "rules@ownchickens.com", to
    // use email instead of the form.
    email: "",
  },
};
