// The navbar persists across Swup visits, but inline page scripts can run again.
const topRow = document.getElementById("top-row");
if (topRow && !topRow.hasAttribute("data-scroll-bound")) {
    topRow.setAttribute("data-scroll-bound", "");
    bindScrollNav(topRow);
}

function bindScrollNav(row: HTMLElement) {
    const root = document.documentElement;
    const bar = document.getElementById("navbar")!;
    const dock = document.getElementById("nav-dock")!;
    const desktop = matchMedia("(min-width:768px)");
    const panels = "#display-setting,#search-panel,#light-dark-panel,#nav-menu-panel";
    let collapsed = false;
    let openedAt: number | null = null;
    let preview = false;
    let hoverTimer: number;
    const busy = () => bar.matches(":has(input:focus,:focus-visible)") ||
        !!bar.querySelector(".nav-item[data-open],:is(" + panels + "):not(.float-panel-closed)");
    function clearPreview() {
        clearTimeout(hoverTimer);
        if (preview) dock.inert = true;
        preview = false;
        root.removeAttribute("data-nav-preview");
    }
    function dismissPreview() {
        clearTimeout(hoverTimer);
        if (!preview) return;
        hoverTimer = window.setTimeout(() => {
            if (busy() || visiting || autoScroll) return;
            openedAt = null;
            fold(true);
        },350);
    }
    let visiting = false;
    let autoScroll = false;
    let settleTimer: number;

    // Swup may finish replacing the page before its smooth scroll finishes.
    function settle() {
        clearTimeout(settleTimer);
        if (visiting || autoScroll) return;
        openedAt = null;
        update();
    }
    function awaitScrollStop() {
        clearTimeout(settleTimer);
        settleTimer = window.setTimeout(() => {
            autoScroll = false;
            settle();
        }, 1000);
    }
    document.addEventListener("swup:visit:start", () => {
        clearPreview();
        visiting = true;
        autoScroll = false;
        clearTimeout(settleTimer);
    });
    document.addEventListener("swup:scroll:start", () => {
        autoScroll = true;
    });
    document.addEventListener("swup:scroll:end", () => {
        autoScroll = false;
        settle();
    });
    for (const event of ["swup:visit:end", "swup:visit:abort"]) {
        document.addEventListener(event, () => {
            visiting = false;
            if (autoScroll) awaitScrollStop();
            else settle();
        });
    }

    function fold(value: boolean) {
        if (value) clearPreview();
        if (collapsed === value) return;
        collapsed = value;
        root.toggleAttribute("data-folded", value);
        bar.inert = value;
        dock.inert = !value && !preview;
        dock.setAttribute("aria-expanded", String(!value));
        if (value) {
            bar.querySelectorAll(panels).forEach(panel => panel.classList.add("float-panel-closed"));
            bar.querySelectorAll('[aria-expanded="true"]').forEach(el => el.setAttribute("aria-expanded","false"));
            bar.querySelector(".nav-item[data-open]")?.removeAttribute("data-open");
        }
    }

    function update() {
        // Glass follows the actual scroll position, independently of the folding threshold.
        root.toggleAttribute("data-scrolled", scrollY > 0);
        if (desktop.matches && (visiting || autoScroll)) {
            if (autoScroll && scrollY === 0 && !visiting) {
                autoScroll = false;
                settle();
            }
            return;
        }
        if (!desktop.matches || scrollY <= 24) {
            clearPreview();
            openedAt = null;
            fold(false);
            return;
        }
        if (busy()) return;
        if (openedAt !== null) {
            if (Math.abs(scrollY - openedAt) < 80) return;
            openedAt = null;
            fold(true);
        } else if (scrollY >= 96) fold(true);
    }

    dock.inert = true;
    dock.addEventListener("pointerenter", event => {
        if (!collapsed || event.pointerType !== "mouse") return;
        clearTimeout(hoverTimer);
        hoverTimer = window.setTimeout(() => {
            if (!collapsed || visiting || autoScroll || !dock.matches(":hover")) return;
            openedAt = scrollY;
            preview = true;
            root.setAttribute("data-nav-preview","");
            fold(false);
        },180);
    });
    dock.addEventListener("pointerleave", () => {
        if (!preview) clearTimeout(hoverTimer);
    });
    row.addEventListener("pointerenter", () => { if (preview) clearTimeout(hoverTimer); });
    row.addEventListener("pointerleave", dismissPreview);
    bar.addEventListener("pointerdown", clearPreview);
    dock.addEventListener("click", event => {
        clearPreview();
        if (!collapsed) dock.inert = true;
        openedAt = scrollY;
        fold(false);
        if (!event.detail) bar.querySelector<HTMLElement>(".nav-link")?.focus({preventScroll:true});
    });
    document.addEventListener("pointerdown", event => {
        if (event.target instanceof Element && event.target.closest('a[href]:not([target="_blank"])')) return;
        if (openedAt !== null && !row.contains(event.target as Node)) {
            openedAt = null;
            fold(true);
        }
    });
    document.addEventListener("keydown", event => {
        if (event.key !== "Escape" || openedAt === null) return;
        if (bar.querySelector(".nav-item[data-open]") || bar.querySelector(":is(" + panels + "):not(.float-panel-closed)")) return;
        openedAt = null;
        fold(true);
        dock.focus({preventScroll:true});
    }, true);
    row.addEventListener("focusout", event => {
        if (visiting || autoScroll || (event.relatedTarget instanceof Element && event.relatedTarget.closest("a[href]"))) return;
        if (openedAt !== null && event.relatedTarget instanceof Node && !row.contains(event.relatedTarget)) {
            openedAt = null;
            fold(true);
        }
    });
    window.addEventListener("scroll",update,{passive:true});
    desktop.addEventListener("change",update);
    window.addEventListener("pageshow",update);
    update();
}
export {};
