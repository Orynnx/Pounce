// 从渲染后的结构找落点。段内的强调和图标留给所属的文字或按钮。
// 新模板可用 data-swarm-atom / data-swarm-group 指定合并或拆分的边界。
const skip = 'script,style,link,template,noscript,br,[hidden],.sr-only,[data-no-swarm],.turn-tile';
const media = 'img,picture,video,canvas,iframe,.photo,.thumb,.preview,.pattern,.profile-portrait';
const text = 'p,h1,h2,h3,h4,h5,h6,figcaption,blockquote,pre,code,summary,small,time,dt,dd';
const control = 'button,input,select,textarea,[role="button"],[role="tab"]';
const inline = 'a,span,strong,b,i,em,abbr,sub,sup,kbd,mark,s,small,time,code,br,svg,img';
const unit = '[data-swarm-atom],.entry-meta,.dateline,.meta,.topics,.contacts,.labels,.controls,.reading-meter,school-name,footer-quote,site-age';
const hasText = el => Array.from(el.childNodes).some(n=>n.nodeType===Node.TEXT_NODE && n.data.trim());

export function layersFor(el,b,action) {
    const layers=[];
    // 这些原子对象已由自己的绘制动作处理。例如内联图标不能再被拆成 path。
    if (action.line?.target===el || action.items || el.matches(text+","+media+","+control+",.portrait,[data-swarm-atom],svg,table,details,blog-diagram")) return layers;
    function visit(node) {
        if (node.matches(skip) || node===action.line?.target) return;
        if (node.matches("svg,signature-disc")) return;
        const style=getComputedStyle(node);
        if (style.display==="none" || style.visibility==="hidden") return;
        const r=node.getBoundingClientRect();
        const hasBox=r.width>1 && r.height>1;
        if (!hasBox && style.display!=="contents") return;
        const image=node.matches(media);
        const leaf=node.matches(text) || node.matches(control) || node.matches(unit) || image ||
            (node.matches("a") && !node.querySelector("h1,h2,h3,h4,p,picture,figure,.copy,.caption")) ||
            (hasText(node) && Array.from(node.children).every(child=>child.matches(inline)));
        if (!hasBox || node.contains(action.line?.target) || node.matches("[data-swarm-group]") || (!leaf && node.children.length)) {
            for(const child of node.children) visit(child);
            return;
        }
        if (!leaf && !hasText(node) && style.backgroundImage==="none" && style.backgroundColor==="rgba(0, 0, 0, 0)" && !node.matches("hr")) return;
        // 在容器内部取点，避免把光标带到被 overflow 裁掉的区域。
        const left=Math.max(r.left,b.left), right=Math.min(r.right,b.right);
        const top=Math.max(r.top,b.top), bottom=Math.min(r.bottom,b.bottom);
        if (right<=left || bottom<=top) return;
        const line=!image && node.matches(text+",.quote,.description,b,strong");
        layers.push({node,image,line,
            x:left-b.left+(line?2:Math.min((right-left)*.5,image?145:48)),
            y:top-b.top+Math.min((bottom-top)*.5,image?98:22),
            end:right-b.left});
    }
    // 昼夜图共享一个视差遮罩，切换按钮单独安装。
    const children=el.matches(".welcome") ? el.querySelectorAll(".sky-switch") : el.children;
    for(const child of children) visit(child);
    return layers;
}
