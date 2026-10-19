# OPENAPI 扩展规范：后台、Token、聚合源与跨媒介评论

日期：2026-10-19。状态：**v2 已接入当前工作区 App，配套本地演示服务可联调**。发行版是否包含这些改动，请以对应 App 版本为准。

这里的 OPENAPI 指书源开放接口，本文件不是 OpenAPI Specification 的 YAML 文件。v1 规则书源和既有专用适配继续保留；v2 使用固定 JSON API。

## 1. 已接入的能力

| 需求 | App 入口与行为 |
| --- | --- |
| 后台管理 | 书源设置显示账号概况和后台入口，网页使用独立临时会话 |
| Token 登录 | 原生安全输入，GET session 验证，通过后保存 Keychain；支持本地退出 |
| 聚合源 | 一份配置声明多媒介、多提供方；搜索筛选和发现分类复用同一个书源身份 |
| 段评、神评、本章说 | 小说正文保留稳定段落位置，异步补评论数和精选；复用评论列表及回复 |
| 漫画弹幕 | 当前原图 pageId + contentVersion + 归一化位置，菜单可关闭，列表可阅读 |
| 有声书评论 | 全书、本章、当前时间附近；点击时间点交给现有播放器定位 |

快速体验：[本地演示与导入步骤](next/demo/README.md)。运行 `python3 docs/book-source/next/demo/server.py` 后，在本机 iOS 模拟器的书源导入中填写 `http://127.0.0.1:8766/sources.json`。也可导入 [固定本地配置集合](next/demo/sources.json)。六个样例共用演示服务；聚合样例本身只需导入一次。

通用登录和 API 强制同源 HTTPS；本地开发仅允许 `localhost` / `127.0.0.1` / `::1` 的 HTTP 回环地址。真机需部署可信 HTTPS 服务，不能将手机自己的 `127.0.0.1` 当作电脑地址。

## 2. 参考配置索引

以下是可导入的 **v2 配置模板**。模板里的 `.invalid` 域名需替换为自己的 v2 服务；无需修改地址即可在本机模拟器使用的配置位于 `next/demo/sources.json`，配套服务必须运行。字段结构用 `next/source.schema.json` 校验，App 导入器另外执行语义校验。

| 文件 | 对应需求 | 配套响应 |
| --- | --- | --- |
| [management.json](next/management.json) | 账号后台、概况、独立网页登录 | `responses/account.json` |
| [token.json](next/token.json) | 直接 Token 登录、会话校验 | `responses/session.json` |
| [aggregate.json](next/aggregate.json) | 一份源同时提供四种媒介和多个内容提供方 | `responses/search.json`、`responses/chapters.json`、`responses/content-*.json` |
| [novel-comments.json](next/novel-comments.json) | 段评、神评、本章说 | `responses/novel-comments.json`、`responses/summary.json` |
| [comic-danmaku.json](next/comic-danmaku.json) | 漫画页弹幕及普通评论 | `responses/comic-danmaku.json` |
| [audiobook-comments.json](next/audiobook-comments.json) | 整书、单集和时间点评论 | `responses/audiobook-comments.json` |

全部配套响应位于 `next/responses/`，同时有 `replies.json`、`error.json`。样例之间复用相同身份和内容定位规则。当前可导入的六份 v1 示例仍在 `examples/`；v2 声明不能混入 v1 的脚本和规则字段。

## 3. 单源、多媒介与内容身份

v2 顶层保留 `bookSourceName`、`bookSourceUrl`、`bookSourceVersion`。新增 `omniread` 为唯一的 v2 声明块：

| 字段 | 类型 | 约定 |
| --- | --- | --- |
| `version` | integer | 版本值 `2`；旧客户端应提示升级，不能静默当成小说源 |
| `apiBaseUrl` | HTTPS URL | API 根地址，以 `/` 结尾；与 `bookSourceUrl` 同源 |
| `mediaTypes` | string[] | 非空、去重；`novel` / `comic` / `audiobook` / `video` |
| `providers` | object[] | 每项为稳定 `id`、名称 `name`、`mediaTypes`；媒介必须是源级声明的子集 |
| `auth` | object | 见第 4 节；整个源一个账号作用域 |
| `management` | object，可选 | 见第 5 节 |
| `community` | object，可选 | 见第 7 节；按媒介声明支持的位置与展示方式 |

v2 使用固定 API 路由，不再逐媒介复制 `ruleSearch/ruleToc/ruleContent`。服务端负责将自己的接口映射到该契约；既有 v1 规则引擎保留。不得用同一个 `bookSourceUrl` 导入四份配置覆盖彼此，也不得靠书名、URL 后缀或当前设置猜测条目类型。

一个聚合源仅在书源管理中出现一次。切换媒介只改变检索条件，不改变源身份、账号或此前加入书架条目的媒介。提供方切换不会将旧书籍指向另一个上游。不同媒介内容即使同名，也作为不同条目。

每个内容引用 `ContentRef` 必须包含：

```json
{"providerId":"books-a","mediaType":"novel","bookId":"book-001"}
```

源内唯一键为 `(providerId, mediaType, bookId)`；本地再加 `sourceID`。章节身份再加 `chapterId`，评论身份再加 `commentId`。定位评论查询包含内容版本；受保护正文缓存身份包含配置指纹及会话代次，保证不同账号、媒介、提供方的内容与评论不串用。跨媒介关联可另存业务关系，不能合并主键。

`providers` 首版静态声明，更新源时更新列表；动态发现服务另行设计。单个失败提供方不能让整次聚合搜索失败：服务端返回成功条目及 `partialErrors`。仅当整个请求无法完成时使用 HTTP 错误。切换提供方/媒介、搜索条件或账号后必须重置游标。

## 4. 登录协议

`auth.method` 为 `none`、`password`、`apiKey` 或 `token`，一份声明选择一种。除 `none` 外都必须提供 `sessionPath`；`password/apiKey` 必须有 `loginPath`；`token` 不得配置 `loginPath`。这些字段为相对 `apiBaseUrl` 的路径，不允许绝对地址、`..`、查询或片段。

| 模式 | 操作 | 请求/响应 |
| --- | --- | --- |
| password | POST `loginPath` | `{"username":"reader","password":"USER_INPUT"}` → `{"accessToken":"OPAQUE_PLACEHOLDER","expiresIn":3600}` |
| apiKey | POST `loginPath` | `{"apiKey":"USER_INPUT"}` → 同上 |
| token | 用户粘贴 Token 后 GET `sessionPath` | `Authorization: Bearer USER_INPUT`；不把 Token 当密码 POST，不先换另一枚 Token |
| none | 无登录 | 不发送 Authorization；不显示登录入口 |

直接 Token 输入仅去除首尾空白，不改大小写，不要求一定是 JWT；最多 8192 个可见非空格 ASCII 字节，拒绝控制字符。用户输入原始 Token，不要求附带 `Bearer `。服务端 session 成功返回 200 JSON：`subjectId` 必填，`expiresAt` 为 UTC 时间或 null，`scopes` 为字符串数组。null 表示期限未知，仍需校验，不能展示为永久有效。204 可表示验证通过但身份/期限未知；此时本地使用隔离会话 ID，不将不同 Token 的私有缓存共享。

验证成功后才原子替换当前会话并保存到 Keychain；失败保留此前有效会话。取消或退出后到达的验证响应不能重新登录。401 只撤销发起该请求的会话代次；403 表示当前操作权限不足，不能无条件退出。超时、429、5xx 保留凭据并允许重试。

受保护的目录、正文、评论和账号 API 均只向同源 HTTPS API 发送 Bearer，不跟随凭据请求重定向。封面、评论附件、漫画图片、音视频采用公开或短期签名资源 URL，不转发账号 Token。任何凭据不得放入公开配置、URL 查询、日志或书源导出；v2 不提供任意脚本获取 Token 的接口。

本地退出清除 Keychain 并撤销运行期会话；后续请求的缓存身份切换，已下载的离线内容不自动删除。首版没有自动刷新、远程注销或多账号同时登录。远端撤销由服务端提供。Token 绑定源、认证声明和 API origin；更换这些字段需重新验证。

**大灰狼起点的映射边界：** 现有专用实现用 `POST` 校验 `key`（相关适配还可带 `dttoken`），并存在另行获取的书源下载 Token 与气泡 Token。它们有不同用途，不能都标作访问 Bearer。对接旧后端继续使用其专用适配，或由服务端桥接到 v2；不能仅把现有 `omnireadLogin.type` 改为 `token`。

## 5. 后台管理

这里的“后台”首先指**用户自己的账号中心**：账号信息、会员期限、额度及源设置。服务运营人员的管理员后台由服务端独立授权，客户端登录不授予管理员权限。

`management` 的首版字段：

| 字段 | 约定 |
| --- | --- |
| `title` | 入口名称，例如“账号后台” |
| `webUrl` | 同源 HTTPS 账号中心地址，无凭据、查询或片段 |
| `accountPath` | 可选 GET 路径，返回 `subjectId/displayName/membership/quota`；缺失数据为 null，不能显示为 0 或永久 |
| `webSession` | 首版固定为 `independent`，在隔离网页会话中由用户登录 |

打开后台不将 API Token 注入网页 Cookie、localStorage 或 URL。不同源的网页存储彼此隔离；页面离开声明 origin 后不提供原生桥接或私有请求头。关闭后台会释放独立临时网页会话，API 登录仍然保留；退出 App 书源账号清理其 Keychain 会话。返回 App 时可刷新账号概况，网页登录成功不自动推断 API 登录成功。

大灰狼已有专用后台会话适配可继续使用。通用单点登录需要服务端提供一次性、短期且限定受众的会话交换接口后再扩展；当前样例不声明这项能力，也不复制专用 Cookie 名称。首版开放账号概况和网页入口，额度管理、充值及管理操作留在服务端页面中完成。

## 6. 固定内容 API

以下路径均相对于 `apiBaseUrl`。读取响应为 JSON；所有内容级请求传入完整 `ContentRef`，章节级请求另传 `chapterId`。路径参数必须逐段 URL 编码；下面使用 query 参数以避免上游 ID 中的 `/` 产生路由歧义。

| 方法与路径 | 参数 | 成功返回 |
| --- | --- | --- |
| GET `search` | `q`、可选 `mediaType/providerId/cursor/limit` | `{items,nextCursor,partialErrors}`；每项含 ContentRef、title、author、coverUrl |
| GET `explore` | 可选 `mediaType/providerId/cursor/limit` | 同搜索，默认按服务端推荐顺序 |
| GET `book` | ContentRef | 详情对象及 title、author、intro、coverUrl |
| GET `chapters` | ContentRef、可选 cursor/limit | `{items:[{chapterId,title}],nextCursor}`，保持阅读顺序 |
| GET `content` | ContentRef、chapterId | `{ref,chapterId,contentVersion,mediaType,...}` |

`contentVersion` 为服务端给定的不透明稳定版本。小说返回有序 `paragraphs:[{id,text}]`；漫画返回有序 `pages:[{id,url,width,height}]`；有声书返回 `audio:{url,durationMs}`；短剧返回 `video:{url,durationMs}`。资源签名更新可以保持内容版本；文本、图片顺序、音频剪辑等改变位置语义时必须更新版本。

小说 title 独立于正文段落；插图若需要位置必须有稳定内容 ID，不靠客户端过滤后重新编号。音色或线路若会改变时轴，应返回不同内容版本，不能复用原时间评论。页面和段落 ID 在同一章节/版本内唯一。

分页统一使用不透明 `nextCursor`，结束为 null；默认 limit=20、最大 100。服务端不能重复发回相同游标；客户端按复合身份去重并在游标重复时停止。游标绑定查询、排序、源内身份与会话。错误统一为 `{"error":{"code":"TOKEN_EXPIRED","message":"登录已失效","retryable":false}}`；状态语义为 400 参数错误、401 无效凭据、403 无权限、404 不存在、409 版本不匹配、429 限流、5xx 暂时故障。

## 7. 通用评论模型

`community.media` 的 key 为媒介类型，每项声明 `anchors` 和 `presentations`：前者枚举允许的位置类型，后者为 `list`、`featured`、`danmaku` 的子集。必须至少有一项媒介声明，且是 `mediaTypes` 子集。缺失能力视为不支持，不能据返回了正文就显示评论按钮。首版 `readOnly: true`；发布、点赞、举报、删除等写操作需独立能力和接口，不从计数推断支持。

首版只为 novel/comic/audiobook 定义评论能力，video 仅保留聚合内容读取。`featured` 仅在声明该展示方式时启用精选卡片，`danmaku` 仅用于 comicPage；普通列表仍可展示精选评论的文本。

所有评论共用字段：

| 字段 | 约定 |
| --- | --- |
| `id` / `ref` | 稳定评论 ID、完整 ContentRef |
| `anchor` | 第 8 节的可辨别联合类型 |
| `author` | `{id,name,avatarUrl}`；删除账号可用匿名展示名，id/avatarUrl 可为 null |
| `body` | `{text,attachments}`；附件声明 type 和 URL，首版允许 image/audio；作为数据渲染，不执行 HTML/JS |
| `createdAt` | UTC 时间字符串 |
| `likeCount` / `replyCount` | 非负整数，未知为 null；不是写权限 |
| `isFeatured` | boolean；神评/精选属性，默认 false，与位置类型独立 |
| `replyToId` | 一级评论为 null；回复关联的父评论 ID |
| `presentation` | `list` 或 `danmaku`；精选卡片由 isFeatured 决定 |
| `display` | 仅 danmaku 可有 `{mode:"scroll",durationMs:6000}`；客户端限制密度、速度、尺寸，用户可关闭 |

神评属于被精选的评论，必须保留相同 ID 和锚点；评论列表、段落气泡与神评卡片指向同一条评论。不把神评插入小说正文，不因此改变分页或段号。精选标记不代表可点赞。

评论读取 API（相对 API 根地址）：

| 路径 | 参数与返回 |
| --- | --- |
| GET `comments/summary` | ContentRef、chapterId、contentVersion → `{ref,chapterId,contentVersion,items:[{anchor,count,featuredCount}]}`；章级与段级统计独立 |
| GET `comments` | ContentRef；可选 chapterId、anchorType、paragraphId、pageId、fromMs、toMs、contentVersion、featuredOnly、presentation、sort、cursor、limit → `{items,nextCursor}` |
| GET `comments/replies` | ContentRef、commentId、cursor、limit → 同列表；每条回复仍携带自身 ID、ref、anchor、replyToId |

`sort` 为 `latest` 或 `hot`，默认 latest；服务端以 id 打破同时间/同热度的平局，并将排序快照绑定游标。过滤默认列出该范围全部评论，`featuredOnly=true` 单独筛精选。时间过滤为 `[fromMs,toMs)`，两者必须一起提供且 `0 <= fromMs < toMs`。空列表为成功，不代表接口不支持；未声明的媒介/位置/展示方式请求返回 400。

只要查询位置相关评论（paragraph/comicPage/audioTime），必须同时传 `chapterId` 和 `contentVersion`，且分别提供 paragraphId、pageId 或时间窗口；否则 400。服务端不能把其他版本的位置评论混入结果，过期版本返回 409 `CONTENT_VERSION_MISMATCH`。book/chapter 评论不强制内容版本。回复继承父评论位置，不能跨书籍/提供方挂接。

## 8. 位置锚点与各媒介行为

| type | 必填字段 | 展示语义 |
| --- | --- | --- |
| `book` | 无额外位置字段 | 整本书、漫画或音频专辑评论 |
| `chapter` | chapterId | 小说本章说、漫画本话评论、有声书单集评论 |
| `paragraph` | chapterId、contentVersion、paragraphId | 小说段评；可附 quote 作定位失败提示，quote 不替代稳定 ID |
| `comicPage` | chapterId、contentVersion、pageId、x、y | 漫画图上的弹幕/评论；x/y 为原图左上角起的 0–1 比例 |
| `audioTime` | chapterId、contentVersion、positionMs | 有声书时间点评论，非负整数毫秒；基于原音轨时轴，不乘播放倍速 |

小说段落正文由服务端给出稳定 ID；排版、字体、主题、换页不会改变它。旧 `ruleReview` 的 1 起始段号由适配器映射到当前章节非空段落；`-1` 映射为 chapter，而不是新增负数 paragraphId。旧神评 UTF-16 位置必须在同一份正文中转换，禁止将字节数或 Swift Character 数当 UTF-16。

漫画弹幕在原图视图内按 pageId 和归一化坐标绘制，随原图变换；不能使用屏幕像素或“第几屏”。弹幕绑定当前可见页；离开页面停止，返回时按当前页面状态恢复，避免重复叠加。无法对齐版本的弹幕不显示在错误图片上，可降级到不带位置的列表说明。

有声书支持 book/chapter/audioTime 三种层级；试听、倍速、暂停和拖动不改变原始 positionMs。评论列表点击时间可跳转；资源不允许定位时保留文本，不伪造跳转成功。不同剪辑/音色的时轴需要不同 contentVersion；`positionMs` 不得超过已知音频时长。首版有声书样例使用列表，不默认开启播放弹幕。

评论和统计异步加载，失败不阻断正文、漫画或音频。切章、切源、切账号后丢弃迟到结果。上游删除段落、替换漫画页或剪辑音轨后，若不能可靠映射则取消位置展示；不能按序号强行吸附到别处。

## 9. 兼容与实现范围

1. 保留 v1 导入、专用适配、`ruleReview` 和旧网页评论；补充 v2 导入识别和导出保真。未知 v2 版本显式拒绝，不回退成匿名 v1。
2. 实现单源多媒介身份、固定内容 API 和能力分发；覆盖四种内容样例，确保切换媒介不改变旧书架条目。
3. 实现直接 Token 校验、Keychain 生命周期、后台入口及账号概况。先完成独立网页登录；单点登录另行扩展。
4. 将 v2 小说评论映射到已有阅读器模型，保留原有网页兼容链路。
5. 接入漫画位置弹幕、有声书评论；最后完成真实服务联调和发布版本标记。

本次提供的 Schema 只检查声明形状。语义验证还必须检查 HTTPS 同源、provider ID 唯一、媒介子集、媒体与锚点组合、坐标范围、资源版本、响应上限和能力组合。服务端实现不能仅以 JSON Schema 通过替代这些检查。

## 10. 验收清单

| 范围 | 必测情形 |
| --- | --- |
| 后台 | 已登录/未登录网页、入口缺失、账号概况为空/失败、离开 origin、关闭返回、API 与网页会话互不误判 |
| Token | 有效、无效、过期、撤销、期限未知、401/403/429/超时、重启恢复、退出与迟到响应、旧请求不清除新会话 |
| 聚合 | 一源四媒介、多个 provider、相同 bookId、局部失败、切模式后旧书架可打开、分页、更新导出重导入 |
| 小说 | 正文先显示、段落 ID、标题排除、神评不改正文、章末本章说、统计/分页/回复、净化/换源/字体变化 |
| 漫画 | 首末页、长图切片、缩放旋转、坐标边界、弹幕开关/密度、分页去重、内容版本改变 |
| 有声书 | 整书/单集/时间点、首尾时间、暂停/倍速/拖动/切集、时长未知、换音色/剪辑后版本隔离 |
| 安全与回归 | 无凭据导出、无跨 origin Token、资源权限隔离、取消、无能力入口隐藏、旧源行为保持 |

上述清单是持续验收范围。本次运行本地演示服务与模拟器集成测试；未用真实第三方账号做线上联调。长图切片、旋转、后台页面实际运营操作及真实服务性能仍需发布前设备验收。

## 11. 与配置配套的请求示例

把占位服务部署后，以下请求可用于实现时对照响应样例。HTTP 头中的 `USER_INPUT_TOKEN` 是运行期输入占位符，不是配置字段，也不是可用凭据。

```http
GET /v2/session HTTP/1.1
Host: library.example.invalid
Authorization: Bearer USER_INPUT_TOKEN
Accept: application/json
```

成功响应对应 `next/responses/session.json`。直接 Token 模式先完成这一步，再请求受保护内容。

```http
GET /v2/account HTTP/1.1
Host: library.example.invalid
Authorization: Bearer USER_INPUT_TOKEN
Accept: application/json
```

对应 `responses/account.json`。账号后台按钮打开 `https://library.example.invalid/account/` 并由用户独立网页登录，不把上述请求头复制给网页。

```http
GET /v2/search?q=demo HTTP/1.1
Host: library.example.invalid
Authorization: Bearer USER_INPUT_TOKEN
Accept: application/json
```

对应 `responses/search.json`，一次返回四类结果；指定 `mediaType=comic&providerId=comics-b` 时只返回对应子集。`GET /v2/content?providerId=books-a&mediaType=novel&bookId=book-001&chapterId=chapter-001` 对应 `content-novel.json`；其余媒介按配置中的 providerId/mediaType 请求同一路由。

```http
GET /v2/comments?providerId=books-a&mediaType=novel&bookId=book-001&chapterId=chapter-001&anchorType=paragraph&paragraphId=p-001&contentVersion=novel-v1 HTTP/1.1
Host: library.example.invalid
Authorization: Bearer USER_INPUT_TOKEN
Accept: application/json
```

从 `responses/novel-comments.json` 中筛出 `n-001`；加 `featuredOnly=true` 读取该段神评。改成 `anchorType=chapter` 并移除 paragraphId/contentVersion，返回 `n-003` 本章说。`comments/summary` 使用同样的 ContentRef、chapterId、contentVersion，返回 `responses/summary.json`。`comments/replies` 使用 ContentRef 和 `commentId=n-001`，返回 `responses/replies.json`。

```http
GET /v2/comments?providerId=comics-b&mediaType=comic&bookId=book-001&chapterId=chapter-001&anchorType=comicPage&pageId=page-001&contentVersion=comic-v1&presentation=danmaku HTTP/1.1
Host: library.example.invalid
Accept: application/json
```

对应 `comic-danmaku.json` 的 `auth.method=none`，从 `responses/comic-danmaku.json` 中筛出 `c-001`。若使用 aggregate.json 的登录配置访问同一媒介，则仍须带其 Bearer 会话。

```http
GET /v2/comments?providerId=books-a&mediaType=audiobook&bookId=book-001&chapterId=chapter-001&anchorType=audioTime&contentVersion=audiobook-v1&fromMs=40000&toMs=50000 HTTP/1.1
Host: library.example.invalid
Authorization: Bearer USER_INPUT_TOKEN
Accept: application/json
```

从 `responses/audiobook-comments.json` 中筛出 `a-003`，位置为 42.5 秒。整书和单集分别请求 `anchorType=book` 与 `anchorType=chapter`，去除时间范围和 contentVersion；整书请求也去除 chapterId。样例响应集合展示所有层级，实际服务必须按请求过滤，不能把整个集合无条件返回。
