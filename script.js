const CONFIG = window.OWN_CHICKENS_CONFIG || {};
const lawForm = document.querySelector("#lawForm");
const cityInput = document.querySelector("#cityInput");
const zipInput = document.querySelector("#zipInput");
const resultsTitle = document.querySelector("#resultsTitle");
const resultsHint = document.querySelector("#resultsHint");
const resultLinks = document.querySelector("#resultLinks");
const navToggle = document.querySelector(".nav-toggle");
const mainNav = document.querySelector("#mainNav");
let localLawRecords = [];

const clean = (value) => value.trim().replace(/\s+/g, " ");
const normalizePlace = (value) =>
  clean(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/^st\s+/, "saint ")
    .replace(/^city of\s+/, "");
const normalizeZip = (value) => clean(value).replace(/\D/g, "").slice(0, 5);
const query = (...parts) => encodeURIComponent(parts.filter(Boolean).join(" "));
const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);

/* ---------- Local law finder ---------- */

function buildFallbackLinks(city, zip) {
  return [
    {
      label: "Official city or town website search",
      detail: "Best first stop for permits, animal control pages, and backyard hen ordinances.",
      href: `https://www.google.com/search?q=${query("site:.gov", city, zip, "backyard chickens permit ordinance hens")}`,
    },
    {
      label: "Municipal code search",
      detail: "Searches Municode, a common host for city ordinances and animal codes.",
      href: `https://library.municode.com/search?query=${query(city, zip, "chickens hens fowl livestock")}`,
    },
    {
      label: "American Legal code search",
      detail: "Another common code-library source for local ordinances.",
      href: `https://codelibrary.amlegal.com/search?query=${query(city, zip, "chickens hens fowl")}`,
    },
    {
      label: "County permit and animal rules search",
      detail: "Useful when county zoning or animal control applies outside city limits.",
      href: `https://www.google.com/search?q=${query("site:.gov", city, zip, "county backyard chickens permit animal ordinance")}`,
    },
    {
      label: "State agriculture and extension sources",
      detail: "Helpful for disease reporting, poultry health, and state-level ownership guidance.",
      href: `https://www.google.com/search?q=${query("site:.edu OR site:.gov", city, zip, "extension backyard poultry chickens")}`,
    },
    {
      label: "Broad official-source check",
      detail: "Use this to catch city PDFs, council minutes, FAQs, and animal-services pages.",
      href: `https://www.google.com/search?q=${query(city, zip, "backyard chickens rooster coop setback permit site:.gov OR site:.us")}`,
    },
  ];
}

function findLawRecord(city, zip) {
  const normalizedCity = normalizePlace(city);
  const normalizedZip = normalizeZip(zip);
  const byName = localLawRecords.filter((record) => {
    const names = [record.city, ...(record.aliases || [])].map(normalizePlace);
    return names.includes(normalizedCity);
  });
  // Exact ZIP match first, then ZIP prefix (first 3 digits) to tell apart
  // same-named cities in different states.
  return (
    byName.find((record) => (record.zipCodes || []).includes(normalizedZip)) ||
    byName.find((record) => (record.zipPrefixes || []).some((prefix) => normalizedZip.startsWith(prefix)))
  );
}

function addLink(link) {
  const anchor = document.createElement("a");
  anchor.href = link.href;
  if (!link.internal) {
    anchor.target = "_blank";
    anchor.rel = "noopener";
  }
  anchor.innerHTML = `<strong>${escapeHtml(link.label)}</strong><span>${escapeHtml(link.detail)}</span>`;
  resultLinks.append(anchor);
}

function correctionHref(record) {
  const corrections = CONFIG.corrections || {};
  const label = record ? `${record.city}, ${record.state}` : "local rules";
  const email = (corrections.email || "").trim();
  if (email) {
    return `mailto:${email}?subject=${encodeURIComponent(`Law correction: ${label}`)}`;
  }
  return correctionFormUrl(label, livePageUrl());
}

function renderRecord(record, city, zip) {
  resultsTitle.textContent = `${record.city}, ${record.state} chicken rules`;
  resultsHint.textContent = `Database match for ${city} ${zip}. Source checked ${record.sourceLastChecked}. ZIP codes can cross city limits, so confirm your address is inside ${record.city} before relying on this.`;
  resultLinks.innerHTML = "";

  const recordCard = document.createElement("article");
  recordCard.className = "law-record";
  recordCard.innerHTML = `
    <p class="source-date">Source checked ${escapeHtml(record.sourceLastChecked)}</p>
    <h4>${escapeHtml(record.summary)}</h4>
    <dl class="law-facts">
      <div><dt>Chicken limit</dt><dd>${escapeHtml(record.chickenLimit)}</dd></div>
      <div><dt>Roosters</dt><dd>${escapeHtml(record.roosterRule)}</dd></div>
      <div><dt>Permit or license</dt><dd>${escapeHtml(record.permitRequired)}</dd></div>
    </dl>
    <div class="law-detail-grid">
      <div>
        <strong>Before applying</strong>
        <ul>${record.prerequisites.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
      </div>
      <div>
        <strong>Key rules</strong>
        <ul>${record.rules.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
      </div>
    </div>
  `;
  resultLinks.append(recordCard);

  if (record.page) {
    const base = lawForm.dataset.root || "";
    addLink({
      label: `Full ${record.city} chicken rules page`,
      detail: "Summary, official sources, and checked date on one shareable page.",
      href: `${base}${record.page}`,
      internal: true,
    });
  }
  record.links.forEach(addLink);
  addLink({
    label: "Run a fresh official-source search too",
    detail: "Use this to catch newly updated PDFs, council changes, FAQs, and address-specific pages.",
    href: `https://www.google.com/search?q=${query(record.city, record.state, zip, "backyard chickens rooster coop setback permit site:.gov OR site:.us")}`,
  });
  addLink({
    label: "Spot something out of date? Report a correction",
    detail: "Send the official source link and we will re-check the listing.",
    href: correctionHref(record),
  });
}

function renderFallback(city, zip) {
  resultsTitle.textContent = `No database match yet for ${city} ${zip}`;
  resultsHint.textContent = "Use these official-source searches, then confirm the rules with your city, town, county, or zoning office.";
  resultLinks.innerHTML = "";
  buildFallbackLinks(city, zip).forEach(addLink);
}

function renderLawResults(city, zip) {
  const record = findLawRecord(city, zip);
  if (record) {
    renderRecord(record, city, zip);
    return;
  }
  renderFallback(city, zip);
}

async function loadLocalLawRecords() {
  if (!lawForm) {
    return;
  }
  const base = lawForm.dataset.root || "";
  try {
    const response = await fetch(`${base}data/local-laws.json`);
    if (!response.ok) {
      throw new Error("Local laws database unavailable");
    }
    localLawRecords = await response.json();
    resultsHint.textContent = `${localLawRecords.length} cities are in the database so far (try Madison 53703 or Green Bay 54301). Always verify your exact address before buying birds.`;
  } catch {
    localLawRecords = [];
    resultsHint.textContent = "The database could not load, but the form can still build official-source searches.";
  }
}

/* ---------- Mobile navigation ---------- */

if (navToggle && mainNav) {
  navToggle.addEventListener("click", () => {
    const isOpen = mainNav.classList.toggle("is-open");
    navToggle.setAttribute("aria-expanded", String(isOpen));
  });

  mainNav.addEventListener("click", (event) => {
    if (event.target instanceof HTMLAnchorElement) {
      mainNav.classList.remove("is-open");
      navToggle.setAttribute("aria-expanded", "false");
    }
  });
}

if (lawForm) {
  lawForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const city = clean(cityInput.value);
    const zip = normalizeZip(zipInput.value);
    if (!city || zip.length !== 5) {
      return;
    }
    renderLawResults(city, zip);
  });

  loadLocalLawRecords();
}

/* ---------- Email signup ----------
 * Configure the provider in site-config.js (signup.provider "mailerlite", or
 * signup.actionUrl for a plain form). With neither, the form never sends data
 * anywhere and shows a "coming soon" message instead.
 */

function setupSignupForms() {
  const signup = CONFIG.signup || {};
  const ml = signup.provider === "mailerlite" ? signup.mailerlite || {} : null;
  const useMailerLite = Boolean(ml && ml.accountId && ml.formId);
  const live = !useMailerLite && Boolean(signup.actionUrl);

  if (useMailerLite) {
    setupMailerLite(ml, signup.fallbackAfterSeconds || 8);
  }

  document.querySelectorAll("form[data-signup]").forEach((form) => {
    const email = form.querySelector("[data-signup-email]");
    const status = form.querySelector("[data-signup-status]");
    const checklistHref = form.getAttribute("action") || "checklist.html";

    if (live) {
      form.action = signup.actionUrl;
      form.method = "post";
      if (signup.openInNewTab) {
        form.target = "_blank";
      }
      email.name = signup.emailFieldName || "email";
      if (signup.sourceFieldName && form.dataset.source) {
        const hidden = document.createElement("input");
        hidden.type = "hidden";
        hidden.name = signup.sourceFieldName;
        hidden.value = form.dataset.source;
        form.append(hidden);
      }
    }

    form.addEventListener("submit", (event) => {
      const value = email.value.trim();
      if (!value || !email.checkValidity()) {
        event.preventDefault();
        status.textContent = "Please enter a valid email address.";
        status.dataset.state = "error";
        email.focus();
        return;
      }
      if (useMailerLite) {
        event.preventDefault();
        showSignupFallback(form);
        return;
      }
      if (!live) {
        event.preventDefault();
        status.dataset.state = "info";
        status.innerHTML = `Thanks! Our email list is coming soon, so nothing was sent and your address was not saved. In the meantime, <a href="${checklistHref}">open the printable starter checklist</a>.`;
        return;
      }
      status.dataset.state = "success";
      status.textContent = "Thanks! Check your inbox to confirm your subscription.";
    });
  });
}

/* MailerLite: the built-in form is hidden while the embedded form loads. If
 * the universal script is blocked (ad blocker, offline) or the embed never
 * renders, the built-in form comes back with a note and a checklist link.
 * Nothing is ever sent from the fallback form. */

function showSignupFallback(form) {
  const status = form.querySelector("[data-signup-status]");
  const checklistHref = form.getAttribute("action") || "checklist.html";
  form.hidden = false;
  const copyHead = form.parentElement.querySelector(".signup-copy");
  if (copyHead) copyHead.hidden = false;
  form.parentElement.classList.remove("signup--ml");
  form.parentElement.querySelectorAll(".ml-embedded").forEach((node) => {
    node.hidden = true;
  });
  status.dataset.state = "info";
  status.innerHTML = `The signup form could not load (a content blocker may be stopping it), so nothing was sent. You can <a href="${checklistHref}">open the printable starter checklist</a> directly, or try again with blockers off.`;
}

function setupMailerLite(ml, seconds) {
  const forms = Array.from(document.querySelectorAll("form[data-signup]"));
  if (!forms.length) return;

  // Standard MailerLite universal snippet, built from site-config.js.
  (function (w, d, e, u, f, l, n) {
    w[f] = w[f] || function () { (w[f].q = w[f].q || []).push(arguments); };
    l = d.createElement(e);
    l.async = 1;
    l.src = u;
    n = d.getElementsByTagName(e)[0];
    n.parentNode.insertBefore(l, n);
    l.addEventListener("error", () => forms.forEach(showSignupFallback));
  })(window, document, "script", ml.scriptSrc || "https://assets.mailerlite.com/js/universal.js", "ml");
  window.ml("account", String(ml.accountId));

  forms.forEach((form) => {
    const embed = document.createElement("div");
    embed.className = "ml-embedded";
    embed.dataset.form = ml.formId;
    form.hidden = true;
    // MailerLite's embed brings its own heading; hide ours to avoid a duplicate.
    const copyHead = form.parentElement.querySelector(".signup-copy");
    if (copyHead) copyHead.hidden = true;
    form.parentElement.classList.add("signup--ml");
    form.after(embed);
    // MailerLite fills the div after the script runs; check it did.
    window.setTimeout(() => {
      if (!embed.hidden && !embed.children.length) showSignupFallback(form);
    }, seconds * 1000);
  });
}

/* ---------- Affiliate-ready Amazon links ----------
 * Links marked data-amazon-search="chicken feeder" are plain Amazon searches.
 * When affiliates.amazonTag is set in site-config.js the tag is appended and
 * the link is marked rel="sponsored".
 */

function setupAmazonLinks() {
  const tag = ((CONFIG.affiliates || {}).amazonTag || "").trim();
  document.querySelectorAll("a[data-amazon-search]").forEach((link) => {
    const url = new URL("https://www.amazon.com/s");
    url.searchParams.set("k", link.dataset.amazonSearch);
    if (tag) {
      url.searchParams.set("tag", tag);
      link.rel = "sponsored noopener";
    }
    link.href = url.toString();
  });
}

/* ---------- Privacy-friendly analytics (off until configured) ---------- */

function setupAnalytics() {
  const analytics = CONFIG.analytics || {};
  if (!analytics.provider || !analytics.scriptSrc) {
    return;
  }
  const script = document.createElement("script");
  script.src = analytics.scriptSrc;
  script.defer = true;
  if (analytics.provider === "plausible") {
    script.dataset.domain = analytics.domain;
  } else if (analytics.provider === "goatcounter") {
    script.async = true;
    script.dataset.goatcounter = analytics.goatcounterEndpoint;
  } else if (analytics.provider === "cloudflare") {
    script.dataset.cfBeacon = JSON.stringify({ token: analytics.cloudflareToken });
  }
  document.head.append(script);
}

/* ---------- GoatCounter events ----------
 * Page visits are counted by the GoatCounter tag in each page's head.
 * These extra events use the same call as the ZIP lookup in zip-lookup.js:
 * a fixed path and title, with event: true. Nothing is saved in the browser,
 * and nothing the visitor typed is included (no ZIP code, city, flock size, or email).
 * GoatCounter also sends the current page's query string as q. These events
 * clear q so a ?zip= in the URL is not stored with them.
 * If count.js is still loading, wait for it once. If it never loads, skip.
 */

function countGoatcounterEvent(path, title) {
  const payload = { path: path, title: title, event: true };
  let sent = false;
  const send = () => {
    if (sent) return true;
    if (!(window.goatcounter && window.goatcounter.count)) return false;
    sent = true;
    const counter = window.goatcounter;
    const original = counter.get_data;
    if (typeof original === "function") {
      counter.get_data = function (vars) {
        const data = original.call(counter, vars);
        if (data && vars && vars.event) data.q = "";
        return data;
      };
    }
    try {
      counter.count(payload);
    } finally {
      if (typeof original === "function") counter.get_data = original;
    }
    return true;
  };
  if (send()) return;
  const script = document.querySelector("script[data-goatcounter]");
  if (script && typeof script.addEventListener === "function") {
    script.addEventListener("load", send, { once: true });
  }
  window.setTimeout(send, 0);
}

function isCourseHref(href, pageOrigin) {
  if (!href) return false;
  const trimmed = String(href).trim();
  if (!trimmed || /^(#|mailto:|tel:|javascript:)/i.test(trimmed)) return false;
  if (trimmed.startsWith("//")) return false;
  let path = trimmed;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    let url;
    try {
      url = new URL(trimmed);
    } catch (err) {
      return false;
    }
    if (!pageOrigin || url.origin !== pageOrigin) return false;
    path = url.pathname;
  }
  const file = path.split("#")[0].split("?")[0].split("/").pop().toLowerCase();
  return file === "course.html";
}

function courseClickEvent(href, pagePath, inZipResults, pageOrigin) {
  if (!isCourseHref(href, pageOrigin)) return null;
  let page = "other";
  if (inZipResults) page = "zip";
  else if (/(^|\/)checklist\.html$/i.test(pagePath || "")) page = "checklist";
  else if (/(^|\/)cost-calculator\.html$/i.test(pagePath || "")) page = "calculator";
  const path = `course-click-${page}`;
  const titles = {
    "course-click-zip": "Course link from ZIP results",
    "course-click-checklist": "Course link from checklist",
    "course-click-calculator": "Course link from cost calculator",
    "course-click-other": "Course link",
  };
  return { path: path, title: titles[path] };
}

function checklistDownloadEvent(pagePath) {
  if (!/(^|\/)checklist\.html$/i.test(pagePath || "")) return null;
  return { path: "checklist-download", title: "Checklist download" };
}

function onCourseLinkClick(event) {
  const target = event.target;
  if (!target || typeof target.closest !== "function") return;
  const link = target.closest("a");
  if (!link) return;
  const info = courseClickEvent(
    link.getAttribute("href"),
    window.location.pathname || "",
    Boolean(link.closest("#zipResults")),
    window.location.origin || "",
  );
  if (!info) return;
  countGoatcounterEvent(info.path, info.title);
}

document.addEventListener("click", onCourseLinkClick);

/* ---------- Print buttons ----------
 * checklist.html's only save control is [data-print] ("Print this checklist").
 * The browser print dialog is how visitors save a PDF. Count that click only
 * on the checklist page.
 */

document.querySelectorAll("[data-print]").forEach((button) => {
  button.addEventListener("click", () => {
    const download = checklistDownloadEvent(window.location.pathname || "");
    if (download) countGoatcounterEvent(download.path, download.title);
    window.print();
  });
});

/* "Report a correction" opens the Google Form, prefilled with data-correction
 * (a city like "Madison, WI", or the page name when the link is not for one
 * city) and the page's canonical URL. Built on click so every page uses the
 * same fields. zip-lookup.js calls correctionFormUrl for verified ZIP results.
 * A configured corrections.email still switches the button to mailto. */

function encodePrefill(value) {
  return encodeURIComponent(value).replace(/%20/g, "+").replace(/%2C/gi, ",").replace(/%3A/gi, ":").replace(/%2F/gi, "/");
}

function correctionFormUrl(city, pageUrl) {
  const corrections = CONFIG.corrections || {};
  const base = corrections.formUrl || "https://docs.google.com/forms/d/e/1FAIpQLSfeKAgc_Ygk5JD1HukCmLEK2rX2bShZrj4eB3xPDtbqC4N3iA/viewform";
  const cityField = corrections.cityField || "entry.2005206954";
  const pageField = corrections.pageField || "entry.921637805";
  return `${base}?usp=pp_url&${cityField}=${encodePrefill(city)}&${pageField}=${encodePrefill(pageUrl)}`;
}

function livePageUrl() {
  const canonical = document.querySelector('link[rel="canonical"]');
  const href = canonical && canonical.getAttribute("href");
  if (href) return href;
  return window.location.href.split("#")[0];
}

function setupCorrectionLinks() {
  const email = ((CONFIG.corrections || {}).email || "").trim();
  document.querySelectorAll("a[data-correction]").forEach((link) => {
    const apply = () => {
      if (email) {
        link.href = `mailto:${email}?subject=${encodeURIComponent(`Law correction: ${link.dataset.correction}`)}`;
        link.removeAttribute("target");
        return;
      }
      link.href = correctionFormUrl(link.dataset.correction || "", livePageUrl());
      link.target = "_blank";
      if (!link.rel) link.rel = "noopener";
    };
    apply();
    link.addEventListener("click", apply);
  });
}

setupSignupForms();
setupCorrectionLinks();
setupAmazonLinks();
setupAnalytics();

// Verified-city filter on laws.html: filters by city name and opens matching states.
(function () {
  var input = document.getElementById("cityFilter");
  if (!input) return;
  var groups = Array.prototype.slice.call(document.querySelectorAll(".state-group"));
  var status = document.getElementById("cityFilterStatus");
  var empty = document.getElementById("cityFilterEmpty");
  var initialOpen = groups.map(function (g) { return g.open; });
  var defaultStatus = status ? status.textContent : "";
  input.addEventListener("input", function () {
    var q = input.value.trim().toLowerCase();
    var total = 0, states = 0;
    groups.forEach(function (g, i) {
      var n = 0;
      g.querySelectorAll("li[data-city]").forEach(function (li) {
        var hit = !q || li.getAttribute("data-city").indexOf(q) !== -1;
        li.hidden = !hit;
        if (hit) n++;
      });
      g.hidden = n === 0;
      g.open = q ? n > 0 : initialOpen[i];
      if (n) { total += n; states++; }
    });
    if (empty) empty.hidden = total > 0;
    if (status) status.textContent = q ? total + (total === 1 ? " city" : " cities") + " in " + states + (states === 1 ? " state" : " states") : defaultStatus;
  });
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    countGoatcounterEvent: countGoatcounterEvent,
    isCourseHref: isCourseHref,
    courseClickEvent: courseClickEvent,
    checklistDownloadEvent: checklistDownloadEvent,
  };
}
