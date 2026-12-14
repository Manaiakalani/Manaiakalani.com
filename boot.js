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

  var GEO_CSS_HREF = "/geocities.css?v=bdb6426a";
  var GEO_JS_HREF = "/geocities.js?v=f2d8e505";
  var GEO_KEY = "mnk:geocities";
  var geoCssPromise;
  var geoJsPromise;
  var geoScriptReady = false;

  function onReady(callback) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", callback, { once: true });
    } else {
      callback();
    }
  }

  function loadGeoCitiesStyles() {
    if (geoCssPromise) return geoCssPromise;
    geoCssPromise = new Promise(function (resolve) {
      var existing = document.querySelector("link[data-geocities-css]");
      if (existing) {
        if (existing.sheet) {
          resolve();
        } else {
          existing.addEventListener("load", resolve, { once: true });
          existing.addEventListener("error", resolve, { once: true });
        }
        return;
      }

      var link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = GEO_CSS_HREF;
      link.setAttribute("data-geocities-css", "true");
      link.addEventListener("load", resolve, { once: true });
      link.addEventListener("error", resolve, { once: true });

      var anchor = document.querySelector('link[href*="style.css"]');
      if (anchor) {
        anchor.insertAdjacentElement("afterend", link);
      } else {
        document.head.appendChild(link);
      }
    });
    return geoCssPromise;
  }

  function loadGeoCitiesScript() {
    if (geoJsPromise) return geoJsPromise;
    geoJsPromise = new Promise(function (resolve, reject) {
      var existing = document.querySelector("script[data-geocities-js]");
      if (existing) {
        if (existing.getAttribute("data-loaded") === "true") {
          geoScriptReady = true;
          resolve();
        } else {
          existing.addEventListener(
            "load",
            function () {
              geoScriptReady = true;
              resolve();
            },
            { once: true }
          );
          existing.addEventListener("error", reject, { once: true });
        }
        return;
      }

      var script = document.createElement("script");
      script.src = GEO_JS_HREF;
      script.setAttribute("data-geocities-js", "true");
      script.addEventListener(
        "load",
        function () {
          geoScriptReady = true;
          script.setAttribute("data-loaded", "true");
          resolve();
        },
        { once: true }
      );
      script.addEventListener("error", reject, { once: true });
      document.head.appendChild(script);
    });
    return geoJsPromise;
  }

  function loadGeoCitiesAssets() {
    loadGeoCitiesStyles();
    return new Promise(function (resolve, reject) {
      onReady(function () {
        loadGeoCitiesScript().then(resolve).catch(reject);
      });
    });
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
    loadGeoCitiesStyles();
    loadGeoCitiesAssets().catch(function () {});
  }

  onReady(function () {
    var toggle = document.querySelector(".geocities-toggle");
    if (!toggle) return;

    toggle.setAttribute("aria-pressed", String(geocitiesEnabled));

    toggle.addEventListener(
      "click",
      function (event) {
        if (geoScriptReady) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        loadGeoCitiesAssets()
          .then(function () {
            toggle.click();
          })
          .catch(function () {});
      },
      { capture: true }
    );
  });

  window.loadGeoCitiesAssets = loadGeoCitiesAssets;
})();
