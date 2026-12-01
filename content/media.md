# 多媒介内容格式与资源规范

云书阁书源引擎原生支持五种 `bookSourceType` 媒介类型：**小说（`0`）**、**有声书（`1`）**、**漫画（`2`）**、**文件/直链下载（`3`）** 与 **短剧/视频（`4`）**，同时兼容 OpenAPI v1 短剧声明（`bookSourceType: 0` + `omnireadMediaType: "video"`）。五类媒介共享同一套搜索、发现与详情模型，核心差异在于 `bookSourceType` 声明及 `ruleContent.content`（或 `ruleBookInfo.downloadUrls`）的解析输出。

> 若需要单个书源同时提供多种媒介并支持跨媒介社区评论/弹幕，推荐使用 [OpenAPI v2 完整规范](openapi-next.md)。

## 1. 五种媒介类型总览

| `bookSourceType` | 媒介类型 | 内容来源字段 | 单章资源上限 | 典型输出格式 |
| --- | --- | --- | --- | --- |
| `0`（默认） | 小说（文本 + 插图） | `ruleContent.content` | 内嵌 `<img src>` 最多 32 张/章；分页最多 64 页 | 纯文本、HTML 段落、`<img src>` 插图 |
| `1` | 有声书 | `ruleContent.content` | 最多 8 个候选音频 URL（原始串 ≤ 64 KiB） | 音频直链、`url,{headers}` 或 JSON 资源对象 |
| `2` | 漫画 | `ruleContent.content` | 最多 2,000 张图片（原始串 ≤ 4 MiB） | 换行 URL、`<img>` HTML 或 JSON 数组 |
| `3` | 文件 / 整书直链下载 | `ruleBookInfo.downloadUrls` | 直接跳过目录阶段 | 整书或分卷文件下载地址列表 |
| `4` | 短剧 / 视频 | `ruleContent.content` | 最多 8 个候选视频 URL（普通串 ≤ 64 KiB；内联 HLS `data:` URI ≤ 512 KiB） | MP4/HLS 直链、内联 `#EXTM3U` `data:` URI、`<video>`/`<source>` 或 JSON 对象 |

### 1.1 小说（`bookSourceType: 0`）

```json
{
  "text": "第一章 云间来信\n\n窗外的雨停了。\n书桌上留着一封信。"
}
```

- 规则：`{"content": "$.text"}`，或对 HTML 页面使用 `@CSS:#content@html`（引擎自动清洗标签并规范段落）。
- **内嵌插图**：支持从 HTML `<img src>` 提取最多 **32** 张章节插图；若插图加密，可配置 `ruleContent.imageDecode`。
- **同章分页**：`nextContentUrl` 最多顺序翻页 **64** 页（遇到与 `nextChapterUrl` 相同地址自动终止，避免串章）；返回多行 URL 时并行拉取。
- **附加内容与净化**：`ruleContent.subContent` 的输出会自动追加到小说正文末尾；`ruleContent.replaceRegex` 在最终拼接完成的正文上执行清洗。
- **段评与本章说**：详见 [评论与段评兼容](comments.md)。

### 1.2 有声书（`bookSourceType: 1`）

```json
{
  "audio": {
    "url": "https://cdn.example/chapter-1.mp3",
    "headers": {
      "Referer": "https://library.example/"
    }
  }
}
```

- 纯 URL 响应写 `{"content": "$.audio"}`；需要携带逐资源请求头时写 `{"content": "@js:JSON.stringify(result.audio)"}`，或返回 `url,{"headers":{"Referer":"..."}}`。
- 资源解析器兼容常见键名：`url`、`src`、`audio`、`audioUrl`、`audioURL`、`audio_url`、`playUrl`、`playURL`、`play_url`、`content`，以及集合键 `data`、`urls`、`audios`、`tracks`、`list`、`qualities`（嵌套深度上限 6）。
- **播放建议**：每章最多提取 **8** 个候选资源（原始字符串上限 **64 KiB**）。数组仅作为候选回退，**不表示多段拼接或清晰度菜单**；多段音频应拆分为独立章节。推荐使用 iOS 原生支持的 MP3、M4A 或标准 HLS，并支持 HTTP `Range` 请求以便拖动定位。
- `ruleContent.subContent` 若解析到绝对 URL，引擎会拉取并保存到 `chapter.variables["lyric"]` 供脚本访问。

### 1.3 漫画（`bookSourceType: 2`）

```json
{
  "pages": [
    { "url": "https://cdn.example/p1.jpg", "headers": { "Referer": "https://library.example/" } },
    { "url": "https://cdn.example/p2.jpg", "headers": { "Referer": "https://library.example/" } }
  ]
}
```

- 字符串数组可直接写 `{"content": "$.pages[*]"}`；HTML 页面可写 `@CSS:.comic-page img@src`；对象数组需显式序列化：`{"content": "@js:JSON.stringify(result.pages)"}`。
- 解析器兼容键名：`url`、`src`、`image`、`imageUrl`、`content` 及集合键 `data`、`images`、`pages`、`list`、`urls`（嵌套深度上限 6）。
- 每章最多解析 **2,000** 张图片（原始文本上限 **4 MiB**），按首次出现顺序去重。漫画阅读器按邻近页预加载，请返回独立图片响应而非网页查看器。
- `ruleContent.imageStyle` 会被模型保留并暴露于 `book.getImageStyle()`，导出时无损保留。

### 1.4 文件 / 整书直链下载（`bookSourceType: 3`）

`bookSourceType: 3` 专用于整书或资源包的直链下载书源：

- 引擎在解析完 `ruleBookInfo` 后**自动跳过 `tocUrl` 与目录拉取流程**，直接求值 `ruleBookInfo.downloadUrls`（兼容别名 `downloadUrl`）。
- 若 `ruleBookInfo.downloadUrls` 缺失或结果为空，会明确报错。非类型 3 的普通书源也可按需额外声明 `downloadUrls`。
- 下载地址应使用公开或短期签名 HTTP(S) URL，切勿内嵌账号密码或长期会话令牌。

### 1.5 短剧 / 视频（`bookSourceType: 4` 或 `omnireadMediaType: "video"`）

云书阁支持两种等效的短剧/视频书源声明方式：

```json
// 方式一：自定义书源引擎原生视频类型（推荐用于通用自定义书源）
{ "bookSourceType": 4 }

// 方式二：OpenAPI v1 兼容扩展（须与 bookSourceType: 0 配合；与 1/2 冲突会拒绝导入）
{ "bookSourceType": 0, "omnireadMediaType": "video" }
```

- 搜索结果对应一部剧，目录一项对应一集，`ruleContent.content` 返回单集视频资源（支持 JSON 键 `video`、`videoUrl`、`playUrl`、`playbackUrl`、`hls`、`m3u8`、`mp4`、`link`、`url`、`src`，或 `<video>`/`<source>` HTML 片段）。
- 每集最多提取 **8** 个候选资源（普通原始字符串上限 **64 KiB**）。推荐输出 H.264/AAC MP4（服务端开启字节 `Range`）或标准 HLS（`.m3u8` 清单与分片均可直接访问）。
- **内联 HLS 播放列表（`data:` URI）**：针对脚本在本地拼装 `.m3u8` 清单的视频源，支持 `data:/stream.m3u8?;base64,...` 或 `data:application/vnd.apple.mpegurl;base64,...`（URI 上限 **512 KiB**、解码后 ≤ **384 KiB**）。清单必须以 `#EXTM3U` 开头，且内部每一行分片地址与 `URI="..."` 密钥/子清单属性都必须是无嵌入式凭据的绝对 `http://` 或 `https://` URL（拒绝 `file://` 与相对路径）。
- **直链章节短路（`@js:baseUrl`）**：对视频或有声书章节，若 `ruleContent.content` 仅为 `@js:baseUrl`（或 `<js>baseUrl</js>` / `return baseUrl`）且未配置 `webJs`、`sourceRegex`、`nextContentUrl`、`replaceRegex`、`subContent`、`title`，引擎会直接把 `chapter.url` 作为媒体直链返回，不再将其当网页文本下载。
- `ruleContent.subContent` 若为绝对 URL，引擎会拉取并保存到 `chapter.variables["danmaku"]`。

## 2. 加密封面与图片解密（`coverDecodeJs` / `imageDecode`）

当站点对封面、漫画页或小说插图做了字节混淆、XOR 或 AES 加密时，可直接通过脚本解密，无需额外部署中转代理：

- **封面解密**：在顶层声明 `coverDecodeJs`。
- **正文/漫画插图解密**：在 `ruleContent` 中声明 `imageDecode`。

```javascript
// 示例：去掉服务器在 JPEG 前拼接的 16 字节混淆头
let bytes = result; // 有符号 byte[]，同时可访问 src（图片 URL）和 book
bytes.slice(16);
```

运行时规则与约束：

- 引擎先用书源会话和允许的请求头抓取原始图片字节，再以 `result`（字节数组）、`src`（图片地址）和 `book` 上下文执行脚本。
- 脚本必须返回非空字节数组，且最终可由系统 ImageIO 解码，大小上限 **40 MiB**，抓取与解码总超时 **60 秒**。
- 解码后的图片按 `SHA-256(jsLib + decodeScript)` 与资源标识写入磁盘缓存，覆盖在线封面、书架封面、漫画阅读器与小说插图全链路。

## 3. 目录增强、章节购买与事件回调

### 3.1 卷标题、VIP 与付费标记（`ruleToc`）

- **`isVolume`**：求值为真时生成不可点击的卷分隔标题（内部虚拟卷地址，自动从正文翻页、章节编号与离线下载中排除）。
- **`isVip` / `isPay`**：记录章节的 VIP 与已购/未购状态，配合阅读器购买提示展示。
- **`updateTime`**：自动拆分字数与标签信息（`wordCount` + `tag`）。
- **`preUpdateJs`**：拉取目录前执行，可调用 `java.reGetBook()` 重新匹配书籍或 `java.refreshTocUrl()` 刷新目录地址。
- **`formatJs`**：对目录中每一章在共享作用域内顺序执行，提供递增变量 `gInt`（初始 `0`）以及 `index`（从 1 开始）、`chapter`、`title`，适合统一规范卷号与章名。

### 3.2 显式用户确认购买（`ruleContent.payAction`）

`payAction` **绝不会**在翻页或预加载时自动执行。当章节需要购买时，阅读器向用户展示「购买本章」确认弹窗；仅在用户明确确认后才执行 `payAction`：

- `payAction` 可以是直接的 `http(s)` URL，也可以是返回 URL、布尔值或通过 `java.toast(...)` 反馈结果的 JavaScript。
- 购买成功（返回真值）后，引擎自动清理该章旧缓存并重新拉取正文。

### 3.3 事件回调（`eventListener` + `ruleContent.callBackJs`）

在书源顶层设置 `"eventListener": true` 后，引擎在对应阅读生命周期触发 `ruleContent.callBackJs`（单次执行超时 **30 秒**）。

## 4. 聚合规则源的运行期媒介切换

对于单份自定义聚合书源（例如 `bookSourceType: 0` 但同时提供漫画、小说、有声、视频/短剧），引擎按以下优先级识别与联动多媒介：

1. **规则动态 `book.type` / `book.isVideo`**：在 `ruleBookInfo`、`ruleToc` 等脚本中动态写入 `book.isVideo = true` 或媒介位掩码 `book.type`（`8` 小说、`32`/`1` 有声书、`64`/`2` 漫画、`4` 短剧/视频）时，单本书直接按该媒介打开，不受源级默认 `bookSourceType` 限制。
2. **`exploreUrl` 多媒介 `select` / `toggle` 控件**：若 `exploreUrl` 中存在 `select` 或 `toggle` 控件且其有效选项（忽略 `"全部"`）全部对应已知媒介并覆盖 **≥ 2 种**媒介（如 `["漫画", "小说", "视频", "短剧"]`），云书阁会自动：
   - 在单源发现页顶部媒介下拉框中列出全部支持的媒介，切换时自动更新 `infoMap` 并刷新分类与列表；
   - 在聚合发现页多频道和关键词搜索媒介筛选中纳入该书源，后台多频道拉取使用隔离的临时 `infoMap` 覆盖，不会串改用户持久化筛选值；
   - 在混合搜索结果中，若条目首标签（`kind`）对应媒介名称，自动按首标签区分单条结果媒介。
3. **`infoMap` 与 `source.getVariable()` 媒介键**：
   - `infoMap` 识别键：`类型`、`模式`、`频道`、`discover_mode`、`mode`、`tab`、`media`、`find_tab`、`type`、`aggKind`；
   - `source.getVariable()` JSON 对象识别键：`discover_mode`、`mode`、`tab`、`media`、`find_tab`、`发现页类型`、`模式`、`aggKind`。

> 新建多媒介自建服务仍建议优先采用 [OpenAPI v2](openapi-next.md) 的静态 `mediaTypes` + `providers` + `ContentRef` 模型，避免单源切换模式影响历史书架条目的媒介归属。

## 5. 通用资源安全策略与请求头白名单

所有封面、漫画图、音频、视频和直链下载地址均受统一的资源加载安全边界约束：

- **协议限制**：仅允许 `http://` 与 `https://`（支持相对路径，以当前章节响应地址为基准）；拒绝 `file:`、`javascript:` 以及带嵌入式用户名/密码的 URL。**唯一受控例外**为视频正文的内联 HLS 播放列表（`data:/stream.m3u8?;base64,...` / `data:application/vnd.apple.mpegurl;base64,...`），其解码后清单内所有分片与密钥 `URI="..."` 仍强制校验为无凭据的绝对 `http(s)://` 地址。
- **请求头白名单（严格 6 项）**：逐资源 `headers` 仅保留以下 6 个请求头，其余自定义认证头（包括 **`Cookie`** 与 **`Authorization`**）会被剥离，防止将主站凭据泄露给第三方 CDN：
  1. `Accept`
  2. `Accept-Language`
  3. `Origin`
  4. `Range`
  5. `Referer`
  6. `User-Agent`
- **请求头数量与长度**：单资源最多保留 **16** 项候选头，单值上限 **2,048 字节**，禁止包含 CR/LF 换行符。
- **Range 与 HLS**：MP4 与音频服务建议正确响应字节 `Range`、`Content-Type` 与 `Content-Length`；HLS 的 `.m3u8` 清单、媒体分片与解密密钥应各自独立可访问（推荐使用短期签名 URL），不支持私有 DRM。
- **时效与重试**：书源协议不包含通用 `expiresAt` 资源自动续签；短期签名链接有效期应覆盖单章正常阅读/播放时长，过期后用户重新打开章节即可重新解析最新地址。

## 6. 多媒介容量限制汇总

| 项目 | 上限 | 超限行为 |
| --- | --- | --- |
| 书源导入 | 32 MiB / 5,000 个源 | 拒绝导入 |
| 单次规则页面响应 | 16 MiB | 流式截断/报错 |
| 目录分页（`nextTocUrl`） | 100 页（并发度 8） | 完整校验拒绝未完成目录 |
| 单章正文分页（`nextContentUrl`） | 64 页 | 达到上限或遇到下一章地址即停止 |
| 单章小说内嵌插图 | 32 张 | 截取上限内图片 |
| 单章漫画图片 | 2,000 张（原始串 4 MiB，嵌套 6 层） | 截取上限内图片 |
| 单章音频 / 单集视频候选 | 8 个（普通串 64 KiB，嵌套 6 层；视频内联 HLS URI 512 KiB / 解码 384 KiB） | 截取上限内候选或拒收超限内联清单 |
| 解密后图片（`coverDecodeJs` / `imageDecode`） | 40 MiB | 拒绝解码 |
