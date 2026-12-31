const reduce = matchMedia("(prefers-reduced-motion: reduce)");
export const phone: MediaQueryList = matchMedia("(max-width:767px)");
const sheet = document.querySelector<HTMLDialogElement>("#p-drawer")!;
const handle = sheet.querySelector<HTMLElement>(".sheet-handle")!;
let motion: Animation | undefined;
let drag:
  | { id: number; origin: number; last: number; time: number; velocity: number }
  | undefined;
function offset() {
  return new DOMMatrixReadOnly(getComputedStyle(sheet).transform).m42;
}
function stop() {
  const y = offset();
  motion?.cancel();
  motion = undefined;
  sheet.style.transform = "translateY(" + y + "px)";
  return y;
}
function settle(close: boolean) {
  const from = stop();
  const end = close ? sheet.offsetHeight + 12 : 0;
  sheet.classList.toggle("visible-sheet", !close);
  const finish = () => {
    if (close) sheet.close();
    sheet.style.transform = "";
    motion = undefined;
  };
  if (reduce.matches || Math.abs(end - from) < 1) {
    finish();
    return;
  }
  sheet.style.transform = "translateY(" + end + "px)";
  motion = sheet.animate(
    [
      { transform: "translateY(" + from + "px)" },
      { transform: sheet.style.transform },
    ],
    {
      duration: close ? 210 : 355,
      easing: close
        ? "cubic-bezier(.36,0,.75,.48)"
        : "cubic-bezier(.18,.87,.22,1)",
    },
  );
  motion.onfinish = finish;
}
export function showSheet(): void {
  sheet.showModal();
  sheet.style.transform = "translateY(105%)";
  const pane = sheet.querySelector<HTMLElement>("[data-pane]:not([hidden])")!;
  const current = pane.querySelector<HTMLElement>("[aria-current]");
  pane.scrollTop = current
    ? current.offsetTop - pane.offsetTop - pane.clientHeight * 0.4
    : 0;
  settle(false);
}
export function hideSheet(): void {
  if (sheet.open && sheet.classList.contains("visible-sheet")) settle(true);
}
sheet.addEventListener("cancel", (e) => {
  e.preventDefault();
  hideSheet();
});
sheet.addEventListener("close", () => {
  if (sheet.open) return;
  drag = undefined;
  motion?.cancel();
  motion = undefined;
  sheet.style.transform = "";
  sheet.classList.remove("visible-sheet");
});
phone.addEventListener("change", () => {
  if (!phone.matches) sheet.close();
});
handle.addEventListener("pointerdown", (e) => {
  if (!e.isPrimary || (e.target as Element).closest("button")) return;
  handle.setPointerCapture(e.pointerId);
  drag = {
    id: e.pointerId,
    origin: e.clientY - stop(),
    last: e.clientY,
    time: e.timeStamp,
    velocity: 0,
  };
});
handle.addEventListener("pointermove", (e) => {
  if (drag?.id !== e.pointerId) return;
  const dy = e.clientY - drag.origin;
  drag.velocity =
    (e.clientY - drag.last) / Math.max(1, e.timeStamp - drag.time);
  drag.last = e.clientY;
  drag.time = e.timeStamp;
  sheet.style.transform =
    "translateY(" + Math.max(-10, dy < 0 ? dy * 0.12 : dy) + "px)";
});
function release(e: PointerEvent) {
  if (drag?.id !== e.pointerId) return;
  const flick = e.timeStamp - drag.time < 85 && drag.velocity > 0.55;
  const y = offset();
  drag = undefined;
  settle(
    e.type === "pointerup" &&
      (y > sheet.offsetHeight * 0.28 || (flick && y > 20)),
  );
}
handle.addEventListener("pointerup", release);
handle.addEventListener("pointercancel", release);
handle.addEventListener("lostpointercapture", release);

export const tocSelector = "h2,h3";

export function makeContents(d: HTMLDialogElement): void {
  const article = document.querySelector<HTMLElement>(".markdown-content")!;
  const pane = d.querySelector<HTMLElement>("[data-pane=toc]")!;
  const headings = Array.from(article.querySelectorAll<HTMLElement>(tocSelector));
  const rect = article.getBoundingClientRect();
  const fraction = Math.max(
    0,
    Math.min(1, -rect.top / Math.max(1, rect.height - innerHeight)),
  );
  d.querySelector(".sheet-progress")!.textContent =
    Math.round(fraction * 100) + "%";
  d.style.setProperty("--read", fraction * 100 + "%");
  const current = headings
    .filter((h) => h.getBoundingClientRect().top <= innerHeight * 0.3)
    .pop();
  let number = 0;
  pane.replaceChildren();
  headings.forEach((h, i) => {
    h.id ||= "part-" + i;
    const row = document.createElement("a");
    row.href = "#" + h.id;
    row.setAttribute("data-no-swup", "");
    const sub = h.tagName === "H3";
    row.className = sub ? "minor" : "major";
    const mark = document.createElement("span");
    mark.setAttribute("aria-hidden", "true");
    if (!sub) mark.textContent = String(++number).padStart(2, "0");
    const title = h.textContent?.replace(/#$/, "").trim() || "";
    row.append(mark, document.createTextNode(title));
    if (current === h) row.setAttribute("aria-current", "location");
    pane.append(row);
  });
}

// A press belongs to the finger only until the browser starts scrolling.
const pressed = new Map<number, HTMLElement>();
document.addEventListener(
  "pointerdown",
  (e) => {
    if (!phone.matches || !e.isPrimary || !(e.target instanceof Element))
      return;
    const node = e.target.closest<HTMLElement>(
      ".pocket button,.pocket a,.p-filter button,.p-stream a,.entry,.about-me .projects a,.archive .volume",
    );
    if (!node) return;
    pressed.set(e.pointerId, node);
    node.classList.add("finger-down");
  },
  { passive: true },
);
function unpress(e: PointerEvent) {
  pressed.get(e.pointerId)?.classList.remove("finger-down");
  pressed.delete(e.pointerId);
}
document.addEventListener("pointerup", unpress, true);
document.addEventListener("pointercancel", unpress, true);
window.addEventListener("pagehide", () => {
  pressed.forEach((n) => n.classList.remove("finger-down"));
  pressed.clear();
});

// The top image is the opposite sky. Vertical pans still belong to the page.
let lens:
  | { node: HTMLElement; id: number; left: number; top: number }
  | undefined;
function moveLens(e: PointerEvent) {
  if (!lens || lens.id !== e.pointerId) return;
  const { node, left, top } = lens;
  node.style.setProperty("--finger-x", e.clientX - left + "px");
  node.style.setProperty("--finger-y", e.clientY - top + "px");
}
document.addEventListener(
  "pointerdown",
  (e) => {
    if (
      !phone.matches ||
      reduce.matches ||
      !e.isPrimary ||
      !(e.target instanceof Element) ||
      e.target.closest("button")
    )
      return;
    const node = e.target.closest<HTMLElement>("sky-portrait.welcome");
    if (!node) return;
    const { left, top } = node.getBoundingClientRect();
    lens = { node, id: e.pointerId, left, top };
    node.setPointerCapture(e.pointerId);
    moveLens(e);
    node.classList.add("peeking");
  },
  { passive: true },
);
document.addEventListener("pointermove", moveLens, { passive: true });
function releaseLens(e: PointerEvent) {
  if (lens?.id !== e.pointerId) return;
  lens.node.classList.remove("peeking");
  lens = undefined;
}
document.addEventListener("pointerup", releaseLens, true);
document.addEventListener("pointercancel", releaseLens, true);
document.addEventListener("lostpointercapture", releaseLens, true);
