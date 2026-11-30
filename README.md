# 云书阁开放平台文档站（OmniRead Developer）

面向书源作者、AI Agent 写源用户与自建服务维护者的静态开发文档站。构建仅依赖本目录（唯一 npm 依赖为 `marked`，零浏览器运行时依赖），产物输出至 `dist/`，全站使用相对路径，兼容本地预览、GitHub Pages 子路径与自定义域名。

## 站点结构

侧边栏按 4 组组织，共生成 12 篇文档页与 1 份 `404.html`：

| 分组 | 路由 | 内容 |
| --- | --- | --- |
| **概览** | `index.html`、`ai-studio.html` | 双轨平台概览（Hero + 路线对照）、AI 写源提示词工作台 |
| **Legado 兼容引擎** | `rules.html`、`media.html`、`authentication.html`、`comments.html` | 规则引擎与 JS 桥接全参考、多媒介（0–4）、动态 `loginUi` / 登录与段评 |
| **OpenAPI v2 协议** | `openapi-next.html`、`server.html` | OpenAPI v2 声明式固定 JSON 协议、自建服务与本地联调 |
| **工具与部署** | `downloads.html`、`validation.html`、`nas.html`、`public-demo.html` | 交互式 JSON 浏览器 + 浏览器书源快速体检器 + 资料包下载、校验发布、NAS / WebDAV 接入、公开示例书库 |

核心交互特性：
- 浅色 / 深色 / 自动主题切换（`localStorage` 持久化，零闪烁加载，自动同步浅深色 App 图标）
- 全站即时搜索（`Cmd+K` / `Ctrl+K` / `/`），基于构建期生成的 `assets/search-index.json`
- 构建期语法高亮、` ```prompt ` 一键复制提示词卡片、H2 + H3 右侧目录与滚动联动
- `downloads.html` 内置离线交互式 JSON 预览器与纯前端书源快速体检器

## 本地构建与验证

需要 Node.js（ESM）与 Python 3：

```bash
npm ci
npm run build   # 清理 dist/、渲染全部页面与搜索索引、打包 ZIP 资料包
npm run check   # 校验 12 个 HTML、锚点、零未改写 .md 链接、搜索索引、全部 JSON 与 ZIP 安全白名单
npm run dev     # http://127.0.0.1:4317 本地预览
```

运行内置 Python 演示服务与 NAS 桥接单元测试：

```bash
python3 -m unittest discover -s content/demo -p 'test_*.py'
python3 -m unittest discover -s content/next/demo -p 'test_*.py'
python3 -m unittest discover -s content/nas-webdav -p 'test_*.py'
```

## 与 iOS 仓库同步规范

`scripts/sync-spec.py` 负责在 `developer-site/content/` 与 iOS 仓库 `docs/book-source/` 之间显式单向同步全部公开规范文件（含 `ai-studio.md`、核心 Markdown、Schema、`examples/`、`demo/`、`next/`）：

```bash
# 从 iOS 仓库导入最新规范到文档站
python3 scripts/sync-spec.py import /absolute/path/to/OmniRead
# 从文档站导出规范到 iOS 仓库
python3 scripts/sync-spec.py export /absolute/path/to/OmniRead
# 校验双方内容是否完全一致
python3 scripts/sync-spec.py check /absolute/path/to/OmniRead
```

同步范围始终排除内部维护文档 `implementation.md`；`content/nas.md` 与 `content/nas-webdav/` 由文档站独立维护。`scripts/package-kits.py` 仅从显式白名单打包公开资料，绝不打包 `.env` 或 `secrets/`。

## 公开静态示例书库

`content/public-demo.md` 与 `content/public-demo/` 提供公开原创小说示例、可直接导入的配置和同内容 TXT；构建复制到 `dist/public-demo/`。修改后运行构建、链接检查及 `python3 scripts/check-public-demo.py`。

## 公网部署

- 文档地址：`https://openapi.omniread.org/`（原 `https://gangz1o.github.io/omniread-source-docs/` 自动跳转）
- 发布分支：`codex/docs-site`（由 `.github/workflows/pages.yml` 自动构建、执行 `npm run check` 与全部 Python 单元测试后发布至 GitHub Pages）
