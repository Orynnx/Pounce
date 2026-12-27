class SignatureDisc extends HTMLElement {
  dispose?: () => void;
  connectedCallback() {
    const card = this.parentElement!;
    const ball = card.querySelector<HTMLElement>("p i");
    const flower = this.querySelector("svg");
    if (!ball || !flower) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const events = new AbortController();
    const options = { signal: events.signal };
    let frame = 0,
      last = 0,
      launch = 0,
      windup = 0;
    let hover = false,
      replay = false,
      x = 0,
      y = 0,
      radius = 1,
      outbound = 0;
    let startX = 0,
      startY = 0,
      back = 0,
      elapsed = 0;
    let bx = 0,
      by = 0;
    let recall: { x: number; y: number; duration: number } | undefined;
    const gravity = 3000,
      contact = 0.088,
      landing = 0.145;
    const nx = Math.cos((50 * Math.PI) / 180),
      ny = Math.sin((50 * Math.PI) / 180);
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = launch = windup = 0;
      bx = by = elapsed = startX = startY = 0;
      replay = false;
      recall = undefined;
      ball.style.removeProperty("transform");
      flower.style.removeProperty("transform");
    };
    const tick = (time: number) => {
      if (!launch) {
        windup += ((hover ? 1 : -1) * Math.max(0, time - last)) / 90;
        last = time;
        if (windup <= 0 && !hover) return reset();
        if (windup < 1) {
          const s = 0.2 * Math.sin(windup * Math.PI);
          ball.style.transform = `translateY(${s * 5}px) scale(${1 + s},${1 - s})`;
          frame = requestAnimationFrame(tick);
          return;
        }
        launch = time - (windup - 1) * 90;
      }
      let t = Math.max(0, (time - launch) / 1000);
      // 从上一帧的实际位置重新发射。贴着花瓣时先等接触结束，避免零距二次碰撞。
      if (replay && (recall || t >= outbound + contact + 0.1)) {
        const height = ((x - bx) * ny) / nx - (y - by);
        if (x - bx >= 25 && height >= 35 && by <= 0) {
          startX = bx;
          startY = by;
          outbound = Math.sqrt((2 * height) / gravity);
          launch = time;
          t = 0;
          replay = false;
          recall = undefined;
        }
      }
      elapsed = t;
      const incomingX = (x - startX) / outbound;
      const incomingY = (y - startY) / outbound + (gravity * outbound) / 2;
      const outgoingX = -x / back;
      const outgoingY = -y / back - (gravity * back) / 2;
      const sinceRelease = recall
        ? t - recall.duration + back
        : t - outbound - contact;
      let squeeze = 0,
        flatten = 0,
        pushX = 0,
        pushY = 0;
      if (recall && t < recall.duration) {
        // 移出时改变一次初速度，之后仍然只受重力，回到句号的原点。
        const remaining = recall.duration - t;
        bx = (recall.x * remaining) / recall.duration;
        by =
          (recall.y * remaining) / recall.duration -
          (gravity * t * remaining) / 2;
      } else if (!recall && t < outbound) {
        bx = startX + incomingX * t;
        by =
          startY + (incomingY - gravity * outbound) * t + (gravity * t * t) / 2;
      } else if (sinceRelease < 0) {
        // The petal absorbs and releases the ball. Match both flight velocities.
        const u = (t - outbound) / contact;
        const a = contact * u * (1 - u) * (1 - u);
        const b = -contact * u * u * (1 - u);
        pushX = incomingX * a + outgoingX * b;
        pushY = incomingY * a + outgoingY * b;
        bx = x + pushX;
        by = y + pushY;
        squeeze = 0.22 * Math.sin(Math.PI * u);
      } else if (sinceRelease < back + landing) {
        const ring = recall
          ? 0
          : Math.sin(38 * sinceRelease) * Math.exp(-17 * sinceRelease);
        pushX = (outgoingX * ring) / 38;
        pushY = (outgoingY * ring) / 38;
        if (sinceRelease < back) {
          bx = x + outgoingX * sinceRelease;
          by =
            y +
            outgoingY * sinceRelease +
            (gravity * sinceRelease * sinceRelease) / 2;
        } else {
          const u = (sinceRelease - back) / landing;
          bx = 0;
          flatten = 0.48 * Math.sin(Math.PI * u) * Math.exp(-2 * u);
          by = flatten * 5;
        }
      } else {
        const again = hover && replay;
        reset();
        if (again) enter();
        return;
      }
      const axis = (sx: number, sy: number) =>
        `rotate(50deg) scale(${sx},${sy}) rotate(-50deg)`;
      const pressure = (pushX * nx + pushY * ny) / radius;
      ball.style.transform =
        `translate(${bx}px,${by}px) scale(${1 + flatten},${1 - flatten}) ` +
        axis(1 - squeeze, 1 + squeeze * 0.7);
      flower.style.transform =
        `translate(${pushX * 0.4}px,${pushY * 0.4}px) ` +
        axis(1 - 0.6 * pressure, 1 + 0.15 * pressure);
      frame = requestAnimationFrame(tick);
    };
    const enter = () => {
      hover = true;
      if (frame) {
        if (launch) replay = true;
        return;
      }
      if (reduced.matches || !this.offsetWidth) return;
      const start = ball.getBoundingClientRect();
      const end = this.getBoundingClientRect();
      radius = end.width * 0.48;
      const reach = radius + start.width / 2;
      x = end.left + end.width / 2 - start.left - start.width / 2 - nx * reach;
      y = end.top + end.height / 2 - start.top - start.height / 2 - ny * reach;
      if (x < 45) return;
      // Solve for a launch whose impact velocity is normal to the ninth petal.
      outbound = Math.sqrt((2 * ((x * ny) / nx - y)) / gravity);
      if (!(outbound > 0)) return;
      back = outbound * 0.86;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    card.addEventListener(
      "pointerenter",
      (e) => {
        if (e.pointerType !== "touch") enter();
      },
      options,
    );
    card.addEventListener(
      "click",
      () => {
        if (innerWidth < 768) enter();
      },
      options,
    );
    const leave = () => {
      hover = replay = false;
      if (!launch || recall || elapsed >= outbound) return;
      const duration = Math.max(
        0.09,
        Math.sqrt((2 * Math.max(0, -by) + bx * 0.55) / gravity),
      );
      recall = { x: bx, y: by, duration };
      launch = performance.now();
    };
    card.addEventListener(
      "pointerleave",
      (e) => {
        if (e.pointerType !== "touch") leave();
      },
      options,
    );
    card.addEventListener("pointercancel", leave, options);
    reduced.addEventListener("change", reset, options);
    window.addEventListener("resize", reset, options);
    this.dispose = () => {
      events.abort();
      reset();
    };
  }
  disconnectedCallback() {
    this.dispose?.();
  }
}
if (!customElements.get("signature-disc"))
  customElements.define("signature-disc", SignatureDisc);

export {};
