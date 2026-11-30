"""Package only reviewed public fixtures; never walk user configuration directories."""
from pathlib import Path
import re
import zipfile

ROOT = Path('content')
NAS_FILES = [
    '.env.example',
    '.gitignore',
    'Dockerfile',
    'compose.yaml',
    'README.md',
    'bridge.py',
    'webdav_client.py',
    'test_bridge.py',
    'source.json',
    'setup_secrets.py',
]
COMMON = [
    'README.md',
    'ai-studio.md',
    'rules.md',
    'authentication.md',
    'comments.md',
    'openapi-next.md',
    'media.md',
    'server.md',
    'validation.md',
    'source.schema.json',
]
COMMON += [
    f'next/{name}.json'
    for name in [
        'management',
        'token',
        'aggregate',
        'novel-comments',
        'comic-danmaku',
        'audiobook-comments',
        'source.schema',
    ]
]
COMMON += [
    'next/demo/server.py',
    'next/demo/test_server.py',
    'next/demo/README.md',
    'next/demo/sources.json',
]
COMMON += [
    f'next/demo/configs/{name}.json'
    for name in [
        'management',
        'token',
        'aggregate',
        'novel-comments',
        'comic-danmaku',
        'audiobook-comments',
    ]
]
COMMON += [
    f'next/responses/{name}.json'
    for name in [
        'session',
        'account',
        'search',
        'book',
        'chapters',
        'content-novel',
        'content-comic',
        'content-audiobook',
        'content-video',
        'novel-comments',
        'comic-danmaku',
        'audiobook-comments',
        'summary',
        'replies',
        'error',
    ]
]
COMMON += [f'examples/{name}.json' for name in ['novel', 'comic', 'audio', 'video', 'account', 'key']]
COMMON += [
    'demo/server.py',
    'demo/responses.json',
    'demo/test_server.py',
    'demo/assets/README.md',
    'demo/assets/demo.mp4',
]
COMMON += ['public-demo.md']
COMMON += [
    'public-demo/' + name
    for name in [
        'source.json',
        'catalog-1.json',
        'catalog-2.json',
        'book.json',
        'chapters.json',
        'chapter-1.json',
        'chapter-2.json',
        'yun-jian-xiao-ji.txt',
    ]
]
NAS = ['nas.md'] + ['nas-webdav/' + name for name in NAS_FILES]

START_HERE = """# 云书阁开放平台 · 独立开发者资料包

本资料包收录了云书阁双轨书源体系的公开规范、JSON Schema、参考样例、AI 写源提示词与本地演示服务：

1. **平台入口与 AI 写源工作台**
   - `README.md`：双轨架构概览（Legado 3.x / Sigma 兼容书源引擎 + OpenAPI v2 固定接口）
   - `ai-studio.md`：面向 ChatGPT / Claude / Codex / Cursor 的结构化写源、登录表单、OpenAPI v2、段评与排错提示词
2. **Legado 兼容引擎文档与示例**
   - `rules.md` / `media.md` / `authentication.md` / `comments.md` / `source.schema.json`
   - `examples/*.json`：小说、漫画、有声书、短剧、账号登录与 API 密钥示例
   - 本地演示服务：`python3 demo/server.py`（默认监听 `http://127.0.0.1:8765/sources.json`）
3. **OpenAPI v2 规范与本地演示服务**
   - `openapi-next.md` / `next/source.schema.json` / `next/*.json` / `next/responses/*.json`
   - 本地演示服务：`python3 next/demo/server.py`（导入 `http://127.0.0.1:8766/sources.json`，演示 Token：`omniread-demo-token`）
4. **NAS / WebDAV 桥接示例**
   - `nas.md` 与 `nas-webdav/`：将自有 WebDAV TXT 小说目录封装为可登录书源

## 说明

- 文档中出现的 `docs/book-source/` 路径对应 APP 源码仓库目录；在独立资料包中去掉此前缀即可运行。
- 仅依赖 Python 3 标准库即可运行演示服务与自检测试。
- 静态命令行校验工具 `booksource-check` 需要 APP 源码与 Swift 环境，本资料包不包含预编译二进制。
"""


def add(archive: zipfile.ZipFile, path: str, data: bytes | str) -> None:
    info = zipfile.ZipInfo(path, (2026, 11, 30, 0, 0, 0))
    info.compress_type = zipfile.ZIP_DEFLATED
    archive.writestr(info, data)


def main() -> None:
    targets = [
        ('omniread-source-kit.zip', 'omniread-source-kit', COMMON + NAS),
        ('omniread-webdav-kit.zip', 'omniread-webdav-kit', NAS),
    ]
    for output, prefix, names in targets:
        with zipfile.ZipFile('dist/' + output, 'w', zipfile.ZIP_DEFLATED) as archive:
            for name in names:
                data = (ROOT / name).read_bytes()
                if name == 'README.md':
                    text = data.decode('utf-8')
                    text = re.sub(r'^.*implementation\.md.*\n?', '', text, flags=re.M)
                    data = text.encode('utf-8')
                add(archive, prefix + '/' + name, data)
            if output == 'omniread-source-kit.zip':
                add(archive, prefix + '/START_HERE.md', START_HERE.encode('utf-8'))
    print('Packaged public source and NAS kits from explicit file lists.')


if __name__ == '__main__':
    main()
