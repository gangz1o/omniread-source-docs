import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const root = resolve('dist');

const EXPECTED_PAGES = [
  '404.html',
  'ai-studio.html',
  'authentication.html',
  'comments.html',
  'downloads.html',
  'index.html',
  'media.html',
  'nas.html',
  'openapi-next.html',
  'public-demo.html',
  'rules.html',
  'server.html',
  'validation.html',
].sort();

const actualPages = readdirSync(root)
  .filter((name) => name.endsWith('.html'))
  .sort();

assert.deepEqual(
  actualPages,
  EXPECTED_PAGES,
  `Expected HTML pages mismatch.\nExpected: ${EXPECTED_PAGES.join(', ')}\nActual:   ${actualPages.join(', ')}`
);

// Verify zero __pycache__, *.pyc, or .DS_Store artifacts leaked into dist/
const checkCleanTree = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = `${dir}/${entry.name}`;
    assert(
      entry.name !== '__pycache__' && !entry.name.endsWith('.pyc') && entry.name !== '.DS_Store',
      `Forbidden build artifact in dist/: ${fullPath}`
    );
    if (entry.isDirectory()) checkCleanTree(fullPath);
  }
};
checkCleanTree(root);

// Verify new default logo and full favicon suite exist and have valid binary signatures
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
for (const pngRel of [
  'assets/app-icon-default.png',
  'assets/app-icon-default-dark.png',
  'assets/apple-touch-icon.png',
  'assets/favicon-32.png',
  'assets/favicon-16.png',
]) {
  const fullPath = `${root}/${pngRel}`;
  assert(existsSync(fullPath), `Missing PNG asset: ${pngRel}`);
  const buf = readFileSync(fullPath);
  assert(buf.length > 200, `PNG asset too small: ${pngRel}`);
  assert(buf.subarray(0, 8).equals(PNG_MAGIC), `Invalid PNG signature: ${pngRel}`);
}

for (const icoRel of ['favicon.ico', 'assets/favicon.ico']) {
  const fullPath = `${root}/${icoRel}`;
  assert(existsSync(fullPath), `Missing ICO asset: ${icoRel}`);
  const buf = readFileSync(fullPath);
  assert(buf.length > 100, `ICO asset too small: ${icoRel}`);
  assert.equal(buf.readUInt16LE(0), 0, `${icoRel}: invalid ICO reserved header`);
  assert.equal(buf.readUInt16LE(2), 1, `${icoRel}: invalid ICO type`);
  assert(buf.readUInt16LE(4) >= 2, `${icoRel}: expected multi-size ICO (>= 2 entries)`);
}

const FORBIDDEN_COPY_RE = /\b(?:legado|sigma)\b|legado|sigma/i;

let links = 0;
for (const page of actualPages) {
  const html = readFileSync(`${root}/${page}`, 'utf8');
  assert(html.includes('lang="zh-CN"'), `${page}: missing lang="zh-CN"`);
  assert(!/implementation\.md|\/Users\/|\.xcresult/.test(html), `${page}: leaked internal maintenance data`);
  const copyHit = html.match(FORBIDDEN_COPY_RE);
  assert(!copyHit, `${page}: forbidden third-party reference "${copyHit?.[0]}" found`);

  // Verify balanced <div> tags outside <script>/<pre>/<code> blocks so no stray closing tags break layout
  const htmlNoCode = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<pre\b[\s\S]*?<\/pre>/gi, '')
    .replace(/<code\b[\s\S]*?<\/code>/gi, '');
  const divOpens = (htmlNoCode.match(/<div\b/gi) || []).length;
  const divCloses = (htmlNoCode.match(/<\/div>/gi) || []).length;
  assert.equal(divOpens, divCloses, `${page}: unbalanced <div> tags (open=${divOpens}, close=${divCloses})`);

  // Verify full favicon suite tags exist on every page
  assert(html.includes('href="./favicon.ico"'), `${page}: missing favicon.ico link`);
  assert(html.includes('href="./assets/favicon-32.png"'), `${page}: missing favicon-32.png link`);
  assert(html.includes('href="./assets/favicon-16.png"'), `${page}: missing favicon-16.png link`);
  assert(html.includes('href="./assets/apple-touch-icon.png"'), `${page}: missing apple-touch-icon.png link`);
  assert(html.includes('assets/app-icon-default.png'), `${page}: missing default logo asset reference`);

  // Verify zero unrewritten relative .md links inside <a ... href="...">
  for (const anchorMatch of html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)) {
    const href = anchorMatch[1];
    if (/^(https?:|data:|mailto:|#)/.test(href)) continue;
    const cleanPath = href.split('#')[0].split('?')[0];
    assert(!cleanPath.endsWith('.md'), `${page}: unrewritten markdown link ${href}`);
  }

  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const href = match[1];
    if (/^(https?:|data:|mailto:)/.test(href)) continue;
    const [filePart, fragment] = href.split('#');
    const normalizedFile = filePart ? filePart.replace(/^\.\//, '').replace(/^\//, '') : page;
    const target = resolve(root, normalizedFile);
    assert(target.startsWith(root + '/'), `${page}: path escapes dist/: ${href}`);
    assert(existsSync(target), `${page}: broken local link ${href}`);
    if (fragment) {
      const targetHtml = readFileSync(target, 'utf8');
      const decoded = decodeURIComponent(fragment);
      assert(targetHtml.includes(`id="${decoded}"`), `${page}: missing anchor #${decoded} in ${normalizedFile}`);
    }
    links++;
  }
}

// Validate search-index.json and compliance copy across published JS/JSON assets
const searchIndexPath = `${root}/assets/search-index.json`;
assert(existsSync(searchIndexPath), 'Missing dist/assets/search-index.json');
const searchIndexRaw = readFileSync(searchIndexPath, 'utf8');
assert(!FORBIDDEN_COPY_RE.test(searchIndexRaw), 'dist/assets/search-index.json: forbidden third-party reference found');
const searchEntries = JSON.parse(searchIndexRaw);
assert(Array.isArray(searchEntries) && searchEntries.length > 0, 'search-index.json must be a non-empty array');
const indexedRoutes = new Set(searchEntries.map((entry) => entry.route));
for (const expectedRoute of EXPECTED_PAGES.filter((p) => p !== '404.html').map((p) => p.replace(/\.html$/, ''))) {
  assert(indexedRoutes.has(expectedRoute), `search-index.json missing route: ${expectedRoute}`);
}

for (const assetRel of ['assets/site.js', 'source.schema.json']) {
  const assetText = readFileSync(`${root}/${assetRel}`, 'utf8');
  const hit = assetText.match(FORBIDDEN_COPY_RE);
  assert(!hit, `dist/${assetRel}: forbidden third-party reference "${hit?.[0]}" found`);
}

// Validate all JSON fixtures and schemas
const jsonFiles = [
  'source.schema.json',
  'nas-webdav/source.json',
  'next/demo/sources.json',
];
for (const folder of ['examples', 'next', 'next/responses', 'next/demo/configs']) {
  for (const file of readdirSync(`${root}/${folder}`)) {
    if (file.endsWith('.json')) jsonFiles.push(`${folder}/${file}`);
  }
}
for (const relPath of jsonFiles) {
  const fullPath = `${root}/${relPath}`;
  assert(existsSync(fullPath), `Missing JSON file: ${relPath}`);
  JSON.parse(readFileSync(fullPath, 'utf8'));
}

// Validate ZIP kits (non-empty, integrity, allowlist & security exclusions)
for (const zipName of ['omniread-source-kit.zip', 'omniread-webdav-kit.zip']) {
  const zipPath = `${root}/${zipName}`;
  assert(existsSync(zipPath), `Missing ZIP kit: ${zipName}`);
  assert(statSync(zipPath).size > 0, `Empty ZIP kit: ${zipName}`);
}

const zipCheckScript = `
import json, sys, zipfile
for path, required in [
    (sys.argv[1], ['omniread-source-kit/ai-studio.md', 'omniread-source-kit/START_HERE.md']),
    (sys.argv[2], ['omniread-webdav-kit/nas.md', 'omniread-webdav-kit/nas-webdav/source.json']),
]:
    with zipfile.ZipFile(path, 'r') as zf:
        bad = zf.testzip()
        assert bad is None, f'{path}: corrupt zip member {bad}'
        names = zf.namelist()
        for req in required:
            assert req in names, f'{path}: missing required entry {req}'
        for name in names:
            base = name.rsplit('/', 1)[-1]
            assert base != '.env', f'{path}: forbidden .env file {name}'
            assert '/secrets/' not in ('/' + name), f'{path}: forbidden secrets entry {name}'
            assert 'implementation.md' not in name, f'{path}: forbidden implementation.md {name}'
            if name.endswith('.md') or name.endswith('source.schema.json'):
                text = zf.read(name).decode('utf-8', errors='ignore').lower()
                assert 'legado' not in text and 'sigma' not in text, f'{path}: forbidden reference in {name}'
print('zip-ok')
`;

const zipResult = execFileSync(
  'python3',
  ['-c', zipCheckScript, `${root}/omniread-source-kit.zip`, `${root}/omniread-webdav-kit.zip`],
  { encoding: 'utf8' }
).trim();
assert.equal(zipResult, 'zip-ok', 'ZIP verification failed');

console.log(
  `Checked ${actualPages.length} pages, ${links} local links/anchors, 6 logo/favicon assets, ${searchEntries.length} search index entries, ${jsonFiles.length} JSON files, and 2 ZIP kits.`
);
execFileSync('python3', ['scripts/check-public-demo.py'], { stdio: 'inherit' });
