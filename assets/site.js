(() => {
  const THEME_KEY = 'omniread-docs-theme';
  const copyStatusEl = document.getElementById('copy-status');

  const announce = (msg) => {
    if (copyStatusEl) copyStatusEl.textContent = msg;
  };

  const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[ch]));

  const copyText = async (text) => {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return;
      } catch {
        // Fallback to hidden textarea when Clipboard API permission is denied
      }
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  };

  // 1. Single-Icon Theme Cycle Button (system -> dark -> light -> system)
  const themeToggleBtn = document.getElementById('theme-toggle');
  const THEME_CYCLE = ['system', 'dark', 'light'];
  const THEME_LABELS = {
    system: '外观：跟随系统（点击切换深色）',
    dark: '外观：深色模式（点击切换浅色）',
    light: '外观：浅色模式（点击切换跟随系统）',
  };

  const applyTheme = (mode, persist) => {
    const valid = mode === 'light' || mode === 'dark' ? mode : 'system';
    if (valid === 'system') {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = valid;
    }
    if (persist) {
      try {
        if (valid === 'system') localStorage.removeItem(THEME_KEY);
        else localStorage.setItem(THEME_KEY, valid);
      } catch {
        // ignore storage errors
      }
    }
    if (themeToggleBtn) {
      themeToggleBtn.dataset.themeMode = valid;
      themeToggleBtn.setAttribute('aria-label', THEME_LABELS[valid]);
      themeToggleBtn.setAttribute('title', THEME_LABELS[valid]);
      themeToggleBtn.querySelectorAll('[data-theme-icon]').forEach((iconEl) => {
        iconEl.hidden = iconEl.dataset.themeIcon !== valid;
      });
    }
  };

  let initialTheme = 'system';
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') initialTheme = saved;
  } catch {
    // ignore storage errors
  }
  applyTheme(initialTheme, false);

  themeToggleBtn?.addEventListener('click', () => {
    const current = themeToggleBtn.dataset.themeMode || 'system';
    const next = THEME_CYCLE[(THEME_CYCLE.indexOf(current) + 1) % THEME_CYCLE.length];
    applyTheme(next, true);
    announce(THEME_LABELS[next]);
  });

  // 2. Mobile Navigation Drawer
  const menuBtn = document.querySelector('.menu-toggle');
  const sidebar = document.getElementById('navigation');
  const sidebarBackdrop = document.getElementById('sidebar-backdrop');

  const setDrawerOpen = (open) => {
    if (!menuBtn || !sidebar) return;
    menuBtn.setAttribute('aria-expanded', String(open));
    sidebar.classList.toggle('is-open', open);
    if (sidebarBackdrop) sidebarBackdrop.hidden = !open;
  };

  menuBtn?.addEventListener('click', () => {
    const isOpen = menuBtn.getAttribute('aria-expanded') === 'true';
    setDrawerOpen(!isOpen);
  });
  sidebarBackdrop?.addEventListener('click', () => setDrawerOpen(false));
  sidebar?.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => setDrawerOpen(false));
  });

  // 3. Copy Buttons (code blocks + prompt cards + hero code preview)
  const CHECK_SVG =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

  const bindCopyButton = (button, getText, defaultLabel, copiedLabel, statusMsg) => {
    const originalHtml = button.innerHTML;
    let resetTimer = null;
    button.addEventListener('click', async () => {
      if (resetTimer) window.clearTimeout(resetTimer);
      try {
        await copyText(getText());
        button.classList.add('is-copied');
        button.innerHTML = `${CHECK_SVG}<span>${escapeHtml(copiedLabel)}</span>`;
        announce(statusMsg);
      } catch {
        button.textContent = '请手动复制';
        announce('复制失败，请手动选中复制');
      }
      resetTimer = window.setTimeout(() => {
        button.classList.remove('is-copied');
        button.innerHTML = originalHtml || escapeHtml(defaultLabel);
      }, 1800);
    });
  };

  document.querySelectorAll('.code-block').forEach((block) => {
    const btn = block.querySelector('.code-copy-btn');
    const codeEl = block.querySelector('pre code');
    if (btn && codeEl) {
      bindCopyButton(btn, () => codeEl.textContent || '', '复制', '已复制', '代码已复制');
    }
  });

  document.querySelectorAll('.prompt-card').forEach((card) => {
    const btn = card.querySelector('.prompt-copy-btn');
    const codeEl = card.querySelector('pre code');
    if (btn && codeEl) {
      bindCopyButton(btn, () => codeEl.textContent || '', '复制提示词', '已复制', '提示词已复制');
    }
    const toggleBtn = card.querySelector('[data-prompt-toggle]');
    toggleBtn?.addEventListener('click', () => {
      const collapsed = card.classList.toggle('is-collapsed');
      toggleBtn.setAttribute('aria-expanded', String(!collapsed));
      const labelEl = toggleBtn.querySelector('span');
      if (labelEl) labelEl.textContent = collapsed ? '展开全部' : '收起';
    });
  });

  // 3B. Landing Hero Live Code Preview Tabs
  const heroPreview = document.getElementById('hero-preview');
  if (heroPreview) {
    const tabs = [...heroPreview.querySelectorAll('[data-hero-tab]')];
    const panels = [...heroPreview.querySelectorAll('[data-hero-panel]')];
    const heroCopyBtn = document.getElementById('hero-code-copy');

    const activateHeroTab = (id) => {
      tabs.forEach((tab) => {
        const active = tab.dataset.heroTab === id;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', String(active));
      });
      panels.forEach((panel) => {
        const active = panel.dataset.heroPanel === id;
        panel.classList.toggle('is-active', active);
        panel.hidden = !active;
      });
    };

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => activateHeroTab(tab.dataset.heroTab));
    });

    if (heroCopyBtn) {
      bindCopyButton(
        heroCopyBtn,
        () => {
          const activePanel = panels.find((p) => !p.hidden);
          return activePanel?.querySelector('code')?.textContent || '';
        },
        '复制',
        '已复制',
        '示例代码已复制'
      );
    }
  }

  // 4. Right-Hand TOC Scroll-Spy (H2 + H3)
  const tocLinks = [...document.querySelectorAll('.toc-link[data-toc-id]')];
  if (tocLinks.length > 0 && 'IntersectionObserver' in window) {
    const tocMap = new Map(tocLinks.map((a) => [a.dataset.tocId, a]));
    const headings = tocLinks
      .map((a) => document.getElementById(a.dataset.tocId || ''))
      .filter(Boolean);

    const setActiveToc = (id) => {
      tocLinks.forEach((a) => a.classList.toggle('is-active', a.dataset.tocId === id));
      const active = tocMap.get(id);
      if (active) {
        active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    };

    if (headings[0]) setActiveToc(headings[0].id);

    const visibleIds = new Set();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) visibleIds.add(entry.target.id);
          else visibleIds.delete(entry.target.id);
        });
        const firstVisible = headings.find((h) => visibleIds.has(h.id));
        if (firstVisible) {
          setActiveToc(firstVisible.id);
        } else {
          let current = headings[0];
          for (const h of headings) {
            if (h.getBoundingClientRect().top <= 120) current = h;
          }
          if (current) setActiveToc(current.id);
        }
      },
      { rootMargin: '-84px 0px -65% 0px', threshold: 0 }
    );
    headings.forEach((h) => observer.observe(h));
  }

  // 5. Full-Site Instant Search Modal (Cmd+K / Ctrl+K / /)
  const searchTrigger = document.getElementById('search-trigger');
  const searchModal = document.getElementById('search-modal');
  const searchInput = document.getElementById('search-input');
  const searchResultsEl = document.getElementById('search-results');
  let searchData = null;
  let searchLoading = false;
  let activeResultIndex = -1;
  let lastFocusedEl = null;

  const isTypingElement = (el) => {
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  };

  const highlightTerms = (text, tokens) => {
    let escaped = escapeHtml(text);
    for (const tok of tokens) {
      if (tok.length < 1) continue;
      const re = new RegExp(`(${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
      escaped = escaped.replace(re, '<mark>$1</mark>');
    }
    return escaped;
  };

  const renderSearchResults = (query) => {
    if (!searchResultsEl) return;
    if (!searchData) {
      searchResultsEl.innerHTML = '<div class="search-empty">正在载入全站索引…</div>';
      return;
    }
    const trimmed = query.trim();
    const tokens = trimmed.toLowerCase().split(/\s+/).filter(Boolean);

    let matches;
    if (tokens.length === 0) {
      matches = searchData.filter((entry) => entry.depth === 1).slice(0, 12);
    } else {
      matches = searchData
        .map((entry) => {
          const headingLower = entry.heading.toLowerCase();
          const titleLower = entry.pageTitle.toLowerCase();
          const snippetLower = entry.snippet.toLowerCase();
          const symbolsLower = (entry.symbols || []).map((s) => s.toLowerCase());
          let score = 0;

          for (const tok of tokens) {
            let tokenMatched = false;
            if (symbolsLower.some((s) => s === tok)) {
              score += 120;
              tokenMatched = true;
            } else if (symbolsLower.some((s) => s.includes(tok))) {
              score += 75;
              tokenMatched = true;
            }
            if (headingLower.includes(tok)) {
              score += headingLower === tok ? 100 : 60;
              tokenMatched = true;
            }
            if (titleLower.includes(tok)) {
              score += 35;
              tokenMatched = true;
            }
            if (snippetLower.includes(tok)) {
              score += 15;
              tokenMatched = true;
            }
            if (!tokenMatched) return null;
          }
          if (entry.depth === 1) score += 8;
          return { entry, score };
        })
        .filter(Boolean)
        .sort((a, b) => b.score - a.score)
        .slice(0, 16)
        .map((item) => item.entry);
    }

    if (matches.length === 0) {
      searchResultsEl.innerHTML = `<div class="search-empty">未找到与「${escapeHtml(trimmed)}」相关的文档内容</div>`;
      activeResultIndex = -1;
      return;
    }

    searchResultsEl.innerHTML = matches
      .map((entry, idx) => {
        const href = `${entry.route}.html${entry.id ? '#' + encodeURIComponent(entry.id) : ''}`;
        const meta = entry.id ? `${entry.group} · ${entry.pageTitle}` : entry.group;
        return `<a class="search-result-item${idx === 0 ? ' is-selected' : ''}" role="option" aria-selected="${idx === 0 ? 'true' : 'false'}" href="${href}">
          <div class="search-result-head">
            <span class="search-result-title">${highlightTerms(entry.heading, tokens)}</span>
            <span class="search-result-meta">${escapeHtml(meta)}</span>
          </div>
          <div class="search-result-snippet">${highlightTerms(entry.snippet, tokens)}</div>
        </a>`;
      })
      .join('');
    activeResultIndex = 0;
  };

  const ensureSearchIndex = async () => {
    if (searchData || searchLoading) return;
    searchLoading = true;
    try {
      const res = await fetch('assets/search-index.json');
      if (res.ok) searchData = await res.json();
    } catch {
      searchData = [];
    } finally {
      searchLoading = false;
      renderSearchResults(searchInput?.value || '');
    }
  };

  const openSearch = () => {
    if (!searchModal || !searchInput) return;
    lastFocusedEl = document.activeElement;
    searchModal.hidden = false;
    searchInput.focus();
    searchInput.select();
    ensureSearchIndex();
    renderSearchResults(searchInput.value);
  };

  const closeSearch = () => {
    if (!searchModal) return;
    searchModal.hidden = true;
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
    }
  };

  const moveSelection = (delta) => {
    if (!searchResultsEl) return;
    const items = [...searchResultsEl.querySelectorAll('.search-result-item')];
    if (items.length === 0) return;
    activeResultIndex = (activeResultIndex + delta + items.length) % items.length;
    items.forEach((item, idx) => {
      const selected = idx === activeResultIndex;
      item.classList.toggle('is-selected', selected);
      item.setAttribute('aria-selected', String(selected));
      if (selected) item.scrollIntoView({ block: 'nearest' });
    });
  };

  searchTrigger?.addEventListener('click', openSearch);
  searchModal?.querySelectorAll('[data-search-close]').forEach((el) => {
    el.addEventListener('click', closeSearch);
  });
  searchInput?.addEventListener('input', () => renderSearchResults(searchInput.value));
  searchInput?.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveSelection(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveSelection(-1);
    } else if (event.key === 'Enter') {
      const selected = searchResultsEl?.querySelector('.search-result-item.is-selected');
      if (selected) {
        event.preventDefault();
        window.location.href = selected.getAttribute('href') || 'index.html';
        closeSearch();
      }
    }
  });

  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (searchModal?.hidden) openSearch();
      else closeSearch();
      return;
    }
    if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !isTypingElement(document.activeElement)) {
      event.preventDefault();
      openSearch();
      return;
    }
    if (event.key === 'Escape') {
      if (searchModal && !searchModal.hidden) {
        event.preventDefault();
        closeSearch();
      } else if (menuBtn?.getAttribute('aria-expanded') === 'true') {
        setDrawerOpen(false);
        menuBtn.focus();
      }
    }
  });

  // 6. Downloads Page: Interactive JSON Inspector + Browser Quick Linter
  const inspectorDataEl = document.getElementById('inspector-data');
  const linterInput = document.getElementById('linter-input');
  const linterOutput = document.getElementById('linter-output');
  const linterRunBtn = document.getElementById('linter-run-btn');

  let inspectorCategories = [];
  if (inspectorDataEl) {
    try {
      inspectorCategories = JSON.parse(inspectorDataEl.textContent || '[]');
    } catch {
      inspectorCategories = [];
    }
  }

  const findInspectorRaw = (catId, key) => {
    const cat = inspectorCategories.find((c) => c.id === catId);
    return cat?.items.find((i) => i.key === key)?.raw || '';
  };

  // 6A. Client-Side Source Quick Linter
  const V2_ALLOWED_TOP_KEYS = new Set([
    '$schema',
    'bookSourceName',
    'bookSourceUrl',
    'bookSourceVersion',
    'enabled',
    'omniread',
  ]);
  const V2_MEDIA_TYPES = new Set(['novel', 'comic', 'audiobook', 'video']);
  const RELATIVE_PATH_RE = /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/;
  const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

  const parseCleanUrl = (value) => {
    if (typeof value !== 'string' || !value.trim()) return null;
    try {
      const u = new URL(value.trim());
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      return u;
    } catch {
      return null;
    }
  };

  const lintBookSourceJson = (rawText) => {
    const issues = [];
    const add = (level, title, detail) => issues.push({ level, title, detail });

    const trimmed = rawText.trim();
    if (!trimmed) {
      return { parsed: false, issues: [{ level: 'error', title: '输入为空', detail: '请先粘贴书源 JSON，或点击上方「载入示例」。' }] };
    }

    const byteLen = new TextEncoder().encode(trimmed).length;
    if (byteLen > 32 * 1024 * 1024) {
      add('error', '文件体积超过 32 MiB 上限', `当前约 ${(byteLen / 1024 / 1024).toFixed(2)} MiB，云书阁单次导入上限为 32 MiB。`);
    }

    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      add('error', 'JSON 语法解析失败', `${err.message}。请检查多余逗号、未转义引号或截断的括号。`);
      return { parsed: false, issues };
    }

    let items;
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) {
        add('error', '书源数组为空', '顶层数组至少需要包含 1 个书源对象。');
        return { parsed: true, issues };
      }
      if (parsed.length > 5000) {
        add('error', '书源数量超过 5,000 上限', `当前包含 ${parsed.length} 条，单次导入最多支持 5,000 条。`);
      }
      items = parsed;
    } else if (parsed && typeof parsed === 'object') {
      items = [parsed];
    } else {
      add('error', '顶层结构无效', '书源 JSON 顶层必须是单个对象 `{...}` 或对象数组 `[...]`。');
      return { parsed: true, issues };
    }

    const seenUrls = new Map();
    const modes = [];

    items.forEach((item, index) => {
      const prefix = items.length > 1 ? `[#${index + 1}] ` : '';
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        add('error', `${prefix}条目不是 JSON 对象`, '数组中的每一项都必须是书源对象。');
        return;
      }

      const name = typeof item.bookSourceName === 'string' ? item.bookSourceName.trim() : '';
      const rawUrl = typeof item.bookSourceUrl === 'string' ? item.bookSourceUrl.trim() : '';

      if (!name) add('error', `${prefix}缺少 bookSourceName`, '必须提供非空字符串作为书源名称。');
      const sourceUrl = parseCleanUrl(rawUrl);
      if (!rawUrl) {
        add('error', `${prefix}缺少 bookSourceUrl`, '必须提供有效的 http:// 或 https:// 根地址作为唯一标识。');
      } else if (!sourceUrl) {
        add('error', `${prefix}bookSourceUrl 格式无效`, `当前值「${rawUrl}」不是合法的 HTTP(S) URL。`);
      } else {
        if (sourceUrl.username || sourceUrl.password || sourceUrl.search || sourceUrl.hash) {
          add('warn', `${prefix}bookSourceUrl 包含查询/锚点或认证信息`, '建议使用干净的站点根 URL（不含 query、fragment 与 userinfo）。');
        }
        const key = rawUrl.toLowerCase();
        if (seenUrls.has(key)) {
          add('error', `${prefix}bookSourceUrl 重复`, `与第 #${seenUrls.get(key)} 条重复，导入时会导致互相覆盖。`);
        } else {
          seenUrls.set(key, index + 1);
        }
      }

      const isV2 = Object.prototype.hasOwnProperty.call(item, 'omniread');
      modes.push(isV2 ? 'OpenAPI v2' : '自定义书源');

      if (isV2) {
        const extraTop = Object.keys(item).filter((k) => !V2_ALLOWED_TOP_KEYS.has(k));
        if (extraTop.length > 0) {
          add(
            'error',
            `${prefix}OpenAPI v2 混入了不允许的顶层字段`,
            `发现：${extraTop.join(', ')}。v2 仅允许 $schema、bookSourceName、bookSourceUrl、bookSourceVersion、enabled、omniread，禁止混入 v1 规则或脚本字段。`
          );
        }

        const api = item.omniread;
        if (!api || typeof api !== 'object' || Array.isArray(api)) {
          add('error', `${prefix}omniread 字段必须是对象`, 'OpenAPI v2 协议要求 omniread 为结构化 JSON 对象。');
        } else {
          const apiBytes = new TextEncoder().encode(JSON.stringify(api)).length;
          if (apiBytes > 64 * 1024) {
            add('error', `${prefix}omniread 块超过 64 KiB`, `当前 ${(apiBytes / 1024).toFixed(1)} KiB，超出 64 KiB 限制。`);
          }
          if (api.version !== 2) {
            add('error', `${prefix}omniread.version 必须为 2`, `当前值为 ${JSON.stringify(api.version)}。`);
          }

          const baseUrl = parseCleanUrl(api.apiBaseUrl);
          if (!baseUrl) {
            add('error', `${prefix}omniread.apiBaseUrl 无效`, '必须提供合法的 HTTPS 地址（或本机回环 HTTP）。');
          } else {
            if (!api.apiBaseUrl.endsWith('/')) {
              add('error', `${prefix}apiBaseUrl 必须以 / 结尾`, `当前值「${api.apiBaseUrl}」，请补齐末尾斜杠。`);
            }
            if (baseUrl.protocol === 'http:' && !LOOPBACK_HOSTS.has(baseUrl.hostname)) {
              add('error', `${prefix}apiBaseUrl 非回环地址必须使用 HTTPS`, 'OpenAPI v2 仅允许 localhost / 127.0.0.1 / ::1 使用明文 HTTP。');
            }
            if (baseUrl.search || baseUrl.hash || baseUrl.username || baseUrl.password) {
              add('error', `${prefix}apiBaseUrl 不能包含 query/hash/userinfo`, '请保持 API 根路径纯净。');
            }
            if (sourceUrl && baseUrl.origin !== sourceUrl.origin) {
              add('error', `${prefix}apiBaseUrl 与 bookSourceUrl 不同源`, `bookSourceUrl 为 ${sourceUrl.origin}，apiBaseUrl 为 ${baseUrl.origin}。`);
            }
          }

          const topMedia = Array.isArray(api.mediaTypes) ? api.mediaTypes : [];
          if (topMedia.length === 0) {
            add('error', `${prefix}omniread.mediaTypes 不能为空`, '需声明至少一种媒介：novel / comic / audiobook / video。');
          } else {
            const invalidMedia = topMedia.filter((m) => !V2_MEDIA_TYPES.has(m));
            if (invalidMedia.length > 0) {
              add('error', `${prefix}存在未知 mediaTypes`, `非法值：${invalidMedia.join(', ')}。`);
            }
            if (new Set(topMedia).size !== topMedia.length) {
              add('warn', `${prefix}mediaTypes 包含重复项`, '请去重 mediaTypes 数组。');
            }
          }

          const providers = Array.isArray(api.providers) ? api.providers : [];
          if (providers.length === 0 || providers.length > 100) {
            add('error', `${prefix}omniread.providers 数量不合法`, 'providers 必须包含 1–100 个声明对象。');
          } else {
            const pIds = new Set();
            const unionMedia = new Set();
            providers.forEach((p, pIdx) => {
              if (!p || typeof p !== 'object') {
                add('error', `${prefix}providers[${pIdx}] 格式无效`, '每个 provider 必须是对象。');
                return;
              }
              if (typeof p.id !== 'string' || !p.id.trim()) {
                add('error', `${prefix}providers[${pIdx}] 缺少 id`, '每个 provider 必须具有非空唯一 id。');
              } else if (pIds.has(p.id)) {
                add('error', `${prefix}providers id 重复：${p.id}`, '同一源内 provider.id 必须唯一。');
              } else {
                pIds.add(p.id);
              }
              if (typeof p.name !== 'string' || !p.name.trim()) {
                add('error', `${prefix}providers[${pIdx}] 缺少 name`, '请为 provider 填写展示名称。');
              }
              const pm = Array.isArray(p.mediaTypes) ? p.mediaTypes : [];
              if (pm.length === 0) {
                add('error', `${prefix}provider「${p.id || pIdx}」缺少 mediaTypes`, '每个 provider 至少声明一种媒介。');
              }
              pm.forEach((m) => {
                unionMedia.add(m);
                if (!topMedia.includes(m)) {
                  add('error', `${prefix}provider「${p.id || pIdx}」声明了越界媒介 ${m}`, 'provider.mediaTypes 必须是顶层 mediaTypes 的子集。');
                }
              });
            });
            const missingInProviders = topMedia.filter((m) => !unionMedia.has(m));
            if (missingInProviders.length > 0) {
              add(
                'error',
                `${prefix}providers 媒介并集不等于顶层 mediaTypes`,
                `顶层声明了 ${missingInProviders.join(', ')}，但没有任何 provider 覆盖这些媒介。`
              );
            }
          }

          const auth = api.auth;
          if (!auth || typeof auth !== 'object') {
            add('error', `${prefix}缺少 omniread.auth`, '请声明 auth.method（none / password / apiKey / token）。');
          } else {
            const method = auth.method;
            if (!['none', 'password', 'apiKey', 'token'].includes(method)) {
              add('error', `${prefix}未知 auth.method：${JSON.stringify(method)}`, '仅支持 none、password、apiKey、token。');
            }
            if (method === 'none' && (auth.loginPath || auth.sessionPath)) {
              add('error', `${prefix}auth.method="none" 禁止声明 loginPath / sessionPath`, '免登录模式不应提供认证路径。');
            }
            if ((method === 'password' || method === 'apiKey') && (!auth.loginPath || !auth.sessionPath)) {
              add('error', `${prefix}${method} 登录必须同时提供 loginPath 与 sessionPath`, '请在 omniread.auth 中补齐路径。');
            }
            if (method === 'token') {
              if (!auth.sessionPath) add('error', `${prefix}token 登录必须提供 sessionPath`, '客户端需通过 sessionPath 验证用户粘贴的 Token。');
              if (auth.loginPath) add('error', `${prefix}token 登录禁止声明 loginPath`, 'Token 直连模式不使用 loginPath。');
            }
            for (const pathKey of ['loginPath', 'sessionPath']) {
              if (auth[pathKey] && (typeof auth[pathKey] !== 'string' || !RELATIVE_PATH_RE.test(auth[pathKey]))) {
                add('error', `${prefix}auth.${pathKey} 路径格式非法`, `应为相对路径（如 auth/session），不能以 / 开头或包含查询参数。`);
              }
            }
          }

          if (api.community?.media) {
            for (const [mType, cfg] of Object.entries(api.community.media)) {
              const pres = Array.isArray(cfg?.presentations) ? cfg.presentations : [];
              const anchors = Array.isArray(cfg?.anchors) ? cfg.anchors : [];
              if (pres.includes('danmaku') && (mType !== 'comic' || !anchors.includes('comicPage'))) {
                add('error', `${prefix}danmaku 展示模式位置不合法`, 'danmaku 仅允许在 community.media.comic 且包含 comicPage 锚点时声明。');
              }
            }
          }
        }
      } else {
        const typeVal = item.bookSourceType === undefined ? 0 : Number(item.bookSourceType);
        if (!Number.isInteger(typeVal) || typeVal < 0 || typeVal > 4) {
          add('error', `${prefix}bookSourceType 超出范围`, `当前值 ${JSON.stringify(item.bookSourceType)}，仅支持 0(小说) / 1(有声) / 2(漫画) / 3(文件下载) / 4(短剧视频)。`);
        }

        if (item.omnireadMediaType === 'video' && typeVal !== 0) {
          add('error', `${prefix}omnireadMediaType="video" 必须搭配 bookSourceType: 0`, '或直接使用 bookSourceType: 4 声明短剧/视频源。');
        }

        const ruleBookInfo = typeof item.ruleBookInfo === 'string' ? (() => { try { return JSON.parse(item.ruleBookInfo); } catch { return null; } })() : item.ruleBookInfo;
        if (typeVal === 3) {
          const hasDownload = ruleBookInfo && (ruleBookInfo.downloadUrls || ruleBookInfo.downloadUrl);
          if (!hasDownload) {
            add('error', `${prefix}文件下载源（bookSourceType: 3）缺少 downloadUrls`, 'type 3 会跳过目录解析，必须在 ruleBookInfo 中声明 downloadUrls。');
          }
        }

        if (!item.searchUrl && !item.exploreUrl) {
          add('warn', `${prefix}未声明 searchUrl 也未声明 exploreUrl`, '书源至少应提供搜索或发现入口，否则用户无法发现内容。');
        }

        if (item.header !== undefined && typeof item.header !== 'string') {
          add('warn', `${prefix}header 字段应为 JSON 字符串`, '自定义书源规范中 header 是字符串（JSON 文本或 @js: 脚本），非原生对象。');
        }

        if (typeof item.concurrentRate === 'string' && item.concurrentRate.trim()) {
          if (!/^\d+(?:\/\d+)?$/.test(item.concurrentRate.trim())) {
            add('warn', `${prefix}concurrentRate 格式异常`, '格式应为 `<毫秒>` 或 `<次数>/<毫秒>`，例如 `500` 或 `3/1000`。');
          }
        }

        if (item.omnireadLogin !== undefined) {
          const legacyLoginKeys = ['loginUrl', 'loginUi', 'loginCheckJs'].filter((k) => {
            const v = item[k];
            return typeof v === 'string' ? v.trim().length > 0 : Boolean(v);
          });
          if (legacyLoginKeys.length > 0) {
            add(
              'error',
              `${prefix}omnireadLogin 与脚本登录字段混用`,
              `检测到同时声明了 ${legacyLoginKeys.join(', ')}。v1 原生登录与脚本登录必须二选一，不可混用。`
            );
          }
          const ol = item.omnireadLogin;
          if (!ol || typeof ol !== 'object' || Array.isArray(ol)) {
            add('error', `${prefix}omnireadLogin 必须是对象`, '请参考 examples/account.json 或 examples/key.json。');
          } else {
            if (new TextEncoder().encode(JSON.stringify(ol)).length > 4096) {
              add('error', `${prefix}omnireadLogin 体积超过 4 KiB`, '请精简原生登录声明。');
            }
            if (ol.version !== 1) {
              add('error', `${prefix}omnireadLogin.version 必须为 1`, `当前值：${JSON.stringify(ol.version)}。`);
            }
            if (ol.type !== 'password' && ol.type !== 'apiKey') {
              add('error', `${prefix}omnireadLogin.type 无效`, 'v1 原生登录仅支持 password 或 apiKey（Token 直连请使用 OpenAPI v2）。');
            }
            if (sourceUrl && sourceUrl.protocol !== 'https:') {
              add('error', `${prefix}启用 omnireadLogin 时 bookSourceUrl 必须为 HTTPS`, 'v1 原生登录不允许明文 HTTP（含本机回环）。');
            }
            for (const urlKey of ['loginUrl', 'sessionUrl']) {
              const u = parseCleanUrl(ol[urlKey]);
              if (!u) {
                add('error', `${prefix}omnireadLogin.${urlKey} 缺失或无效`, '必须提供合法的 HTTPS URL。');
              } else {
                if (u.protocol !== 'https:') {
                  add('error', `${prefix}omnireadLogin.${urlKey} 必须使用 HTTPS`, '原生令牌交换禁止明文 HTTP。');
                }
                if (u.search || u.hash || u.username || u.password) {
                  add('error', `${prefix}omnireadLogin.${urlKey} 不能包含 query/hash/userinfo`, '请使用干净的接口路径。');
                }
                if (sourceUrl && u.origin !== sourceUrl.origin) {
                  add('error', `${prefix}omnireadLogin.${urlKey} 与 bookSourceUrl 不同源`, `要求与 ${sourceUrl.origin} 保持同源。`);
                }
              }
            }
          }
        }
      }

      const serialized = JSON.stringify(item);

      const customSchemes = [
        ...new Set(
          (serialized.match(/\b([a-z][a-z0-9+.-]*):\/\//gi) || [])
            .map((m) => m.toLowerCase())
            .filter((s) => s !== 'http://' && s !== 'https://' && s !== 'data:')
        ),
      ];
      if (customSchemes.length > 0) {
        add(
          'error',
          `${prefix}检测到非 http/https 自定义 Scheme（${customSchemes.join(', ')}）`,
          '云书阁仅允许标准 http:// 与 https:// 网页链接，不支持自定义协议 Scheme。'
        );
      }
      if (/java\.aesEncodeToString\b/.test(serialized)) {
        add(
          'warn',
          `${prefix}检测到 java.aesEncodeToString（历史兼容陷阱）`,
          '受历史接口约定影响，java.aesEncodeToString 实际执行的是解密而非加密！加密请改用 java.createSymmetricCrypto(...).encryptBase64(...)。'
        );
      }

      const unbridgedPatterns = [
        [/okhttp3\b/, 'okhttp3.*（请改用 java.ajax / java.connect / java.post）'],
        [/org\.bouncycastle\b/, 'org.bouncycastle.*（不支持国密 SM2/SM3/SM4 与 ChaCha20）'],
        [/android\.graphics\.(?:Bitmap|Canvas)\b/, 'android.graphics.Bitmap / Canvas（iOS 引擎未桥接）'],
        [/cn\.hutool\.http\b/, 'cn.hutool.http.*（请改用 java.ajax / java.connect）'],
        [/java\.net\.HttpURLConnection\b/, 'java.net.HttpURLConnection（请改用 java.connect / java.post）'],
        [/new\s+(?:Packages\.)?java\.io\.File\b/, 'new java.io.File（请改用沙盒方法 java.getFile(path)）'],
      ];
      for (const [re, hint] of unbridgedPatterns) {
        if (re.test(serialized)) {
          add('warn', `${prefix}脚本可能引用了未桥接的 Android/Java 类`, `命中：${hint}。完整可用清单见「引擎与规则全参考」。`);
        }
      }

      const contentText = typeof item.ruleContent === 'string' ? item.ruleContent : JSON.stringify(item.ruleContent || '');
      if (/"(?:Cookie|Authorization)"\s*:/i.test(contentText)) {
        add(
          'warn',
          `${prefix}正文/媒体资源头中疑似包含 Cookie 或 Authorization`,
          '云书阁媒体资源请求头白名单仅放行 Accept、Accept-Language、Origin、Range、Referer、User-Agent，Cookie 与 Authorization 会被自动剥离。'
        );
      }

      const noopMatch = serialized.match(/java\.(?:getReadBookConfig|getThemeConfig|searchBook|addBook|refreshContent|refreshBookToc|refreshBookInfo)\b/);
      if (noopMatch) {
        add(
          'warn',
          `${prefix}调用了空实现/常量桩方法 ${noopMatch[0]}`,
          '该方法在云书阁中不会报错但返回空值或常量，请勿将核心逻辑依赖在其返回值上。'
        );
      }
    });

    return { parsed: true, count: items.length, modes: [...new Set(modes)], issues };
  };

  const renderLintResult = (rawText) => {
    if (!linterOutput) return;
    const res = lintBookSourceJson(rawText);
    const errors = res.issues.filter((i) => i.level === 'error');
    const warns = res.issues.filter((i) => i.level === 'warn');

    const statusBadge =
      errors.length > 0
        ? `<span class="status-badge status-error">发现 ${errors.length} 项错误</span>`
        : warns.length > 0
          ? `<span class="status-badge status-warn">通过基本检查 · ${warns.length} 项提醒</span>`
          : `<span class="status-badge status-pass">体检通过 · 未发现问题</span>`;

    const metaParts = [];
    if (res.count) metaParts.push(`共检测 <strong>${res.count}</strong> 条书源`);
    if (res.modes?.length) metaParts.push(`识别模式：<strong>${escapeHtml(res.modes.join(' / '))}</strong>`);
    if (errors.length > 0 && warns.length > 0) metaParts.push(`另有 ${warns.length} 项提醒`);

    const listHtml =
      res.issues.length > 0
        ? `<ul class="linter-list">${res.issues
            .map((item) => {
              const label = item.level === 'error' ? '错误' : '提醒';
              return `<li class="linter-item linter-item-${item.level}"><strong>[${label}] ${escapeHtml(item.title)}</strong><span>${escapeHtml(item.detail)}</span></li>`;
            })
            .join('')}</ul>`
        : `<ul class="linter-list"><li class="linter-item linter-item-pass"><strong>[通过] 结构与常见陷阱检查均正常</strong><span>可以继续导入云书阁联调，或在源码仓库中运行 <code>booksource-check</code> 进行进一步验证。</span></li></ul>`;

    linterOutput.innerHTML = `
      <div class="linter-summary">${statusBadge}<span>${metaParts.join(' · ')}</span></div>
      ${listHtml}
      <p class="linter-next-steps">下一步：查看 <a href="validation.html">校验与发布（booksource-check）</a>，或将报错贴入 <a href="ai-studio.html">AI 写源工作台排错提示词</a> 一键修复。</p>
    `;
  };

  const PITFALL_SAMPLE = JSON.stringify(
    {
      bookSourceName: '示例问题书源（用于演示体检器）',
      bookSourceUrl: 'http://demo.omniread.invalid',
      bookSourceType: 3,
      loginUrl: 'myapp://login',
      omnireadLogin: {
        version: 1,
        type: 'token',
        loginUrl: 'http://other.omniread.invalid/login',
        sessionUrl: 'https://demo.omniread.invalid/session?debug=1',
      },
      ruleBookInfo: {
        name: '$.title',
      },
      ruleContent: {
        content: "@js:java.aesEncodeToString(result, key, 'AES/CBC/PKCS5Padding', iv); var c = new Packages.okhttp3.OkHttpClient(); return result + ',{\"headers\":{\"Authorization\":\"Bearer x\"}}';",
      },
    },
    null,
    2
  );

  if (linterInput && linterRunBtn) {
    linterRunBtn.addEventListener('click', () => renderLintResult(linterInput.value));
    linterInput.addEventListener('paste', () => {
      window.setTimeout(() => renderLintResult(linterInput.value), 30);
    });
    document.querySelectorAll('[data-sample]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sample = btn.dataset.sample;
        if (sample === 'clear') {
          linterInput.value = '';
          if (linterOutput) {
            linterOutput.innerHTML = '<p class="linter-placeholder">已清空。粘贴书源 JSON 后点击「立即体检」。</p>';
          }
          linterInput.focus();
          return;
        }
        if (sample === 'v1-novel') linterInput.value = findInspectorRaw('v1', 'novel');
        else if (sample === 'v2-aggregate') linterInput.value = findInspectorRaw('v2', 'aggregate');
        else if (sample === 'pitfall') linterInput.value = PITFALL_SAMPLE;
        renderLintResult(linterInput.value);
      });
    });
  }

  // 6B. Interactive JSON Inspector
  const inspectorRoot = document.getElementById('json-inspector');
  if (inspectorRoot && inspectorCategories.length > 0) {
    const tabs = [...inspectorRoot.querySelectorAll('.inspector-tab')];
    const pillsEl = document.getElementById('inspector-pills');
    const titleEl = document.getElementById('inspector-title');
    const pathEl = document.getElementById('inspector-path');
    const filenameEl = document.getElementById('inspector-filename');
    const summaryEl = document.getElementById('inspector-summary');
    const sizeEl = document.getElementById('inspector-size');
    const codeEl = document.getElementById('inspector-code');
    const copyBtn = document.getElementById('inspector-copy-btn');
    const lintBtn = document.getElementById('inspector-lint-btn');
    const downloadBtn = document.getElementById('inspector-download-btn');

    let currentCat = inspectorCategories[0];
    let currentItem = currentCat.items[0];

    const selectItem = (item) => {
      currentItem = item;
      if (titleEl) titleEl.textContent = item.label;
      if (pathEl) pathEl.textContent = item.path;
      if (filenameEl) filenameEl.textContent = item.path;
      if (summaryEl) summaryEl.textContent = item.summary;
      if (sizeEl) sizeEl.textContent = `${(item.bytes / 1024).toFixed(1)} KB`;
      if (codeEl) codeEl.innerHTML = item.highlighted;
      if (downloadBtn) downloadBtn.setAttribute('href', item.path);
      pillsEl?.querySelectorAll('.pill-btn').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.key === item.key);
      });
    };

    const selectCategory = (catId) => {
      const cat = inspectorCategories.find((c) => c.id === catId);
      if (!cat) return;
      currentCat = cat;
      tabs.forEach((tab) => {
        const active = tab.dataset.cat === catId;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', String(active));
      });
      if (pillsEl) {
        pillsEl.innerHTML = cat.items
          .map(
            (item, idx) =>
              `<button type="button" class="pill-btn${idx === 0 ? ' is-active' : ''}" data-key="${escapeHtml(item.key)}">${escapeHtml(item.label)}</button>`
          )
          .join('');
        pillsEl.querySelectorAll('.pill-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const target = cat.items.find((i) => i.key === btn.dataset.key);
            if (target) selectItem(target);
          });
        });
      }
      if (cat.items[0]) selectItem(cat.items[0]);
    };

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => selectCategory(tab.dataset.cat));
    });

    pillsEl?.querySelectorAll('.pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = currentCat.items.find((i) => i.key === btn.dataset.key);
        if (target) selectItem(target);
      });
    });

    if (copyBtn) {
      bindCopyButton(copyBtn, () => currentItem?.raw || '', '复制 JSON', '已复制 JSON', 'JSON 已复制');
    }

    lintBtn?.addEventListener('click', () => {
      if (!linterInput || !currentItem) return;
      linterInput.value = currentItem.raw;
      renderLintResult(currentItem.raw);
      document.getElementById('linter')?.scrollIntoView({ behavior: 'smooth' });
      announce(`已将 ${currentItem.path} 载入在线体检器`);
    });
  }
})();
