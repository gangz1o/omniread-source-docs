import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { marked } from 'marked';

const NAV_GROUPS = [
  {
    id: 'overview',
    label: '概览',
    icon: 'compass',
    pages: [
      {
        route: 'index',
        file: 'README',
        title: '平台概览',
        description: '双轨书源体系总览：自定义书源规则引擎、OpenAPI v2 固定协议与 AI 写源工作台。',
      },
      {
        route: 'ai-studio',
        file: 'ai-studio',
        title: 'AI 写源工作台',
        description: '面向 ChatGPT / Claude / Codex / Cursor 的结构化提示词、引擎能力边界与排错模板。',
      },
    ],
  },
  {
    id: 'custom-source',
    label: '自定义书源',
    icon: 'layers',
    pages: [
      {
        route: 'rules',
        file: 'rules',
        title: '引擎与规则全参考',
        description: '完整字段模型、CSS / XPath / JSONPath / 正则 / JS 桥接与 AnalyzeUrl 请求选项。',
      },
      {
        route: 'media',
        file: 'media',
        title: '多媒介与扩展能力',
        description: '小说、有声书、漫画、文件下载与短剧（bookSourceType 0–4）、图片解密与章节购买。',
      },
      {
        route: 'authentication',
        file: 'authentication',
        title: '登录与交互表单',
        description: '动态 loginUi 表单、loginUrl / loginCheckJs、纯网页登录、源变量与原生令牌认证。',
      },
      {
        route: 'comments',
        file: 'comments',
        title: '评论与段评兼容',
        description: '标准 ruleReview 段评/章评协议与图片点击脚本评论兼容方案。',
      },
    ],
  },
  {
    id: 'openapi',
    label: 'OpenAPI v2 协议',
    icon: 'braces',
    pages: [
      {
        route: 'openapi-next',
        file: 'openapi-next',
        title: 'OpenAPI v2 规范',
        description: '固定 JSON 协议：单源多媒介聚合、Token 登录、独立账号后台与跨媒介评论弹幕。',
      },
      {
        route: 'server',
        file: 'server',
        title: '自建服务与联调',
        description: '运行本地 v1 / v2 演示服务、真机 HTTPS 反向代理与自有后端接口映射。',
      },
    ],
  },
  {
    id: 'tools',
    label: '工具与部署',
    icon: 'wrench',
    pages: [
      {
        route: 'downloads',
        file: null,
        title: '示例、在线体检与下载',
        description: '在线预览全部示例与 JSON Schema、浏览器书源快速体检器及离线开发者资料包。',
      },
      {
        route: 'validation',
        file: 'validation',
        title: '校验与发布',
        description: 'JSON Schema、booksource-check 静态校验、回归测试与真机验收清单。',
      },
      {
        route: 'nas',
        file: 'nas',
        title: 'NAS / WebDAV 接入',
        description: '原生 WebDAV 客户端与自建 WebDAV → TXT 书源桥接服务部署指南。',
      },
      {
        route: 'public-demo',
        file: 'public-demo',
        title: '公开示例书库',
        description: '直接导入原创短篇《云间小记》，验证在线阅读与同内容 TXT 本地导入。',
      },
    ],
  },
];

const TOP_NAV_TABS = [
  { label: '概览', href: 'index.html', routes: ['index'] },
  { label: '自定义书源', href: 'rules.html', routes: ['rules', 'media', 'authentication', 'comments'] },
  { label: 'OpenAPI v2', href: 'openapi-next.html', routes: ['openapi-next', 'server'] },
  { label: 'AI 写源', href: 'ai-studio.html', routes: ['ai-studio'] },
  { label: '示例与工具', href: 'downloads.html', routes: ['downloads', 'validation', 'nas'] },
  { label: '公开演示', href: 'public-demo.html', routes: ['public-demo'] },
];

const PAGES = NAV_GROUPS.flatMap((group) =>
  group.pages.map((page) => ({ ...page, groupLabel: group.label, groupId: group.id }))
);

const V1_EXAMPLES = [
  { key: 'novel', label: '小说书源', summary: '文本小说搜索、详情、目录与正文规则模板', path: 'examples/novel.json' },
  { key: 'comic', label: '漫画书源', summary: '多图分页漫画（bookSourceType: 2）模板', path: 'examples/comic.json' },
  { key: 'audio', label: '有声书源', summary: '音频流与候选资源解析（bookSourceType: 1）', path: 'examples/audio.json' },
  { key: 'video', label: '短剧书源', summary: '视频流与 Range 播放（omnireadMediaType / type 4）', path: 'examples/video.json' },
  { key: 'account', label: '账号密码登录', summary: 'v1 原生 omnireadLogin password 令牌交换', path: 'examples/account.json' },
  { key: 'key', label: 'API 密钥登录', summary: 'v1 原生 omnireadLogin apiKey 令牌交换', path: 'examples/key.json' },
];

const V2_CONFIGS = [
  { key: 'aggregate', label: '单源多媒介聚合', summary: '同一源同时声明小说、漫画、有声书与短剧多 Provider', path: 'next/aggregate.json' },
  { key: 'token', label: '直接 Token 登录', summary: '用户粘贴 Bearer Token 并经 sessionPath 校验', path: 'next/token.json' },
  { key: 'management', label: '独立账号后台', summary: '集成账号面板接口与独立非持久化管理 WebView', path: 'next/management.json' },
  { key: 'novel-comments', label: '小说段评 / 本章说', summary: '按段落与章节锚点返回只读评论与精选列表', path: 'next/novel-comments.json' },
  { key: 'comic-danmaku', label: '漫画页弹幕', summary: '归一化坐标 (x, y) 的漫画页弹幕与评论声明', path: 'next/comic-danmaku.json' },
  { key: 'audiobook-comments', label: '有声书时间点评论', summary: '基于 audioTime 毫秒窗口的听书评论流', path: 'next/audiobook-comments.json' },
  { key: 'demo-sources', label: '本机演示集合', summary: '配合 next/demo/server.py 直接在模拟器导入的 6 份配置', path: 'next/demo/sources.json' },
];

const SCHEMA_FILES = [
  { key: 'v1-schema', label: '自定义书源 / v1 JSON Schema', summary: '编辑器字段提示与结构校验（Draft 2020-12）', path: 'source.schema.json' },
  { key: 'v2-schema', label: 'OpenAPI v2 JSON Schema', summary: '严格校验 omniread 顶层声明块与社区/认证模型', path: 'next/source.schema.json' },
];

const NAS_FILES = [
  { key: 'nas-source', label: 'NAS / WebDAV 书源模板', summary: '配合 bridge.py 将 WebDAV TXT 目录接入书源', path: 'nas-webdav/source.json' },
];

const LANG_LABELS = {
  json: 'JSON',
  jsonc: 'JSON',
  js: 'JavaScript',
  javascript: 'JavaScript',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  http: 'HTTP',
  bash: 'Bash',
  sh: 'Shell',
  shell: 'Shell',
  zsh: 'Shell',
  html: 'HTML',
  xml: 'XML',
  css: 'CSS',
  yaml: 'YAML',
  yml: 'YAML',
  python: 'Python',
  py: 'Python',
  swift: 'Swift',
  text: '文本',
  plaintext: '文本',
  '': '代码',
};

// Crisp 16px Lucide-style monochrome inline SVGs (zero emojis in UI chrome)
const ICONS = {
  compass: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
  layers: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
  braces: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1"/><path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1"/></svg>',
  wrench: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>',
  search: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  arrowRight: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
  arrowLeft: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>',
  external: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>',
  download: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
  sparkles: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>',
  key: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>',
  film: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18"/><path d="M3 7.5h4"/><path d="M3 12h18"/><path d="M3 16.5h4"/><path d="M17 3v18"/><path d="M17 7.5h4"/><path d="M17 16.5h4"/></svg>',
  message: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  bookOpen: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
  sun: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/></svg>',
  moon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
  monitor: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8m-4-4v4"/></svg>',
  menu: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  chevronDown: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>',
};

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));

const stripTags = (html) => String(html).replace(/<[^>]*>/g, '');

const decodeEntities = (text) =>
  String(text)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

const slug = (text) => {
  const cleaned = decodeEntities(stripTags(text))
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
  return cleaned || 'section';
};

const wrapTok = (cls, raw) => `<span class="tok-${cls}">${escapeHtml(raw)}</span>`;

function highlightJson(code) {
  let out = '';
  let i = 0;
  const n = code.length;
  while (i < n) {
    const ch = code[i];
    if (ch === '/' && code[i + 1] === '/') {
      let j = i + 2;
      while (j < n && code[j] !== '\n') j++;
      out += wrapTok('cmt', code.slice(i, j));
      i = j;
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      while (j < n) {
        if (code[j] === '\\') {
          j += 2;
          continue;
        }
        if (code[j] === '"') {
          j++;
          break;
        }
        j++;
      }
      const raw = code.slice(i, j);
      let k = j;
      while (k < n && (code[k] === ' ' || code[k] === '\t')) k++;
      out += wrapTok(code[k] === ':' ? 'key' : 'str', raw);
      i = j;
      continue;
    }
    if ((ch >= '0' && ch <= '9') || (ch === '-' && code[i + 1] >= '0' && code[i + 1] <= '9')) {
      const m = code.slice(i).match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/);
      if (m) {
        out += wrapTok('num', m[0]);
        i += m[0].length;
        continue;
      }
    }
    if (ch === 't' || ch === 'f' || ch === 'n') {
      const m = code.slice(i).match(/^(?:true|false|null)\b/);
      if (m) {
        out += wrapTok('lit', m[0]);
        i += m[0].length;
        continue;
      }
    }
    if ('{}[]:,'.includes(ch)) {
      out += wrapTok('punc', ch);
      i++;
      continue;
    }
    out += escapeHtml(ch);
    i++;
  }
  return out;
}

const JS_KEYWORDS = new Set([
  'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'default',
  'delete', 'do', 'else', 'export', 'extends', 'finally', 'for', 'from', 'function',
  'if', 'import', 'in', 'instanceof', 'let', 'new', 'of', 'return', 'static', 'switch',
  'this', 'throw', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield',
]);
const JS_LITERALS = new Set(['true', 'false', 'null', 'undefined', 'NaN', 'Infinity']);
const JS_GLOBALS = new Set([
  'java', 'source', 'sourceApi', 'book', 'chapter', 'cookie', 'cache', 'infoMap',
  'Packages', 'CryptoJS', 'result', 'baseUrl', 'JSON', 'Math', 'RegExp', 'Date',
  'Object', 'Array', 'String', 'Number', 'Boolean', 'Error', 'Map', 'Set', 'URL',
  'console', 'encodeURIComponent', 'decodeURIComponent', 'parseInt', 'parseFloat',
]);

function highlightJs(code) {
  let out = '';
  let i = 0;
  const n = code.length;
  while (i < n) {
    const ch = code[i];
    if (ch === '/' && code[i + 1] === '/') {
      let j = i + 2;
      while (j < n && code[j] !== '\n') j++;
      out += wrapTok('cmt', code.slice(i, j));
      i = j;
      continue;
    }
    if (ch === '/' && code[i + 1] === '*') {
      let j = code.indexOf('*/', i + 2);
      j = j === -1 ? n : j + 2;
      out += wrapTok('cmt', code.slice(i, j));
      i = j;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      let j = i + 1;
      while (j < n) {
        if (code[j] === '\\') {
          j += 2;
          continue;
        }
        if (code[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      out += wrapTok('str', code.slice(i, j));
      i = j;
      continue;
    }
    if (ch >= '0' && ch <= '9') {
      const m = code.slice(i).match(/^(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/);
      if (m) {
        out += wrapTok('num', m[0]);
        i += m[0].length;
        continue;
      }
    }
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_' || ch === '$') {
      const m = code.slice(i).match(/^[A-Za-z_$][A-Za-z0-9_$]*/);
      if (m) {
        const word = m[0];
        if (JS_KEYWORDS.has(word)) out += wrapTok('kw', word);
        else if (JS_LITERALS.has(word)) out += wrapTok('lit', word);
        else if (JS_GLOBALS.has(word)) out += wrapTok('fn', word);
        else out += escapeHtml(word);
        i += word.length;
        continue;
      }
    }
    out += escapeHtml(ch);
    i++;
  }
  return out;
}

const BASH_CMDS = new Set([
  'python3', 'python', 'swift', 'npm', 'npx', 'node', 'curl', 'docker', 'git',
  'cd', 'cp', 'mv', 'rm', 'mkdir', 'ls', 'cat', 'echo', 'export', 'chmod', 'unzip',
]);

function highlightBash(code) {
  return code
    .split('\n')
    .map((line) => {
      if (/^\s*#/.test(line)) return wrapTok('cmt', line);
      let out = '';
      let i = 0;
      const n = line.length;
      let isFirstWord = true;
      while (i < n) {
        const ch = line[i];
        if (ch === '#' && (i === 0 || /\s/.test(line[i - 1]))) {
          out += wrapTok('cmt', line.slice(i));
          break;
        }
        if (ch === '"' || ch === "'") {
          const quote = ch;
          let j = i + 1;
          while (j < n) {
            if (quote === '"' && line[j] === '\\') {
              j += 2;
              continue;
            }
            if (line[j] === quote) {
              j++;
              break;
            }
            j++;
          }
          out += wrapTok('str', line.slice(i, j));
          i = j;
          isFirstWord = false;
          continue;
        }
        if (ch === '$') {
          const m = line.slice(i).match(/^\$(?:\{[^}]+\}|[A-Za-z_][A-Za-z0-9_]*)/);
          if (m) {
            out += wrapTok('fn', m[0]);
            i += m[0].length;
            isFirstWord = false;
            continue;
          }
        }
        if (ch === '-' && (i === 0 || /\s/.test(line[i - 1]))) {
          const m = line.slice(i).match(/^--?[A-Za-z0-9][A-Za-z0-9_-]*/);
          if (m) {
            out += wrapTok('key', m[0]);
            i += m[0].length;
            continue;
          }
        }
        if (/\s/.test(ch)) {
          out += ch;
          i++;
          continue;
        }
        const m = line.slice(i).match(/^[^\s"'#$]+/);
        if (m) {
          const token = m[0];
          if (isFirstWord && BASH_CMDS.has(token)) {
            out += wrapTok('kw', token);
          } else if (token === '&&' || token === '||' || token === '|' || token === '\\') {
            out += wrapTok('punc', token);
            if (token === '&&' || token === '||' || token === '|') isFirstWord = true;
            i += token.length;
            continue;
          } else {
            out += escapeHtml(token);
          }
          i += token.length;
          isFirstWord = false;
          continue;
        }
        out += escapeHtml(ch);
        i++;
      }
      return out;
    })
    .join('\n');
}

function highlightHttp(code) {
  const lines = code.split('\n');
  const out = [];
  let inBody = false;
  let bodyLines = [];
  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    if (inBody) {
      bodyLines.push(line);
      continue;
    }
    if (line.trim() === '' && idx > 0) {
      inBody = true;
      out.push('');
      continue;
    }
    const reqMatch = line.match(/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)(\s+)(\S+)(\s+HTTP\/[\d.]+)?$/);
    if (reqMatch) {
      out.push(
        wrapTok('kw', reqMatch[1]) +
          reqMatch[2] +
          wrapTok('str', reqMatch[3]) +
          (reqMatch[4] ? wrapTok('cmt', reqMatch[4]) : '')
      );
      continue;
    }
    const statusMatch = line.match(/^(HTTP\/[\d.]+)(\s+)(\d{3})(.*)$/);
    if (statusMatch) {
      out.push(
        wrapTok('cmt', statusMatch[1]) +
          statusMatch[2] +
          wrapTok('num', statusMatch[3]) +
          wrapTok('fn', statusMatch[4])
      );
      continue;
    }
    const headerMatch = line.match(/^([A-Za-z0-9-]+)(:\s*)(.*)$/);
    if (headerMatch) {
      out.push(wrapTok('key', headerMatch[1]) + wrapTok('punc', headerMatch[2]) + escapeHtml(headerMatch[3]));
      continue;
    }
    out.push(escapeHtml(line));
  }
  if (bodyLines.length > 0) {
    const rawBody = bodyLines.join('\n');
    const trimmed = rawBody.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      out.push(highlightJson(rawBody));
    } else {
      out.push(escapeHtml(rawBody));
    }
  }
  return out.join('\n');
}

function highlightHtml(code) {
  let out = '';
  let i = 0;
  const n = code.length;
  while (i < n) {
    if (code.startsWith('<!--', i)) {
      let j = code.indexOf('-->', i + 4);
      j = j === -1 ? n : j + 3;
      out += wrapTok('cmt', code.slice(i, j));
      i = j;
      continue;
    }
    if (code[i] === '<') {
      const m = code.slice(i).match(/^<\/?[A-Za-z][A-Za-z0-9:-]*/);
      if (m) {
        out += wrapTok('kw', m[0]);
        i += m[0].length;
        while (i < n && code[i] !== '>') {
          if (code[i] === '"' || code[i] === "'") {
            const q = code[i];
            let j = i + 1;
            while (j < n && code[j] !== q) j++;
            if (j < n) j++;
            out += wrapTok('str', code.slice(i, j));
            i = j;
            continue;
          }
          const attr = code.slice(i).match(/^[A-Za-z_:][A-Za-z0-9_.:-]*(?=\s*=)/);
          if (attr) {
            out += wrapTok('key', attr[0]);
            i += attr[0].length;
            continue;
          }
          out += escapeHtml(code[i]);
          i++;
        }
        if (i < n && code[i] === '>') {
          out += wrapTok('punc', '>');
          i++;
        }
        continue;
      }
    }
    out += escapeHtml(code[i]);
    i++;
  }
  return out;
}

function highlightCss(code) {
  let out = '';
  let i = 0;
  const n = code.length;
  while (i < n) {
    if (code[i] === '/' && code[i + 1] === '*') {
      let j = code.indexOf('*/', i + 2);
      j = j === -1 ? n : j + 2;
      out += wrapTok('cmt', code.slice(i, j));
      i = j;
      continue;
    }
    if (code[i] === '"' || code[i] === "'") {
      const q = code[i];
      let j = i + 1;
      while (j < n && code[j] !== q) j++;
      if (j < n) j++;
      out += wrapTok('str', code.slice(i, j));
      i = j;
      continue;
    }
    const prop = code.slice(i).match(/^(--?[A-Za-z0-9-]+|[a-z-]+)(?=\s*:)/);
    if (prop) {
      out += wrapTok('key', prop[0]);
      i += prop[0].length;
      continue;
    }
    const num = code.slice(i).match(/^#[0-9a-fA-F]{3,8}\b|^-?\d+(?:\.\d+)?(?:px|rem|em|%|vh|vw|ms|s|fr)?\b/);
    if (num) {
      out += wrapTok('num', num[0]);
      i += num[0].length;
      continue;
    }
    out += escapeHtml(code[i]);
    i++;
  }
  return out;
}

function highlightCode(code, lang) {
  const norm = (lang || '').trim().toLowerCase().split(/\s+/)[0];
  switch (norm) {
    case 'json':
    case 'jsonc':
      return highlightJson(code);
    case 'js':
    case 'javascript':
    case 'ts':
    case 'typescript':
      return highlightJs(code);
    case 'http':
      return highlightHttp(code);
    case 'bash':
    case 'sh':
    case 'shell':
    case 'zsh':
      return highlightBash(code);
    case 'html':
    case 'xml':
      return highlightHtml(code);
    case 'css':
      return highlightCss(code);
    default:
      return escapeHtml(code);
  }
}

function rewriteHref(rawHref) {
  if (!rawHref || /^(https?:|mailto:|data:|#)/.test(rawHref)) return rawHref;
  let href = rawHref.replace(/^\.\//, '');
  if (/^next\/demo\/README\.md(?:#.*)?$/.test(href)) {
    return 'server.html#openapi-v2-本地联调';
  }
  if (/^nas-webdav\/README\.md(?:#.*)?$/.test(href)) {
    return 'nas.html';
  }
  if (/^demo\/assets\/README\.md(?:#.*)?$/.test(href)) {
    return 'server.html';
  }
  href = href.replace(/^README\.md(#.*)?$/, 'index.html$1');
  href = href.replace(
    /^(ai-studio|rules|media|authentication|comments|openapi-next|server|validation|nas|public-demo)\.md(#.*)?$/,
    '$1.html$2'
  );
  return href;
}

function extractSearchEntries(page, htmlBody) {
  const entries = [];
  const sectionRegex = /<h([23])\s+id="([^"]+)">([\s\S]*?)<\/h\1>/g;
  const matches = [...htmlBody.matchAll(sectionRegex)];

  const extractSymbols = (fragment) => {
    const symbols = new Set();
    for (const m of fragment.matchAll(/<code[^>]*>([^<]{2,64})<\/code>/g)) {
      const sym = decodeEntities(m[1]).trim();
      if (sym && !/\s{2,}/.test(sym) && !sym.includes('\n')) {
        symbols.add(sym);
      }
      if (symbols.size >= 14) break;
    }
    return [...symbols];
  };

  const toSnippet = (fragment) =>
    decodeEntities(
      stripTags(
        fragment
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<pre[\s\S]*?<\/pre>/g, ' ')
      )
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 180);

  const leadFragment = matches.length ? htmlBody.slice(0, matches[0].index) : htmlBody;
  entries.push({
    route: page.route,
    pageTitle: page.title,
    group: page.groupLabel,
    id: '',
    heading: page.title,
    depth: 1,
    snippet: toSnippet(leadFragment) || page.description,
    symbols: extractSymbols(leadFragment),
  });

  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const depth = Number(m[1]);
    const id = m[2];
    const rawHeading = decodeEntities(stripTags(m[3]).replace(/#$/, '')).trim();
    const start = m.index + m[0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index : htmlBody.length;
    const slice = htmlBody.slice(start, end);
    entries.push({
      route: page.route,
      pageTitle: page.title,
      group: page.groupLabel,
      id,
      heading: rawHeading,
      depth,
      snippet: toSnippet(slice) || page.description,
      symbols: extractSymbols(m[3] + ' ' + slice),
    });
  }
  return entries;
}

function estimateReadingMinutes(htmlBody) {
  const cleaned = htmlBody
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const plain = decodeEntities(stripTags(cleaned)).replace(/\s+/g, '');
  return Math.max(1, Math.round(plain.length / 450));
}

const HERO_SNIPPETS = {
  custom: `{
  "bookSourceName": "云间小说示例",
  "bookSourceUrl": "https://demo.omniread.invalid",
  "bookSourceType": 0,
  "searchUrl": "/search?q={{key}}&p={{page}}",
  "exploreUrl": "精选::/discover?p={{page}}",
  "loginUi": [
    { "name": "账号", "type": "text" },
    { "name": "密码", "type": "password" }
  ],
  "ruleSearch": {
    "bookList": "$.items[*]",
    "name": "$.title",
    "author": "$.author",
    "bookUrl": "$.url"
  }
}`,
  v2: `{
  "bookSourceName": "云书阁多媒介聚合",
  "bookSourceUrl": "https://api.example.com",
  "omniread": {
    "version": 2,
    "apiBaseUrl": "https://api.example.com/v2/",
    "mediaTypes": ["novel", "comic", "audiobook"],
    "providers": [
      { "id": "main", "name": "主库", "mediaTypes": ["novel", "comic"] },
      { "id": "audio", "name": "有声", "mediaTypes": ["audiobook"] }
    ],
    "auth": {
      "method": "token",
      "sessionPath": "auth/session"
    }
  }
}`,
  prompt: `你是一名资深的云书阁（OmniRead）书源架构师。
请根据我提供的抓包样本，生成一份可直接导入的严格 UTF-8 JSON 书源：

1. 优先使用纯 CSS / XPath / JSONPath，仅在需要解密或动态签名时使用 @js:
2. 禁止引用未桥接的 Android / okhttp3 / BouncyCastle 类
3. 媒体资源头仅允许 Accept / Referer / User-Agent / Range
4. 完成后输出字段核对表与 booksource-check 校验建议`,
};

function buildHeroHtml() {
  return `
<section class="hero-stage" aria-labelledby="hero-title">
  <div class="hero-grid">
    <div class="hero-copy">
      <span class="hero-eyebrow">OMNIREAD OPENAPI PLATFORM</span>
      <h1 id="hero-title">云书阁开放平台</h1>
      <p class="hero-lead">双轨制书源接入体系：完整支持 <strong>自定义书源</strong> 规则引擎与 <strong>OpenAPI v2</strong> 固定 JSON 协议，配合 AI Agent 写源工作台，快速完成开发、校验与真机联调。</p>
      <div class="hero-actions">
        <a class="btn btn-yellow" href="ai-studio.html"><span>进入 AI 写源工作台</span>${ICONS.arrowRight}</a>
        <a class="btn btn-outline-light" href="downloads.html"><span>查看示例与体检</span></a>
      </div>
      <ul class="hero-specs" aria-label="平台核心规格">
        <li>${ICONS.check}<span>100+ JS 桥接方法</span></li>
        <li>${ICONS.check}<span>0–4 五类媒介支持</span></li>
        <li>${ICONS.check}<span>零依赖静态校验</span></li>
      </ul>
    </div>
    <div class="hero-preview" id="hero-preview">
      <div class="hero-preview-bar">
        <div class="hero-preview-tabs" role="tablist" aria-label="协议代码预览">
          <button type="button" role="tab" class="hero-tab is-active" aria-selected="true" data-hero-tab="custom">自定义书源</button>
          <button type="button" role="tab" class="hero-tab" aria-selected="false" data-hero-tab="v2">OpenAPI v2</button>
          <button type="button" role="tab" class="hero-tab" aria-selected="false" data-hero-tab="prompt">AI 提示词</button>
        </div>
        <button type="button" class="hero-copy-btn" id="hero-code-copy" aria-label="复制当前预览代码">${ICONS.copy}<span>复制</span></button>
      </div>
      <div class="hero-preview-body">
        <pre class="hero-code-panel is-active" data-hero-panel="custom"><code class="language-json">${highlightJson(HERO_SNIPPETS.custom)}</code></pre>
        <pre class="hero-code-panel" data-hero-panel="v2" hidden><code class="language-json">${highlightJson(HERO_SNIPPETS.v2)}</code></pre>
        <div class="hero-code-panel hero-prompt-panel" data-hero-panel="prompt" hidden>
          <pre><code class="language-prompt">${escapeHtml(HERO_SNIPPETS.prompt)}</code></pre>
          <div class="hero-prompt-foot">
            <span>共 6 套结构化提示词，覆盖抓包写源、v2 联调与自动排错</span>
            <a href="ai-studio.html">打开完整工作台 →</a>
          </div>
        </div>
      </div>
    </div>
  </div>
</section>

<section class="plan-section" aria-label="三大接入路线">
  <div class="plan-grid">
    <article class="plan-card plan-yellow">
      <div class="plan-head">
        <span class="plan-title">AI Agent 写源工作台</span>
        <span class="plan-tag">推荐首选</span>
      </div>
      <div class="plan-body">
        <div class="plan-metric">6 套即用 Prompt</div>
        <p class="plan-sub">适配 ChatGPT、Claude、Codex 与 Cursor，粘贴抓包即刻生成合法书源。</p>
        <ul class="plan-features">
          <li>${ICONS.check}<span>防幻觉引擎边界速查包</span></li>
          <li>${ICONS.check}<span>报错日志一键修复模板</span></li>
          <li>${ICONS.check}<span>支持自定义书源与 v2 双路线</span></li>
        </ul>
        <a class="btn btn-yellow btn-block" href="ai-studio.html"><span>打开提示词工作台</span>${ICONS.arrowRight}</a>
      </div>
    </article>

    <article class="plan-card plan-cyan">
      <div class="plan-head">
        <span class="plan-title">自定义书源引擎</span>
        <span class="plan-tag">路线 A</span>
      </div>
      <div class="plan-body">
        <div class="plan-metric">100+ JS APIs</div>
        <p class="plan-sub">完整支持规则解析引擎，覆盖 CSS / XPath / JSONPath、动态表单与加密图解密。</p>
        <ul class="plan-features">
          <li>${ICONS.check}<span>bookSourceType 0–4 全媒介</span></li>
          <li>${ICONS.check}<span>loginUi / exploreUrl 交互控件</span></li>
          <li>${ICONS.check}<span>QueryTTF、CryptoJS 与段评</span></li>
        </ul>
        <a class="btn btn-dark btn-block" href="rules.html"><span>阅读规则全参考</span>${ICONS.arrowRight}</a>
      </div>
    </article>

    <article class="plan-card plan-pink">
      <div class="plan-head">
        <span class="plan-title">OpenAPI v2 协议</span>
        <span class="plan-tag">路线 B</span>
      </div>
      <div class="plan-body">
        <div class="plan-metric">固定 JSON 协议</div>
        <p class="plan-sub">面向自建服务与聚合平台的现代化声明式接口，零脚本维护成本。</p>
        <ul class="plan-features">
          <li>${ICONS.check}<span>单源多媒介 Provider 聚合</span></li>
          <li>${ICONS.check}<span>Token 直连与独立账号后台</span></li>
          <li>${ICONS.check}<span>段评、漫画弹幕与听书评论</span></li>
        </ul>
        <a class="btn btn-dark btn-block" href="openapi-next.html"><span>阅读 OpenAPI v2 规范</span>${ICONS.arrowRight}</a>
      </div>
    </article>
  </div>
</section>

<section class="feature-strip" aria-label="核心专题入口">
  <a class="feature-tile" href="authentication.html">
    <span class="feature-icon feature-icon-yellow">${ICONS.key}</span>
    <strong>交互登录与认证</strong>
    <span>loginUi 表单、纯网页登录与 Token 会话管理</span>
  </a>
  <a class="feature-tile" href="media.html">
    <span class="feature-icon feature-icon-cyan">${ICONS.film}</span>
    <strong>多媒介与解密扩展</strong>
    <span>小说、漫画、有声书、短剧与加密图处理</span>
  </a>
  <a class="feature-tile" href="comments.html">
    <span class="feature-icon feature-icon-pink">${ICONS.message}</span>
    <strong>段评与漫画弹幕</strong>
    <span>ruleReview 原生段评与 v2 跨媒介评论协议</span>
  </a>
  <a class="feature-tile" href="public-demo.html">
    <span class="feature-icon feature-icon-mint">${ICONS.bookOpen}</span>
    <strong>公开示例书库</strong>
    <span>零部署导入《云间小记》，即刻实测在线阅读</span>
  </a>
</section>

<hr class="overview-divider">`;
}

function buildArtifactTable(items) {
  return `
<div class="table-scroll" tabindex="0" role="region" aria-label="可下载示例清单">
  <table class="artifact-table">
    <thead>
      <tr>
        <th>名称</th>
        <th>路径</th>
        <th>用途说明</th>
        <th class="col-action">下载</th>
      </tr>
    </thead>
    <tbody>
      ${items
        .map(
          (item) => `
      <tr>
        <td><strong>${escapeHtml(item.label)}</strong></td>
        <td><code>${escapeHtml(item.path)}</code></td>
        <td>${escapeHtml(item.summary)}</td>
        <td class="col-action"><a class="table-dl-link" href="${escapeHtml(item.path)}" download>${ICONS.download}<span>JSON</span></a></td>
      </tr>`
        )
        .join('')}
    </tbody>
  </table>
</div>`;
}

function buildDownloadsPage() {
  const inspectorCategories = [
    { id: 'v1', label: '自定义书源示例', items: V1_EXAMPLES },
    { id: 'v2', label: 'OpenAPI v2 配置', items: V2_CONFIGS },
    { id: 'schema', label: 'JSON Schema', items: SCHEMA_FILES },
    { id: 'nas', label: 'NAS / WebDAV', items: NAS_FILES },
  ];

  const inspectorPayload = inspectorCategories.map((cat) => ({
    id: cat.id,
    label: cat.label,
    items: cat.items.map((item) => {
      const raw = readFileSync(`content/${item.path}`, 'utf8');
      return {
        key: item.key,
        label: item.label,
        summary: item.summary,
        path: item.path,
        bytes: Buffer.byteLength(raw, 'utf8'),
        raw,
        highlighted: highlightJson(raw),
      };
    }),
  }));

  const safeJsonScript = JSON.stringify(inspectorPayload).replace(/<\/script/gi, '<\\/script');
  const firstCat = inspectorPayload[0];
  const firstItem = firstCat.items[0];

  const html = `
<section class="tool-section" aria-labelledby="linter">
  <h2 id="linter">在线书源 JSON 快速体检器<a class="anchor" href="#linter" aria-label="链接到此节">#</a></h2>
  <p>在浏览器本地完成结构与常见陷阱检查（数据不上传服务器），自动识别 <strong>自定义书源</strong> 与 <strong>OpenAPI v2 <code>omniread</code> 声明</strong>，在导入云书阁或运行 <code>booksource-check</code> 前快速排雷。</p>
  <div id="source-linter" class="tool-card">
    <div class="tool-card-head">
      <div class="tool-card-title">
        <span class="tool-badge tool-badge-yellow">LINTER</span>
        <strong>本地静态检查 · 零数据上传</strong>
      </div>
      <button type="button" class="btn btn-yellow btn-sm" id="linter-run-btn">${ICONS.check}<span>立即体检</span></button>
    </div>
    <div class="tool-card-body">
      <div class="linter-toolbar">
        <div class="linter-samples" role="group" aria-label="载入示例 JSON">
          <button type="button" class="pill-btn" data-sample="v1-novel">载入自定义书源示例</button>
          <button type="button" class="pill-btn" data-sample="v2-aggregate">载入 OpenAPI v2 聚合示例</button>
          <button type="button" class="pill-btn" data-sample="pitfall">载入常见错误示例</button>
          <button type="button" class="pill-btn" data-sample="clear">清空</button>
        </div>
      </div>
      <label class="sr-only" for="linter-input">粘贴书源 JSON 内容</label>
      <textarea id="linter-input" class="linter-textarea" rows="10" spellcheck="false" placeholder='粘贴单个书源 JSON 对象或数组 [...]，或点击上方「载入示例」立即体验…'></textarea>
      <div id="linter-output" class="linter-output" aria-live="polite">
        <p class="linter-placeholder">粘贴书源 JSON 后点击「立即体检」，即可检查必填字段、<code>bookSourceType 0–4</code>、OpenAPI v2 聚合约束以及常见 AI 写源陷阱。</p>
      </div>
    </div>
  </div>
</section>

<section class="tool-section" aria-labelledby="inspector">
  <h2 id="inspector">交互式示例与 Schema 浏览器<a class="anchor" href="#inspector" aria-label="链接到此节">#</a></h2>
  <p>无需下载即可在线查看并一键复制全部公开样例、OpenAPI v2 配置、JSON Schema 与 NAS 书源模板，也可直接送入上方体检器验证。</p>
  <div id="json-inspector" class="tool-card">
    <div class="tool-card-head inspector-head">
      <div class="inspector-tabs" role="tablist" aria-label="示例分类">
        ${inspectorPayload
          .map(
            (cat, idx) =>
              `<button type="button" role="tab" class="inspector-tab${idx === 0 ? ' is-active' : ''}" aria-selected="${idx === 0 ? 'true' : 'false'}" data-cat="${cat.id}">${escapeHtml(cat.label)}</button>`
          )
          .join('')}
      </div>
    </div>
    <div class="tool-card-body">
      <div class="inspector-pills" id="inspector-pills" role="group" aria-label="选择文件">
        ${firstCat.items
          .map(
            (item, idx) =>
              `<button type="button" class="pill-btn${idx === 0 ? ' is-active' : ''}" data-key="${escapeHtml(item.key)}">${escapeHtml(item.label)}</button>`
          )
          .join('')}
      </div>
      <div class="inspector-meta">
        <div class="inspector-meta-info">
          <strong id="inspector-title">${escapeHtml(firstItem.label)}</strong>
          <code id="inspector-path">${escapeHtml(firstItem.path)}</code>
          <p id="inspector-summary">${escapeHtml(firstItem.summary)}</p>
        </div>
        <div class="inspector-actions">
          <button type="button" class="pill-btn" id="inspector-lint-btn">送入体检器</button>
          <button type="button" class="pill-btn" id="inspector-copy-btn">${ICONS.copy}<span>复制 JSON</span></button>
          <a class="btn btn-yellow btn-sm" id="inspector-download-btn" href="${escapeHtml(firstItem.path)}" download>${ICONS.download}<span>下载文件</span></a>
        </div>
      </div>
      <div class="code-block inspector-code">
        <div class="code-block-header">
          <span class="code-lang">JSON · <span id="inspector-filename">${escapeHtml(firstItem.path)}</span></span>
          <span class="code-size" id="inspector-size">${(firstItem.bytes / 1024).toFixed(1)} KB</span>
        </div>
        <pre><code class="language-json" id="inspector-code">${firstItem.highlighted}</code></pre>
      </div>
    </div>
  </div>
  <script type="application/json" id="inspector-data">${safeJsonScript}</script>
</section>

<h2 id="v1-examples">自定义书源示例<a class="anchor" href="#v1-examples" aria-label="链接到此节">#</a></h2>
<p>无需部署即可体验 <a href="public-demo.html">公开示例书库（《云间小记》）</a> · <a href="public-demo/source.json" download>直接下载公开示例 source.json</a>。以下 6 份开发模板可将占位域名 <code>demo.omniread.invalid</code> 替换为你的真实服务地址后联调。</p>
${buildArtifactTable(V1_EXAMPLES)}

<h2 id="next-examples">OpenAPI v2 参考配置<a class="anchor" href="#next-examples" aria-label="链接到此节">#</a></h2>
<p>启动资料包中的 <code>next/demo/server.py</code> 后，可直接导入 <a href="next/demo/sources.json" download>本机模拟器演示集合（next/demo/sources.json）</a>；公开演示 Token 为 <code>omniread-demo-token</code>。正式接入前建议阅读 <a href="openapi-next.html">OpenAPI v2 规范</a> 与 <a href="server.html#openapi-v2-本地联调">本地联调指南</a>。</p>
${buildArtifactTable(V2_CONFIGS.filter((c) => c.key !== 'demo-sources'))}
<div class="btn-row">
  <a class="btn btn-secondary btn-sm" href="next/demo/sources.json" download>${ICONS.download}<span>下载本机演示集合 sources.json</span></a>
  <a class="btn btn-secondary btn-sm" href="next/source.schema.json" download>${ICONS.download}<span>下载 OpenAPI v2 Schema</span></a>
</div>

<h2 id="nas-kit">NAS / WebDAV 桥接示例<a class="anchor" href="#nas-kit" aria-label="链接到此节">#</a></h2>
<p>将自有 WebDAV 小说目录转换为支持令牌登录的 TXT 书源，包含 Python 桥接服务、Docker Compose 配置、书源模板与完整单元测试。</p>
<div class="btn-row">
  <a class="btn btn-yellow btn-sm" href="omniread-webdav-kit.zip" download>${ICONS.download}<span>下载 NAS 专用示例包</span></a>
  <a class="btn btn-secondary btn-sm" href="nas-webdav/source.json" download>${ICONS.download}<span>下载书源模板 JSON</span></a>
  <a class="btn btn-ghost btn-sm" href="nas.html"><span>阅读接入指南</span>${ICONS.arrowRight}</a>
</div>

<h2 id="schema">JSON Schema<a class="anchor" href="#schema" aria-label="链接到此节">#</a></h2>
<p>用于 VS Code / JetBrains 等编辑器中的自动补全、字段类型与必填项提示；配合 <a href="validation.html">校验与发布</a> 中的 <code>booksource-check</code> 与真机测试构成完整验证链路。</p>
<div class="btn-row">
  <a class="btn btn-secondary btn-sm" href="source.schema.json" download>${ICONS.download}<span>source.schema.json (自定义书源 / v1)</span></a>
  <a class="btn btn-secondary btn-sm" href="next/source.schema.json" download>${ICONS.download}<span>next/source.schema.json (OpenAPI v2)</span></a>
</div>

<h2 id="kit">完整开发者资料包<a class="anchor" href="#kit" aria-label="链接到此节">#</a></h2>
<p>离线包含全部公开 Markdown 规范与 AI 写源提示词（<code>ai-studio.md</code>）、6 份 v1 书源、6 份 v2 配置及 15 份标准响应夹具、双份 JSON Schema、NAS 桥接示例与 Python 3 本地演示服务（零第三方依赖）。</p>
<div class="btn-row">
  <a class="btn btn-yellow" href="omniread-source-kit.zip" download>${ICONS.download}<span>下载完整资料包 omniread-source-kit.zip</span></a>
</div>
<div class="code-block">
  <div class="code-block-header"><span class="code-lang">Bash</span><button type="button" class="code-copy-btn" aria-label="复制代码">${ICONS.copy}<span>复制</span></button></div>
  <pre><code class="language-bash">${highlightBash('unzip omniread-source-kit.zip && cd omniread-source-kit\n# 启动 OpenAPI v2 演示服务（http://127.0.0.1:8766/sources.json）\npython3 next/demo/server.py\n# 或启动 v1 演示服务（http://127.0.0.1:8765/sources.json）\npython3 demo/server.py')}</code></pre>
</div>
<div class="note">示例中的 <code>demo.omniread.invalid</code> 为 RFC 保留占位域名，无公网在线服务。静态 CLI 工具 <code>booksource-check</code> 随 APP 源码仓库提供，本资料包不包含预编译二进制。</div>
`;

  const toc = [
    { id: 'linter', label: '在线书源 JSON 快速体检器', depth: 2 },
    { id: 'inspector', label: '交互式示例与 Schema 浏览器', depth: 2 },
    { id: 'v1-examples', label: '自定义书源示例', depth: 2 },
    { id: 'next-examples', label: 'OpenAPI v2 参考配置', depth: 2 },
    { id: 'nas-kit', label: 'NAS / WebDAV 桥接示例', depth: 2 },
    { id: 'schema', label: 'JSON Schema', depth: 2 },
    { id: 'kit', label: '完整开发者资料包', depth: 2 },
  ];

  return { body: html, toc };
}

function renderSidebarNav(currentRoute) {
  return NAV_GROUPS.map(
    (group) => `
    <div class="nav-group">
      <div class="nav-group-label">${ICONS[group.icon] || ''}<span>${escapeHtml(group.label)}</span></div>
      <div class="nav-group-links">
        ${group.pages
          .map(
            (page) =>
              `<a href="${page.route}.html"${page.route === currentRoute ? ' aria-current="page"' : ''}>${escapeHtml(page.title)}</a>`
          )
          .join('')}
      </div>
    </div>`
  ).join('');
}

const HEAD_THEME_SCRIPT = `<script>(function(){try{var t=localStorage.getItem('omniread-docs-theme');if(t==='light'||t==='dark'){document.documentElement.dataset.theme=t;}}catch(e){}})();</script>`;

function iconLinks(prefix = './') {
  return [
    `<link rel="icon" href="${prefix}favicon.ico" sizes="any">`,
    `<link rel="icon" type="image/png" sizes="32x32" href="${prefix}assets/favicon-32.png">`,
    `<link rel="icon" type="image/png" sizes="16x16" href="${prefix}assets/favicon-16.png">`,
    `<link rel="apple-touch-icon" sizes="180x180" href="${prefix}assets/apple-touch-icon.png">`,
  ].join('\n  ');
}

function buildSearchModalHtml() {
  return `
<div class="search-modal" id="search-modal" role="dialog" aria-modal="true" aria-labelledby="search-modal-label" hidden>
  <div class="search-backdrop" data-search-close></div>
  <div class="search-dialog">
    <div class="search-input-row">
      <span class="search-icon">${ICONS.search}</span>
      <label id="search-modal-label" class="sr-only" for="search-input">搜索云书阁开放平台文档</label>
      <input id="search-input" type="search" autocomplete="off" spellcheck="false" placeholder="搜索文档、规则语法、API（如 java.ajax、loginUi、ContentRef）…">
      <button type="button" class="search-close-btn" data-search-close aria-label="关闭搜索">ESC</button>
    </div>
    <div class="search-results" id="search-results" role="listbox" aria-label="搜索结果"></div>
    <div class="search-footer">
      <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
      <span><kbd>↵</kbd> 跳转</span>
      <span><kbd>ESC</kbd> 关闭</span>
    </div>
  </div>
</div>`;
}

function buildHeaderHtml(currentRoute) {
  const navTabs = TOP_NAV_TABS.map((tab) => {
    const active = tab.routes.includes(currentRoute);
    return `<a class="top-nav-link${active ? ' is-active' : ''}" href="${tab.href}"${active ? ' aria-current="true"' : ''}>${escapeHtml(tab.label)}</a>`;
  }).join('');

  return `
<header class="topbar">
  <div class="topbar-inner">
    <div class="topbar-left">
      <a class="brand" href="index.html">
        <span class="brand-icon-wrap" aria-hidden="true">
          <img class="brand-mark brand-mark-light" src="assets/app-icon-default.png" width="28" height="28" alt="">
          <img class="brand-mark brand-mark-dark" src="assets/app-icon-default-dark.png" width="28" height="28" alt="">
        </span>
        <span class="brand-text">
          <strong>云书阁</strong>
          <span class="brand-badge">开放平台</span>
        </span>
      </a>
      <nav class="top-nav" aria-label="主栏目导航">${navTabs}</nav>
    </div>
    <div class="header-actions">
      <button type="button" class="search-trigger" id="search-trigger" aria-label="搜索文档（快捷键 ⌘K 或 /）">
        ${ICONS.search}
        <span class="search-trigger-label">搜索文档…</span>
        <kbd class="search-kbd" aria-hidden="true">⌘K</kbd>
      </button>
      <button type="button" class="theme-toggle-btn" id="theme-toggle" data-theme-mode="system" aria-label="切换外观主题（当前：跟随系统）" title="外观：跟随系统（点击切换）">
        <span class="theme-icon" data-theme-icon="system">${ICONS.monitor}</span>
        <span class="theme-icon" data-theme-icon="dark" hidden>${ICONS.moon}</span>
        <span class="theme-icon" data-theme-icon="light" hidden>${ICONS.sun}</span>
      </button>
      <a class="topbar-ext-link" href="https://www.omniread.org" target="_blank" rel="noopener noreferrer"><span>官网</span>${ICONS.external}</a>
      <button type="button" class="menu-toggle" aria-expanded="false" aria-controls="navigation" aria-label="打开文档导航">
        ${ICONS.menu}
        <span>目录</span>
      </button>
    </div>
  </div>
</header>`;
}

function enhanceInlineHttpBadges(html) {
  return html.replace(/<code>(GET|POST|PUT|PATCH|DELETE|HEAD)(\s+[^<]+)<\/code>/g, (_, method, rest) => {
    const cls = method.toLowerCase();
    return `<code class="http-inline"><span class="http-verb http-${cls}">${method}</span>${rest}</code>`;
  });
}

// 1. Clean dist/ before every build so no stale files ever remain.
const isCleanAssetPath = (src) => {
  const parts = src.split(/[\\/]/);
  return !parts.some((part) => part === '__pycache__' || part === '.DS_Store' || part.endsWith('.pyc'));
};

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
cpSync('assets', 'dist/assets', { recursive: true, filter: isCleanAssetPath });
cpSync('assets/favicon.ico', 'dist/favicon.ico');
cpSync('content/public-demo', 'dist/public-demo', { recursive: true, filter: isCleanAssetPath });
cpSync('content/examples', 'dist/examples', { recursive: true, filter: isCleanAssetPath });
cpSync('content/source.schema.json', 'dist/source.schema.json');
cpSync('content/next', 'dist/next', { recursive: true, filter: isCleanAssetPath });
mkdirSync('dist/nas-webdav', { recursive: true });
cpSync('content/nas-webdav/source.json', 'dist/nas-webdav/source.json');
execFileSync('python3', ['scripts/package-kits.py'], { stdio: 'inherit' });

const searchIndex = [];

for (let position = 0; position < PAGES.length; position++) {
  const page = PAGES[position];
  let toc = [];
  let body = '';

  if (page.file) {
    const renderer = new marked.Renderer();
    const seen = new Map();

    renderer.heading = function ({ tokens, depth }) {
      const htmlText = this.parser.parseInline(tokens);
      const plainText = decodeEntities(stripTags(htmlText)).trim();
      const base = slug(plainText);
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      const id = base + (count ? `-${count}` : '');
      if (depth === 2 || depth === 3) {
        toc.push({ id, label: plainText, depth });
      }
      return `<h${depth} id="${id}">${htmlText}<a class="anchor" href="#${id}" aria-label="链接到此节">#</a></h${depth}>\n`;
    };

    renderer.link = function ({ href, title, tokens }) {
      const targetHref = rewriteHref(href || '');
      const download = /(?:\.json|\.zip)$/.test(targetHref) && !/^https?:/.test(targetHref) ? ' download' : '';
      const external = /^https?:/.test(targetHref) ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `<a href="${escapeHtml(targetHref)}"${download}${external}${title ? ` title="${escapeHtml(title)}"` : ''}>${this.parser.parseInline(tokens)}</a>`;
    };

    renderer.code = function ({ text, lang }) {
      const normLang = (lang || '').trim().toLowerCase().split(/\s+/)[0];
      if (normLang === 'prompt') {
        const charCount = text.trim().length;
        const lineCount = text.split('\n').length;
        const collapsible = lineCount > 14 || charCount > 520;
        return `<div class="prompt-card${collapsible ? ' is-collapsible is-collapsed' : ''}"><div class="prompt-card-header"><div class="prompt-card-title"><span class="prompt-badge">PROMPT</span><span class="prompt-meta">${charCount.toLocaleString('zh-CN')} 字</span></div><div class="prompt-card-actions">${collapsible ? `<button type="button" class="prompt-toggle-btn" data-prompt-toggle aria-expanded="false">${ICONS.chevronDown}<span>展开全部</span></button>` : ''}<button type="button" class="prompt-copy-btn" aria-label="复制提示词">${ICONS.copy}<span>复制提示词</span></button></div></div><div class="prompt-body"><pre class="prompt-pre"><code class="language-prompt">${escapeHtml(text)}</code></pre></div></div>\n`;
      }
      const label = LANG_LABELS[normLang] || (normLang ? normLang.toUpperCase() : '代码');
      const highlighted = highlightCode(text, normLang);
      return `<div class="code-block"><div class="code-block-header"><span class="code-lang">${escapeHtml(label)}</span><button type="button" class="code-copy-btn" aria-label="复制代码">${ICONS.copy}<span>复制</span></button></div><pre><code class="language-${escapeHtml(normLang || 'text')}">${highlighted}</code></pre></div>\n`;
    };

    let md = readFileSync(`content/${page.file}.md`, 'utf8');
    // Remove top H1 (rendered in page header/hero) and back-to-index boilerplate if present.
    md = md.replace(/^# .+\n+/, '').replace(/^返回 \[[^\]]+\]\(README\.md\)。?\s*/m, '');
    // Always strip any internal implementation.md references if ever present.
    md = md.replace(/^.*implementation\.md.*\n?/gm, '');
    // Adjust iOS-repo paths for standalone developer kit instructions.
    if (page.route === 'server' || page.route === 'openapi-next') {
      md = md
        .replaceAll('docs/book-source/next/demo/', 'next/demo/')
        .replaceAll('docs/book-source/demo/', 'demo/');
    }
    body = marked.parse(md, { renderer, gfm: true });
    body = enhanceInlineHttpBadges(body);

    // Ensure server.html always provides #openapi-v2-本地联调 anchor for rewritten next/demo/README.md links.
    if (page.route === 'server' && !body.includes('id="openapi-v2-本地联调"')) {
      const v2HeadingMatch = body.match(/<h[23]\s+id="[^"]*v2[^"]*">/i);
      if (v2HeadingMatch) {
        body = body.replace(
          v2HeadingMatch[0],
          `<span id="openapi-v2-本地联调" class="anchor-alias" aria-hidden="true"></span>${v2HeadingMatch[0]}`
        );
      } else {
        body = `<span id="openapi-v2-本地联调" class="anchor-alias" aria-hidden="true"></span>\n` + body;
      }
    }
  } else {
    const built = buildDownloadsPage();
    body = built.body;
    toc = built.toc;
  }

  body = body.replace(
    /<table>([\s\S]*?)<\/table>/g,
    '<div class="table-scroll" tabindex="0" role="region" aria-label="数据参考表，可横向滚动"><table>$1</table></div>'
  );

  searchIndex.push(...extractSearchEntries(page, body));

  const previous = PAGES[position - 1];
  const next = PAGES[position + 1];
  const readingMinutes = estimateReadingMinutes(body);
  const promptCardCount = (body.match(/class="prompt-card(?:\s|")/g) || []).length;
  const readingMetaLabel =
    page.route === 'downloads'
      ? '交互式工具与资料'
      : page.route === 'ai-studio' && promptCardCount > 0
        ? `含 ${promptCardCount} 套即用提示词`
        : `约 ${readingMinutes} 分钟阅读`;
  const pageTitleTag =
    page.route === 'index'
      ? '云书阁开放平台 · OmniRead Developer'
      : `${page.title} · 云书阁开放平台`;

  const topSection =
    page.route === 'index'
      ? buildHeroHtml()
      : `<div class="page-heading">
          <div class="page-meta-row">
            <span class="group-pill">${escapeHtml(page.groupLabel)}</span>
            <span class="breadcrumb-sep" aria-hidden="true">/</span>
            <span class="breadcrumb-current">${escapeHtml(page.title)}</span>
            <span class="reading-meta">${escapeHtml(readingMetaLabel)}</span>
          </div>
          <h1>${escapeHtml(page.title)}</h1>
          <p class="description">${escapeHtml(page.description)}</p>
        </div>`;

  const tocHtml = toc.length
    ? toc
        .map(
          (item) =>
            `<a class="toc-link${item.depth === 3 ? ' toc-h3' : ''}" href="#${item.id}" data-toc-id="${item.id}">${escapeHtml(item.label)}</a>`
        )
        .join('')
    : '<p class="toc-empty">本页无二级目录</p>';

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>${escapeHtml(pageTitleTag)}</title>
  <meta name="description" content="${escapeHtml(page.description)}">
  ${HEAD_THEME_SCRIPT}
  ${iconLinks('./')}
  <link rel="stylesheet" href="assets/site.css">
  <script src="assets/site.js" defer></script>
</head>
<body class="page-${page.route}">
  <a class="skip" href="#main">跳到正文</a>
  ${buildHeaderHtml(page.route)}
  <div class="sidebar-backdrop" id="sidebar-backdrop" hidden></div>
  <div class="layout">
    <aside class="sidebar" id="navigation" aria-label="侧边导航">
      <nav aria-label="文档导航">
        ${renderSidebarNav(page.route)}
      </nav>
    </aside>
    <main id="main" tabindex="-1">
      ${topSection}
      <article class="doc-article">${body}</article>
      <nav class="page-nav" aria-label="相邻文档">
        ${
          previous
            ? `<a class="page-nav-link" href="${previous.route}.html"><small>上一页 · ${escapeHtml(previous.groupLabel)}</small><span>${ICONS.arrowLeft}<em>${escapeHtml(previous.title)}</em></span></a>`
            : '<span></span>'
        }
        ${
          next
            ? `<a class="page-nav-link next" href="${next.route}.html"><small>下一页 · ${escapeHtml(next.groupLabel)}</small><span><em>${escapeHtml(next.title)}</em>${ICONS.arrowRight}</span></a>`
            : '<span></span>'
        }
      </nav>
      <footer class="site-footer">
        <div class="footer-brand">
          <strong>云书阁开放平台 · OmniRead Developer</strong>
          <span>自定义书源引擎 · OpenAPI v2 协议 · AI Agent 写源工作台</span>
        </div>
        <div class="footer-links">
          <a href="https://www.omniread.org" target="_blank" rel="noopener noreferrer">官网</a>
          <a href="validation.html">校验与发布</a>
          <a href="public-demo.html">公开示例书库</a>
        </div>
      </footer>
    </main>
    <aside class="toc" aria-label="本页目录">
      <div class="toc-label">本页目录</div>
      <nav class="toc-nav" aria-label="本页章节">${tocHtml}</nav>
    </aside>
  </div>
  ${buildSearchModalHtml()}
  <span id="copy-status" class="sr-only" role="status" aria-live="polite"></span>
</body>
</html>`;

  writeFileSync(`dist/${page.route}.html`, html);
}

writeFileSync('dist/assets/search-index.json', JSON.stringify(searchIndex));

// Relative-path 404.html that works on local dev, GitHub Pages subpath, and custom domains.
writeFileSync(
  'dist/404.html',
  `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>页面未找到 · 云书阁开放平台</title>
  ${HEAD_THEME_SCRIPT}
  ${iconLinks('./')}
  <link rel="stylesheet" href="./assets/site.css">
</head>
<body class="page-404">
  <main class="not-found">
    <div class="not-found-card">
      <img class="not-found-logo" src="./assets/app-icon-default.png" width="52" height="52" alt="云书阁">
      <span class="hero-eyebrow">404 · NOT FOUND</span>
      <h1>页面未找到</h1>
      <p>你访问的文档地址可能已移动或拼写有误。可以从平台概览或 AI 写源工作台重新开始。</p>
      <div class="hero-actions">
        <a class="btn btn-yellow" href="./index.html">返回平台概览</a>
        <a class="btn btn-secondary" href="./ai-studio.html">AI 写源工作台</a>
        <a class="btn btn-secondary" href="./downloads.html">示例与在线体检</a>
      </div>
    </div>
  </main>
</body>
</html>`
);

console.log(
  `Generated ${PAGES.length} documentation pages + 404.html, favicon.ico, search index (${searchIndex.length} entries), examples, schemas and developer kits.`
);
