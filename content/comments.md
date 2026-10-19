# 阅读书源评论兼容

本次工程新增能力，尚不表示 App Store 已发布版本支持。实现采用 Swift 评论协议适配，原生评论复用云书阁现有列表，网页评论使用 WebKit。

本页记录现有小说评论兼容。统一段评/神评/本章说，以及漫画图片位置弹幕、有声书时间点评论的已接入的统一模型和参考配置见 [OPENAPI v2 扩展规范](openapi-next.md)。后两项使用 v2 接口，细节见扩展页；不能把小说段号直接用作漫画页码或音频秒数。

## 基线

原生 `ruleReview` 以 [LegadoTeam/legado 评论实现](https://github.com/LegadoTeam/legado/pull/298) 为参考，固定到 `62003ce732a7e30602754d28996da7f98b9ea296`。这是维护分支的实现，不将它描述成所有阅读分支共有的标准。

旧版兼容参考 [Luoyacheng/legado-E](https://github.com/Luoyacheng/legado-E/tree/8b87c5aba4df91c39a3a0939a68a1180b9f2ee1c) 和 [HapeLee/legado-with-MD3](https://github.com/HapeLee/legado-with-MD3/tree/9847e035d49c683d26d5cf6adeb66fb488c6022f) 的图片参数 `style`、`js`、`click` 与 `java.showBrowser` 链路。Rimchars 独有的 `dp:`、`pclick` 和强制气泡扩展不作为基线。

## 原生段评

| 用途 | 字段 |
| --- | --- |
| 开关、统计地址 | `enabled`、`reviewSummaryUrl` |
| 段落统计 | `summaryListRule`、`summaryParagraphIndexRule`、`summaryParagraphDataRule`、`summaryCountRule` |
| 详情、分页 | `reviewDetailUrl`、`reviewDetailNextPageUrl` |
| 评论行 | `detailListRule`、`detailIdRule`、`detailAvatarRule`、`detailNameRule`、`detailBadgeRule`、`detailContentRule` |
| 回复地址 | `reviewQuoteUrl` |
| 回复行 | `replyListRule`、`replyIdRule`、`replyAvatarRule`、`replyNameRule`、`replyBadgeRule`、`replyContentRule` |

规则使用既有 CSS、XPath、JSONPath 或 JS 引擎。上下文保留 `book`、`chapter`、`title`、`page`、`paraIndex`、`paraData`；回复请求额外提供 `reviewId`。地址支持现有 AnalyzeURL 选项、请求头和书源会话。

段号按正文的非空段落从 **1** 开始；与上游 `ContentProcessor` 一致，正文首行若重复章节标题（可带标点或书名前缀），不参与编号。统计忽略 `0` 和非正计数。`-1` 是上游的标题段评（`onReviewClick` 唯一放行的非正段号），在云书阁作为章末本章说入口，详情与回复请求携带 `paraIndex=-1`。`enabled` 同 Gson 一样接受布尔值或字符串 `"true"`；未配置 `summaryParagraphDataRule` 时 `paraData` 回退为段号。

详情分页仅由 `reviewDetailNextPageUrl` 驱动。回复通过 `page` 请求，空批次或重复批次终止；没有 `reviewQuoteUrl` 时可用 `replyListRule` 从评论节点读取内嵌回复。每批最多展示 40 行，大响应中的剩余行通过本地偏移游标继续读取。

`detailContentRule` / `replyContentRule` 可以返回文本，或包含这些字段的 JSON 对象字符串：

```json
{"text":"评论正文","img":"https://host.example/image.jpg","audio":"https://host.example/audio.mp3","time":"刚刚","likeCount":3,"replyCount":2,"replyToName":"读者"}
```

徽章与上游 `splitBadgeValue` 一致：列表结果优先，单个字符串按 JSON 数组、换行、`|`、逗号（不拆分 `data:` 与单个 URL）拆分并去重。只有同时配置 `reviewQuoteUrl`、`replyListRule`、`replyContentRule` 时才显示"加载回复"。

图片、音频、头像、徽章使用现有资源加载器和书源会话；跨域资源不转发书源的 Authorization 等私有请求头。评论规则不提供通用发布、点赞或删除接口，不根据遗留的未使用字段推断这些操作。

## 旧版段评、神评和本章说

正文规则返回带图片参数的内容时，提取 `click`，保留源、书籍、章节和 `result/src` 上下文。`TEXT`/`text` 图片的计数优先读取上游 `reviewCount` 参数（无需执行 `js`），否则读取 `js` 渲染出的 SVG 文字；计数支持 `37`、`99+`、`1.2万`、`3w`、`1.5k`，只接受正数。带神评/热评文字的 SVG 转换成神评卡片；`FULL` 评论图片复用现有图片卡片。`getZP()`、`showFanqieComment()` 或标有“本章说”的入口显示在章末。

正文加载不执行图片的 `js` 装饰脚本，只记录脚本、点击上下文及其在正文中的 UTF-16 位置。补充阶段在同一份正文上渲染这些脚本，**不重新请求章节正文**；渲染一次后不再保留。原生统计在装饰之后执行，统计失败不会丢弃已渲染的气泡和神评，该章保持未补充状态，下次加载时只重试统计。评论上下文无法建立（例如章节地址超过 8 KB）时正文照常显示，仅不显示评论。

书源同步脚本（JS、会话锁、等待异步网关请求）在专用 GCD 队列上执行，不占用 Swift 并发协作线程，避免并行评论请求互相饿死。点击才运行 `click` 并捕获 `java.showBrowser(url, html, preloadJs, config)` / 相关评论浏览入口。保留 HTML 与预加载脚本，复用原书源的 JS 库、变量、网络、登录状态。

网页支持 `run`、`ajaxAwait`、`connectAwait`、`getAwait`、`postAwait`、`headAwait`、`getStringAwait`、WebView、加解密、签名和文件相关 Await 函数，以及同步 `java/source/cache` 调用。`showBrowser` 未提供 `html` 时，与上游相同先用 AnalyzeUrl 取回页面（保留 POST、编码、请求头选项并跟随重定向），再以最终地址为基址加载。页面可以像上游一样导航到任意 http(s) 地址（含 `target=_blank`），但只有最初的页面来源在主框架内具有桥接能力；其他协议不会打开外部 App。`alert`、`confirm`、`prompt` 使用系统提示框；`window.close()` 关闭评论弹层。关闭弹层取消请求、答复未完成的提示框，并释放 WebKit 和 JS 会话。

Android BottomSheet 的尺寸/拖动 `config` 不映射到 iOS，使用现有阅读器弹层。Android 的 toast/upConfig 为兼容性空操作。单独的 `mainJs/getReviewSummary/getReviewDetail/getReviewReplies` JS 书源引擎不在这次基线内；这与现有 `jsLib` + `ruleReview` 不同。

## 缓存与验证

评论上下文随章节缓存，旧缓存可继续解码。只有自身规则能产生评论入口的书源（配置了 `ruleReview`，或正文规则/JS 库会写出 `click`、`reviewCount`、`js` 图片参数）才给章节缓存加评论版本与配置指纹，并保留图片段落以对齐上游段号；其他 Legado 书源沿用原缓存和纯文本正文。服务器直接返回的旧版图片参数仍按章节解析。配置指纹只覆盖规则、JS 库、请求头和登录等内容，排序、启用状态、响应时间、权重、分组、更新时间和备注变化不会使缓存或已保存的评论入口失效；规则或 JS 库改变后不执行旧缓存的点击脚本。内部评论标识 `legado-review.invalid` 只用于状态身份，不发起网络请求。

自动化验证见 `MetadataScraper/Tests/MetadataScraperTests/Legado/LegadoReviewTests.swift` 和 `OmniReadTests/LegadoCommunityIntegrationTests.swift`。测试使用可控响应，覆盖解析、缓存、正文先显示、网页桥接、资源鉴权和关闭。具体第三方书源仍须用其实际端点及账号联调；能导入不代表站点当前可用。
