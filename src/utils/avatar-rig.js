import {springHair} from "./avatar-springs.js";
import {ClampToEdgeWrapping, Euler, MathUtils, Matrix4, Quaternion, Vector3} from "three";

const {clamp} = MathUtils;

// 临界阻尼附近用于视线跟随，较低阻尼用于软组织和发梢。调用方把长帧切成小步。
class Spring {
    x = 0;
    v = 0;

    step(target, dt, frequency, damping) {
        const w = 2 * Math.PI * frequency;
        this.v += ((target - this.x) * w - 2 * damping * this.v) * w * dt;
        this.x += this.v * dt;
        return this.x;
    }
}

// 将头部坐标系下的动作转到骨骼原有的局部坐标系。保留绑定姿态和父骨传来的摆动。
function joint(root, name) {
    const node = root.getObjectByName(name);
    if (!node) throw new Error(`Avatar joint missing: ${name}`);
    const rest = node.quaternion.clone();
    const basis = node.parent.getWorldQuaternion(new Quaternion());
    const inverse = basis.clone().invert();
    const rotation = new Euler();
    return (pitch, yaw, roll) => {
        node.quaternion.setFromEuler(rotation.set(pitch, yaw, roll, "YXZ"))
            .premultiply(inverse).multiply(basis).multiply(rest);
    };
}

// 蒙皮、表情和描边完成后，在同一空间对脸颊与外层绒毛施加连续的形变。
// 眼睑边缘和鼻梁保持固定，向脸颊外侧放宽范围，避免拉开描边或拉扁眼睛。
function cheekDeformer(model) {
    const toHead = new Matrix4();
    const pull = new Vector3();
    const apply = shader => {
        // V16 下眼睑的白毛边界固定在头部坐标系。用变形后的位置还原 Blender 材质。
        if (shader.defines?.LID_FUR) {
            shader.vertexShader = "varying vec2 lidPosition;\n" + shader.vertexShader.replace(
                "#include <morphtarget_vertex>",
                "#include <morphtarget_vertex>\n lidPosition = transformed.xy;"
            );
            shader.fragmentShader = "varying vec2 lidPosition;\n" + shader.fragmentShader.replace(
                "#include <color_fragment>", `
                #include <color_fragment>
                // 保留深色眼线，只在原本烘焙成白毛的区域恢复蓝灰色。
                float edgeY = -0.687 - 0.0385948 * lidPosition.x * lidPosition.x;
                float dist = lidPosition.y - edgeY;
                float aa = max(fwidth(dist) * 0.5, 0.0001);
                if (diffuseColor.r > 0.5) {
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.278894, 0.346704, 0.527115),
                                           smoothstep(-aa, aa, dist));
                }
            `);
        }
        shader.uniforms.toHead = {value:toHead};
        shader.uniforms.cheekPull = {value:pull};
        shader.vertexShader = `
            uniform mat4 toHead;
            uniform vec3 cheekPull;
        ` + shader.vertexShader.replace("#include <project_vertex>", `
            #include <project_vertex>
            vec3 p = (toHead * modelMatrix * vec4(transformed, 1.0)).xyz;
            float x = p.x * cheekPull.z;
            float edge = smoothstep(1.16, 1.73, x);
            float mask = smoothstep(0.33, 1.34, x)
                       * smoothstep(-0.85, 0.45, p.z + edge * 0.60)
                       * (1.0 - smoothstep(-1.35 + edge * 0.51, -0.83 + edge * 1.05, p.y))
                       * smoothstep(-1.98, -1.37, p.y);
            mvPosition.xy += cheekPull.xy * vec2(1.0, 0.32 + 0.55 * edge) * mask;
            #ifdef INK_SHELL
            // 大幅拉动时让反壳稍稍退后，防止描边从眼窝与闪电纹之间穿出。
            mvPosition.z -= .18 * length(cheekPull.xy) * smoothstep(.4, 1.1, x);
            #endif
            gl_Position = projectionMatrix * mvPosition;
        `);
    };
    model.traverse(node => {
        if (!node.isMesh) return;
        if (/^Lids_[LR]$/.test(node.name)) {
            node.material = node.material.clone();
            node.material.defines = {...node.material.defines, LID_FUR: 1};
        }
        if (node.name.startsWith("Ink_")) node.material.defines = {INK_SHELL:1};
        node.material.onBeforeCompile = apply;
    });
    return (x, y, side) => {
        toHead.copy(model.matrix).invert();
        pull.set(x, y, side);
    };
}

function rigSide(model, side) {
    const suffix = side > 0 ? "L" : "R";
    const bind = stem => joint(model, stem + "_" + suffix);
    // 左右眼共享图像，但 UV 是镜像的，纹理偏移需要分别控制。
    const eye = model.getObjectByName("Eye_" + suffix);
    eye.material = eye.material.clone();
    const iris = eye.material.map = eye.material.map.clone();
    iris.wrapS = iris.wrapT = ClampToEdgeWrapping;
    const ear = bind("Ear_flex"), bend = bind("Ear_bend"), tip = bind("Ear_tip");
    const tuft = bind("Hair_Tuft"), fan = bind("Hair_Fan"), jaw = bind("Hair_Jaw");
    const brow = model.getObjectByName(side>0 ? "Brow" : "Brow_001");
    const lids = [];
    model.getObjectByName("Lids_" + suffix)?.traverse(node => {
        if (node.morphTargetDictionary) lids.push(node);
    });
    const lag = new Spring(), flex = new Spring(), end = new Spring();
    const rate = 3.15 + side * .2;
    return {
        step(yaw, pitch, dt) {
            lag.step(yaw, dt, rate, .36);
            end.step(lag.x, dt, rate + 1.6, .48);
            flex.step(pitch, dt, rate + .3, .4);
        },
        pose(yaw, pitch, gazeX, gazeY, blink, squeeze, curious, pout) {
            const sway = clamp(lag.x - yaw, -.44, .44);
            const whip = clamp(end.x - lag.x, -.42, .42);
            const nod = clamp(flex.x - pitch, -.32, .32);
            const flop = side * squeeze * .62;
            iris.offset.set(-side * gazeX * .54, -gazeY * .66);
            ear(nod * .49 - .1 * squeeze, sway * .24, sway * .4 - .16 * flop);
            bend(nod * .39, whip * .3, .45 * whip + .17 * sway - .12 * flop);
            tip(nod * .26, whip * .14, .38 * whip - .11 * flop);
            tuft(nod * .5, sway * .42, sway * .8);
            fan(.21 * nod, .4 * sway, .27 * sway + side * .35 * nod);
            jaw(.26 * nod, .52 * sway, .28 * whip + side * .42 * nod);
            // 让眼睑和眉毛共用模型自带的表情，眨眼时收回其他眼睑形变。
            if (brow?.morphTargetDictionary) {
                const k=brow.morphTargetDictionary,v=brow.morphTargetInfluences;
                v[k.BrowUp]=Math.max(0,curious);
                v[k.Worry]=Math.max(0,-curious)*.8;
                v[k.Angry]=pout;
                v[k.Joy]=squeeze;
            }
            for (const {morphTargetDictionary:k, morphTargetInfluences:v} of lids) {
                const open=(1-blink)*(1-squeeze);
                v[k.Worry]=Math.max(0,-curious)*.42*open;
                v[k.Angry]=pout*open;
                // V16 的笑眼按侧独立控制，睁眼幅度随眨眼和笑眼共同衰减。
                if (k.Wide !== undefined) v[k.Wide] = .32 * Math.max(0, curious) * open;
                v[k.Blink] = blink * (1 - squeeze);
                v[k.Blink_arc] = v[k.Blink] * (1 - blink);
                v[k.Joy] = squeeze;
                v[k.Joy_arc] = v[k.Joy] * (1 - squeeze);
            }
        }
    };
}

// 松手后被捏的一侧延续笑眼，另一侧追上，最后一起睁开。
function mixSmile(happy,joy,near) {
    return happy+(1-happy)*joy*(near?1:.28);
}

export function rigAvatar(model) {
    model.updateMatrixWorld(true);
    const springConfig = model.getObjectByName("Hair_Anchor")?.userData.spring15;
    const hairPhysics = springConfig && springHair(model, springConfig);
    const cheeks = cheekDeformer(model);
    const left = rigSide(model, -1), right = rigSide(model, 1);
    const front = joint(model, "Hair_Front");
    const ends = joint(model, "Hair_Front_End");
    const fork = joint(model, "Hair_Fork");
    const yaw = new Spring(), pitch = new Spring(), gazeX = new Spring(), gazeY = new Spring();
    const hair = new Spring(), tips = new Spring(), lift = new Spring();
    const pullX = new Spring(), pullY = new Spring(), squeeze = new Spring();
    const curiosity = new Spring(), smile = new Spring(), pout = new Spring(), wink = new Spring();
    let side = 1;
    return {
        grab(sign) {
            side = sign;
            pullX.v = sign * 1.4;
            squeeze.v = 9;
        },
        update(dt, lookX, lookY, drag, blink, hover, expression, direction) {
            const targetX = .56 * Math.tanh(lookX * 1.7);
            const targetY = .34 * Math.tanh(lookY * 2.1);
            const steps = Math.max(1, Math.ceil(dt * 180));
            const h = dt / steps;
            // 两个方向共用一个椭圆限位，斜拉也不能把鼻尖和眼角扯走。
            const dx = drag ? drag.dx * side : 0;
            const dy = drag ? drag.dy : 0;
            const distance = Math.hypot(dx * .54 / (dx > 0 ? .28 : .17), dy * .45 / .16);
            const resistance = distance ? Math.tanh(distance) / distance : 1;
            const tx = drag ? side * (.03 + .54 * dx * resistance) : 0;
            const ty = .45 * dy * resistance;
            for (let i = 0; i < steps; i++) {
                pullX.step(tx, h, drag ? 7 : 4.9, drag ? .84 : .39);
                pullY.step(ty, h, drag ? 7 : 4.5, drag ? .84 : .41);
                squeeze.step(drag ? 1 : 0, h, 3.8, .76);
                curiosity.step(expression==="curious" ? direction : hover, h, 3.6, .85);
                wink.step(expression==="wink" ? direction : 0, h, 4.7, .86);
                smile.step(expression==="happy" ? 1 : 0, h, expression==="happy" ? 5 : 2.3, .88);
                pout.step(expression==="pout" ? .68 : 0, h, 4, .83);
                yaw.step(targetX + pullX.x * .07, h, 3.4, .83);
                pitch.step(targetY - pullY.x * .1, h, 3.8, .83);
                gazeX.step(targetX * .23 + (targetX - yaw.x) * .28, h, 6, .9);
                gazeY.step(targetY * .32 + (targetY - pitch.x) * .4, h, 6, .9);
                left.step(yaw.x, pitch.x, h);
                right.step(yaw.x, pitch.x, h);
                hair.step(yaw.x, h, 2.8, .38);
                tips.step(hair.x, h, 4, .43);
                lift.step(pitch.x, h, 3.4, .43);
            }
            const joy = clamp(squeeze.x, 0, 1);
            const happy=clamp(smile.x,0,1);
            const grumpy=clamp(pout.x,0,.7)*(1-happy)*(1-joy);
            const curious=clamp(curiosity.x,-1,1)*(1-happy)*(1-joy)*(1-grumpy);
            const winkSide=clamp(wink.x,-1,1)*(1-happy)*(1-joy);
            const roll = -.075 * yaw.x + .036 * side * joy - .052*curious - .055*winkSide;
            model.rotation.set(pitch.x+.045*happy, yaw.x, roll, "YXZ");
            model.position.set(.07 * yaw.x + pullX.x * .1, pullY.x * .1, 0);
            model.updateMatrix();
            cheeks(pullX.x, pullY.x, side);
            const gx = clamp(gazeX.x, -.21, .21), gy = clamp(gazeY.x, -.15, .15);
            const closing=blink;
            left.pose(yaw.x, pitch.x, gx, gy, closing, Math.max(-winkSide,mixSmile(happy,joy,side<0)), -curious, grumpy);
            right.pose(yaw.x, pitch.x, gx, gy, closing, Math.max(winkSide,mixSmile(happy,joy,side>0)), curious, grumpy);
            if (hairPhysics) return hairPhysics(dt);
            const sway = clamp(hair.x - yaw.x, -.4, .4);
            const nod = clamp(lift.x - pitch.x, -.28, .28);
            front(-.25 * nod, .16 * sway, .56 * sway);
            ends(-.4 * nod, 0, .55 * clamp(tips.x - hair.x, -.34, .34));
            fork(-.24 * nod, .12 * sway, .65 * sway);
        }
    };
}
