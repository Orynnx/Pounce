"""离线验证 GitHub 实时卡片，需仓库的 Node 依赖。运行参数同 test_site.py。"""
import subprocess

from playwright.sync_api import expect

from test_site import BrowserTest, ROOT, main


API = "https://api.github.com/repos/example/demo"
REPOSITORY = {
    "description": "Sample repository",
    "owner": {"avatar_url": "data:image/svg+xml,%3Csvg%2F%3E"},
    "stargazers_count": 42, "forks_count": 7,
    "language": "TypeScript", "license": {"spdx_id": "MIT"},
}


class Cards(BrowserTest):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        # 使用隔离的仓库名模拟失败和重试，不干扰关于页上真实的卡片。
        cls.card = subprocess.check_output(["node", "--input-type=module", "-e", """
            import { GithubCardComponent } from './src/plugins/rehype-component-github-card.mjs';
            import { toHtml } from '@expressive-code/core/hast';
            console.log(toHtml(GithubCardComponent({repo:'example/demo'}, [])));
        """], cwd=ROOT, encoding="utf-8")

    def about(self):
        p = self.page()
        p.goto(self.base + "/about/")
        p.wait_for_function("!!customElements.get('pounce-github')")
        return p

    def insert(self, p):
        p.locator(".custom-md").first.evaluate(
            "(el, html) => el.insertAdjacentHTML('afterbegin', html)", self.card)
        return p.locator('pounce-github:has(a[repo="example/demo"])')

    def test_assets_on_navigation(self):
        """检查已下载的规则，防止图片索引再次把按需样式合并进首页。"""
        p = self.page()
        p.goto(self.base + "/")
        rules = p.evaluate("""() => Array.from(document.styleSheets)
            .flatMap(sheet => Array.from(sheet.cssRules, rule => rule.cssText)).join(" ")""")
        for selector in ("pounce-github", ".bdm-warning", ".custom-md spoiler", ".katex-display {"):
            self.assertNotIn(selector, rules, f"首页包含 {selector}")
        self.assertFalse(p.evaluate("!!customElements.get('pounce-github')"))
        self.go(p, "/about/")
        card = p.locator("pounce-github").first
        if not card.count():
            self.skipTest("当前关于页没有仓库卡片")
        expect(card).to_have_css("position", "relative")
        expect(card.locator(".gc-retry")).to_be_visible()
        for width in (320, 390, 1024, 1440):
            p.set_viewport_size({"width": width, "height": 900})
            self.assertTrue(p.locator("pounce-github").evaluate_all(
                "cards => cards.every(c => c.scrollWidth <= c.clientWidth + 1)"))
        self.go(p, "/")
        expect(p.locator("pounce-github")).to_have_count(0)
        expect(p.locator('link[rel="stylesheet"][href*="github-card"]')).to_have_count(0)

    def test_retry(self):
        """断网和限流后保留可点击的仓库链接，重试成功后展示最新数据。"""
        p = self.about()
        headers = {"Access-Control-Allow-Origin": "*"}
        p.route(API, lambda r: r.fulfill(status=200, headers=headers, json=REPOSITORY))
        p.route(API, lambda r: r.fulfill(status=403, headers=headers, json={"message": "limit"}), times=1)
        p.route(API, lambda r: r.abort("internetdisconnected"), times=1)
        card = self.insert(p)
        link = card.locator("a.card-github")
        retry = card.locator(".gc-retry")
        for status in (403, 200):
            expect(retry).to_be_visible()
            expect(card.locator(".gc-infobar")).to_be_hidden()
            expect(link).to_have_attribute("href", "https://github.com/example/demo")
            link.click(trial=True)
            with p.expect_response(API) as response:
                retry.click()
            self.assertEqual(response.value.status, status)
        expect(card.locator(".gc-description")).to_have_text(REPOSITORY["description"])
        expect(card.locator(".gc-infobar")).to_be_visible()
        for key, value in {"stars": "42", "forks": "7", "language": "TypeScript", "license": "MIT"}.items():
            expect(card.locator(".gc-" + key)).to_have_text(value)
        expect(card.locator(".gc-retry,.fetch-error,.fetch-waiting,[aria-busy=true]")).to_have_count(0)

    def test_leave_about(self):
        """切页须取消未完成的请求。即使旧响应迟到，也不能再更新已卸载的卡片。"""
        p = self.about()
        # 保留一个可延迟完成的响应，故意让它在收到 abort 之后才返回。
        p.evaluate("""api => {
            const fetch = window.fetch;
            window.fetch = (url, options) => {
                if (url !== api) return fetch(url, options);
                window.cardSignal = options.signal;
                return new Promise(resolve => { window.finishCard = resolve; });
            };
        }""", API)
        card = self.insert(p)
        card.evaluate("el => { window.oldCard = el; }")
        self.assertFalse(p.evaluate("cardSignal.aborted"))
        self.go(p, "/")
        self.assertFalse(p.evaluate("oldCard.isConnected"))
        self.assertTrue(p.evaluate("cardSignal.aborted"))
        before = p.evaluate("oldCard.querySelector('.gc-description').textContent")
        p.evaluate("""async data => {
            finishCard(Response.json(data));
            await new Promise(requestAnimationFrame);
        }""", REPOSITORY)
        self.assertEqual(p.evaluate("oldCard.querySelector('.gc-description').textContent"), before)
        self.assertFalse(p.evaluate("!!oldCard.querySelector('.gc-retry')"))


if __name__ == "__main__":
    main()
