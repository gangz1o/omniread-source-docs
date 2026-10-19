import json
import threading
import unittest
import urllib.error
import urllib.request
from server import Server, TOKEN


class DemoTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = Server(('127.0.0.1', 0))
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def get(self, path, token=TOKEN, headers=None):
        request = urllib.request.Request(self.server.base + path, headers=headers or ({'Authorization': 'Bearer ' + token} if token else {}))
        return urllib.request.urlopen(request)

    def test_configs_and_auth(self):
        configs = json.load(self.get('/sources.json', None))
        self.assertEqual(len(configs), 6)
        self.assertEqual(len({c['bookSourceUrl'] for c in configs}), 6)
        self.assertEqual(configs[2]['omniread']['mediaTypes'], ['novel', 'comic', 'audiobook', 'video'])
        self.assertNotIn(TOKEN, json.dumps(configs))
        with self.assertRaises(urllib.error.HTTPError) as error: self.get('/v2/session', 'bad')
        self.assertEqual(error.exception.code, 401)
        error.exception.close()
        self.assertEqual(json.load(self.get('/v2/session'))['subjectId'], 'reader-demo')

    def test_password_and_independent_web(self):
        req = urllib.request.Request(self.server.base + '/v2/login', data=json.dumps({'username': 'reader', 'password': 'demo'}).encode(), headers={'Content-Type': 'application/json'})
        self.assertEqual(json.load(urllib.request.urlopen(req))['accessToken'], TOKEN)
        response = self.get('/account/', None)
        self.assertNotIn(TOKEN.encode(), response.read())

    def test_pagination_content_and_comment_windows(self):
        first = json.load(self.get('/v2/search'))
        second = json.load(self.get('/v2/search?cursor=' + first['nextCursor']))
        self.assertEqual(len(first['items'] + second['items']), 4)
        ref = '?providerId=books-a&mediaType=audiobook&bookId=book-001&chapterId=chapter-001'
        content = json.load(self.get('/v2/content' + ref))
        self.assertTrue(content['audio']['url'].startswith(self.server.base))
        window = '&anchorType=audioTime&contentVersion=audiobook-v1&fromMs=42000&toMs=43000'
        self.assertEqual([c['id'] for c in json.load(self.get('/v2/comments' + ref + window))['items']], ['a-003'])
        self.assertEqual(json.load(self.get('/v2/comments' + ref + window.replace('42000', '42501')))['items'], [])
        with self.assertRaises(urllib.error.HTTPError) as error: self.get('/v2/comments' + ref + '&contentVersion=old')
        self.assertEqual(error.exception.code, 409)
        error.exception.close()
        self.assertEqual(len(json.load(self.get('/v2/search?mediaType=comic', None))['items']), 1)

    def test_media_ranges(self):
        for file in ['page.png', 'audio.wav', 'video.mp4']:
            response = self.get('/media/' + file, None, {'Range': 'bytes=0-15'})
            self.assertEqual(response.status, 206)
            self.assertEqual(len(response.read()), 16)


if __name__ == '__main__': unittest.main()
