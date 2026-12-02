/* Sarvam Indus Enhancer — content script (isolated world). */
(() => {
  'use strict';

  if (window.__sveLoaded) return;
  window.__sveLoaded = true;

  const DEFAULTS = {
    theme: 'auto',
    codeFontSize: 13,
    wrap: false,
    showFab: true,
    snow: 'light',
    readingWidth: 'default',
    codeFont: 'matter-mono',
    showLineNumbers: false,
    textSize: 16,
    textFont: 'matter'
  };

  /* Indus drives every typeface through two of its own custom properties:
   * `--tatva-family-matter` (prose and the whole UI) and
   * `--tatva-family-mono` (pre, code, kbd, samp and the inline-code chips).
   * Overriding those two variables is what makes a font choice reach every
   * surface; targeting `pre` alone leaves the `code` element inside it on
   * the app's own font, because `code` has its own `font-family` rule and so
   * never inherits from `pre`. */
  const CODE_FONTS = {
    'matter-mono': '"Matter Mono", "Sarvam Indic", ui-monospace, monospace',
    menlo: 'Menlo, Monaco, Consolas, "Liberation Mono", monospace',
    monaco: 'Monaco, Menlo, Consolas, "Liberation Mono", monospace',
    consolas: 'Consolas, Menlo, Monaco, "Liberation Mono", monospace',
    cascadia: '"Cascadia Code", Consolas, ui-monospace, monospace',
    jetbrains: '"JetBrains Mono", "Cascadia Code", Consolas, ui-monospace, monospace',
    'sarvam-indic': '"Sarvam Indic", ui-monospace, monospace'
  };

  const TEXT_FONTS = {
    matter: '"Matter", "Sarvam Indic", system-ui, sans-serif',
    indic: '"Sarvam Indic", "Matter", system-ui, sans-serif',
    system: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    serif: 'Georgia, "Times New Roman", Times, serif',
    mono: '"Matter Mono", ui-monospace, monospace'
  };

  /* Snow is a four-way setting, not a checkbox: Off / Frost only / Light /
   * Heavy. Old builds stored a boolean, so true and false are still accepted
   * and migrate on the next write. */
  const SNOW_MODES = ['off', 'frost', 'light', 'heavy'];
  function normSnow(v) {
    if (v === true) return 'light';
    if (v === false) return 'off';
    return SNOW_MODES.includes(v) ? v : 'light';
  }

  const root = document.documentElement;
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const themeById = window.SVE_THEME_BY_ID || {};
  const themes = window.SVE_THEMES || [];
  let settings = { ...DEFAULTS };
  let fabHost = null;
  let panelOpen = false;
  let refreshPanel = null;
  let scanTimer = 0;

  /* ---------------- storage ---------------- */

  const hasStorage = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;
  const CACHE_KEY = 'sve:settings';

  /* A synchronous mirror in localStorage lets the theme apply before the
   * app paints, instead of a tick later when chrome.storage answers. */
  function readCache() {
    try {
      const raw = window.localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) { return null; }
  }

  function writeCache() {
    try {
      window.localStorage.setItem(CACHE_KEY, JSON.stringify({
        theme: settings.theme,
        codeFontSize: settings.codeFontSize,
        wrap: settings.wrap,
        showFab: settings.showFab,
        snow: normSnow(settings.snow),
        readingWidth: settings.readingWidth,
        codeFont: settings.codeFont,
        showLineNumbers: settings.showLineNumbers,
        textSize: settings.textSize,
        textFont: settings.textFont
      }));
    } catch (_) {}
  }

  function loadSettings() {
    return new Promise(resolve => {
      if (!hasStorage) return resolve();
      try {
        chrome.storage.sync.get(DEFAULTS, value => {
          settings = { ...DEFAULTS, ...(value || {}) };
          settings.snow = normSnow(settings.snow);
          writeCache();
          resolve();
        });
      } catch (_) { resolve(); }
    });
  }

  function save(patch) {
    settings = { ...settings, ...patch };
    writeCache();
    if (hasStorage) {
      try { chrome.storage.sync.set(patch); } catch (_) {}
    }
    applyAll();
  }

  /* ---------------- theme ---------------- */

  function activeTheme() {
    return themeById[settings.theme] || themeById.auto || { id: 'auto', kind: 'system' };
  }

  function isDark() {
    return root.classList.contains('dark');
  }

  function desiredClass(theme) {
    if (theme.kind === 'system') return mq.matches ? 'dark' : 'light';
    return theme.kind;
  }

  function setModeClass(cls) {
    if (root.classList.contains(cls) && !root.classList.contains(cls === 'dark' ? 'light' : 'dark')) return;
    root.classList.remove('light', 'dark');
    root.classList.add(cls);
  }

  function applyTheme() {
    const theme = activeTheme();
    const cls = desiredClass(theme);

    root.dataset.sveTheme = theme.id;
    setModeClass(cls);
    root.style.colorScheme = cls;
  }

  function applyComfort() {
    const size = Math.min(18, Math.max(11, Number(settings.codeFontSize) || 13));
    root.style.setProperty('--sve-code-size', size + 'px');
    root.dataset.sveWrap = settings.wrap ? '1' : '0';

    /* reading width — the chat column carries `max-w-[720px]`, so the width
     * has to be set there, not only on the markdown inside it. */
    const widthMap = {
      narrow: '640px',
      default: '720px',
      wide: '1200px',
      full: '100%'
    };
    root.style.setProperty('--sve-reading-width', widthMap[settings.readingWidth] || widthMap.default);

    /* typefaces — Indus reads both from custom properties, so the whole app
     * (prose, UI, code blocks, inline chips, composer) follows these two. */
    root.style.setProperty('--sve-code-font', CODE_FONTS[settings.codeFont] || CODE_FONTS['matter-mono']);
    root.style.setProperty('--sve-text-font', TEXT_FONTS[settings.textFont] || TEXT_FONTS.matter);

    /* prose size — the app hardcodes 16px on .sarvam-markdown and its <p>,
     * so the setting is applied to those rules directly. */
    const textSize = Math.min(22, Math.max(13, Number(settings.textSize) || 16));
    root.style.setProperty('--sve-text-size', textSize + 'px');
  }

  function applyAll() {
    applyTheme();
    applyComfort();
    ensureFab();
    ensureSnow();
    if (settings.showLineNumbers) {
      applyLineNumbers();
    } else {
      removeLineNumbers();
    }
    if (panelOpen && refreshPanel) refreshPanel();
    scheduleCodeScan();
  }

  /* line numbers — Indus renders every code line as its own block-level
   * span, so a visible line is an element, not the "\n" inside the text.
   * Wrapping those in new divs grouped several lines into one wrapper, so
   * the counter numbered the groups instead of the lines (5, 7, 8, 9 …),
   * and each group added a line box, which made the block taller than the
   * app's own rendering. When the code element holds block children they are
   * tagged in place instead; the classic text-and-span shape still gets
   * wrapper divs. */
  function blockLineChildren(code) {
    const elems = [...code.children].filter(el => el.tagName !== 'BR');
    if (elems.length === 0) return null;
    if (!elems.every(el => getComputedStyle(el).display === 'block')) return null;
    const strayText = [...code.childNodes]
      .some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim() !== '');
    return strayText ? null : elems;
  }

  function applyLineNumbers() {
    if (!settings.showLineNumbers) return;
    document.querySelectorAll('[data-streamdown="code-block-body"] pre').forEach(pre => {
      const code = pre.querySelector('code');
      if (!code) return;

      /* block-per-line — tag the app's own line elements in place */
      const blockLines = blockLineChildren(code);
      if (blockLines) {
        const tagged = blockLines.every(el => el.classList.contains('sve-line'));
        if (tagged && pre.dataset.sveLines === '1') return;
        const originalCode = code.cloneNode(true);
        originalCode.querySelectorAll('.sve-line').forEach(el => el.classList.remove('sve-line'));
        pre.dataset.sveOriginalCode = originalCode.innerHTML;
        pre.dataset.sveMode = 'block';
        blockLines.forEach(el => el.classList.add('sve-line'));
        pre.dataset.sveLines = '1';
        return;
      }

      if (pre.dataset.sveLines === '1') return; // already processed
      const code_ = code;
      // Deep clone to preserve original for potential removal
      const originalCode = code_.cloneNode(true);
      originalCode.querySelectorAll('.sve-line').forEach(el => el.classList.remove('sve-line'));
      pre.dataset.sveOriginalCode = originalCode.innerHTML;

      // Walk the code element's child nodes and group by line
      const nodes = [...code_.childNodes];
      const lines = [];
      let currentLine = document.createElement('div');
      currentLine.className = 'sve-line';
      let lineNum = 1;
      currentLine.dataset.line = lineNum;

      function flushLine() {
        if (currentLine.childNodes.length > 0) {
          lines.push(currentLine);
          lineNum++;
          currentLine = document.createElement('div');
          currentLine.className = 'sve-line';
          currentLine.dataset.line = lineNum;
        }
      }

      nodes.forEach(node => {
        if (node.nodeType === Node.TEXT_NODE) {
          /* The newline has to stay in the line: dropping it shortened the
           * code (and broke copy-paste and the Markdown export). It sits at
           * the end of the line, where CSS removes it again for rendering. */
          const parts = node.textContent.split('\n');
          parts.forEach((part, i) => {
            if (part.length > 0) {
              currentLine.appendChild(document.createTextNode(part));
            }
            if (i < parts.length - 1) {
              currentLine.appendChild(document.createTextNode('\n'));
              flushLine();
            }
          });
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          // Move the span (Shiki token) to current line
          currentLine.appendChild(node);
          // Check if this span contains newlines
          if (node.textContent.includes('\n')) {
            flushLine();
          }
        }
      });
      flushLine();

      if (lines.length > 0) {
        code_.innerHTML = '';
        lines.forEach(lineDiv => code_.appendChild(lineDiv));
        pre.dataset.sveMode = 'wrap';
        pre.dataset.sveLines = '1';
      }
    });
  }

  /* remove line numbers when disabled — restore original Shiki spans */
  function removeLineNumbers() {
    document.querySelectorAll('[data-streamdown="code-block-body"] pre').forEach(pre => {
      if (pre.dataset.sveLines !== '1') return;
      const code = pre.querySelector('code');
      if (!code) return;
      const original = pre.dataset.sveOriginalCode;
      if (original) {
        code.innerHTML = original;
      }
      delete pre.dataset.sveLines;
      delete pre.dataset.sveOriginalCode;
      delete pre.dataset.sveMode;
    });
  }

  /* ---------------- contrast fallback for unknown token colours ---------------- */

  const KNOWN = new Set([
    '#24292e', '#d73a49', '#005cc5', '#6a737d', '#6f42c1',
    '#032f62', '#22863a', '#b31d28', '#e36209', '#f6f8fa'
  ]);

  function toRgb(hex) {
    let h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    if (h.length !== 6) return null;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }

  function luminance(hex) {
    const c = toRgb(hex);
    if (!c) return 0;
    const [r, g, b] = c.map(v => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrast(a, b) {
    const l1 = luminance(a), l2 = luminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function lift(hex, bg, target) {
    const c = toRgb(hex);
    if (!c) return hex;
    const goal = target || 4.6;
    let [r, g, b] = c;
    for (let i = 0; i < 48; i++) {
      const cur = '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
      if (contrast(cur, bg) >= goal) return cur;
      r += (255 - r) * 0.18;
      g += (255 - g) * 0.18;
      b += (255 - b) * 0.18;
    }
    return '#ffffff';
  }

  function scheduleCodeScan() {
    if (scanTimer) return;
    scanTimer = window.setTimeout(() => {
      scanTimer = 0;
      scanCode();
      /* code blocks that arrive later (a new answer, a re-render) get the
       * line numbers too — the observer that calls this fires on every DOM
       * change, so it stays debounced */
      if (settings.showLineNumbers) applyLineNumbers();
    }, 250);
  }

  function scanCode() {
    if (!isDark()) return;
    const bg = (getComputedStyle(root).getPropertyValue('--sve-code-bg') || '#0d1117').trim() || '#0d1117';
    document.querySelectorAll('pre span[style*="--sdm-c"]').forEach(span => {
      const m = (span.getAttribute('style') || '').match(/--sdm-c:\s*(#[0-9a-f]{6})/i);
      if (!m) return;
      const color = m[1].toLowerCase();
      if (KNOWN.has(color)) return;
      if (contrast(color, bg) < 4.5) {
        span.style.setProperty('--shiki-dark', lift(color, bg, 4.6));
      }
    });
  }

  /* ---------------- floating quick switcher ---------------- */

  const FAB_STYLE = `
    :host { all: initial; }
    .wrap { font-family: "Matter", system-ui, -apple-system, "Segoe UI", sans-serif; }
    .fab {
      width: 40px; height: 40px; border-radius: 12px; cursor: pointer;
      display: grid; place-items: center; padding: 0;
      background: var(--sve-card, #fff);
      border: 1px solid var(--sve-border, #ddd);
      border-color: color-mix(in srgb, var(--sve-accent, #888) 55%, var(--sve-border, #ddd));
      color: var(--sve-accent, #111);
      box-shadow: 0 6px 24px rgba(0,0,0,.22);
      transition: transform .15s ease, background .15s ease;
    }
    .fab:hover { transform: translateY(-1px); }
    .fab svg { width: 20px; height: 20px; }
    .panel {
      position: absolute; right: 0; bottom: 52px; width: 224px; max-height: 340px;
      overflow: auto; padding: 6px; border-radius: 14px;
      background: var(--sve-card, #fff);
      border: 1px solid var(--sve-border, #ddd);
      box-shadow: 0 18px 50px rgba(0,0,0,.35);
      display: none; box-sizing: border-box;
    }
    .panel.open { display: block; }
    .item {
      display: flex; align-items: center; gap: 9px; width: 100%;
      padding: 7px 8px; border: 0; border-radius: 9px; cursor: pointer;
      background: transparent; color: var(--sve-text, #111);
      font: 500 12.5px/1.2 inherit; text-align: left;
    }
    .item:hover { background: var(--sve-border, #eee); }
    .item[aria-current="true"] { outline: 1.5px solid var(--sve-accent, #516cdc); outline-offset: -1.5px; }
    .dots { display: flex; gap: 2px; flex: 0 0 auto; }
    .dot { width: 10px; height: 10px; border-radius: 3px; border: 1px solid rgba(128,128,128,.25); }
    .name { flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .label { padding: 6px 8px 4px; font-size: 10.5px; letter-spacing: .06em; text-transform: uppercase; opacity: .55; }
    .panel::-webkit-scrollbar { width: 8px; }
    .panel::-webkit-scrollbar-thumb { background: var(--sve-border, #ccc); border-radius: 8px; }
  `;

  const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>';

  function removeFab() {
    if (fabHost) { fabHost.remove(); fabHost = null; panelOpen = false; refreshPanel = null; }
  }

  function ensureFab() {
    if (!settings.showFab) return removeFab();
    if (fabHost) return;
    if (!document.body) return;

    fabHost = document.createElement('div');
    fabHost.id = 'sve-fab-host';
    fabHost.style.cssText = 'position:fixed;right:16px;bottom:88px;z-index:2147483000;';
    const shadow = fabHost.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<style>' + FAB_STYLE + '</style>' +
      '<div class="wrap">' +
        '<div class="panel" role="menu" aria-label="Theme"></div>' +
        '<button class="fab" type="button" aria-label="Change theme" title="Change theme (Alt+Shift+D)">' + SUN + '</button>' +
      '</div>';

    const panel = shadow.querySelector('.panel');
    const fab = shadow.querySelector('.fab');

    function renderPanel() {
      const items = themes.map(t => {
        const dots = window.SVE_swatch(t).map(c => '<span class="dot" style="background:' + c + '"></span>').join('');
        return '<button class="item" role="menuitemradio" data-theme="' + t.id + '" aria-current="' + (t.id === settings.theme) + '">' +
          '<span class="dots">' + dots + '</span><span class="name">' + t.name + '</span></button>';
      }).join('');
      panel.innerHTML = '<div class="label">Theme</div>' + items;
    }

    renderPanel();
    refreshPanel = renderPanel;

    fab.addEventListener('click', e => {
      e.stopPropagation();
      panelOpen = !panelOpen;
      panel.classList.toggle('open', panelOpen);
      if (panelOpen) renderPanel();
    });

    panel.addEventListener('click', e => {
      const item = e.target.closest('.item');
      if (!item) return;
      panelOpen = false;
      panel.classList.remove('open');
      save({ theme: item.dataset.theme });
    });

    shadow.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !panelOpen) return;
      panelOpen = false;
      panel.classList.remove('open');
      fab.focus();
    });

    document.addEventListener('click', () => {
      if (!panelOpen) return;
      panelOpen = false;
      panel.classList.remove('open');
    }, true);

    document.body.appendChild(fabHost);
  }

  function syncFabIcon() {
    if (!fabHost) return;
    const svg = isDark() ? SUN : MOON;
    const holder = fabHost.shadowRoot && fabHost.shadowRoot.querySelector('.fab');
    if (holder && holder.dataset.icon !== svg) {
      holder.dataset.icon = svg;
      holder.innerHTML = svg;
    }
  }

  /* ---------------- winter snowfall ---------------- */

  /* Three composited layers under #sve-snow, styled by theme.css. The element
   * itself is inert: pointer-events:none, contain:strict, aria-hidden. Snow is
   * a property of the Winter Special theme, so switching away removes it
   * rather than leaving a decoration stranded on an unrelated theme. */
  function snowWanted() {
    const mode = normSnow(settings.snow);
    return (mode === 'light' || mode === 'heavy') && settings.theme === 'winter-special';
  }

  function syncSnowPlayback() {
    const el = document.getElementById('sve-snow');
    if (el) el.classList.toggle('sve-paused', !!document.hidden);
  }

  function removeSnow() {
    const el = document.getElementById('sve-snow');
    if (el) el.remove();
  }

  function addSnow() {
    const mode = normSnow(settings.snow);
    const strength = mode === 'heavy' ? 'heavy' : 'light';
    let snow = document.getElementById('sve-snow');
    if (snow) {
      snow.dataset.strength = strength;
      syncSnowPlayback();
      return;
    }
    if (!document.body) return;
    snow = document.createElement('div');
    snow.id = 'sve-snow';
    snow.dataset.strength = strength;
    snow.setAttribute('aria-hidden', 'true');
    snow.innerHTML =
      '<div class="sve-gust far"><div class="sve-layer far"></div></div>' +
      '<div class="sve-gust mid"><div class="sve-layer mid"></div></div>' +
      '<div class="sve-gust near"><div class="sve-layer near"></div></div>';
    document.body.appendChild(snow);
    syncSnowPlayback();
  }

  function ensureSnow() {
    if (snowWanted()) addSnow(); else removeSnow();
  }

  /* ---------------- wiring ---------------- */

  function reassert() {
    const theme = activeTheme();
    const cls = desiredClass(theme);
    if (!root.classList.contains(cls)) {
      setModeClass(cls);
      root.style.colorScheme = cls;
      syncFabIcon();
      scheduleCodeScan();
    }
  }

  /* Light/dark twins, so the shortcut flips within the chosen family. */
  const PAIRS = {
    'indus-light': 'indus-dark', 'indus-dark': 'indus-light',
    'catppuccin-latte': 'catppuccin-mocha', 'catppuccin-mocha': 'catppuccin-latte',
    'github-light': 'github-dark', 'github-dark': 'github-light',
    'solarized-light': 'indus-dark',
    'nord': 'indus-light', 'tokyo-night': 'indus-light', 'gruvbox': 'indus-light',
    'rose-pine-moon': 'indus-light', 'one-dark': 'indus-light',
    'dracula': 'indus-light', 'kanagawa': 'indus-light', 'everforest': 'indus-light',
    'winter-special': 'indus-light'
  };

  function flippedTheme() {
    if (settings.theme === 'auto') return isDark() ? 'indus-light' : 'indus-dark';
    return PAIRS[settings.theme] || (isDark() ? 'indus-light' : 'indus-dark');
  }

  function onKey(e) {
    if (e.altKey && e.shiftKey && (e.key === 'D' || e.key === 'd')) {
      e.preventDefault();
      save({ theme: flippedTheme() });
    }
  }

  /* export conversation as Markdown */
  function exportChatToMarkdown() {
    const userMessages = document.querySelectorAll('.sarvam-markdown--user');
    const responseMessages = document.querySelectorAll('.sarvam-markdown--response');
    if (userMessages.length === 0 && responseMessages.length === 0) {
      throw new Error('No conversation found on this page');
    }

    const parts = [];
    const allMessages = [...document.querySelectorAll('.sarvam-markdown--user, .sarvam-markdown--response')];

    allMessages.forEach(md => {
      const isUser = md.classList.contains('sarvam-markdown--user');
      const role = isUser ? 'User' : 'Assistant';
      parts.push(`**${role}**\n`);

      // Clone to avoid modifying the live DOM
      const clone = md.cloneNode(true);

      // Remove timestamp and disclaimer elements if present
      clone.querySelectorAll('.ts, .disc, [data-streamdown="code-block-header"]').forEach(el => el.remove());

      // Process code blocks
      clone.querySelectorAll('[data-streamdown="code-block"]').forEach(block => {
        const pre = block.querySelector('pre');
        const lang = pre?.className.match(/language-(\w+)/)?.[1] || '';
        const codeText = pre?.textContent || '';
        const fence = '```' + lang;
        const replacement = document.createTextNode('\n' + fence + '\n' + codeText.trimEnd() + '\n```\n');
        block.parentNode.replaceChild(replacement, block);
      });

      // Process inline code
      clone.querySelectorAll(':not(pre) > code').forEach(code => {
        const text = document.createTextNode('`' + code.textContent + '`');
        code.parentNode.replaceChild(text, code);
      });

      // Get text content, preserving line breaks
      let text = clone.textContent || '';
      text = text.replace(/\n{3,}/g, '\n\n').trim();
      if (text) parts.push(text + '\n');
    });

    return parts.join('\n---\n\n');
  }

  async function init() {
    /* Apply the cached choice synchronously so the first paint is already
     * themed, then reconcile with chrome.storage (the source of truth). */
    const cached = readCache();
    if (cached) {
      settings = { ...DEFAULTS, ...cached };
      settings.snow = normSnow(settings.snow);
      applyAll();
    }

    await loadSettings();
    applyAll();

    /* The SPA may hydrate and rewrite the class after us. */
    new MutationObserver(() => { reassert(); }).observe(root, { attributes: true, attributeFilter: ['class'] });

    mq.addEventListener('change', () => {
      if (activeTheme().kind === 'system') applyTheme();
      syncFabIcon();
    });

    if (hasStorage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'sync') return;
        for (const key of Object.keys(changes)) settings[key] = changes[key].newValue;
        settings.snow = normSnow(settings.snow);
        writeCache();
        applyAll();
        syncFabIcon();
      });
    }

    document.addEventListener('keydown', onKey, true);
    document.addEventListener('visibilitychange', syncSnowPlayback);

    /* code blocks stream in; rescan when the DOM changes */
    new MutationObserver(() => scheduleCodeScan()).observe(root, { childList: true, subtree: true });

    /* handle export chat message from popup */
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (msg?.type === 'SVE_EXPORT_CHAT') {
        try {
          const markdown = exportChatToMarkdown();
          sendResponse({ markdown });
        } catch (e) {
          sendResponse({ error: String(e) });
        }
        return true; // async response
      }
    });

    window.addEventListener('DOMContentLoaded', () => { ensureFab(); ensureSnow(); syncFabIcon(); });
    ensureSnow();
    syncFabIcon();
  }

  init();
})();
