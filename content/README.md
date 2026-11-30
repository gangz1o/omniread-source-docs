# 云书阁开放平台 · 书源开发文档

欢迎来到云书阁（OmniRead）开放平台。云书阁面向书源作者、自建数字书库维护者以及使用 AI 辅助写源的开发者，提供**双轨制接入架构**与 **AI 写源工作台**：

- **路线 A：Legado 3.x / Sigma 兼容规则引擎** — 完整兼容阅读生态书源规则、JSoup/CSS/XPath/JSONPath/正则、全链路 `AnalyzeUrl` 选项、JavaScriptCore 桥接（含 `CryptoJS`、`Packages.*`、`QueryTTF`、ZIP/RAR/7z、离屏 `WKWebView`、原生验证码）、交互式 `loginUi`、`exploreUrl` 筛选控件、加密图解密与 `ruleReview` 评论，并支持 OpenAPI v1 原生令牌登录扩展。
- **路线 B：云书阁 OpenAPI v2 固定接口** — 面向自建服务与聚合平台的现代化声明式 JSON 协议。一份配置同时提供小说、漫画、有声书与短剧多媒介聚合、原生 Token / 账号 / API 密钥登录、独立账号中心后台，以及跨媒介段评/神评/漫画弹幕/有声书时间点评论。
- **AI 写源工作台** — 开箱即用的提示词模板与防幻觉引擎速查包，让你把抓包样本交给 Claude、ChatGPT、Gemini、Codex 或 Cursor，直接产出可导入的云书阁书源或 OpenAPI v2 后端适配器。详见 [AI 写源提示词工作台](ai-studio.md)。

## 接入路线选型

| 对比维度 | 路线 A：Legado 兼容规则书源 | 路线 B：OpenAPI v2 固定接口 | NAS / WebDAV 接入 |
| --- | --- | --- | --- |
| 适用场景 | 适配任意现有 HTML / JSON 站点、自建轻量 API 或社区规则书源 | 自建多媒介书库、聚合内容服务、需要账号后台或跨媒介社区评论 | 个人 NAS 私有藏书阅读（直接连库或桥接为可搜索 TXT 书源） |
| 核心配置 | `searchUrl` + `ruleSearch` / `ruleBookInfo` / `ruleToc` / `ruleContent` 等 | 顶层 `omniread` 声明块（`version: 2`，无规则脚本字段） | App 内原生 WebDAV 连接，或运行 Python/Docker WebDAV 桥接服务 |
| 支持媒介 | 小说（`0`）、有声（`1`）、漫画（`2`）、文件下载（`3`）、短剧（`4` 或 `omnireadMediaType: "video"`） | 单源多媒介聚合：`novel` / `comic` / `audiobook` / `video` | 原生 WebDAV 支持本地书库格式；桥接示例面向 TXT 小说 |
| 登录与会话 | 交互式 `loginUi` + `loginUrl` JS、纯网页登录、`variableComment`、OpenAPI v1 `omnireadLogin` | `auth`: `none` / `password` / `apiKey` / `token`，以及独立 `management` 账号后台 | 原生 WebDAV 用账号密码；桥接示例使用 `omnireadLogin`（`apiKey`） |
| 评论与社区 | 小说原生 `ruleReview`（段评/章评）与旧版图片参数网页评论 | 统一只读 `community`：小说段评/神评/本章说、漫画位置弹幕、有声书时间点评论 | 不涉及 |
| 安全与网络 | 普通源允许 HTTP/HTTPS 及自签证书；`omnireadLogin` 强制同源 HTTPS | 生产强制同源 HTTPS；本地开发允许 `localhost` / `127.0.0.1` / `::1` HTTP 回环 | 桥接服务对外需可信 HTTPS 反向代理 |
| 推荐阅读 | [Legado 引擎全参考](rules.md) · [多媒介格式](media.md) | [OpenAPI v2 完整规范](openapi-next.md) · [本地联调](server.md#openapi-v2-本地联调) | [NAS / WebDAV 接入](nas.md) |

## 快速开始路径

### 路径 1：用 AI 几分钟写出一个可用书源

1. 收集目标站点的最小抓包素材（搜索、详情、目录、正文 4 个接口的 URL、请求头和响应片段）。
2. 打开 [AI 写源提示词工作台](ai-studio.md)，复制对应场景的系统提示词与引擎速查包，粘贴给任意 AI Agent。
3. 使用 [交互式示例与在线体检器](downloads.html) 或命令行 `booksource-check` 完成静态校验后，导入云书阁实测。

### 路径 2：基于模板开发 Legado / OpenAPI v1 规则书源

1. 从 [示例与下载中心](downloads.html) 获取 6 份开箱即用的 v1 模板（[novel.json](examples/novel.json)、[comic.json](examples/comic.json)、[audio.json](examples/audio.json)、[video.json](examples/video.json)、[account.json](examples/account.json)、[key.json](examples/key.json)）。
2. 按 [自建服务与联调](server.md) 启动配套 Python 演示服务（仅依赖 Python 3 标准库），在模拟器或局域网中跑通导入、搜索、阅读与登录全流程。
3. 将占位域名 `https://demo.omniread.invalid` 替换为你的服务地址，按 [Legado 引擎全参考](rules.md) 与 [多媒介内容格式](media.md) 定制规则。

### 路径 3：接入云书阁 OpenAPI v2 固定接口

1. 阅读 [OpenAPI v2 完整规范](openapi-next.md)，了解 `omniread` 声明、`ContentRef` 身份模型、聚合提供方与统一评论协议。
2. 参考 [OpenAPI v2 本地联调](server.md#openapi-v2-本地联调) 启动 `next/demo/server.py`（监听 `127.0.0.1:8766`），在 iOS 模拟器直接导入 `http://127.0.0.1:8766/sources.json` 体验 6 份演示配置。
3. 按 [校验、调试与发布](validation.md) 使用 `next/source.schema.json`、`booksource-check` 与真机清单完成交付验证。

## 文档导航

| 文档 | 内容说明 |
| --- | --- |
| [AI 写源提示词工作台](ai-studio.md) | 一键复制 AI 提示词模板、引擎能力防幻觉速查包与排错迭代流程 |
| [Legado 引擎全参考](rules.md) | 全部顶层/规则字段、选择器语法、`AnalyzeUrl` 选项、完整 JS 桥接 API、动态筛选控件与安全边界 |
| [多媒介内容格式](media.md) | 小说、有声书、漫画、文件下载（类型 3）、短剧（类型 4 / 扩展）、图片解密、章节购买与资源请求头白名单 |
| [登录与会话接入](authentication.md) | 交互式 `loginUi`、`loginUrl` JS、`loginCheckJs`、纯网页登录、`variableComment`、v1 `omnireadLogin` 与 v2 `auth`/`management` |
| [评论与段评兼容](comments.md) | LegadoTeam `ruleReview` 原生段评/章评、旧版图片参数 WebKit 评论桥接与 OpenAPI v2 跨媒介评论概览 |
| [OpenAPI v2 完整规范](openapi-next.md) | 固定路由接口、单源多媒介聚合、Token/密码/密钥登录、独立账号后台、漫画弹幕与有声书时间点评论 |
| [自建服务与本地联调](server.md) | v1 演示服务（`:8765`）、OpenAPI v2 演示服务（`:8766`）、模拟器/真机网络与 TLS 策略 |
| [校验、调试与发布](validation.md) | JSON Schema、`booksource-check` 静态检查器、浏览器体检器、设备验收清单与排错对照表 |
| [NAS / WebDAV 接入](nas.md) | App 原生 WebDAV 直连与 WebDAV → TXT 书源桥接服务（Python / Docker Compose） |
| [示例、Schema 与在线体检](downloads.html) | 在线预览并复制全部 JSON 示例与 Schema、浏览器快速体检器、完整开发者资料包下载 |

## 文件格式、身份与合规约定

在编写或分发任意书源配置前，请遵循以下通用约定：

- **文件编码与体积**：UTF-8 严格 JSON（不含注释与尾逗号）。顶层为单个书源对象，或包含 **1–5,000** 个书源对象的非空数组（不要包裹为 `{"sources":[...]}`）。单次导入文件或远程响应上限为 **32 MiB**。
- **去重身份（`bookSourceUrl`）**：`bookSourceUrl` 是导入去重身份与相对地址基准。重新导入相同 `bookSourceUrl` 会原地更新该书源的规则，同时保留本地 ID 和用户的启用开关；仅修改 `bookSourceName` 不会产生新源。
- **地址规范**：`bookSourceUrl` 应为干净的 HTTP(S) 根地址，不携带查询参数、URL 用户名/密码、片段、`##` 或 `,{...}` 选项后缀。详情与章节 URL 应保持长期稳定，临时访问签名仅放在实际媒体资源地址中。
- **无损导出与凭据隔离**：云书阁导出 Legado 书源时会无损保留所有已建模和未建模扩展字段，但**绝不导出** Keychain 中保存的账号密码、Cookie、访问令牌、`loginInfo`、`loginHeader` 或源变量。作者发布配置时也切勿在 `header`、脚本、URL 或注释中硬编码真实凭据。
- **静态检查入口**：在源码仓库根目录可使用内置静态检查工具验证配置（不执行脚本、不联网）：

```bash
swift run --package-path MetadataScraper booksource-check docs/book-source/examples/novel.json
```

- **内容授权与合规**：书源发布者仅可接入其有权分发的内容；对接第三方服务须遵守对方服务条款并取得相应授权。云书阁仅提供客户端阅读与协议适配能力，不托管第三方内容目录或共享账号。
