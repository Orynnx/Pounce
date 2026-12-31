// 这份样式只交给 <pounce-audio> 的 Shadow DOM。单独的 .css 文件也会被本站构建打进全局样式，
// 其中的 button 规则会让关于页的图标和文字上下分行。用字符串导出，保留原来的作用范围。
const styles: string = /* css */ `:host {
  display: block;
  margin: 1.6em 0;
  container-type: inline-size;
}
* {
  box-sizing: border-box;
}
.player {
  --soft: var(--btn-regular-bg, #dfedf8);
  --accent: var(--btn-content, #184f81);
  --rail: color-mix(in srgb, var(--accent) 34%, transparent);
  --ink: currentColor;
  --paper: var(--card-bg, #fff);
  line-height: 1.45;
}
.line,
.times,
.compact {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}
button {
  font: inherit;
  border: 0;
  display: grid;
  place-items: center;
  cursor: pointer;
  touch-action: manipulation;
  padding: 0;
}
button:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 3px;
}
svg {
  fill: currentColor;
}
.player {
  position: relative;
  overflow: hidden;
  border-radius: 22px;
  isolation: isolate;
  font-variant-numeric: tabular-nums;
}

.hero {
  --accent: var(--btn-content, #184f81);
  --rail: color-mix(in srgb, var(--accent) 30%, transparent);
  --on: var(--card-bg, white);
  background: var(--mist, var(--btn-regular-bg, #dfedf8));
  color: var(--ink, currentColor);
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  column-gap: 24px;
  align-items: center;
  padding: 16px 26px 16px 16px;
}
.art {
  grid-row: 1/4;
  display: block;
  width: 144px;
  height: 144px;
  object-fit: cover;
  object-position: center;
  border-radius: 12px;
  box-shadow: 0 3px 9px #10253d24;
}
.hero .line {
  padding-top: 4px;
}
.hero .times {
  padding-bottom: 4px;
}
.title {
  font-size: 24px;
  line-height: 1.36;
  font-weight: 700;
  letter-spacing: -0.02em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.desc {
  font-size: 15px;
  color: inherit;
  opacity: 0.76;
  margin-top: 3px;
}
.line > div,
.compact > div {
  min-width: 0;
  flex: 1;
}
.play {
  width: 56px;
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--accent);
  color: var(--on, var(--paper));
  transition:
    border-radius 0.42s cubic-bezier(0.2, 0.85, 0.26, 1.22),
    scale 0.23s;
  flex: none;
}
.playing .play {
  border-radius: 28%;
}
.play:hover {
  scale: 1.05;
}
.play:active {
  scale: 0.92;
}
.play svg {
  width: 49%;
  grid-area: 1/1;
  transition:
    opacity 0.17s,
    transform 0.29s cubic-bezier(0.2, 0.9, 0.3, 1.2);
}
.play svg + svg,
.playing .play svg:first-child {
  opacity: 0;
  transform: scale(0.45);
}
.playing .play svg + svg {
  opacity: 1;
  transform: scale(1);
}
.seek:has(:focus-visible) {
  outline: 2px solid currentColor;
  outline-offset: -3px;
}
.seek {
  height: 40px;
  position: relative;
  color: var(--accent);
  cursor: pointer;
  display: block;
  border-radius: 8px;
}
.hero .seek {
  margin-top: 12px;
}
.seek input[type="range"],
.seek canvas {
  position: absolute;
  width: 100%;
  height: 100%;
  inset: 0;
  margin: 0;
}
.seek input[type="range"] {
  opacity: 0;
  cursor: pointer;
  touch-action: pan-y;
}
.times {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.2;
}
.compact {
  background: var(--soft);
  padding: 18px 24px;
  gap: 20px;
  color: var(--accent);
}
.compact .play {
  width: 54px;
}
.compact .title {
  font-size: 18px;
  color: var(--ink);
  margin-right: auto;
}
.compact .times {
  font-size: 13px;
  gap: 6px;
}
.total {
  opacity: 0.8;
}
.compact .seek {
  margin-bottom: -7px;
}
@container (max-width:620px) {
  .hero {
    padding: 16px;
    column-gap: 12px;
  }
  .title {
    font-size: clamp(16px, 4.6vw, 20px);
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .desc {
    font-size: 13px;
  }
  .play {
    width: 46px;
  }
  .hero .line {
    padding: 0;
    gap: 8px;
  }
  .hero .seek {
    margin-top: 10px;
  }
  .hero .seek,
  .hero .times {
    grid-column: 1/-1;
  }
  .hero .times {
    padding: 0;
    font-size: 13px;
  }
  .art {
    grid-row: 1;
    width: 72px;
    height: 72px;
    border-radius: 9px;
  }
  .compact {
    gap: 12px;
    padding: 16px 14px;
  }
  .compact .title {
    font-size: 16px;
  }
  .compact .play {
    width: 44px;
  }
  .compact .times {
    font-size: 12px;
  }
  .player {
    border-radius: 18px;
  }
}
@media (prefers-reduced-motion: reduce) {
  *,
  :before {
    transition: none !important;
  }
}
.compact .info {
  margin-right: auto;
  min-width: 0;
  text-align: left;
}
.compact .desc {
  font-size: 13px;
}
.times {
  white-space: nowrap;
}
.desc {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.desc:empty {
  display: none;
}
.hero .title {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.art {
  pointer-events: none;
}
`;

export default styles;
