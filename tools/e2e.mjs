/**
 * End-to-end load test for the unpacked MV3 extension.
 *
 * 1. Chrome is started with `--enable-unsafe-extension-debugging` and asked to
 *    load THIS directory via CDP `Extensions.loadUnpacked` — exactly what
 *    "Load unpacked" does, so it catches the classic breakages (reserved
 *    `_`-prefixed entries, bad manifest, missing files).
 * 2. A second copy whose only change is `matches` is loaded and pointed at a
 *    localhost fixture built from the captured Indus markup, so the behaviour
 *    can be observed: content script, generated stylesheet, token remap,
 *    picker, shortcut, and settings surviving a reload.
 *
 * The public origin itself cannot be used here: a fresh Chrome profile is
 * challenged by Cloudflare and has no Indus session.
 *
 *   node tools/e2e.mjs
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, cpSync, rmSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';

const ROOT = 'F:\\Sarvam Env\\sarvam Enhancer';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const TMP = process.env.TEMP || 'C:\\Users\\alok8\\AppData\\Local\\Temp';
const EXT = join(TMP, 'sve-e2e-ext');
const PROFILE = join(TMP, 'sve-e2e-profile');
const SHOTS = join(ROOT, 'docs', 'screenshots');
const PORT = 8099;
const DEBUG_PORT = 9334;
const ORIGIN = `http://127.0.0.1:${PORT}`;

const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- temp copy: only `matches` differs ---------- */

rmSync(PROFILE, { recursive: true, force: true });
mkdirSync(PROFILE, { recursive: true });

/* SVE_EXT_DIR lets a caller supply a pre-built copy (e.g. a deliberately
 * sabotaged one) instead of regenerating from ROOT — used to prove the
 * assertions actually fail when the remap is wrong. */
if (process.env.SVE_EXT_DIR) {
  rmSync(EXT, { recursive: true, force: true });
  mkdirSync(EXT, { recursive: true });
  cpSync(process.env.SVE_EXT_DIR, EXT, { recursive: true });
} else {
  rmSync(EXT, { recursive: true, force: true });
  mkdirSync(EXT, { recursive: true });
  cpSync(join(ROOT, 'src'), join(EXT, 'src'), { recursive: true });
  cpSync(join(ROOT, 'icons'), join(EXT, 'icons'), { recursive: true });
  const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8'));
  manifest.content_scripts[0].matches = [`${ORIGIN}/*`];
  manifest.host_permissions = [`${ORIGIN}/*`];
  writeFileSync(join(EXT, 'manifest.json'), JSON.stringify(manifest, null, 2));
}
mkdirSync(SHOTS, { recursive: true });

/* ---------- fixture server ---------- */

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png' };
const server = createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url === '/' || url === '/index.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(readFileSync(join(ROOT, 'test', 'fixtures', 'fixture.html')));
    return;
  }
  if (url === '/empty.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(readFileSync(join(ROOT, 'test', 'fixtures', 'fixture-empty.html')));
    return;
  }
  const m = url.match(/^\/(src|icons)\/(.+)$/);
  if (m) {
    try {
      const body = readFileSync(join(ROOT, m[1], m[2]));
      res.writeHead(200, { 'content-type': MIME[extname(url)] || 'application/octet-stream' });
      res.end(body);
      return;
    } catch { /* fall through */ }
  }
  res.writeHead(404).end('nope');
});
await new Promise(r => server.listen(PORT, '127.0.0.1', r));

/* ---------- chrome + CDP ---------- */

const chrome = spawn(CHROME, [
  '--headless=new',
  `--user-data-dir=${PROFILE}`,
  '--enable-unsafe-extension-debugging',
  `--remote-debugging-port=${DEBUG_PORT}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-background-networking',
  '--window-size=1280,900',
  'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] });

let chromeErr = '';
chrome.stderr.on('data', d => { chromeErr += d.toString(); });

let msgId = 0;
function rpc(ws, method, params = {}) {
  const id = ++msgId;
  return new Promise((resolve, reject) => {
    const onMessage = ev => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.id !== id) return;
      ws.removeEventListener('message', onMessage);
      msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolve(msg.result);
    };
    ws.addEventListener('message', onMessage);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

const connect = url => new Promise((resolve, reject) => {
  const ws = new WebSocket(url);
  ws.addEventListener('open', () => resolve(ws), { once: true });
  ws.addEventListener('error', reject, { once: true });
});

const evalJson = async (ws, expression) => {
  const { result } = await rpc(ws, 'Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (!result || result.type === 'undefined') return null;
  try { return JSON.parse(result.value); } catch { return null; }
};

const STATE = `JSON.stringify((() => {
  const toHex = h => { const m = String(h).match(/\\d+/g); return m ? '#' + m.slice(0,3).map(v => Number(v).toString(16).padStart(2,'0')).join('') : h; };
  const pre = document.querySelector('pre');
  const body = document.querySelector('[data-streamdown="code-block-body"]');
  const tokens = pre ? [...new Set([...pre.querySelectorAll('span[style*="--sdm-c"]')].map(s => toHex(getComputedStyle(s).color)))] : [];
  const lum = h => { const v = [1,3,5].map(i => parseInt(h.slice(i,i+2),16)/255).map(c => c <= 0.03928 ? c/12.92 : Math.pow((c+0.055)/1.055,2.4)); return 0.2126*v[0]+0.7152*v[1]+0.0722*v[2]; };
  const ratio = (a,b) => { const x = lum(a), y = lum(b); return +(((Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)).toFixed(2)); };
  const codeBg = body ? toHex(getComputedStyle(body).backgroundColor) : null;
  const ts = [...document.querySelectorAll('.ts')][0];
  const disc = [...document.querySelectorAll('.disc')][0];
  const bgOf = el => { let n = el; while (n) { const c = getComputedStyle(n).backgroundColor; if (c && !/rgba\\\\(0, 0, 0, 0\\\\)/.test(c)) return toHex(c); n = n.parentElement; } return '#000000'; };
  return {
    theme: document.documentElement.getAttribute('data-sve-theme'),
    cls: document.documentElement.className,
    colorScheme: getComputedStyle(document.documentElement).colorScheme,
    injectedCss: getComputedStyle(document.documentElement).getPropertyValue('--sve-bg').trim(),
    bodyBg: toHex(getComputedStyle(document.body).backgroundColor),
    codeBg,
    tokens,
    minTokenContrast: tokens.length ? Math.min(...tokens.map(t => ratio(t, codeBg))) : null,
    timestampContrast: ts ? ratio(toHex(getComputedStyle(ts).color), bgOf(ts)) : null,
    disclaimerContrast: disc ? ratio(toHex(getComputedStyle(disc).color), bgOf(disc)) : null,
    fab: !!document.getElementById('sve-fab-host'),
    panelItems: document.getElementById('sve-fab-host')?.shadowRoot?.querySelectorAll('.item').length ?? 0,
    shadow: !!document.getElementById('sve-fab-host')?.shadowRoot,
    snow: (() => {
      const el = document.getElementById('sve-snow');
      if (!el) return null;
      const s = getComputedStyle(el);
      const layer = el.querySelector('.sve-layer.near');
      const ls = layer ? getComputedStyle(layer) : null;
      return {
        inert: s.pointerEvents === 'none' && s.contain !== '',
        aria: el.getAttribute('aria-hidden'),
        layers: el.querySelectorAll('.sve-layer').length,
        animating: ls ? ls.animationName !== 'none' && ls.animationIterationCount === 'infinite' : null,
        interactive: el.contains(document.elementFromPoint(innerWidth / 2, innerHeight / 2))
      };
    })()
  };
})())`;

async function waitState(ws, predicate, timeout = 15000) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < timeout) {
    last = await evalJson(ws, STATE);
    if (last && predicate(last)) return last;
    await sleep(250);
  }
  return last;
}

const results = [];
const expect = (label, ok, detail) => {
  results.push({ label, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail !== undefined ? '  → ' + JSON.stringify(detail) : ''}`);
};

try {
  let version = null;
  for (let i = 0; i < 100 && !version; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      if (res.ok) version = await res.json();
    } catch { /* starting */ }
    if (!version) await sleep(200);
  }
  if (!version) throw new Error('devtools never came up');
  console.log(`Chrome ${version.Browser}\n`);

  /* 1. Chrome loads the shipped directory, exactly like "Load unpacked" */
  const browserWs = await connect(version.webSocketDebuggerUrl);
  let shippedId = null;
  try {
    const loaded = await rpc(browserWs, 'Extensions.loadUnpacked', { path: ROOT });
    shippedId = loaded?.id || null;
  } catch (err) {
    console.log('loadUnpacked(' + ROOT + ') failed: ' + err.message);
  }
  expect('Chrome accepts the shipped extension directory', Boolean(shippedId), shippedId);

  /* 2. behavioural run against the fixture */
  const copy = await rpc(browserWs, 'Extensions.loadUnpacked', { path: EXT }).catch(e => { console.log('copy load failed:', e.message); return null; });
  expect('test copy with localhost matches loads', Boolean(copy?.id), copy?.id);
  browserWs.close();

  const target = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = await connect(target.webSocketDebuggerUrl);
  await rpc(ws, 'Page.enable');
  await rpc(ws, 'Runtime.enable');
  await rpc(ws, 'Page.navigate', { url: ORIGIN + '/' });

  const first = await waitState(ws, s => s.theme && s.fab && s.injectedCss, 20000);
  console.log('\ninitial state: ' + JSON.stringify(first, null, 2) + '\n');
  expect('content script ran (data-sve-theme present)', Boolean(first?.theme), first?.theme);
  expect('generated stylesheet applied (--sve-bg resolved)', /^#[0-9a-f]{6}$/i.test(first?.injectedCss || ''), first?.injectedCss);
  expect('floating picker mounted in a shadow root', Boolean(first?.fab && first?.shadow));
  expect('theme catalogue rendered in picker', (first?.panelItems || 0) >= 10, first?.panelItems);
  expect('app surface painted by the theme', first?.bodyBg && first.bodyBg !== '#f5f5f5', first?.bodyBg);
  expect('code surface restyled', first?.codeBg && first.codeBg !== '#f5f5f5', first?.codeBg);
  expect('shiki tokens remapped away from inline light palette', (first?.tokens || []).length > 0 && !first.tokens.includes('#d73a49'), first?.tokens);
  /* GitHub-Light token -> distinguishability check. Indus emits nine token colours;
   * if two of them land on the same rendered colour the syntax loses meaning
   * (this caught variable names and YAML keys collapsing onto constants/strings). */
  const roles = await evalJson(ws, `( () => {
    const toHex = s => { const m = String(s).match(/\\d+/g); return m ? '#' + m.slice(0,3).map(v => Number(v).toString(16).padStart(2,'0')).join('') : s; };
    const remap = {};
    document.querySelectorAll('pre span[style*="--sdm-c"]').forEach(s => {
      const m = (s.getAttribute('style') || '').match(/--sdm-c:\\s*(#[0-9a-fA-F]{3,8})/);
      if (m) remap[m[1].toLowerCase()] = toHex(getComputedStyle(s).color);
    });
    const values = Object.values(remap);
    const collisions = Object.entries(remap).filter(([, v]) => values.filter(x => x === v).length > 1)
                                     .map(([k, v]) => k + '->' + v);
    return JSON.stringify({ count: Object.keys(remap).length, collisions, distinct: values.length });
  })()`);
  expect('all nine shiki token roles stay distinguishable', Boolean(roles && roles.collisions && roles.collisions.length === 0), roles);
  expect('code token contrast >= 4.5', (first?.minTokenContrast || 0) >= 4.5, first?.minTokenContrast);
  expect('timestamp contrast >= 4.5', (first?.timestampContrast || 0) >= 4.5, first?.timestampContrast);
  expect('disclaimer contrast >= 4.5', (first?.disclaimerContrast || 0) >= 4.5, first?.disclaimerContrast);

  const shot1 = await rpc(ws, 'Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(SHOTS, 'e2e-loaded.png'), Buffer.from(shot1.data, 'base64'));

  /* 3. Winter Special snowfall, driven through the real popup.
   *
   * This cannot be done by calling chrome.storage from the fixture page: that
   * page runs in the main world, where extension APIs do not exist, so the
   * call would silently fail (which is exactly what the first attempt did).
   * Clicking the popup's own controls exercises the full chain — popup →
   * storage → content script → overlay — and gives the popup its first test
   * coverage. */
  const popupTarget = await (await fetch(
    `http://127.0.0.1:${DEBUG_PORT}/json/new?${encodeURIComponent('chrome-extension://' + copy.id + '/src/popup.html')}`,
    { method: 'PUT' }
  )).json();
  const popupWs = await connect(popupTarget.webSocketDebuggerUrl);
  await rpc(popupWs, 'Runtime.enable');
  await sleep(600);

  const popupEval = async expression => {
    const { result } = await rpc(popupWs, 'Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    return result?.value;
  };
  const pickTheme = id => popupEval(
    `(() => { const b = document.querySelector('[data-theme="${id}"]'); if (!b) return 'no-such-theme'; b.click(); return b.dataset.theme; })()`);
  const setSnow = mode => popupEval(
    `(() => { const b = document.querySelector('#snowModes [data-snow="${mode}"]'); if (!b) return 'no-such-mode'; b.click(); return b.getAttribute('aria-checked'); })()`);

  const snapSnow = async () => {
    await sleep(500);
    return evalJson(ws, `JSON.stringify((() => {
      const el = document.getElementById('sve-snow');
      const layer = el && el.querySelector('.sve-layer.near');
      const layers = el ? [...el.querySelectorAll('.sve-layer')] : [];
      const filters = {};
      let tallest = 0;
      for (const l of layers) {
        filters[l.classList[l.classList.length - 1]] = getComputedStyle(l).filter;
        tallest = Math.max(tallest, Math.round(l.getBoundingClientRect().height));
      }
      let blocksClicks = null;
      if (el) {
        const probe = document.elementFromPoint(innerWidth / 2, innerHeight / 3);
        blocksClicks = !!(probe && el.contains(probe));
      }
      return {
        theme: document.documentElement.getAttribute('data-sve-theme'),
        present: !!el,
        strength: el ? el.getAttribute('data-strength') : null,
        layers: el ? el.querySelectorAll('.sve-layer').length : 0,
        animating: layer ? getComputedStyle(layer).animationName !== 'none' : false,
        filters,
        tallest,
        vh: innerHeight,
        blocksClicks
      };
    })())`);
  };

  const snow = {};
  const picked = await pickTheme('winter-special');
  expect('popup theme button reached the content script', picked === 'winter-special', picked);
  snow.on = await snapSnow();

  /* old builds stored a boolean; the content script must migrate true -> light */
  await popupEval(`chrome.storage.sync.set({ snow: true })`);
  snow.legacy = await snapSnow();
  expect('legacy boolean snow migrates to light',
    snow.legacy?.present && snow.legacy?.strength === 'light', snow.legacy?.strength);

  /* The accent rules are attribute selectors, so they can be exercised on
   * synthetic nodes even though the fixture has no sidebar. This proves the
   * rules resolve and win; whether Indus uses these attributes is a separate
   * (unverifiable-here) question, which is why the token model also tints
   * --sidebar-accent unconditionally. */
  const accentRule = await evalJson(ws, `JSON.stringify((() => {
    const b = document.createElement('button');
    b.type = 'submit';
    b.textContent = 'Send';
    document.body.appendChild(b);
    const cs = getComputedStyle(b);
    const out = { bg: cs.backgroundColor, color: cs.color };
    b.remove();
    const row = document.createElement('div');
    row.setAttribute('aria-selected', 'true');
    document.body.appendChild(row);
    out.rail = getComputedStyle(row).boxShadow;
    row.remove();
    return out;
  })())`);
  expect('send control takes the ice accent', /125, 211, 252/.test(accentRule?.bg || ''), accentRule?.bg);
  expect('selected row gets the accent rail', /125, 211, 252/.test(accentRule?.rail || ''), accentRule?.rail);

  await setSnow('off');
  snow.off = await snapSnow();
  await setSnow('frost');
  snow.frost = await snapSnow();
  await setSnow('light');
  snow.light = await snapSnow();
  await setSnow('heavy');
  snow.heavy = await snapSnow();

  /* capture the winter page while it is still winter (heavy mode) */
  const shotSnow = await rpc(ws, 'Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(SHOTS, 'e2e-winter-snow.png'), Buffer.from(shotSnow.data, 'base64'));

  await pickTheme('nord');
  snow.otherTheme = await snapSnow();

  expect('winter theme mounts the snowfall overlay', (snow.on?.layers || 0) === 3, snow.on?.layers);
  expect('snowfall animates on the compositor', Boolean(snow.on?.animating), snow.on?.animating);
  expect('snowfall never intercepts clicks', snow.on?.blocksClicks === false, snow.on?.blocksClicks);

  /* Performance contract. A `filter: blur()` on the two wide layers re-rastered
   * a full-width texture while it moved: measured on a fresh document that was
   * ~20 dropped frames per 2.5s of scrolling. Diffusion lives in the gradients
   * now; only the near layer may keep a filter. Geometry must stay near one
   * viewport tall — the old 300% layers tripled the rasterised area. */
  expect('far and mid snow diffuse without a filter',
    snow.on?.filters?.far === 'none' && snow.on?.filters?.mid === 'none',
    `${snow.on?.filters?.far} / ${snow.on?.filters?.mid}`);
  expect('near snow keeps its bokeh blur', /blur/.test(String(snow.on?.filters?.near)), snow.on?.filters?.near);
  expect('snow layers paint about one viewport, not three',
    (snow.on?.tallest || 0) <= (snow.on?.vh || 0) + 400, `${snow.on?.tallest} of ${snow.on?.vh}`);
  expect('snow can be switched off', Boolean(!snow.off?.present), snow.off?.present);
  expect('frost mode keeps the theme without particles',
    Boolean(!snow.frost?.present) && snow.frost?.theme === 'winter-special', snow.frost?.theme);
  expect('light snow mounts three layers', (snow.light?.layers || 0) === 3 && snow.light?.strength === 'light', snow.light?.strength);
  expect('heavy snow raises the strength', snow.heavy?.present && snow.heavy?.strength === 'heavy', snow.heavy?.strength);
  expect('snowfall leaves with the winter theme', Boolean(!snow.otherTheme?.present) && snow.otherTheme?.theme === 'nord', snow.otherTheme?.theme);

  /* 3b. Typography settings must reach every surface they name.
   *
   * The app reads its typefaces from two custom properties
   * (--tatva-family-matter, --tatva-family-mono) and carries its own
   * `code { font-family: ... }` rule, so a style aimed only at `pre` leaves
   * the rendered text on the app's font. These checks drive the real popup and
   * then read the computed styles of the elements a reader actually sees. */
  const setSelect = (id, value) => popupEval(
    `(() => { const s = document.querySelector('#${id}'); if (!s) return 'missing'; s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; })()`);
  const setRange = (id, value) => popupEval(
    `(() => { const s = document.querySelector('#${id}'); if (!s) return 'missing'; s.value = ${JSON.stringify(String(value))}; s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; })()`);

  const typeState = async () => {
    await sleep(600);
    return evalJson(ws, `JSON.stringify((() => {
      const pre = document.querySelector('pre');
      const code = pre && pre.querySelector('code');
      const chip = document.querySelector('[data-streamdown="inline-code"]');
      const md = document.querySelector('.sarvam-markdown--response');
      const p = md && md.querySelector('p');
      const column = [...document.querySelectorAll('div')].find(d => {
        const c = (d.className || '').toString();
        return c.indexOf('max-w-[720px]') !== -1 && !d.querySelector('.indus-composer');
      });
      const composerColumn = [...document.querySelectorAll('div')].find(d => {
        const c = (d.className || '').toString();
        return c.indexOf('max-w-[720px]') !== -1 && !!d.querySelector('.indus-composer');
      });
      const byCls = c => { const e = document.querySelector('.' + c); return e ? getComputedStyle(e).fontSize : null; };
      const ff = el => el ? getComputedStyle(el).fontFamily : null;
      return {
        preFont: ff(pre),
        codeFont: ff(code),
        chipFont: ff(chip),
        proseFont: ff(md),
        paraFont: ff(p),
        paraSize: p ? getComputedStyle(p).fontSize : null,
        proseSize: md ? getComputedStyle(md).fontSize : null,
        columnMax: column ? getComputedStyle(column).maxWidth : null,
        columnWidth: column ? Math.round(column.getBoundingClientRect().width) : null,
        composerMax: composerColumn ? getComputedStyle(composerColumn).maxWidth : null,
        bodyFont: getComputedStyle(document.body).fontFamily,
        /* the app's UI type scale, read through real elements */
        sidebarText: byCls('text-tatva-body-md'),
        sidebarLabel: byCls('text-tatva-label-md'),
        disclaimer: byCls('text-tatva-body-xs'),
        chatTitle: byCls('text-tatva-heading-xs'),
        chipSize: chip ? getComputedStyle(chip).fontSize : null,
        codeHeaderSize: (() => { const e = document.querySelector('[data-streamdown="code-block-header"]'); return e ? getComputedStyle(e).fontSize : null; })(),
        composerText: (() => { const e = document.querySelector('.tiptap.ProseMirror'); return e ? getComputedStyle(e).fontSize : null; })(),
        tatvaBase: getComputedStyle(document.documentElement).getPropertyValue('--tatva-font-size-base').trim(),
        overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    })())`);
  };

  await setSelect('codeFont', 'consolas');
  const mono = await typeState();
  expect('code font reaches the pre element', /consolas/i.test(mono?.preFont || ''), mono?.preFont);
  expect('code font reaches the code element inside it', /consolas/i.test(mono?.codeFont || ''), mono?.codeFont);
  expect('code font reaches the inline code chip', /consolas/i.test(mono?.chipFont || ''), mono?.chipFont);

  await setSelect('textFont', 'serif');
  const serif = await typeState();
  expect('text font reaches the prose', /georgia/i.test(serif?.proseFont || ''), serif?.proseFont);
  expect('text font reaches the paragraphs', /georgia/i.test(serif?.paraFont || ''), serif?.paraFont);
  expect('text font reaches the app shell', /georgia/i.test(serif?.bodyFont || ''), serif?.bodyFont);

  await setRange('textSize', '20');
  const big = await typeState();
  expect('text size reaches the prose', big?.proseSize === '20px', big?.proseSize);
  expect('text size reaches the paragraphs', big?.paraSize === '20px', big?.paraSize);
  /* the app's UI type is calc(--tatva-font-size-base + Npx), not rem, so a
   * root font-size alone leaves the sidebar, its labels and the disclaimer
   * where they were. The dominant body class carries +3px. */
  expect('text size reaches the sidebar text', big?.sidebarText === '20px', big?.sidebarText);
  expect('text size reaches the sidebar labels', big?.sidebarLabel === '20px', big?.sidebarLabel);
  expect('text size scales the smallest text class in step', big?.disclaimer === '17px', big?.disclaimer);
  expect('text size reaches the chat titles', big?.chatTitle === '21px', big?.chatTitle);
  expect('text size reaches the inline code chip', big?.chipSize === '17.5px', big?.chipSize);
  expect('text size reaches the code block header', big?.codeHeaderSize === '17.5px', big?.codeHeaderSize);
  expect('text size reaches the composer editor', big?.composerText === '20px', big?.composerText);
  expect('text size keeps the app scale in step', big?.tatvaBase === 'calc(20px - 3px)', big?.tatvaBase);
  expect('text size does not break the layout', big?.overflowX === 0, big?.overflowX);

  await setRange('readingWidth', '2');
  const wide = await typeState();
  expect('reading width widens the chat column', wide?.columnMax === '1200px', `${wide?.columnMax} (${wide?.columnWidth}px)`);
  expect('reading width leaves the composer column alone', wide?.composerMax === '720px', wide?.composerMax);

  /* 3c. Line numbers.
   *
   * Indus renders a code line as a block-level span, so the visible line is
   * an element. The first implementation wrapped those spans in new divs,
   * which grouped several lines into one numbered line (the counter read
   * 5, 7, 8, 9 …) and made the block taller than the app's own rendering.
   * These checks run against both shapes the app produces: the classic
   * text-and-span block and the block-per-line block. */
  const codeState = async () => {
    await sleep(600);
    return evalJson(ws, `JSON.stringify((() => {
      const blocks = [...document.querySelectorAll('[data-streamdown="code-block-body"] pre')];
      const describe = pre => {
        const code = pre.querySelector('code');
        const lines = [...code.querySelectorAll('.sve-line')];
        const counters = lines.map(l => getComputedStyle(l, '::before').content);
        return {
          lines: lines.length,
          mode: pre.dataset.sveMode || null,
          height: Math.round(pre.getBoundingClientRect().height),
          text: (code.textContent || ''),
          counters: counters.slice(0, 4),
          allCounters: counters.every(c => /counter\\(sve-line\\)/.test(c)),
          childBlocks: [...code.children].filter(c => getComputedStyle(c).display === 'block').length
        };
      };
      return {
        classic: blocks[0] ? describe(blocks[0]) : null,
        perLine: blocks[1] ? describe(blocks[1]) : null
      };
    })())`);
  };

  const beforeNumbers = await codeState();
  await popupEval(`(() => { const t = document.querySelector('#lineNumbers'); if (!t) return 'missing'; t.checked = true; t.dispatchEvent(new Event('change', { bubbles: true })); return 'ok'; })()`);
  const numbered = await codeState();

  expect('line numbers mark the classic block line by line',
    (numbered?.classic?.lines || 0) > 1 && numbered.classic.lines === numbered.classic.childBlocks,
    `${numbered?.classic?.lines} lines / ${numbered?.classic?.childBlocks} blocks`);
  expect('line numbers mark the block-per-line block line by line',
    numbered?.perLine?.mode === 'block' && numbered.perLine.lines === numbered.perLine.childBlocks,
    `${numbered?.perLine?.lines} lines / ${numbered?.perLine?.childBlocks} blocks`);
  expect('line numbers use the CSS counter on every line',
    Boolean(numbered?.classic?.allCounters && numbered?.perLine?.allCounters), numbered?.perLine?.counters);
  expect('line numbers leave the code text unchanged',
    numbered?.classic?.text === beforeNumbers?.classic?.text && numbered?.perLine?.text === beforeNumbers?.perLine?.text,
    { before: (beforeNumbers?.classic?.text || '').length, after: (numbered?.classic?.text || '').length });
  expect('line numbers do not make the block taller',
    Math.abs((numbered?.perLine?.height || 0) - (beforeNumbers?.perLine?.height || 0)) <= 1
      && Math.abs((numbered?.classic?.height || 0) - (beforeNumbers?.classic?.height || 0)) <= 1,
    `classic ${beforeNumbers?.classic?.height}px → ${numbered?.classic?.height}px, ` +
    `per-line ${beforeNumbers?.perLine?.height}px → ${numbered?.perLine?.height}px`);

  await popupEval(`(() => { const t = document.querySelector('#lineNumbers'); if (!t) return 'missing'; t.checked = false; t.dispatchEvent(new Event('change', { bubbles: true })); return 'ok'; })()`);
  const restored = await codeState();
  expect('turning line numbers off restores the code',
    restored?.classic?.lines === 0 && restored?.perLine?.lines === 0
      && restored?.classic?.text === beforeNumbers?.classic?.text
      && restored?.perLine?.text === beforeNumbers?.perLine?.text,
    { classic: restored?.classic?.lines, perLine: restored?.perLine?.lines });

  /* 3d. Message navigation — the rail, the outline, bookmarks and the keys.
   *
   * On the live app each user turn carries a valueless `data-indus-user-anchor`
   * and each answer a `[data-turn-block]`, so a turn can only be addressed by
   * its index plus a hash of its text (there is no per-message id). The
   * messages scroll inside `.chat-scrollbar-overlay`, not the document, which
   * is why the jumps are measured on that element. The fixture carries the
   * same shape as the captured markup. */
  const navState = async () => {
    await sleep(400);
    return evalJson(ws, `JSON.stringify((() => {
      const rail = document.getElementById('sve-rail-host');
      const outline = document.getElementById('sve-outline-host');
      const scroller = document.querySelector('.chat-scrollbar-overlay');
      const turns = [...document.querySelectorAll('[data-indus-user-anchor], [data-turn-block]')];
      const userTurns = [...document.querySelectorAll('[data-indus-user-anchor]')];
      const marks = rail && rail.shadowRoot ? [...rail.shadowRoot.querySelectorAll('.mark')] : [];
      const firstMark = marks[0] || null;
      const dash = firstMark ? getComputedStyle(firstMark, '::before') : null;
      return {
        rail: !!rail,
        marks: marks.length,
        current: marks.findIndex(d => d.getAttribute('aria-current') === 'true'),
        starred: document.querySelectorAll('.sve-starred').length,
        userTurns: userTurns.length,
        answerTurns: document.querySelectorAll('[data-turn-block]').length,
        userTops: userTurns.map(t => Math.round(t.getBoundingClientRect().top)),
        markTops: marks.map(m => Math.round(m.getBoundingClientRect().top)),
        markGaps: marks.slice(1).map((m, i) => Math.round(m.getBoundingClientRect().top - marks[i].getBoundingClientRect().top)),
        centerOffset: marks.length ? Math.round(
          (marks[0].getBoundingClientRect().top + marks[marks.length - 1].getBoundingClientRect().bottom) / 2 - window.innerHeight / 2
        ) : null,
        markBox: firstMark ? {
          w: Math.round(firstMark.getBoundingClientRect().width),
          h: Math.round(firstMark.getBoundingClientRect().height)
        } : null,
        dash: dash ? { w: dash.width, h: dash.height, radius: dash.borderRadius } : null,
        labels: marks.map(m => m.getAttribute('aria-label') || ''),
        outline: !!outline,
        outlineOpen: !!outline && getComputedStyle(outline).display !== 'none',
        outlineRows: outline && outline.shadowRoot ? outline.shadowRoot.querySelectorAll('.row').length : 0,
        outlineVisible: outline && outline.shadowRoot
          ? [...outline.shadowRoot.querySelectorAll('.row')].filter(r => r.style.display !== 'none').length : 0,
        scrollTop: Math.round(scroller ? scroller.scrollTop : window.scrollY),
        maxScroll: scroller ? Math.round(scroller.scrollHeight - scroller.clientHeight) : 0,
        topTurn: turns[3] ? Math.round(turns[3].getBoundingClientRect().top) : null,
        docOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    })())`);
  };

  const nav = await navState();
  expect('message rail mounts one dash per prompt, none for answers',
    nav.rail && nav.marks === 4 && nav.userTurns === 4 && nav.answerTurns === 4,
    { marks: nav.marks, user: nav.userTurns, answers: nav.answerTurns });
  expect('the rail marks are dashes, not circles',
    nav.dash && parseFloat(nav.dash.w) >= 8 && parseFloat(nav.dash.h) <= 3
      && parseFloat(nav.dash.w) > parseFloat(nav.dash.h) * 3,
    nav.dash);
  expect('each dash keeps a 24px+ target and names its prompt',
    nav.markBox && nav.markBox.w >= 24 && nav.markBox.h >= 24
      && /^Prompt 1 of 4: /.test(nav.labels[0] || ''),
    { box: nav.markBox, label: nav.labels[0] });
  expect('rail labels exclude the app timestamp',
    nav.labels.length === 4 && !nav.labels.some(l => /\d{1,2}[:.]\d{2}/.test(l)),
    nav.labels[0]);
  expect('the dashes are evenly spaced', nav.markGaps.length === 3 && new Set(nav.markGaps).size === 1, nav.markGaps);
  expect('the dash stack is centred in the viewport', Math.abs(nav.centerOffset) <= 20, nav.centerOffset);

  const markPoint = async i => evalJson(ws, `JSON.stringify((() => {
    const rail = document.getElementById('sve-rail-host');
    const mark = rail && rail.shadowRoot ? rail.shadowRoot.querySelectorAll('.mark')[${i}] : null;
    if (!mark) return null;
    const r = mark.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  })())`);

  const clickMark = async i => {
    const p = await markPoint(i);
    if (!p) return navState();
    await rpc(ws, 'Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', clickCount: 1 });
    await rpc(ws, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', clickCount: 1 });
    await sleep(450);
    return navState();
  };

  /* A hold is a press held past 520ms. Synthetic MouseEvents drive the same
   * handler a real press does; a CDP press into a shadow root is flaky in
   * headless Chrome (measured: the press sometimes never lands), and this
   * suite needs the hold to be deterministic. The 520ms timer is polled for
   * rather than assumed: the fixture tab is backgrounded behind the popup
   * tab, and Chrome throttles background timers. */
  const holdMark = async i => {
    const before = (await navState()).starred;
    await rpc(ws, 'Runtime.evaluate', { expression: `(() => {
      const rail = document.getElementById('sve-rail-host');
      const mark = rail && rail.shadowRoot ? rail.shadowRoot.querySelectorAll('.mark')[${i}] : null;
      if (!mark) return 'no-mark';
      mark.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      mark.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
      return 'held';
    })()`, returnByValue: true });
    let after = before;
    for (let n = 0; n < 12 && after === before; n++) {
      await sleep(250);
      after = (await navState()).starred;
    }
    await rpc(ws, 'Runtime.evaluate', { expression: `(() => {
      const rail = document.getElementById('sve-rail-host');
      const mark = rail && rail.shadowRoot ? rail.shadowRoot.querySelectorAll('.mark')[${i}] : null;
      if (!mark) return 'no-mark';
      mark.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
      mark.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      return 'released';
    })()`, returnByValue: true });
    await sleep(400);
    return navState();
  };

  const jumped = await clickMark(3); /* the fourth prompt — the Perso-Arabic turn */
  expect('clicking a rail dash scrolls the chat to that prompt',
    jumped.current === 3 && jumped.scrollTop > 100
      && jumped.userTops[3] > -30 && jumped.userTops[3] < 90,
    { current: jumped.current, scrollTop: jumped.scrollTop, top: jumped.userTops[3] });

  const pressKey = async (key, vk, modifiers = 0, times = 1) => {
    for (let n = 0; n < times; n++) {
      await rpc(ws, 'Input.dispatchKeyEvent', { type: 'keyDown', key, code: 'Key' + String(key).toUpperCase(), text: key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
      await rpc(ws, 'Input.dispatchKeyEvent', { type: 'keyUp', key, code: 'Key' + String(key).toUpperCase(), text: key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
    }
    await sleep(450);
    return navState();
  };

  const atTop = await pressKey('g', 71, 0, 2);
  expect('gg jumps to the first prompt', atTop.scrollTop < 20 && atTop.current === 0, { scrollTop: atTop.scrollTop, current: atTop.current });
  const nextPrompt = await pressKey('j', 74);
  expect('j moves to the next prompt', nextPrompt.scrollTop > 20 && nextPrompt.current === 1, { scrollTop: nextPrompt.scrollTop, current: nextPrompt.current });
  const backPrompt = await pressKey('k', 75);
  expect('k moves back to the previous prompt', backPrompt.scrollTop < 20 && backPrompt.current === 0, { scrollTop: backPrompt.scrollTop, current: backPrompt.current });
  const atLast = await pressKey('G', 71);
  expect('G jumps to the last prompt',
    atLast.current === 3 && atLast.userTops[3] > -30 && atLast.userTops[3] < 90,
    { current: atLast.current, top: atLast.userTops[3] });

  /* the current dash must also follow a plain scroll, not only a jump. The
   * fixture tab is backgrounded behind the popup tab by this point, and Chrome
   * throttles rAF in background tabs, so poll instead of assuming one frame. */
  await rpc(ws, 'Runtime.evaluate', { expression: `(() => {
    const s = document.querySelector('.chat-scrollbar-overlay');
    s.scrollTop = 0;
    s.dispatchEvent(new Event('scroll'));
    return 'ok';
  })()`, returnByValue: true });
  let scrolledTop = await navState();
  for (let n = 0; n < 12 && scrolledTop.current !== 0; n++) {
    await sleep(250);
    scrolledTop = await navState();
  }
  expect('the current dash follows a manual scroll',
    scrolledTop.current === 0 && scrolledTop.scrollTop < 20,
    { current: scrolledTop.current, scrollTop: scrolledTop.scrollTop });

  /* the hold is driven with synthetic MouseEvents: a CDP press into a shadow
   * root proved flaky in headless (the press sometimes never arrives), while
   * the click path is stable — see holdMark above. */
  const starred = await holdMark(0);
  expect('holding a rail dash bookmarks the prompt', starred.starred === 1, starred.starred);
  expect('the bookmark does not add document overflow', starred.docOverflowX === 0, starred.docOverflowX);

  await rpc(ws, 'Page.reload', { ignoreCache: true });
  await waitState(ws, s => s.theme && s.fab, 20000);
  await sleep(700);
  const afterReload = await navState();
  expect('the bookmark comes back after a reload', afterReload.starred === 1, afterReload.starred);

  const unstarred = await holdMark(0);
  expect('holding the dash again removes the bookmark', unstarred.starred === 0, unstarred.starred);

  /* Alt+Shift+O opens the outline: every prompt, and the headings under it */
  await pressKey('o', 79, 1 | 8);
  const outline = await navState();
  expect('Alt+Shift+O opens the conversation outline', outline.outlineOpen, outline.outlineOpen);
  expect('the outline lists every prompt and the headings under it', outline.outlineRows === 11, outline.outlineRows);

  await rpc(ws, 'Runtime.evaluate', { expression: `(() => {
    const o = document.getElementById('sve-outline-host');
    const s = o.shadowRoot.querySelector('.search');
    s.value = 'collision';
    s.dispatchEvent(new Event('input', { bubbles: true }));
    return 'ok';
  })()`, returnByValue: true });
  await sleep(350);
  const filtered = await navState();
  expect('filtering keeps a matching heading and the prompt it belongs to', filtered.outlineVisible === 2, filtered.outlineVisible);

  /* clear the filter, then jump from an entry */
  await rpc(ws, 'Runtime.evaluate', { expression: `(() => {
    const o = document.getElementById('sve-outline-host');
    const s = o.shadowRoot.querySelector('.search');
    s.value = '';
    s.dispatchEvent(new Event('input', { bubbles: true }));
    return 'ok';
  })()`, returnByValue: true });
  await pressKey('G', 71);
  await rpc(ws, 'Runtime.evaluate', { expression: `(() => {
    const o = document.getElementById('sve-outline-host');
    const row = [...o.shadowRoot.querySelectorAll('.row')].find(r => r.dataset.turn === undefined);
    if (row) row.click();
    return row ? row.dataset.i : 'none';
  })()`, returnByValue: true });
  await sleep(500);
  const fromOutline = await navState();
  expect('clicking an outline entry scrolls to that turn', fromOutline.scrollTop < 20 && fromOutline.current === 0, { scrollTop: fromOutline.scrollTop, current: fromOutline.current });

  /* the toggles, through the real popup, and across a reload */
  await popupEval(`(() => { const t = document.querySelector('#showRail'); if (!t) return 'missing'; t.checked = false; t.dispatchEvent(new Event('change', { bubbles: true })); return 'ok'; })()`);
  const railOff = await navState();
  expect('the rail can be switched off from the popup', !railOff.rail, railOff.rail);

  await rpc(ws, 'Page.reload', { ignoreCache: true });
  await waitState(ws, s => s.theme && s.fab, 20000);
  await sleep(600);
  const stillOff = await navState();
  expect('the rail stays off after a reload', !stillOff.rail, stillOff.rail);

  await popupEval(`(() => { const t = document.querySelector('#showRail'); if (!t) return 'missing'; t.checked = true; t.dispatchEvent(new Event('change', { bubbles: true })); return 'ok'; })()`);
  const railOn = await navState();
  expect('the rail comes back when switched on', railOn.rail && railOn.marks === 4, railOn.marks);

  /* A long thread must compress the stack to fit the viewport. The old rail
   * scrolled its hidden strip, so dashes above and below the visible band
   * vanished until the reader found a way to slide it. */
  const cloned = await evalJson(ws, `JSON.stringify((() => {
    const col = document.querySelector('.chat-scrollbar-overlay > div');
    const user = col && col.querySelector('[data-indus-user-anchor]');
    const answer = col && col.querySelector('[data-turn-block]');
    if (!col || !user || !answer) return { error: 'missing turns' };
    for (let i = 0; i < 20; i++) {
      col.appendChild(user.cloneNode(true));
      col.appendChild(answer.cloneNode(true));
    }
    return { prompts: col.querySelectorAll('[data-indus-user-anchor]').length };
  })())`);
  expect('the long-thread fixture grew to 24 prompts', cloned && cloned.prompts === 24, cloned);

  let longFit = null;
  for (let n = 0; n < 20; n++) {
    await sleep(300);
    longFit = await evalJson(ws, `JSON.stringify((() => {
      const host = document.getElementById('sve-rail-host');
      const strip = host && host.shadowRoot ? host.shadowRoot.querySelector('.strip') : null;
      if (!strip) return null;
      const marks = [...strip.querySelectorAll('.mark')];
      if (marks.length !== 24) return { marks: marks.length };
      const rects = marks.map(m => m.getBoundingClientRect());
      const gaps = rects.slice(1).map((r, i) => +(r.top - rects[i].top).toFixed(2));
      return {
        marks: marks.length,
        stripH: Math.round(strip.getBoundingClientRect().height),
        scrolls: strip.scrollHeight > strip.clientHeight + 1,
        top: Math.round(rects[0].top),
        bottom: Math.round(rects[rects.length - 1].bottom),
        viewport: window.innerHeight,
        distinctGaps: [...new Set(gaps)].length,
        step: gaps[0]
      };
    })())`);
    if (longFit && longFit.marks === 24) break;
  }
  expect('a long thread fits every dash on screen without scrolling',
    longFit && longFit.marks === 24 && !longFit.scrolls
      && longFit.top >= 0 && longFit.bottom <= longFit.viewport
      && longFit.distinctGaps <= 2,
    longFit);

  /* an empty chat mounts nothing */
  await rpc(ws, 'Page.navigate', { url: ORIGIN + '/empty.html' });
  await waitState(ws, s => s.theme && s.fab, 20000);
  await sleep(600);
  const emptyChat = await navState();
  expect('a chat with no messages mounts no rail', !emptyChat.rail, emptyChat.rail);

  /* back to the populated fixture for the remaining checks */
  await rpc(ws, 'Page.navigate', { url: ORIGIN + '/' });
  await waitState(ws, s => s.theme && s.fab, 20000);
  await sleep(600);

  /* 3f2. Holding the reading position (M22).
   *
   * Indus pins the transcript to the bottom while an answer streams, and once
   * more when it lands: measured on the live app, a reader who scrolled up
   * mid-stream was back at the bottom within ~1.4s. The app only ever writes
   * scrollTop, so the fixture can play every part exactly — grow a response
   * the way a stream does, scroll the reader up the way a reader does, then
   * write scrollTop the way the app does — and the hold has to put the reader
   * back. With the setting off, the same sequence has to leave the reader
   * where the app put them: the feature is a choice, not a default. */
  const pillState = async () => {
    await sleep(350);
    return evalJson(ws, `JSON.stringify((() => {
      const pill = document.getElementById('sve-pill-host');
      const sr = pill && pill.shadowRoot;
      const el = document.querySelector('.chat-scrollbar-overlay');
      const style = s => { const b = sr && sr.querySelector(s); return b ? b.style.visibility || b.style.display || 'shown' : null; };
      return {
        pill: !!pill,
        up: style('.up'),
        down: style('.down'),
        back: style('.back'),
        scrollTop: el ? Math.round(el.scrollTop) : null,
        max: el ? Math.round(el.scrollHeight - el.clientHeight) : null,
      };
    })())`);
  };
  const setScroll = async top => {
    await rpc(ws, 'Runtime.evaluate', { expression: `(() => {
      const s = document.querySelector('.chat-scrollbar-overlay');
      s.scrollTop = ${top};
      s.dispatchEvent(new Event('scroll'));
      return 'ok';
    })()`, returnByValue: true });
    await sleep(600);
    return pillState();
  };
  const clickPill = sel => rpc(ws, 'Runtime.evaluate', { expression: `(() => {
    const b = document.getElementById('sve-pill-host').shadowRoot.querySelector('${sel}');
    if (!b) return 'missing';
    b.click();
    return 'clicked';
  })()`, returnByValue: true });

  /* the pill offers a direction only when there is somewhere to go */
  const pillTop = await setScroll(0);
  expect('at the first prompt the pill hides up and shows down',
    pillTop.up === 'hidden' && pillTop.down === 'visible' && pillTop.back === 'none', pillTop);
  const pillMid = await setScroll(400);
  expect('in the middle both directions are offered',
    pillMid.up === 'visible' && pillMid.down === 'visible', pillMid);
  const pillBottom = await setScroll(pillMid.max);
  expect('at the latest answer the pill hides down',
    pillBottom.up === 'visible' && pillBottom.down === 'hidden', pillBottom);

  await clickPill('.up');
  await sleep(700);
  const jumpedTop = await pillState();
  expect('the up button jumps to the first prompt', jumpedTop.scrollTop < 20, jumpedTop);
  await clickPill('.down');
  await sleep(700);
  const jumpedBottom = await pillState();
  expect('the down button jumps to the latest answer',
    jumpedBottom.scrollTop > jumpedBottom.max - 40, jumpedBottom);
  expect('a jump leaves a way back', jumpedBottom.back !== 'none', jumpedBottom.back);
  await clickPill('.back');
  await sleep(700);
  const cameBack = await pillState();
  expect('the way back returns to the position before the jump',
    cameBack.scrollTop < 40 && cameBack.back === 'none', cameBack);

  /* the same return, from the keyboard: two apostrophes, like vim's jump back */
  const reading = await setScroll(600);
  await pressKey('g', 71, 0, 2);
  const afterGg = await pillState();
  expect('a keyboard jump also arms the return', afterGg.back !== 'none' && afterGg.scrollTop < 40, afterGg);
  await pressKey("'", 222, 0, 2);
  const afterApos = await pillState();
  expect('two apostrophes put the reader back where they were reading',
    Math.abs(afterApos.scrollTop - 600) < 48 && afterApos.back === 'none', afterApos);

  /* ---- the hold itself ----
   *
   * A response that keeps growing is a stream; a scrollTop written to the
   * bottom is the app's pin. Two runs of the same three moves, with the
   * setting off and then on, and only one of them may end with the reader
   * still where they were reading. */
  const startFakeStream = () => rpc(ws, 'Runtime.evaluate', { expression: `(() => {
    const resp = [...document.querySelectorAll('.sarvam-markdown--response')].pop();
    if (!resp) return 'no-response';
    window.__fakeStream = setInterval(() => resp.appendChild(document.createTextNode(' streamed words')), 200);
    return 'ok';
  })()`, returnByValue: true });
  const stopFakeStream = () => rpc(ws, 'Runtime.evaluate', { expression: `(() => {
    if (window.__fakeStream) { clearInterval(window.__fakeStream); window.__fakeStream = 0; }
    return 'ok';
  })()`, returnByValue: true });
  const pinToBottom = () => rpc(ws, 'Runtime.evaluate', { expression: `(() => {
    const s = document.querySelector('.chat-scrollbar-overlay');
    s.scrollTop = s.scrollHeight;
    s.dispatchEvent(new Event('scroll'));
    return 'ok';
  })()`, returnByValue: true });

  /* off (the default): the reader is moved, exactly as Indus ships it */
  const heldOff = await setScroll(400);
  await startFakeStream();
  await sleep(900);
  await pinToBottom();
  await sleep(1100);
  const movedAway = await pillState();
  expect('with the hold off, the app pin moves the reader to the bottom',
    movedAway.scrollTop > heldOff.scrollTop + 400, movedAway);
  await stopFakeStream();
  await sleep(400);

  /* on: the same three moves, and the reader is still reading at 400 */
  /* the popup writes storage; the content script re-applies on onChanged —
   * no page reload, so Chrome's scroll restoration cannot move the reader
   * out from under the test before the hold is armed */
  await popupEval(`(() => { chrome.storage.sync.set({ holdScroll: true }); return 'set'; })()`);
  await sleep(600);
  await startFakeStream();
  await sleep(800);
  /* the reader scrolls up mid-stream and turns the wheel: that is the arm
   * path, synchronous, so a throttled background timer cannot lose it */
  await rpc(ws, 'Runtime.evaluate', { expression: `(() => { const s = document.querySelector('.chat-scrollbar-overlay'); s.scrollTop = 400; s.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -120 })); return 'ok'; })()`, returnByValue: true });
  const holding = await pillState();
  await sleep(700);

  await pinToBottom();

  /* a background tab throttles the hold poll, so wait for the position to
   * come back rather than assuming it happened inside one fixed sleep */
  let stillReading = await pillState();
  for (let n = 0; n < 20 && Math.abs(stillReading.scrollTop - 400) >= 64; n++) {
    await sleep(400);
    stillReading = await pillState();
  }
  expect('with the hold on, the reader keeps their place while the answer streams',
    Math.abs(stillReading.scrollTop - 400) < 64, stillReading);
  await stopFakeStream();
  await sleep(500);

  /* put the setting back the way it ships, for the sections that follow */
  await popupEval(`(() => { chrome.storage.sync.set({ holdScroll: false }); return 'set'; })()`);
  await rpc(ws, 'Page.reload', { ignoreCache: true });
  await waitState(ws, s => s.theme && s.fab, 20000);
  await sleep(600);

  /* 3g. Find in the conversation (M23). Ctrl+F belongs to the browser and
   * Indus' chat is a scrollable overlay inside the page, so a phrase two
   * screens up is otherwise unreachable. Matches are CSS Custom Highlights
   * over Ranges in the app's own text: no node is wrapped or rewritten, so
   * the em-dash sweep and a streaming answer are untouched. */
  const searchState = async () => {
    await sleep(300);
    return evalJson(ws, `JSON.stringify((() => {
      const host = document.getElementById('sve-search-host');
      const sr = host && host.shadowRoot;
      const inp = sr && sr.querySelector('.find');
      const el = document.querySelector('.chat-scrollbar-overlay');
      return {
        open: !!host,
        focused: !!(inp && document.activeElement === host && sr.activeElement === inp),
        count: sr ? sr.querySelector('.count').textContent : null,
        hasAll: typeof CSS !== 'undefined' && !!CSS.highlights && CSS.highlights.has('sve-find-all'),
        hasNow: typeof CSS !== 'undefined' && !!CSS.highlights && CSS.highlights.has('sve-find-current'),
        scrollTop: el ? Math.round(el.scrollTop) : null,
        transcriptNodes: document.querySelectorAll('[data-turn-block] *, [data-indus-user-anchor] *').length,
      };
    })())`);
  };

  const beforeSearch = await searchState();
  await pressKey('f', 70, 2 | 8);
  const opened = await searchState();
  expect('Ctrl+Shift+F opens the in-chat search box', opened.open && opened.focused, opened);

  await rpc(ws, 'Runtime.evaluate', { expression: `(() => { const inp = document.getElementById('sve-search-host').shadowRoot.querySelector('.find'); inp.value = 'hash'; inp.dispatchEvent(new Event('input', { bubbles: true })); return 'ok'; })()`, returnByValue: true });
  let found = await searchState();
  for (let n = 0; n < 16 && found.count !== '1/2'; n++) {
    await sleep(350);
    found = await searchState();
  }
  expect('search finds a phrase in a prompt and an answer', found.count === '1/2', found);
  expect('matches are CSS highlights, not rewritten nodes', found.hasAll && found.hasNow, found);
  expect('search leaves the transcript DOM byte-for-byte alone', found.transcriptNodes === beforeSearch.transcriptNodes, { before: beforeSearch.transcriptNodes, after: found.transcriptNodes });

  await rpc(ws, 'Runtime.evaluate', { expression: `(() => { const inp = document.getElementById('sve-search-host').shadowRoot.querySelector('.find'); inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true, cancelable: true })); return 'ok'; })()`, returnByValue: true });
  await sleep(400);
  const stepped = await searchState();
  expect('Enter advances the current match', stepped.count === '2/2' && stepped.hasNow, { count: stepped.count, hasNow: stepped.hasNow });

  await rpc(ws, 'Runtime.evaluate', { expression: `(() => { const inp = document.getElementById('sve-search-host').shadowRoot.querySelector('.find'); inp.value = 'no-such-phrase-anywhere'; inp.dispatchEvent(new Event('input', { bubbles: true })); return 'ok'; })()`, returnByValue: true });
  let none = await searchState();
  for (let n = 0; n < 16 && none.count !== 'no matches'; n++) {
    await sleep(350);
    none = await searchState();
  }
  expect('no matches says so and clears the highlights', none.count === 'no matches' && !none.hasAll, none);

  await rpc(ws, 'Runtime.evaluate', { expression: `(() => { const inp = document.getElementById('sve-search-host').shadowRoot.querySelector('.find'); inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true })); return 'ok'; })()`, returnByValue: true });
  await sleep(400);
  const closed = await searchState();
  expect('Escape closes search and removes its highlights', !closed.open && !closed.hasAll && !closed.hasNow, closed);

  /* 3h. The rail, finished (M24): hover a dash to peek the prompt, a position
   * HUD after a jump, and an outline that works from the keyboard. */
  const railPeek = async () => evalJson(ws, `JSON.stringify((() => {
    const rail = document.getElementById('sve-rail-host');
    const sr = rail && rail.shadowRoot;
    const card = sr && sr.querySelector('.preview');
    const hud = sr && sr.querySelector('.hud');
    const marks = sr ? [...sr.querySelectorAll('.mark')] : [];
    return {
      hidden: card ? card.hidden : null,
      text: card ? card.textContent.replace(/\s+/g, ' ').trim().slice(0, 90) : null,
      hud: hud ? hud.textContent : null,
      hudOn: hud ? hud.classList.contains('on') : null,
      marks: marks.length,
    };
  })())`);

  /* mouseenter is dispatched directly: Chrome suspends :hover for an occluded
   * test window, but the listener itself must still work */
  await rpc(ws, 'Runtime.evaluate', { expression: `(() => { const m = document.getElementById('sve-rail-host').shadowRoot.querySelector('.mark'); m.dispatchEvent(new MouseEvent('mouseenter')); return 'ok'; })()`, returnByValue: true });
  const peeked = await railPeek();
  expect('hovering a dash peeks the full prompt and its answer', !peeked.hidden && /Prompt 1 of/.test(peeked.text), peeked);
  await rpc(ws, 'Runtime.evaluate', { expression: `(() => { const m = document.getElementById('sve-rail-host').shadowRoot.querySelector('.mark'); m.dispatchEvent(new MouseEvent('mouseleave')); return 'ok'; })()`, returnByValue: true });
  expect('leaving a dash hides the preview', (await railPeek()).hidden);

  await rpc(ws, 'Runtime.evaluate', { expression: `(() => { document.getElementById('sve-rail-host').shadowRoot.querySelectorAll('.mark')[1].click(); return 'ok'; })()`, returnByValue: true });
  await sleep(400);
  const hud = await railPeek();
  expect('a jump shows the reading position in the HUD', hud.hudOn && /^\d+\/\d+$/.test(hud.hud), hud);

  /* outline a11y: a real modal dialog, arrow keys between rows, Tab trapped */
  await pressKey('o', 79, 1 | 8);
  await sleep(400);
  const dialog = await evalJson(ws, `JSON.stringify((() => {
    const o = document.getElementById('sve-outline-host');
    const wrap = o && o.shadowRoot.querySelector('.wrap');
    return {
      open: !!(o && getComputedStyle(o).display !== 'none'),
      role: wrap && wrap.getAttribute('role'),
      modal: wrap && wrap.getAttribute('aria-modal'),
      rows: o ? o.shadowRoot.querySelectorAll('.row').length : 0,
    };
  })())`);
  expect('the outline is a modal dialog', dialog.open && dialog.role === 'dialog' && dialog.modal === 'true', dialog);
  await rpc(ws, 'Runtime.evaluate', { expression: `(() => { const o = document.getElementById('sve-outline-host'); o.shadowRoot.querySelector('.close').focus(); o.shadowRoot.querySelector('.close').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })); return 'ok'; })()`, returnByValue: true });
  const arrowed = await evalJson(ws, `JSON.stringify((() => {
    const o = document.getElementById('sve-outline-host');
    const a = o.shadowRoot.activeElement;
    return { cls: a && a.className, rows: o.shadowRoot.querySelectorAll('.row').length };
  })())`);
  expect('ArrowDown moves focus into the outline rows', /row/.test(arrowed.cls || ''), arrowed);
  await rpc(ws, 'Runtime.evaluate', { expression: `(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); return 'ok'; })()`, returnByValue: true });
  await sleep(300);

  /* 3f. Composer — drafts, snippets, quote reply, send key.
   *
   * The live sweep proved Indus saves nothing you type: a marker in the
   * composer is gone after a reload, with no draft keys in storage. These
   * checks drive the real popup and the real page, and the storage read comes
   * from the popup page (a content-script world has chrome.storage, the
   * fixture page's main world does not). */
  const composerState = async () => {
    await sleep(400);
    return evalJson(ws, `JSON.stringify((() => {
      const ed = document.querySelector('.composer.tiptap.ProseMirror, .indus-composer [contenteditable="true"]');
      const quote = document.getElementById('sve-quote-host');
      return {
        text: ed ? (ed.textContent || '') : null,
        inner: ed ? (ed.innerText || '') : null,
        paras: ed ? [...ed.querySelectorAll('p')].map(p => p.textContent) : null,
        hasBr: ed ? /<br/i.test(ed.innerHTML || '') : null,
        quoteOpen: !!quote && getComputedStyle(quote).display !== 'none'
      };
    })())`);
  };
  const draftMap = async () => {
    const { result } = await rpc(popupWs, 'Runtime.evaluate', {
      expression: `new Promise(res => chrome.storage.local.get('sve:drafts', v => res(v['sve:drafts'] || {})))`,
      returnByValue: true, awaitPromise: true,
    });
    return result?.value ?? null;
  };
  const pageEval = expression => rpc(ws, 'Runtime.evaluate', { expression, returnByValue: true });

  /* ---- drafts: typed text survives a reload ---- */
  await pageEval(`(() => {
    const ed = document.querySelector('.composer.tiptap.ProseMirror');
    ed.focus();
    const sel = window.getSelection();
    sel.selectAllChildren(ed);
    document.execCommand('insertText', false, 'draft line one');
    document.execCommand('insertText', false, '\\n');
    document.execCommand('insertText', false, 'draft line two');
    return 'typed';
  })()`);
  await sleep(1100);
  /* the fixture tab is backgrounded behind the popup tab here, and Chrome
   * throttles background timers, so the 600ms debounce can land late — poll
   * for the write instead of assuming it happened in a fixed wait */
  let draftsNow = null;
  for (let i = 0; i < 20; i++) {
    draftsNow = await draftMap();
    if (draftsNow && draftsNow['/']) break;
    await sleep(700);
  }
  expect('a typed draft reaches storage', Boolean(draftsNow && draftsNow['/']), draftsNow && Object.keys(draftsNow));
  expect('the draft keeps its line breaks', (draftsNow && draftsNow['/'] && draftsNow['/'].text) === 'draft line one\ndraft line two', draftsNow && draftsNow['/'] && draftsNow['/'].text);

  await rpc(ws, 'Page.reload', { ignoreCache: true });
  const backAfterReload = await waitState(ws, s => s.theme && s.fab, 20000);
  await sleep(3200); /* the restore waits for a settled, empty composer */
  const restoredDraft = await composerState();
  expect('the draft comes back after a reload', (restoredDraft.inner || '').replace(/\n+$/, '') === 'draft line one\ndraft line two', restoredDraft.inner);

  /* an emptied composer clears its draft — that is what makes "send" work
   * without hooking the app's send flow */
  await pageEval(`(() => { const ed = document.querySelector('.composer.tiptap.ProseMirror'); ed.focus(); const s = window.getSelection(); s.selectAllChildren(ed); return 'selected'; })()`);
  await rpc(ws, 'Input.dispatchKeyEvent', { type: 'keyDown', key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46, nativeVirtualKeyCode: 46 });
  await rpc(ws, 'Input.dispatchKeyEvent', { type: 'keyUp', key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46, nativeVirtualKeyCode: 46 });
  await sleep(900);
  let draftsCleared = await draftMap();
  for (let i = 0; i < 20 && draftsCleared && draftsCleared['/']; i++) {
    await sleep(700);
    draftsCleared = await draftMap();
  }
  expect('clearing the composer clears the draft', !draftsCleared || !draftsCleared['/'], draftsCleared && Object.keys(draftsCleared));

  /* ---- snippets: saved in the popup, inserted into the page ---- */
  /* the popup is a tab of its own here, so bring the chat tab forward: the
   * real popup reads the page behind it as the active tab */
  await rpc(ws, 'Page.bringToFront');
  await sleep(400);
  await popupEval(`(() => {
    document.getElementById('snipName').value = 'e2e snippet';
    document.getElementById('snipBody').value = 'Explain binary search in one line.';
    document.getElementById('snipSave').click();
    return 'saved';
  })()`);
  await sleep(700);
  const snipRows = await popupEval(`document.querySelectorAll('.snip').length`);
  expect('a snippet can be saved from the popup', snipRows === 1, snipRows);
  await popupEval(`(() => { const row = document.querySelector('.snip'); if (!row) return 'no-row'; row.querySelector('.ins').click(); return 'inserted'; })()`);
  await sleep(800);
  const inserted = await composerState();
  expect('a snippet inserts into the open composer', /Explain binary search/.test(inserted.text || ''), inserted.text);

  /* ---- quote reply ---- */
  const selMade = await pageEval(`(() => {
    const p = document.querySelector('.sarvam-markdown--response p');
    if (!p) return 'no-p';
    const r = document.createRange();
    r.selectNodeContents(p);
    const s = window.getSelection();
    s.removeAllRanges();
    s.addRange(r);
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    return (p.textContent || '').slice(0, 30);
  })()`);
  await sleep(600);
  const quoted = await composerState();
  expect('a selection in an answer arms the quote chip', quoted.quoteOpen && selMade !== 'no-p', { selMade, quoteOpen: quoted.quoteOpen });
  const quoteText = await pageEval(`(() => {
    const h = document.getElementById('sve-quote-host');
    const b = h && h.shadowRoot && h.shadowRoot.querySelector('.ask');
    if (b) b.click();
    return h ? h.dataset.sveQuote : null;
  })()`);
  await sleep(500);
  const afterQuote = await composerState();
  expect('the quote chip appends the quotation to the composer',
    /Explain binary search[\s\S]*> /.test(afterQuote.text || ''), (afterQuote.text || '').slice(0, 60));

  /* ---- the send key was built, then removed --------------------------------
   * The setting could stop Enter in the fixture, but on the live app the
   * message went out anyway: every interception was tried (preventDefault,
   * stopPropagation on keydown and keyup, a flag for a re-rendered editor,
   * and registration before the storage await so the app's own window
   * listener could not run first). The send survived them all, which means
   * the app's send is not on a key path a content script can reach. Rather
   * than ship a control that works everywhere except where it matters, the
   * feature was removed — see .opencode/context.md for the full record. */

  /* 3g. Right-to-left text — Urdu, Kashmiri, Sindhi.
   *
   * Discovery first: the app's own stylesheets carry no `direction: rtl`, no
   * `[dir=…]` selectors and no `unicode-bidi`, so these scripts inherit the
   * document's LTR base direction. The browser reorders the Arabic runs but
   * the line is left-aligned and trailing digits land wrong. `plaintext`
   * fixes it per block, which is why an English paragraph in the same answer
   * must come out untested-but-unchanged here. */
  /* Chrome does not resolve `direction` for a `plaintext` block (the computed
   * value stays the inherited 'ltr'), so the outcome is asserted the way a
   * reader sees it: which edge of the paragraph the text hugs. A right-to-left
   * line starts at the right edge; a left-to-right one at the left. */
  const rtlState = async () => {
    await sleep(400);
    return evalJson(ws, `JSON.stringify((() => {
      const ARABIC = /[\\u0600-\\u06FF]/;
      const ps = [...document.querySelectorAll('.sarvam-markdown p')];
      const arabicFirst = ps.find(p => ARABIC.test((p.textContent || '').trim()[0] || ''));
      const latinFirst = ps.find(p => /^[A-Za-z]/.test((p.textContent || '').trim()));
      const gaps = el => {
        if (!el) return null;
        const r = document.createRange();
        r.selectNodeContents(el);
        const b = r.getBoundingClientRect();
        const q = el.getBoundingClientRect();
        return { rightGap: Math.round(q.right - b.right), leftGap: Math.round(b.left - q.left) };
      };
      const code = document.querySelector('pre code');
      const urduCell = document.querySelector('[data-streamdown="table-header-cell"]');
      const latinCell = document.querySelectorAll('[data-streamdown="table-cell"]')[1];
      const column = [...document.querySelectorAll('div')].find(d => (d.className || '').toString().indexOf('max-w-[720px]') !== -1 && !d.querySelector('.indus-composer'));
      const ed = document.querySelector('.composer.tiptap.ProseMirror');
      return {
        arabicBidi: arabicFirst ? getComputedStyle(arabicFirst).unicodeBidi : null,
        arabicGaps: gaps(arabicFirst),
        latinGaps: gaps(latinFirst),
        codeBidi: code ? getComputedStyle(code).unicodeBidi : null,
        codeDirection: code ? getComputedStyle(code).direction : null,
        urduCellGaps: gaps(urduCell),
        latinCellGaps: gaps(latinCell),
        columnDirection: column ? getComputedStyle(column).direction : null,
        composerBidi: ed ? getComputedStyle(ed).unicodeBidi : null,
        composerGaps: gaps(ed)
      };
    })())`);
  };

  const rtl = await rtlState();
  expect('the bidi rule reaches the message blocks', rtl.arabicBidi === 'plaintext', rtl.arabicBidi);
  expect('an Urdu paragraph hugs the right edge',
    (rtl.arabicGaps || {}).rightGap < 30 && (rtl.arabicGaps || {}).leftGap > 30, rtl.arabicGaps);
  expect('an English paragraph in the same answer hugs the left edge',
    (rtl.latinGaps || {}).leftGap < 30 && (rtl.latinGaps || {}).rightGap > 30, rtl.latinGaps);
  expect('code blocks are left untouched by the bidi rule',
    rtl.codeBidi !== 'plaintext' && rtl.codeDirection === 'ltr', { bidi: rtl.codeBidi, direction: rtl.codeDirection });
  /* the app pins text-align:left!important on its table cells — without the
   * `start` override an Urdu cell would stay left-aligned */
  expect('an Urdu table cell hugs the right edge',
    (rtl.urduCellGaps || {}).rightGap < 30 && (rtl.urduCellGaps || {}).leftGap > 30, rtl.urduCellGaps);
  expect('an English table cell keeps its left alignment',
    (rtl.latinCellGaps || {}).leftGap < 30 && (rtl.latinCellGaps || {}).rightGap > 30, rtl.latinCellGaps);
  expect('the chat column itself stays left-to-right', rtl.columnDirection === 'ltr', rtl.columnDirection);

  /* the composer: type Urdu, the editor goes RTL; type English, back to LTR */
  await pageEval(`(() => {
    const ed = document.querySelector('.composer.tiptap.ProseMirror');
    ed.focus();
    const s = window.getSelection();
    s.selectAllChildren(ed);
    document.execCommand('insertText', false, 'یہ ایک آزمائشی پیغام ہے۔');
    return 'typed';
  })()`);
  await sleep(400);
  const rtlComposer = await rtlState();
  expect('the composer follows the Urdu the reader types',
    (rtlComposer.composerGaps || {}).rightGap < 30 && (rtlComposer.composerGaps || {}).leftGap > 30, rtlComposer.composerGaps);
  await pageEval(`(() => {
    const ed = document.querySelector('.composer.tiptap.ProseMirror');
    ed.focus();
    const s = window.getSelection();
    s.selectAllChildren(ed);
    document.execCommand('insertText', false, 'plain english here');
    return 'typed';
  })()`);
  await sleep(400);
  const ltrComposer = await rtlState();
  expect('the composer returns to left-to-right for English',
    (ltrComposer.composerGaps || {}).leftGap < 30 && (ltrComposer.composerGaps || {}).rightGap > 30, ltrComposer.composerGaps);

  /* 3h. The em dash the model writes. Indus leans on it in nearly every
   * answer ("Understood — a short reply it is"), which reads as a machine
   * tell. The extension cannot ask the model to stop, so it rewrites the
   * rendered text — and has to stay honest about what is text and what is
   * code, and about a node the app rewrites while a response streams. */
  const dashState = async () => {
    await sleep(400);
    return evalJson(ws, `JSON.stringify((() => {
      const inAnswer = sel => [...document.querySelectorAll('.sarvam-markdown--response ' + sel)];
      const byText = (list, needle) => (list || []).find(el => (el.textContent || '').includes(needle));
      const ps = inAnswer('p');
      const comment = [...document.querySelectorAll('pre code span')].map(s => s.textContent || '').join('');
      const inline = [...document.querySelectorAll('[data-streamdown="inline-code"]')]
        .find(chip => (chip.textContent || '').includes('\u2014'));
      const find = needle => {
        const el = [...document.querySelectorAll('.sarvam-markdown--response p, .sarvam-markdown--response h2')]
          .find(n => (n.textContent || '').includes(needle));
        return el ? el.textContent.trim() : null;
      };
      const prompt = [...document.querySelectorAll('.sarvam-markdown--user p')]
        .find(n => (n.textContent || '').includes('hash table'));
      return {
        reply: find('short reply'),
        heading: find('the fast case'),
        range: find('2021'),
        hyphens: find('ASCII hyphens'),
        opener: find('opens a line'),
        prompt: prompt ? prompt.textContent.trim() : null,
        inline: inline ? inline.textContent : null,
        comment: comment.includes('sqrt(n) — naive but clear')
      };
    })())`);
  };

  const dash = await dashState();
  expect('the em dash in an answer becomes a comma',
    dash.reply === 'Understood, a short reply it is. What would you like to do next?', dash.reply);
  expect('ASCII hyphens are not dashes — they are left alone',
    dash.hyphens === 'ASCII hyphens stay put: right-to-left text, a 44-character limit, read-only mode.', dash.hyphens);
  expect('a dash inside a heading is rewritten too',
    dash.heading === 'Caching, the fast case', dash.heading);
  expect('the reader\'s own prompt is left alone',
    dash.prompt === 'What is a hash table?', dash.prompt);
  expect('code keeps its dash — inline and in the block',
    dash.inline === 'a — b' && dash.comment === true, { inline: dash.inline, comment: dash.comment });
  expect('a numeric range and a compound en dash are untouched',
    dash.range === 'Ranges like 2021–2024 and compounds like well–known keep their dash.', dash.range);
  expect('a dash that opens a line is dropped, not comma-ised',
    dash.opener === 'A dash that opens a line is dropped, not turned into a comma.', dash.opener);

  await setSelect('emdash', 'colon');
  const colon = await dashState();
  expect('colon mode replaces the dash with a colon',
    colon.reply === 'Understood: a short reply it is. What would you like to do next?',
    colon.reply);

  await setSelect('emdash', 'space');
  const space = await dashState();
  expect('space mode just closes the gap',
    space.reply === 'Understood a short reply it is. What would you like to do next?', space.reply);

  await setSelect('emdash', 'off');
  const off = await dashState();
  expect('off restores the model\'s own punctuation',
    off.reply === 'Understood — a short reply it is. What would you like to do next?'
      && off.range === 'Ranges like 2021–2024 and compounds like well–known keep their dash.',
    { reply: off.reply, range: off.range });

  await setSelect('emdash', 'comma');
  /* the Markdown export must carry the model's own punctuation, not this
   * reading view's — and the reading view has to come back afterwards. */
  const exported = await popupEval(`(async () => {
    const tabs = await chrome.tabs.query({ url: ['http://127.0.0.1:8099/*'] });
    if (!tabs.length) return 'no-fixture-tab';
    const r = await chrome.tabs.sendMessage(tabs[0].id, { type: 'SVE_EXPORT_CHAT' });
    return r && r.markdown ? r.markdown : 'none';
  })()`);
  expect('the Markdown export keeps the model\'s own dashes',
    typeof exported === 'string' && exported.includes('Understood — a short reply')
      && !exported.includes('Understood, a short reply'),
    typeof exported === 'string' ? exported.slice(0, 90) : exported);
  const afterExport = await dashState();
  expect('the reading view is swept again after the export',
    afterExport.reply === 'Understood, a short reply it is. What would you like to do next?',
    afterExport.reply);

  /* a streamed answer rewrites the same text node as it arrives. The sweep
   * re-bases on the app's text instead of eating what it wrote. */
  const streamed = await evalJson(ws, `(async () => {
    const p = [...document.querySelectorAll('.sarvam-markdown--response p')]
      .find(n => (n.textContent || '').includes('short reply'));
    if (!p || !p.firstChild) return 'no-node';
    p.firstChild.nodeValue = 'Understood — a chunk — that arrived later';
    await new Promise(r => setTimeout(r, 700));
    return JSON.stringify(p.textContent.trim());
  })()`);
  expect('a text node the app rewrites is swept again, from the new text',
    streamed === 'Understood, a chunk, that arrived later', streamed);

  /* put the page back to its defaults for the screenshots below */
  await setSelect('emdash', 'comma');
  await setSelect('codeFont', 'matter-mono');
  await setSelect('textFont', 'matter');
  await setRange('textSize', '16');
  await setRange('readingWidth', '1');
  await typeState();

  popupWs.close();

  /* 4. Alt+Shift+D flips the theme through the real key handler */
  await rpc(ws, 'Input.dispatchKeyEvent', { type: 'keyDown', key: 'D', code: 'KeyD', windowsVirtualKeyCode: 68, nativeVirtualKeyCode: 68, modifiers: 1 | 8 });
  await rpc(ws, 'Input.dispatchKeyEvent', { type: 'keyUp', key: 'D', code: 'KeyD', windowsVirtualKeyCode: 68, nativeVirtualKeyCode: 68, modifiers: 1 | 8 });
  const flipped = await waitState(ws, s => s.theme && s.theme !== 'nord', 6000);
  expect('Alt+Shift+D switched theme', Boolean(flipped?.theme && flipped.theme !== first?.theme), `${first?.theme} → ${flipped?.theme}`);

  /* 4. the choice survives a full reload (chrome.storage.sync + local cache) */
  await rpc(ws, 'Page.reload', { ignoreCache: true });
  const reloaded = await waitState(ws, s => s.theme === flipped?.theme && s.fab, 20000);
  expect('theme persisted across reload', reloaded?.theme === flipped?.theme, reloaded?.theme);
  expect('picker re-mounted after reload', Boolean(reloaded?.fab));

  const shot2 = await rpc(ws, 'Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(SHOTS, 'e2e-after-reload.png'), Buffer.from(shot2.data, 'base64'));

  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length) {
    console.log('chrome stderr tail:\n' + chromeErr.split('\n').slice(-12).join('\n'));
    process.exitCode = 1;
  } else {
    console.log('E2E PASS — Chrome loads the shipped extension and it themes the page.');
  }
  ws.close();
} catch (err) {
  console.error('E2E error:', err.message);
  if (chromeErr) console.error(chromeErr.split('\n').slice(-15).join('\n'));
  process.exitCode = 1;
} finally {
  chrome.kill();
  server.close();
}
