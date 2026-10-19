"""Local v2 integration fixture. Run server.py then import /sources.json in OmniRead."""
import argparse
import io
import json
import math
from pathlib import Path
import ssl
import struct
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit
import wave
import zlib

ROOT = Path(__file__).resolve().parent.parent
TOKEN = 'omniread-demo-token'
NAMES = ['management', 'token', 'aggregate', 'novel-comments', 'comic-danmaku', 'audiobook-comments']


def fixture(name):
    return json.loads((ROOT / 'responses' / (name + '.json')).read_text())


def sources(base):
    result = []
    for name in NAMES:
        source = json.loads((ROOT / (name + '.json')).read_text())
        source.pop('$schema', None)
        source['bookSourceName'] = 'v2 演示 · ' + name
        source['bookSourceVersion'] = '2.0.0'
        source['bookSourceUrl'] = base + '/sources/' + name + '/'
        source['omniread']['apiBaseUrl'] = base + '/v2/'
        if 'management' in source['omniread']:
            source['omniread']['management']['webUrl'] = base + '/account/'
        result.append(source)
    return result


class Server(ThreadingHTTPServer):
    daemon_threads = True
    def __init__(self, address, base=None):
        super().__init__(address, Handler)
        self.base = base or f'http://127.0.0.1:{self.server_port}'


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def send(self, value, status=200, mime='application/json; charset=utf-8', extra=None):
        data = value if isinstance(value, bytes) else json.dumps(value, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        for key, value in (extra or {}).items(): self.send_header(key, value)
        self.end_headers()
        if self.command != 'HEAD': self.wfile.write(data)

    def failure(self, status, code):
        self.send({'error': {'code': code, 'message': '示例请求未通过校验', 'retryable': status >= 500}}, status)

    def authenticated(self):
        return self.headers.get('Authorization') == 'Bearer ' + TOKEN

    def do_POST(self):
        path = urlsplit(self.path).path
        if path == '/account/login':
            return self.send('已登录示例账号；此网页会话独立于 App Token。'.encode(), mime='text/html; charset=utf-8', extra={'Set-Cookie': 'demo_reader=reader; HttpOnly; SameSite=Strict; Path=/account/'})
        if path != '/v2/login': return self.failure(404, 'NOT_FOUND')
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= 16384: return self.failure(400, 'INVALID_REQUEST')
            value = json.loads(self.rfile.read(length))
        except (ValueError, json.JSONDecodeError): return self.failure(400, 'INVALID_REQUEST')
        if value not in [{'username': 'reader', 'password': 'demo'}, {'apiKey': 'demo-key'}]:
            return self.failure(401, 'INVALID_CREDENTIALS')
        self.send({'accessToken': TOKEN, 'expiresIn': 3600})

    def do_HEAD(self): self.do_GET()

    def do_GET(self):
        parts = urlsplit(self.path)
        query = {k: v[0] for k, v in parse_qs(parts.query).items()}
        path = parts.path
        if path == '/sources.json': return self.send(sources(self.server.base))
        if path.startswith('/sources/') and path.endswith('.json'):
            name = path.rsplit('/', 1)[-1][:-5]
            if name not in NAMES: return self.failure(404, 'NOT_FOUND')
            return self.send(sources(self.server.base)[NAMES.index(name)])
        if path == '/account/':
            html = '<meta charset="utf-8"><h1>示例账号后台</h1><p>账号：reader；会员：演示；剩余额度：100 次</p><form method="post" action="/account/login"><button>建立独立演示网页会话</button></form>'
            return self.send(html.encode(), mime='text/html; charset=utf-8')
        if path.startswith('/media/'):
            return self.media(path)
        if not path.startswith('/v2/'): return self.failure(404, 'NOT_FOUND')
        public_comic = query.get('mediaType') == 'comic' and path in ['/v2/search', '/v2/explore', '/v2/book', '/v2/chapters', '/v2/content', '/v2/comments', '/v2/comments/replies']
        if not self.authenticated() and not public_comic:
            return self.failure(401, 'TOKEN_EXPIRED')
        if path == '/v2/session':
            session = fixture('session')
            session['expiresAt'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(time.time() + 3600))
            return self.send(session)
        if path == '/v2/account': return self.send(fixture('account'))
        if path in ['/v2/search', '/v2/explore']:
            items = fixture('search')['items']
            for key in ['providerId', 'mediaType']:
                if query.get(key): items = [v for v in items if v[key] == query[key]]
            return self.page(items, query, partialErrors=[])
        if query.get('bookId') != 'book-001': return self.failure(404, 'NOT_FOUND')
        media = query.get('mediaType')
        if media not in ['novel', 'comic', 'audiobook', 'video']: return self.failure(400, 'INVALID_MEDIA')
        content = fixture('content-' + media)
        if query.get('providerId') != content['ref']['providerId']: return self.failure(404, 'NOT_FOUND')
        if path == '/v2/book':
            return self.send(dict(content['ref'], title='示例内容', author='演示作者', intro='用于验证 v2 阅读与评论。', coverUrl=None))
        if path == '/v2/chapters': return self.page(fixture('chapters')['items'], query)
        if path == '/v2/content':
            if query.get('chapterId') != content['chapterId']: return self.failure(404, 'NOT_FOUND')
            if media == 'comic': content['pages'][0]['url'] = self.server.base + '/media/page.png'
            if media == 'audiobook': content['audio'] = {'url': self.server.base + '/media/audio.wav', 'durationMs': 180000}
            if media == 'video': content['video']['url'] = self.server.base + '/media/video.mp4'
            return self.send(content)
        if query.get('contentVersion') and query['contentVersion'] != content['contentVersion']:
            return self.failure(409, 'CONTENT_VERSION_MISMATCH')
        if path == '/v2/comments/summary':
            if media != 'novel': return self.failure(400, 'UNSUPPORTED')
            return self.send(fixture('summary'))
        if path == '/v2/comments/replies':
            items = fixture('replies')['items'] if media == 'novel' and query.get('commentId') == 'n-001' else []
            return self.page(items, query)
        if path == '/v2/comments':
            if media == 'video': return self.failure(400, 'UNSUPPORTED')
            name = {'novel': 'novel-comments', 'comic': 'comic-danmaku', 'audiobook': 'audiobook-comments'}[media]
            items = fixture(name)['items']
            for key in ['chapterId', 'contentVersion', 'paragraphId', 'pageId']:
                if query.get(key): items = [v for v in items if v['anchor'].get(key) == query[key]]
            if query.get('anchorType'): items = [v for v in items if v['anchor']['type'] == query['anchorType']]
            if query.get('presentation'): items = [v for v in items if v['presentation'] == query['presentation']]
            if query.get('featuredOnly') == 'true': items = [v for v in items if v['isFeatured']]
            if 'fromMs' in query or 'toMs' in query:
                try:
                    start, end = int(query['fromMs']), int(query['toMs'])
                    if not 0 <= start < end: raise ValueError()
                except (ValueError, KeyError): return self.failure(400, 'INVALID_WINDOW')
                items = [v for v in items if start <= v['anchor'].get('positionMs', -1) < end]
            return self.page(items, query)
        self.failure(404, 'NOT_FOUND')

    def page(self, items, query, **extras):
        try:
            offset, limit = int(query.get('cursor', '0')), int(query.get('limit', '20'))
            if offset < 0 or not 1 <= limit <= 100: raise ValueError()
        except ValueError: return self.failure(400, 'INVALID_CURSOR')
        end = offset + min(limit, 2)
        self.send(dict(items=items[offset:end], nextCursor=str(end) if end < len(items) else None, **extras))

    def media(self, path):
        if path.endswith('page.png'):
            def chunk(kind, value):
                return struct.pack('!I', len(value)) + kind + value + struct.pack('!I', zlib.crc32(kind + value))
            width, height = 600, 1200
            pixels = b''.join(b'\x00' + bytes([220, 230 if y < height // 2 else 200, 240]) * width for y in range(height))
            data = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('!2I5B', width, height, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(pixels)) + chunk(b'IEND', b'')
            mime = 'image/png'
        elif path.endswith('audio.wav'):
            output = io.BytesIO()
            with wave.open(output, 'wb') as wav:
                wav.setparams((1, 2, 8000, 0, 'NONE', 'not compressed'))
                second = b''.join(struct.pack('<h', int(1000 * math.sin(2 * math.pi * 220 * i / 8000))) for i in range(8000))
                wav.writeframes(second * 180)
            data, mime = output.getvalue(), 'audio/wav'
        elif path.endswith('video.mp4'):
            data, mime = (ROOT.parent / 'demo/assets/demo.mp4').read_bytes(), 'video/mp4'
        else: return self.failure(404, 'NOT_FOUND')
        # AVPlayer uses byte ranges to probe and seek.
        header = self.headers.get('Range')
        if header:
            try:
                start, end = header.removeprefix('bytes=').split('-')
                start, end = int(start), int(end) if end else len(data) - 1
                if not 0 <= start <= end or start >= len(data): raise ValueError()
                end = min(end, len(data) - 1)
            except ValueError: return self.failure(416, 'INVALID_RANGE')
            return self.send(data[start:end + 1], 206, mime, {'Content-Range': f'bytes {start}-{end}/{len(data)}', 'Accept-Ranges': 'bytes'})
        self.send(data, mime=mime, extra={'Accept-Ranges': 'bytes'})


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8766)
    parser.add_argument('--base-url')
    parser.add_argument('--cert')
    parser.add_argument('--key')
    args = parser.parse_args()
    server = Server(('127.0.0.1', args.port), args.base_url)
    if args.cert:
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(args.cert, args.key)
        server.socket = context.wrap_socket(server.socket, server_side=True)
        if not args.base_url: server.base = f'https://127.0.0.1:{server.server_port}'
    print(f'Import {server.base}/sources.json ; Token: {TOKEN}; password login: reader / demo', flush=True)
    server.serve_forever()
