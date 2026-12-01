# 自定义书源引擎全参考

云书阁内置完整的 **自定义书源引擎**，覆盖规则解析、全链路 `AnalyzeUrl` 请求选项、JavaScriptCore 脚本运行时（含 `CryptoJS`、`Packages.*`、加解密、压缩包与 `QueryTTF` 字体反爬）、交互式登录与动态发现筛选控件以及资源安全沙箱。本页记录引擎实际支持的全量能力与明确边界，供书源作者与 AI 写源时直接查阅。

> 如果你希望使用无脚本的固定 JSON 路由实现多媒介聚合、账号后台与跨媒介评论，请查看 [OpenAPI v2 完整规范](openapi-next.md)。

## 1. 书源顶层字段

引擎在解析自定义书源 JSON 时提供宽松容错：布尔字段接受 `true`/`false`/`"true"`/`"false"`/`1`/`0`；整数字段接受数字或数字字符串；规则对象（`ruleSearch`、`ruleExplore`、`ruleBookInfo`、`ruleToc`、`ruleContent`、`ruleReview`）既可为 JSON 对象，也可为 JSON 编码的字符串。

**无损导出**：除下列已建模字段外，所有未建模的顶层键与规则对象键都会原样保留并在导出时还原，便于在编辑器与 App 间往返迭代。

| 字段 | 类型 / 默认 | 运行时语义 |
| --- | --- | --- |
| `bookSourceName` | `string`（必填） | 书源显示名称；暴露为 `source.bookSourceName`、`source.getTag()`、`java.getTag()` |
| `bookSourceUrl` | `string`（必填） | 去重身份（`source.key`）与相对 URL 基准；导入时会自动剥离尾部误附的 `,{...}` / `##...` |
| `bookSourceType` | `integer`（默认 `0`） | `0` 小说、`1` 有声书、`2` 漫画、`3` 文件/直链下载（须提供 `ruleBookInfo.downloadUrls`）、`4` 短剧/视频 |
| `bookSourceGroup` | `string` | 书源分组标签 |
| `bookSourceComment` | `string` | 人类可读备注（不执行，内部链接**不会**被当作登录验证地址） |
| `bookSourceVersion` | `string` | 作者维护的版本字符串 |
| `variableComment` | `string` | 非空时在书源设置中渲染「源变量」安全输入卡片，绑定到 `source.getVariable()` / `setVariable()` |
| `bookUrlPattern` | `string` | 全匹配正则；当搜索响应的最终 `baseUrl` 命中该正则时，跳过 `bookList` 直接按单本详情解析 |
| `customOrder` | `integer`（默认 `0`） | 自定义排序权重 |
| `enabled` | `boolean`（默认 `true`） | 首次导入时的启用状态；重复导入同一源时保留用户开关 |
| `enabledExplore` | `boolean`（默认 `true`） | 是否启用发现页 |
| `enabledCookieJar` | `boolean`（默认 `false` / 规则引擎 `true`） | 启用 Cookie 容器与 Keychain 持久化（检测到 `cookie.*` / `getCookie` / `loginUrl` 时也会自动开启；与 `omnireadLogin` 互斥） |
| `concurrentRate` | `string` | 限流控制：`<毫秒>` 或 `<次数>/<毫秒>`（如 `"500"`、`"3/1000"`）；范围 `次数` 1–10,000、`间隔` 1–86,400,000 ms |
| `header` | `string` | JSON 对象字符串，或返回 JSON 对象字符串的 `@js:` / `<js>...</js>` 脚本；每次请求求值，缺省时补充默认桌面 Chrome `User-Agent` |
| `jsLib` | `string` | 内联 JavaScript，或映射绝对 `http(s)` 脚本 URL 的 JSON 对象字符串（自动下载并按 `jsLib_<md5(url)>` 缓存，可通过 `source.refreshJSLib()` 刷新）；上限 **2 MiB** |
| `loginUrl` | `string` | 绝对 `http(s)` 网页登录地址，或定义 `function login() { ... }` 及按钮辅助函数的 JS 脚本；详见 [登录与会话接入](authentication.md) |
| `loginUi` | `string` | `RowUi` 控件 JSON 数组字符串，或返回该数组的 `@js:` / `<js>` 脚本；支持 `text`/`password`/`button`/`toggle`/`select`/`label` 与 `FlexChildStyle` |
| `loginCheckJs` | `string` | 每次书源网络请求后执行（`result` 为 `StrResponse`，传输失败时为合成 500 响应）；返回新的 `StrResponse` 可替换原响应 |
| `coverDecodeJs` | `string` | 封面二进制解密脚本（`result` 为有符号 `byte[]`，`src` 为图片 URL，`book` 为当前书籍）；须返回非空字节数组且 ≤ **40 MiB** |
| `exploreUrl` | `string` | 静态 `标题::URL`（按 `\n` 或 `&&` 分隔）、`ExploreKind` JSON 数组字符串，或返回二者的脚本；支持动态交互筛选控件 |
| `exploreScreen` | `string` | 扩展筛选元数据，无损保留并暴露于 `source.exploreScreen` |
| `searchUrl` | `string` | 搜索请求模板，支持 `{{key}}`、`{{page}}`、`<p1,p2>`、`@js:`/`<js>` 与 `,{options}` |
| `lastUpdateTime` / `respondTime` / `weight` | `integer` | 书源元数据（`respondTime` 默认 `180000`），暴露于 `source.*` |
| `eventListener` | `boolean`（默认 `false`） | 开启阅读事件回调（触发 `ruleContent.callBackJs`） |
| `customButton` | `boolean`（默认 `false`） | 保留标志，暴露于 `source.customButton` |
| `charset` | `string` | 响应字符集提示（如 `utf-8`、`gbk`、`gb18030`、`big5`） |
| `ruleReview` | `object` 或 JSON `string` | 标准 `ruleReview` 评论规则（段评/章评）；详见 [评论与段评兼容](comments.md) |
| `omnireadLogin` / `omnireadMediaType` | `object` / `string` | 云书阁 v1 扩展声明；分别见 [登录与会话接入](authentication.md) 与 [多媒介内容格式](media.md) |

## 2. 规则对象字段

所有规则值均为字符串。以下各阶段均完整支持选择器、组合器、变量、内联模板与脚本链。

### `ruleSearch` 与 `ruleExplore`

- `ruleSearch` 字段：`checkKeyWord`、`bookList`（前缀 `-` 逆序，前缀 `+` 自动剥离）、`name`、`author`、`intro`、`kind`、`lastChapter`、`updateTime`、`bookUrl`、`coverUrl`、`wordCount`。
- `ruleExplore` 字段：除 `checkKeyWord` 外与 `ruleSearch` 完全一致；当 `ruleExplore.bookList` 为空时自动回退使用 `ruleSearch`。
- **JSON 列表自动补全**：当列表节点为 JSON 对象且对应规则未产出值时，引擎会自动从常见字段（如 `tags`、`abstract`、`lastChapter`、`latest_chapter_title`、`chapterCount`）补全，且不会覆盖已有规则结果。

### `ruleBookInfo`

| 字段 | 说明 |
| --- | --- |
| `init` | 可选预处理规则，先通过 `getElement` 收缩后续详情规则的根节点 |
| `name` / `author` / `kind` / `wordCount` / `lastChapter` / `updateTime` / `coverUrl` | 书籍元数据；`canReName` 非空时允许覆盖已入库书籍的书名与作者 |
| `intro` | 书籍简介；支持保留 `<usehtml>`、`<md>`、`<useweb>` 标记 |
| `tocUrl` | 目录地址；省略或与 `bookUrl` 相同时直接复用详情页响应作为 `tocHtml` |
| `downloadUrls` | 整书直链下载地址（兼容别名 `downloadUrl`）；当 `bookSourceType == 3` 时**必填**，且自动跳过 `tocUrl` 阶段 |

### `ruleToc`

| 字段 | 说明 |
| --- | --- |
| `preUpdateJs` | 拉取目录前执行的脚本（上下文带 `preUpdateJs = true`），可调用 `java.reGetBook()` 与 `java.refreshTocUrl()` |
| `chapterList` | 目录列表规则（前缀 `-` 可将倒序目录反转为正序） |
| `chapterName` / `chapterUrl` | 单章标题与链接 |
| `formatJs` | 逐章在共享作用域中执行格式化（内置持久化计数器 `gInt = 0`，注入 `index`（从 1 开始）、`chapter`、`title`） |
| `isVolume` | 布尔/真值规则；命中后生成不可点击的卷分隔标题（自动排除在阅读、编号和下载之外） |
| `isVip` / `isPay` | VIP 与付费章节状态标记 |
| `updateTime` | 章节更新时间/附加信息（自动拆分为 `wordCount` 与 `tag`） |
| `nextTocUrl` | 目录分页规则：返回单个 URL 时顺序翻页最多 **100** 页（带已访问去重）；返回多行/数组 URL 时按并发度 **8** 并行拉取 |

### `ruleContent`

| 字段 | 说明 |
| --- | --- |
| `content` | 正文或媒体资源提取规则（小说文本/HTML、漫画图片列表、有声书/短剧播放资源） |
| `subContent` | 附加内容规则：小说模式追加到正文；有声/视频模式若为绝对 URL 则拉取并写入 `chapter.variables["lyric"]` / `["danmaku"]` |
| `title` | 章节重命名标题（同时支持从标题尾部提取内嵌图片 URL 到 `chapter.imgUrl`） |
| `nextContentUrl` | 同章分页规则：单个 URL 顺序翻页最多 **64** 页（遇到等于 `nextChapterUrl` 时自动停止，防止串章）；多个 URL 并行拉取 |
| `webJs` | 在离屏 `WKWebView` 中执行的页面脚本（可被 URL 选项中的 `webJs` 覆盖） |
| `sourceRegex` | 配合 `webView` 嗅探匹配到的资源请求 URL（如音频/视频真实直链） |
| `replaceRegex` | 在最终拼接完成的正文上执行的净化规则（等价于 `analyzeRule.getString(replaceRegex, content: content)`） |
| `imageStyle` | 图片样式元信息，脚本可通过 `book.getImageStyle()` 读取并无损导出 |
| `imageDecode` | 漫画图片或小说插图的二进制解密脚本（输入 `result` 字节数组、`src`、`book`，上限 **40 MiB**） |
| `payAction` | 章节购买动作（URL 或 JS），仅在用户手动确认「购买本章」后执行，绝不静默扣费 |
| `callBackJs` | 阅读事件回调脚本，需在顶层开启 `eventListener: true` |

## 3. 规则语法全集

每条规则会先按 `<js>...</js>`、`@js:...` 和 `@webjs:...` 拆分为顺序执行的段落，上一段输出自动作为下一段的 `result` 输入。

### 3.1 段落模式判定顺序

| 写法 / 前缀 | 模式 | 说明 |
| --- | --- | --- |
| 列表规则以 `:` 开头 | **AllInOne 正则模式** | 支持多个正则用 `&&` 串联（前一次匹配拼接后作为下一次输入）；字段规则通过 `$1`..`$99` 读取捕获组 |
| `@js:...` 或 `<js>...</js>` | **JavaScript 模式** | 在 JavaScriptCore 中求值 |
| `@webjs:...`（正文长度 ≥ 5） | **WebView JS 模式** | 将当前 HTML 载入离屏 `WKWebView` 并注入 `window.result` 执行脚本；`getStringList` 自动解析返回的 JSON 字符串数组 |
| `@CSS:...`（不区分大小写） | **标准 CSS 模式** | 标准 CSS 选择器 + 尾部 `@提取器`（如 `@CSS:div.item > a@href`） |
| `@@...` | **显式 JSoup Default 模式** | 剥离 `@@` 后强制使用 JSoup Default 语法（适合内容为 JSON 或规则以 `/` 开头时） |
| `@XPath:...` 或以 `/` 开头 | **XPath 模式** | 由 `libxml2` 执行，并内置 JsoupXpath 扩展 |
| `@Json:...`、`$.`、`$[`，或内容自动识别为 JSON | **JSONPath 模式** | 完整 Jayway JSONPath 语义 |
| 其他情况 | **JSoup Default 模式** | 经典链式选择器 |

### 3.2 JSoup Default 与 CSS 语法

使用 `@` 连接各级选择段落，末尾接提取器：

- **节点选择器**：`class.<类名>`（支持空格分隔的多类名）、`tag.<标签名>`、`id.<ID>`、`text.<自身文本>`、`children`，或直接写标准 CSS 选择器。
- **索引与切片**：
  - 点号/感叹号：`tag.div.0`、`tag.div.-1`、`tag.div.0:2:-1`（选取）、`tag.div!0:3`（排除）。
  - 方括号切片：`tag.div[0, 2:5, -1:0]`（闭区间 `start:end:step`，`[-1:0]` 表示倒序）、`tag.div[!0, -1]`（排除）。
- **尾部提取器**：`text`、`textNodes`（各文本节点去空白后按换行拼接）、`ownText`、`html`（移除 `<script>`/`<style>` 后返回 `outerHtml`）、`all`（原始 `outerHtml`），或任意 HTML 属性名（如 `href`、`src`、`data-src`）。

```json
{
  "bookList": "@CSS:ul.book-list > li",
  "name": "tag.h3.0@text",
  "bookUrl": "tag.a.0@href",
  "coverUrl": "tag.img.0@data-src||tag.img.0@src"
}
```

### 3.3 XPath 语法（含 JsoupXpath 扩展）

基于 `libxml2`（自动识别 `<?xml` 切换 XML 模式，HTML 启用容错解析并自动包裹 `<td>`/`<tr>`/`<tbody>` 片段，正确锚定片段相对路径），额外支持常用 JsoupXpath 扩展：

- **节点函数**：`/allText()`、`/tidyText()`（保留块级标签与 `<br>` 换行）、`/outerHtml()`、`/html()`、`/num()`（提取首个 `\d+(\.\d+)?`）、`/node()`。
- **尾部索引**：支持在节点函数后接索引，例如 `//div/allText()[1]`、`[last()]`、`[-1]`。
- **属性简写运算符**：`^=`（前缀匹配）、`*=`（包含）、`$=`（后缀匹配）。
- **正则谓词**：可在路径任意位置使用 `~=` 与 `!~=`，如 `//a[@href ~= '/book/\d+']`、`//p[text() !~= '^广告']`、`[allText() ~= '...']`、`[. ~= '...']`。

### 3.4 完整 Jayway JSONPath

新建 API 书源优先采用 JSONPath。省略 `$`/`@` 前缀的裸路径会自动视作 `$.<path>`；字符串规则内支持 `{$.a.b}` 嵌入式求值。

- **路径与投影**：`$..prop` 递归扫描、`[*]` 通配、`[0,2]` 联合下标、`[start:end]` 切片（支持负索引）、`['a','b']` 多属性投影。
- **过滤表达式 `[?(...)]`**：支持 `&&`、`||`、`!`、括号分组，以及完整运算符：`==`、`===`、`!=`、`!==`、`<`、`<=`、`>`、`>=`、`=~ /regex/flags`、`in`、`nin`、`subsetof`、`anyof`、`noneof`、`contains`、`size`、`empty`。
- **尾部聚合函数**：`length()`、`size()`、`min()`、`max()`、`avg()`、`sum()`、`stddev()`、`keys()`、`first()`、`last()`、`index(n)`、`concat(...)`、`append(...)`。

> 提示：规则提取到 JSON 对象数组（如带 `headers` 的漫画页对象）时，如需保留结构给下游解析，请显式写 `@js:JSON.stringify(result.pages)`。

### 3.5 组合器、变量、内联模板与正则后处理

| 语法 | 行为 |
| --- | --- |
| `a\|\|b` | 短路或：返回第一条非空分支结果 |
| `a&&b` | 并列拼接：字符串结果按 `\n` 拼接，列表结果扁平合并 |
| `a%%b` | 交错合并：按 `results[0][i], results[1][i], ...` 交替穿插 |
| `-规则` | 在 `bookList` / `chapterList` 开头表示结果逆序 |
| `@put:{"var":"规则"}` | 求值 `规则` 并按作用域（chapter → book → source）存入变量（不区分大小写） |
| `@get:{var}` | 依次从局部绑定 → `bookName`/`title` → chapter → book → source 读取变量 |
| `{{...}}` | 内联模板：以 `@`、`$.`、`$[` 或 `//` 开头时按子规则 `getString` 求值，否则按 JS 求值（整数自动去掉 `.0`） |
| `规则##正则` | 删除全部匹配内容 |
| `规则##正则##替换` | 替换全部匹配（支持 `$1..$n` 与命名捕获组 `${name}`） |
| `规则##正则##替换###` | 仅返回首个匹配经替换后的结果（无匹配时返回空字符串 `""`） |

## 4. `AnalyzeUrl` 请求模板与选项 JSON

URL 请求引擎（`AnalyzeUrl`）统一作用于**搜索、发现、详情、目录、`nextTocUrl`、正文、`nextContentUrl`、`java.ajax`、`java.connect`、`ruleReview` 以及图片/下载请求**，不再局限于搜索页。

### 4.1 模板求值顺序

1. **`@js:` / `<js>...</js>`**：执行脚本块；模板中 `@result` 会将当前脚本结果代回外层文本。
2. **`{{js}}` 内联表达式**：注入 `baseUrl`、`page`、`key`（原始关键词）、`book`、`chapter`、`result`、`infoMap`（评论阶段另含 `paraIndex`、`paraData`、`reviewId`）。在 URL 模板中直接书写 `{{key}}` 会按 `charset` 自动 URL 编码，请勿重复编码。
3. **`<p1,p2,p3>` 页码选择器**：按 1 起始的 `page` 选取第 `page - 1` 项（超过长度时锁定最后一项）。例如 `/list<,_{{page}}>.html` 在第 1 页得到 `/list.html`，第 2 页得到 `/list_2.html`。
4. **`,{options}` 选项 JSON**：按正则 `\s*,\s*(?=\{)` 拆分末尾的请求配置对象。

### 4.2 全部支持的 URL 选项键

```json
{
  "searchUrl": "/api/search,{\"method\":\"POST\",\"headers\":{\"Content-Type\":\"application/json\"},\"body\":\"{\\\"q\\\":\\\"{{key}}\\\",\\\"page\\\":{{page}}}\",\"retry\":2,\"timeout\":15000}"
}
```

| 选项键 | 类型 | 说明 |
| --- | --- | --- |
| `method` | `string` | `"GET"`（默认）、`"POST"`、`"HEAD"` |
| `headers` | `object` 或 JSON `string` | 请求头，合并覆盖书源顶层 `header` |
| `body` | `string` 或 `object` | 请求体（对象自动 JSON 序列化）。`POST` 未显式指定 `Content-Type` 时：非 JSON/XML 默认表单编码，JSON 自动设 `application/json; charset=UTF-8`。当 `Content-Type` 含 `multipart/form-data` 且 `body` 为 JSON 对象时支持多部分表单（条目可用 `{fileName, file, contentType}`） |
| `charset` | `string` | 查询与表单参数编码字符集（如 `"gbk"`、`"utf-8"`、`"escape"` 使用 JS `escape()`），并作为响应解码回退字符集（响应头 `Content-Type` 优先） |
| `type` | `string` | 二进制负载标记（如 `"zip"`、`"png"`）：`getStrResponse` 返回原始字节的十六进制字符串，同时用作 `java.downloadFile` 的文件扩展名 |
| `retry` | `integer` | 遇到非 2xx 状态码或传输异常时的重试次数 |
| `webView` | `boolean` / 非 `"false"` 字符串 | 启用离屏 `WKWebView` 渲染（`POST` 会先发 HTTP POST 再将响应 HTML 载入 `WKWebView`） |
| `webJs` | `string` | 页面加载完成后在 `WKWebView` 中执行的脚本（覆盖 `ruleContent.webJs`） |
| `bodyJs` | `string` | 返回 `StrResponse` 前对响应体做二次变换的脚本（`result` 为已解码文本） |
| `webViewDelayTime` | `integer` | `WKWebView` 触发 `didFinish` 后延迟执行 `webJs` / 提取 HTML 的毫秒数 |
| `timeout` | `integer` | 请求超时毫秒数（最低 1,000 ms；WebView 最低 5,000 ms、默认 60,000 ms） |
| `followRedirects` | `boolean` / `"true"` / `"false"` | 是否跟随 HTTP 重定向（作用于同步传输调用） |
| `js` | `string` | 选项解析后动态修改 URL 的脚本（`result` 为当前 URL；返回非空字符串或直接赋值 `java.url = ...` 生效） |
| `origin` / `serverID` | `string` | 透传并暴露于 `AnalyzeUrl` 实例 |

此外，引擎原生支持 `data:;base64,...` 虚拟 URL，在本地直接解码而不发起网络请求（`getStrResponse` 返回十六进制字符串，`getByteArray` 返回原始字节）。

## 5. JavaScript 运行时与桥接 API 全集

脚本运行在 **JavaScriptCore** 沙箱中，通过有界虚拟机池调度（交互池 8 个 VM、批量下载池 16 个 VM）。

- **CryptoJS 自动按需加载**：只要 `jsLib`、`formatJs` 或当前规则脚本中出现 `CryptoJS`，运行时即自动注入内置 `cryptojs.min.js`，无需额外引入。
- **Rhino 风格动态作用域**：`jsLib` 在每次操作初始化时于全局作用域执行一次；规则求值时将 `result`、`baseUrl`、`src`、`book`、`chapter`、`title`、`nextChapterUrl`、`fromBookInfo`、`key`、`page`、`infoMap`、`paraIndex`、`paraData`、`reviewId`、`isLongClick` 同时绑定到 `with` 与临时全局作用域，确保 `jsLib` 辅助函数能读取调用方上下文。
- **Java 容器与字符串兼容**：桥接进 JS 的数组和普通对象附带不可枚举的 `toString()`（返回 `JSON.stringify(this)`）；`loginInfoMap`、`loginHeaderMap`、`headerMap`、`searchParams` 与 `loginUi` 的 `result` 附带 Java `Map` 方法（`.get` / `.put` / `.putAll` / `.containsKey` / `.remove` / `.keySet` / `.values` / `.size` / `.isEmpty`）；`String.prototype` 补齐了 `.getBytes(charset?)`、`.equals`、`.equalsIgnoreCase`、`.isEmpty`、`.isBlank`、`.contains`、`.toCharArray`、`.matches`、`.replaceFirst`；`console.log` 映射到 `java.log`。

### 5.1 `java.*` 方法清单

#### 规则与上下文

- `java.getString(rule, unescape?)` / `java.getString(rule, content?, isUrl?)`
- `java.getStringList(rule, content?, isUrl?)` / `java.getStringList(rule, isUrl)`
- `java.getElement(rule)` → Jsoup `Element`（或解析对象）；`java.getElements(rule)` → Jsoup `Elements`
- `java.setContent(content, baseUrl?)`（可链式调用）；`java.setBaseUrl(baseUrl)`（可链式调用）；`java.setRedirectUrl(url)`
- `java.put(key, value)` / `java.get(key)`（单参数读变量；2 个及以上参数分发至 Jsoup HTTP GET）
- `java.reGetBook()` / `java.refreshTocUrl()`（用于 `ruleToc.preUpdateJs`）
- `java.getSource()` / `java.getTag()` / `java.getBook()` / `java.getChapter()`
- `java.url`（在 `AnalyzeUrl` 中可读写）、`java.headerMap`（实时可变 Java Map）、`java.getHeaderMap()`

#### 网络请求、WebView 与验证码

- `java.ajax(urlOrArray, callTimeoutMs?)` → 响应文本（非取消类传输错误返回错误描述字符串）
- `java.ajaxAll(urlsArray, skipRateLimit?)` → `[StrResponse]`（单次最多 64 个 URL 并发请求）
- `java.ajaxTestAll(urlsArray, timeoutMs?, skipRateLimit?)` → `[StrResponse]`（含 `callTime` 测速状态码 `-1`..`-7`）
- `java.connect(url, headersMapOrJson?, callTimeoutMs?)` → `StrResponse`
- `java.get(url, headersMapOrJson, timeoutMs?)` / `java.head(url, headersMapOrJson?, timeoutMs?)` / `java.post(url, body, headersMapOrJson?, timeoutMs?)` → `JsoupResponse`（不自动跟随重定向）
- `java.initUrl()` / `java.getStrResponse(jsStr?, sourceRegex?)` / `java.getResponse(jsStr?, sourceRegex?)` / `java.getByteArray()` / `java.getUserAgent()` / `java.isPost()`（仅限 `AnalyzeUrl` 与 `loginCheckJs` 上下文）
- `java.getCookie(url, key?)`
- `java.webView(html?, url?, js?, cacheFirst?)` → `String`
- `java.webViewGetSource(html?, url?, js?, sourceRegex, cacheFirst?, delayMs?)` → 嗅探到的资源 URL
- `java.webViewGetOverrideUrl(html?, url?, js?, overrideUrlRegex, cacheFirst?, delayMs?)` → 拦截到的导航 URL
- `java.startBrowserAwait(url, title?, refetchAfterSuccess?, html?)` → `StrResponse`（在登录/发现控件上下文中弹出交互式浏览器表单；其他阶段使用离屏 `WKWebView`）
- `java.toURL(url, base?)` → `JsURL`（`host`、`origin`、`pathname`、`searchParams`、`href`、`protocol`、`toString()`）
- `java.getWebViewUA()` → Android WebView UA 字符串
- `java.getVerificationCode(imageUrl)` → 弹出原生验证码输入窗并返回用户输入（后台线程调用，最长等待 **180 秒**，自动顺延任务超时）

#### 沙箱文件与压缩包（ZIP / RAR / 7z）

所有文件路径均严格限制在独立脚本文件沙箱目录内（解析符号链接并阻止路径穿越与 Zip-Slip，单包解压上限 **64 MiB / 10,000 条目**）：

- `java.importScript(urlOrPath)` / `java.cacheFile(url, saveTimeSec?)`
- `java.downloadFile(url)` 或 `java.downloadFile(hexData, urlWithOptionalType)` → 沙箱相对路径
- `java.readTxtFile(path, charset?)` / `java.readFile(path)` → `byte[]`
- `java.deleteFile(path)` / `java.getFile(path)` → `JavaFile`（`getPath`、`getAbsolutePath`、`getName`、`exists`、`length`、`isFile`、`isDirectory`）
- `java.getZipStringContent(urlOrHexOrBytes, entryPath, charset?)` / `java.getZipByteArrayContent(...)`
- `java.getRarStringContent(...)` / `java.getRarByteArrayContent(...)`
- `java.get7zStringContent(...)` / `java.get7zByteArrayContent(...)`
- `java.unzipFile(path)` / `java.unrarFile(path)` / `java.un7zFile(path)` / `java.unArchiveFile(path)` → `ArchiveTemp/<md5_16>`
- `java.getTxtInFolder(path)` → 合并目录内全部常规文本文件并清理目录

#### 编码、哈希、对称/非对称加解密与签名

- **编码与字符集**：`base64Encode(str, flags?)`、`base64Decode(str, charset?)`、`base64DecodeToByteArray(str)`、`strToBytes(str, charset?)`、`bytesToStr(bytes, charset?)`、`hexDecodeToByteArray(hex)`、`hexDecodeToString(hex)`、`hexEncodeToString(str)`、`encodeURI(str, charset?)`。
- **摘要与 HMAC**（支持 MD5、SHA-1、SHA-224、SHA-256、SHA-384、SHA-512）：`md5Encode(s)`、`md5Encode16(s)`、`digestHex(s, alg)`、`digestBase64Str(s, alg)`、`HMacHex(data, alg, key)`、`HMacBase64(data, alg, key)`。
- **对称加密**：支持 `AES`、`DES`、`DESede`/`3DES`；模式 `ECB`、`CBC`、`CFB`、`CFB8`、`OFB`、`CTR`、`GCM`（仅 AES）；填充 `PKCS5Padding`、`PKCS7Padding`、`NoPadding`、`ZeroPadding`、`ISO10126Padding`。
  - 推荐使用工厂：`java.createSymmetricCrypto(transformation, key?, iv?)` → 提供 `.decrypt(data, charset?)`、`.decryptStr(data, charset?)`、`.encrypt(data, charset?)`、`.encryptBase64(data, charset?)`、`.encryptHex(data, charset?)`、`.setIv(iv)`、`.setMode(m)`、`.setPadding(p)`。
  - 兼容旧函数：`aesDecodeToString`、`aesBase64DecodeToString`、`aesDecodeToByteArray`、`aesBase64DecodeToByteArray`、`aesEncodeToByteArray`、`aesEncodeToString`（注意：因历史接口语义，该方法实际执行的是**解密**而非加密！）、`aesEncodeToBase64String`、`aesEncodeToBase64ByteArray`、`aesDecodeArgsBase64Str`、`aesEncodeArgsBase64Str`、`desDecodeToString`、`desBase64DecodeToString`、`desEncodeToString`、`desEncodeToBase64String`、`tripleDESDecodeStr`、`tripleDESEncodeBase64Str`、`tripleDESDecodeArgsBase64Str`、`tripleDESEncodeArgsBase64Str`。
- **非对称加解密与数字签名**：支持 `RSA`（PKCS1 / OAEP-SHA1 / OAEP-SHA256 / NoPadding）及签名算法 `{NONE|MD5|SHA1|SHA224|SHA256|SHA384|SHA512}withRSA`、`{SHA1|SHA256|SHA384|SHA512}withECDSA`（P-256 / P-384 / P-521），密钥接受 X.509 SPKI、PKCS#8、PKCS#1、SEC1、PEM、Base64、Hex 与 `byte[]`。
  - `java.createAsymmetricCrypto(transformation)` → `.setPublicKey(k)`、`.setPrivateKey(k)`、`.encrypt(data, usePub?)`、`.encryptHex(...)`、`.encryptBase64(...)`、`.decrypt(data, usePub?)`、`.decryptStr(...)`。
  - `java.createSign(algorithm)` → `.setPublicKey(k)`、`.setPrivateKey(k)`、`.sign(data)`、`.signHex(data)`、`.signBase64(data)`、`.verify(data, sig)`。
- **文本、时间与标识**：`htmlFormat(html, redirectUrl?)`、`t2s(s)`、`s2t(s)`、`toNumChapter(s)`、`timeFormat(ms)`、`timeFormatUTC(ms, pattern, offsetMsOrHours)`、`randomUUID()`、`deviceID()`、`androidId()`、`tick()`。

#### 字体反爬（`QueryTTF`）

- `java.queryTTF(urlOrBase64OrBytes, useCache?)` / `java.queryBase64TTF(...)` → `QueryTTF` 对象（单字体上限 **32 MiB**，内置 16 项 LRU 缓存）
- `java.replaceFont(text, errorQueryTTF, correctQueryTTF, filter?)` → 还原后的正文
- `QueryTTF` 方法与属性：`getGlyfIdByUnicode(cp)`、`getGlyfByUnicode(cp)`、`getGlyfById(id)`、`getUnicodeByGlyf(glyf)`、`isBlankUnicode(cp)`，以及兼容 Java `HashMap` 迭代顺序的 `unicodeToGlyphId`、`unicodeToGlyph`、`glyphToUnicode`。

#### 界面、登录、评论与并发原语

- **通用可用**：`java.log(v)`、`java.logType(v)`、`java.toast(s)`、`java.longToast(s)`、`java.copyText(s)`、`java.refreshExplore()`、`java.lock(key, fn)`、`java.singleFlight(key, fn)`。
- **登录表单 / 发现控件上下文**：`java.upLoginData(mapOrNull)`、`java.reLoginView()`、`java.refreshExplore()`、`java.toast(s)`、`java.longToast(s)`、`java.openUrl(url)`、`java.startBrowser(url)`、`java.showBrowser(url)`、`java.startBrowserAwait(url, title?, refetch?, html?)`、`java.copyText(s)`。
- **评论点击上下文**：`java.showBrowser(url, html?, preloadJs?, config?)`、`java.showReadingBrowser(...)`、`java.showCmt(...)`、`java.showComment(...)`、`java.showFanqieComment(...)`、`java.startBrowser(url)`、`java.openUrl(url)`。

### 5.2 `source.*`、`book.*`、`chapter.*`、`infoMap.*`、`cookie.*` 与 `cache.*`

- **`source`（别名 `sourceApi`）**：
  - 属性：所有顶层字段均可直接读取，`source.variable` 支持读写。
  - 方法：`getKey()`、`getTag()`、`getVariable()`、`setVariable(s)` / `putVariable(s)`（Keychain 持久化，上限 128 KiB）、`put(k, v)`、`get(k)`、`getLoginInfo()`、`getLoginInfoMap()`、`putLoginInfo(json)`、`removeLoginInfo()`、`getLoginHeader()`、`getLoginHeaderMap()`、`putLoginHeader(json)`（同步 Cookie 至 Cookie Jar 与 Keychain）、`removeLoginHeader()`、`getHeaderMap(hasLoginHeader?)`、`getDisplayVariableComment()`、`putConcurrent(rate)`、`login()`、`refreshExplore()`、`refreshJSLib()`、`getSearchRule()`、`getExploreRule()`、`getBookInfoRule()`、`getTocRule()`、`getContentRule()`。
  - **继承回退**：所有 `java.*` 扩展方法均可直接在 `source.*` 上调用（如 `source.ajax(...)`、`source.md5Encode(...)`）。
- **`book`**：
  - 可读写属性：`name`、`author`、`kind`、`intro`、`coverUrl`、`bookUrl`、`tocUrl`、`origin`、`originName`、`latestChapterTitle`、`wordCount`、`type`、`durChapterIndex`、`durChapterTitle`、`totalChapterNum`、`variable`、`infoHtml`、`tocHtml`。
  - 方法：`getVariable(k?)`、`putVariable(k, v)`、`getVariableMap()`、`getCustomVariable()`、`putCustomVariable(v)`、`putBigVariable(k, v)`、`getBigVariable(k)`、`getKindList()`、`getDisplayCover()`、`getDisplayIntro()`、`getRealAuthor()`、`save()`、`isOnLineTxt()`、`getImageStyle()`。
- **`chapter`**：
  - 可读写属性：`title`、`url`、`baseUrl`、`bookUrl`、`index`、`isVolume`、`isVip`、`isPay`、`tag`、`wordCount`、`imgUrl`、`resourceUrl`、`variable`。
  - 方法：`getVariable(k?)`、`putVariable(k, v)`、`getVariableMap()`、`putBigVariable(k, v)`、`getBigVariable(k)`、`getAbsoluteURL()`、`update()`、`putLyric(s)`、`putDanmaku(s)`、`putImgUrl(s)`、`getFileName()`、`getDisplayTitle()`、`getFontName()`。
- **`infoMap`（动态发现筛选持久化状态，存储在 `cache` 键 `infoMap_<sourceKey>`）**：
  - 方法：`get(k?)`、`put(k, v)`、`remove(k)`、`set(map)`、`save(saveTime?)`、`saveNow()`、`containsKey(k)`、`keySet()`、`size()`、`isEmpty()`，并支持直接属性读写/删除（如 `infoMap.sort = 'hot'`）。
- **`cookie`**：
  - `getCookie(url)`、`getCookieNoSession(url)`、`getKey(url, name)`、`setCookie(url, str)`（覆盖）、`replaceCookie(url, str)`（合并）、`setWebCookie(url, str)`（同步至 `WKWebsiteDataStore`）、`removeCookie(url)`、`clear()`、`cookieToMap(str)`、`mapToCookie(map)`。
- **`cache`**：
  - `put(k, v, saveTime?)`、`putFile(...)`、`putLru(...)`（支持字符串、JSON 对象、`byte[]`、`QueryTTF`）、`get(k, onlyDisk?)`、`getFile(...)`、`getLru(...)`、`getInt(k)`、`getLong(k)`、`getDouble(k)`、`getFloat(k)`、`getByteArray(k)`、`getQueryTTF(k)`、`delete(k)`、`putMemory(k, v)`、`getFromMemory(k)`、`deleteMemory(k)`。磁盘缓存保存在独立的脚本持久化缓存中（上限 **4,096 条目**，单值上限 **2 MiB**）。

### 5.3 响应与 DOM 桥接对象

- **`StrResponse`**：`url()`、`body()`、`code()`、`message()`、`headers()`（含 `.get` / `.values` / `.names` / `.toMultimap` / `.size`）、`header(n)`、`isSuccessful()`、`raw()`（含 `.code` / `.message` / `.headers` / `.header` / `.isSuccessful` / `.request` / `.priorResponse` / `.networkResponse`）、`callTime()`、`putCallTime(t)`、`errorBody()`（含 `.string()`）、`toString()`。
- **`JsoupResponse`**：`body()`、`statusCode()`、`statusMessage()`、`url()`、`header(n)`、`hasHeader(n)`、`headers()`、`cookies()`、`cookie(n)`、`contentType()`、`charset()`、`method()`、`bodyAsBytes()`、`parse()`（返回 Jsoup `Document`）、`toString()`。
- **Jsoup `Element`（56 个方法）与 `Elements`**：覆盖 `text`、`ownText`、`wholeText`、`html`、`outerHtml`、`attr`、`hasAttr`、`absUrl`、`removeAttr`、`select`、`selectFirst`、`children`、`child`、`parent`、`parents`、`tagName`、`id`、`className`、`hasClass`、`addClass`、`removeClass`、`nextElementSibling`、`previousElementSibling`、`getElementsByTag`、`getElementsByClass`、`getElementById`、`getElementsByAttribute`、`getElementsByAttributeValue`、`textNodes`、`dataset`、`eachText`、`eachAttr`、`size`、`get`、`eq`、`first`、`last`、`isEmpty`、`toArray`、`iterator` 等。

### 5.4 `Packages.*` 与 Java / Hutool / Gson 兼容层

全局自动暴露 `Packages.*` 与顶层别名 `org`、`javax`、`android`、`cn`、`com`，并支持 `JavaImporter(...)`、`importClass(...)`、`importPackage(...)`：

| 命名空间 | 已桥接类与常用方法 |
| --- | --- |
| `java.lang` | `String`（字节/字符集解码、`valueOf`、`format`）、`System`（`currentTimeMillis`、`nanoTime`）、`Thread.sleep(ms)`（上限 30 秒，支持协作取消）、`Integer`、`Long`、`Double`、`Math`、`StringBuilder` |
| `java.net` | `URLEncoder.encode`、`URLDecoder.decode`、`URL` |
| `java.util` | `UUID.randomUUID`、`Base64`（标准/URL/MIME 编解码）、`Arrays`、`Date`、`HashMap`、`LinkedHashMap`、`ArrayList`、`TimeZone`、`Random` |
| `java.util.zip` | `GZIPInputStream`、`GZIPOutputStream`、`InflaterInputStream`、`Inflater`、`Deflater` |
| `java.io` | `InputStream`、`OutputStream`、`ByteArrayInputStream`、`ByteArrayOutputStream`、`InputStreamReader`、`BufferedReader` |
| `java.nio.charset` | `StandardCharsets`（`UTF_8`/`UTF_16`/`UTF_16BE`/`UTF_16LE`/`ISO_8859_1`/`US_ASCII`）、`Charset`（`forName`/`defaultCharset`） |
| `java.text` | `SimpleDateFormat`（`setTimeZone`、`format`、`parse`） |
| `java.security` | `MessageDigest`、`KeyFactory`、`Signature`、`SecureRandom`、`spec.X509EncodedKeySpec`、`spec.PKCS8EncodedKeySpec` |
| `javax.crypto` | `Cipher`（对称与 RSA）、`Mac`、`spec.SecretKeySpec`、`spec.IvParameterSpec`、`spec.GCMParameterSpec` |
| `org.jsoup` / `org.json` | `Jsoup`（`parse`、`parseBodyFragment`、`clean`）；`JSONObject`、`JSONArray` |
| `android.*` | `android.util.Base64`（含全部 flags）、`android.os.Build`（`MODEL='iPhone'`、`MANUFACTURER='Apple'`、`BRAND='Apple'`） |
| `cn.hutool.core` | `util.ZipUtil`、`util.StrUtil`、`util.HexUtil`、`util.URLUtil`、`util.IdUtil`、`util.RandomUtil`、`codec.Base64`、`date.DateUtil` |
| `cn.hutool.crypto` | `SecureUtil`、`Mode`、`Padding`、`digest.DigestUtil`、`digest.HMac`、`symmetric.AES`、`symmetric.DES` |
| `com.google.gson` | `Gson`（`toJson`、`fromJson`） |

## 6. `exploreUrl` 发现分类与交互式控件

`exploreUrl` 支持三种形式：

1. 静态文本行：`分类名::URL`（使用 `\n` 或 `&&` 分隔）。
2. `ExploreKind` JSON 数组字符串。
3. `@js:` / `<js>...</js>` 脚本动态返回上述文本或 JSON 数组。

在 JSON 数组中，除 `"type": "url"`（或省略 `type` 且带有 `url`）的普通分类外，引擎原生渲染 **动态发现筛选控件**：

```json
[
  {
    "title": "sort",
    "type": "select",
    "viewName": "'排序'",
    "chars": ["热门", "最新", "完结"],
    "default": "热门",
    "action": "infoMap.put('sort', result); java.refreshExplore();"
  },
  {
    "title": "onlyFree",
    "type": "toggle",
    "viewName": "'仅看免费'",
    "chars": ["关", "开"],
    "default": "关",
    "style": { "layout_justifySelf": "right" },
    "action": "infoMap.put('onlyFree', result); java.refreshExplore();"
  },
  {
    "title": "热门榜",
    "url": "/explore?sort={{infoMap.get('sort')||'热门'}}&page={{page}}",
    "type": "url"
  }
]
```

| 控件 `type` | 客户端原生渲染行为 |
| --- | --- |
| `select` | 顶部筛选栏胶囊；≤ 12 项用原生 `Menu` + `Picker` 就地切换，> 12 项弹出带搜索的原生选择列表 |
| `toggle` | 顶部筛选栏胶囊；点击按 `chars` 循环切换状态，支持长按（`isLongClick = true`）；`style.layout_justifySelf == "right"` 将状态置于标签后 |
| `button` | 顶部筛选栏操作胶囊；点击或长按执行 `action`（URL 打开浏览器，JS 注入 `infoMap` 与 `isLongClick`） |
| `text` | 筛选栏下方原生文本输入框，输入防抖 **600 ms** 后执行 `action` |

控件状态自动持久化在 `infoMap`（`cache` 键 `infoMap_<sourceKey>`）。当 `infoMap` 或 `sourceVariable` 变更，或脚本调用 `java.refreshExplore()` 时，发现页自动刷新分类与列表。若 `select` / `toggle` 控件的选项覆盖 2 种及以上媒介（如 `["漫画", "小说", "视频", "短剧"]`），云书阁会自动将其接入发现页顶部分类下拉框、聚合发现多频道与关键词媒介筛选，并在规则运行期尊重动态写入的 `book.type`（`8`/`32`/`64`/`4`）与 `infoMap` 媒介状态（详见 [多媒介内容格式与资源规范](media.md#4-聚合规则源的运行期媒介切换)）。

## 7. 明确不支持、空操作与已知陷阱

编写书源（尤其是让 AI 生成规则）时，请**严格避开**下列未桥接 API 与兼容陷阱：

| 类别 | 具体项目 | 实际行为 / 正确替代 |
| --- | --- | --- |
| **未桥接会抛错** | 未列出的 `java.*` 方法（如小写 `java.webview`、`java.ruleUrl`、`java.webViewGetOverrideUrlLoading`） | 抛出 `"暂不支持 java.<name>"`；注意正确方法名为 `java.webViewGetOverrideUrl` |
| **上下文限制抛错** | 在 URL 脚本中调用 `java.getString` / `getElements` / `setContent`；在规则脚本中调用 `java.initUrl` / `getStrResponse` / `getByteArray` | 分别抛出 `"只能在解析规则中使用"` / `"只能在 URL 或登录检查脚本中使用"` |
| **未实现 Java/Android 包** | `okhttp3.*`、`new java.io.File(...)`、`HttpURLConnection`、`android.graphics.Bitmap`/`Canvas`、`javax.net.ssl.*`、`java.util.regex.Pattern`、`java.math.BigInteger`、`cn.hutool.http.*`、`org.bouncycastle.*` | 改用 `java.ajax`/`connect`/`post`、`java.getFile(path)`、原生 JS `RegExp` 与内置加密工厂 |
| **未支持加密/压缩算法** | SM2 / SM3 / SM4、RC4、Blowfish、ChaCha20、DSA、Ed25519、RSA-PSS、私钥 OAEP 加密；加密 ZIP 条目及非 Store/Deflate 压缩法 | 服务端转换为标准 AES/RSA/ECDSA 或在纯 JS 中自行实现 |
| **历史接口命名陷阱** | `java.aesEncodeToString(...)` | **实际执行解密而非加密**（保留历史接口语义）；加密请务必改用 `java.createSymmetricCrypto(...).encryptBase64(...)` |
| **禁止非标准 Scheme** | 第三方客户端自定义 Scheme（非 `http:`/`https:` 协议）、`file:`、`javascript:` | 云书阁不响应第三方自定义 Scheme；所有浏览器、WebView、登录和媒体链接均强制 `http://` 或 `https://`（仅视频正文允许经校验的 `#EXTM3U` 内联 HLS `data:` 播放列表，且清单内部所有分片/密钥 URI 仍强制为绝对 `http(s)://`） |
| **静默空操作 / 常量桩** | 非登录/评论上下文中的 `openUrl` / `showBrowser` / `startBrowser` / `openVideoPlayer` / `showPhoto` / `searchBook` / `addBook` / `clearTtsCache`；`refreshBookInfo`/`Toc`/`Content`；`getReadBookConfig`（`"{}"`）/ `getThemeMode`（`"0"`）；`book.setReverseToc` / `setUseReplaceRule` 等 | 不会抛错但返回 `null` / 常量，不产生 UI 或全局状态副作用 |
| **不支持的评论扩展** | 独立 `mainJs` / `getReviewSummary` / `getReviewDetail` / `getReviewReplies` 顶层评论脚本引擎，以及第三方非标准 `dp:` / `pclick` / 强制气泡 | 使用标准 `ruleReview` 或 OpenAPI v2 `community`；详见 [评论与段评兼容](comments.md) |

## 8. 安全沙箱、超时与内存上限

| 约束项 | 上限 / 策略 |
| --- | --- |
| 书源导入 | 单文件/响应 ≤ **32 MiB**，单次 **1–5,000** 个书源 |
| 脚本与 `jsLib` | 单段脚本 ≤ **512 KiB**；`jsLib` ≤ **2 MiB**；单次执行元素句柄 ≤ **200,000** |
| 死循环保护与休眠 | 自动为无界 `while(true)` / `for(;;)` 注入循环步数检查，每 256 次检查取消，达到 **50,000,000** 次强制中止；`Thread.sleep` 单次上限 **30 秒** |
| 网络请求超时与响应体 | 默认请求超时 **15 秒**（资源 30 秒，选项 `timeout` 同步封顶 60 秒）；单次响应体上限 **16 MiB**（`ruleReview` 为 **1 MiB**，原生登录为 **64 KiB**） |
| 专项交互超时 | 登录表单动作 **90 秒**；图片抓取/解码 **60 秒**；评论会话 **45 秒**；`callBackJs` **30 秒**；验证码与交互浏览器等待 **180 秒** |
| 变量与缓存容量 | `book`/`chapter` 变量：单键 ≤ 1 KiB、单值 ≤ 256 KiB、最多 256 键；源配置变量单值 ≤ **128 KiB**；磁盘 `cache` 最多 **4,096 项**、单值 ≤ **2 MiB** |
| 文件、压缩包、字体与解码图 | 独立脚本文件沙箱目录；解压 ≤ **64 MiB / 10,000 条目**；`QueryTTF` ≤ **32 MiB**；`coverDecodeJs`/`imageDecode` 输出 ≤ **40 MiB** |
| TLS 与凭据隔离 | 普通自定义书源允许自签/无效 TLS 证书；`loginHeader` 仅附加到同可注册域名；媒体资源仅允许 6 个白名单请求头，绝不转发 `Cookie` 或 `Authorization` |
