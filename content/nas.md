# NAS / WebDAV 接入

云书阁为 NAS 藏书提供两种互补的接入方式：**如果只是自己浏览和阅读 NAS 里的文件，直接使用 App 内置的原生 WebDAV 连接即可；如果希望把 NAS 小说库整理成一个支持书源搜索、发现列表和在线按章阅读的书源，则运行本页提供的 WebDAV 桥接适配服务。**

| 使用目标 | 推荐方案 |
| --- | --- |
| 直接浏览 NAS 目录，将藏书导入云书阁私人书库阅读 | **App 原生 WebDAV 连接**（零部署，无需编写书源） |
| 将 NAS 中的 TXT 小说库映射为可搜索、可发现的在线书源 | **WebDAV → 书源桥接服务**（Python / Docker Compose） |
| 把适配方案分享给其他 NAS 玩家 | 分享本页代码与配置模板，各自连接自己的 NAS 实例 |

## 1. 方式一：App 原生 WebDAV 直连

打开云书阁「藏书阁」→ 设置入口 →「WebDAV 连接管理」→「添加 WebDAV 连接」，填入服务器地址、协议（HTTP/HTTPS）、端口、书库目录路径与账号密码，测试连接通过后保存即可浏览书库。

例如 WebDAV 完整地址为 `https://nas.example:5006/Books/Novels/`，表单对应填写：

| 表单字段 | 示例值 |
| --- | --- |
| 名称 | 家里的 NAS |
| 地址 | `nas.example` |
| 连接方式 | HTTPS |
| 端口 | `5006` |
| 路径 | `/Books/Novels/` |
| 用户名 / 密码 | NAS 上为此目录单独分配的只读账号 |

- 请将示例地址、端口和路径替换为你的真实 NAS 配置。手机必须能访问该地址（同一局域网、个人 VPN 或已配置的远程入口）；手机上的 `127.0.0.1` 指向手机自身。
- 所有 WebDAV 凭据加密保存在设备 Keychain 中。原生连接直接服务于本地私人书库，无需额外运行桥接服务。

## 2. 方式二：WebDAV → 书源桥接服务

WebDAV 协议返回的是目录与原始文件，而书源需要提供搜索结果、书籍详情、章节目录与单章正文。直接把 WebDAV 根目录填进 `bookSourceUrl` 不会自动解析 TXT 目录，需要通过轻量桥接服务完成映射：

```text
NAS 指定小说目录
  ↓ PROPFIND 扫描目录 / GET 读取 TXT
自托管 WebDAV 桥接服务（OpenAPI v1 + omnireadLogin）
  ↓ 搜索、详情、目录、正文 JSON API
云书阁书源 → 小说阅读器
```

- 桥接服务遵循 [RFC 4918](https://www.rfc-editor.org/rfc/rfc4918.html#section-9.1) 使用 `PROPFIND`（`Depth: 1`）扫描目录；适配器在内网访问 NAS，云书阁仅访问适配器的 HTTPS 地址。
- **本示例专注 TXT 小说**。如需对接 EPUB、漫画压缩包、有声书或短剧，请按 [多媒介内容格式](media.md) 或 [OpenAPI v2 完整规范](openapi-next.md) 自行扩展提取逻辑。

## 3. 下载并运行 Python 桥接服务

[下载 NAS / WebDAV 专用示例包](omniread-webdav-kit.zip) · [查看书源 JSON 模板](nas-webdav/source.json) · [更多示例与体检器](downloads.html)

示例包仅依赖 **Python 3 标准库**，同时附带 Docker Compose 配置、凭据初始化脚本与完整单元测试。

准备一个小说目录并为其创建专用只读 NAS 账号：

```text
Books/Novels/
├── 云间小记.txt
├── 远山与月.txt
└── 科幻/
    └── 星海来信.txt
```

解压示例包，在 `omniread-webdav-kit/nas-webdav` 目录中运行：

```bash
export WEBDAV_URL='https://nas.example:5006/Books/Novels/'
export WEBDAV_USERNAME='reader'
export PUBLIC_BASE_URL='https://books.example'
python3 bridge.py
```

- 启动后会以无回显方式依次提示输入 **NAS 密码**与**另行设置的书源访问密钥**（至少 16 字节，请勿复用 NAS 管理员密码）。
- 服务默认仅监听本机 `127.0.0.1:8766`，请通过 NAS 自带反向代理将 `https://books.example` 转发到 `http://127.0.0.1:8766`。证书须被手机信任，反向代理须保留 `Authorization` 头与原始路径，且不附加外部路径前缀或网页登录拦截。
- `PUBLIC_BASE_URL` 仅用于生成 `/source.json` 中的绝对地址，可在私有局域网或 VPN 内生效，不要求公开暴露至公网。
- 若上游 WebDAV 位于可信私有网络且仅启用 HTTP，可显式追加 `--allow-http-webdav`；默认拒绝 HTTP 上游且始终校验 HTTPS 证书。

## 4. NAS Docker Compose 部署

在解压后的 `nas-webdav` 目录中执行：

```bash
cp .env.example .env
# 编辑 .env，填写 WEBDAV_URL、WEBDAV_USERNAME、PUBLIC_BASE_URL
python3 setup_secrets.py
docker compose up -d --build
```

- `setup_secrets.py` 会以 `0600` 权限交互写入 `secrets/webdav_password` 和 `secrets/bridge_api_key`（拒绝静默覆盖已有凭据），由 Compose 以只读 secret 挂入容器。
- 默认主机端口绑定 `127.0.0.1:8766`。如果反向代理同样运行在容器中，请让二者加入同一 Docker 网络并将上游指向 `omniread-webdav:8766`。
- 上游认证支持 WebDAV Basic；若上游使用自签证书，请将根证书正确加入运行环境信任库。

## 5. 在云书阁中导入与登录

1. 在手机浏览器访问 `https://books.example/source.json`，确认返回合法书源 JSON。
2. 在云书阁「书源管理」通过 URL 导入该地址。
3. 打开该源设置，输入部署时设定的**书源访问密钥**完成 `omnireadLogin`（`apiKey` 模式）原生登录（详见 [登录与会话接入](authentication.md)）。切勿在公开 JSON 中硬编码固定 `Authorization` 请求头。
4. 在该源搜索 TXT 文件名，或进入「NAS 小说」发现列表打开书籍、目录与正文。

分章与编码约定：一份 TXT 对应一本小说（书名取去扩展名后的文件名）；自动识别常见「第 X 章 / Chapter N」标题，长章节按每段最多 12,000 字符拆分，无章标题文本按长度自动分段；支持 UTF-8、带 BOM 的 UTF-16 与 GB18030。

## 6. 桥接服务接口契约

| 接口 | 需要登录 | 响应说明 |
| --- | --- | --- |
| `GET /source.json` | 否 | 可直接导入的单源 JSON，不含任何 NAS 凭据或访问密钥 |
| `POST /nas/login` | 否 | 接收 `{"apiKey":"..."}`，签发 1 小时有效的 Bearer 令牌 |
| `GET /nas/session` | 是 | 有效返回 `204`；失效返回 `401` |
| `GET /nas/search?q=关键词&page=1` | 是 | `{"books":[...]}`，每页 50 本，末页后返回空数组 |
| `GET /nas/explore?page=1` | 是 | 同搜索列表，支持无关键词浏览 |
| `GET /nas/books/{id}` | 是 | 书籍详情，含 `toc` 目录地址 |
| `GET /nas/books/{id}/chapters?page=1` | 是 | 每页 200 章，`next` 指向下一页或为空 |
| `GET /nas/books/{id}/chapter/{index}` | 是 | `{"text":"章节正文"}` |

- 书籍 ID 基于 WebDAV 文件 URL 稳定生成；移动路径或改名会改变 ID。
- 启动时仅扫描目录元数据建立内存索引，搜索不递归访问 NAS；仅在打开目录或正文时下载对应 TXT，内存仅缓存 1 本且 5 分钟过期、不落盘。增删文件后重启服务即可重建索引。
- 上游 NAS 返回 `401`/`403` 会被转换为桥接服务的 `502 webdav_auth_failed`，避免误触发 App 注销用户会话，且绝不回显原始 NAS 响应、地址或凭据。

## 7. 安全边界、容量上限与排查

| 项目 | 限制与安全策略 |
| --- | --- |
| 书库规模 | 最多 5,000 本 TXT、1,000 个目录、20 层深度、10,000 条目；超限拒绝启动 |
| 上游响应与超时 | 单目录 XML ≤ 4 MiB；单本 TXT ≤ 16 MiB；单次网络请求超时 15 秒 |
| 正文分段 | 单段 ≤ 12,000 字符，单本 ≤ 10,000 分段 |
| 上游防护 | 仅调用 `PROPFIND`/`GET`；拒绝路径穿越、跨域 `href`、HTTP 重定向与 XML DTD/ENTITY（防 XXE/SSRF） |
| 会话隔离 | 内存最多保存 100 个会话，令牌 1 小时过期，重启即失效；App 退出清除本地 Keychain 凭据 |

常见问题排查：

- **搜不到书**：确认文件扩展名为 `.txt`、只读账号有目录权限，以及服务启动日志中的索引数量（搜索按文件名匹配，不检索正文）。
- **导入正常但登录失败**：核对手机是否信任反向代理 HTTPS 证书、反向代理是否保留了 `Authorization` 头与原始路径，以及书源访问密钥是否一致（参考 [自建服务与本地联调](server.md#3-模拟器真机网络与-tls-安全策略)）。
- **`502 webdav_auth_failed`**：上游 NAS 账号或密码错误，请在服务端检查 `WEBDAV_USERNAME` 与 secret，无需清除 App 书源登录。
- **正文乱码**：将 TXT 转为 UTF-8 后重新加载。

> 本开放平台仅托管文档与离线示例包，**不会连接或收集你的任何 NAS 数据**。分享自定义模板时切勿打包 `.env`、`secrets/` 或真实会话令牌。

## 8. 运行本地单元测试

在解压后的 `nas-webdav` 目录执行：

```bash
python3 -m unittest discover -s . -p 'test_*.py'
```

测试使用本机模拟 WebDAV 服务，覆盖目录扫描、中文路径、UTF-8/UTF-16/GB18030 解码、登录/过期、`502` 隔离、分页分段以及路径穿越/重定向/XXE 拒绝，不访问外部网络。
