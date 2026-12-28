import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import {OrthographicCamera, Scene, Vector3, WebGLRenderer} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {rigAvatar} from "./avatar-rig.js";

// 以模型原点为转轴，耳尖和下巴两边都给摆动留出空间。
const centerY = .59;
const eyeY = -.54;

function animate(canvas, renderer, scene, camera, model, signal) {
    const rig = rigAvatar(model);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let frame, last, until = 0, timer, blinkStart = -Infinity;
    let visible = true, pointer, drag;
    let expression="", resetAt=0, direction=1, idle=false;
    let nextMood=0, previousMood="";
    const moods = [["wink",340], ["happy",510], ["curious",880], ["pout",470]];
    function react(kind,ms,spontaneous=false) {
        idle=spontaneous;
        blinkStart=-Infinity;
        expression=kind;
        resetAt=performance.now()+ms;
        wake(ms+1050);
    }
    const point = new Vector3();

    function resize() {
        const w = canvas.clientWidth || 360;
        const h = canvas.clientHeight || 280;
        const vertical = Math.max(5.56, 5.95 * h / w);
        camera.top = vertical / 2;
        camera.bottom = -camera.top;
        camera.right = camera.top * w / h;
        camera.left = -camera.right;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        renderer.setSize(w, h, false);
        wake();
    }

    // 用两侧颊肉与毛尖的投影做命中测试，随转头移动，触屏也能轻松拖到。
    function cheekAt(x, y) {
        for (const side of [-1, 1]) {
            for (const [cx, cy, cz] of [[1.05, -1.15, 1.4], [1.72, -.97, .56]]) {
                point.set(side * cx, cy, cz).applyMatrix4(model.matrix);
                if (((point.x - x) / .71) ** 2 + ((point.y - y) / .58) ** 2 < 1) return side;
            }
        }
        return 0;
    }

    function coordinates() {
        const rect = canvas.getBoundingClientRect();
        const scale = 2 * camera.top / rect.height;
        const x = (pointer.x - rect.left - rect.width / 2) * scale;
        const y = centerY - (pointer.y - rect.top - rect.height / 2) * scale;
        return {x, y, scale};
    }

    function draw(now) {
        frame = 0;
        const dt = last ? Math.min(.067, Math.max(0, now - last) / 1000) : 1 / 60;
        last = now;
        const cursor = pointer && coordinates();
        const lookX = drag ? drag.x : (cursor?.x ?? 0);
        const lookY = drag ? drag.y : (cursor?.y ?? eyeY);
        const t = (now - blinkStart) / 215;
        const blink = t > 0 && t < 1 ? Math.sin(Math.PI * t) ** 2 : 0;
        if (now>=resetAt || (idle && canvas.matches(":hover"))) {
            expression="";
            idle=false;
        }
        const cheek=cursor && !drag ? cheekAt(cursor.x,cursor.y) : 0;
        const hover=!expression && cheek ? cheek : 0;
        rig.update(dt, lookX / 5.56, (eyeY - lookY) / 5.56, drag, blink, hover, expression, direction);
        canvas.style.cursor = drag ? "grabbing" : cheek ? "grab" : cursor && tapAt(cursor.x,cursor.y) ? "pointer" : "";
        renderer.render(scene, camera);
        if (now < until) frame = requestAnimationFrame(draw);
        else last = 0;
    }

    // 指针停住且弹簧收敛后不再逐帧占用 GPU。
    function wake(ms = 1350) {
        if (!visible || document.hidden || signal.aborted) return;
        until = Math.max(until, performance.now() + ms);
        if (!frame) frame = requestAnimationFrame(draw);
    }
    // 用同一个定时器安排眨眼和偶尔的小表情，离屏时停止计时。
    function scheduleIdle() {
        clearTimeout(timer);
        if (motion.matches || !visible || document.hidden || signal.aborted) return;
        timer = setTimeout(() => {
            const now = performance.now();
            if (!drag && now > resetAt + 900) {
                if (now >= nextMood && !canvas.matches(":hover")) {
                    const choices = moods.filter(([kind]) => kind !== previousMood);
                    const [kind, ms] = choices[Math.floor(Math.random() * choices.length)];
                    previousMood = kind;
                    direction = Math.random() < .5 ? -1 : 1;
                    react(kind, ms, true);
                    nextMood = now + 8500 + Math.random() * 5200;
                } else {
                    blinkStart = now;
                    wake(260);
                }
            }
            scheduleIdle();
        }, 3150 + Math.random() * 2700);
    }
    function visibility() {
        if (idle) expression="";
        idle=false;
        blinkStart=-Infinity;
        nextMood=performance.now()+5300;
        if (visible && !document.hidden) wake();
        else {
            cancelAnimationFrame(frame);
            frame = last = 0;
        }
        scheduleIdle();
    }

    function move(e) {
        if (!e.isPrimary || (drag && drag.id !== e.pointerId)) return;
        pointer = {x:e.clientX, y:e.clientY};
        if (drag) {
            drag.dx = (pointer.x - drag.startX) * drag.scale;
            drag.dy = (drag.startY - pointer.y) * drag.scale;
        }
        wake();
    }
    function tapAt(x,y) {
        point.set(0,-.95,1.85).applyMatrix4(model.matrix);
        if (Math.hypot(point.x-x,point.y-y)<.38) return "pout";
        point.set(0,.98,1.23).applyMatrix4(model.matrix);
        if (Math.hypot((point.x-x)/1.32,point.y-y)<1) return "happy";
        return "";
    }
    function down(e) {
        if (!e.isPrimary || e.button !== 0 || drag) return;
        move(e);
        const {x,y,scale} = coordinates();
        const side = cheekAt(x, y);
        if (!side) {
            const kind=tapAt(x,y);
            if (kind) react(kind,kind==="happy"?490:430);
            return;
        }
        expression="";
        idle=false;
        canvas.setPointerCapture(e.pointerId);
        drag = {x, y, scale, id:e.pointerId, startX:pointer.x, startY:pointer.y, dx:0, dy:0};
        rig.grab(side);
        e.preventDefault();
    }
    function release(e) {
        if (drag && e && drag.id !== e.pointerId) return;
        if (drag && e?.type==="pointerup") react("happy",270);
        if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
        drag = undefined;
        if (e?.pointerType !== "mouse") pointer = undefined;
        wake();
    }

    const bounds = new ResizeObserver(resize);
    const viewport = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        visibility();
    });
    const oldTouch = canvas.style.touchAction;
    const oldCursor = canvas.style.cursor;
    canvas.style.touchAction = "pan-y pinch-zoom";
    signal.addEventListener("abort", () => {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        bounds.disconnect();
        viewport.disconnect();
        release();
        canvas.style.cursor = oldCursor;
        canvas.style.touchAction = oldTouch;
    }, {once:true});
    canvas.addEventListener("pointerdown", down, {signal});
    canvas.addEventListener("lostpointercapture", release, {signal});
    window.addEventListener("pointermove", move, {signal, passive:true});
    window.addEventListener("pointerup", release, {signal});
    window.addEventListener("pointercancel", release, {signal});
    window.addEventListener("blur", () => release(), {signal});
    document.documentElement.addEventListener("pointerleave", () => { if (!drag) release(); }, {signal});
    document.addEventListener("visibilitychange", visibility, {signal});
    window.addEventListener("scroll", () => wake(), {signal, capture:true, passive:true});
    motion.addEventListener("change", visibility, {signal});
    bounds.observe(canvas);
    viewport.observe(canvas);
    resize();
    cancelAnimationFrame(frame);
    draw(performance.now());
    scheduleIdle();
}

function dispose(model) {
    const assets = new Set();
    model.traverse(node => {
        if (!node.isMesh) return;
        assets.add(node.geometry);
        if (node.skeleton) assets.add(node.skeleton);
        assets.add(node.material);
        if (node.material.map) assets.add(node.material.map);
    });
    for (const asset of assets) {
        asset.dispose();
        asset.image?.close?.();
    }
}

export async function mountAvatar(canvas, modelUrl, signal) {
    const response = await fetch(modelUrl, {signal});
    if (!response.ok) throw new Error(`Avatar HTTP ${response.status}`);
    const {scene:model} = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await response.arrayBuffer(), "");
    const lifetime = new AbortController();
    let renderer;
    const stop = () => {
        lifetime.abort();
        dispose(model);
        renderer?.dispose();
    };
    try {
        signal.throwIfAborted();
        // 首访先展示同尺寸的静帧，避免创建 GL 上下文卡住正在协作的光标。
        const stage = document.querySelector(".swarm-stage[data-busy]");
        if (stage && !canvas.parentElement.matches(":hover")) {
            await new Promise(resolve => {
                const wait = new AbortController();
                const options = {once:true, signal:wait.signal};
                function resume() {
                    clearTimeout(timeout);
                    wait.abort();
                    resolve();
                }
                const timeout = setTimeout(resume, 5000);
                stage.addEventListener("swarm:rest", resume, options);
                canvas.parentElement.addEventListener("pointerenter", resume, options);
                signal.addEventListener("abort", resume, options);
            });
            signal.throwIfAborted();
        }
        renderer = new WebGLRenderer({canvas, antialias:true, alpha:true});
        const scene = new Scene();
        const camera = new OrthographicCamera(-1, 1, 1, -1, .1, 20);
        camera.position.set(0, centerY, 10);
        scene.add(model);
        animate(canvas, renderer, scene, camera, model, lifetime.signal);
        signal.addEventListener("abort", stop, {once:true});
    } catch (error) {
        stop();
        throw error;
    }
}
