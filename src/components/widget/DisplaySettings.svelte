<script lang="ts">
    import I18nKey from "@i18n/i18nKey";
    import { i18n } from "@i18n/translation";
    import { getDefaultHue, getHue, previewHue, setHue } from "@utils/setting-utils";

    import { onMount } from "svelte";
    import { background } from "../../config";
    let artOn = true;
    function toggleArt() {
        artOn = !artOn;
        document.documentElement.toggleAttribute("data-art-off", !artOn);
        try { localStorage.setItem("site-art", artOn ? "on" : "off"); } catch {}
    }
    onMount(() => {
        try { artOn = localStorage.getItem("site-art") !== "off"; } catch {}
        const slider = document.getElementById("colorSlider") as HTMLInputElement;
        const root = document.documentElement;
        let frame = 0;
        function preview() {
            hue = slider.valueAsNumber;
            root.toggleAttribute("data-adjusting-hue", true);
            if (!frame) frame = requestAnimationFrame(() => {
                frame = 0;
                previewHue(hue);
            });
        }
        function finish() {
            if (!root.hasAttribute("data-adjusting-hue")) return;
            cancelAnimationFrame(frame);
            frame = 0;
            setHue(hue);
            root.removeAttribute("data-adjusting-hue");
        }
        const trigger = document.getElementById("display-settings-switch")!;
        const panel = document.getElementById("display-setting")!;
        const controller = new AbortController();
        const options = { signal: controller.signal };
        slider.addEventListener("input", preview, options);
        slider.addEventListener("change", finish, options);
        slider.addEventListener("lostpointercapture", finish, options);
        window.addEventListener("blur", finish, options);
        window.addEventListener("pagehide", finish, options);
        let timer: number;
        let dragging = false;
        const cancel = () => window.clearTimeout(timer);
        function show(open: boolean) {
            cancel();
            panel.classList.toggle("float-panel-closed", !open);
            trigger.setAttribute("aria-expanded", String(open));
            if (open) document.getElementById("light-dark-panel")?.classList.add("float-panel-closed");
        }
        function leave() {
            cancel();
            timer = window.setTimeout(() => {
                if (!dragging && !trigger.matches(":hover") && !panel.matches(":hover")) show(false);
            }, 180);
        }
        trigger.addEventListener("pointerenter", e => {
            if (e.pointerType === "mouse") show(true);
        }, options);
        trigger.addEventListener("click", e => {
            const hoverClick = e.detail > 0 && matchMedia("(hover:hover)").matches;
            show(hoverClick || panel.classList.contains("float-panel-closed"));
        }, options);
        panel.addEventListener("pointerenter", cancel, options);
        for (const el of [panel, trigger]) {
            el.addEventListener("pointerleave", e => {
                if (e.pointerType === "mouse") leave();
            }, options);
        }
        panel.addEventListener("pointerdown", () => { dragging = true; }, options);
        const release = (e: PointerEvent) => {
            if (!dragging) return;
            dragging = false;
            if (e.pointerType === "mouse") leave();
        };
        window.addEventListener("pointerup", release, options);
        window.addEventListener("pointercancel", release, options);
        document.addEventListener("pointerover", e => {
            if (e.target instanceof Element && e.target.closest("#scheme-switch") && !dragging) show(false);
        }, options);
        if (trigger.matches(":hover") && matchMedia("(hover:hover)").matches) show(true);
        return () => { finish(); cancel(); controller.abort(); };
    });

    const presets = [
        {name:"海盐", hue:228}, {name:"群青", hue:265},
        {name:"藤紫", hue:300}, {name:"蔷薇", hue:345},
        {name:"陶土", hue:35}, {name:"琥珀", hue:75},
        {name:"松针", hue:150}, {name:"青瓷", hue:185},
    ];
    const defaultHue = getDefaultHue();
    let hue = getHue();
    function randomize() {
        const choices = presets.filter(color => color.hue !== hue);
        setHue(hue = choices[Math.floor(Math.random() * choices.length)].hue);
    }

</script>
<div id="display-setting" class="float-panel float-panel-closed absolute transition-all right-4" role="group" aria-label={i18n(I18nKey.themeColor)}>
    <header>
        <strong>{i18n(I18nKey.themeColor)}</strong>
    <button class="shuffle" on:click={randomize}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c1.6 0 2.8-1.1 4-3M14 9c1.3-1.9 2.5-3 4-3h3m-3-3 3 3-3 3"/>
        </svg>随机配色
    </button>
    </header>
    <div class="swatches">
        {#each presets as color}
            <button class="preset" class:sea-salt={color.hue === 228} style:--tone={color.hue} aria-pressed={hue === color.hue} on:click={() => setHue(hue = color.hue)}>
                <span class="sample" aria-hidden="true"></span>
                {color.name}
                {#if hue === color.hue}
                    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
                        <path d="m2 8 4 4 8-8" stroke="currentColor" stroke-width="2" />
                    </svg>
                {/if}
            </button>
        {/each}
    </div>
    <footer>
        <label for="colorSlider">自定义色相 <output id="hueValue" aria-live="polite">{hue}°</output></label>
        <button class="reset" disabled={hue === defaultHue} on:click={() => setHue(hue = defaultHue)}>恢复默认</button>
    </footer>
    <input aria-label="自定义色相" type="range" min="0" max="360" step="1" id="colorSlider" value={hue} />
    {#if background.enabled}
        <button class="art-toggle" role="switch" aria-checked={artOn} on:click={toggleArt}>点阵背景<span>{artOn ? '开' : '关'}</span></button>
    {/if}
</div>
<style>
    .art-toggle {display:flex;align-items:center;justify-content:space-between;width:100%;padding-top:.75rem;margin-top:.6rem;border-top:1px solid var(--hairline);font-weight:650;font-size:.9rem}
    .art-toggle span {padding:.1rem .65rem;border-radius:1rem;background:var(--btn-regular-bg)}
    .art-toggle[aria-checked=true] span {color:var(--btn-content)}
    @media(max-width:768px){.art-toggle{display:none}}
    /* Avoid restarting color transitions on every slider update. */
    :global(html[data-adjusting-hue] *),
    :global(html[data-adjusting-hue] *::before),
    :global(html[data-adjusting-hue] *::after) { transition:none !important; }
    #display-setting {
        width:min(22rem,calc(100vw - 2rem)); padding:1rem 1.25rem 1.15rem;
        color:var(--ink,var(--deep-text)); background:var(--card-bg);
        --hairline:color-mix(in srgb,currentColor 13%,transparent);
        border:1px solid var(--hairline); box-shadow:0 10px 36px #0e1c3326,0 2px 6px #0e1c330d;
        max-height:calc(100dvh - 6.25rem); overflow:auto;
    }
    :global(.dark) #display-setting { color:var(--ink,#f4f5fa); }
    #display-setting {
        transform-origin:85% top;
        transform:translateY(0) scale(1);
        transition:opacity .18s, transform .24s cubic-bezier(.2,.75,.25,1), visibility 0s;
    }
    #display-setting.float-panel-closed {
        visibility:hidden; transform:translateY(-8px) scale(.975);
        transition:opacity .16s ease-in, transform .18s ease-in, visibility 0s .18s;
    }
    @media(prefers-reduced-motion:reduce) {
        #display-setting, #display-setting.float-panel-closed {transition:none}
    }
    header,footer,.shuffle { display:flex; align-items:center; justify-content:space-between; }
    strong { font-size:1.15rem; }
    .shuffle,.reset { font-size:.82rem; font-weight:600; padding:.35rem .5rem; margin-right:-.5rem; border-radius:var(--radius-small); gap:.35rem; }
    .shuffle:hover,.reset:enabled:hover { background:var(--btn-regular-bg); }
    .reset:disabled { opacity:.5; }
    .swatches { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.5rem; margin:.85rem 0 1.1rem; }
    .preset {
        display:flex; align-items:center; gap:.6rem; font-size:.88rem; font-weight:600;
        padding:.6rem; border-radius:var(--radius-small); border:1px solid var(--hairline);
        transition:background .16s,border-color .16s;
    }
    .sample {
        width:2.65rem; height:1.35rem; border-radius:var(--radius-detail);
        --light:oklch(91% .039 var(--tone)); --deep:oklch(38% .068 var(--tone));
        background:linear-gradient(90deg,var(--deep) 33.33%,var(--sample-accent,oklch(62% .13 var(--tone))) 33.33% 66.66%,var(--light) 66.66%);
    }
    .preset.sea-salt .sample {--light:#dce8f6;--deep:#2c4466;--sample-accent:#517fbd}
    .preset svg { margin-left:auto; }
    .preset:hover { border-color:currentColor; }
    .preset[aria-pressed=true] { background:var(--btn-regular-bg); border-color:var(--btn-content); }
    footer { border-top:1px solid var(--hairline); padding-top:.7rem; font-size:.86rem; font-weight:600; }
    output { font-variant-numeric:tabular-nums; margin-left:.35rem; opacity:.75; }
    input { display:block; appearance:none; width:100%; height:24px; background:transparent; cursor:pointer; margin-top:.25rem; }
    input::-webkit-slider-runnable-track { background:var(--color-selection-bar); height:7px; border-radius:6px; }
    input::-moz-range-track { background:var(--color-selection-bar); height:7px; border-radius:6px; }
    input::-webkit-slider-thumb { appearance:none; width:17px; height:17px; margin-top:-5px; border-radius:50%; border:3px solid white; background:var(--primary); box-shadow:0 0 0 1px #14253e44,0 2px 4px #0003; }
    input::-moz-range-thumb { width:11px; height:11px; border-radius:50%; border:3px solid white; background:var(--primary); box-shadow:0 0 0 1px #14253e44,0 2px 4px #0003; }
    button:focus-visible,input:focus-visible { outline:2px solid currentColor; outline-offset:2px; }
</style>
