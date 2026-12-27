export function createRenderer(c, cfg) {
  const g = c.getContext("2d");
  if (!g) return;
  const { sin, cos, abs, exp, PI } = Math;
  const mode = ["dots", "led", "ascii", "halftone", "flip"].indexOf(cfg.style);
  const dx = [19, 8, 9, 11, 12][mode],
    dy = [19, 8, 13, 11, 12][mode];
  const scene = ["lake", "waves", "texture", "image"].indexOf(cfg.scene);
  const shadeLevel = cfg.fade;
  let W,
    H,
    contentWidth,
    read,
    run,
    enabled,
    light,
    tone,
    time = 0,
    xm = -999,
    ym = -999;
  let pixels,
    movie,
    loading = false;
  function draw() {
    if (!enabled) return;
    let s = pixels ? scene : scene === 3 ? 0 : scene,
      a = Math.max(0, Math.min(1, cfg.intensity)) * (read ? 0.54 : 1),
      t = time,
      sky = tone || (light ? "#11618a" : "#5ccfee"),
      hot = light ? "#ce670f" : "#ffcf72",
      react = cfg.glow;
    g.clearRect(0, 0, W, H);
    g.font = "bold 13px monospace";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const margin = Math.max(0, (W - contentWidth) / 2);
    const radius = Math.min(H * 0.048, W * 0.044, margin * 0.42);
    // Snap the moon to a lamp center so all four quadrants mirror exactly.
    const snap = (n) => (mode === 1 ? Math.floor(n / dx) * dx + dx / 2 : n);
    const centerX = snap(W - Math.min(margin * 0.5, W * 0.08)),
      centerY = snap(H * 0.267);
    // Small odd-diameter sprites need stepped shoulders, especially at 11 and 13 lamps.
    const rings = Math.floor(radius / dx);
    const disk = (rings + (rings === 5 ? 0.66 : 0.5)) * dx;
    for (let x = dx / 2; x < W; x += dx) {
      let u = x / W,
        edge = Math.min(u, 1 - u),
        progress = Math.max(
          0,
          Math.min(
            1,
            (margin + 16 - edge * W) / Math.min(145, margin * 0.48 + 16),
          ),
        ),
        fade =
          shadeLevel === "off"
            ? 1
            : 1 -
              (shadeLevel === "soft" ? 0.72 : 0.96) *
                (1 - progress * progress * (3 - 2 * progress)),
        sun = (x - centerX) / Math.min(H, W * 0.62),
        ridge =
          0.43 +
          0.087 * sin(14 * u - 1) +
          0.033 * cos(55 * u) +
          0.014 * sin(97 * u) +
          0.005 * sin(281 * u),
        mid =
          0.54 +
          0.075 * cos(u * 20 + 2) +
          0.025 * sin(71 * u) +
          0.007 * cos(155 * u),
        near = 0.635 + 0.048 * sin(u * 35 - 2) + 0.012 * cos(89 * u);
      for (let y = dy / 2; y < H; y += dy) {
        let v = y / H,
          q = 0.08,
          warm = false,
          d = (x - xm) ** 2 + (y - ym) ** 2,
          glow = run && react ? exp(-d / 6700) : 0;
        if (read && u < 0.106 && v < 0.47) glow *= 0.15;
        if (mode === 0) {
          g.fillStyle = sky;
          g.globalAlpha = a * fade * (0.31 + glow * 0.55);
          g.beginPath();
          g.arc(x, y, 1 + glow, 0, 2 * PI);
          g.fill();
          continue;
        }
        let rgb = null,
          alpha = 1;
        if (s === 3 && pixels) {
          let idx = 4 * (Math.floor(v * 256) * 400 + Math.floor(u * 400));
          alpha = pixels[idx + 3] / 255;
          if (!alpha) continue;
          const r = pixels[idx],
            green = pixels[idx + 1],
            b = pixels[idx + 2];
          q = (r * 0.3 + green * 0.59 + b * 0.11) / 255;
          if (cfg.originalColors) {
            rgb = "rgb(" + r + "," + green + "," + b + ")";
            q = Math.max(q, (0.68 * Math.max(r, green, b)) / 255);
          }
        } else if (s === 0) {
          const distance =
            mode === 1 ? 0 : Math.hypot(x - centerX, y - centerY);
          q =
            0.055 +
            0.15 * v +
            (sin(x * 78 + y * 56) > 0.996 ? 0.5 + 0.23 * sin(t + x) : 0);
          if (
            mode === 1 &&
            radius > 6 &&
            (x - centerX) ** 2 + (y - centerY) ** 2 <= disk ** 2
          ) {
            q = 1;
            warm = true;
          } else if (mode !== 1 && radius > 6 && distance < radius + 4) {
            q = Math.max(q, Math.min(1, (radius + 4 - distance) / 8));
            warm = true;
          }
          if (v > ridge) q = 0.38 + 0.09 * cos(v * 24);
          if (v > mid) q = 0.68 + 0.1 * sin(v * 29);
          if (v > near) q = 0.25;
          if (v > 0.704) {
            let z = v - 0.704,
              k =
                sin(x * 0.045 + y * 15 + t * 1.7) +
                0.6 * sin(x * 0.079 - y * 32 - t);
            q = 0.08 + (0.28 + 0.19 * cos(z * 44)) * Math.max(0, k);
            if (abs(sun + 0.012 * sin(y + t)) < 0.018 + z * 0.17 && k > 0.25) {
              q = 0.9 - z;
              warm = true;
            }
          }
        } else if (s === 1) {
          let z =
            v -
            0.53 -
            0.17 * sin(u * 10 + t * 0.38) -
            0.06 * sin(17 * u - t * 0.4);
          q =
            0.065 +
            0.91 *
              exp(-z * z * 17) *
              (0.5 + 0.5 * cos(z * 78 + sin(u * 20 + t * 0.55) * 3));
        } else q = 0.28;
        q = Math.min(1, q + 0.35 * glow);
        g.fillStyle = rgb || (warm ? hot : sky);
        g.globalAlpha = a * fade * alpha * (rgb ? 0.86 + 0.14 * glow : q);
        if (mode === 1) g.fillRect(x - 3, y - 3, 6, 6);
        if (mode === 2) {
          g.globalAlpha = a * fade * alpha * (rgb ? 1 : 0.24 + 0.76 * q);
          g.fillText(" .:-=+*#%@"[Math.min(9, Math.floor(q * 10))], x, y);
        }
        if (mode === 3) {
          g.globalAlpha = a * fade * alpha * (rgb ? 1 : 0.75);
          g.beginPath();
          g.arc(x, y, 0.65 + 4.6 * q, 0, 2 * PI);
          g.fill();
        }
        if (mode === 4) {
          let p = s === 2 ? 0.06 : Math.max(0, Math.min(1, (q - 0.32) * 5)),
            f = (t * 0.22 + u * 0.65 + v * 0.33) % 1,
            flip = Math.min(1, abs(f - 0.5) * 20);
          g.globalAlpha =
            a *
            fade *
            alpha *
            (rgb ? 0.52 + 0.48 * p : 0.13 + 0.8 * p) *
            (0.45 + 0.55 * flip);
          g.beginPath();
          g.ellipse(x, y, 4.6, 4.6 * flip, 0, 0, PI * 2);
          g.fill();
        }
      }
    }
  }

  // Decode only the next frame. A static first frame also works without ImageDecoder.
  const tmp =
    typeof OffscreenCanvas === "function"
      ? new OffscreenCanvas(400, 256)
      : document.createElement("canvas");
  tmp.width = 400;
  tmp.height = 256;
  const ctx = tmp.getContext("2d", { willReadFrequently: true });
  function sample(im) {
    const w = im.displayWidth || im.width,
      h = im.displayHeight || im.height,
      r = Math.max(400 / w, 256 / h);
    ctx.clearRect(0, 0, 400, 256);
    ctx.drawImage(im, (400 - w * r) / 2, (256 - h * r) / 2, w * r, h * r);
    pixels = ctx.getImageData(0, 0, 400, 256).data;
  }

  async function loadImage() {
    if (loading || !cfg.image) return;
    loading = true;
    try {
      const response = await fetch(new URL(cfg.image, cfg.base));
      if (!response.ok) throw Error("Image unavailable");
      const file = await response.blob();
      if (file.type === "image/gif" && globalThis.ImageDecoder) {
        const decoder = new ImageDecoder({
          type: file.type,
          data: await file.arrayBuffer(),
          preferAnimation: true,
        });
        await decoder.tracks.ready;
        movie = {
          decoder,
          index: 0,
          count: decoder.tracks.selectedTrack.frameCount,
          remaining: 0,
        };
        await nextFrame();
      } else {
        const im = await createImageBitmap(file);
        sample(im);
        im.close();
      }
      draw();
    } catch (err) {
      console.warn("Background image unavailable", err);
    }
  }
  async function nextFrame() {
    const m = movie;
    m.busy = true;
    try {
      const { image } = await m.decoder.decode({ frameIndex: m.index });
      try {
        sample(image);
        m.remaining += Math.max(30, (image.duration || 100000) / 1000);
        m.index = (m.index + 1) % m.count;
      } finally {
        image.close();
      }
    } catch (err) {
      m.decoder.close();
      movie = null;
    } finally {
      m.busy = false;
    }
  }

  return function render(state) {
    const { scale, elapsed } = state;
    ({ W, H, contentWidth, read, run, enabled, light, tone, xm, ym } = state);
    if (!enabled) return;
    time += elapsed / 1000;
    if (movie && !movie.busy && (movie.remaining -= elapsed) <= 0) nextFrame();
    if (
      c.width !== Math.round(W * scale) ||
      c.height !== Math.round(H * scale)
    ) {
      c.width = Math.round(W * scale);
      c.height = Math.round(H * scale);
    }
    g.setTransform(scale, 0, 0, scale, 0, 0);

    if (scene === 3) loadImage();
    draw();
  };
}
