(function () {
  // Mark JS as available before first paint so progressive-enhancement
  // rules (Clippy balloon hidden until click, etc.) don't flash.
  document.documentElement.classList.add("js");

  // Only animate the first home visit in this tab. CSS releases the full
  // text automatically if the deferred script takes too long to arrive.
  if (location.pathname === "/" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    try {
      if (!sessionStorage.getItem("mnk:intro")) {
        sessionStorage.setItem("mnk:intro", "1");
        document.documentElement.classList.add("intro-pending");
      }
    } catch (e) { /* Show the complete text when storage is unavailable. */ }
  }

  // One-time localStorage migration: unnamespaced → mnk: prefix
  try {
    var migrations = [['theme','mnk:theme'],['geocities','mnk:geocities'],['gh_repos_cache','mnk:gh_repos_cache'],['gc-visitors','mnk:gc-visitors']];
    for (var i = 0; i < migrations.length; i++) {
      var oldK = migrations[i][0], newK = migrations[i][1];
      if (localStorage.getItem(newK) === null && localStorage.getItem(oldK) !== null) {
        localStorage.setItem(newK, localStorage.getItem(oldK));
        localStorage.removeItem(oldK);
      }
    }
  } catch (e) { /* localStorage unavailable */ }

  var GEO_CSS_HREF = "/geocities.css?v=fab7a232";
  var GEO_JS_HREF = "/geocities.js?v=c1e90980";
  var GEO_KEY = "mnk:geocities";
  var styles, behavior;
  // If a request stalls, let the next tap try again. Never replay a click.
  function resource(tag, url, priority) {
    var node = document.createElement(tag);
    var css = tag === "link";
    node.fetchPriority = priority;
    if (css) {
      node.rel = "stylesheet";
      node.href = url;
      node.dataset.geocitiesCss = "true";
    } else {
      node.src = url;
      node.dataset.geocitiesJs = "true";
    }
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(failed, 5000);
      function failed() {
        clearTimeout(timer);
        node.remove();
        reject(new Error("GeoCities asset unavailable"));
      }
      node.onerror = failed;
      node.onload = function () {
        clearTimeout(timer);
        if (!css && !window.applyGeoCities) return failed();
        resolve();
      };
      document.head.appendChild(node);
    });
  }

  function loadStyles(priority) {
    if (!styles) styles = resource("link", GEO_CSS_HREF, priority)
      .catch(function (err) { styles = null; throw err; });
    return styles;
  }

  function prepare(priority) {
    if (!behavior) behavior = resource("script", GEO_JS_HREF, priority)
      .catch(function (err) { behavior = null; throw err; });
    return Promise.all([loadStyles(priority), behavior]);
  }

  var t = null, geocitiesEnabled = false;
  try {
    t = localStorage.getItem("mnk:theme");
    geocitiesEnabled = localStorage.getItem(GEO_KEY) === "true";
  } catch (e) { /* storage unavailable - fall back to defaults */ }
  if (
    t === "dark" ||
    (!t && window.matchMedia("(prefers-color-scheme: dark)").matches)
  ) {
    document.documentElement.setAttribute("data-theme", "dark");
  }

  if (geocitiesEnabled) {
    document.documentElement.setAttribute("data-geocities", "true");
    loadStyles("high").catch(function () {});
  }

  function bindToggle() {
    var toggle = document.querySelector(".geocities-toggle");
    if (!toggle) return;
    var wanted = geocitiesEnabled;
    var revision = 0;
    var label = toggle.getAttribute("aria-label");

    function apply(next) {
      toggle.removeAttribute("aria-busy");
      toggle.setAttribute("aria-pressed", String(next));
      toggle.setAttribute("aria-label", label);
      if (window.applyGeoCities) window.applyGeoCities(next);
      else document.documentElement.removeAttribute("data-geocities");
      try { localStorage.setItem(GEO_KEY, String(next)); } catch (e) {}
    }

    function change(next) {
      wanted = next;
      var request = ++revision;
      if (!next) return apply(false);
      toggle.setAttribute("aria-busy", "true");
      prepare("high").then(function () {
        if (revision === request) apply(true);
      }).catch(function () {
        if (revision !== request) return;
        wanted = false;
        apply(false);
        toggle.setAttribute("aria-label", "GeoCities unavailable. Tap to retry.");
      });
    }

    toggle.setAttribute("aria-pressed", String(wanted));
    toggle.addEventListener("click", function () { change(!wanted); });
    if (wanted) change(true);

    function warm() { prepare("low").catch(function () {}); }
    toggle.addEventListener("pointerenter", warm, { once: true });
    toggle.addEventListener("focus", warm, { once: true });
    var conn = navigator.connection;
    if (!wanted &&
        !(conn && (conn.saveData || /2g|3g/.test(conn.effectiveType))) &&
        !matchMedia("(prefers-reduced-data: reduce)").matches) {
      window.addEventListener("load", function () {
        if ("requestIdleCallback" in window) window.requestIdleCallback(warm);
        else setTimeout(warm, 150);
      }, { once: true });
    }
    window.loadGeoCitiesAssets = prepare;
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindToggle, { once: true });
  } else bindToggle();
})();
