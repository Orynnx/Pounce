export function bouncePeriod(dot: HTMLElement, settle: boolean): void {
  const running = dot.getAnimations().find((a) => a.id === "period-hop");
  if (settle && !running) return;
  // 先记住当前姿态，再中断动画，避免落地时再次触发造成跳帧。
  const style = getComputedStyle(dot);
  const pose = style.transform;
  const height = Math.max(
    0,
    -new DOMMatrixReadOnly(pose === "none" ? undefined : pose).m42 /
      parseFloat(style.fontSize),
  );
  running?.cancel();
  const up = "cubic-bezier(.333,.667,.667,1)";
  const down = "cubic-bezier(.333,0,.667,.333)";
  const frames: Keyframe[] = [
    { transform: pose, easing: settle ? down : up, offset: 0 },
  ];
  let ms = 0;
  function step(dt: number, y: number, x = 1, squash = 1, easing = "linear") {
    ms += dt;
    frames.push({
      transform: `translateY(${-y}em) scale(${x},${squash})`,
      offset: ms,
      easing,
    });
  }
  if (!settle) {
    if (height < 0.01) {
      step(72, 0, 1.17, 0.81);
      step(16, 0.094, 1, 1, up);
    }
    const peak = Math.min(0.74, 0.59 + height * 0.32);
    step(
      Math.max(65, 230 * Math.sqrt(peak - Math.max(0.094, height))),
      peak,
      1,
      1,
      down,
    );
    step(250 * Math.sqrt(peak), 0, 0.94, 1.06);
    step(32, 0, 1.18, 0.8);
    step(16, 0.045, 1, 1, up);
    step(80, 0.148, 1, 1, down);
    step(96, 0);
  } else {
    step(52 + 135 * Math.sqrt(height), 0);
  }
  step(24, 0, 1.07, 0.93);
  step(8, 0.011, 1, 1, up);
  step(40, 0.037, 1, 1, down);
  step(48, 0);
  for (const frame of frames) frame.offset = Number(frame.offset) / ms;
  dot.animate(frames, { id: "period-hop", duration: ms });
}

// 模板在常驻导航中注册手机交互，首次从文章切回首页时也能直接点按。
document.addEventListener("click", (event) => {
  if (
    innerWidth >= 768 ||
    matchMedia("(prefers-reduced-motion:reduce)").matches ||
    !(event.target instanceof Element)
  )
    return;
  const dot = event.target
    .closest(".home .masthead")
    ?.querySelector<HTMLElement>(".signature span");
  if (dot && !event.target.closest("a")) bouncePeriod(dot, false);
});
document.addEventListener(
  "click",
  (event) => {
    if (!(event.target instanceof Element)) return;
    const cover = event.target.closest(".sky-switch")?.closest(".welcome");
    if (cover) {
      const night =
        cover.getAttribute("data-sky") === "night" ||
        (!cover.hasAttribute("data-sky") &&
          document.documentElement.classList.contains("dark"));
      cover.setAttribute("data-sky", night ? "day" : "night");
    }
  },
  { capture: true },
);
