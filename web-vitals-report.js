// Web Vitals reporting via Rybbit custom events
(function () {
  // Paused after repeated origin timeouts. Re-enable only after checking the
  // Rybbit script and collection endpoint from outside the origin network.
  const enabled = false;
  if (!enabled) return;

  // Only keep the latest reading for each metric while analytics loads.
  var pending = new Map();
  function flush() {
    if (!window.rybbit || !window.rybbit.event) return;
    pending.forEach(function (reading) {
      window.rybbit.event('web-vitals', reading);
    });
    pending.clear();
  }
  window.addEventListener('load', function () {
    const script = document.createElement('script');
    script.src = 'https://analytics.manaiakalani.info/api/script.js';
    script.dataset.siteId = 'c24b6c864956';
    script.async = true;
    script.fetchPriority = 'low';
    script.addEventListener('load', flush, { once: true });
    document.head.appendChild(script);
  }, { once: true });
  import('/vendor/web-vitals@5.3.0/web-vitals.js')
    .then(function (mod) {
      ['onCLS', 'onFCP', 'onINP', 'onLCP', 'onTTFB'].forEach(function (fn) {
        if (typeof mod[fn] !== 'function') return;
        mod[fn](function (metric) {
          pending.set(metric.name, {
            metric: metric.name,
            value: Math.round(metric.value),
            rating: metric.rating,
            page: location.pathname
          });
          flush();
        });
      });
    })
    .catch(function () { /* module unavailable - silent no-op */ });
})();
