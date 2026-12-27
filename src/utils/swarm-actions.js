import {layersFor} from "./swarm-model.js";
// 在真实排版上操作，用浏览器量出来的字形位置驱动插入符，不拆分或替换文章节点。
const ease = "cubic-bezier(.22,.72,.24,1)";
const glide = "cubic-bezier(.42,0,.19,1)";
const move = (x,y) => `translate3d(${x}px,${y}px,0)`;
const glyphs = typeof Intl.Segmenter === "function" && new Intl.Segmenter(undefined,{granularity:"grapheme"});

function lineOf(target,b) {
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const walker = document.createTreeWalker(target,NodeFilter.SHOW_TEXT);
    const range = new Range();
    const stops = [];
    let first;
    outer: for (let n=walker.nextNode(); n; n=walker.nextNode()) {
        if (!n.data.trim() || n.parentElement.closest("svg,script,style,[hidden]")) continue;
        let offset = 0;
        for (const part of glyphs ? glyphs.segment(n.data) : n.data) {
            const length = (part.segment ?? part).length;
            range.setStart(n,offset);
            range.setEnd(n,offset+=length);
            const r = range.getBoundingClientRect();
            if (!r.width || !r.height) continue;
            if (first && (r.left < first.left-2 || r.top > first.bottom-3 || stops.length>=36)) break outer;
            first ??= r;
            if (r.right < stops.at(-1)-1) return; // 右向左的文字保留整体入场
            stops.push(r.right);
        }
    }
    if (!first) return;
    return {target,rect,stops:[first.left,...stops].map(x=>x-b.left),y:first.top-b.top,height:first.height};
}

// 先读取整批几何信息，再统一写入动画。每个动作的用时包括靠近、操作、松手。
function primary(el,b,previous) {
    const plan = (tool,ms,extra={})=>({tool,ms,...extra});
    if (el.matches(".badges,.projects")) {
        const items = [...el.querySelectorAll(":scope > small,:scope > span,:scope > a")].filter(n=>n.offsetWidth);
        if (items.length) return plan("stamp",850+Math.min(6,items.length)*235,{items:items.map(node=>{
            const r=node.getBoundingClientRect();
            return {node,x:r.left-b.left+r.width*.69,y:r.top-b.top+r.height*.56};
        })});
    }
    if (el.matches(".signature")) {
        const disc=el.querySelector("signature-disc");
        const petals=[...el.querySelectorAll("signature-disc path")];
        if (disc?.offsetWidth && petals.length) {
            // 保留露在卡片内的每一截曲线。笔尖和描边共用采样点、时间轴。
            const strokes=[];
            for (const petal of petals) {
                const length=petal.getTotalLength();
                const matrix=petal.getScreenCTM();
                if (!matrix || !length) continue;
                const steps=Math.ceil(length/3);
                const points=[];
                let travel=0;
                for (let i=0;i<=steps;i++) {
                    const at=length*i/steps;
                    const pt=petal.getPointAtLength(at).matrixTransform(matrix);
                    const px=pt.x-b.left,py=pt.y-b.top;
                    if (px<0 || px>b.width || py<0 || py>b.height) continue;
                    const prev=points.at(-1);
                    // 笔尖沿裁切边缘移到下一截，不在画外空转。
                    if (prev) travel+=Math.hypot(px-prev.px,py-prev.py);
                    points.push({px,py,at,travel});
                }
                if (travel) strokes.push({petal,length,points,travel});
            }
            if (strokes.length) return plan("pen",2650,{strokes});
        }
    }
    if (el.matches(".hello,.campus,.ticker")) return plan("paint",1430);
    if (el.matches(".portrait,.lake,.welcome,.feature,#post-cover,figure,.scene,.photo-pair,blog-diagram,.avatar,video,img,iframe")) return plan("place",1310);
    if (el.matches("article,.entry,.volume,li") && previous) {
        const dy=previous.top-b.top;
        if (dy<0 && dy>=-b.height-100 && Math.abs(previous.left-b.left)<12 && Math.abs(previous.width-b.width)<24)
            return plan("duplicate",1080,{dy});
    }
    const title = el.matches("h1,h2,h3,h4,p,li,.dateline,.collection-title") ? el :
        el.querySelector(".about-prose h2,.about-prose p,.slogan,.caption b,h2,h3,blockquote p,.title b");
    const line = lineOf(title,b);
    if (line) return plan("type",Math.min(1740,1010+line.stops.length*37),{line});
    return plan("frame",b.height<66?920:1270);
}

export function planAction(el,b,previous) {
    const action=primary(el,b,previous);
    const layers=layersFor(el,b,action);
    if (layers.length) {
        action.layers=layers;
        action.ms+=Math.min(layers.length*285,1460);
    }
    return action;
}

export function animateJob({el,b,lane,plan,stage,delay,duration,done}) {
    const x=Math.round(b.left+scrollX), y=Math.round(b.top+scrollY);
    const w=Math.round(b.width), h=Math.round(b.height);
    const group=document.createElement("div");
    group.className="swarm-job";
    group.dataset.tool=plan.tool;
    group.style.cssText=`left:${x}px;top:${y}px;width:${w}px;height:${h}px;color:${lane.color}`;
    const effects=new Set();
    const base=plan.layers ? 1-Math.min(.59,plan.layers.length*285/plan.ms) : 1;
    let phase=0, span=base;
    function play(target,frames,start=0,end=1,easing="linear") {
        const a=target.animate(frames,{delay:delay+duration*(phase+start*span),duration:duration*span*(end-start),easing,fill:"backwards"});
        effects.add(a);
        return a;
    }
    function part(className) {
        const node=document.createElement("div");
        node.className=className;
        group.append(node);
        return node;
    }
    const fade=(node,a,z)=>play(node,[{opacity:0},{opacity:1}],a,z,ease);
    // 行内文字未必支持 clip-path，落笔之前单独锁住透明度。
    const hold=(node,until)=>play(node,[{opacity:0},{opacity:0}],0,until);
    const pulse=(cx,cy,t,length=.19)=>{
        const ring=part("draft-click");
        ring.style.left=cx+"px";
        ring.style.top=cy+"px";
        play(ring,[{opacity:0,transform:"scale(.15)"},{opacity:1,offset:.12},{opacity:0,transform:"scale(1.25)"}],t,t+length,"ease-out");
    };
    const guides=(a,z)=>{
        const lines=part("draft-lines");
        play(lines,[{opacity:0},{opacity:.62,offset:.31},{opacity:.62,offset:.78},{opacity:0}],a,z);
    };
    const lead=[];
    let path=lead;
    const point=(offset,x,y,easing=glide)=>path.push({offset:phase+span*offset,x,y,easing:easing===ease?"ease":easing});
    switch(plan.tool) {
    case "type": {
        const {target,stops,rect,y:top,height}=plan.line;
        const start=.26, end=.79;
        // 插入符逐字前进。换行后将余下的行一起显现，长文无需等待读完。
        const caret=part("draft-caret");
        caret.style.height=height+"px";
        const clip=[],positions=[];
        const dx=b.left-rect.left;
        for (const [i,left] of stops.entries()) {
            const offset=i/(stops.length-1);
            clip.push({offset:offset*.80,clipPath:`inset(-2px ${Math.max(0,rect.width-left-dx)}px ${Math.max(0,rect.bottom-b.top-top-height-2)}px 0)`,easing:"steps(1,end)"});
            positions.push({offset:offset*.78,transform:move(left,top),easing:"steps(1,end)"});
        }
        fade(el,start,.34);
        if (el!==target) hold(target,start);
        clip.at(-1).easing=ease;
        clip.push({offset:1,clipPath:"inset(-4px)"});
        play(target,clip,start,.93);
        positions.push({...positions.at(-1),offset:1});
        play(caret,positions,start,.94);
        play(caret,[{opacity:0},{opacity:1,offset:.04},{opacity:1,offset:.87},{opacity:0}],.21,.94);
        const sy=top+height*.6;
        point(.2,stops[0],sy);
        point(start,stops[0],sy,"linear");
        point(end,stops.at(-1),sy);
        point(.93,stops.at(-1)+12,sy+5);
        pulse(stops[0],sy,.18);
        break;
    }
    case "stamp": {
        const {items}=plan;
        fade(el,.20,.32);
        const stride=.60/Math.max(1,items.length-1);
        for (const [i,item] of items.entries()) {
            const t=.21+i*stride;
            const prev=items[i-1];
            const from=move(0,-5);
            if (prev) point(t-stride*.78,prev.x,prev.y);
            point(t,item.x,item.y);
            play(item.node,[{opacity:0,transform:from+" scale(.94)"},{opacity:1,transform:"scale(1.04)",offset:.77},{opacity:1,transform:"none"}],
                t,t+Math.min(.15,stride*.45),ease);
            if (items.length<=6) pulse(item.x,item.y,t);
        }
        break;
    }
    case "paint": {
        const cx=Math.min(96,w*.26),cy=h*.51;
        const palette=part("draft-palette");
        palette.style.left=cx+"px";
        palette.style.top=cy+"px";
        palette.innerHTML="<i></i><i></i><i></i>";
        point(.19,cx-25,cy);
        point(.33,cx,cy);
        point(.69,cx,cy);
        point(.85,cx+16,cy-9);
        play(palette,[{opacity:0,transform:"scale(.7)"},{opacity:1,transform:"scale(1)",offset:.18},{opacity:1,offset:.78},{opacity:0,transform:"scale(.93)"}],.09,.53);
        pulse(cx,cy,.33);
        const circle=r=>`circle(${r}px at ${cx}px ${cy}px)`;
        play(el,[{opacity:0,clipPath:circle(0)},{opacity:1,clipPath:circle(Math.hypot(w,h)+22)}],.34,.85,ease);
        break;
    }
    case "pen": {
        fade(el,.19,.32);
        // 从左侧花瓣起笔，顺着花心依次画完。短瓣也留出可辨认的时间。
        const strokes=plan.strokes;
        const first=strokes.reduce((best,s,i)=>s.points[0].px<strokes[best].points[0].px ? i : best,0);
        const total=strokes.reduce((sum,s)=>sum+Math.max(90,s.travel),0);
        let t=.16;
        for (let i=0;i<strokes.length;i++) {
            const {petal,length,points,travel}=strokes[(first+i)%strokes.length];
            const slot=.73*Math.max(90,travel)/total;
            const draw=slot*.88;
            const outline=points.map(({px,py,at,travel:distance})=>{
                const offset=distance/travel;
                point(t+draw*offset,px,py,"linear");
                return {offset,strokeDashoffset:String(length-at)};
            });
            play(petal,[...outline.map(k=>({...k,offset:k.offset*draw/(draw+.045)})),{offset:1,strokeDashoffset:"0"}],t,t+draw+.045);
            const ink={stroke:"currentColor",strokeWidth:"1.8px",strokeDasharray:String(length)};
            play(petal,[
                {...ink,strokeOpacity:0,fillOpacity:0},
                {...ink,strokeOpacity:1,fillOpacity:0,offset:.04},
                {...ink,strokeOpacity:1,fillOpacity:0,offset:draw/(draw+.045)},
                {...ink,strokeOpacity:0,fillOpacity:1}
            ],t,t+draw+.045);
            t+=slot;
        }
        break;
    }
    case "duplicate":
    case "place": {
        const copy=plan.tool==="duplicate";
        const dx=copy?0:Math.min(80,w*.21), dy=copy?plan.dy:-Math.min(54,h*.25);
        const cx=w*.55,cy=h*.49;
        point(.2,cx+dx,cy+dy);
        point(.31,cx+dx,cy+dy);
        point(.69,cx,cy);
        point(.87,cx+15,cy+8);
        pulse(cx+dx,cy+dy,.22);
        play(el,[{opacity:0,transform:"none",easing:"steps(1,end)"},{opacity:0,offset:.04,transform:move(dx,dy)+" scale(.92)"},{opacity:.75,offset:.24,transform:move(dx,dy)+" scale(.96)",easing:glide},{opacity:1,transform:"none"}],.19,.69);
        if (el.matches(".portrait")) {
            const status=el.querySelector(":scope > span");
            if (status) play(status,[{opacity:0,transform:"scale(.5)"},{opacity:1,transform:"scale(1.12)",offset:.72},{opacity:1,transform:"none"}],.62,.9);
        } else guides(.5,.86);
        break;
    }
    default: {
        point(.21,0,0);
        point(.29,0,0);
        point(.71,w,h);
        point(.86,w+7,h-8);
        pulse(0,0,.22);
        guides(.12,.69);
        const box=part("draft-box");
        box.innerHTML="<i></i><i></i><i></i><i></i>";
        play(box,[{transform:"scale(.01)"},{transform:"none"}],.29,.71,glide);
        play(box,[{opacity:0},{opacity:1,offset:.08},{opacity:1,offset:.8},{opacity:0}],.23,.99);
        if (w>200 && h>100) {
            const size=part("draft-size");
            size.textContent=w+" × "+h;
            fade(size,.64,.76);
        }
        fade(el,.43,.80);
    }}

    // 同一张卡最多占用两支笔。底板就绪后在最后一个落点交接，
    // 第二支笔排文字，第一支笔同时放图和控件。
    if (lead.length===1) lead.push({...lead[0],offset:base*.8});
    const routes=[{path:lead,tool:plan.tool,role:plan.tool==="pen"?"Ink":lane.name}];
    if (plan.layers) {
        const tip=lead.at(-1);
        const sign=tip.x>w*.5 ? -1 : 1;
        const partner=[
            {offset:base*.88,x:tip.x+sign*34,y:tip.y-16,easing:glide},
            {offset:base*.97,x:tip.x+sign*12,y:tip.y-6,easing:glide}
        ];
        lead.push({...tip,offset:base*.99});
        const lines=plan.layers.filter(layer=>layer.line);
        const parts=plan.layers.filter(layer=>!layer.line);
        const shared=lines.length && parts.length;
        routes.push({path:partner,tool:"relay",role:lines.length ? "Type" : "Media"});
        const joint=part("draft-click draft-joint");
        joint.style.left=(tip.x+sign*6)+"px";
        joint.style.top=(tip.y-3)+"px";
        play(joint,[{opacity:0,scale:".2"},{opacity:1,offset:.35},{opacity:0,scale:"1.35"}],.92,1.09);
        phase=base;
        span=1-base;
        function draw(layers,route) {
            path=route;
            const step=1/layers.length;
            for (const [i,{node,x:cx,y:cy,image,line,end:right}] of layers.entries()) {
                const hit=(i+.47)*step;
                const end=hit+step*.51;
                point(hit,cx,cy,line ? ease : glide);
                if (line) point(end,right,cy);
                else point(hit+step*.25,cx,cy);
                if (!line && step>.12) pulse(cx,cy,hit,step*.51);
                if (image) {
                    play(node,[{opacity:0,scale:".91"},{opacity:1,scale:"1"}],hit,end,ease);
                } else if (line) {
                    hold(node,hit);
                    play(node,[{clipPath:"inset(-4px 100% -4px 0px)"},{clipPath:"inset(-4px)"}],hit,end,ease);
                } else {
                    play(node,[{opacity:0,translate:"0 5px"},{opacity:1,translate:"none"}],hit,end,ease);
                }
            }
        }
        if (shared) {
            draw(lines,partner);
            draw(parts,lead);
        } else draw(plan.layers,partner);
    }
    phase=0;
    span=1;
    stage.append(group);
    const life=play(group,[{opacity:0},{opacity:1,offset:.09},{opacity:1,offset:.985},{opacity:0}]);
    life.effect.updateTiming({fill:"none"});
    life.addEventListener("finish",done,{once:true});
    return {group,x,y,effects,life,routes,base};
}
