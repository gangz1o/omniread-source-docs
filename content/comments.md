# 评论、段评与跨媒介社区接入

云书阁针对不同书源路线提供了三套清晰互补的评论接入方案：

1. **Legado 原生 `ruleReview` 协议**：面向小说书源，采用标准规则提取段落评论统计、评论列表与嵌套/分页回复，复用云书阁原生评论 UI。
2. **Legado 旧版图片参数 + `java.showBrowser` 网页评论**：兼容既有阅读书源通过正文 `<img src="url,{click,js,style,reviewCount}">` 触发的神评卡片、段评气泡与 WebKit 评论弹层。
3. **OpenAPI v2 统一社区协议（`community`）**：面向自建与聚合服务，统一支持**小说段评/神评/本章说**、**漫画原图位置弹幕/评论**与**有声书全书/单集/时间点评论**；完整契约见 [OpenAPI v2 完整规范](openapi-next.md#7-通用评论模型community)。

## 1. Legado 原生 `ruleReview`（小说段评与本章说）

`ruleReview` 参考 [LegadoTeam/legado PR #298](https://github.com/LegadoTeam/legado/pull/298) 协议，在书源顶层以 JSON 对象（或 JSON 编码字符串）声明。所有规则字段均复用完整的 Legado CSS / XPath / JSONPath / JS 引擎与 `AnalyzeUrl` 选项。

### 1.1 完整字段清单

| 阶段 | 字段 | 说明 |
| --- | --- | --- |
| 开关与统计请求 | `enabled` | `true` 或 `"true"` 时启用 |
| | `reviewSummaryUrl` | 段落评论数统计接口模板 |
| 段落统计提取 | `summaryListRule` | 统计列表规则 |
| | `summaryParagraphIndexRule` | 段落编号规则（1 起始正文段号；`-1` 表示章末「本章说」） |
| | `summaryParagraphDataRule` | 段落附加参数 `paraData`（省略时默认回退为段号） |
| | `summaryCountRule` | 评论数规则（忽略 `0` 与非正数） |
| 评论详情请求 | `reviewDetailUrl`（别名 `reviewUrl`） | 某一段或章末的评论列表接口模板 |
| | `reviewDetailNextPageUrl` | 评论列表下一页地址规则 |
| 评论条目提取 | `detailListRule` | 评论行列表规则 |
| | `detailIdRule` | 评论唯一 ID（用于加载回复时的 `reviewId`） |
| | `detailAvatarRule`（别名 `avatarRule`） | 头像 URL |
| | `detailNameRule` | 作者昵称 |
| | `detailBadgeRule` | 徽章/头衔（最多 8 个，单条 ≤ 4,096 字符） |
| | `detailContentRule`（别名 `contentRule`） | 评论内容（纯文本或结构化 JSON 字符串） |
| | `postTimeRule` | 发布时间文本 |
| 回复请求与提取 | `reviewQuoteUrl` | 独立分页回复接口模板（注入 `reviewId` 与 `page`） |
| | `replyListRule` | 回复列表规则（无 `reviewQuoteUrl` 时可直接从评论节点提取内嵌回复） |
| | `replyIdRule`、`replyAvatarRule`、`replyNameRule`、`replyBadgeRule`、`replyContentRule` | 回复条目各字段规则 |

### 1.2 上下文变量与段落编号约定

- **可用变量**：规则与 URL 模板上下文注入 `book`、`chapter`、`title`、`page`、`paraIndex`、`paraData`；回复请求额外注入 `reviewId`。
- **段落编号规则**：对正文的非空段落从 **1** 开始编号；若正文首行与章节标题重复（含标点或书名前缀），首行自动排除不计入段号。
- **章末本章说（`paraIndex = -1`）**：统计返回 `-1` 时自动映射为章末「本章说」入口，详情与回复请求携带 `paraIndex = -1`。
- **内嵌回复与按需加载**：若省略 `reviewQuoteUrl` 但配置了 `replyListRule`，引擎直接从单条评论节点提取内嵌回复；只有同时配置了 `reviewQuoteUrl`、`replyListRule`、`replyContentRule` 且评论 `id` 非空时，才显示「加载回复」按钮。

### 1.3 结构化评论内容与徽章格式

`detailContentRule` 与 `replyContentRule` 既可以直接返回纯文本，也可以返回以下结构的 JSON 字符串：

```json
{
  "text": "这一段伏笔埋得太巧妙了。",
  "img": "https://cdn.example/review-img.jpg",
  "audio": "https://cdn.example/review-voice.mp3",
  "time": "2 小时前",
  "likeCount": 42,
  "replyCount": 5,
  "replyToName": "读者甲"
}
```

- **徽章拆分**：若 `detailBadgeRule` / `replyBadgeRule` 返回列表则直接使用；若返回单个字符串，会按 JSON 数组、换行、`|` 或逗号自动拆分并去重（不会误拆 `data:` URI 或单个完整 URL）。
- **只读与资源隔离**：评论图片、语音、头像和徽章沿用书源资源加载器，跨域资源绝不转发 `Authorization` 等私有认证头。`ruleReview` 为只读展示协议，不包含发帖、点赞或删帖接口。

### 1.4 异步加载与容量限制

| 项目 | 限制 / 行为 |
| --- | --- |
| 执行线程与超时 | 独立并发 GCD 队列异步补充，**绝不阻塞正文首屏显示**；单会话上限 **45 秒** |
| 统计条目上限 | 单章最多 **513** 条段落统计 |
| 单次响应体积 | 上限 **1 MiB** |
| 列表分页 | 每批展示最多 **40** 行（大响应通过本地偏移游标续读），最多翻页至第 **10,000** 页 |

## 2. 旧版图片参数与 `java.showBrowser` 网页评论兼容

针对既有的 Legado 生态书源，云书阁完整兼容正文内嵌图片参数评论与 WebKit 评论弹层链路：

- **支持的标记格式**：
  - `<img src="url,{...}">` 参数对象中的 `click`、`js`、`style`（`TEXT` / `FULL`）、`reviewCount` / `count` / `num` / `displayText`。
  - `<comment count="..." onClick="...">` 与 `<img onClick="...">`。
- **两阶段无阻塞渲染**：
  1. 正文首屏加载时**不执行**图片的 `js` 装饰脚本，仅记录脚本、点击上下文与 UTF-16 字符偏移量（单章最多 **512** 条装饰 / **512 KiB**），优先渲染正文。
  2. 补充阶段在同一份正文上运行装饰脚本并生成段评气泡、神评卡片（识别神评/热评 SVG）与章末「本章说」入口（识别 `getZP()`、`showFanqieComment()` 等），**不重新拉取章节正文**。
- **点击触发与 WebKit 桥接**：
  - 点击入口时执行 `click` JS，并拦截 `java.showBrowser(url, html, preloadJs, config)`（以及 `showReadingBrowser`、`showCmt`、`showComment`、`showFanqieComment`、`startBrowser`、`openUrl`），复用原书源的 `jsLib`、变量、网络与登录态打开评论弹层。
  - 若 `showBrowser` 未传 `html`，先用 `AnalyzeUrl` 拉取目标页再以最终地址为基址加载。
  - 弹层内桥接仅对**初始主框架同源页面**开放，支持：`run`、`javaCall`、`sourceCall`、`cacheCall`、`ajaxAwait`、`connectAwait`、`getAwait`、`postAwait`、`headAwait`、`getStringAwait`、`webViewAwait`、`webViewGetSourceAwait`、`readTxtFileAwait`、`importScriptAwait`、`downloadFileAwait`、`decryptStrAwait`、`encryptBase64Await`、`encryptHexAwait`、`createSignHexAwait`。
  - 支持 `alert` / `confirm` / `prompt` 系统弹窗与 `window.close()`；导航限制为 `http(s)` 协议，关闭弹层时自动取消在途请求并释放会话。

> 不在支持范围内：顶层脚本引擎式评论（`mainJs` / `getReviewSummary` / `getReviewDetail` / `getReviewReplies`）以及 Rimchars 独有的 `dp:` / `pclick` / 强制气泡扩展。

### 缓存与配置指纹

只有配置了 `ruleReview` 或规则/脚本会产出图片评论参数的书源，才会在章节缓存中写入评论版本与配置指纹（仅覆盖规则、`jsLib`、请求头与登录配置；修改排序、分组、备注或启用状态不会使评论缓存失效）。规则变更后，旧缓存中的点击脚本不会再被执行。

## 3. OpenAPI v2 跨媒介评论与漫画弹幕

如果你正在搭建新的后端服务，或希望为**漫画**与**有声书**提供原生评论与弹幕体验，请直接采用 [OpenAPI v2 完整规范](openapi-next.md#7-通用评论模型community)：

| 媒介 | 支持锚点（`anchor.type`） | 支持展示形式（`presentations`） | 客户端体验 |
| --- | --- | --- | --- |
| 小说（`novel`） | `book`、`chapter`、`paragraph` | `list`、`featured` | 稳定段落 ID 气泡、精选神评卡片、章末本章说与回复 |
| 漫画（`comic`） | `book`、`chapter`、`comicPage` | `list`、`danmaku` | 按原图 `pageId` + `contentVersion` + 归一化 `(x, y)` 渲染可开关弹幕 |
| 有声书（`audiobook`） | `book`、`chapter`、`audioTime` | `list` | 全书 / 单集 / 当前播放时间窗口评论，点击时间戳直接跳转播放进度 |
