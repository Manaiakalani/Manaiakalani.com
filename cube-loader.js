const modes = ["cube", "swarm"];
const key = "mnk:footer-viz";
let canvas = document.getElementById("ascii-cube");
const wrapper = canvas?.parentElement;
const switcher = document.querySelector(".viz-switch");
const saveData = navigator.connection?.saveData || matchMedia("(prefers-reduced-data: reduce)").matches;
const engines = {
  cube: (el, ready) => import("/cube.js?v=2a4928e8").then(({ initCube }) =>
    initCube(el, "/cube-texture.webp?v=c61215e5", ready)),
  swarm: (el, ready) => import("/particles.js?v=d64c00ff").then(({ initParticles }) =>
    initParticles(el, { imageUrl: "/portrait-beads.webp?v=edb3c469", ready }))
};

if (wrapper && switcher && !saveData) {
  let mode = "cube";
  try {
    const saved = localStorage.getItem(key);
    if (modes.includes(saved)) mode = saved;
  } catch { /* Storage unavailable. */ }

  let current;
  let near = false;
  let recovered = false;
  const failed = new Set();

  function reset() {
    const old = current;
    current = null;
    delete wrapper.dataset.viz;
    switcher.hidden = true;
    if (!old) return;
    clearTimeout(old.timer);
    // WebGL contexts cannot be shared between the two engines.
    const next = canvas.cloneNode(false);
    for (const attr of ["width", "height", "style"]) next.removeAttribute(attr);
    canvas.replaceWith(next);
    canvas = next;
    old.instance?.destroy();
  }

  function start(next) {
    if (current || !near || failed.has(next)) return;
    const run = current = { mode: next };
    function fail() {
      if (run !== current) return;
      failed.add(next);
      reset();
      // Restore a previously working mode if a switch failed.
      if (next !== mode) start(mode);
    }
    function ready() {
      if (run !== current || run.painted) return;
      run.painted = true;
      clearTimeout(run.timer);
      mode = next;
      wrapper.dataset.viz = mode;
      try { localStorage.setItem(key, mode); } catch { /* Storage unavailable. */ }
      for (const button of switcher.querySelectorAll("button[data-viz]")) {
        button.setAttribute("aria-pressed", String(button.dataset.viz === mode));
      }
      switcher.hidden = failed.size > 0;
    }
    canvas.addEventListener("webglcontextlost", () => {
      if (current !== run) return;
      if (recovered) return fail();
      recovered = true;
      reset();
      start(mode);
    }, { once: true });
    run.timer = setTimeout(fail, 6000);
    engines[next](canvas, ready).then(instance => {
      if (run === current) run.instance = instance;
      else instance.destroy();
    }).catch(fail);
  }

  switcher.addEventListener("click", event => {
    const next = event.target.closest("button[data-viz]")?.dataset.viz;
    if (!modes.includes(next) || next === mode) return;
    reset();
    start(next);
  });

  window.addEventListener("online", () => {
    failed.clear();
    if (current?.painted) switcher.hidden = false;
    else start(mode);
  });

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      near = entries[entries.length - 1].isIntersecting;
      if (near) start(mode);
    }, { rootMargin: "0px" });
    observer.observe(wrapper);
  } else {
    near = true;
    start(mode);
  }
}
