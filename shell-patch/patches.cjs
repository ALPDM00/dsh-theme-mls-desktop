/* patches.cjs --exact source edits applied to the DSH Desktop shell (app.asar).
 *
 * Two files carry the whole feature:
 *
 *   lib/main.js          --the main window is created with `transparent: true`
 *                          (so the boot animation can actually show the desktop
 *                          through the window) and gains one IPC channel that
 *                          lets the renderer hide the native Windows caption
 *                          buttons for the duration of the boot animation.
 *   lib/preload-app.cjs  --publishes that channel as
 *                          `window.dshDesktopBoot.chrome(visible)`.
 *
 * Every entry is an exact, once-only string replacement: a marker comment is
 * inserted with the code, so re-running the patcher is a no-op and a future
 * shell build that no longer matches fails loudly instead of half-patching.
 */
'use strict';

const crypto = require('node:crypto');

/** Shared by every patched block; its presence means the patch already landed. */
const MARKER = 'DSH desktop boot chrome/transparency patch';

/**
 * Placeholder for a file's revision digest, resolved by `stampRevisions()`.
 *
 * `already` answers "is this block here?" and that is all it can answer: a block
 * whose payload changed keeps its marker, so an install written by an older
 * revision of this patch set looks *applied* while it is actually out of date.
 * That is not hypothetical -- it happened twice. The caption bug shipped because
 * `#00000000` was silently ignored by the overlay parser, and after the fix was
 * written the installer reported PATCHED for a shell that still had the old
 * colours, because the marker it keys on had not changed.
 *
 * So every patched file also carries a digest of the payload this revision
 * writes into it, as a comment. A stale file is then detectable without having to
 * know which entry drifted, which is what the check needs: the supported fix is
 * `revert.cjs` + `apply.cjs` either way.
 */
const REV_SLOT = '@@PATCH_REVISION@@';

/** The comment every patched file must carry, with the digest filled in. */
const REVISION_PREFIX = 'patch-revision:';

/** Fragment inserted into main.js: channel name, kill switch and the helper. */
const MAIN_SUPPORT = [
  `/* ${MARKER} --see shell-patch/patches.cjs. ${REVISION_PREFIX}${REV_SLOT} */`,
  '/**\tRenderer -> shell channel that toggles the Windows caption buttons. */',
  'const BOOT_CHROME_CHANNEL = "dsh-desktop:boot-chrome";',
  '/**\tRenderer -> shell channel that launches the transparent boot splash window. */',
  'const BOOT_SPLASH_CHANNEL = "dsh-desktop:boot-splash";',
  '/**\tSet `DSH_DESKTOP_BOOT_CHROME=0` to fall back to an opaque window without touching code. */',
  'function bootChromeEnabled() {',
  '\treturn process.env.DSH_DESKTOP_BOOT_CHROME !== "0";',
  '}',
  '/**',
  '* Main window options. Keep the primary BrowserWindow opaque on Windows so',
  '* native SW_MAXIMIZE / restore and Aero Snap (half/quarter-screen) work;',
  '* the transparent cold-start animation runs in a dedicated splash window.',
  '* @returns BrowserWindow options.',
  '*/',
  'function transparentWindowOptions() {',
  '\treturn {};',
  '}',
  '',
].join('\n');

/** Fragment inserted into main.js: the IPC listener that toggles the overlay.
 *
 * 2026-09-27 -- the hidden state moved to `rgba(0, 0, 0, 0)`.
 *
 * `#00000000` and `rgba(0, 0, 0, 0)` are both valid CSS and the Electron docs
 * list `#RRGGBBAA` as supported for this option, but a value the overlay's own
 * parser rejects does not fail loudly: the window simply keeps the opaque colours
 * it was constructed with. That is indistinguishable from "the patch does
 * nothing" -- which is what the user reported while the stdout log showed the
 * call arriving (hidden at 6.5 s and 8.3 s, restored at 19.3 s). So: use the
 * functional notation, and print the object that was actually passed instead of
 * only reporting that a call happened.
 *
 * Both colours stay overridable without repatching, because the two notations can
 * only be told apart on a live window:
 *
 *   DSH_DESKTOP_BOOT_CHROME_HIDDEN='#00000000'          A/B the notation
 *   DSH_DESKTOP_BOOT_CHROME_HIDDEN_HEIGHT='1'           second knob, see below
 *
 * `height` is deliberately NOT part of the default hidden state: shrinking the
 * band is the next thing to try if the colours turn out to be ignored, but a
 * window left without a reachable close button is exactly the failure the user
 * already hit once, so it stays behind an env var. The restore call always pins
 * the height back to the constructor's value, so turning the knob on and off
 * cannot strand the window.
 *
 * 2026-09-27 -- why the buttons came back (and why this block now reads the two
 * variables declared by MAIN_CAPTION_STATE).
 *
 * The shell's *own* preload never needed the patch to repaint the caption: it
 * measures the sidebar palette in `syncWindowsAppearance()` and sends it over
 * `DESKTOP_IPC.windowsAppearance` -- once on DOMContentLoaded and again on every
 * `document.head` mutation, which is precisely when a boot animation injects its
 * styles. The shell applies that message by calling `setTitleBarOverlay` too, and
 * the measured colour is opaque by construction (`--dsw-specific-sidebar-fill`).
 * So the sequence the user kept seeing was: theme asks for an empty band at
 * document-start, the measured palette arrives a moment later and repaints the
 * buttons, nothing else happens until the restore.
 *
 * `bootChromeSuppressed` makes the boot request authoritative and
 * `parkedCaptionPalette` keeps the measured pair to replay on restore, so the
 * caption ends on exactly the colours the shell measured rather than on
 * `chromeFallbackFill()`'s approximation. The park is logged; a suppressed
 * repaint is invisible by design, and "nothing happened" is indistinguishable
 * from "the guard is working", which is how the first two attempts at this fix
 * passed their own tests while the buttons stayed on screen.
 */
const MAIN_HANDLER = [
  '',
  `\t\t/* ${MARKER}. The renderer asks for an empty caption band while the boot`,
  '\t\t   animation plays, then restores the measured sidebar palette. Only the',
  '\t\t   primary product window may drive it, and only from the shell origin.',
  '\t\t   Both states report on stdout: a boot-time renderer decision is otherwise',
  '\t\t   unobservable from outside the window. */',
  '\t\t/**\tCaption band height, matching the BrowserWindow constructor. */',
  '\t\tconst CAPTION_HEIGHT = 40;',
  '\t\t/**',
  '\t\t* Options that make the caption band and its glyphs invisible.',
  '\t\t* @returns setTitleBarOverlay options.',
  '\t\t*/',
  '\t\tconst bootChromeHidden = () => {',
  '\t\t\tconst fill = process.env.DSH_DESKTOP_BOOT_CHROME_HIDDEN || "rgba(0, 0, 0, 0)";',
  '\t\t\tconst hidden = { color: fill, symbolColor: fill };',
  '\t\t\tconst height = Number(process.env.DSH_DESKTOP_BOOT_CHROME_HIDDEN_HEIGHT);',
  '\t\t\tif (Number.isInteger(height) && height >= 0) hidden.height = height;',
  '\t\t\treturn hidden;',
  '\t\t};',
  '\t\tipcMain.on(BOOT_CHROME_CHANNEL, (event, visible, who) => {',
  '\t\t\tconst window = mainWindow;',
  '\t\t\tif (window === void 0 || window.isDestroyed()) return;',
  '\t\t\tif (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) return;',
  '\t\t\tif (!event.senderFrame.url.startsWith("dsh-app://app/")) return;',
  '\t\t\tif (process.platform !== "win32") return;',
  '\t\t\tif (typeof visible !== "boolean") return;',
  '\t\t\tbootChromeSuppressed = !visible;',
  '\t\t\tconst apply = () => {',
  '\t\t\t\tif (window.isDestroyed()) return;',
  '\t\t\t\tconst measured = parkedCaptionPalette;',
  '\t\t\t\tconst options = visible ? (measured === void 0 ? {',
  '\t\t\t\t\tcolor: chromeFallbackFill(),',
  '\t\t\t\t\tsymbolColor: nativeTheme.shouldUseDarkColors ? "#f9fafb" : "#0f1115",',
  '\t\t\t\t\theight: CAPTION_HEIGHT',
  '\t\t\t\t} : {',
  '\t\t\t\t\tcolor: measured.color,',
  '\t\t\t\t\tsymbolColor: measured.symbolColor,',
  '\t\t\t\t\theight: CAPTION_HEIGHT',
  '\t\t\t\t}) : bootChromeHidden();',
  '\t\t\t\ttry {',
  '\t\t\t\t\twindow.setTitleBarOverlay(options);',
  '\t\t\t\t\tconsole.log(`[dsh-desktop] boot chrome ${visible ? "restored" : "hidden"} (${typeof who === "string" && who.length > 0 ? who : "unattributed"}) ${JSON.stringify(options)}`);',
  '\t\t\t\t} catch (error) {',
  '\t\t\t\t\tconsole.error("[dsh-desktop] boot chrome failed", error);',
  '\t\t\t\t}',
  '\t\t\t};',
  '\t\t\tif (window.isVisible()) apply(); else window.once("show", apply);',
  '\t\t\tif (visible && (bootSplashWindow === void 0 || bootSplashWindow.isDestroyed())) flushMainShow();',
  '\t\t});',
  '\t\t/* Boot splash: a separate transparent BrowserWindow that shows the boot',
  '\t\t   animation while the main window stays opaque. The main window is not shown',
  '\t\t   until the splash signals handover or the safety timeout fires. */',
  '\t\tipcMain.on(BOOT_SPLASH_CHANNEL, (event, splashHtml) => {',
  '\t\t\tconst window = mainWindow;',
  '\t\t\tif (window === void 0 || window.isDestroyed()) return;',
  '\t\t\tif (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) return;',
  '\t\t\tif (!event.senderFrame.url.startsWith("dsh-app://app/")) return;',
  '\t\t\tif (process.platform !== "win32" || !bootChromeEnabled()) return;',
  '\t\t\tif (typeof splashHtml !== "string" || splashHtml.length === 0) return;',
  '\t\t\tif (bootSplashWindow !== void 0 && !bootSplashWindow.isDestroyed()) return;',
  '\t\t\t// Defer the main window show until the splash hands over.',
  '\t\t\tif (pendingMainShowTimer !== void 0) {',
  '\t\t\t\tclearTimeout(pendingMainShowTimer);',
  '\t\t\t}',
  '\t\t\tpendingMainShowTimer = setTimeout(flushMainShow, 20000);',
  '\t\t\tconst workArea = __require("electron").screen.getPrimaryDisplay().workArea;',
  '\t\t\tconst splash = new BrowserWindow({',
  '\t\t\t\tx: workArea.x,',
  '\t\t\t\ty: workArea.y,',
  '\t\t\t\twidth: workArea.width,',
  '\t\t\t\theight: workArea.height,',
  '\t\t\t\ttransparent: true,',
  '\t\t\t\tframe: false,',
  '\t\t\t\tresizable: false,',
  '\t\t\t\tmovable: false,',
  '\t\t\t\tminimizable: false,',
  '\t\t\t\tmaximizable: false,',
  '\t\t\t\tskipTaskbar: true,',
  '\t\t\t\tshow: false,',
  '\t\t\t\tbackgroundColor: "#00000000",',
  '\t\t\t\twebPreferences: {',
  '\t\t\t\t\tsandbox: true,',
  '\t\t\t\t\tcontextIsolation: true,',
  '\t\t\t\t\tnodeIntegration: false',
  '\t\t\t\t}',
  '\t\t\t});',
  '\t\t\tbootSplashWindow = splash;',
  '\t\t\tconsole.log("[dsh-desktop] boot splash window created");',
  '\t\t\tlet handedOver = false;',
  '\t\t\tconst handover = () => {',
  '\t\t\t\tif (handedOver) return;',
  '\t\t\t\thandedOver = true;',
  '\t\t\t\tconsole.log("[dsh-desktop] boot splash handover");',
  '\t\t\t\t// Keep the blue splash above the native show/maximize animation.',
  '\t\t\t\t// An opaque fallback also covers the newly exposed client area until paint.',
  '\t\t\t\tif (window.isDestroyed()) { splash.close(); return; }',
  '\t\t\t\twindow.setBackgroundColor("#1013a4");',
  "\t\t\t\t// A maximized HWND may still contain the old 1280x820 Chromium surface.",
  "\t\t\t\t// Wait for the product preload to observe and paint the new viewport.",
  "\t\t\t\tconst channel = BOOT_SPLASH_CHANNEL + \":viewport\";",
  "\t\t\t\tconst started = Date.now();",
  "\t\t\t\tlet request = 0, quietTimer;",
  "\t\t\t\tconst closeSplash = () => { if (!splash.isDestroyed()) splash.close(); };",
  "\t\t\t\tconst deadline = setTimeout(closeSplash, 1800);",
  "\t\t\t\tconst ready = () => !window.isDestroyed() && window.isVisible()",
  "\t\t\t\t\t&& (!primaryWindowMaximized() || window.isMaximized());",
  "\t\t\t\tconst measure = () => {",
  "\t\t\t\t\tconst [width, height] = window.getContentSize();",
  "\t\t\t\t\tconst zoom = window.webContents.getZoomFactor();",
  "\t\t\t\t\treturn [width / zoom, height / zoom];",
  "\t\t\t\t};",
  "\t\t\t\tconst settle = () => {",
  "\t\t\t\t\tclearTimeout(quietTimer);",
  "\t\t\t\t\trequest++;",
  "\t\t\t\t\tif (ready()) window.webContents.send(channel, request, ...measure());",
  "\t\t\t\t};",
  "\t\t\t\tconst painted = (reply, id, width, height) => {",
  "\t\t\t\t\tif (id !== request || !ready() || reply.sender !== window.webContents ||",
  "\t\t\t\t\t\treply.senderFrame !== window.webContents.mainFrame ||",
  "\t\t\t\t\t\t!reply.senderFrame.url.startsWith(\"dsh-app://app/\")) return;",
  "\t\t\t\t\tconst [w, h] = measure();",
  "\t\t\t\t\tif (!Number.isFinite(width) || !Number.isFinite(height) ||",
  "\t\t\t\t\t\tMath.abs(w - width) > 2 || Math.abs(h - height) > 2) return;",
  "\t\t\t\t\tclearTimeout(quietTimer);",
  "\t\t\t\t\tquietTimer = setTimeout(() => {",
  "\t\t\t\t\t\tif (id !== request || !ready()) return;",
  "\t\t\t\t\t\tconst [nextW, nextH] = measure();",
  "\t\t\t\t\t\tif (w !== nextW || h !== nextH) settle();",
  "\t\t\t\t\t\telse closeSplash();",
  "\t\t\t\t\t}, Math.max(100, 800 - (Date.now() - started)));",
  "\t\t\t\t};",
  "\t\t\t\tconst events = [\"show\", \"resize\", \"maximize\"];",
  "\t\t\t\tipcMain.on(channel, painted);",
  "\t\t\t\tfor (const name of events) window.on(name, settle);",
  "\t\t\t\tsplash.once(\"closed\", () => {",
  "\t\t\t\t\tclearTimeout(quietTimer);",
  "\t\t\t\t\tclearTimeout(deadline);",
  "\t\t\t\t\tipcMain.removeListener(channel, painted);",
  "\t\t\t\t\tfor (const name of events) window.removeListener(name, settle);",
  "\t\t\t\t\tif (!window.isDestroyed()) window.setBackgroundColor(chromeFallbackFill());",
  "\t\t\t\t});",
  '\t\t\t\tflushMainShow();',
  '\t\t\t\tsettle();',
  '\t\t\t};',
  '\t\t\tsplash.once("ready-to-show", () => {',
  '\t\t\t\tif (splash.isDestroyed()) return;',
  '\t\t\t\tsplash.setBounds(workArea);',
  '\t\t\t\tsplash.show();',
  '\t\t\t\tsplash.setAlwaysOnTop(true, "screen-saver");',
  '\t\t\t});',
  '\t\t\tsplash.on("page-title-updated", (_event, title) => {',
  '\t\t\t\tif (title === "__MAR_SPLASH_HANDOVER__") handover();',
  '\t\t\t});',
  '\t\t\tsplash.on("closed", () => {',
  '\t\t\t\tif (bootSplashWindow === splash) bootSplashWindow = void 0;',
  '\t\t\t\tflushMainShow();',
  '\t\t\t});',
  '\t\t\tsplash.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(splashHtml)}`).catch(() => {',
  '\t\t\t\tif (!splash.isDestroyed()) splash.close();',
  '\t\t\t\tflushMainShow();',
  '\t\t\t});',
  '\t\t});',
].join('\n');

/**
 * The stock handler this entry rewrites, byte for byte.
 *
 * It is a stock block that the boot-chrome work has to *edit* rather than
 * surround, because the shell registers it first and it is the only other writer
 * of `setTitleBarOverlay` in the file. Keeping the whole handler in the anchor
 * (instead of just the two lines that change) means the `already` marker and the
 * anchor cannot disagree about which revision is on disk -- the failure mode that
 * made the old in-place upgrade ladder insert a duplicate copy of MAIN_HANDLER.
 *
 * `\\d` / `\\s` are doubled because this is a JS string literal, not the regex.
 */
const APPEARANCE_ANCHOR = [
  '\t\tipcMain.on(DESKTOP_IPC.windowsAppearance, (event, _language, color, symbolColor) => {',
  '\t\t\tif (mainWindow === void 0 || event.sender !== mainWindow.webContents || event.senderFrame !== mainWindow.webContents.mainFrame) return;',
  '\t\t\tif (!event.senderFrame.url.startsWith(`dsh-app://app/`)) return;',
  '\t\t\tconst validColor = (value) => typeof value === "string" && /^(?:#[\\da-f]{3,8}|rgba?\\([\\d.,%\\s]+\\))$/iu.test(value);',
  '\t\t\tif (validColor(color) && validColor(symbolColor)) mainWindow.setTitleBarOverlay({',
  '\t\t\t\tcolor,',
  '\t\t\t\tsymbolColor',
  '\t\t\t});',
  '\t\t});',
].join('\n');

// 0.4.0-rc.1 sends two colors and uses a single-statement Windows guard.
// Expand that guard so the shared IPC insertion stays within Windows scope.
const appearance04 = (text) => text.replace('(event, _language, color, symbolColor)', '(event, color, symbolColor)');
const APPEARANCE_04 = appearance04(APPEARANCE_ANCHOR)
  .replace(/^\t/gm, '')
  .replace('\tipcMain.on(', '\tif (process.platform === "win32") ipcMain.on(');

/**
 * Fragment replacing APPEARANCE_ANCHOR: the same handler, plus the two pieces of
 * state that let the boot animation win.
 *
 * Declared here rather than in MAIN_HANDLER so both `let`s are textually above
 * their first reader and sit in the same function block as the handler that
 * assigns them. MAIN_HANDLER only reads and assigns them.
 */
const MAIN_CAPTION_STATE = [
  `\t\t/* ${MARKER}. The shell measures the sidebar palette in its own preload`,
  '\t\t   (syncWindowsAppearance) and republishes it over this channel once on',
  '\t\t   DOMContentLoaded and again on every head/body mutation -- which is exactly',
  '\t\t   when a boot animation injects its styles. That palette is opaque by',
  '\t\t   construction (--dsw-specific-sidebar-fill), so without this guard it lands',
  '\t\t   right after the theme asks for an empty caption band and paints the window',
  '\t\t   buttons back on screen. While the band is suppressed the measured pair is',
  '\t\t   parked and replayed by the restore.',
  '',
  '\t\t   2026-11-04 -- why the park is updated on EVERY measurement, not only while',
  '\t\t   suppressed. It used to be parked only under the guard, i.e. it held the',
  '\t\t   pair measured during the boot window and replayed that one forever. Every',
  '\t\t   later chrome(true) therefore repainted the BOOT palette, and any colour',
  '\t\t   the page had measured since (accent switch, light/dark switch) was undone',
  '\t\t   by the next restore -- the caption went back to the boot scheme while the',
  '\t\t   page stayed on the new one. The park is "the latest palette known to be',
  '\t\t   right", not "the palette from the boot"; suppression now only decides',
  '\t\t   whether the measurement is PAINTED, never whether it is REMEMBERED. */',
  '\t\tlet bootChromeSuppressed = false;',
  '\t\tlet parkedCaptionPalette;',
  '',
  '\t\tipcMain.on(DESKTOP_IPC.windowsAppearance, (event, _language, color, symbolColor) => {',
  '\t\t\tif (mainWindow === void 0 || event.sender !== mainWindow.webContents || event.senderFrame !== mainWindow.webContents.mainFrame) return;',
  '\t\t\tif (!event.senderFrame.url.startsWith(`dsh-app://app/`)) return;',
  '\t\t\tconst validColor = (value) => typeof value === "string" && /^(?:#[\\da-f]{3,8}|rgba?\\([\\d.,%\\s]+\\))$/iu.test(value);',
  '\t\t\tif (validColor(color) && validColor(symbolColor)) {',
  '\t\t\t\tconst measured = { color, symbolColor };',
  '\t\t\t\tparkedCaptionPalette = measured;',
  '\t\t\t\tif (bootChromeSuppressed) {',
  '\t\t\t\t\t// Reported because a suppressed repaint is otherwise invisible: the',
  '\t\t\t\t\t// symptom it prevents is "nothing happened", which is the same thing',
  '\t\t\t\t\t// a working guard looks like.',
  '\t\t\t\t\tconsole.log(`[dsh-desktop] measured caption palette parked (boot chrome hidden) ${JSON.stringify(measured)}`);',
  '\t\t\t\t} else mainWindow.setTitleBarOverlay(measured);',
  '\t\t\t}',
  '\t\t});',
].join('\n');

/**
 * 2026-09-26 -- the desktop's first frame.
 *
 * The product window is per-pixel transparent (see MAIN_SUPPORT), but its
 * *document* paints the product palette from its very first frame: the served
 * `index.html` links a stylesheet whose `body` rule is
 * `background: var(--dsw-alias-bg-base, #fff)`, and the frontend bundle builds
 * DSH's own boot plate (`div[data-dsh-boot]`, CSS class `_boot_*`, wordmark plus
 * spinner plus "Loading plugins...") into `#root` about 100 ms in, with
 * `background: var(--dsw-alias-bg-base, var(--dsh-boot-bg, Canvas))`.
 * Upstream neutralises that for macOS only (`html[data-platform=darwin]{background:
 * transparent}`); on Windows the palette lands opaque over the whole window.
 *
 * The theme already silences that plate -- but only through the webserver's
 * `webserver/index-inject` row, and the Desktop does **not** splice that row
 * into the document: `serveWebDocument()` serves the packaged
 * `dsh-web-frontend/dist/index.html` almost verbatim and hands the injection
 * table to the renderer over IPC instead (`dsh-desktop:boot`), so every row --
 * including the theme's -- arrives about a second in, long after the plate is up.
 *
 * Hence this entry: one script and one stylesheet written into the packaged
 * document itself, so the first painted frame is already see-through. The gate is
 * the boot-chrome bridge rather than the URL, because the preload publishes that
 * global only in the frame whose window is transparent (`dsh-app://app`, win32),
 * which makes a deliberately narrow gate also the testable one.
 */
const DIST_INDEX_FILE = 'dsh/node_modules/@deepseek-ai/dsh-web-frontend/dist/index.html';

/** The `<head>` the patcher opens, with the line it anchors on. */
const DIST_INDEX_ANCHOR = '  <head>\n    <meta charset="utf-8" />';

const DIST_INDEX_FIRST_FRAME = [
  `    <script>/* DSH desktop first-frame patch (see shell-patch/patches.cjs).`,
  '2026-11-29 -- the main window is OPAQUE (no transparent:true). This script',
  'hides the native boot plate and asks for the caption band to be hidden, so the',
  "theme's own boot overlay can take over. The transparent boot animation runs",
  `in a separate splash BrowserWindow. ${REVISION_PREFIX}${REV_SLOT} */`,
  '(function () {',
  '  var bridge = window.dshDesktopBootChrome;',
  '  if (!bridge || typeof bridge.chrome !== "function") return;',
  '  var root = document.documentElement;',
  '  if (root === null) return;',
  '  root.setAttribute("data-dsh-desktop", "");',
  '  try { bridge.chrome(false, "first-frame"); } catch (error) {}',
  '  var start = Date.now();',
  '  var release = function () {',
  '    root.removeAttribute("data-dsh-desktop");',
  '    try { bridge.chrome(true, "first-frame"); } catch (error) {}',
  '  };',
  '  var tick = function () {',
  '    if (root.hasAttribute("data-mar-boot")) {',
  '      root.removeAttribute("data-dsh-desktop");',
  '      return;',
  '    }',
  '    var host = document.getElementById("root");',
  '    var mounted = host !== null && host.childElementCount > 0 && host.querySelector("[data-dsh-boot]") === null;',
  '    if (Date.now() - start > 15000 || mounted) {',
  '      release();',
  '      return;',
  '    }',
  '    setTimeout(tick, 100);',
  '  };',
  '  setTimeout(tick, 100);',
  '})();<\/script>',
  '    <style>html[data-dsh-desktop] [data-dsh-boot]{background:#0B0D0B!important}',
  'html[data-dsh-desktop] [data-dsh-boot]:has([data-dsh-boot-spinner]) > *{display:none!important}</style>',
].join('\n');

const PRELOAD_API = [
  `// ${MARKER}. ${REVISION_PREFIX}${REV_SLOT}`,
  'if (location.protocol === `dsh-app:` && location.hostname === "app" && process.platform === "win32") {',
  '\t// Shipped with the desktop patch: lets the product page hide the native',
  '\t// window buttons while the theme boot animation runs. Needs a global of its',
  '\t// own -- see the note in shell-patch/patches.cjs; adding to the shell\'s',
  '\t// `dshDesktopBoot` is impossible from an isolated preload world.',
  '\t// `who` is optional and only names the requester in the shell log.',
  '\tconst bootChrome = (visible, who) => electron.ipcRenderer.send("dsh-desktop:boot-chrome", visible, who);',
  '\t// Launches a transparent splash window to run the boot animation.',
  '\t// The main window stays opaque for proper maximize/restore/snap.',
  '\tconst bootSplash = (html) => electron.ipcRenderer.send("dsh-desktop:boot-splash", html);',
  "\tif (process.isMainFrame) {",
  "\t\tconst channel = \"dsh-desktop:boot-splash:viewport\";",
  "\t\tlet pending;",
  "\t\telectron.ipcRenderer.on(channel, (_event, id, width, height) => {",
  "\t\t\tcancelAnimationFrame(pending);",
  "\t\t\tlet matches = 0;",
  "\t\t\tconst deadline = performance.now() + 1750;",
  "\t\t\tconst check = () => {",
  "\t\t\t\tif (performance.now() > deadline) return;",
  "\t\t\t\tconst canvas = document.querySelector(\"#dshMarBootHost #mb-canvas\");",
  "\t\t\t\tconst bounds = canvas && canvas.getBoundingClientRect();",
  "\t\t\t\tconst fits = bounds && !document.hidden && !document.documentElement.hasAttribute(\"data-mar-boot\")",
  "\t\t\t\t\t&& Math.abs(innerWidth - width) <= 2 && Math.abs(innerHeight - height) <= 2",
  "\t\t\t\t\t&& bounds.width >= innerWidth - 1 && bounds.height >= innerHeight - 1;",
  "\t\t\t\tmatches = fits ? matches + 1 : 0;",
  "\t\t\t\tif (matches >= 3) electron.ipcRenderer.send(channel, id, innerWidth, innerHeight);",
  "\t\t\t\telse pending = requestAnimationFrame(check);",
  "\t\t\t};",
  "\t\t\tpending = requestAnimationFrame(check);",
  "\t\t});",
  "\t}",
  '\ttry {',
  '\t\telectron.contextBridge.exposeInMainWorld("dshDesktopBootChrome", { chrome: bootChrome, splash: bootSplash });',
  '\t} catch (error) {',
  '\t\tconsole.error("Desktop boot chrome bridge failed", error);',
  '\t}',
  '}',
].join('\n');

/**
 * Fragment inserted into main.js: "open the product window maximized".
 *
 * It is its own patch entry rather than part of MAIN_SUPPORT on purpose. An
 * installation that already carries the transparency patch is recognised by
 * `MARKER` and skipped -- MAIN_SUPPORT is never re-inserted (that would duplicate
 * `BOOT_CHROME_CHANNEL`) -- so anything appended to that fragment would never
 * reach an already-patched shell. This one anchors on the *tail of the
 * transparency helper* instead, which exists after MAIN_SUPPORT has landed,
 * whether it landed today or in an earlier run.
 */
const MAXIMIZE_SUPPORT = [
  '',
  `/* ${MARKER}: the product window opens maximized (stock is a 1280x820 window). */`,
  '/**\tSet `DSH_DESKTOP_WINDOW_MAXIMIZED=0` to go back to the stock window size. */',
  'function primaryWindowMaximized() {',
  '\treturn process.env.DSH_DESKTOP_WINDOW_MAXIMIZED !== "0";',
  '}',
  '/**',
  '* Open the primary window maximized.',
  '*',
  '* 2026-11-29 -- the main window is OPAQUE (no transparent:true), so native',
  '* SW_MAXIMIZE works. No setBounds() workaround needed: maximize() issues a',
  '* real maximise, isMaximized() returns ground truth, and Aero Snap / restore',
  '* / half-screen / quarter-screen all behave exactly like stock Electron.',
  '* @param window - the product BrowserWindow, already constructed.',
  '*/',
  'function maximizeWindowAtStartup(window) {',
  '\tif (!primaryWindowMaximized()) return;',
  '\tconst start = () => {',
  '\t\tif (window.isDestroyed() || window.isMaximized()) return;',
  '\t\ttry { window.maximize(); } catch (error) {}',
  '\t};',
  '\tif (window.isVisible()) start(); else window.once("show", start);',
  '}',
  '/**',
  '* Splash window state.',
  '*',
  '* The boot animation runs in a dedicated transparent BrowserWindow that sits',
  '* on top of the main window. The main window stays opaque so native window',
  '* management (maximize/restore, Aero Snap half/quarter-screen) works.',
  '*',
  '* Flow:',
  '*   1. The renderer sends `dsh-desktop:boot-splash` with an HTML payload.',
  '*   2. Main process creates a transparent frameless BrowserWindow, loads the',
  '*      HTML as a data: URL, and shows it on top of the main window.',
  '*   3. Main window stays hidden until the splash signals handover (by setting',
  '*      document.title to __MAR_SPLASH_HANDOVER__) or the safety timeout.',
  '*   4. On handover the main window is shown and the splash is closed.',
  '*/',
  'let bootSplashWindow;',
  'let pendingMainShow;',
  'let pendingMainShowTimer;',
  'function flushMainShow() {',
  '\tif (pendingMainShowTimer !== void 0) {',
  '\t\tclearTimeout(pendingMainShowTimer);',
  '\t\tpendingMainShowTimer = void 0;',
  '\t}',
  '\tif (pendingMainShow === void 0) return;',
  '\tconst fn = pendingMainShow;',
  '\tpendingMainShow = void 0;',
  '\ttry { fn(); } catch (error) {}',
  '}',
].join('\n');

/** Tail of MAIN_SUPPORT: the anchor the maximize fragment is appended to.
 *
 * 2026-11-29 -- transparentWindowOptions() now returns {} unconditionally:
 * the main window is OPAQUE so native maximize / restore / Aero Snap all work.
 * The transparent boot animation runs in a separate splash BrowserWindow.
 */
const TRANSPARENT_HELPER_TAIL = [
  'function transparentWindowOptions() {',
  '\treturn {};',
  '}',
].join('\n');

/*
 * 2026-09-26 -- what the live shell actually reports about "maximized" here:
 *
 *   external ShowWindow(hwnd, SW_MAXIMIZE)   -> IsZoomed TRUE,  rect 3226x1930
 *   Electron window.maximize()               -> IsZoomed FALSE, rect 3200x1904
 *                                               (== workArea), isMaximized() TRUE
 *
 * Frameless + per-pixel alpha: Electron implements `maximize()` as "resize to the
 * work area" and `isMaximized()` as a bounds comparison against it. That is why
 * `setBounds()` and `maximize()` are not two steps towards one goal -- they fight.
 * The retry form lives in MAXIMIZE_SUPPORT above; there is no separate upgrade
 * fragment for it any more (upgrading = revert.cjs + apply.cjs).
 */

/**
 * Each entry: a file, an anchor that must occur exactly once, and the text that
 * replaces it. `already` is tested first so the patcher is idempotent.
 */
/**
 * The entries, written with `REV_SLOT` where the digest goes.
 *
 * Not exported: the digest is computed from this text, and a payload that
 * contained its own digest could not be computed at all.
 */
const RAW_PATCHES = [
  {
    name: 'main: transparent window helper',
    file: 'lib/main.js',
    already: MARKER,
    anchor: 'function createWindow(preload, show = false, primary = false) {',
    replacement: `${MAIN_SUPPORT}function createWindow(preload, show = false, primary = false) {`,
  },
  {
    name: 'main: maximize helper',
    file: 'lib/main.js',
    already: 'function maximizeWindowAtStartup(window) {',
    anchor: TRANSPARENT_HELPER_TAIL,
    replacement: `${TRANSPARENT_HELPER_TAIL}${MAXIMIZE_SUPPORT}`,
  },
  // 2026-12-17 — DSH 0.3.0-rc.3 rewrote the electron import list (it now
  // interleaves `sharedTexture` between session and shell). The old
  // "main: import screen" entry anchored on that exact list and made the whole
  // patch abort while the shell was still stock. The splash code now takes
  // `screen` from the bundle's own `__require` (createRequire(import.meta.url),
  // defined at the top of lib/main.js) so changing the import list again can
  // never silently disable transparency / maximization / caption hiding.
  {
    name: 'main: open maximized',
    file: 'lib/main.js',
    already: 'maximizeWindowAtStartup(window);',
    anchor: '\t\tconst window = createWindow(appPreload, false, true);\n\t\tmainWindow = window;',
    replacement: '\t\tconst window = createWindow(appPreload, false, true);\n\t\tmaximizeWindowAtStartup(window);\n\t\tmainWindow = window;',
  },
  {
    name: 'main: transparent primary window',
    file: 'lib/main.js',
    already: '...transparentWindowOptions()',
    anchor: '\t\t\twebviewTag: primary,\n\t\t\tdevTools: true\n\t\t}',
    replacement: '\t\t\twebviewTag: primary,\n\t\t\tdevTools: true\n\t\t},\n\t\t...transparentWindowOptions()',
  },
  // 2026-12-17 — the two 2026-11-29 no-op entries (anchor === replacement for
  // the old opaque-background edits) have been removed. They contributed
  // nothing to the payload but still demanded that two stock blocks keep
  // their exact text; after the 0.3.0-rc.3 import change proved a single
  // unrelated stock edit can abort the whole patch, keeping dead anchors is
  // not worth the fragility. The revision digest still identifies old shells
  // as stale, and auto.cjs can repair them safely.
  {
    name: 'main: defer workspace show for boot splash',
    file: 'lib/main.js',
    already: 'pendingMainShow = showPrimary;',
    anchor: '\t\tif (activate) window.show();\n\t\telse window.showInactive();',
    replacement: '\t\tconst showPrimary = () => {\n\t\t\tif (!window.isDestroyed()) {\n\t\t\t\tif (activate) window.show();\n\t\t\t\telse window.showInactive();\n\t\t\t}\n\t\t};\n\t\tif (process.platform === "win32" && bootChromeEnabled() && !enteredWorkspace) {\n\t\t\tpendingMainShow = showPrimary;\n\t\t\tif (pendingMainShowTimer === void 0) pendingMainShowTimer = setTimeout(flushMainShow, 6000);\n\t\t} else showPrimary();',
  },
  {
    name: 'main: measured caption palette respects boot chrome',
    file: 'lib/main.js',
    // Edits a stock block instead of inserting next to it, so it must be listed
    // before the entry that owns the neighbouring region -- both anchors touch
    // the same two lines, and applying them the other way round would make the
    // second one miss.
    already: 'let bootChromeSuppressed = false;',
    anchor: APPEARANCE_ANCHOR,
    replacement: MAIN_CAPTION_STATE,
    variant: {
      anchor: APPEARANCE_04,
      replacement: '\tif (process.platform === "win32") {\n' + appearance04(MAIN_CAPTION_STATE) + '\n\t}',
    },
  },
  {
    name: 'main: boot chrome IPC',
    file: 'lib/main.js',
    // Insert-only, like every entry here: `already` names a fragment of the block,
    // and the anchor is the stock tail of `createMainWindow`.
    //
    // `already` deliberately names a line that only the CURRENT payload has. The
    // old "insert the block" marker (`ipcMain.on(BOOT_CHROME_CHANNEL`) is present
    // in every revision, so it cannot tell a current install from a stale one --
    // and since this block now reads variables declared by the entry above, a
    // stale skip would ship a ReferenceError. apply.cjs turns the mismatch into
    // an explicit "run revert.cjs first" instead.
    //
    // 2026-09-27 -- the in-place upgrade ladder that used to live here is GONE.
    // It grew a rung per payload change (bare -> stdout report -> requester name
    // -> ...), and because one rung's anchor did not include the handler's header
    // comment, it left the old comment behind and inserted a second copy. The
    // supported upgrade path is now `revert.cjs` then `apply.cjs` -- one extra
    // command, and it cannot drift, duplicate, or half-apply.
    already: 'bootChromeSuppressed = !visible;',
    anchor: '\t\t});\n\t}\n\tconst hideMainWindow = (window) => {',
    replacement: `\t\t});${MAIN_HANDLER}\n\t}\n\tconst hideMainWindow = (window) => {`,
  },
  {
    name: 'preload: boot chrome bridge',
    file: 'lib/preload-app.cjs',
    already: 'dshDesktopBootChrome',
    anchor: '});\n}\nmarkDocumentPlatform();',
    replacement: `});\n}\n${PRELOAD_API}\nmarkDocumentPlatform();`,
  },
  {
    name: 'dist: transparent first frame (desktop)',
    file: DIST_INDEX_FILE,
    already: 'data-dsh-desktop',
    anchor: DIST_INDEX_ANCHOR,
    replacement: `  <head>\n${DIST_INDEX_FIRST_FRAME}\n    <meta charset="utf-8" />`,
  },
];

/** The files this patch set touches, in the order they first appear. */
const TARGET_FILES = [...new Set(RAW_PATCHES.map((patch) => patch.file))];

/**
 * Short digest of everything this revision writes into one file.
 * @param {string} file - archive-relative path
 * @returns {string} 12 hex characters, or '' for a file no entry targets
 */
function revisionOf(file) {
  const bodies = RAW_PATCHES.filter((patch) => patch.file === file).flatMap((patch) =>
    patch.variant ? [patch.replacement, patch.variant.replacement] : [patch.replacement]);
  if (bodies.length === 0) return '';
  return crypto.createHash('sha256').update(bodies.join('\n')).digest('hex').slice(0, 12);
}

/** file -> revision digest. */
const REVISIONS = new Map(TARGET_FILES.map((file) => [file, revisionOf(file)]));

/** The exact comment a current install carries for this file. */
function revisionComment(file) {
  return `${REVISION_PREFIX}${REVISIONS.get(file) ?? ''}`;
}

/**
 * Resolve `REV_SLOT`, everywhere it appears, to the file's digest.
 * @param {string} text - payload, anchor or marker
 * @param {string} file - file the text belongs to
 * @returns {string} text with the digest substituted
 */
function stamp(text, file) {
  return text.split(REV_SLOT).join(REVISIONS.get(file) ?? '');
}

const PATCHES = RAW_PATCHES.map((patch) => ({
  ...patch,
  ...(patch.variant && { variant: {
    anchor: stamp(patch.variant.anchor, patch.file),
    replacement: stamp(patch.variant.replacement, patch.file),
  } }),
  anchor: stamp(patch.anchor, patch.file),
  replacement: stamp(patch.replacement, patch.file),
  already: stamp(patch.already, patch.file),
}));

/**
 * Is an installed file the revision this patch set writes?
 *
 * Three answers, and the middle one is the whole point:
 *   current    -- the digest comment matches; leave it alone.
 *   stale      -- the file is patched (one of this revision's markers is present)
 *                 but its digest comment is missing or different. The blocks are
 *                 all there and every marker matches, which is precisely why this
 *                 cannot be detected entry by entry.
 *   unpatched  -- nothing this patch set writes is in the file.
 * @param {string} file - archive-relative path
 * @param {string} text - the file's contents
 * @returns {'current'|'stale'|'unpatched'}
 */
function revisionState(file, text) {
  if (text.includes(revisionComment(file))) return 'current';
  // Any marker of any entry targeting this file. Also covers installs written
  // before this digest comment existed, which have no `patch-revision:` at all.
  const fingerprints = RAW_PATCHES.filter((patch) => patch.file === file).map((patch) => patch.already);
  if (fingerprints.some((fingerprint) => text.includes(fingerprint))) return 'stale';
  if (text.includes(REVISION_PREFIX)) return 'stale';
  return 'unpatched';
}

module.exports = {
  MARKER,
  REV_SLOT,
  REVISION_PREFIX,
  TARGET_FILES,
  REVISIONS,
  revisionOf,
  revisionComment,
  revisionState,
  PATCHES,
};
