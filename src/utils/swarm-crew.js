// 光标属于整场演出。只在任务真正临近时分配人手，不给屏外元素预留光标。
const arrow='<path d="M2 2L22 16L11.5 17.5L6 25Z"/>';
const pen='<path d="M2 2 18 6 22 14 14 22 6 18Z"/><path d="M2 2 11 11M14 22 22 14"/><circle cx="11" cy="11" r="2" fill="white"/>';
const caret='<path d="M0 -9H4V-7H1V8H4V10H-4V8H-1V-7H-4V-9Z"/>';
const clamp=x=>Math.min(1,Math.max(0,x));
const smooth=x=>x*x*(3-2*x);
const mix=(a,b,t)=>a+(b-a)*t;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

// 对应绘制层的两条 CSS 缓动曲线。只求解一次，笔尖沿 SVG 折线匀速前进。
function curve(a,b,c,d) {
    const at=(t,p,q)=>3*t*(1-t)*((1-t)*p+t*q)+t*t*t;
    const lut=Array.from({length:257},(_,i)=>{
        let lo=0,hi=1;
        for (let k=0;k<15;k++) {
            const m=(lo+hi)/2;
            if (at(m,a,c)<i/256) lo=m; else hi=m;
        }
        return at((lo+hi)/2,b,d);
    });
    return t=>mix(lut[Math.floor(t*256)],lut[Math.ceil(t*256)],t*256%1);
}
const ease=curve(.22,.72,.24,1),glide=curve(.42,0,.19,1);
function trace(route,t) {
    const path=route.path;
    let i=route.index||0;
    while (i && path[i].offset>t) i--;
    while (i<path.length-2 && path[i+1].offset<=t) i++;
    route.index=i;
    const a=path[i],b=path[i+1]||a;
    const u=clamp((t-a.offset)/(b.offset-a.offset||1));
    const k=a.easing==="linear" ? u : a.easing==="ease" ? ease(u) : glide(u);
    return {x:mix(a.x,b.x,k),y:mix(a.y,b.y,k)};
}

export function createCrew(stage,active,workers,onRest) {
    const sky=document.createElement("div");
    sky.className="swarm-crew";
    stage.append(sky);
    const roles=workers.map(([,name,color])=>[name,color]).concat([
        ["Copy","#bb3862"],["Ink","#5c56d6"],["Photo","#107eae"],["Edit","#b34621"],["Grid","#127a66"]
    ]);
    const team=roles.map(([name,color],i)=>{
        const node=document.createElement("div");
        node.dataset.worker=name;
        node.className="draft-mouse";
        node.style.color=color;
        node.innerHTML='<svg viewBox="0 0 24 27" width="21" height="24" fill="currentColor" stroke="white" stroke-width="1.6" stroke-linejoin="round">'+arrow+'</svg><b></b>';
        node.lastChild.textContent=name;
        sky.append(node);
        return {node,name,color,i,x:0,y:0,angle:i*2.4,icon:arrow};
    });
    let frame=0,started=0,ending=0,last=0,origin,first=true,previousScroll=scrollY;
    const bounded=p=>({x:Math.max(68,Math.min(innerWidth-68,p.x)),y:Math.max(88,Math.min(innerHeight-60,p.y))});
    function rest() {
        stage.removeAttribute("data-busy");
        stage.dispatchEvent(new Event("swarm:rest"));
    }
    function wake(now) {
        ending=0;
        if (frame) return 0;
        stage.setAttribute("data-busy","");
        started=last=now;
        const upwards=scrollY<previousScroll;
        previousScroll=scrollY;
        origin={x:innerWidth*.5,y:innerHeight*(first ? .34 : upwards ? .22 : .78)};
        for (const a of team) {
            a.x=first ? (a.i%2?innerWidth+32:-32) : origin.x+Math.sin(a.angle)*195;
            a.y=first ? innerHeight*(.14+.13*Math.floor(a.i/2)) : upwards ? -25 : innerHeight+25;
            a.route=null;
            a.vx=a.vy=0;
        }
        const lead=first?350:140;
        first=false;
        frame=requestAnimationFrame(tick);
        return lead;
    }
    function tick(now) {
        const dt=Math.max(1,Math.min(42,now-last));
        last=now;
        const age=now-started;
        if (!active.size && !ending) {
            ending=now;
            for (const a of team) {
                a.from={x:a.x,y:a.y};
                a.left=a.x<innerWidth/2;
                a.vx=a.vy=0;
            }
        }
        const exit=ending?clamp((now-ending)/610):0;
        if (exit>=1) {
            sky.style.opacity="0";
            frame=0;
            rest();
            onRest();
            return;
        }
        sky.style.opacity="1";
        const work=[];
        const sx=scrollX,sy=scrollY;
        let fx=0,fy=0,n=0;
        // 使用内容自身的动画时钟，快速滚动改变延迟时交接点也随之移动。
        for (const job of active.values()) {
            const t=((job.life.currentTime??0)-job.delay)/job.duration;
            const x=job.x+(job.dx||0)-sx,y=job.y+(job.dy||0)-sy;
            for (const r of job.routes) {
                const p=r.path[0],until=(p.offset-t)*job.duration;
                if (t>r.path.at(-1).offset || until>470) continue;
                r.x=x; r.y=y; r.t=t; r.until=until; r.job=job;
                r.target={x:x+p.x,y:y+p.y};
                work.push(r);
                fx+=r.target.x; fy+=r.target.y; n++;
            }
        }
        // 同一个占用时段最多有五对协作者。按先后、距离和擅长的工具就近接单。
        work.sort((a,b)=>a.until-b.until);
        // 若滚动压缩了排期，临近的实际落笔要优先于远期预约。
        if (work.length>team.length) work.length=team.length;
        for (const a of team) if (a.route && !work.includes(a.route)) a.route=null;
        for (const r of work) {
            if (team.some(a=>a.route===r)) continue;
            let best,score=Infinity;
            for (const a of team) {
                if (a.route) continue;
                const affinity=a.name===r.role || (r.tool==="pen" && a.name==="Ink");
                const cost=dist(a,r.target)-(affinity?330:0)+(a.count||0)*32;
                if (cost<score) {best=a;score=cost}
            }
            if (!best) continue;
            best.route=r;
            best.count=(best.count||0)+1;
            r.from={x:best.x,y:best.y};
            r.lead=Math.max(1,r.until);
            r.fan=age<140 && r.lead>270;
            r.job.group.dataset[r.tool==="relay"?"partner":"owner"]=best.name;
            if (r.tool!=="relay") r.job.group.style.color=best.color;
            else r.job.group.style.setProperty("--partner",best.color);
        }
        const focus=bounded(n?{x:fx/n,y:fy/n}:origin);
        const ring=(a,center,radius)=>{
            const angle=a.angle+age*.0027;
            return {x:center.x+Math.cos(angle)*radius,y:center.y+Math.sin(angle)*radius*.74};
        };
        for (const a of team) {
            const r=a.route;
            const working=r && r.until<=0;
            if (ending) {
                // 从收工位置向两侧散开，给光标后的姓名标签留足屏外距离。
                const u=smooth(clamp(exit/.94));
                a.x=mix(a.from.x,a.left ? -160 : innerWidth+160,u);
                a.y=a.from.y+Math.sin(a.angle)*96*u;
            } else if (working) {
                const p=trace(r,r.t);
                a.x=r.x+p.x; a.y=r.y+p.y;
                a.vx=a.vy=0;
            } else if (r) {
                // 两翼先合流，再沿切线飞向各自的落点。
                const progress=clamp(1-r.until/r.lead);
                const fan=r.fan;
                const mid=ring(a,origin,68+a.i*4);
                const u=fan && progress<.57 ? smooth(progress/.57) : smooth(fan?clamp((progress-.57)/.43):progress);
                const start=fan && progress>=.57 ? mid:r.from;
                const dest=fan && progress<.57 ? mid:r.target;
                const bow=Math.sin(Math.PI*u)*(a.i%2?1:-1)*Math.min(54,dist(start,dest)*.18);
                a.x=mix(start.x,dest.x,u)+bow*.35;
                a.y=mix(start.y,dest.y,u)+bow;
            } else {
                // 空闲成员围绕下一处工位流动，保持间距。
                const center=age<260?origin:focus;
                const goal=ring(a,center,75+a.i*8);
                let x=goal.x,y=goal.y;
                for (const b of team) {
                    if (a===b) continue;
                    const d=dist(a,b)||1;
                    const push=Math.max(0,(b.route?84:43)-d)/d;
                    x+=(a.x-b.x)*push; y+=(a.y-b.y)*push;
                }
                const gain=1-Math.exp(-dt/57);
                a.vx=mix(a.vx,(x-a.x)/94,gain);
                a.vy=mix(a.vy,(y-a.y)/94,gain);
                a.x+=a.vx*dt; a.y+=a.vy*dt;
            }
            const node=a.node;
            const tool=working && r.t<r.job.base?r.tool:"";
            const icon=tool==="pen"?pen:tool==="type"?caret:arrow;
            if (a.icon!==icon) {node.firstChild.innerHTML=icon;a.icon=icon}
            if (a.tool!==tool) {node.dataset.tool=tool;a.tool=tool}
            const flip=a.x>innerWidth-130 || (working && r.tool==="relay" && a.x>120);
            const classes="draft-mouse"+(working?" working":"")+(flip?" flip":"")+
                (tool==="duplicate"||tool==="stamp"?" copy-tool":"");
            if (node.className!==classes) node.className=classes;
            node.style.transform="translate3d("+a.x+"px,"+a.y+"px,0)";
        }
        frame=requestAnimationFrame(tick);
    }
    return {
        wake,busy:()=>!!frame,
        dispose(){rest();cancelAnimationFrame(frame)}
    };
}
