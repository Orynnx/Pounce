/**
 * @typedef {object} Repository
 * @property {number} stargazers_count
 * @property {number} [forks_count]
 * @property {number} [forks]
 * @property {{avatar_url: string}} owner
 * @property {string | null} description
 * @property {string | null} language
 * @property {{spdx_id: string} | null} license
 */

// 这些字段由 rehype-component-github-card 与链接一起生成。
/**
 * @param {Element} card
 * @param {string} selector
 */
function field(card, selector) {
	return /** @type {HTMLElement} */ (card.querySelector(selector));
}

// 卡片跟随文章挂载和卸载，切页后不再处理旧请求。
class GithubCard extends HTMLElement {
	/** @type {AbortController | undefined} */
	request;

	connectedCallback() {
		this.refresh();
	}

	disconnectedCallback() {
		this.request?.abort();
		this.request = undefined;
	}

	async refresh() {
		const card = this.querySelector("a.card-github");
		if (!card || this.request) return;
		const repo = card.getAttribute("repo");
		if (!repo) return;
		this.querySelector(".gc-retry")?.remove();
		const request = new AbortController();
		this.request = request;
		const timeout = setTimeout(() => request.abort(), 10000);
		const description = field(card, ".gc-description");
		// 关于页由作者介绍项目。失败时也保留简介，让重试按钮占用原来的统计行。
		const summary = card.closest(".about-me") ? description.dataset.summary : undefined;
		const info = field(card, ".gc-infobar");
		card.classList.remove("fetch-error");
		card.classList.add("fetch-waiting");
		card.setAttribute("aria-busy", "true");
		info.hidden = false;
		try {
			const response = await fetch(`https://api.github.com/repos/${repo}`, {
				signal: request.signal,
				referrerPolicy: "no-referrer",
			});
			if (!response.ok) throw Error(`GitHub HTTP ${response.status}`);
			/** @type {Repository} */
			const data = await response.json();
			if (this.request !== request) return;
			const forks = data.forks_count ?? data.forks;
			if (
				!Number.isInteger(data.stargazers_count) ||
				typeof forks !== "number" ||
				!Number.isInteger(forks) ||
				!data.owner?.avatar_url
			) {
				throw Error("Incomplete repository data");
			}

			const compact = new Intl.NumberFormat("en-US", {
				notation: "compact",
				maximumFractionDigits: 1,
			});
			description.textContent = summary ||
				data.description?.replace(/:[a-zA-Z0-9_]+:/g, "") ||
				"Description not set";
			field(card, ".gc-language").textContent = data.language ?? "";
			field(card, ".gc-forks").textContent = compact.format(forks);
			field(card, ".gc-stars").textContent = compact.format(
				data.stargazers_count,
			);
			field(card, ".gc-license").textContent =
				data.license?.spdx_id || "no-license";
			const avatar = field(card, ".gc-avatar");
			avatar.style.backgroundImage = `url("${data.owner.avatar_url}")`;
			avatar.style.backgroundColor = "transparent";
		} catch {
			if (this.request !== request) return;
			info.hidden = true;
			description.textContent = summary || "仓库信息暂时无法加载，可前往 GitHub 查看。";
			card.classList.add("fetch-error");
			const retry = document.createElement("button");
			retry.className = "gc-retry";
			retry.type = "button";
			retry.textContent = summary ? "统计加载失败，重试" : "重试";
			retry.onclick = () => this.refresh();
			this.append(retry);
		} finally {
			clearTimeout(timeout);
			if (this.request === request) {
				this.request = undefined;
				card.classList.remove("fetch-waiting");
				card.removeAttribute("aria-busy");
			}
		}
	}
}

if (!customElements.get("pounce-github"))
	customElements.define("pounce-github", GithubCard);

export {};
