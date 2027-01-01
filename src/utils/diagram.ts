type Mermaid = {
    initialize(options: Record<string, unknown>): void;
    render(id: string, text: string): Promise<{svg: string}>;
};
let library: Promise<Mermaid> | undefined;
function load() {
    return library ??= new Promise<Mermaid>((resolve, reject) => {
        const script = document.createElement("script");
        script.src = import.meta.env.BASE_URL.replace(/\/$/, "") + "/vendor/mermaid.min.js";
        script.onload = () => {
            const api = (window as Window & {mermaid?: Mermaid}).mermaid;
            if (!api) return reject(new Error("Mermaid did not initialize"));
            api.initialize({startOnLoad:false, securityLevel:"strict", theme:"base", htmlLabels:false,
                themeVariables:{fontFamily:"Google Sans, MiSans VF, sans-serif",primaryColor:"#deeffa",primaryTextColor:"#17354c",primaryBorderColor:"#75adcf",lineColor:"#537d97",secondaryColor:"#ffedc7",tertiaryColor:"#cceee3"},
                flowchart:{htmlLabels:false,curve:"basis",nodeSpacing:36,rankSpacing:48}});
            resolve(api);
        };
        script.onerror = () => { library = undefined; reject(new Error("Mermaid unavailable")); };
        document.head.append(script);
    });
}
let nextId = 0;
class BlogDiagram extends HTMLElement {
    private observer = new IntersectionObserver(entries => {
        if (entries.some(e => e.isIntersecting)) {
            this.observer.disconnect();
            void this.draw();
        }
    }, {rootMargin:"500px"});
    connectedCallback() { if (this.querySelector(":scope > pre")) this.observer.observe(this); }
    disconnectedCallback() { this.observer.disconnect(); }
    private async draw() {
        const source = this.querySelector(":scope > pre");
        if (!source) return;
        try {
            const api = await load();
            if (!this.isConnected) return;
            const id = "diagram-" + ++nextId;
            const text = source.textContent ?? "";
            if (!text.trim()) return;
            const {svg} = await api.render(id, text);
            if (!this.isConnected || source.parentNode !== this) return;
            const chart = document.createElement("div");
            chart.className = "diagram-chart";
            chart.innerHTML = svg;
            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.className = "diagram-toggle";
            toggle.textContent = "查看 Mermaid 源码";
            const panel = document.createElement("div");
            panel.id = id + "-source";
            panel.className = "diagram-source";
            const inner = document.createElement("div");
            panel.append(inner);
            toggle.setAttribute("aria-controls", panel.id);
            const show = (open: boolean) => {
                toggle.setAttribute("aria-expanded",String(open));
                panel.inert = !open;
                panel.classList.toggle("expanded",open);
            };
            show(false);
            toggle.onclick = () => show(panel.inert);
            this.prepend(chart, toggle, panel);
            inner.append(source);
        } catch (error) {
            this.removeAttribute("data-measured");
            console.warn("Diagram source retained",error);
        }
    }
}
if (!customElements.get("blog-diagram")) customElements.define("blog-diagram",BlogDiagram);
