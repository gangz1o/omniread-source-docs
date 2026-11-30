# 校验、调试与发布

云书阁提供**三层校验体系**，覆盖编辑器实时提示、离线静态检查器、自动化回归与真机验收。三层检查各司其职、互为补充：静态检查通过并不代表真实服务器在线或媒体编码可播放，公开发布前务必完成真机联调。

## 1. 第一层：JSON Schema 与浏览器快速体检

### 编辑器 JSON Schema 校验

根据接入路线，在编辑器中关联对应的 Draft 2020-12 Schema：

- **Legado 兼容书源 / OpenAPI v1 扩展**：[source.schema.json](source.schema.json) — 校验 `bookSourceType`（`0`–`4`）、搜索或发现入口、`bookSourceType: 3` 的 `ruleBookInfo.downloadUrls`、全部已建模的 Legado 顶层与规则字段，以及 `omnireadLogin` / `omnireadMediaType` 互斥约束。
- **OpenAPI v2 固定接口书源**：[next/source.schema.json](next/source.schema.json) — 校验严格顶层白名单、`omniread.version == 2`、`apiBaseUrl` 末尾斜杠、`providers` 结构、`auth` / `management` / `community` 组合形状。

### 在线浏览器快速体检器

无需配置本地开发环境，直接打开 [示例、Schema 与在线体检](downloads.html)，粘贴任意 Legado 或 OpenAPI v2 JSON 即可实时检查结构、模式识别与常见 AI/手写陷阱（如误用 `legado://`、混用 `omnireadLogin` 与 `loginUi`、`java.aesEncodeToString` 反向解密陷阱、未桥接包调用等）。

## 2. 第二层：`booksource-check` 静态命令行检查器

在 iOS 源码仓库根目录运行内置静态校验 CLI（**不联网、不执行任何书源脚本**，且绝不向日志回显原始 JSON、脚本或凭据）：

```bash
swift run --package-path MetadataScraper booksource-check docs/book-source/examples/novel.json
```

也可直接校验 OpenAPI v2 配置：

```bash
swift run --package-path MetadataScraper booksource-check docs/book-source/next/aggregate.json
```

### 检查项与退出码

`booksource-check` 直接复用云书阁 App 的 `LegadoBookSourceParser`，检查以下规则：

- **文件与体积**：单文件 ≤ **32 MiB**；顶层为单个对象或 **1–5,000** 个对象数组；`bookSourceUrl` 为干净的 HTTP(S) 根地址且数组内无重复。
- **媒介类型与入口**：支持 `bookSourceType` 为整数 **`0`、`1`、`2`、`3`、`4`**。
  - `bookSourceType == 3`（文件/直链下载源）：要求 `ruleBookInfo.downloadUrls`（或 `downloadUrl`）非空，不再强制 `ruleToc` 与 `ruleContent`。
  - 纯发现源（未提供 `searchUrl`/`ruleSearch`，但同时声明了 `exploreUrl` 与 `ruleExplore`）：输出提示并校验 `ruleExplore` 必填字段，不再误报错误。
- **登录与脚本特征**：
  - 校验 `omnireadLogin` 不与 `loginUrl`/`loginUi`/`loginCheckJs` 混用，且满足严格同源 HTTPS。
  - 校验 `loginUi` 为非空字符串，静态数组时检查其是否为合法 RowUi JSON 数组。
  - 扫描脚本中调用的 `java.*` 方法，对未桥接方法输出提示。
  - 校验 `concurrentRate` 格式与顶层 `header` 字符串类型。
- **OpenAPI v2 语义校验**：当存在 `omniread` 块时，自动校验严格顶层白名单、体积 ≤ 64 KiB、`providers` 媒介并集等于顶层 `mediaTypes`、相对路径格式与 `community` 合法组合。

| 退出码 | 含义 |
| --- | --- |
| `0` | 通过检查，0 个错误（可能包含提示信息） |
| `1` | JSON 格式错误、文件超限或存在书源规范错误 |
| `2` | 命令行参数用法错误 |

## 3. 第三层：自动化回归与真机验收清单

### 自动化回归测试

在源码仓库中运行配套测试套件：

```bash
# Swift 引擎规则、原生登录与 OpenAPI v2 协议测试
swift test --package-path MetadataScraper --filter 'BookSourceSpecificationExamplesTests|BookSourceNativeLoginTests|BookSourceOpenAPITests'

# Python 演示服务与 NAS 桥接单元测试
python3 -m unittest discover -s docs/book-source/demo -p 'test_*.py'
python3 -m unittest discover -s docs/book-source/next/demo -p 'test_*.py'
```

### 真机交付验收清单

| 验证维度 | 必测场景 |
| --- | --- |
| 导入与更新 | 文件/URL/粘贴导入；重复导入同 `bookSourceUrl` 保留启用状态；导出再导入字段无损且**不含任何凭据** |
| 搜索与发现 | 中文关键词、空结果、翻页至末页停止；`exploreUrl` 分类与 Sigma 筛选控件切换及 `infoMap` 持久化 |
| 详情与目录 | 封面（含 `coverDecodeJs`）、简介、多页目录（`nextTocUrl`）、倒序反转（`-`）、卷标题（`isVolume`）与 `preUpdateJs` |
| 五类媒介 | 小说正文/分页/净化/插图；漫画排序/缩放/`imageDecode`；有声书播放/拖动/后台播放；文件下载（类型 3）`downloadUrls`；短剧首末集/切集/Range/HLS |
| 登录与会话 | `loginUi` 控件交互/长按/600ms 防抖/重新加载、`loginCheckJs`、纯网页登录、`variableComment`、原生验证码；`omnireadLogin` 与 v2 `auth` 的 200/204/401/403/429/超时与并发取消；v2 `management` 临时网页隔离 |
| 评论与社区 | `ruleReview` 正文首屏不阻塞 + 段号对齐 + `-1` 本章说 + 回复；旧版 `showBrowser` 弹层关闭释放；v2 小说/漫画弹幕/有声书时间点与 `409` 版本隔离 |

## 4. 常见问题排查对照表

| 现象 | 适用路线 | 排查顺序 |
| --- | --- | --- |
| 能导入但搜索无结果 | Legado | 检查 `searchUrl` 返回体与编码；确认 `bookList` 命中节点列表，且 `name`/`bookUrl` 相对每个节点求值 |
| `header` 不生效或报类型错误 | Legado | 顶层 `header` 必须是 **JSON 对象字符串**或返回 JSON 字符串的脚本，不能直接写嵌套 JSON 对象 |
| 漫画/音频内容解析为空 | Legado | 核对 `bookSourceType`；JSONPath 选中对象数组时不会自动保留字段，需改用 `@js:JSON.stringify(result.pages)` |
| 媒体图片/音视频返回 401/403 | 通用 | 媒体资源仅保留 6 个白名单头（`Accept`/`Accept-Language`/`Origin`/`Range`/`Referer`/`User-Agent`），绝不转发 `Cookie`/`Authorization`；请使用独立短期签名 URL |
| 加密解密结果乱码 | Legado | 切勿使用 `java.aesEncodeToString` 加密（它按 Legado 历史行为执行的是**解密**）；请改用 `java.createSymmetricCrypto(...).encryptBase64(...)` |
| 章节正文混入下一章内容 | Legado | 检查 `nextContentUrl` 是否误指向下一章地址；同章分页仅应指向当前章节后续分页 |
| `loginUi` 未显示或提交报错 | Legado | 确认未与 `omnireadLogin` 混用；确认 `loginUi` 是合法 RowUi JSON 数组或返回数组的 JS；确认 `loginUrl` 中定义了 `function login()` |
| `bookSourceType: 3` 提示缺少目录 | Legado | 类型 3 为直链下载源，必须在 `ruleBookInfo` 中提供非空 `downloadUrls` |
| 脚本报 `暂不支持 java.xxx` 或上下文错误 | Legado | 对照 [Legado 引擎全参考](rules.md#7-明确不支持空操作与已知陷阱) 检查拼写（如 `webViewGetOverrideUrl`），并确认未在 URL 脚本中调用 `java.getString` |
| OpenAPI v2 导入被拒绝 | OpenAPI v2 | 检查顶层是否混入了 v1 规则键；检查 `apiBaseUrl` 是否以 `/` 结尾且与 `bookSourceUrl` 同源；检查所有 `providers[].mediaTypes` 并集是否恰好等于顶层 `mediaTypes` |
| OpenAPI v2 评论报 `409` | OpenAPI v2 | `CONTENT_VERSION_MISMATCH` 表示章节内容版本已更新，客户端会刷新正文后按新 `contentVersion` 重新请求位置评论 |
| OpenAPI v2 `management` 登录了网页但 API 仍 401 | OpenAPI v2 | 预期行为：`management` 采用独立非持久化网页会话，不共享 API Token，请在 App 登录表单完成 API 认证 |
| 真机连不上本地演示服务 | 通用 | 手机上的 `127.0.0.1` 是手机自身；请改用局域网 IP（匿名源）或设备信任的 HTTPS 反向代理（登录源与 v2 真机） |

> 遇到难以定位的规则或脚本报错？将书源 JSON、报错阶段与抓包样本贴给 [AI 写源工作台 · 排错修复提示词](ai-studio.md)，可快速定位根因并生成最小修复补丁。

## 5. 发布交付建议

对外发布正式书源或自建服务接入包时，建议附带：

- **`source.json`**：通过 Schema 与 `booksource-check` 校验的正式配置，已替换所有 `.invalid` 占位域名，且不含任何个人凭据或 Cookie。
- **`README.md`**：说明接入路线（Legado / OpenAPI v2）、支持媒介、登录方式、服务域名与作者维护渠道。
- **`CHANGELOG.md`**：记录版本号、日期、规则改动以及是否需要用户重新登录。
