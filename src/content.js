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
    textFont: 'matter',
    showRail: true,
    showOutline: true,
    saveDrafts: true,
    /* Indus pins the transcript to the bottom while an answer streams and again
     * when it lands, so a reader who scrolled up to re-read is yanked back
     * down. Off by default: following the answer is what most readers want,
     * and this only stands between the reader and the app when asked to. */
    holdScroll: false,
    showScrollPill: true,
    /* the em dash the model reaches for in every other sentence. 'comma' is
     * what a person would have written; 'off' leaves the model's own
     * punctuation in place, and there is a reader-facing control for it. */
    emdash: 'comma'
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
        textFont: settings.textFont,
        showRail: settings.showRail,
        showOutline: settings.showOutline,
        saveDrafts: settings.saveDrafts,
        emdash: settings.emdash,
        holdScroll: settings.holdScroll,
        showScrollPill: settings.showScrollPill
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
          settings.emdash = normEmDash(settings.emdash);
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
    if (settings.showRail) rebuildNav(); else removeRail();
    if (!settings.showOutline) toggleOutline(false);
    if (panelOpen && refreshPanel) refreshPanel();
    if (settings.showScrollPill) ensurePill(); else removePill();
    if (!settings.holdScroll) { heldTop = null; stopHoldPoll(); }
    scheduleCodeScan();
    scheduleEmDash();
  }

  /* ---- the em dash ----
   * Indus answers lean on the em dash ("Understood — a short reply it is"),
   * which reads as a machine tell and puts a gap where punctuation belongs.
   * The only place the extension can act is the rendered DOM: the app streams
   * its answer, React owns it, and there is no network and no access to the
   * prompt. A text-node sweep replaces the dash with the punctuation a person
   * would have used, and leaves the model's text alone when the reader says
   * so.
   *
   * Two things the sweep has to survive: the app rewrites text nodes while a
   * response streams (a node's data is not stable), and re-running the sweep
   * on text that was already swept must not eat punctuation twice. Both are
   * handled by remembering, per node, the text as it came from the app: the
   * dash is re-derived from the original every time, so any number of passes,
   * interleaved with any number of app rewrites, produce the same result.
   *
   * Only the answer's own prose is swept — `[data-indus-user-anchor]` is the
   * reader's message, `pre`/`code`/`kbd`/`samp` are code (an em dash in a
   * comment is a character, not a clause break), and the composer is the
   * reader's draft. */

  const EMDASH_MODES = ['off', 'comma', 'colon', 'space'];
  function normEmDash(v) {
    return EMDASH_MODES.includes(v) ? v : 'off';
  }

  /* the joins, per mode. "comma" is the sentence flow a person would have
   * written; "colon" keeps the announce-then-explain shape the model reaches
   * for; "space" just closes the gap. */
  const EMDASH_REPLACEMENT = { comma: ', ', colon: ': ', space: ' ' };

  /* the ASCII hyphen-minus is deliberately absent: it is a hyphen in a
     compound ("right-to-left"), never a clause break. An en dash keeps its
     compound exemption below. */
  const DASH_CHAR = /[\u2013\u2014\u2015]/;
  const DASH_SKIP_SELECTOR = 'pre, code, kbd, samp, svg, math, textarea, [contenteditable="true"]';

  /* What a dash becomes, given the characters either side of it: a dash that
   * starts a line (or a bracket) is the model's meta marker ("— no, I did
   * not") and is dropped; a dash between digits is a range (2021–2024) and is
   * kept; a dash followed by a sentence end or a closing bracket is dropped
   * with no replacement. Everything else is a clause break and takes the
   * replacement for the mode. */
  function emDashReplace(dash, before, after, replacement) {
    if (before === '' || before === '(' || before === '[' || before === '{') return '';
    if (/[0-9]/.test(before) && /[0-9]/.test(after)) return dash;
    if (after === '' || after === '.' || after === ',' || after === ';' || after === '!'
      || after === '?' || after === ')' || after === ']' || after === '}') return '';
    return replacement;
  }

  function sweepDashes(text, mode) {
    if (!text || mode === 'off' || !DASH_CHAR.test(text)) return text;
    const replacement = EMDASH_REPLACEMENT[mode] || ', ';
    let out = '';
    let capitalNext = false;
    let i = 0;
    const n = text.length;
    while (i < n) {
      const ch = text[i];
      if (!DASH_CHAR.test(ch)) {
        /* a meta marker that opened the line was dropped: the sentence it left behind
         * starts lower-case, and "no, i did not" reads like a typo. */
        if (capitalNext && ch >= 'a' && ch <= 'z') { capitalNext = false; out += ch.toUpperCase(); }
        else out += ch;
        i++;
        continue;
      }
      /* one dash or a run of them; a run collapses to a single replacement */
      let j = i;
      while (j < n && DASH_CHAR.test(text[j])) j++;
      /* an en dash with no space around it is a compound ("well–known"), not a
       * clause break — leave it alone */
      if (ch === '\u2013'
        && !(i === 0 || /\s/.test(text[i - 1]))
        && !(j < n && /\s/.test(text[j]))) {
        out += text.slice(i, j);
        i = j;
        continue;
      }
      let k = out.length;
      while (k > 0 && /\s/.test(out[k - 1])) k--;
      const before = k > 0 ? out[k - 1] : '';
      let m = j;
      while (m < n && /\s/.test(text[m])) m++;
      const after = m < n ? text[m] : '';
      const kept = emDashReplace(text.slice(i, j), before, after, replacement);
      if (kept === '') {
        /* a dash with nothing before it opens the block ("\u2014 no, i did not"):
         * drop it and let the sentence carry its own capital. */
        if (out.trim() === '') capitalNext = true;
        out = out.slice(0, k);
        i = j;
      } else {
        out = out.slice(0, k) + kept;
        i = m;
      }
    }
    return out;
  }

  /* Per text node, a record of two things: the text exactly as the app wrote
   * it (raw), and what the sweep last wrote from it (wrote). The sweep always
   * re-derives from raw, so any number of passes produce the same result —
   * including passes with a different mode, which must rewrite an already
   * swept node rather than treat its own output as the app's new text.
   *
   * A node the app rewrites (a streamed answer updates the same text node as
   * tokens arrive) shows up as data that matches neither raw nor wrote, and
   * is re-based so nothing the app wrote is lost. */
  const emDashRecords = new WeakMap();
  let emDashTimer = 0;
  let emDashMode = 'off';

  function sweepAnswer(el, mode) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (p && p.closest(DASH_SKIP_SELECTOR)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let node;
    while ((node = walker.nextNode())) {
      let rec = emDashRecords.get(node);
      if (!rec) rec = { raw: node.nodeValue, wrote: node.nodeValue };
      else if (node.nodeValue !== rec.raw && node.nodeValue !== rec.wrote) {
        /* the app rewrote this node under us — a streamed answer does exactly
         * that. Re-base on the new text so nothing the app wrote is lost. */
        rec.raw = node.nodeValue;
      }
      rec.wrote = sweepDashes(rec.raw, mode);
      emDashRecords.set(node, rec);
      if (node.nodeValue !== rec.wrote) node.nodeValue = rec.wrote;
    }
  }

  function applyEmDash() {
    emDashMode = normEmDash(settings.emdash);
    [...document.querySelectorAll('[data-turn-block]')]
      .filter(el => !el.hasAttribute('data-indus-user-anchor'))
      .forEach(el => sweepAnswer(el, emDashMode));
  }

  function scheduleEmDash() {
    if (emDashTimer) window.clearTimeout(emDashTimer);
    emDashTimer = window.setTimeout(() => {
      emDashTimer = 0;
      applyEmDash();
    }, 120);
  }

  /* Put the model's own punctuation back for the paths that must not carry
   * this reading view's punctuation (the Markdown export, the copy of a
   * selection). Returns a function that re-applies the sweep afterwards, so a
   * caller can wrap a synchronous read of the DOM and put things back. */
  function restoreEmDash() {
    const touched = [];
    [...document.querySelectorAll('[data-turn-block]')]
      .filter(el => !el.hasAttribute('data-indus-user-anchor'))
      .forEach(el => {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
          acceptNode(node) {
            const p = node.parentElement;
            if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
            if (p && p.closest(DASH_SKIP_SELECTOR)) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
          }
        });
        let node;
        while ((node = walker.nextNode())) {
          const rec = emDashRecords.get(node);
          if (!rec) continue;
          if (node.nodeValue !== rec.raw) touched.push([node, rec.raw, node.nodeValue]);
          node.nodeValue = rec.raw;
        }
      });
    return () => {
      /* only put back what we took out — the app may have written in between,
       * then re-apply the sweep synchronously so the reader never sees a
       * frame of the model's own dashes while an export reads the text */
      touched.forEach(([node, was]) => {
        const rec = emDashRecords.get(node);
        if (rec && node.nodeValue === rec.raw) node.nodeValue = was;
      });
      applyEmDash();
    };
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

  /* ---------------- message navigation ----------------
   * A long Cowork thread is one column of turns with no way back to the turn
   * you remember. Indus marks each user turn `data-indus-user-anchor` and each
   * answer `data-turn-block` (both valueless), so a turn can be addressed by
   * its index plus a hash of its text — there is no per-message id to lean on.
   * The messages scroll inside `.chat-scrollbar-overlay`, not the document,
   * so jumps go through scrollIntoView, which moves whichever ancestor
   * actually scrolls. */

  const TURN_SEL = '[data-indus-user-anchor], [data-turn-block]';
  const BOOKMARK_KEY = 'sve:bookmarks';
  let bookmarks = {};
  let railHost = null;
  let outlineHost = null;
  let outlineOpen = false;
  let turnsCache = [];
  let railTurns = [];
  let navTimer = 0;
  let pendingG = 0;

  function chatKey() { return location.pathname; }

  function hash8(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36).padStart(7, '0').slice(0, 7);
  }

  /* The turn element also carries the app's own timestamp and footer, so a
   * label read from the whole element ends up as "… greeting 21:46". Read the
   * markdown body only — that is the message the reader recognises. */
  function turnLabel(el) {
    const body = el.querySelector('.sarvam-markdown--user, .sarvam-markdown--response, .sarvam-markdown') || el;
    const t = (body.textContent || '').replace(/\s+/g, ' ').trim();
    return t.length > 52 ? t.slice(0, 52) + '…' : t;
  }

  function escapeHtml(s) {
    const names = { 38: "amp", 60: "lt", 62: "gt", 34: "quot", 39: "#39" };
    return String(s).replace(/[&<>"']/g, c => "&" + names[c.charCodeAt(0)] + ";");
  }

  /* querySelectorAll returns the markers in document order already — user,
   * answer, user, answer … — and sorting them again is how a reversed turn
   * list gets shipped. A wrapper that itself matches (some builds group a
   * pair) is dropped in favour of the outermost element, so one turn is never
   * counted twice. */
  /* ---- find in this conversation ----
   * Ctrl+F is the browser's page find and Indus' chat pane is a scrollable
   * overlay inside the page, so it cannot find a phrase from an answer two
   * screens up. CSS Custom Highlights mark the matches without touching a
   * single text node — the app owns the streaming DOM and the em-dash sweep
   * keeps records keyed by node, so wrapping matches in <mark> would corrupt
   * both. Each hit is a Range over the app's own text. */
  const SEARCH_STYLE_ID = 'sve-search-highlights';
  const HIT_ALL = 'sve-find-all';
  const HIT_NOW = 'sve-find-current';
  let searchHost = null;
  let searchOpen = false;
  let searchTimer = 0;
  let searchHits = [];
  let searchHit = 0;

  function ensureSearchStyle() {
    if (document.getElementById(SEARCH_STYLE_ID) || !document.head) return;
    const s = document.createElement('style');
    s.id = SEARCH_STYLE_ID;
    s.textContent =
      '::highlight(sve-find-all){background:#ffd54a;color:#111;}' +
      '::highlight(sve-find-current){background:#ff8f3f;color:#111;}';
    document.head.appendChild(s);
  }

  function clearHighlights() {
    if (typeof CSS === 'undefined' || !CSS.highlights) return;
    CSS.highlights.delete(HIT_ALL);
    CSS.highlights.delete(HIT_NOW);
  }

  function collectHits(query) {
    searchHits = [];
    searchHit = 0;
    const q = query.trim().toLowerCase();
    if (!q || typeof CSS === 'undefined' || !CSS.highlights) return;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const el = node.parentElement;
        return el && el.textContent && el.closest('[data-indus-user-anchor], [data-turn-block]')
          ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    let node;
    while ((node = walker.nextNode())) {
      const text = node.nodeValue.toLowerCase();
      let from = 0, at;
      while ((at = text.indexOf(q, from)) !== -1) {
        const r = document.createRange();
        r.setStart(node, at);
        r.setEnd(node, at + q.length);
        searchHits.push(r);
        from = at + q.length;
      }
    }
  }

  function paintHits() {
    clearHighlights();
    if (!searchHost || !searchHits.length) { updateSearchCount(); return; }
    ensureSearchStyle();
    CSS.highlights.set(HIT_ALL, new Highlight(...searchHits));
    CSS.highlights.set(HIT_NOW, new Highlight(searchHits[searchHit]));
    updateSearchCount();
  }

  function updateSearchCount() {
    if (!searchHost) return;
    const count = searchHost.shadowRoot && searchHost.shadowRoot.querySelector('.count');
    if (count) count.textContent = searchHits.length ? (searchHit + 1) + '/' + searchHits.length : 'no matches';
  }

  function stepHit(dir) {
    if (!searchHits.length) return;
    searchHit = (searchHit + dir + searchHits.length) % searchHits.length;
    paintHits();
    const rect = searchHits[searchHit].getBoundingClientRect();
    const el = scrollerEl();
    if (rect && el && rect.height) {
      const box = el.getBoundingClientRect();
      el.scrollTop += rect.top - box.top - 140;
      lastJumpTop = Math.round(el.scrollTop);
      updatePill();
    }
  }

  function runSearch() {
    const input = searchHost && searchHost.shadowRoot && searchHost.shadowRoot.querySelector('.find');
    if (!input) return;
    collectHits(input.value);
    paintHits();
    if (searchHits.length) stepHit(0);
  }

  function toggleSearch(force) {
    const want = force === undefined ? !searchOpen : !!force;
    if (!want) {
      window.clearTimeout(searchTimer);
      clearHighlights();
      searchHits = [];
      searchHit = 0;
      searchOpen = false;
      if (searchHost) { searchHost.remove(); searchHost = null; }
      return;
    }
    if (searchOpen && searchHost) {
      const input = searchHost.shadowRoot.querySelector('.find');
      if (input) input.focus();
      return;
    }
    if (!document.body) return;
    searchHost = document.createElement('div');
    searchHost.id = 'sve-search-host';
    const shadow = searchHost.attachShadow({ mode: 'open' });
    shadow.innerHTML =
      '<style>' +
      ':host{all:initial;font-family:"Matter",system-ui,sans-serif;}' +
      '.wrap{position:fixed;right:14px;top:76px;z-index:2147482100;display:flex;align-items:center;' +
      'gap:5px;padding:6px 8px;border:1px solid var(--sve-border,#ddd);border-radius:10px;' +
      'background:var(--sve-card,#fff);box-shadow:0 8px 26px rgba(0,0,0,.22);}' +
      '.find{width:190px;padding:5px 7px;border:1px solid var(--sve-border,#ccc);border-radius:6px;' +
      'background:var(--sve-surface,#fff);color:var(--sve-text,#111);font:13px/1.2 inherit;}' +
      '.count{min-width:58px;text-align:center;color:var(--sve-muted,#666);font:11.5px/1 inherit;}' +
      'button{border:0;background:transparent;color:var(--sve-muted,#666);cursor:pointer;' +
      'font:600 13px/1 system-ui,sans-serif;padding:3px 5px;border-radius:5px;}' +
      'button:hover{color:var(--sve-accent,#516cdc);background:var(--sve-border,#eee);}' +
      '</style><div class="wrap">' +
      '<input class="find" type="search" aria-label="Find in this conversation" placeholder="Find in chat…">' +
      '<span class="count" aria-live="polite">no matches</span>' +
      '<button class="prev" title="Previous match" aria-label="Previous match">↑</button>' +
      '<button class="next" title="Next match" aria-label="Next match">↓</button>' +
      '<button class="close" title="Close search" aria-label="Close search">✕</button></div>';
    const input = shadow.querySelector('.find');
    input.addEventListener('input', () => {
      window.clearTimeout(searchTimer);
      searchTimer = window.setTimeout(runSearch, 180);
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); stepHit(e.shiftKey ? -1 : 1); }
      else if (e.key === 'Escape') { e.preventDefault(); toggleSearch(false); }
    });
    shadow.querySelector('.next').addEventListener('click', () => stepHit(1));
    shadow.querySelector('.prev').addEventListener('click', () => stepHit(-1));
    shadow.querySelector('.close').addEventListener('click', () => toggleSearch(false));
    document.body.appendChild(searchHost);
    searchOpen = true;
    input.focus();
  }

  function clearSearchForNewChat() {
    if (searchOpen) toggleSearch(false);
  }
  function readTurns() {
    const els = [...document.querySelectorAll(TURN_SEL)]
      .filter(el => !el.parentElement || !el.parentElement.closest(TURN_SEL));
    const key = chatKey();
    return els.map((el, i) => ({
      el,
      index: i,
      role: el.hasAttribute('data-indus-user-anchor') ? 'user' : 'resp',
      id: key + ':' + i + ':' + hash8(el.textContent || '')
    }));
  }

  /* ---- hold the reading position ----
   * Indus pins the transcript to the bottom while an answer streams, and once
   * more when the answer lands: measured live, a reader who scrolled up
   * mid-stream was back at the bottom within ~1.4s. The app only ever writes
   * scrollTop, so the reader's place is defended by watching that value rather
   * than by listening for scroll events — a programmatic scroll fires no event
   * in a background tab (where the e2e fixture sits), and the rail's spy is a
   * timer for the same reason. */
  const SCROLLER_SEL = '.chat-scrollbar-overlay, [class*="chat-scrollbar-overlay"]';
  let heldTop = null;        /* the position we defend; null = not defending */
  let lastUserIntent = 0;    /* when the reader last turned the wheel themselves */
  let lastJumpTop = null;    /* where the reader was before a jump */
  let lastRespLen = -1;      /* answer length, to see a stream without app APIs */
  let lastChangeAt = 0;
  let holdTimer = 0;
  let pendingApos = 0;

  function scrollerEl() {
    return document.querySelector(SCROLLER_SEL);
  }

  /* "is an answer arriving" without reaching into the app: a response body
   * whose length changed since the last look is streaming, and it keeps
   * counting as live for a while after the last token — the final pin lands
   * *after* the stream settles, which is when the yank was measured.
   *
   * The first sighting of a page is never a stream: it is the extension
   * booting on a page that already holds a finished conversation. Treating
   * it as one would arm the hold at wherever the reader happens to be —
   * which on a fresh load is the top — and defend that spot for seconds
   * against the reader's own scrolling. */
  function streamIsLive() {
    const len = [...document.querySelectorAll('.sarvam-markdown--response')]
      .reduce((n, e) => n + (e.textContent || '').length, 0);
    const now = Date.now();
    if (lastRespLen === -1) { lastRespLen = len; lastChangeAt = now; return false; }
    if (len !== lastRespLen) { lastRespLen = len; lastChangeAt = now; return true; }
    return now - lastChangeAt < 1600;
  }

  /* A wheel or touch is the only thing that means "I am reading here now". It
   * arms the hold wherever the reader stopped, and drops it again at the
   * bottom — following a fresh answer is what they asked for there. */
  window.addEventListener('wheel', () => {
    lastUserIntent = Date.now();
    if (!settings.holdScroll) return;
    const el = scrollerEl();
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    if (el.scrollTop >= max - 8) { heldTop = null; return; }
    if (heldTop === null && el.scrollTop <= max - 64) heldTop = el.scrollTop;
    else heldTop = el.scrollTop;
    startHoldPoll();
  }, { capture: true, passive: true });

  /* A stream that starts while the reader is already reading above the bottom
   * is the case the reviews complain about: the first pin would move them, so
   * the hold is armed before it happens. */
  function armHoldForStream() {
    if (!settings.holdScroll || heldTop !== null) return;
    const el = scrollerEl();
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 8) return;
    if (el.scrollTop <= max - 64) { heldTop = el.scrollTop; startHoldPoll(); }
  }

  function holdCheck() {
    if (!settings.holdScroll || heldTop === null) return;
    const el = scrollerEl();
    if (!el) { heldTop = null; return; }
    /* the reader moved less than a moment ago: that scroll is theirs */
    if (Date.now() - lastUserIntent < 400) return;
    if (Math.abs(el.scrollTop - heldTop) > 8) el.scrollTop = heldTop;
  }

  function startHoldPoll() {
    if (holdTimer) return;
    holdTimer = window.setInterval(() => {
      if (heldTop === null || !settings.holdScroll) { stopHoldPoll(); return; }
      if (!streamIsLive() && Date.now() - lastChangeAt > 6000) {
        heldTop = null;
        stopHoldPoll();
        return;
      }
      holdCheck();
    }, 120);
  }

  function stopHoldPoll() {
    if (holdTimer) { window.clearInterval(holdTimer); holdTimer = 0; }
  }

  function jumpToEl(el) {
    if (!el) return;
    /* a jump is deliberate: the hold stands down so the reader goes where they
     * asked, and the position they left is kept for the return chip */
    const sc = scrollerEl();
    if (sc) lastJumpTop = Math.round(sc.scrollTop);
    heldTop = null;
    el.scrollIntoView({ behavior: 'auto', block: 'start' });
    el.classList.remove('sve-flash');
    void el.offsetWidth;
    el.classList.add('sve-flash');
    window.setTimeout(() => el.classList.remove('sve-flash'), 1300);
    /* mark the landed-on dash immediately: the scroll coalescer may not
     * have run yet, and the reader sees the rail the moment the jump lands */
    updateCurrentMark();
    updatePill();
    showHud();
  }

  /* the return chip: put the reader back where they were reading before the
   * last jump, to the pixel */
  function goBack() {
    const el = scrollerEl();
    if (!el || lastJumpTop === null) return;
    el.scrollTop = lastJumpTop;
    heldTop = null;
    lastJumpTop = null;
    lastUserIntent = Date.now();
    updateCurrentMark();
    updatePill();
    showHud();
  }

  /* ---- the scroll pill: top, bottom, and the way back ---- */

  const PILL_STYLE = `
    :host { all: initial; }
    .wrap {
      position: fixed; right: 14px; bottom: 136px; z-index: 2147482000;
      display: flex; flex-direction: column; align-items: center; gap: 6px;
      font-family: "Matter", system-ui, sans-serif;
    }
    button {
      width: 30px; height: 30px; border: 1px solid var(--sve-border, #ddd);
      border-radius: 9px; background: var(--sve-card, #fff); color: var(--sve-muted, #666);
      box-shadow: 0 4px 14px rgba(0,0,0,.18); cursor: pointer; padding: 0;
      display: grid; place-items: center;
      font: 600 13px/1 system-ui, sans-serif;
    }
    button:hover { color: var(--sve-accent, #516cdc); border-color: var(--sve-accent, #516cdc); }
    .back { width: auto; padding: 0 9px; font-size: 11.5px;
            display: inline-flex; align-items: center; gap: 4px; }
  `;

  let pillHost = null;

  function ensurePill() {
    if (!settings.showScrollPill) return removePill();
    if (pillHost) return;
    if (!document.body) return;
    pillHost = document.createElement('div');
    pillHost.id = 'sve-pill-host';
    pillHost.style.cssText = 'position:fixed;right:0;bottom:0;z-index:2147482000;pointer-events:none;';
    const shadow = pillHost.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<style>' + PILL_STYLE + '</style>' +
      '<div class="wrap">' +
        '<button type="button" class="up" title="Jump to the first prompt" aria-label="Jump to the top">↑</button>' +
        '<button type="button" class="back" title="Back to where you were reading" aria-label="Back to the previous reading position">← Back</button>' +
        '<button type="button" class="down" title="Jump to the latest answer" aria-label="Jump to the bottom">↓</button>' +
      '</div>';
    shadow.querySelector('.wrap').style.pointerEvents = 'auto';
    shadow.querySelector('.up').addEventListener('click', () => {
      const el = scrollerEl();
      if (el) pillMove(el, 0);
    });
    shadow.querySelector('.down').addEventListener('click', () => {
      const el = scrollerEl();
      if (el) pillMove(el, el.scrollHeight);
    });
    shadow.querySelector('.back').addEventListener('click', goBack);
    document.body.appendChild(pillHost);
    updatePill();
  }

  function removePill() {
    if (pillHost) { pillHost.remove(); pillHost = null; }
  }

  /* the pill's own moves are jumps like any other: the position the reader
   * left is kept for the return chip, and the hold stands down rather than
   * fighting them */
  function pillMove(el, top) {
    lastJumpTop = Math.round(el.scrollTop);
    lastUserIntent = Date.now();
    el.scrollTop = top;
    heldTop = null;
    updateCurrentMark();
    updatePill();
    showHud();
  }

  function updatePill() {
    if (!pillHost) return;
    const el = scrollerEl();
    if (!el || !settings.showScrollPill) { pillHost.style.display = 'none'; return; }
    pillHost.style.display = '';
    const max = el.scrollHeight - el.clientHeight;
    const top = el.scrollTop;
    const sr = pillHost.shadowRoot;
    sr.querySelector('.up').style.visibility = top > 240 ? 'visible' : 'hidden';
    sr.querySelector('.down').style.visibility = top < max - 240 ? 'visible' : 'hidden';
    sr.querySelector('.back').style.display = lastJumpTop !== null ? '' : 'none';
  }

  /* The rail is prompts only, so "current" is the last prompt whose top has
   * passed the reading line. While an answer is on screen its owning prompt
   * stays marked, which is what the rail is for. */
  function currentRailIndex() {
    let current = 0;
    railTurns.forEach((t, i) => {
      if (t.el.getBoundingClientRect().top <= 90) current = i;
    });
    return current;
  }

  function toggleStar(turn) {
    if (!turn) return;
    if (bookmarks[turn.id]) delete bookmarks[turn.id];
    else bookmarks[turn.id] = {
      chat: chatKey(),
      index: turn.index,
      role: turn.role,
      label: turnLabel(turn.el),
      createdAt: Date.now()
    };
    persistBookmarks();
  }

  function persistBookmarks() {
    if (hasStorage) {
      try { chrome.storage.sync.set({ [BOOKMARK_KEY]: bookmarks }); } catch (_) {}
    }
    syncStars();
    /* the rail's dash thickness is the bookmark cue, so it has to change the
     * moment the star does — including a star clicked in the outline. Update
     * the marks in place rather than re-rendering the strip: a hold is still
     * in progress at this point and must not have its element replaced. */
    if (railHost) {
      const marks = railHost.shadowRoot ? railHost.shadowRoot.querySelectorAll('.mark') : [];
      marks.forEach((m, i) => {
        const t = railTurns[i];
        if (t) m.setAttribute('aria-pressed', String(!!bookmarks[t.id]));
      });
    }
    if (outlineOpen && outlineHost) {
      outlineHost.shadowRoot.querySelectorAll('.star').forEach(s => {
        const t = turnsCache[Number(s.dataset.i)];
        if (t) s.setAttribute('aria-pressed', String(!!bookmarks[t.id]));
      });
    }
  }

  function syncStars() {
    document.querySelectorAll('.sve-starred').forEach(el => el.classList.remove('sve-starred'));
    turnsCache.forEach(t => { if (bookmarks[t.id]) t.el.classList.add('sve-starred'); });
  }

  /* ---- the rail: one dash per prompt, evenly stacked in the middle ----
   * Answers have no marker of their own: the rail is for the messages you
   * sent. The dashes are a fixed, evenly spaced stack rather than a map of
   * content offsets — answer lengths vary wildly, so content positions left
   * the gaps ragged. The stack is centred in the viewport; when a chat has
   * more prompts than fit, the strip scrolls instead of shrinking the gaps. */

  const RAIL_STYLE = `
    :host { all: initial; }
    .wrap {
      position: relative;
      font-family: "Matter", system-ui, -apple-system, "Segoe UI", sans-serif;
    }
    .strip {
      display: flex; flex-direction: column; align-items: center; justify-content: safe center;
      width: 24px;
    }
    .mark {
      flex: 0 0 auto; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 6px;
      display: flex; align-items: center; justify-content: center;
      background: transparent; cursor: pointer;
    }
    .mark::before {
      content: ""; display: block; width: 10px; height: var(--dash-h, 2px); border-radius: 1px;
      background: var(--sve-muted, #888); opacity: .7;
      transition: width .12s ease, height .12s ease, background-color .12s ease, opacity .12s ease;
    }
    .mark:hover::before, .mark:focus-visible::before { width: 16px; opacity: 1; }
    .mark[aria-current="true"]::before { width: 18px; background: var(--sve-accent, #516cdc); opacity: 1; }
    .mark[aria-pressed="true"]::before { height: 3px; background: var(--sve-accent, #516cdc); opacity: 1; }
    .mark:focus-visible { outline: 2px solid var(--sve-accent, #516cdc); outline-offset: 0; }
    .preview {
      position: absolute; right: calc(100% + 8px); top: 50%; transform: translateY(-50%);
      width: 264px; max-height: 220px; overflow: hidden; box-sizing: border-box;
      padding: 9px 11px; border: 1px solid var(--sve-border, #ddd); border-radius: 10px;
      background: var(--sve-card, #fff); box-shadow: 0 10px 32px rgba(0,0,0,.26);
      color: var(--sve-text, #111); font-size: 12px; line-height: 1.45; pointer-events: none;
      white-space: normal; word-break: break-word; z-index: 2;
    }
    .preview[hidden] { display: none; }
    .preview .who { display: block; font-size: 10px; letter-spacing: .06em; text-transform: uppercase;
      opacity: .55; margin-bottom: 4px; }
    .preview .ans { display: block; margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--sve-border, #eee);
      opacity: .7; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
    .hud {
      position: absolute; right: 0; top: -34px; padding: 3px 8px; border-radius: 8px;
      background: var(--sve-card, #fff); border: 1px solid var(--sve-border, #ddd);
      color: var(--sve-muted, #666); font: 600 11px/1 system-ui, sans-serif;
      opacity: 0; transform: translateY(3px); transition: opacity .16s, transform .16s; pointer-events: none;
    }
    .hud.on { opacity: 1; transform: translateY(0); }
    .open {
      position: absolute; left: 50%; top: calc(100% + 6px); transform: translateX(-50%);
      width: 18px; height: 18px;
      font: 600 10px/1 system-ui, sans-serif; color: var(--sve-muted, #888);
      background: var(--sve-card, #fff); border: 1px solid var(--sve-border, #ddd);
      border-radius: 6px; cursor: pointer; padding: 0;
    }
    .open:hover { color: var(--sve-accent, #516cdc); }
  `;

  function removeRail() {
    if (railHost) { railHost.remove(); railHost = null; }
  }

  /* hovering or focusing a dash peeks the whole prompt and the opening of
   * its answer — the native title tooltip is slow and truncates, and the
   * reader should not have to click to know which dash is which */
  let hudTimer = 0;
  function showPreview(i) {
    if (!railHost || !railHost.shadowRoot) return;
    const card = railHost.shadowRoot.querySelector('.preview');
    const turn = railTurns[i];
    if (!card || !turn) return;
    const answer = turnsCache[turn.index + 1];
    const prompt = turnLabel(turn.el).slice(0, 300);
    const ans = answer && answer.role === 'resp' ? turnLabel(answer.el).slice(0, 180) : '';
    card.innerHTML = '<span class="who">Prompt ' + (i + 1) + ' of ' + railTurns.length + '</span>' +
      escapeHtml(prompt) + (ans ? '<span class="ans">' + escapeHtml(ans) + '</span>' : '');
    card.hidden = false;
  }
  function hidePreview() {
    if (railHost && railHost.shadowRoot) {
      const card = railHost.shadowRoot.querySelector('.preview');
      if (card) card.hidden = true;
    }
  }
  function showHud() {
    if (!railHost || !railHost.shadowRoot || !railTurns.length) return;
    const hud = railHost.shadowRoot.querySelector('.hud');
    if (!hud) return;
    hud.textContent = (currentRailIndex() + 1) + '/' + railTurns.length;
    hud.classList.add('on');
    window.clearTimeout(hudTimer);
    hudTimer = window.setTimeout(() => hud.classList.remove('on'), 1400);
  }

  function ensureRail() {
    if (!settings.showRail) return removeRail();
    if (railHost) return;
    if (!document.body) return;

    railHost = document.createElement('div');
    railHost.id = 'sve-rail-host';
    railHost.style.cssText = 'position:fixed;right:10px;top:50%;transform:translateY(-50%);z-index:2147482000;';
    const shadow = railHost.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<style>' + RAIL_STYLE + '</style>' +
      '<div class="wrap"><div class="strip" role="list" aria-label="Prompts"></div>' +
        '<div class="preview" hidden></div><div class="hud" aria-live="polite"></div>' +
        '<button class="open" type="button" title="Conversation outline (Alt+Shift+O)">≡</button></div>';

    const strip = shadow.querySelector('.strip');
    const openBtn = shadow.querySelector('.open');
    openBtn.addEventListener('click', () => toggleOutline());

    let pressTimer = 0;
    let longFired = false;
    /* One press handler behind both event families: a CDP-driven click in a
     * headless Chrome fires mouse events but not pointer events, and either
     * one alone must arm the hold. Clearing first means a press that produces
     * both still arms exactly one timer. */
    const startPress = i => {
      window.clearTimeout(pressTimer);
      longFired = false;
      pressTimer = window.setTimeout(() => {
        longFired = true;
        toggleStar(railTurns[i]);
      }, 520);
    };
    const markIndex = e => {
      const mark = e.target.closest && e.target.closest('.mark');
      return mark ? Number(mark.dataset.i) : -1;
    };
    ['pointerdown', 'mousedown'].forEach(ev =>
      strip.addEventListener(ev, e => { const i = markIndex(e); if (i >= 0) startPress(i); }));
    ['pointerup', 'pointerleave', 'pointercancel', 'mouseup', 'mouseleave'].forEach(ev =>
      strip.addEventListener(ev, () => window.clearTimeout(pressTimer)));
    strip.addEventListener('click', e => {
      const i = markIndex(e);
      if (i < 0) return;
      if (longFired) { longFired = false; return; }
      jumpToEl(railTurns[i] && railTurns[i].el);
    });

    document.body.appendChild(railHost);
  }

  function renderRail() {
    if (!railHost || !settings.showRail) return;
    const strip = railHost.shadowRoot && railHost.shadowRoot.querySelector('.strip');
    if (!strip) return;
    if (!railTurns.length) { removeRail(); return; }

    /* Fit every dash inside the viewport instead of letting the stack grow
     * past the edges and scroll: step is the centre-to-centre distance, so
     * the stack is always avail tall at most. Clear of the app header at the
     * top and the theme FAB plus the outline button at the bottom. Below a
     * 4px step the dash thins to 1px so neighbours stay visually separate. */
    const avail = Math.max(120, window.innerHeight - 340);
    const step = Math.max(0.5, Math.min(32, avail / railTurns.length));
    const dashH = step < 4 ? '1px' : '2px';
    strip.style.height = (step * railTurns.length).toFixed(2) + 'px';

    strip.innerHTML = railTurns.map((t, i) => {
      const label = turnLabel(t.el);
      return '<button type="button" class="mark" data-i="' + i + '" ' +
        'style="height:' + step.toFixed(2) + 'px" ' +
        'title="' + escapeHtml(label) + '" ' +
        'aria-label="Prompt ' + (i + 1) + ' of ' + railTurns.length + ': ' + escapeHtml(label) + '" ' +
        'aria-current="' + (i === currentRailIndex() ? 'true' : 'false') + '" ' +
        'aria-pressed="' + (bookmarks[t.id] ? 'true' : 'false') + '"></button>';
    }).join('');

    strip.style.setProperty('--dash-h', dashH);
    hidePreview();
    strip.querySelectorAll('.mark').forEach((m, i) => {
      m.addEventListener('mouseenter', () => showPreview(i));
      m.addEventListener('focus', () => showPreview(i));
      m.addEventListener('mouseleave', hidePreview);
      m.addEventListener('blur', hidePreview);
    });
    updateCurrentMark();
  }

  function updateCurrentMark() {
    if (!railHost || !railTurns.length) return;
    const marks = railHost.shadowRoot ? railHost.shadowRoot.querySelectorAll('.mark') : [];
    if (!marks.length) return;
    const current = currentRailIndex();
    marks.forEach((m, i) => m.setAttribute('aria-current', String(i === current)));
  }

  /* ---- the outline: every prompt, and the headings under it ---- */

  const OUTLINE_STYLE = `
    :host { all: initial; }
    .wrap {
      font-family: "Matter", system-ui, -apple-system, "Segoe UI", sans-serif;
      width: 300px; max-height: min(70vh, 620px); display: flex; flex-direction: column;
      background: var(--sve-card, #fff); border: 1px solid var(--sve-border, #ddd);
      border-radius: 12px; box-shadow: 0 18px 50px rgba(0,0,0,.28); overflow: hidden;
    }
    .head { display: flex; align-items: center; gap: 8px; padding: 8px 10px 6px; }
    .head b { font-size: 12px; letter-spacing: .04em; text-transform: uppercase; opacity: .6; flex: 1; }
    .head button { border: 0; background: transparent; color: var(--sve-muted, #888); cursor: pointer; font-size: 13px; }
    .search { margin: 0 10px 8px; padding: 5px 8px; font-size: 12px; border-radius: 8px;
              border: 1px solid var(--sve-border, #ddd); background: var(--sve-bg, #fff); color: var(--sve-text, #111); }
    .list { overflow-y: auto; padding: 0 6px 8px; }
    .row { display: flex; align-items: center; gap: 6px; width: 100%; text-align: left;
           padding: 5px 7px; border: 0; border-radius: 8px; cursor: pointer; background: transparent;
           color: var(--sve-text, #111); font: 13px/1.35 inherit; }
    .row:hover { background: var(--sve-border, #eee); }
    .row .t { flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .row .star { border: 0; background: transparent; cursor: pointer; color: var(--sve-muted, #aaa);
                 font-size: 12px; padding: 0 2px; }
    .row .star[aria-pressed="true"] { color: var(--sve-accent, #516cdc); }
    .row.head { padding-left: 18px; font-size: 12px; color: var(--sve-muted, #777); }
    .empty { padding: 10px; font-size: 12px; color: var(--sve-muted, #888); }
  `;

  function removeOutline() {
    if (outlineHost) { outlineHost.remove(); outlineHost = null; }
    outlineOpen = false;
  }

  function ensureOutline() {
    if (outlineHost) return;
    if (!document.body) return;
    outlineHost = document.createElement('div');
    outlineHost.id = 'sve-outline-host';
    outlineHost.style.cssText = 'position:fixed;right:34px;top:56px;z-index:2147482000;display:none;';
    const shadow = outlineHost.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<style>' + OUTLINE_STYLE + '</style>' +
      '<div class="wrap" role="dialog" aria-modal="true" aria-label="Conversation outline">' +
        '<div class="head"><b>Outline</b><button type="button" class="close" title="Close">✕</button></div>' +
        '<input class="search" type="search" placeholder="Filter this conversation…" aria-label="Filter">' +
        '<div class="list"></div>' +
      '</div>';

    shadow.querySelector('.close').addEventListener('click', () => toggleOutline(false));
    /* arrows move between rows; Tab stays in the panel while it is open */
    shadow.addEventListener('keydown', e => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Tab') return;
      const focusable = [...shadow.querySelectorAll('button, input')].filter(el => el.offsetParent !== null);
      if (!focusable.length) return;
      const at = focusable.indexOf(e.target);
      if (e.key === 'Tab') {
        e.preventDefault();
        const next = e.shiftKey ? (at <= 0 ? focusable.length - 1 : at - 1) : (at + 1) % focusable.length;
        focusable[next].focus();
      } else {
        const rows = focusable.filter(el => el.classList.contains('row'));
        if (!rows.length) return;
        e.preventDefault();
        const rowAt = rows.indexOf(e.target);
        const next = e.key === 'ArrowDown' ? Math.min(rows.length - 1, rowAt + 1) : Math.max(0, rowAt - 1);
        rows[next].focus();
      }
    });
    const search = shadow.querySelector('.search');
    search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      const rows = [...shadow.querySelectorAll('.row')];
      rows.forEach(row => {
        row.style.display = !q || row.dataset.text.includes(q) ? '' : 'none';
      });
      /* a turn row stays visible when one of its own headings matches, so
       * filtering by a heading keeps the prompt it belongs to */
      const groups = new Map();
      rows.forEach(row => {
        const g = row.dataset.keep;
        if (!g) return;
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push(row);
      });
      groups.forEach(groupRows => {
        const turnRow = groupRows.find(r => r.dataset.turn === undefined);
        if (!turnRow || turnRow.style.display !== 'none') return;
        const headVisible = groupRows.some(r => r !== turnRow && r.style.display !== 'none');
        if (headVisible) turnRow.style.display = '';
      });
    });
    document.body.appendChild(outlineHost);
  }

  function renderOutline() {
    if (!outlineHost || !outlineOpen) return;
    const list = outlineHost.shadowRoot && outlineHost.shadowRoot.querySelector('.list');
    if (!list) return;
    if (!turnsCache.length) { list.innerHTML = '<div class="empty">No messages in this chat yet.</div>'; return; }

    const rows = [];
    let group = 0;
    let lastUserRow = null;
    turnsCache.forEach(t => {
      if (t.role === 'user') {
        group++;
        const label = turnLabel(t.el);
        rows.push('<button type="button" class="row" data-i="' + t.index + '" data-text="' + escapeHtml(label.toLowerCase()) + '" data-keep="' + group + '">' +
          '<span class="t">' + escapeHtml(label) + '</span>' +
          '<span class="star" data-i="' + t.index + '" aria-pressed="' + (bookmarks[t.id] ? 'true' : 'false') + '" title="Bookmark this turn">★</span></button>');
        lastUserRow = group;
      } else {
        const heads = [...t.el.querySelectorAll('h1, h2, h3, h4')].slice(0, 8);
        heads.forEach(h => {
          const text = (h.textContent || '').replace(/\s+/g, ' ').trim();
          if (!text) return;
          rows.push('<button type="button" class="row head" data-el="' + heads.indexOf(h) + '" data-turn="' + t.index + '" data-keep="' + group + '" data-text="' + escapeHtml(text.toLowerCase()) + '">' +
            '<span class="t">' + escapeHtml(text) + '</span></button>');
        });
      }
    });
    list.innerHTML = rows.join('') || '<div class="empty">No messages in this chat yet.</div>';
  }

  function toggleOutline(force) {
    const want = force === undefined ? !outlineOpen : force;
    if (!want) return removeOutline();
    ensureOutline();
    if (!outlineHost) return;
    outlineOpen = true;
    outlineHost.style.display = '';
    renderOutline();
    const search = outlineHost.shadowRoot && outlineHost.shadowRoot.querySelector('.search');
    if (search) search.focus();
  }

  /* outline clicks: turn rows jump, heading rows jump to the heading, stars
   * toggle. A shadow root retargets its events to the host, so the path is
   * read with composedPath() — closest() would only ever see the host. */
  document.addEventListener('click', e => {
    if (!outlineHost || !outlineOpen) return;
    const path = e.composedPath ? e.composedPath() : [];
    const inOutline = path.includes(outlineHost);
    const inRail = !!railHost && path.includes(railHost);
    if (!inOutline && !inRail) { toggleOutline(false); return; }
    if (!inOutline) return;
    const star = path.find(n => n.classList && n.classList.contains('star'));
    const row = path.find(n => n.classList && n.classList.contains('row'));
    if (star) {
      e.preventDefault();
      e.stopPropagation();
      toggleStar(turnsCache[Number(star.dataset.i)]);
      return;
    }
    if (!row) return;
    if (row.dataset.turn !== undefined) {
      const turn = turnsCache[Number(row.dataset.turn)];
      const heads = turn ? [...turn.el.querySelectorAll('h1, h2, h3, h4')] : [];
      jumpToEl(heads[Number(row.dataset.el)] || (turn && turn.el));
    } else {
      jumpToEl(turnsCache[Number(row.dataset.i)] && turnsCache[Number(row.dataset.i)].el);
    }
  }, true);

  function rebuildNav() {
    const turns = readTurns();
    const chat = chatKey();
    turns._chat = chat;
    if (chat !== (turnsCache._chat || '')) {
      /* navigating to another chat: last chat's highlights are meaningless */
      document.querySelectorAll('.sve-starred').forEach(el => el.classList.remove('sve-starred'));
      clearSearchForNewChat();
    }
    turnsCache = turns;
    railTurns = turns.filter(t => t.role === 'user');
    syncStars();
    if (settings.showRail) ensureRail(); else removeRail();
    if (railHost) renderRail();
    if (outlineOpen) renderOutline();
    updateCurrentMark();
    /* a stream that starts here arms the hold before the app's first pin */
    if (settings.holdScroll && streamIsLive()) armHoldForStream();
    updatePill();
  }

  function scheduleNav() {
    if (navTimer) window.clearTimeout(navTimer);
    navTimer = window.setTimeout(() => {
      navTimer = 0;
      rebuildNav();
    }, 250);
  }

  /* Coalesce scroll updates with a short timer rather than rAF: a background
   * tab (the e2e fixture sits behind the popup) throttles timers to about 1s
   * but pauses rAF entirely, and the current dash must still be correct when
   * the reader comes back. 80ms is under one frame of visible scrolling. */
  let markTimer = 0;
  window.addEventListener('scroll', () => {
    if (markTimer) return;
    markTimer = window.setTimeout(() => {
      markTimer = 0;
      updateCurrentMark();
      updatePill();
    }, 80);
  }, { capture: true, passive: true });

  /* the stack is sized from the viewport, so a resize has to re-fit it */
  window.addEventListener('resize', () => scheduleNav(), { passive: true });

  /* j/k between prompts, gg/G to the first and last — never while the reader
   * is typing. The rail is prompt-only, so stepping answers would move the
   * reading position while the marked dash stayed put.
   * A click on a rail dash leaves focus inside the shadow root, and a keydown
   * then retargets to the host — a guard that looked for our own hosts would
   * swallow every key after the first click. composedPath() sees the real
   * focused element, so only our search box counts as "typing here". */
  function onNavKey(e) {
    const path = e.composedPath ? e.composedPath() : [];
    const inOurSearch = path.some(n => n && n.tagName === 'INPUT');
    if (inOurSearch) return;
    const t = e.target;
    const typing = !!t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName || ''));
    if (typing) return;

    if (e.altKey && e.shiftKey && (e.key === 'o' || e.key === 'O')) {
      e.preventDefault();
      toggleOutline();
      return;
    }
    if (e.ctrlKey && e.shiftKey && (e.key === 'f' || e.key === 'F')) {
      e.preventDefault();
      toggleSearch();
      return;
    }
    if (e.key === 'Escape' && searchOpen) { e.preventDefault(); toggleSearch(false); return; }
    if (e.key === 'Escape' && outlineOpen) { e.preventDefault(); toggleOutline(false); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!railTurns.length) return;

    const now = Date.now();
    if (e.key === 'g' && !e.shiftKey) {
      if (now - pendingG < 700) { e.preventDefault(); pendingG = 0; jumpToEl(railTurns[0].el); }
      else pendingG = now;
      return;
    }
    pendingG = 0;
    /* two apostrophes put the reader back where they were reading before the
     * last jump, the way vim's double-quote jump does */
    if (e.key === "'") {
      if (now - pendingApos < 700) { e.preventDefault(); pendingApos = 0; goBack(); }
      else pendingApos = now;
      return;
    }
    pendingApos = 0;

    if (e.key === 'G') { e.preventDefault(); jumpToEl(railTurns[railTurns.length - 1].el); return; }
    if (e.key === 'j' || e.key === 'k') {
      e.preventDefault();
      const cur = currentRailIndex();
      const next = e.key === 'j'
        ? Math.min(railTurns.length - 1, cur + 1)
        : Math.max(0, cur - 1);
      jumpToEl(railTurns[next].el);
    }
  }

  function loadBookmarks() {
    return new Promise(resolve => {
      if (!hasStorage) return resolve();
      try {
        chrome.storage.sync.get(BOOKMARK_KEY, value => {
          bookmarks = (value && value[BOOKMARK_KEY]) || {};
          resolve();
        });
      } catch (_) { resolve(); }
    });
  }

  /* ---------------- the composer: drafts, snippets, quote reply ----------------
   * The sweep proved Indus saves nothing you type: a marker in the composer is
   * gone after a reload, and there are no draft keys in storage. Drafts live
   * in chrome.storage.local rather than sync — a draft is user content and the
   * sync quota is 8KB per item, so a long prompt would fail to save silently. */

  const DRAFT_KEY = 'sve:drafts';
  let drafts = {};
  let draftTimer = 0;
  let draftRestoredFor = '';

  function findComposer() {
    return document.querySelector('.indus-composer .tiptap.ProseMirror, .indus-composer [contenteditable="true"]');
  }

  /* one insert path shared by drafts, snippets and quote reply: replace the
   * draft, then leave the caret at the end so typing continues where it should */
  function insertComposerText(text) {
    const ed = findComposer();
    if (!ed || !text) return false;
    ed.focus();
    const sel = window.getSelection();
    if (sel && sel.selectAllChildren) sel.selectAllChildren(ed);
    document.execCommand('insertText', false, text);
    caretAtEnd(ed);
    return true;
  }

  /* quote reply keeps what is already written and appends the quote */
  function appendComposerText(text) {
    const ed = findComposer();
    if (!ed || !text) return false;
    const has = extractComposerText(ed).length > 0;
    ed.focus();
    caretAtEnd(ed);
    document.execCommand('insertText', false, (has ? '\n\n' : '') + text);
    caretAtEnd(ed);
    return true;
  }

  function caretAtEnd(ed) {
    const sel = window.getSelection();
    if (!sel) return;
    const r = document.createRange();
    r.selectNodeContents(ed);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);
  }

  function extractComposerText(ed) {
    if (!ed) return '';
    /* the composer holds one <p> per line, so textContent would join the
     * lines without their newlines; walk the blocks and keep them */
    const lines = [];
    const push = t => { const s = (t || '').replace(/\u00a0/g, ' '); if (s.trim() !== '' || lines.length) lines.push(s); };
    const walk = node => {
      node.childNodes.forEach(child => {
        if (child.nodeType === Node.TEXT_NODE) { push(child.textContent); return; }
        if (child.nodeType !== Node.ELEMENT_NODE) return;
        const tag = child.tagName.toLowerCase();
        if (tag === 'br') { lines.push(''); return; }
        if (/^(p|div|li|pre|h[1-6]|tr|blockquote)$/.test(tag)) push(child.textContent);
        else walk(child);
      });
    };
    walk(ed);
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function loadDrafts() {
    return new Promise(resolve => {
      try {
        chrome.storage.local.get(DRAFT_KEY, v => { drafts = (v && v[DRAFT_KEY]) || {}; resolve(); });
      } catch (_) { resolve(); }
    });
  }

  function persistDrafts() {
    try { chrome.storage.local.set({ [DRAFT_KEY]: drafts }); } catch (_) {}
  }

  function pruneDrafts() {
    const keys = Object.keys(drafts);
    if (keys.length <= 20) return;
    keys.sort((a, b) => (drafts[a].updatedAt || 0) - (drafts[b].updatedAt || 0));
    keys.slice(0, keys.length - 20).forEach(k => delete drafts[k]);
  }

  function scheduleDraftSave() {
    if (!settings.saveDrafts) return;
    if (draftTimer) window.clearTimeout(draftTimer);
    draftTimer = window.setTimeout(() => {
      draftTimer = 0;
      const ed = findComposer();
      if (!ed) return;
      const text = extractComposerText(ed);
      const chat = chatKey();
      /* an empty composer clears its draft, which covers both "the reader
       * deleted it" and "the app sent it" without hooking the send flow */
      if (!text) {
        if (drafts[chat]) { delete drafts[chat]; persistDrafts(); }
        return;
      }
      drafts[chat] = { text, updatedAt: Date.now() };
      pruneDrafts();
      persistDrafts();
    }, 600);
  }

  /* The app hydrates the composer after the content script runs and its own
   * focus/clear can land after ours, so the restore waits for a composer that
   * is present, empty and stays that way — two sightings 500ms apart — and
   * then fills it once per chat. A route change re-arms it for the new chat. */
  function startDraftWatch() {
    let emptySeen = false;
    let waited = 0;
    let lastChat = '';
    const tick = () => {
      const chat = chatKey();
      if (chat !== lastChat) { lastChat = chat; emptySeen = false; waited = 0; }
      waited += 500;
      if (draftRestoredFor !== chat && settings.saveDrafts) {
        const ed = findComposer();
        const text = ed ? extractComposerText(ed) : '';
        const draft = drafts[chat];
        if (ed && !text && draft && draft.text) {
          if (emptySeen) {
            insertComposerText(draft.text);
            draftRestoredFor = chat;
            return;
          }
          emptySeen = true;
        } else {
          emptySeen = false;
        }
      }
      if (waited < 60000) window.setTimeout(tick, 500);
    };
    window.setTimeout(tick, 600);
  }

  /* ---------------- select-to-quote ---------------- */

  const QUOTE_BAR_STYLE = `
    :host { all: initial; }
    .wrap {
      font-family: "Matter", system-ui, -apple-system, "Segoe UI", sans-serif;
      background: var(--sve-card, #fff); border: 1px solid var(--sve-border, #ddd);
      border-radius: 9px; box-shadow: 0 6px 22px rgba(0,0,0,.20);
      display: flex; align-items: center; gap: 6px; padding: 4px 8px;
    }
    button {
      border: 0; background: transparent; color: var(--sve-accent, #516cdc);
      font: 600 12px/1 inherit; cursor: pointer; padding: 2px 2px;
    }
    button:hover { text-decoration: underline; }
    .quote { color: var(--sve-muted, #666); font-weight: 400; max-width: 220px;
             overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  `;

  let quoteHost = null;

  function ensureQuoteBar() {
    if (quoteHost) return quoteHost;
    if (!document.body) return null;
    quoteHost = document.createElement('div');
    quoteHost.id = 'sve-quote-host';
    quoteHost.style.cssText = 'position:fixed;left:-9999px;top:-9999px;z-index:2147482000;display:none;';
    const shadow = quoteHost.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<style>' + QUOTE_BAR_STYLE + '</style>' +
      '<div class="wrap"><span class="quote"></span><button type="button" class="ask">Ask about this</button></div>';
    shadow.querySelector('.ask').addEventListener('click', () => {
      const text = quoteHost.dataset.sveQuote || '';
      if (text) appendComposerText(text);
      hideQuoteBar();
    });
    document.body.appendChild(quoteHost);
    return quoteHost;
  }

  function hideQuoteBar() {
    if (quoteHost) quoteHost.style.display = 'none';
  }

  /* a selection inside an answer is the only thing that arms the bar; the
   * composer's own selection would fight the caret the reader just placed */
  function showQuoteBar() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return hideQuoteBar();
    const node = sel.getRangeAt(0).commonAncestorContainer;
    const inAnswer = node.nodeType === Node.TEXT_NODE
      ? (node.parentElement && node.parentElement.closest('.sarvam-markdown--response'))
      : (node.closest && node.closest('.sarvam-markdown--response'));
    const text = sel.toString().replace(/\s+/g, ' ').trim();
    if (!inAnswer || !text) return hideQuoteBar();

    const bar = ensureQuoteBar();
    if (!bar) return;
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    bar.dataset.sveQuote = text.split('\n').map(l => '> ' + l).join('\n').replace(/\n{2,}/g, '\n> \n');
    const wrap = bar.shadowRoot && bar.shadowRoot.querySelector('.wrap');
    const bw = wrap ? wrap.offsetWidth : 200;
    const bh = wrap ? wrap.offsetHeight : 28;
    bar.style.left = Math.round(Math.max(8, Math.min(rect.right - bw / 2, window.innerWidth - bw - 8))) + 'px';
    bar.style.top = Math.round(Math.max(8, rect.bottom + 6)) + 'px';
    bar.style.display = '';
    const label = bar.shadowRoot && bar.shadowRoot.querySelector('.quote');
    if (label) label.textContent = text.length > 40 ? text.slice(0, 40) + '…' : text;
  }

  function onSelectionEnd() {
    /* the selection is final only after mouseup/keyup settles */
    window.setTimeout(showQuoteBar, 0);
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
    /* the exported markdown is the model's own text, not this reading view's */
    const restore = restoreEmDash();
    try {
      return exportChatToMarkdownNow();
    } catch (e) {
      throw e;
    } finally {
      restore();
    }
  }

  function exportChatToMarkdownNow() {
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
      settings.emdash = normEmDash(settings.emdash);
      applyAll();
    }

    await Promise.all([loadSettings(), loadBookmarks(), loadDrafts()]);
    applyAll();
    startDraftWatch();

    /* The SPA may hydrate and rewrite the class after us. */
    new MutationObserver(() => { reassert(); }).observe(root, { attributes: true, attributeFilter: ['class'] });

    mq.addEventListener('change', () => {
      if (activeTheme().kind === 'system') applyTheme();
      syncFabIcon();
    });

    if (hasStorage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'sync') return;
        if (changes[BOOKMARK_KEY]) {
          bookmarks = changes[BOOKMARK_KEY].newValue || {};
          rebuildNav();
        }
        for (const key of Object.keys(changes)) settings[key] = changes[key].newValue;
        settings.snow = normSnow(settings.snow);
        settings.emdash = normEmDash(settings.emdash);
        writeCache();
        applyAll();
        syncFabIcon();
      });
    }

    /* window capture, not document: the app's own shortcut handling runs in a
     * window-phase capture listener, so a document listener here never sees an
     * unmodified key — Alt+Shift+O survived (the app ignores modified keys)
     * while j, k, g and G were swallowed. The theme shortcut lives here for
     * the same reason. */
    window.addEventListener('keydown', onNavKey, true);
    window.addEventListener('keydown', onKey, true);
    /* the keydown/keyup listeners are registered at the top of this script,
     * before the storage await — see the note there. */
    /* the composer is the only text the reader types into here, and its input
     * events bubble, so one listener covers every draft save */
    document.addEventListener('input', e => {
      const t = e.target;
      if (t && t.closest && t.closest('.indus-composer')) scheduleDraftSave();
    }, true);
    /* quote reply arms on a finished selection inside an answer */
    document.addEventListener('mouseup', onSelectionEnd, true);
    document.addEventListener('keyup', onSelectionEnd, true);
    document.addEventListener('visibilitychange', syncSnowPlayback);

    /* code blocks and answers stream in; rescan when the DOM changes — the
     * same debounce feeds the line numbers, the unknown-token contrast lift
     * and the message rail, so a long answer costs one pass, not three. */
    new MutationObserver(() => { scheduleCodeScan(); scheduleNav(); scheduleEmDash(); }).observe(root, { childList: true, subtree: true, characterData: true });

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
      /* the popup's bookmark list jumps inside the open chat: the turn keys
       * are index+hash, and only the page knows where the turns are now. */
      if (msg?.type === 'SVE_JUMP_BOOKMARK') {
        const turn = turnsCache.find(t => t.id === msg.key);
        if (turn) jumpToEl(turn.el);
        sendResponse({ ok: Boolean(turn) });
        return true;
      }
      /* a snippet inserted from the popup lands in the composer of the open tab */
      if (msg?.type === 'SVE_INSERT_TEXT') {
        sendResponse({ ok: insertComposerText(String(msg.text || '')) });
        return true;
      }
    });

    window.addEventListener('DOMContentLoaded', () => { ensureFab(); ensureSnow(); ensurePill(); syncFabIcon(); rebuildNav(); });
    ensureSnow();
    syncFabIcon();
  }

  init();
})();
