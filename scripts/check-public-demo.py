"""Validate the public static example graph and its offline text counterpart."""
import json
from pathlib import Path
from urllib.parse import urlsplit, unquote

root = Path('dist/public-demo')
base = 'https://gangz1o.github.io/omniread-source-docs/public-demo/'

def read(name):
    return json.loads((root / name).read_text())

def local(url):
    assert url.startswith(base), f'Unexpected external content URL: {url}'
    path = root / unquote(urlsplit(url).path.removeprefix(urlsplit(base).path))
    assert path.resolve().is_relative_to(root.resolve())
    assert path.is_file(), f'Missing published resource: {path}'
    return json.loads(path.read_text())

source = read('source.json')
assert source['bookSourceUrl'] == base
assert '{{page}}' in source['searchUrl'] and '{{key}}' in source['searchUrl']
assert not any(key in source for key in ('jsLib', 'loginUrl', 'omnireadLogin'))
assert source['ruleSearch']['bookList'] == '$.books[*]'
assert source['ruleContent']['content'] == '$.text'
catalog = read('catalog-1.json')['books']
assert len(catalog) == 1 and read('catalog-2.json') == {'books': []}
book = local(catalog[0]['url'])
assert book == catalog[0]
toc = local(book['toc'])
assert toc['next'] == '' and len(toc['chapters']) == 2
texts = []
for chapter in toc['chapters']:
    text = local(chapter['url'])['text']
    assert len(text) >= 150
    texts.append(chapter['title'] + '\n\n' + text)
assert texts[0] != texts[1]
expected = book['title'] + '\n' + book['author'] + '\n\n' + '\n\n'.join(texts) + '\n'
assert (root / 'yun-jian-xiao-ji.txt').read_text() == expected
print('Public demo: all content URLs resolve locally; pagination ends; both chapters match TXT.')
