# v2 演示：启动后直接导入

需要包含 v2 实现的 App 构建和 Python 3。本地样例供同一台 Mac 上的 iOS 模拟器使用。

## 启动

仓库根目录执行：

```sh
python3 docs/book-source/next/demo/server.py
```

独立资料包中执行 `python3 next/demo/server.py`。默认仅监听本机 `127.0.0.1:8766`，无需安装依赖。

## 导入与登录

在 App 的书源管理中选择 URL 导入，填入 `http://127.0.0.1:8766/sources.json`。也可选择本目录的 `sources.json` 文件，或 `configs/` 内任意单项。配置中没有账号凭据。

| 样例 | 登录方式 | 体验位置 |
| --- | --- | --- |
| management | 账号 `reader`，密码 `demo` | 书源设置 → 账号概况、账号后台 |
| token | Token `omniread-demo-token` | 登录与会话 → 验证、退出 |
| aggregate | Token 同上 | 同一源搜索小说/漫画/有声书/短剧，来源筛选与发现分类 |
| novel-comments | Token 同上 | 小说段落评论、神评、章末本章说及回复 |
| comic-danmaku | 无需登录 | 漫画阅读器菜单 → 弹幕/评论 |
| audiobook-comments | Token 同上 | 播放器评论 → 全书/本章/当前时间附近 |

这些凭据仅属于公开本地演示，不是真实账号。搜索“示例”即可查看演示内容。音频为 180 秒测试音，42.5 秒处有评论。短剧使用资料包内自制测试视频。

每份配置有独立导入 URL，因此可同时安装六份。`aggregate` 一份已经包含四类内容，日常聚合接入无需按媒介拆成多份。

服务提供游标分页（每页最多两条）、401、409 内容版本冲突、评论回复和媒体 Range。账号网页使用独立临时会话，关闭后重新打开需重新建立网页会话。服务停止后样例不提供离线网络响应。

## 真机与自己的服务

手机的 `127.0.0.1` 指手机自身，不能直接访问 Mac。真机请将服务部署在可信 HTTPS 域名，通过反向代理连接本地服务，并启动 `server.py --base-url https://your-host.example`；从该域名的 `/sources.json` 导入。不要在自建服务里沿用演示凭据。App 仅对回环地址允许 HTTP，其余 v2 API 必须 HTTPS 同源，不关闭 TLS 验证。

更换端口可传 `--port 8767`，动态 `/sources.json` 会使用新地址。静态 JSON 固定端口 8766。

## 验证

```sh
python3 -m unittest discover -s docs/book-source/next/demo -v
swift test --package-path MetadataScraper --filter 'BookSourceOpenAPITests|BookSourceNativeLoginTests'
```

运行服务后，可在现有模拟器选择 `OpenAPIV2IntegrationTests`，验证导入持久化、登录、四类内容、评论与退出，以及浅深色/大字号截图。测试使用临时书源存储并清理自身凭据，不清空用户数据。未运行服务时这两项集成测试会明确跳过，不能将跳过当成通过。
