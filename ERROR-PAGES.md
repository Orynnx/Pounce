# 错误页与离线预览

错误文案与重试按钮位于 `src/error-pages.ts`。站点的 `error-art.json` 按错误码指定插画，例如 `src/assets/images/stop.webp`。路径相对于合并后的工作目录，未指定时使用 Material Symbols 图标。404 采用站点 `config.ts` 中的 notFound 配置。

401 页面仅展示登录提示，登录入口和认证响应头由接入方提供。

执行 `pnpm build` 后，独立页面位于 `dist/errors/`。直接访问这些文件会返回 200。正式错误响应须由托管服务设置状态码。以下配置用于以 dist 为根目录的 Nginx 站点。

```nginx
error_page 400 /errors/400.html;
error_page 401 /errors/401.html;
error_page 403 /errors/403.html;
error_page 404 /404.html;
error_page 410 /errors/410.html;
error_page 418 /errors/418.html;
error_page 429 /errors/429.html;
error_page 500 /errors/500.html;
error_page 502 /errors/502.html;
error_page 503 /errors/503.html;
error_page 504 /errors/504.html;
location ^~ /errors/ { try_files $uri =404; }
```

如果前方还有反代或 CDN，应在实际生成错误的那一层配置。需要接管代理上游的错误时，仅在对应网页代理 location 中开启 `proxy_intercept_errors on;`，避免影响 API。若静态平台只允许自定义 404，其他页面只能作为预览。

在 HTTPS 或 localhost / 127.0.0.1 打开构建后的主页，等浏览器注册 offline-sw.js 后再断网点击文章。离线画面嵌入 worker，保留目标地址，恢复网络后点击重新尝试。仅处理站内 GET 导航的网络失败，原有 HTTP 错误照常返回。首次离线访问没有已安装的 worker，无法显示自定义页面。文章和用户数据不会由此 worker 缓存。
