import { h } from "hastscript";

// 仓库链接直接写进正文。脚本未运行时，访客和订阅阅读器也能打开它。
export function GithubCardComponent({ repo, summary }, children) {
	if (children?.length || typeof repo !== "string" || !/^[\w.-]+\/[\w.-]+$/.test(repo)) {
		return h("div.hidden", 'Invalid directive. Use ::github{repo="owner/repo"}');
	}
	const [owner, name] = repo.split("/");
	return h("pounce-github", [
		h("a.card-github.no-styling", { repo, href: `https://github.com/${repo}`, target: "_blank" }, [
			h("div.gc-titlebar", [
				h("div.gc-titlebar-left", [
					h("div.gc-owner", [h("div.gc-avatar"), h("div.gc-user", owner)]),
					h("div.gc-divider", "/"),
					h("div.gc-repo", name),
				]),
				h("div.github-logo"),
			]),
			h("div.gc-description", summary ? { "data-summary": summary } : {}, summary || "在 GitHub 查看仓库"),
			h("div.gc-infobar", { hidden: true }, [
				h("div.gc-stars"), h("div.gc-forks"), h("div.gc-license"), h("span.gc-language"),
			]),
		]),
	]);
}
