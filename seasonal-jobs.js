/*
 * Premium unlock for seasonal-jobs.html.
 *
 * This file must load as a normal blocking script in <head>, before the
 * GoatCounter tag. It removes ?key= from the address bar before analytics
 * can read it. GoatCounter does not receive the license key.
 *
 * UNLOCK_ENDPOINT is a placeholder and is not live. Leave it empty until the
 * Cloudflare Worker in worker/ is deployed, then set an https URL such as
 * "https://unlock.ownchickens.com". Also set tools/layout.py
 * UNLOCK_CONNECT_ORIGIN to that origin and run python3 tools/sync_layout.py.
 * Anything that is not an https URL counts as unset. The page then says
 * "Unlock isn't live yet." and does not call the network.
 *
 * localStorage key: ownchickens.premiumLicenseKey
 * Saved only after a successful unlock, on this device, so a returning buyer
 * does not have to type the key again. "Forget my key on this device" removes
 * it. The paid HTML is not in this file. A successful response is sanitized
 * to text and a short list of tags before it is shown.
 */
(function () {
  "use strict";

  var STORAGE_KEY = "ownchickens.premiumLicenseKey";
  var UNLOCK_ENDPOINT = "";

  var ALLOWED = {
    P: true,
    BR: true,
    UL: true,
    OL: true,
    LI: true,
    STRONG: true,
    EM: true,
    B: true,
    I: true,
    H2: true,
    H3: true,
    H4: true,
    A: true,
    BLOCKQUOTE: true,
  };

  var DROP = {
    APPLET: true,
    AUDIO: true,
    BASE: true,
    BUTTON: true,
    CANVAS: true,
    EMBED: true,
    FORM: true,
    FRAME: true,
    FRAMESET: true,
    IFRAME: true,
    IMG: true,
    INPUT: true,
    LINK: true,
    MATH: true,
    META: true,
    NOEMBED: true,
    NOSCRIPT: true,
    OBJECT: true,
    OPTION: true,
    PARAM: true,
    PICTURE: true,
    PORTAL: true,
    SCRIPT: true,
    SELECT: true,
    SOURCE: true,
    STYLE: true,
    SVG: true,
    TEMPLATE: true,
    TEXTAREA: true,
    VIDEO: true,
  };

  function readKeyParam() {
    try {
      var url = new URL(window.location.href);
      if (!url.searchParams.has("key")) return "";
      var key = (url.searchParams.get("key") || "").trim();
      url.searchParams.delete("key");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      return key;
    } catch (err) {
      return "";
    }
  }

  var keyFromUrl = readKeyParam();

  function liveEndpoint() {
    var value = String(UNLOCK_ENDPOINT || "").trim();
    if (!value) return "";
    try {
      var url = new URL(value);
      if (url.protocol !== "https:" || url.username || url.password) return "";
      return url.href;
    } catch (err) {
      return "";
    }
  }

  function safeHref(value) {
    var href = String(value || "").replace(/[\u0000-\u001F\u007F]/g, "").trim();
    if (!href || href.length > 500 || /[\s<>"'`]/.test(href)) return "";
    if (href.indexOf("\\") !== -1 || href.indexOf("//") === 0) return "";
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) {
      try {
        var url = new URL(href);
        if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) return "";
        return url.href;
      } catch (err) {
        return "";
      }
    }
    if (href.charAt(0) === "#") return /^#[A-Za-z0-9_-]+$/.test(href) ? href : "";
    if (href.charAt(0) === "/") {
      if (href.indexOf("//") !== -1) return "";
      return /^\/[A-Za-z0-9._~/-]*$/.test(href) ? href : "";
    }
    return /^[A-Za-z0-9][A-Za-z0-9._~/-]*$/.test(href) ? href : "";
  }

  function appendSanitized(source, target) {
    Array.prototype.forEach.call(source.childNodes, function (child) {
      if (child.nodeType === 3) {
        target.appendChild(document.createTextNode(child.textContent));
        return;
      }
      if (child.nodeType !== 1) return;
      var tag = child.tagName;
      if (DROP[tag]) return;
      if (!ALLOWED[tag]) {
        appendSanitized(child, target);
        return;
      }
      if (tag === "A") {
        var href = safeHref(child.getAttribute("href") || "");
        if (!href) {
          appendSanitized(child, target);
          return;
        }
        var link = document.createElement("a");
        link.setAttribute("href", href);
        link.setAttribute("rel", "noopener");
        appendSanitized(child, link);
        target.appendChild(link);
        return;
      }
      var el = document.createElement(tag.toLowerCase());
      appendSanitized(child, el);
      target.appendChild(el);
    });
  }

  function readStoredKey() {
    try {
      return String(window.localStorage.getItem(STORAGE_KEY) || "").trim();
    } catch (err) {
      return "";
    }
  }

  function writeStoredKey(key) {
    try {
      window.localStorage.setItem(STORAGE_KEY, key);
      return true;
    } catch (err) {
      return false;
    }
  }

  function clearStoredKey() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (err) {
      /* private mode or blocked storage */
    }
  }

  function boot() {
    var form = document.getElementById("premium-unlock-form");
    var premiumBody = document.getElementById("premium-body");
    var input = document.getElementById("premium-license-key");
    var statusEl = document.getElementById("premium-status");
    var submitBtn = form ? form.querySelector("[data-premium='unlock']") : null;
    var forgetLink = document.getElementById("premium-forget");
    if (!form || !premiumBody || !input || !statusEl || !submitBtn || !forgetLink) return;

    // Trusted markup from this page, captured before any unlock response.
    var originalBody = premiumBody.innerHTML;
    var pending = false;

    function setStatus(message, isError) {
      statusEl.textContent = message;
      statusEl.classList.toggle("is-error", Boolean(isError));
    }

    function fillElement(el, html) {
      var parsed = new DOMParser().parseFromString(String(html), "text/html");
      var fragment = document.createDocumentFragment();
      appendSanitized(parsed.body, fragment);
      if (!fragment.textContent || !String(fragment.textContent).trim()) return false;
      el.textContent = "";
      el.appendChild(fragment);
      el.classList.remove("premium-filler");
      el.removeAttribute("aria-hidden");
      return true;
    }

    function applyPremium(data) {
      var applied = false;
      if (data && data.sections && typeof data.sections === "object") {
        Array.prototype.forEach.call(premiumBody.querySelectorAll("[data-premium-slot]"), function (el) {
          var name = el.getAttribute("data-premium-slot") || "";
          if (!Object.prototype.hasOwnProperty.call(data.sections, name)) return;
          if (typeof data.sections[name] !== "string") return;
          if (!fillElement(el, data.sections[name])) return;
          applied = true;
          var note = el.parentElement && el.parentElement.querySelector(".premium-placeholder-note");
          if (note) note.hidden = true;
        });
      }
      if (!applied && data && typeof data.html === "string") {
        applied = fillElement(premiumBody, data.html);
      }
      if (applied) premiumBody.classList.add("is-unlocked");
      return applied;
    }

    function restorePlaceholder() {
      premiumBody.classList.remove("is-unlocked");
      premiumBody.innerHTML = originalBody;
    }

    async function unlock(rawKey) {
      if (pending) return;
      var key = String(rawKey || "").trim();
      if (!key) {
        setStatus("Enter the license key from your Gumroad receipt.", true);
        return;
      }
      if (key.length > 80) {
        setStatus("That license key didn't unlock the page. Check the key and try again.", true);
        return;
      }
      var endpoint = liveEndpoint();
      if (!endpoint) {
        setStatus("Unlock isn't live yet.", true);
        return;
      }
      pending = true;
      submitBtn.disabled = true;
      setStatus("Checking your license key...", false);
      try {
        var response;
        try {
          response = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify({ license_key: key }),
            credentials: "omit",
            mode: "cors",
            cache: "no-store",
            referrerPolicy: "strict-origin-when-cross-origin",
          });
        } catch (err) {
          setStatus("We couldn't reach the unlock service. Please try again.", true);
          return;
        }
        var data = null;
        try {
          data = await response.json();
        } catch (err) {
          data = null;
        }
        if (!response.ok || !data || data.ok !== true) {
          var code = data && data.code;
          if (code === "unavailable") {
            setStatus("Unlock isn't available right now. Please try again later.", true);
            return;
          }
          if (code === "invalid" || response.status === 400 || response.status === 403) {
            if (key === readStoredKey()) clearStoredKey();
            setStatus("That license key didn't unlock the page. Check the key and try again.", true);
            return;
          }
          setStatus("Unlock isn't available right now. Please try again later.", true);
          return;
        }
        if (!applyPremium(data)) {
          setStatus("Unlock didn't return the page. Please try again.", true);
          return;
        }
        if (writeStoredKey(key)) {
          setStatus("You're unlocked on this device.", false);
        } else {
          setStatus("You're unlocked for this visit. This browser could not save the key.", false);
        }
      } finally {
        pending = false;
        submitBtn.disabled = false;
      }
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      unlock(input.value);
    });

    forgetLink.addEventListener("click", function (event) {
      event.preventDefault();
      clearStoredKey();
      input.value = "";
      restorePlaceholder();
      setStatus("The license key was removed from this device.", false);
    });

    var initial = keyFromUrl || readStoredKey();
    if (initial) {
      input.value = initial;
      unlock(initial);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
