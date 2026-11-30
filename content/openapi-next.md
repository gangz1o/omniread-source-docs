# OpenAPI v2 完整规范

云书阁 OpenAPI v2 是面向自建数字书库、多媒介内容平台与聚合服务设计的**固定路由 JSON 开放协议**。与 Legado 规则脚本不同，v2 通过顶层 `omniread` 声明块直接描述服务能力，由服务端提供统一的 REST JSON 接口，彻底告别逐站点编写规则与逐媒介拆分书源。

> 立即在本地体验完整 v2 流程（6 份演示配置 + 固定响应服务）：查看 [OpenAPI v2 本地联调](server.md#openapi-v2-本地联调)，或前往 [示例与下载中心](downloads.html) 在线预览全部配置与 `next/source.schema.json`。

## 1. 核心能力与参考配置

| 能力模块 | 说明 | 参考配置模板 |
| --- | --- | --- |
| 单源多媒介聚合 | 一份书源声明 1–4 种媒介与多个内容提供方（`providers`），支持局部失败容错 | [aggregate.json](next/aggregate.json) |
| 直接 Token 登录 | 原生安全输入原始 Token，经 `GET sessionPath` 校验后存入 Keychain | [token.json](next/token.json) |
| 账号概况与独立后台 | 原生展示会员与额度概况，并在隔离临时网页会话中打开账号中心 | [management.json](next/management.json) |
| 小说段评 / 神评 / 本章说 | 基于稳定 `paragraphId` 与 `contentVersion` 异步加载统计、精选与回复 | [novel-comments.json](next/novel-comments.json) |
| 漫画弹幕与评论 | 基于原图 `pageId` 与归一化坐标 `(x, y)` 绘制可开关弹幕与列表 | [comic-danmaku.json](next/comic-danmaku.json) |
| 有声书时间点评论 | 支持全书、单集与 `audioTime` 时间窗口评论，点击时间点直接跳转播放 | [audiobook-comments.json](next/audiobook-comments.json) |

上述模板中的 `.invalid` 占位域名在正式使用时替换为你的服务地址；全部 15 份配套响应样例位于开发者资料包的 `next/responses/` 目录中。

## 2. 顶层结构与 `omniread` 声明块

OpenAPI v2 采用**严格顶层白名单**，不允许混入任何 Legado / v1 的规则或脚本字段（如 `searchUrl`、`ruleSearch`、`jsLib`、`loginUi`、`omnireadLogin`）。

允许的顶层键**仅限 6 个**：`$schema`、`bookSourceName`（必填）、`bookSourceUrl`（必填）、`bookSourceVersion`（必填）、`enabled`（可选，默认 `true`）、`omniread`（必填，体积上限 **64 KiB**）。

```json
{
  "$schema": "./source.schema.json",
  "bookSourceName": "示例聚合书库",
  "bookSourceUrl": "https://library.example/",
  "bookSourceVersion": "2.0.0",
  "omniread": {
    "version": 2,
    "apiBaseUrl": "https://library.example/v2/",
    "mediaTypes": ["novel", "comic", "audiobook", "video"],
    "providers": [
      { "id": "books-a", "name": "文学馆", "mediaTypes": ["novel", "audiobook"] },
      { "id": "comics-b", "name": "漫研社", "mediaTypes": ["comic", "video"] }
    ],
    "auth": {
      "method": "token",
      "sessionPath": "session"
    }
  }
}
```

### `omniread` 字段约束

| 字段 | 类型 | 强制语义约束 |
| --- | --- | --- |
| `version` | `integer` | 必须为 `2`；未知版本直接拒绝导入，绝不回退为 v1 小说源 |
| `apiBaseUrl` | `string` | 必须以 `/` 结尾，与 `bookSourceUrl` **严格同源**，无查询参数、片段或用户信息，≤ 4,096 字节。生产强制 HTTPS；本地开发允许 `localhost` / `127.0.0.1` / `::1`（`[::1]`）HTTP 回环 |
| `mediaTypes` | `string[]` | 非空、去重，取值范围：`novel`、`comic`、`audiobook`、`video` |
| `providers` | `object[]` | 1–100 项，每项 `{ "id", "name", "mediaTypes" }`（`id` 1–1,024 非控制字符且源内唯一，`name` 1–512 字符）。每个 provider 的 `mediaTypes` 必须非空且为顶层 `mediaTypes` 的子集，且**所有 provider 的 `mediaTypes` 并集必须恰好等于顶层 `mediaTypes`** |
| `auth` | `object` | 见第 4 节；整个书源共用同一账号作用域 |
| `management` | `object`（可选） | 见第 5 节 |
| `community` | `object`（可选） | 见第 7 节 |

## 3. 内容身份（`ContentRef`）与多媒介隔离

每个内容条目都通过三元组 `ContentRef` 唯一标识：

```json
{
  "providerId": "books-a",
  "mediaType": "novel",
  "bookId": "book-001"
}
```

- 源内唯一键为 `(providerId, mediaType, bookId)`，客户端再叠加本地 `sourceID`；章节身份叠加 `chapterId`，评论身份叠加 `commentId`。
- 同一聚合源在书源管理中只出现一次。切换检索媒介或提供方不会改变已有书架条目的归属媒介；不同媒介即使同名也互不覆盖。
- 聚合搜索中单个上游提供方故障时，服务端应返回其余提供方的正常条目并在 `partialErrors` 中标注失败项，不应让整次搜索返回 5xx；切换提供方、媒介、关键词或账号后必须重置分页游标。

## 4. 认证协议（`auth`）

`auth.method` 四选一：`none`、`password`、`apiKey`、`token`。所有相对路径（`loginPath`、`sessionPath`、`accountPath`）须匹配 `^[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*$`（≤ 256 字符），禁止绝对地址、`..`、查询串或片段。

| `method` | 必填路径 | 禁止路径 | 认证交互 |
| --- | --- | --- | --- |
| `none` | 无 | `loginPath`、`sessionPath` | 匿名访问，不发送 `Authorization` |
| `password` | `loginPath`、`sessionPath` | 无 | `POST <loginPath>` `{"username","password"}` → `{"accessToken","expiresIn"}` |
| `apiKey` | `loginPath`、`sessionPath` | 无 | `POST <loginPath>` `{"apiKey"}` → `{"accessToken","expiresIn"}` |
| `token` | `sessionPath` | `loginPath` | 用户粘贴原始 Token（1–8,192 可见非空格 ASCII 字节），直接 `GET <sessionPath>` 携带 `Authorization: Bearer <token>` |

`GET <sessionPath>` 成功响应：

- **HTTP 200**：`{"subjectId": "user-001", "expiresAt": "2027-01-01T00:00:00Z", "scopes": ["read"]}`。`expiresAt` 可为 `null`（表示期限未知，不展示为永久有效）；若 `expiresAt` 已早于当前时间，客户端直接拒绝。
- **HTTP 204**：验证通过但身份/期限未知，客户端使用隔离会话 ID 保存。

安全与并发规则：
- 仅在验证成功后原子写入 Keychain；失败保留旧会话，取消/退出后到达的迟到响应不会重新登录。
- `401` 仅撤销发起该请求的会话代次；`403` 表示权限不足，不触发退出；超时/`429`/`5xx` 保留凭据并允许重试。
- 所有带 `Authorization` 的 API 请求严格限定同源、不跟随重定向，且绝不向封面、漫画图、音视频 CDN 或评论附件转发账号 Token。

## 5. 账号概况与独立后台（`management`）

```json
{
  "management": {
    "title": "账号后台",
    "webUrl": "https://library.example/account/",
    "accountPath": "account",
    "webSession": "independent"
  }
}
```

- `title`：入口标题（1–128 字符）。
- `webUrl`：同源 HTTPS（或本地回环 HTTP）账号中心地址，无凭据、查询参数与片段。
- `webSession`：固定为 `"independent"`。打开后台使用**非持久化临时 `WKWebView`**（`nonPersistent()`），严格锁定同源、不注入 API Token、不暴露 JS 桥接；关闭页面即销毁临时网页会话，不影响 API 登录态。
- `accountPath`（可选）：`GET <apiBaseUrl><accountPath>` 返回账号概况：

```json
{
  "subjectId": "user-001",
  "displayName": "演示读者",
  "membership": { "name": "年度会员", "expiresAt": "2027-01-01T00:00:00Z" },
  "quota": { "remaining": 120, "unit": "章", "resetsAt": "2026-12-01T00:00:00Z" }
}
```

缺失字段返回 `null`（不要以 `0` 或空字符串伪造额度或永久会员）。

## 6. 固定内容 API

所有接口均相对于 `apiBaseUrl`，必须返回 **HTTP 200 JSON**（不跟随重定向，单响应 ≤ **16 MiB**）。客户端默认传 `limit=100`，服务端单页返回条目数不得超过 100。

| 方法与路径 | 查询参数 | 成功响应 |
| --- | --- | --- |
| `GET search` | `q`，可选 `mediaType`、`providerId`、`cursor`、`limit` | `{"items":[Book], "nextCursor": "<str\|null>", "partialErrors": [...]}` |
| `GET explore` | 可选 `mediaType`、`providerId`、`cursor`、`limit` | 同 `search` |
| `GET book` | `providerId`、`mediaType`、`bookId` | 单个 `Book` 对象（返回的 `ContentRef` 必须与查询参数完全匹配） |
| `GET chapters` | `providerId`、`mediaType`、`bookId`，可选 `cursor`、`limit` | `{"items":[{"chapterId":"...","title":"..."}], "nextCursor":"<str\|null>"}`（最多 100 页，重复游标立即中止） |
| `GET content` | `providerId`、`mediaType`、`bookId`、`chapterId` | 见下方按媒介定义的响应体 |

- **`Book` 对象字段**：`providerId`、`mediaType`、`bookId`、`title`（必填），可选 `author`、`authorId`、`authorUrl`（须为 HTTPS 或同源允许地址）、`coverUrl`、`intro`、`lastChapter`（兼容 `latestChapter`）。
- **`GET content` 响应体**（公共字段：`ref`、`chapterId`、`contentVersion`、`mediaType`）：
  - **小说（`novel`）**：`paragraphs: [{"id":"p-001","text":"..."}]`（1–10,000 段，段 ID 唯一，文本非空；标题独立于正文段落）。
  - **漫画（`comic`）**：`pages: [{"id":"page-001","url":"https://...","width":1200,"height":1800}]`（1–5,000 页，页 ID 唯一，宽高为正数，有效 HTTP(S) URL）。
  - **有声书（`audiobook`）**：`audio: {"url":"https://...","durationMs":180000}`（`durationMs` 可选且 ≥ 0）。
  - **短剧（`video`）**：`video: {"url":"https://...","durationMs":120000}`。
- **`contentVersion` 语义**：不透明稳定版本标识。仅更新媒体签名 URL 时保持不变；正文段落增删、漫画页序变更或音频剪辑/换音色改变时间轴时**必须更新**，避免位置评论错位。

### 游标分页与统一错误格式

- 分页统一使用不透明 `nextCursor`（无下一页时为 `null`）；服务端不得返回与当前请求相同的游标。
- 错误响应体：

```json
{
  "error": {
    "code": "CONTENT_VERSION_MISMATCH",
    "message": "当前章节内容已更新，请刷新后再查看位置评论",
    "retryable": false
  }
}
```

标准 HTTP 状态码：`400` 参数或能力声明非法、`401` 凭据失效、`403` 无权限、`404` 资源不存在、`409` `CONTENT_VERSION_MISMATCH`、`429` 限流、`5xx` 服务端暂时故障。

## 7. 通用评论模型（`community`）

`community` 首版固定 `"readOnly": true`，在 `community.media` 下按媒介显式声明支持的锚点（`anchors`）与展示形式（`presentations`），且声明的媒介必须是顶层 `mediaTypes` 的子集：

| 媒介 | 允许的 `anchors` | 允许的 `presentations` |
| --- | --- | --- |
| `novel` | `book`、`chapter`、`paragraph` | `list`、`featured` |
| `comic` | `book`、`chapter`、`comicPage` | `list`、`danmaku`（仅在包含 `comicPage` 时允许 `danmaku`） |
| `audiobook` | `book`、`chapter`、`audioTime` | `list` |

> `video` 首版暂不包含在 `community.media` 中，仅支持聚合内容播放。

### 7.1 锚点字段规范（`anchor`）

| `anchor.type` | 必填附加字段 | 定位语义 |
| --- | --- | --- |
| `book` | 无 | 全书 / 整部漫画 / 音频专辑评论 |
| `chapter` | `chapterId` | 本章说 / 本话评论 / 单集评论 |
| `paragraph` | `chapterId`、`contentVersion`、`paragraphId` | 小说段落评论（可附 `quote` 作为提示文本，不替代稳定 ID） |
| `comicPage` | `chapterId`、`contentVersion`、`pageId`、`x`、`y` | 漫画原图归一化位置（`x`、`y` 为 `[0, 1]` 有限浮点数，以原图左上角为原点） |
| `audioTime` | `chapterId`、`contentVersion`、`positionMs` | 音频原始时间轴毫秒位置（非负整数，不乘播放倍速，不超过音频时长） |

### 7.2 评论对象（`Comment`）与接口

- **共用字段**：`id`、`ref`（完整 `ContentRef`）、`anchor`、`author`（`{id?, name, avatarUrl?}`）、`body`（`{text (≤ 32 KiB), attachments (≤ 8, type: "image"|"audio")}`，纯数据渲染不执行 HTML/JS）、`createdAt`（UTC 时间）、`likeCount?`、`replyCount?`、`isFeatured`（布尔，神评与锚点正交）、`replyToId?`、`presentation`（`"list"` 或 `"danmaku"`）、`display?`（仅弹幕：`{"mode":"scroll","durationMs":6000}`）。
- **固定接口**（客户端会严格二次校验每条返回记录是否满足请求条件）：

| 接口 | 查询参数与返回 |
| --- | --- |
| `GET comments/summary` | `providerId`、`mediaType`、`bookId`、`chapterId`、`contentVersion` → `{"ref","chapterId","contentVersion","items":[{"anchor","count","featuredCount"}]}`（上限 10,000 项） |
| `GET comments` | `ContentRef`，可选 `chapterId`、`anchorType`、`paragraphId`、`pageId`、`fromMs`、`toMs`、`contentVersion`、`featuredOnly`、`presentation`、`sort`（`latest`\|`hot`）、`cursor`、`limit` → `{"items":[Comment],"nextCursor"}` |
| `GET comments/replies` | `ContentRef`、`commentId`、`cursor`、`limit` → `{"items":[Comment],"nextCursor"}`（每条回复的 `replyToId` 必须匹配 `commentId`） |

查询位置评论（`paragraph` / `comicPage` / `audioTime`）时，必须同时传入 `chapterId` 与 `contentVersion` 及对应定位参数（`audioTime` 传左闭右开区间 `[fromMs, toMs)` 且 `0 <= fromMs < toMs`）；若版本已过时，服务端返回 `409`（`CONTENT_VERSION_MISMATCH`），绝不混入旧版本评论。

## 8. 典型请求示例

```http
GET /v2/session HTTP/1.1
Host: library.example
Authorization: Bearer USER_INPUT_TOKEN
Accept: application/json
```

```http
GET /v2/search?q=示例&mediaType=comic&providerId=comics-b&limit=100 HTTP/1.1
Host: library.example
Authorization: Bearer USER_INPUT_TOKEN
Accept: application/json
```

```http
GET /v2/comments?providerId=books-a&mediaType=novel&bookId=book-001&chapterId=chapter-001&anchorType=paragraph&paragraphId=p-001&contentVersion=novel-v1&featuredOnly=true HTTP/1.1
Host: library.example
Authorization: Bearer USER_INPUT_TOKEN
Accept: application/json
```

```http
GET /v2/comments?providerId=comics-b&mediaType=comic&bookId=book-001&chapterId=chapter-001&anchorType=comicPage&pageId=page-001&contentVersion=comic-v1&presentation=danmaku HTTP/1.1
Host: library.example
Accept: application/json
```

```http
GET /v2/comments?providerId=books-a&mediaType=audiobook&bookId=book-001&chapterId=chapter-001&anchorType=audioTime&contentVersion=audiobook-v1&fromMs=40000&toMs=50000 HTTP/1.1
Host: library.example
Authorization: Bearer USER_INPUT_TOKEN
Accept: application/json
```

## 9. 联调与验收清单

| 范围 | 必测项 |
| --- | --- |
| 配置与身份 | `next/source.schema.json` 通过；`providers` 媒介并集等于顶层 `mediaTypes`；顶层无 v1 规则键；重复导入保真 |
| 认证与后台 | 有效/无效/过期 Token、`204` 未知期限、`401`/`403`/`429`/超时、退出与迟到响应隔离、`management` 临时网页会话与 API 会话互不误判 |
| 多媒介聚合 | 单源四媒介检索、多 provider 相同 `bookId` 隔离、`partialErrors` 容错、切换媒介不改变书架历史条目 |
| 跨媒介评论 | 小说正文首屏不阻塞 + 段落 ID + 神评 + 回复；漫画缩放/翻页弹幕对齐与开关；有声书时间点跳转与版本隔离（`409`） |
