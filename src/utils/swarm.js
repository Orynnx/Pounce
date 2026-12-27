import {createCrew} from "./swarm-crew.js";
import {animateJob, planAction} from "./swarm-actions.js";
/* 先拆布局容器，再由各组件的动作计划安排标题、插图和控件。 */
const groups = [
    "#content-wrapper", "astro-island", "[data-swarm-group]",
    ".about-me", ".portrait-row", ".about-prose", ".spread", "about-row",
    ".home", ".home .cover", ".columns", ".columns > aside", ".side-stack", ".reading", ".cards",
    ".archive", ".volumes", ".lost", ":has(> article.entry)", ":has(> #post-container)",
    "#post-container", ".markdown-content", ".markdown-content section",
    "#sidebar", "#sidebar > div"
].join(",");
const surfaces = ".home .cover,.archive,#post-container,.story.continuation";
const skip = "script,style,link,template,noscript,[hidden],.sr-only,[data-no-swarm]";
const seenKey = "about-assembled-v1";
// 同步缩短进场间隔和绘制时间，保持光标与内容的落点一致。
const playbackRate = 1.6;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let cancel;
let seen = false;
let enabled = false;
try { seen = localStorage.getItem(seenKey)==="1"; } catch {}

function collect(main) {
    const blocks = [];
    function visit(el) {
        if (!el || el.matches(skip)) return;
        // 文章标题和封面已经在卡片转场里完成了移动。
        if (el.matches(groups) || el.matches(".story.continuation") || getComputedStyle(el).display==="contents") {
            for (const child of el.children) visit(child);
        } else if (el.getClientRects().length) {
            blocks.push(el);
        }
    }
    visit(main.querySelector("#content-wrapper"));
    for (const id of ["#sidebar","#toc-wrapper","#main-grid > .footer"]) {
        const el = document.querySelector(id);
        if (el?.getClientRects().length) visit(el);
    }
    return blocks;
}

const workers = [
    [".portrait,.lake,.welcome,#post-cover,figure,.scene,.photo-pair,blog-diagram","Media","#de416b"],
    [".badges:first-child,.signature,.ticker,.side,#sidebar-sticky > *","Style","#8053d8"],
    ["h1,h2,h3,h4,p,.story,.masthead,blockquote,.footer","Type","#008361"],
    [".hello,.feature,.entry,.volume",document.querySelector(".brand")?.textContent.trim().slice(0,15) || "Author","#b85b0d"],
    ["*","Layout","#2373e0"]
];
const move = (x,y) => "translate3d("+x+"px,"+y+"px,0)";


function start(auto) {
    const main = document.querySelector("#swup-container");
    if (!main || reduced.matches) return;
    const about = main.querySelector(".about-me");
    if (auto && (innerWidth < 768 || !about || seen)) return;
    cancel?.();
    if (about) {
        seen = true;
        try { localStorage.setItem(seenKey,"1"); } catch {}
    }

    main.classList.add("turn-arrived");
    const stage = document.createElement("div");
    stage.className = "swarm-stage";
    stage.setAttribute("aria-hidden","true");
    stage.inert = true;
    document.body.append(stage);

    const lanes = workers.map(([match,name,color])=>({match,name,color,until:0}));
    const shells = new Set();
    const pending = new Set();
    const measuring = new Set();
    const played = new WeakSet();
    const active = new Map();
    const crew=createCrew(stage,active,workers,settle);
    let frame = 0;
    let idleTimer;

    function settle() {
        if (cancel!==stop || pending.size || active.size || crew.busy()) return;
        if (!measuring.size) return stop();
        // 给等尺寸的异步小组件一段时间，空锚点不能让整层永久驻留。
        clearTimeout(idleTimer);
        idleTimer=setTimeout(()=>{
            if (!pending.size && !active.size) stop();
        },1200);
    }
    // 滚动打断工作时，一并收回原本为屏幕外任务预订的时间。
    function compact(now) {
        for (const lane of lanes) {
            let until=now;
            for (const job of active.values()) {
                if (job.lane!==lane) continue;
                const advance=job.start-until;
                if (advance>0) {
                    for (const a of job.effects) {
                        const timing=a.effect.getTiming();
                        a.effect.updateTiming({delay:timing.delay-advance});
                    }
                    job.delay-=advance;
                    job.start=until;
                }
                until=Math.max(until,job.start+job.duration);
            }
            lane.until=until;
        }
    }

    function finish(el) {
        const job=active.get(el);
        observer.unobserve(el);
        if (!job) return;
        for (const a of job.effects) a.cancel();
        job.group.remove();
        active.delete(el);
        if (job.lane.el===el) job.lane.until=performance.now();
        settle();
    }

    function reveal(entries) {
        if (cancel!==stop) return;
        // 滚走的任务释放光标。新进入的内容不必排在屏幕外的任务后面。
        let interrupted=false;
        for (const entry of entries) {
            if (entry.isIntersecting || !active.has(entry.target)) continue;
            const el=entry.target;
            const job=active.get(el);
            // 放置和复制会暂时移出屏幕，以落位后的矩形判断是否真的滚走。
            if (["place","duplicate"].includes(job.group.dataset.tool) &&
                job.y < scrollY+innerHeight && job.y+job.height > scrollY && el.isConnected) continue;
            // 离屏时尚未动手的任务，下次滚回原处仍应由光标完成。
            if (performance.now() < job.start+job.duration*job.commit && el.isConnected) {
                played.delete(el);
                pending.add(el);
                el.setAttribute("data-drafting","");
                finish(el);
                observer.observe(el);
            } else finish(el);
            interrupted=true;
        }
        if (interrupted) compact(performance.now());
        const batch = entries.filter(e=>e.isIntersecting && pending.has(e.target) &&
                e.intersectionRect.height >= Math.min(105,e.boundingClientRect.height*.4))
            .map(({target:el})=>({el,b:el.getBoundingClientRect()}))
            .filter(({b})=>b.width>0 && b.height>0)
            .sort((a,b)=>a.b.top-b.b.top || a.b.left-b.b.left);
        if (!batch.length) return;
        const rows=new Map();
        for (const job of batch) {
            const {el,b}=job;
            job.plan=planAction(el,b,rows.get(el.parentElement));
            if (el.matches("article,.entry,.volume,li")) rows.set(el.parentElement,b);
        }
        const now=performance.now();
        const intro=about && !scrollY && batch[0].el.closest(".portrait-row");
        const arrival=crew.wake(now);
        const beats=[0,490,730,1190,1620,2100,2620,2950,3360];
        const dense=active.size+batch.length>14;
        for (const [i,{el,b,plan}] of batch.entries()) {
            pending.delete(el);
            played.add(el);
            el.removeAttribute("data-drafting");
            const preferred=lanes.find(lane=>el.matches(lane.match));
            const free=lanes.reduce((a,b)=>a.until<=b.until ? a : b);
            // 首屏保留注意力顺序。滚动时只安排新进入的块，不等上一屏完成。
            const beat=intro ? beats[Math.min(i,beats.length-1)] : Math.min(i,6)*210;
            const slot=now+Math.max(arrival,beat/playbackRate);
            const lane=preferred.until<=Math.max(slot,free.until)+180/playbackRate ? preferred : free;
            const delay=Math.max(slot-now,lane.until-now);
            const duration=plan.ms * (dense ? .82 : 1)/playbackRate;
            lane.el=el;
            lane.until=now+delay+duration;
            const done=()=>finish(el);
            const job=animateJob({el,b,lane,plan,stage,delay,duration,done});
            const shell=el.closest(surfaces);
            if (shell && shells.delete(shell)) {
                shell.removeAttribute("data-draft-shell");
                job.effects.add(shell.animate([{opacity:0},{opacity:1}],{
                    delay:delay+duration*.17,duration:210/playbackRate,fill:"backwards"
                }));
            }
            const commit=plan.layers ? .91 : .54;
            active.set(el,{...job,lane,delay,start:now+delay,duration,commit,height:b.height});
        }
    }

    const observer = new IntersectionObserver(reveal,{threshold:Array.from({length:41},(_,i)=>i/40)});
    // 空锚点不遮挡、不占队列。异步组件有尺寸时再参加演出。
    const sizes = new ResizeObserver(entries=>{
        for (const {target:el} of entries) {
            if (!measuring.has(el) || !el.offsetWidth || !el.offsetHeight) continue;
            sizes.unobserve(el);
            measuring.delete(el);
            queue(el);
        }
    });
    function queue(el) {
        el.setAttribute("data-drafting","");
        if (!el.offsetWidth || !el.offsetHeight) {
            measuring.add(el);
            sizes.observe(el);
            return;
        }
        pending.add(el);
        observer.observe(el);
    }
    function refresh() {
        const blocks = new Set(collect(main));
        for (const el of main.querySelectorAll(surfaces)) {
            if (played.has(el)) continue;
            if (![...blocks].some(block=>el.contains(block))) continue;
            played.add(el);
            shells.add(el);
            el.setAttribute("data-draft-shell","");
        }
        for (const el of measuring) {
            if (blocks.has(el)) continue;
            sizes.unobserve(el);
            measuring.delete(el);
            el.removeAttribute("data-drafting");
        }
        for (const el of pending) {
            if (blocks.has(el)) continue;
            observer.unobserve(el);
            pending.delete(el);
            el.removeAttribute("data-drafting");
        }
        for (const el of blocks) {
            if (pending.has(el) || played.has(el) || measuring.has(el)) continue;
            queue(el);
        }
    }
    // Svelte 归档和长文分栏可能在首帧之后才挂载。只跟踪布局层，忽略组件内部的计时和绘图。
    const changes = new MutationObserver(records=>{
        if (records.some(r=>r.target.matches(groups) || r.target.matches(".story"))) refresh();
        for (const record of records) {
            if (record.type!=="childList" || record.target.matches(groups) || record.target.closest("[data-drafting]")) continue;
            for (const node of record.addedNodes) {
                if (!(node instanceof HTMLElement) || !node.isConnected || node.matches(skip) || played.has(node) || pending.has(node) || measuring.has(node)) continue;
                if (node.matches("article,section,h1,h2,h3,h4,p,figure,button,[data-swarm-atom]") && node.offsetWidth && node.offsetHeight) queue(node);
            }
        }
    });
    changes.observe(main,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
    function align() {
        if (frame || !active.size) return;
        frame = requestAnimationFrame(()=>{
            frame = 0;
            const boxes = [...active].filter(([,job])=>!["place","duplicate"].includes(job.group.dataset.tool)).map(([el,job])=>[job,el.getBoundingClientRect()]);
            for (const [job,b] of boxes) {
                job.dx=Math.round(b.left+scrollX)-job.x;
                job.dy=Math.round(b.top+scrollY)-job.y;
                job.group.style.transform=move(job.dx,job.dy);
            }
        });
    }
    function stop() {
        if (cancel!==stop) return;
        window.removeEventListener("scroll",align);
        document.removeEventListener("focusin",onInteract);
        document.removeEventListener("pointerdown",onInteract,true);
        cancelAnimationFrame(frame);
        clearTimeout(idleTimer);
        observer.disconnect();
        sizes.disconnect();
        changes.disconnect();
        for (const shell of shells) shell.removeAttribute("data-draft-shell");
        for (const el of [...pending,...measuring]) el.removeAttribute("data-drafting");
        for (const job of active.values()) for (const a of job.effects) a.cancel();
        crew.dispose();
        stage.remove();
        cancel = undefined;
    }
    function onInteract(event) {
        // 只让操作中的区块立即完成。点击空白或已画好的内容不影响后面的滚动。
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (event.type==="pointerdown" && !target.closest("button,a,input,select,textarea,summary,video,live-portrait canvas,[tabindex],[role=button]")) return;
        if (target.closest(".archive .modes")) return stop();
        const shell=target.closest(surfaces);
        if (shell && shells.delete(shell)) shell.removeAttribute("data-draft-shell");
        const waiting = target.closest("[data-drafting]");
        if (waiting && pending.delete(waiting)) {
            observer.unobserve(waiting);
            waiting.removeAttribute("data-drafting");
            played.add(waiting);
        }
        for (const el of active.keys()) {
            if (!el.contains(target)) continue;
            finish(el);
            compact(performance.now());
        }
        settle();
    }
    cancel = stop;
    document.addEventListener("focusin",onInteract);
    document.addEventListener("pointerdown",onInteract,true);
    window.addEventListener("scroll",align,{passive:true});
    refresh();
}

// 保留 Tab 的默认焦点移动。键盘继续操作、页面切换或缩放都可以立刻结束演示。
document.addEventListener("keydown",e=>{
    if (e.key==="Escape" || ((enabled || cancel) && e.key==="Tab" && !e.repeat)) {
        enabled = false;
        cancel?.();
        return;
    }
    if (e.key!=="Tab" || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
    if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest("input,textarea,select,button,a,[role=textbox],dialog"))) return;
    if (reduced.matches) return;
    enabled = true;
    start(false);
});
document.addEventListener("swup:visit:start",()=>cancel?.(),true);
for (const ev of ["pagehide","resize"]) window.addEventListener(ev,()=>cancel?.());
reduced.addEventListener("change",()=>cancel?.());
document.addEventListener("swup:visit:start",e=>{
    const visit = e.detail.visit;
    if (visit && (enabled || (!seen && /\/about\/?$/.test(visit.to.url)))) visit.scroll.animate = false;
});
document.addEventListener("swup:page:view",e=>{
    delete document.documentElement.dataset.swarmBoot;
    start(!enabled);
});
try { start(true); }
finally { delete document.documentElement.dataset.swarmBoot; }
