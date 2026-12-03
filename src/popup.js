/* Sarvam Indus Enhancer — popup */
(() => {
  'use strict';

  const DEFAULTS = { theme: 'auto', codeFontSize: 13, wrap: false, showFab: true, snow: 'light', readingWidth: 'default', codeFont: 'matter-mono', showLineNumbers: false, textSize: 16, textFont: 'matter', showRail: true, showOutline: true, saveDrafts: true, emdash: 'comma', holdScroll: false, showScrollPill: true };
  const BOOKMARK_KEY = 'sve:bookmarks';
  const SNIPPET_KEY = 'sve:snippets';
  const SNOW_MODES = ['off', 'frost', 'light', 'heavy'];
  const READING_WIDTHS = ['narrow', 'default', 'wide', 'full'];
  const normSnow = v => (v === true ? 'light' : v === false ? 'off' : SNOW_MODES.includes(v) ? v : 'light');
  const EMDASH_MODES = ['comma', 'colon', 'space', 'off'];
  const seasonal = () => [11, 0, 1].includes(new Date().getMonth());
  const ENT = { 38: 'amp', 60: 'lt', 62: 'gt', 34: 'quot', 39: '#39' };
  const esc = s => String(s).replace(/[&<>"']/g, c => '&' + ENT[c.charCodeAt(0)] + ';');

  const themes = window.SVE_THEMES || [];
  const byId = window.SVE_THEME_BY_ID || {};
  const swatch = window.SVE_swatch || (() => ['#999', '#777', '#555', '#333']);

  const $ = id => document.getElementById(id);
  const grid = $('themes');
  const size = $('size');
  const sizeOut = $('sizeOut');
  const readingWidth = $('readingWidth');
  const widthOut = $('widthOut');
  const textSize = $('textSize');
  const textSizeOut = $('textSizeOut');
  const textFont = $('textFont');
  const codeFont = $('codeFont');
  const wrap = $('wrap');
  const lineNumbers = $('lineNumbers');
  const fab = $('fab');
  const showRail = $('showRail');
  const showOutline = $('showOutline');
  const emdash = $('emdash');
  const saveDrafts = $('saveDrafts');
  const holdScroll = $('holdScroll');
  const showScrollPill = $('showScrollPill');
  const bmList = $('bmList');
  const bmCount = $('bmCount');
  const snippetList = $('snippetList');
  const snipName = $('snipName');
  const snipBody = $('snipBody');
  const snipSave = $('snipSave');
  const snipHint = $('snipHint');
  const snowModes = $('snowModes');
  const themeName = $('themeName');
  const seasonHint = $('seasonHint');

  let settings = { ...DEFAULTS };

  function tint(theme) {
    const light = theme.kind === 'light' || (theme.kind === 'system' && !window.matchMedia('(prefers-color-scheme: dark)').matches);
    const base = theme.kind === 'system'
      ? (light ? window.SVE_THEME_BY_ID['indus-light'] : window.SVE_THEME_BY_ID['indus-dark'])
      : theme;
    const ui = base.ui;
    const v = window.SVE_vars ? window.SVE_vars(base) : null;
    const pick = (name, fallback) => (v && v[name]) || fallback;
    const r = document.documentElement.style;
    r.setProperty('--p-bg', pick('--sve-bg', ui.bg));
    r.setProperty('--p-card', pick('--sve-card', ui.card));
    r.setProperty('--p-text', pick('--sve-text', ui.text));
    r.setProperty('--p-muted', pick('--sve-muted', ui.muted));
    r.setProperty('--p-border', pick('--sve-border', ui.border));
    /* SVE_vars returns the fitted accent, which is what the page uses. The
     * authored ui.accent can sit below 4.5:1 against ui.accentText (Solarized
     * Light and GitHub Dark both do), and this popup now puts text on it. */
    r.setProperty('--p-accent', pick('--sve-accent', ui.accent));
    r.setProperty('--p-accent-text', pick('--sve-accent-text', ui.accentText || '#ffffff'));
  }

  function renderThemes() {
    grid.innerHTML = themes.map(t => {
      const dots = swatch(t).map(c => '<span style="background:' + c + '"></span>').join('');
      const active = t.id === settings.theme;
      return '<button type="button" class="theme" role="radio" aria-checked="' + active + '" data-theme="' + t.id + '">' +
        '<span class="swatch">' + dots + '</span>' +
        '<span class="name"><span>' + t.name + '</span>' + (active ? '<span class="tick">✓</span>' : '') + '</span>' +
        '</button>';
    }).join('');
    const active = byId[settings.theme];
    themeName.textContent = active ? active.name : '';
    /* The theme name already carries a snowflake, so a card badge only
     * duplicated it (and wrapped the label). A one-line suggestion below the
     * grid says the same thing without damaging the card layout. */
    seasonHint.hidden = !(seasonal() && settings.theme !== 'winter-special');
  }

  function save(patch) {
    settings = { ...settings, ...patch };
    try { chrome.storage.sync.set(patch); } catch (_) {}
  }

  function applyPreview() {
    const t = byId[settings.theme] || byId.auto;
    if (t) tint(t);
  }

  function renderControls() {
    size.value = settings.codeFontSize;
    sizeOut.textContent = settings.codeFontSize + 'px';

    const widthIdx = READING_WIDTHS.indexOf(settings.readingWidth);
    readingWidth.value = Math.max(0, widthIdx);
    const widthLabels = ['Narrow (640px)', 'Default (720px)', 'Wide (1200px)', 'Full (100%)'];
    widthOut.textContent = widthLabels[widthIdx] || widthLabels[1];

    textSize.value = settings.textSize || 16;
    textSizeOut.textContent = (settings.textSize || 16) + 'px';
    textFont.value = settings.textFont || 'matter';
    codeFont.value = settings.codeFont || 'matter-mono';

    wrap.checked = !!settings.wrap;
    lineNumbers.checked = !!settings.showLineNumbers;
    fab.checked = !!settings.showFab;
    showRail.checked = !!settings.showRail;
    showOutline.checked = !!settings.showOutline;
    saveDrafts.checked = settings.saveDrafts !== false;
    holdScroll.checked = !!settings.holdScroll;
    showScrollPill.checked = settings.showScrollPill !== false;
    emdash.value = EMDASH_MODES.includes(settings.emdash) ? settings.emdash : 'comma';
    const mode = normSnow(settings.snow);
    for (const btn of snowModes.querySelectorAll('button')) {
      btn.setAttribute('aria-checked', String(btn.dataset.snow === mode));
    }
    /* snow only exists on the winter theme; grey the control out elsewhere so
     * it can never look like it is silently broken */
    const winter = settings.theme === 'winter-special';
    for (const btn of snowModes.querySelectorAll('button')) btn.disabled = !winter;
    snowModes.style.opacity = winter ? '1' : '.45';
  }

  grid.addEventListener('click', e => {
    const btn = e.target.closest('.theme');
    if (!btn) return;
    settings.theme = btn.dataset.theme;
    save({ theme: settings.theme });
    renderThemes();
    renderControls();
    applyPreview();
  });

  size.addEventListener('input', () => {
    sizeOut.textContent = size.value + 'px';
  });
  size.addEventListener('change', () => save({ codeFontSize: Number(size.value) }));

  readingWidth.addEventListener('input', () => {
    const labels = ['Narrow (640px)', 'Default (720px)', 'Wide (1200px)', 'Full (100%)'];
    widthOut.textContent = labels[readingWidth.value] || labels[1];
  });
  readingWidth.addEventListener('change', () => save({ readingWidth: READING_WIDTHS[readingWidth.value] }));

  textSize.addEventListener('input', () => {
    textSizeOut.textContent = textSize.value + 'px';
  });
  textSize.addEventListener('change', () => save({ textSize: Number(textSize.value) }));

  textFont.addEventListener('change', () => save({ textFont: textFont.value }));
  codeFont.addEventListener('change', () => save({ codeFont: codeFont.value }));

  wrap.addEventListener('change', () => save({ wrap: wrap.checked }));
  lineNumbers.addEventListener('change', () => save({ showLineNumbers: lineNumbers.checked }));
  fab.addEventListener('change', () => save({ showFab: fab.checked }));
  showRail.addEventListener('change', () => save({ showRail: showRail.checked }));
  showOutline.addEventListener('change', () => save({ showOutline: showOutline.checked }));
  saveDrafts.addEventListener('change', () => save({ saveDrafts: saveDrafts.checked }));
  emdash.addEventListener('change', () => { settings.emdash = emdash.value; save({ emdash: settings.emdash }); });
  holdScroll.addEventListener('change', () => save({ holdScroll: holdScroll.checked }));
  showScrollPill.addEventListener('change', () => save({ showScrollPill: showScrollPill.checked }));
  snowModes.addEventListener('click', e => {
    const btn = e.target.closest('button[data-snow]');
    if (!btn || btn.disabled) return;
    settings.snow = btn.dataset.snow;
    save({ snow: settings.snow });
    renderControls();
  });

  /* Bookmarks live in their own storage key (a map of turn-key → entry), so
   * they are shared by the rail, the outline and this list. Jump is a message
   * to the open chat: only the page knows where a turn is right now. */
  function renderBookmarks() {
    try {
      chrome.storage.sync.get(BOOKMARK_KEY, value => {
        const marks = (value && value[BOOKMARK_KEY]) || {};
        const keys = Object.keys(marks).sort((a, b) => (marks[b].createdAt || 0) - (marks[a].createdAt || 0));
        bmCount.textContent = String(keys.length);
        if (!keys.length) {
          bmList.innerHTML = '<div class="empty">None yet — hold a rail dash in the chat to bookmark a prompt.</div>';
          return;
        }
        bmList.innerHTML = keys.map(k => {
          const b = marks[k];
          const label = esc(b.label || '');
          const chat = esc((b.chat || '').replace(/^.*\/c\//, '').slice(0, 8));
          return '<div class="bm" data-k="' + esc(k) + '">' +
            '<span class="t" title="' + label + '">' + label + '</span>' +
            '<span class="where">' + (b.role === 'user' ? 'you' : 'answer') + ' · ' + chat + '</span>' +
            '<button type="button" class="jump">Jump</button>' +
            '<button type="button" class="del" title="Remove bookmark">✕</button></div>';
        }).join('');
      });
    } catch (_) {}
  }

  bmList.addEventListener('click', async e => {
    const row = e.target.closest('.bm');
    if (!row) return;
    const key = row.dataset.k;
    if (e.target.closest('.jump')) {
      try {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tabs.length) await chrome.tabs.sendMessage(tabs[0].id, { type: 'SVE_JUMP_BOOKMARK', key });
      } catch (_) {}
    } else if (e.target.closest('.del')) {
      try {
        const value = await new Promise(res => chrome.storage.sync.get(BOOKMARK_KEY, res));
        const marks = { ...((value && value[BOOKMARK_KEY]) || {}) };
        delete marks[key];
        await new Promise(res => chrome.storage.sync.set({ [BOOKMARK_KEY]: marks }, res));
        renderBookmarks();
      } catch (_) {}
    }
  });

  /* ---- snippets: a local prompt library, inserted into the open chat ---- */
  let snippets = [];
  let editingSnipId = null;

  const readSnippets = () => new Promise(res => {
    try { chrome.storage.local.get(SNIPPET_KEY, v => res((v && v[SNIPPET_KEY]) || [])); }
    catch (_) { res([]); }
  });
  const writeSnippets = list => new Promise(res => {
    snippets = list;
    try { chrome.storage.local.set({ [SNIPPET_KEY]: list }, () => res()); } catch (_) { res(); }
  });

  function renderSnippets() {
    if (!snippets.length) {
      snippetList.innerHTML = '<div class="empty">No snippets yet — save one below.</div>';
      return;
    }
    snippetList.innerHTML = snippets.map(s => {
      const body = esc(s.body || '');
      return '<div class="snip" data-id="' + esc(s.id) + '">' +
        '<div class="snip-t"><b>' + esc(s.name || 'Untitled') + '</b>' +
        '<span class="snip-acts">' +
          '<button type="button" class="ins" title="Insert into the composer">Insert</button>' +
          '<button type="button" class="ed" title="Edit">✎</button>' +
          '<button type="button" class="del" title="Delete">✕</button>' +
        '</span></div>' +
        '<div class="snip-b" title="' + body + '">' + body + '</div>' +
      '</div>';
    }).join('');
  }

  /* {{placeholders}} are asked for once, in order, before the insert */
  function fillPlaceholders(body) {
    const names = [...new Set([...body.matchAll(/\{\{\s*([^}]+?)\s*\}\}/g)].map(m => m[1]))];
    let out = body;
    for (const n of names) {
      const v = window.prompt('Value for {{' + n + '}}', '');
      if (v === null) return null;
      out = out.split('{{' + n + '}}').join(v).split('{{ ' + n + ' }}').join(v);
    }
    return out;
  }

  async function insertSnippet(id) {
    const s = snippets.find(x => x.id === id);
    if (!s) return;
    const text = fillPlaceholders(s.body || '');
    if (text === null) return;
    try {
      /* the active tab, whatever its URL: sendMessage fails on a page the
       * extension does not run on, which is the same "no Indus tab" answer
       * without a URL filter that hides the tab during tests */
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tabs.length) { snipHint.textContent = 'No Indus tab open'; return; }
      await chrome.tabs.sendMessage(tabs[0].id, { type: 'SVE_INSERT_TEXT', text });
      snipHint.textContent = 'Inserted';
    } catch (_) {
      snipHint.textContent = 'No Indus tab open — or reload it';
    }
    window.setTimeout(() => { snipHint.textContent = ''; }, 2200);
  }

  snippetList.addEventListener('click', async e => {
    const row = e.target.closest('.snip');
    if (!row) return;
    const id = row.dataset.id;
    if (e.target.closest('.ins')) insertSnippet(id);
    else if (e.target.closest('.del')) {
      await writeSnippets(snippets.filter(s => s.id !== id));
      renderSnippets();
    } else if (e.target.closest('.ed')) {
      const s = snippets.find(x => x.id === id);
      if (!s) return;
      editingSnipId = s.id;
      snipName.value = s.name || '';
      snipBody.value = s.body || '';
      snipSave.textContent = 'Update snippet';
    }
  });

  snipSave.addEventListener('click', async () => {
    const name = snipName.value.trim();
    const body = snipBody.value;
    if (!name || !body.trim()) { snipHint.textContent = 'Name and body are both required'; return; }
    let list;
    if (editingSnipId) {
      list = snippets.map(s => (s.id === editingSnipId ? { ...s, name, body } : s));
      editingSnipId = null;
      snipSave.textContent = 'Save snippet';
    } else {
      list = [...snippets, { id: 'sn-' + Date.now().toString(36), name, body, createdAt: Date.now() }];
    }
    await writeSnippets(list);
    snipName.value = '';
    snipBody.value = '';
    renderSnippets();
    snipHint.textContent = 'Saved';
    window.setTimeout(() => { snipHint.textContent = ''; }, 1500);
  });

  readSnippets().then(list => { snippets = list; renderSnippets(); });

  $('open').addEventListener('click', () => {
    try { chrome.tabs.create({ url: 'https://indus.sarvam.ai/indus' }); } catch (_) {}
  });

  $('exportChat').addEventListener('click', async () => {
    const btn = $('exportChat');
    btn.disabled = true;
    btn.textContent = 'Exporting…';
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true, url: 'https://indus.sarvam.ai/*' });
      if (!tabs.length) throw new Error('No Indus tab found');
      const response = await chrome.tabs.sendMessage(tabs[0].id, { type: 'SVE_EXPORT_CHAT' });
      if (response?.markdown) {
        await navigator.clipboard.writeText(response.markdown);
        const blob = new Blob([response.markdown], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `indus-chat-${Date.now()}.md`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        btn.textContent = 'Copied!';
      } else {
        throw new Error(response?.error || 'No conversation found');
      }
    } catch (e) {
      btn.textContent = 'Failed';
      console.error('Export failed:', e);
    }
    setTimeout(() => { btn.disabled = false; btn.textContent = 'Export chat ↓'; }, 2000);
  });

  $('exportSettings').addEventListener('click', () => {
    const data = JSON.stringify(settings, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sve-settings-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    const btn = $('exportSettings');
    btn.textContent = 'Exported!';
    setTimeout(() => { btn.textContent = 'Export settings ↓'; }, 1500);
  });

  $('importSettings').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(reader.result);
        // Only allow known settings keys
        const allowedKeys = Object.keys(DEFAULTS);
        const filtered = {};
        for (const k of allowedKeys) {
          if (k in imported) filtered[k] = imported[k];
        }
        save(filtered);
        settings = { ...settings, ...filtered };
        settings.snow = normSnow(settings.snow);
        renderThemes();
        renderControls();
        applyPreview();
        const label = $('importSettings');
        label.textContent = 'Imported!';
        setTimeout(() => { label.textContent = 'Import settings ↑'; }, 1500);
      } catch (err) {
        alert('Invalid settings file: ' + err.message);
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  });

  try {
    chrome.storage.sync.get(DEFAULTS, value => {
      settings = { ...DEFAULTS, ...(value || {}) };
      settings.snow = normSnow(settings.snow);
      renderThemes();
      renderControls();
      applyPreview();
      renderBookmarks();
    });
  } catch (_) {
    renderThemes();
    renderControls();
    applyPreview();
  }

  /* keep the popup in step if the floating picker changes things */
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'sync') return;
      if (changes[BOOKMARK_KEY]) renderBookmarks();
      let touched = false;
      for (const key of Object.keys(changes)) {
        if (!(key in settings)) continue;
        settings[key] = changes[key].newValue;
        touched = true;
      }
      if (!touched) return;
      settings.snow = normSnow(settings.snow);
      renderThemes();
      renderControls();
      applyPreview();
    });
  } catch (_) {}
})();
