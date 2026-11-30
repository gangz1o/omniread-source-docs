# 自建服务接入与本地联调

云书阁提供两套开箱即用的零依赖 Python 3 本地演示服务：一套面向 **Legado / OpenAPI v1 规则书源**（监听 `:8765`），一套面向 **OpenAPI v2 固定接口**（监听 `:8766`）。你可以在不部署公网服务器的情况下，直接在 iOS 模拟器或局域网真机跑通完整导入、搜索、阅读、登录与评论流程。

## 1. v1 规则源示例 API 与本地联调（`:8765`）

v1 规则书源不强制固定路由，下文以配套演示服务的小说 `/novel` 路由为例，展示最清晰的自建 JSON 响应模型：

| 请求 | 返回结构 | 对应规则 |
| --- | --- | --- |
| `GET /novel/search?q=关键词&page=1` | `{"books":[...]}` | `searchUrl` + `ruleSearch` |
| `GET /novel/explore?page=1` | `{"books":[...]}` | `exploreUrl` + `ruleExplore` |
| `GET /novel/books/demo` | 书籍详情对象 | `ruleBookInfo` |
| `GET /novel/books/demo/chapters` | `{"chapters":[...],"next":""}` | `ruleToc` |
| `GET /novel/chapters/1` | `{"text":"正文"}` | `ruleContent` |

书籍与目录 JSON 样例：

```json
{
  "title": "云间小记",
  "author": "演示作者",
  "tags": ["原创"],
  "intro": "用于联调的原创内容。",
  "cover": "/assets/page-1.png",
  "url": "/novel/books/demo",
  "toc": "/novel/books/demo/chapters",
  "lastChapter": "第二章 晴天"
}
```

```json
{
  "chapters": [
    { "title": "第一章 来信", "url": "/novel/chapters/1" },
    { "title": "第二章 晴天", "url": "/novel/chapters/2" }
  ],
  "next": ""
}
```

漫画、有声书与短剧共用同一结构，章节接口分别返回 `pages` 数组、`audio` 地址或 `video` 地址，详见 [多媒介内容格式](media.md)。分页末尾返回空列表或空 `next`，切勿重复返回上一页。

### 启动 v1 演示服务

在源码仓库根目录（或解压后的 [完整开发者资料包](omniread-source-kit.zip) 根目录，将路径改为 `demo/server.py`）执行：

```bash
python3 docs/book-source/demo/server.py
```

- 默认监听 `127.0.0.1:8765`，在模拟器中导入 `http://127.0.0.1:8765/sources.json` 即可获得自动替换好地址的 4 份匿名书源（小说、漫画、有声书、短剧）。
- 需要局域网真机调试匿名源时，显式绑定局域网地址：

```bash
python3 docs/book-source/demo/server.py --bind 0.0.0.0 --base-url http://192.168.1.20:8765
```

- 需要联调 `omnireadLogin`（v1 原生账号/密钥登录）时，须通过设备信任的 HTTPS 反向代理或内置 TLS 启动（HTTP 模式不会导出 `omnireadLogin` 源）：

```bash
# 方式一：由本地 HTTPS 反向代理终止 TLS
python3 docs/book-source/demo/server.py --base-url https://your-demo.example

# 方式二：直接提供证书启动 TLS
python3 docs/book-source/demo/server.py --port 8765 --base-url https://your-demo.example:8765 --tls-cert /path/fullchain.pem --tls-key /path/private-key.pem
```

HTTPS 模式下 `GET /sources.json` 会导出全部 6 份源（含账号密码与 API 密钥登录）。v1 演示凭据（仅限本地测试）：

- 账号密码模式：账号 `demo`，密码 `demo-password`
- API 密钥模式：`demo-api-key`
- 演示搜索词：`云间`

## OpenAPI v2 本地联调

OpenAPI v2 配套演示服务仅依赖 Python 3 标准库，完整实现游标分页（每页 2 条）、Token 与账号密码登录、独立账号后台网页、四媒介聚合、小说段评/神评/本章说、漫画弹幕、有声书时间点评论、`401`/`409` 状态码以及媒体字节 `Range`。

### 启动 v2 演示服务

在源码仓库根目录（或解压开发者资料包后执行 `python3 next/demo/server.py`）运行：

```bash
python3 docs/book-source/next/demo/server.py
```

默认监听 `127.0.0.1:8766`（更换端口可加 `--port 8767`，动态 `/sources.json` 会自动采用新端口）。

### 在模拟器中导入与体验

在云书阁「书源管理」→「URL 导入」中填入 `http://127.0.0.1:8766/sources.json`（或导入静态配置 `next/demo/sources.json`）。每份配置拥有独立导入 URL，可同时安装；日常生产中单份 `aggregate` 即可涵盖四类媒介。

| 样例配置 | 本地演示凭据 | 建议体验路径 |
| --- | --- | --- |
| `management` | 账号 `reader`，密码 `demo` | 书源设置 → 账号概况、独立网页账号后台 |
| `token` | Token `omniread-demo-token` | 登录与会话 → Token 验证与本地退出 |
| `aggregate` | Token `omniread-demo-token` | 同一源搜索小说/漫画/有声/短剧、提供方筛选与发现分类 |
| `novel-comments` | Token `omniread-demo-token` | 小说段落评论气泡、神评卡片、章末本章说与回复 |
| `comic-danmaku` | 无需登录 | 漫画阅读器菜单 → 弹幕开关、原图位置弹幕与评论列表 |
| `audiobook-comments` | Token `omniread-demo-token` | 有声书播放器评论 → 全书 / 本章 / 当前时间附近（42.5 秒处有示例评论） |

- 演示搜索词：`示例`。
- 有声书为 180 秒自制测试音，短剧使用资料包内自制测试视频。
- 账号后台使用非持久化临时网页会话，关闭后再次进入会重新建立网页会话。

### 真机联调 v2 服务

手机上的 `127.0.0.1` 指向手机自身，无法访问电脑。真机联调时将本地端口挂在设备可信任的 HTTPS 反向代理之后，并传入外部根地址：

```bash
python3 docs/book-source/next/demo/server.py --base-url https://your-host.example
```

随后在真机上导入 `https://your-host.example/sources.json`。生产部署切勿沿用演示凭据。

### 运行 v2 自动化测试

```bash
python3 -m unittest discover -s docs/book-source/next/demo -v
swift test --package-path MetadataScraper --filter 'BookSourceOpenAPITests|BookSourceNativeLoginTests'
```

启动 `next/demo/server.py` 后，还可在 Xcode 模拟器中运行 `OpenAPIV2IntegrationTests` 验证导入持久化、登录、四类媒介、评论与退出全链路。

## 3. 模拟器、真机网络与 TLS 安全策略

不同接入路线对应的网络与 TLS 校验策略由客户端引擎严格区分，请务必按实际路线配置证书：

| 书源类型 | HTTP 支持 | 自签 / 无效 TLS 证书 | 重定向与同源约束 |
| --- | --- | --- | --- |
| 普通 Legado 规则书源（含 `loginUi` / 网页登录） | 允许 HTTP 与 HTTPS | **允许**（与 Android Legado 行为保持一致） | 允许常规跳转；`loginHeader` 仅限同可注册域名 |
| OpenAPI v1 `omnireadLogin` | **禁止**（无回环例外） | **禁止**（强制校验设备信任证书） | 严格同源 HTTPS，登录与受保护 API 均不跟随重定向 |
| OpenAPI v2（`omniread`） | 仅允许回环地址（`localhost` / `127.0.0.1` / `::1`） | **禁止**（生产强制设备信任 HTTPS） | 严格同源，API 响应不跟随重定向 |

> 真机局域网调试提示：在 iOS 设置中确保云书阁已获得「本地网络」访问权限；使用反向代理时请透传 `Authorization` 请求头与原始路径，不要额外叠加网页重定向认证。

## 4. 将已有后端接入云书阁

1. **选择接入路线**：
   - 已有稳定网页或私有接口、且不想改动服务端 → 用 **Legado 规则**（JSONPath / CSS / XPath / JS）直接映射，参考 [Legado 引擎全参考](rules.md) 或使用 [AI 写源工作台](ai-studio.md) 生成配置。
   - 希望长期维护多媒介聚合、Token 登录、账号中心或跨媒介评论 → 增加一层薄适配器实现 **OpenAPI v2** 固定接口，参考 [OpenAPI v2 完整规范](openapi-next.md)。
2. **保持稳定内容身份**：书籍 URL / `bookId` 与章节 URL / `chapterId` 应长期稳定；短期访问签名仅放在实际媒体资源地址中。
3. **规范 HTTP 状态码**：使用 `401` 表示令牌失效、`403` 表示无内容权限、`409` 表示内容版本冲突（v2）、`429` 表示限流、`5xx` 表示服务端异常；切勿返回「HTTP 200 + HTML 登录页」导致规则把登录页误判为正文。
4. **媒体与 CDN 分离**：封面、漫画图、音频和视频应通过独立可访问或短期签名 URL 返回，不依赖客户端向第三方 CDN 转发账号令牌或 Cookie。
