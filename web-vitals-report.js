// Web Vitals reporting via Rybbit custom events
(function () {
  // Only keep the latest reading for each metric while analytics loads.
  var pending = new Map();
  function flush() {
    if (!window.rybbit || !window.rybbit.event) return;
    pending.forEach(function (reading) {
      window.rybbit.event('web-vitals', reading);
    });
    pending.clear();
  }
  window.addEventListener('mnk:analytics-ready', flush, { once: true });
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
