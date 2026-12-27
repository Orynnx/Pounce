import { createRenderer } from "./art-renderer.js";
import { background as cfg } from "../config";
const canvas = document.querySelector("#site-art");
if (canvas) start(canvas);
function start(c) {
  const config = { ...cfg, base: document.baseURI };
  let worker,
    render,
    busy = false,
    pending = null;
  // One in-flight draw, one replaceable state. Never queue obsolete pointer positions.
  function fallback() {
    worker?.terminate();
    worker = null;
    busy = false;
    const replacement = c.cloneNode(false);
    c.replaceWith(replacement);
    c = replacement;
    render = createRenderer(c, config);
    sync();
  }
  function init() {
    if (c.transferControlToOffscreen && typeof Worker === "function") {
      try {
        worker = new Worker(new URL("./art-worker.js", import.meta.url), {
          type: "module",
        });
        worker.onerror = fallback;
        worker.onmessage = () => {
          busy = false;
          if (pending) {
            const next = pending;
            pending = null;
            dispatch(next);
          }
        };
        const surface = c.transferControlToOffscreen();
        worker.postMessage({ canvas: surface, config }, [surface]);
        return;
      } catch {
        worker?.terminate();
        worker = null;
      }
    }
    render = createRenderer(c, config);
  }
  function dispatch(state) {
    if (worker) {
      if (busy) {
        state.elapsed += pending?.elapsed || 0;
        pending = state;
        return;
      }
      busy = true;
      worker.postMessage(state);
    } else render?.(state);
  }
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const desktop = matchMedia("(min-width: 769px)");
  const root = document.documentElement;

  let state,
    raf = 0,
    last = 0,
    xm = -999,
    ym = -999;
  function tick(now) {
    raf = requestAnimationFrame(tick);
    // Low-frequency ambient animation stays independent of UI refresh rate.
    if (now - last < 49) return;
    dispatch({ ...state, xm, ym, elapsed: Math.min(100, now - last) });
    last = now;
  }
  function sync() {
    cancelAnimationFrame(raf);
    const enabled =
      desktop.matches &&
      !root.hasAttribute("data-art-off") &&
      !document.body.hasAttribute("data-read-focus");
    c.hidden = !enabled;
    pending = null;
    if (!enabled || document.hidden) return;
    if (!worker && !render) init();
    const W = document.documentElement.clientWidth;
    const run = !reduced.matches && cfg.animate;
    state = {
      W,
      H: innerHeight,
      enabled,
      run,
      scale: Math.min(devicePixelRatio, 2),
      light: !root.classList.contains("dark"),
      tone: getComputedStyle(root).getPropertyValue("--art-tone").trim(),
      read: !!document.querySelector("reader-tools"),
      contentWidth:
        document
          .querySelector(".home-main .home,#page-body>div:first-child")
          ?.getBoundingClientRect().width || Math.min(W, 1168),
    };
    dispatch({ ...state, xm, ym, elapsed: 0 });
    last = performance.now();
    if (run && (cfg.scene !== "texture" || cfg.style === "flip" || cfg.glow))
      raf = requestAnimationFrame(tick);
  }
  try {
    root.toggleAttribute(
      "data-art-off",
      localStorage.getItem("site-art") === "off",
    );
  } catch {}
  // Swup 也会改根节点的 class 和行内样式。只跟踪实际影响灯板的值。
  let dark = root.classList.contains("dark");
  const palette = () => root.style.getPropertyValue("--hue") + "/" + root.style.getPropertyValue("--art-tone");
  let hue = palette();
  let tintTimer, resizeFrame;
  const schedule = () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(sync);
  };
  const observer = new MutationObserver(records => {
    const next = root.classList.contains("dark");
    if (dark !== next || records.some(r => r.attributeName?.startsWith("data-"))) {
      dark = next;
      schedule();
    }
    if (hue !== palette()) {
      hue = palette();
      clearTimeout(tintTimer);
      tintTimer = setTimeout(schedule, 100);
    }
  });
  observer.observe(root, {
    attributes: true,
    attributeFilter: ["class", "data-art-off", "style"],
  });
  observer.observe(document.body, {
    attributes: true,
    attributeFilter: ["data-read-focus"],
  });
  document.addEventListener("swup:page:view", schedule);
  window.addEventListener("resize", schedule);
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", sync);
  if (cfg.glow) {
    window.addEventListener(
      "pointermove",
      (e) => {
        xm = e.clientX;
        ym = e.clientY;
      },
      { passive: true },
    );
    document.addEventListener("pointerleave", () => {
      xm = ym = -999;
    });
  }
  sync();
}
