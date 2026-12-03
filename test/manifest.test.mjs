/**
 * Manifest + file-wiring test for the MV3 package.
 * Guards the boring-but-fatal mistakes: missing files, wrong matches,
 * a popup that references something that is not there.
 */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
let checks = 0;

const check = (label, ok) => {
  checks++;
  if (!ok) failures.push(label);
};

const manifestPath = join(root, 'manifest.json');
const raw = readFileSync(manifestPath, 'utf8');
check('manifest.json is valid JSON', (() => { try { JSON.parse(raw); return true; } catch { return false; } })());

const manifest = JSON.parse(raw);

check('manifest_version is 3', manifest.manifest_version === 3);
check('has a name and version', Boolean(manifest.name) && Boolean(manifest.version));
check('version is dotted numeric', /^\d+(\.\d+){1,3}$/.test(manifest.version));
check('only requests storage', JSON.stringify(manifest.permissions || []) === JSON.stringify(['storage']));
check('host_permissions scoped to Indus', JSON.stringify(manifest.host_permissions || []) === JSON.stringify(['https://indus.sarvam.ai/*']));
check('has an action popup', Boolean(manifest.action && manifest.action.default_popup));
check('no background worker (nothing to run)', !manifest.background);
check('no web_accessible_resources', !manifest.web_accessible_resources);

const scripts = manifest.content_scripts || [];
check('exactly one content script block', scripts.length === 1);

const cs = scripts[0] || {};
check('content script matches only Indus', JSON.stringify(cs.matches || []) === JSON.stringify(['https://indus.sarvam.ai/*']));
check('content script runs at document_start', cs.run_at === 'document_start');
check('content script is all_frames=false', !cs.all_frames);

const listed = [...(cs.css || []), ...(cs.js || [])];
check('content script lists css and js', (cs.css || []).length >= 2 && (cs.js || []).length >= 2);

/* themes.generated.css must be applied before theme.css */
const cssOrder = cs.css || [];
check('generated theme tokens load before structural css',
  cssOrder.indexOf('src/themes.generated.css') !== -1 &&
  cssOrder.indexOf('src/themes.generated.css') < cssOrder.indexOf('src/theme.css'));
check('themes.js loads before content.js',
  (cs.js || []).indexOf('src/themes.js') === 0 && (cs.js || []).indexOf('src/content.js') > 0);

for (const file of listed) {
  check(`content script file exists: ${file}`, existsSync(join(root, file)));
}

const icons = Object.entries(manifest.icons || {});
check('declares 16/32/48/128 icons', icons.length === 4);
for (const [size, file] of icons) {
  check(`icon ${size} exists: ${file}`, existsSync(join(root, file)));
  const bytes = existsSync(join(root, file)) ? readFileSync(join(root, file)) : Buffer.alloc(0);
  check(`icon ${size} is a PNG`, bytes.length > 8 && bytes.slice(1, 4).toString() === 'PNG');
}

/* popup wiring */
const popupHtml = readFileSync(join(root, manifest.action.default_popup), 'utf8');
for (const ref of [...popupHtml.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1])) {
  if (/^https?:/.test(ref)) continue;
  check(`popup asset exists: ${ref}`, existsSync(join(root, dirname(manifest.action.default_popup), ref)));
}

/* the generated stylesheet is referenced exactly once */
check('themes.generated.css is not duplicated in the manifest',
  cssOrder.filter(f => f.endsWith('themes.generated.css')).length === 1);

/* Performance invariants for the snowfall overlay. The visual contract is
 * audited by hand; these two are the properties that measurably turned a
 * scroll into dropped frames (20 of 98 in 2.5s on a fresh document):
 * a blur filter on either wide layer, and a 300%-tall raster. */
const themeCss = readFileSync(join(root, 'src/theme.css'), 'utf8');
const ruleBlock = sel => {
  const i = themeCss.indexOf(sel);
  if (i < 0) return '';
  return themeCss.slice(i, themeCss.indexOf('}', i));
};
const snowFar = ruleBlock('#sve-snow .sve-layer.far');
const snowMid = ruleBlock('#sve-snow .sve-layer.mid');
const snowNear = ruleBlock('#sve-snow .sve-layer.near');
const snowBase = ruleBlock('#sve-snow .sve-layer {');
check('snow depth layers are all present', Boolean(snowFar && snowMid && snowNear && snowBase));
check('wide snow layers diffuse without a blur filter',
  !/filter\s*:/.test(snowFar) && !/filter\s*:/.test(snowMid));
check('near snow layer keeps its bokeh blur', /filter\s*:\s*blur\(/.test(snowNear));
check('snow layer raster stays near one viewport',
  !/height:\s*300%/.test(snowBase) && !/top:\s*-100%/.test(snowBase));

/* Typography invariants. Indus picks both typefaces from two custom
 * properties of its own, and `code` carries its own font-family rule, so a
 * style aimed only at `pre` never reaches the rendered text. The e2e proves
 * the behaviour; these keep the declaration from being dropped silently. */
check('the app mono font variable is overridden',
  /--tatva-family-mono:\s*var\(--sve-code-font/.test(themeCss));
check('the app prose font variable is overridden',
  /--tatva-family-matter:\s*var\(--sve-text-font/.test(themeCss));
check('the code element inherits the chosen code font',
  /pre code[^{]*\{[^}]*font-family:\s*inherit/.test(themeCss));
check('prose size is driven by a custom property',
  /--sve-text-size/.test(themeCss));
/* the app's UI type is calc(--tatva-font-size-base + Npx), not rem, so the
 * size has to reach that scale as well as the prose */
check('the app UI text scale is overridden',
  /--tatva-font-size-base:\s*calc\(var\(--sve-text-size/.test(themeCss));
check('the root font size follows the text size',
  /font-size:\s*var\(--sve-text-size/.test(themeCss));
check('the composer editor gets the text size',
  /tiptap[\s\S]{0,80}font-size:\s*var\(--sve-text-size/.test(themeCss));
check('reading width overrides the 720px chat column',
  /max-w-\\\[720px\\\]/.test(themeCss));

/* the popup must expose every typography control the content script reads */
const popupJs = readFileSync(join(root, 'src/popup.js'), 'utf8');
const contentJs = readFileSync(join(root, 'src/content.js'), 'utf8');
for (const id of ['codeFont', 'textFont', 'textSize', 'readingWidth', 'lineNumbers']) {
  check(`popup control exists: #${id}`, popupHtml.includes(`id="${id}"`));
  check(`popup reads #${id}`, popupJs.includes(`$('${id}')`));
}
check('content script keeps a text font table', /TEXT_FONTS/.test(contentJs));
check('content script keeps a code font table', /CODE_FONTS/.test(contentJs));

/* Line numbers. Indus renders every code line as its own block-level span,
 * so the wrapper has to detect that shape instead of grouping by newline. */
check('line numbers detect the block-per-line shape',
  /function blockLineChildren\(code\)/.test(contentJs));
check('line numbers keep the newline in the line',
  /appendChild\(document\.createTextNode\('\\n'\)\)/.test(contentJs));
check('line numbers re-apply to code that arrives later',
  /if \(settings\.showLineNumbers\) applyLineNumbers\(\);/.test(contentJs));
const fixtureHtml = readFileSync(join(root, 'test/fixtures/fixture.html'), 'utf8');
check('the fixture carries a block-per-line code block',
  fixtureHtml.includes('display:block; --sdm-c'));

/* Message navigation. Indus marks each user turn `data-indus-user-anchor`
 * and each answer `[data-turn-block]` — both valueless, so a turn is
 * addressed by index + a hash of its text, never by an id the app does not
 * emit. The messages scroll inside `.chat-scrollbar-overlay`, not the
 * document. */
check('turns are found through the app\'s own markers',
  /data-indus-user-anchor/.test(contentJs) && /data-turn-block/.test(contentJs));
check('a turn key is index plus a content hash',
  /\+ i \+ ':' \+ hash8/.test(contentJs));
check('bookmarks have their own storage key',
  /sve:bookmarks/.test(contentJs) && /sve:bookmarks/.test(popupJs));
check('the rail mounts in a shadow root', /sve-rail-host/.test(contentJs));
check('the outline mounts in a shadow root', /sve-outline-host/.test(contentJs));
check('keyboard navigation exists (j/k/gg/G)',
  /e\.key === 'j'/.test(contentJs) && /pendingG/.test(contentJs));
check('the rail never fires while the reader is typing',
  /isContentEditable/.test(contentJs));
check('stars are marked on the turn itself', /sve-starred/.test(contentJs) && /sve-starred/.test(themeCss));
check('the fixture carries the app\'s turn markers',
  fixtureHtml.includes('data-indus-user-anchor') && fixtureHtml.includes('data-turn-block'));
check('the fixture scrolls inside an overlay, like the app',
  /chat-scrollbar-overlay/.test(fixtureHtml));
/* Em dashes (M21). Sarvam writes an em dash in nearly every answer, and the
 * only lever a content script has is the rendered text, so the sweep has to
 * be scoped, idempotent and honest about the DOM it must never touch. */
check('the em-dash reading mode is a four-way setting',
  /EMDASH_MODES = \['off', 'comma', 'colon', 'space'\]/.test(contentJs)
  && /function normEmDash/.test(contentJs));
check('an ASCII hyphen is a compound hyphen, not a dash',
  contentJs.includes("const DASH_CHAR = /[\\u2013\\u2014\\u2015]/;")
  && !/DASH_CHAR = \/\[-/.test(contentJs));
check('the sweep skips code, the composer and the reader\'s prompts',
  /DASH_SKIP_SELECTOR = 'pre, code/.test(contentJs)
  && /data-indus-user-anchor/.test(contentJs));
check('the sweep is idempotent — it re-derives from the app\'s own text',
  /emDashRecords/.test(contentJs) && /sweepDashes\(rec\.raw, mode\)/.test(contentJs));
/* Holding the reading position (M22). Indus pins the transcript to the
 * bottom while an answer streams, so the reader's place is defended by
 * watching scrollTop - a programmatic scroll fires no scroll event in a
 * background tab, and the rail's spy is a timer for the same reason. */
check('the reading position is held without waiting for scroll events',
  /function holdCheck/.test(contentJs) && /el\.scrollTop = heldTop/.test(contentJs)
  && /setInterval/.test(contentJs));
check('a wheel of the reader arms the hold, the bottom drops it',
  /addEventListener\('wheel'/.test(contentJs) && /heldTop = null/.test(contentJs));
check('a jump stands down and keeps the position it left',
  /lastJumpTop = Math\.round/.test(contentJs) && /function goBack/.test(contentJs));
check('the scroll pill and the hold are settings, off and on by default',
  /holdScroll: false/.test(contentJs) && /showScrollPill: true/.test(contentJs)
  && /holdScroll: false/.test(popupJs) && /showScrollPill: true/.test(popupJs)
  && popupHtml.includes('id="holdScroll"') && popupHtml.includes('id="showScrollPill"'));
check('the hold only acts while the stream is live',
  /function streamIsLive/.test(contentJs) && /lastChangeAt/.test(contentJs));

/* Find in chat (M23): CSS Custom Highlights, not DOM rewriting. The em-dash
 * sweep keys its records by text node, so marking matches with <mark> would
 * corrupt both the sweep and any streamed answer. */
/* The rail, finished (M24): peek the prompt on hover, show the position
 * after a jump, and make the outline a real keyboard dialog. */
check('a rail dash peeks its prompt and its answer opening',
  /class=\"preview\"/.test(contentJs) && /function showPreview/.test(contentJs)
  && /mouseenter/.test(contentJs));
check('navigation shows the position HUD',
  /class=\"hud\"/.test(contentJs) && /function showHud/.test(contentJs) && /showHud\(\);/.test(contentJs));
check('the outline is a modal dialog with arrow navigation and a focus trap',
  /aria-modal=\"true\"/.test(contentJs) && /ArrowDown/.test(contentJs) && /e\.key === 'Tab'/.test(contentJs));

check('find in chat marks matches without touching the transcript DOM',
  /CSS\.highlights\.set\(HIT_ALL/.test(contentJs) && /new Highlight/.test(contentJs)
  && /document\.createTreeWalker/.test(contentJs) && !/createElement\('mark'\)/.test(contentJs));
check('find in chat opens with Ctrl+Shift+F and closes on Escape',
  /e\.ctrlKey && e\.shiftKey/.test(contentJs) && /function toggleSearch/.test(contentJs)
  && /searchOpen/.test(contentJs));

check('the em-dash modes are also in the popup defaults',
  /emdash: 'comma'/.test(popupJs) && popupHtml.includes('id="emdash"'));
check('the fixture carries the em and en dashes the sweep must handle',
  fixtureHtml.includes('Understood — a short reply')
  && fixtureHtml.includes('2021–2024')
  && fixtureHtml.includes('well–known')
  && fixtureHtml.includes('a — b'));

for (const id of ['showRail', 'showOutline']) {
  check(`popup control exists: #${id}`, popupHtml.includes(`id="${id}"`));
  check(`popup reads #${id}`, popupJs.includes(`$('${id}')`));
}

/* Composer features (M14). The live sweep proved Indus saves nothing you type —
 * a marker in the composer is gone after a reload, with no draft keys in
 * storage — so these guards exist for the features that gap needs. */
check('drafts have their own local-storage key', /sve:drafts/.test(contentJs));
check('drafts live in local storage, not sync (8KB per-item quota)',
  /chrome\.storage\.local\.set/.test(contentJs) && /chrome\.storage\.local\.get/.test(contentJs));
check('the draft watcher re-arms per chat', /startDraftWatch/.test(contentJs) && /draftRestoredFor !== chat/.test(contentJs));
check('an empty composer clears its draft', /if \(!text\) \{[\s\S]{0,120}delete drafts\[chat\]/.test(contentJs));
check('snippets have their own storage key and an insert message',
  /sve:snippets/.test(popupJs) && /SVE_INSERT_TEXT/.test(contentJs));
check('quote reply is armed by a selection in an answer', /sve-quote-host/.test(contentJs) && /showQuoteBar/.test(contentJs));
for (const id of ['saveDrafts', 'snipName', 'snipBody', 'snipSave', 'snippetList']) {
  check(`popup control exists: #${id}`, popupHtml.includes(`id="${id}"`));
}
check('the fixture composer is editable and starts empty like the app',
  /contenteditable="true"/.test(fixtureHtml) && /class="composer tiptap ProseMirror" contenteditable="true"[^>]*><\/div>/.test(fixtureHtml));

/* RTL text. The app's own stylesheets carry no `direction: rtl`, no `[dir=…]`
 * selectors and no `unicode-bidi` (checked against the CDN copies), so Urdu,
 * Kashmiri and Sindhi inherit the document's LTR base direction. The fix is
 * per-block (`unicode-bidi: plaintext`), which is why it must NOT reach
 * `pre`/`code`: code is LTR by convention. */
const cssNoComments = themeCss.replace(/\/\*[\s\S]*?\*\//g, '');
  const rtlRule = (cssNoComments.match(/[^{}]*\{[^{}]*unicode-bidi:\s*plaintext[^{}]*\}/) || [''])[0];
  /* the selector half only: the declaration's own property name contains
   * "code" (unicode-bidi) and would read as a false positive */
  const rtlSelectors = rtlRule.split('{')[0] || '';
  check('RTL text gets per-block auto direction', /unicode-bidi:\s*plaintext/.test(themeCss));
  check('the bidi rule stays off code blocks', !/pre|code/i.test(rtlSelectors), rtlSelectors.trim().slice(0, 60));
  check('the rule reaches the composer too', /indus-composer/.test(rtlSelectors));
check('the fixture carries Perso-Arabic content', /[\u0600-\u06FF]{3,}/.test(fixtureHtml));

if (failures.length) {
  console.log(`\n${failures.length} manifest failure(s) across ${checks} checks`);
  for (const f of failures) console.log('  ✗ ' + f);
  process.exit(1);
}
console.log(`Manifest OK — ${checks} checks passed.`);
