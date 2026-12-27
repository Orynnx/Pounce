// Keep a readable source fallback if the diagram fails or scripting is disabled.
export function remarkMermaid() {
    return (tree) => {
        function walk(node) {
            if (node.type === "code" && node.lang === "mermaid") {
                const text = node.value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
                node.type = "html";
                node.value = '<blog-diagram><pre>' + text + '</pre></blog-diagram>';
            }
            node.children?.forEach(walk);
        }
        walk(tree);
    };
}

export function rehypeTables() {
    return tree => {
        function wrap(node) {
            if (!node.children) return;
            node.children = node.children.map(child => {
                if (child.tagName === "table") {
                    return {type:"element", tagName:"div", properties:{className:["table-scroll"]}, children:[child]};
                }
                wrap(child);
                return child;
            });
        }
        wrap(tree);
    };
}
