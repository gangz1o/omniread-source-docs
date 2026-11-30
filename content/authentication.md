# 登录与会话接入

云书阁同时支持 **Legado 交互式登录体系**、**OpenAPI v1 原生令牌登录（`omnireadLogin`）** 与 **OpenAPI v2 声明式认证与账号后台（`auth` + `management`）**。书源作者可根据接入路线与后端形态选择最合适的一种；切勿在同一个书源中混用互斥的登录声明。

## 1. Legado 交互式登录体系（路线 A）

云书阁的 Legado 引擎完整实现了原生交互表单（`loginUi`）、脚本登录（`loginUrl`）、每请求登录态检查（`loginCheckJs`）、纯网页登录、`variableComment` 源变量以及原生验证码弹窗。

### 1.1 `loginUi` 动态原生表单

`loginUi` 可以是一个静态 JSON 数组字符串，也可以是返回该 JSON 数组的 `@js:` / `<js>...</js>` 脚本。云书阁将其渲染为原生 SwiftUI 表单，并在工具栏提供「重新加载表单」「查看登录头」「清除登录头」快捷操作。

```json
{
  "loginUi": "[{\"name\":\"账号\",\"type\":\"text\"},{\"name\":\"密码\",\"type\":\"password\"},{\"name\":\"线路\",\"type\":\"select\",\"chars\":[\"主线\",\"备用线\"],\"default\":\"主线\",\"action\":\"switchLine(result)\"},{\"name\":\"登录\",\"type\":\"button\",\"action\":\"login()\",\"style\":{\"layout_flexBasisPercent\":0.48}},{\"name\":\"签到\",\"type\":\"button\",\"action\":\"checkin()\",\"style\":{\"layout_flexBasisPercent\":0.48}}]",
  "loginUrl": "function login() { const info = source.getLoginInfoMap(); /* 发起请求并调用 source.putLoginHeader(...) */ }"
}
```

支持的 6 种控件类型与字段：

| `type` | 渲染与交互行为 |
| --- | --- |
| `text` | 原生单行输入框；绑定 `action` 时在停止输入 **600 ms** 后防抖触发 |
| `password` | 原生安全输入框（密文掩码）；同样支持 600 ms 防抖 `action` |
| `select` | 选项数 ≤ 12 时渲染就地原生 `Menu` + `Picker`；> 12 项时弹出带搜索框的原生选择列表 |
| `toggle` | 按 `chars` 循环切换状态的按钮；支持点击（`isLongClick = false`）与 0.65 秒长按（`isLongClick = true`） |
| `button` | 操作按钮；支持点击与长按，支持 VoiceOver「长按操作」无障碍动作 |
| `label` | 纯展示说明行（未知 `type` 默认按 `text` 处理） |

每个控件对象可配置以下属性：

- **`name`**（必填）：字段键名（存值控件自动去重；按钮与标签可重复标题）。
- **`viewName`**：自定义展示标签，既可以是单引号字面量（如 `'选择线路'`，长度 3–19 字符），也可以是 JS 表达式（运行时注入 `loginUrl` 函数与当前表单 `result`）。
- **`action`**：可以是 `http(s)` URL（在 App 内置浏览器打开），也可以是 JS 片段（注入 `loginUrl` 中的函数、当前表单 Java Map `result` 以及布尔值 `isLongClick`，动作超时上限 **90 秒**）。脚本内可调用 `java.upLoginData(map)` 更新表单、`java.reLoginView()` 刷新界面、`java.toast(s)` 反馈消息、`java.startBrowserAwait(...)` 弹出登录网页。
- **`chars`**（别名 `options`）：字符串数组，用于 `select` 选项列表或 `toggle` 循环状态（`toggle` 为空时默认 `["chars", "is null"]`）。
- **`default`**：默认初始值。
- **`style`**（Sigma `FlexChildStyle`）：支持 `layout_flexGrow`、`layout_flexShrink`、`layout_flexBasisPercent`、`layout_wrapBefore`、`layout_justifySelf`、`layout_alignSelf`。其中 `button` 与 `toggle` 的 `layout_flexBasisPercent < 0.65` 时自动排布为多列横行（`>= 0.38` 为 2 列，`>= 0.26` 为 3 列，`< 0.26` 为 4 列），`layout_wrapBefore: true` 强制换行；`text`/`password`/`select`/`label` 以及无障碍大字号模式下自动整行堆叠。

表单离开页面时自动持久化未提交的输入；点击提交会调用 `loginUrl` 脚本中的 `login()`。所有 `loginInfo`、`loginHeader` 与 `sourceVariable` 均加密保存在设备 Keychain 中，导出书源时绝不包含这些凭据。

### 1.2 `loginUrl` 脚本登录与纯网页登录

- **脚本登录**：当 `loginUrl` 为 JavaScript 代码时，提交表单或脚本调用 `source.login()` 会执行其中的 `function login() { ... }`；内部可调用 `source.getLoginInfoMap()` 读取表单输入，登录后调用 `source.putLoginHeader(JSON.stringify({...}))` 保存请求头（若包含 `Cookie`，会自动同步进 Cookie Jar 与 Keychain）。
- **纯网页登录**：当未声明 `loginUi`，且 `loginUrl` 为 `http(s)` 地址时，书源设置自动展示「网页登录」卡片，点击后直接打开该 `loginUrl`；用户在内嵌浏览器完成登录后，Cookie 自动同步并持久化至 Keychain（需开启 `enabledCookieJar: true`）。

### 1.3 `loginCheckJs` 请求级登录检查

`loginCheckJs` 会在每次 `LegadoWebBook` 请求（搜索、发现、详情、目录、正文）完成后自动执行：

- 注入 `result`（`StrResponse`，传输层异常时为合成 500 响应）与 `java`（当前 `AnalyzeUrl`）。
- 若检测到会话过期或触发验证，可在脚本内重新登录或重发请求，并返回一个新的 `StrResponse` 替换原响应。

### 1.4 `variableComment` 源变量卡片

只需在顶层声明非空 `variableComment`（如 `"请输入个人 API Key 或线路配置 JSON"`），书源设置即自动呈现「源变量」安全输入卡片，并以 `SecureField` 读写 `source.getVariable()` / `source.setVariable()`（Keychain 持久化，单值上限 **128 KiB**）。

### 1.5 原生验证码弹窗（`java.getVerificationCode`）

脚本调用 `java.getVerificationCode(imageUrl)` 时，引擎使用当前书源会话与 Cookie 拉取验证码图片，并在主界面弹出原生验证码输入窗（支持刷新重拉与多请求排队），工作线程同步等待用户输入（最长 **180 秒**，自动顺延脚本超时）后返回验证码字符串。

## 2. OpenAPI v1 原生令牌登录（`omnireadLogin`）

对于自建 HTTP JSON 服务，若希望使用无脚本、强约束的原生账号密码或 API 密钥登录，可在普通规则书源顶层声明 `omnireadLogin`：

```json
{
  "omnireadLogin": {
    "version": 1,
    "type": "password",
    "loginUrl": "https://library.example/account/login",
    "sessionUrl": "https://library.example/account/session"
  }
}
```

### 2.1 声明约束

- `version`：必填整数 `1`。
- `type`：必填 `"password"`（账号 + 密码）或 `"apiKey"`（单个 API 密钥）。
- `loginUrl` / `sessionUrl`：必须为**完整 HTTPS 地址**（v1 不允许回环 HTTP），且与 `bookSourceUrl` **严格同源**（协议、主机、有效端口一致），不含查询参数、片段或 URL 凭据。
- 整个 `omnireadLogin` 块上限 **4 KiB**；与 `loginUrl`、`loginUi`、`loginCheckJs` 互斥，声明后强制关闭 Cookie Jar（`usesCookieJar = false`）。

### 2.2 令牌交换与会话检查协议

**登录交换**：`POST loginUrl`（`Content-Type: application/json`，不跟随重定向，响应 ≤ 64 KiB）：

```json
// type = "password"（username 去首尾空白，password 原样保留；各 1–4096 UTF-8 字节）
{ "username": "reader", "password": "user-entered-password" }

// type = "apiKey"（apiKey 去首尾空白；1–4096 UTF-8 字节）
{ "apiKey": "user-entered-api-key" }
```

成功必须返回 **HTTP 200**：

```json
{
  "accessToken": "opaque-example-token",
  "expiresIn": 3600
}
```

- `accessToken`：1–8,192 字节，仅允许可见非空格 ASCII 字符（33–126）。
- `expiresIn`：整数，1–31,536,000 秒。凭据错误返回 401/403，限流返回 429，异常返回 5xx。

**会话检查**：`GET sessionUrl` 携带 `Authorization: Bearer <accessToken>`：

| HTTP 状态 | 客户端行为 |
| --- | --- |
| `200` / `204` | 会话有效 |
| `401` | 会话失效，立即清除 Keychain 令牌并提示重新登录 |
| `403` | 当前操作无权限，**保留**令牌不注销 |
| 超时 / 断网 / `429` / `5xx` | **保留**令牌，提示暂时无法验证并允许重试 |

**鉴权与隔离边界**：
- 搜索、发现、详情、目录、正文请求自动注入 `Authorization: Bearer <token>`（规则中的 `header.Authorization` 无法覆盖），严格限定同源 HTTPS、不跟随重定向、不带共享 Cookie。
- 封面、漫画图、音视频等资源下载及 `java.ajax` / `java.post` **绝不附加**原生令牌；媒体资源应由服务端返回独立可访问或短期签名 URL。
- 令牌与书源定义指纹（`credentialScopeFingerprint`）绑定：修改规则、域名或登录声明后会要求重新登录。退出登录为本地清除，服务端应通过较短 `expiresIn` 与自有账号中心实现远端撤销。

## 3. OpenAPI v2 认证与独立账号后台（路线 B）

OpenAPI v2 在顶层 `omniread` 块内通过 `auth` 与可选 `management` 声明认证与账号中心，支持 `none`、`password`、`apiKey` 与直接粘贴 **`token`** 四种模式：

```json
{
  "auth": {
    "method": "token",
    "sessionPath": "session"
  },
  "management": {
    "title": "账号后台",
    "webUrl": "https://library.example/account/",
    "accountPath": "account",
    "webSession": "independent"
  }
}
```

- **路径规范**：`loginPath`、`sessionPath`、`accountPath` 均为相对 `apiBaseUrl` 的路径，须匹配 `^[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*$`（≤ 256 字符）。
- **直接 Token 模式（`method: "token"`）**：禁止声明 `loginPath`；用户粘贴原始 Token（1–8,192 可见非空格 ASCII 字节，不带 `Bearer ` 前缀）后，客户端请求 `GET <apiBaseUrl><sessionPath>` 验证。返回 `200`（`{"subjectId":"...","expiresAt":"<ISO8601|null>","scopes":[...]}`，若 `expiresAt` 已过期则拒绝）或 `204` 后原子写入 Keychain。
- **独立账号后台（`management`）**：
  - `accountPath` 用于拉取原生账号概况卡片（展示 `displayName`、`membership`、`quota`）。
  - 点击「账号后台」时，在**非持久化临时 `WKWebView`**（`WKWebsiteDataStore.nonPersistent()`）中打开 `webUrl`，严格锁定在同一源，**不注入 API Token，不提供 JS 桥接**；关闭页面即释放临时网页会话，不影响 API 登录态。
- 完整字段与响应格式见 [OpenAPI v2 完整规范](openapi-next.md)。

## 4. 安全与凭据隔离对比

| 安全维度 | Legado 交互登录 / 网页登录 | OpenAPI v1 `omnireadLogin` | OpenAPI v2 `auth` + `management` |
| --- | --- | --- | --- |
| TLS 证书策略 | 普通源允许 HTTP/HTTPS 及自签证书 | **强制校验可信 HTTPS**（无回环例外） | 生产**强制可信 HTTPS**；本地开发允许 `localhost` / `127.0.0.1` / `::1` HTTP |
| 凭据发送范围 | `loginHeader` 仅发送到同可注册域名；媒体资源剥离 `Cookie`/`Authorization` | 仅同源 HTTPS API，不跟随重定向，不转发给 CDN 或脚本 | 仅同源 API，不跟随重定向，不注入 `management` 网页或 CDN |
| 本地持久化 | Keychain（`loginInfo` / `loginHeader` / `sourceVariable` / Cookie） | Keychain + 定义指纹绑定 | Keychain + 配置指纹与会话代次绑定 |
| 书源导出安全 | 无损导出书源结构，**自动剥离全部凭据与源变量** | 不导出任何令牌与密码 | 不导出任何令牌与密码 |
| 会话校验方式 | `loginCheckJs`（逐请求）+ `loginUrl` JS | `GET sessionUrl` + 401 自动失效 | `GET sessionPath` + 401 按会话代次精准失效 |
