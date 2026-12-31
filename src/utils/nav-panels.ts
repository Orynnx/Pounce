// 顶栏常驻。面板关闭时立即移出焦点顺序，CSS 继续播放原来的过渡。
export const panelSelector = "#display-setting,#search-panel,#light-dark-panel,#nav-menu-panel";
const openTriggers = () => document.querySelectorAll<HTMLElement>(
    "#navbar [aria-controls][aria-expanded=true]",
);

function triggerFor(id: string) {
    return document.querySelector<HTMLElement>(`#navbar [aria-controls="${id}"]`);
}

export function setPanelOpen(id: string, open: boolean): void {
    const panel = document.getElementById(id);
    if (!panel) return;
    const wasOpen = !panel.classList.contains("float-panel-closed");
    panel.inert = !open;
    panel.classList.toggle("float-panel-closed", !open);
    triggerFor(id)?.setAttribute("aria-expanded", String(open));
    if (wasOpen && !open) panel.dispatchEvent(new Event("panel:close"));
}

export function closePanels(): void {
    document.getElementById("navbar")?.querySelectorAll(panelSelector).forEach(panel => {
        setPanelOpen(panel.id, false);
    });
}

export function bindPanelDismissal(): void {
    document.addEventListener("click", event => {
        // 点击重试或清空后，按钮可能已被卸载。按事件原始路径判断是否点在面板内。
        const path = event.composedPath();
        for (const button of openTriggers()) {
            const id = button.getAttribute("aria-controls")!;
            if (id === "light-dark-panel" || path.includes(button)) continue;
            if (id === "search-panel" && path.includes(document.getElementById("search-bar")!)) continue;
            if (id !== "nav-menu-panel" && path.includes(document.getElementById(id)!)) continue;
            setPanelOpen(id, false);
        }
    });
    document.addEventListener("keydown", event => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        if (event.target instanceof Element && event.target.closest("#light-dark-panel")) {
            setPanelOpen("light-dark-panel", false);
            triggerFor("light-dark-panel")?.focus();
            return;
        }
        for (const button of openTriggers()) {
            const id = button.getAttribute("aria-controls")!;
            if (id !== "display-setting" && id !== "nav-menu-panel") continue;
            setPanelOpen(id, false);
            button.focus();
        }
    });
}
