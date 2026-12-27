// Both windows use this clock. Only the main renderer receives the reveal engine.
(function () {
  'use strict';
  const hostEl = document.getElementById('dshMarBootHost');
  if (!hostEl) return;
  const canvas = hostEl.querySelector('#mb-canvas');
  const c = canvas.getContext('2d');
  if (!c) return;
  // ---- desktop window chrome -----------------------------------------------
  // Root attribute + the `html[data-mar-boot]` rule in boot.css let the
  // stylesheet drop DSH's own backgrounds while the overlay is up, so the window
  // has nothing opaque over its alpha surface.
  var rootEl = document.documentElement;
  var forcedTransparent = false;
  function forceTransparent(on) {
    if (!rootEl) return;
    if (on) {
      if (!forcedTransparent) {
        rootEl.setAttribute('data-mar-boot', '');
        forcedTransparent = true;
      }
      return;
    }
    if (forcedTransparent) {
      rootEl.removeAttribute('data-mar-boot');
      forcedTransparent = false;
    }
  }

  // Resolved once: `false` means "this shell has no boot-chrome bridge" (stock
  // desktop build, browser, or jsdom in tests), so every later call is a no-op.
  // `chromeSent` drops repeats: the start hook is called both by this engine and,
  // as a fallback, by the host, and one IPC per actual state change is enough.
  //
  // Two names are accepted. `dshDesktopBootChrome` is the one the desktop patch
  // actually installs; it exists because `dshDesktopBoot` belongs to the shell
  // and is exposed in the MAIN world, so a preload cannot add a method to it --
  // `globalThis.dshDesktopBoot` is undefined in the preload's own isolated world,
  // and re-exposing the same name throws "Cannot bind an API on top of an
  // existing property". The fallback covers a shell that ever implements it
  // natively.
  //
  // The second argument names the caller. It is optional and exists only so the
  // shell's stdout can tell this call apart from the packaged-document patch,
  // which speaks the same two-state language over the same channel; before it,
  // a cold-start trace showed two identical `boot chrome hidden` lines with no
  // way to attribute either.
  var chrome = null;
  var chromeSent = null;
  function setChrome(visible) {
    if (chrome === null) {
      var bridge = typeof window !== 'undefined' ? window.dshDesktopBootChrome : null;
      var boot = typeof window !== 'undefined' ? window.dshDesktopBoot : null;
      if (bridge && typeof bridge.chrome === 'function') chrome = bridge.chrome;
      else if (boot && typeof boot.chrome === 'function') chrome = boot.chrome;
      else chrome = false;
    }
    if (chrome === false) return;
    if (chromeSent === visible) return;
    try {
      chrome(visible, 'theme');
      chromeSent = visible;
    } catch (e) {
      chrome = false;
    }
  }

  /**
   * The same channel, *without* the `chromeSent` dedupe, and with the one
   * side-effect the shell needs to re-measure.
   *
   * 2026-11-04 — why the dedupe alone is not enough for the RESTORE.
   *
   * The report: on a normal screen the three native window buttons are gone but
   * still clickable in their own area, and toggling 浅色/深色 in the theme
   * settings brings them back. That is the caption band sitting on
   * `color === symbolColor === "rgba(0, 0, 0, 0)"`, i.e. `bootChromeHidden()` —
   * the one state whose two colours are equal by construction, so it is the only
   * state that can render as "invisible but clickable" rather than as a coloured
   * strip. Two independent races can leave it there:
   *
   *   1. The shell queues a paint on `window.once("show", apply)` whenever the
   *      window is not visible yet, and every queued paint reads its own `visible`
   *      argument. A `show` that lands between this restore call and a later
   *      hidden request replays the last *queued* state, not the last *intent*.
   *   2. The shell's own palette measurement (`syncWindowsAppearance` in the
   *      preload) only re-runs on <head> mutations and on the two body
   *      attributes `style` / `data-ds-dark-theme`. Switching 浅色/深色 changes
   *      only body's `class`, which the shell does not watch — so its measured
   *      pair can stay on the previous scheme. The user's manual toggle makes a
   *      <head> mutation happen again and that is why it "fixes" the buttons.
   *
   * So the restore is re-asserted a few times after teardown instead of exactly
   * once, and every re-assert also pokes <head> so the measured pair is re-read.
   * Free on a stock shell (no bridge) and outside the desktop frame.
   */
  function pokeHead() {
    if (typeof document === 'undefined') return;
    var head = document.head || document.documentElement;
    if (!head || !head.appendChild) return;
    try {
      var poke = document.createElement('style');
      poke.setAttribute('data-mar-caption-poke', '1');
      head.appendChild(poke);
      if (poke.parentNode) poke.parentNode.removeChild(poke);
    } catch (e) {}
  }

  function assertChrome(visible, who) {
    if (chrome === null) setChrome(visible); // resolves the bridge (and may send)
    if (chrome === false) return;
    try {
      chrome(visible, who || 'theme');
      chromeSent = visible;
    } catch (e) {
      chrome = false;
      return;
    }
    /* Only the visible half needs the measurement re-run: the hidden half is a
     * pair of constants and re-measuring it can only paint the buttons back. */
    if (visible) pokeHead();
  }

  /* Re-assert the restore at the two moments that lose the race in practice: the
   * end of the overlay fade (so the shell's queued `show` paints land first and
   * this one wins), and 1.2 s later, by which time a late `once("show", apply)`
   * from the shell's own DOMContentLoaded measurement has been flushed. The
   * timers are *not* pushed into `timers`: `stop()` runs a line earlier in
   * __mbIntroStop and would clear them, which is the one thing that must not
   * happen to a restore. Two per boot is the whole budget. */
  var restoreTimers = [];
  function assertRestoreSteps() {
    assertChrome(true, 'theme');
    var delays = [400, 1200];
    for (var d = 0; d < delays.length; d++) {
      restoreTimers.push(
        setTimeout(function () {
          assertChrome(true, 'theme-restore');
        }, delays[d]),
      );
    }
  }

  const map = [
    '           1111111111111111111111111111                 ',
    '         111111011111111111111111111111111              ',
    '          1111111110110111111111111111111111            ',
    '         111111111111100000011111111111111111           ',
    '         11111111111100000000111111111111111111111      ',
    '        111111111111100000000111111111111111111111      ',
    '        11111111111110000000001010111111111111111111    ',
    '       1111111111111100000001111111111111111111111111   ',
    '       11111111111111000000011111111111111111111111111  ',
    '      111111111111111111111111111101111111111111111111  ',
    '      1111100011111111111111111111111111110111111111111 ',
    '      111110000111111111111111111111001111111111111111  ',
    '      111100000111111100011111111111000011111111111     ',
    '      111110000111110111111101111111000011111111111     ',
    '     11111100001111110001111011101110000011111111111    ',
    '     11111100001111100001110111101111000011111111111    ',
    '     11111100001011100000100000000011100111111111 1     ',
    '     111111000000011100000000111000111111111111         ',
    '    111111000000000000001111011100111111111111          ',
    '   11111111000000001111111111011111110011111111         ',
    '   11111110010010111011111111111111110011111111         ',
    '   11111111011011111111111111111111111000111111         ',
    '  111111111111111111111111111111111111110111111         ',
    '  111111111111111111111111111111111111111011111         ',
    '     1111110111111111111111111111111111111001111        ',
    '    1111111111111111111111111111111100001100111         ',
    '    1111111111111111110111111111111000000110011         ',
    '      11111111111111100011111111110000000111011         ',
    '    1111111111111011100111111111110000000111111         ',
    '    1111111111110000000111111011110000001111111         ',
    '      11111111110000000111111111111000001111111         ',
    '      111111111100000001111111111111000111111           ',
    '        1111110000000001111111111111111111              ',
    '        1111111100000011111111111111111111              ',
    '          11111111111111111111111111111111              ',
    '          111111111111111111111111111111                ',
    '            11111111111111111111111111                  ',
    '               11111111111111111111                     ',
  ];
  const assets = {};
  for (const img of hostEl.querySelectorAll('img[data-asset]')) assets[img.dataset.asset] = img;
  const blue = '#1013a4',
    lime = '#c0fe04',
    red = '#ff003c',
    white = '#f6fcff';
  function image(name, x, y, w, h) {
    const img = assets[name];
    if (img.complete && img.naturalWidth) c.drawImage(img, x - w / 2, y - h / 2, w, h);
  }
  function rect(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  // Expand diagonal dot clusters, then invert the screen and close the remaining holes.
  const tiles = {};
  function makeTiles() {
    const phases = [
      [71, 1],
      [74, 3],
      [78, 5],
      [83, 7],
      [86, 8],
      [90, 8],
      [95, 9],
      [101, 10],
      [104, 12],
      [108, 11],
      [114, 12],
      [116, 13],
      [120, 14],
      [125, 15],
    ];
    for (const [frame, density] of phases) {
      const tile = document.createElement('canvas');
      tile.width = tile.height = 28;
      const g = tile.getContext('2d');
      const inverse = density > 8;
      if (inverse) {
        g.fillStyle = blue;
        g.fillRect(0, 0, 28, 28);
        g.globalCompositeOperation = 'destination-out';
      }
      g.fillStyle = blue;
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 8; i++) {
          if ((i + j) % 2) continue;
          const rank = 4 * Math.floor(i / 4) + Math.max(i % 4, 7 - j);
          if (rank >= (inverse ? 16 - density : density)) continue;
          g.beginPath();
          g.arc((inverse ? 7 - i : i) * 3.5 + 1.75, (inverse ? 7 - j : j) * 3.5 + 1.75, 2.05, 0, Math.PI * 2);
          g.fill();
        }
      tiles[frame] = c.createPattern(tile, 'repeat');
    }
  }
  function scaleAt(f, keys) {
    for (let i = 1; i < keys.length; i++) {
      const [a, x] = keys[i - 1],
        [b, y] = keys[i];
      if (f <= b) return x + (y - x) * Math.max(0, (f - a) / (b - a));
    }
    return keys.at(-1)[1];
  }
  function last(f, keys) {
    return keys.findLast(([t]) => f >= t)?.[1] ?? 0;
  }
  const zoom = [
    [71, 0.981],
    [120, 0.982],
    [155, 0.987],
    [210, 1],
    [230, 1.011],
    [240, 1.025],
    [250, 1.046],
    [260, 1.076],
    [270, 1.105],
    [280, 1.16],
    [290, 1.23],
    [295, 1.285],
    [300, 1.36],
    [305, 1.45],
    [308, 1.55],
    [311, 1.64],
    [312, 1.74],
    [314, 1.85],
    [317, 2.02],
    [318, 2.14],
    [319, 2.14],
    [320, 2.65],
    [322, 2.65],
  ];
  function track(f) {
    const s = scaleAt(f, zoom);
    c.translate(960, 540);
    c.scale(s, s);
  }
  // Contiguous runs form the two complementary pixel masks.
  const blocks = [[], []];
  map.forEach((row, j) => {
    for (const m of row.matchAll(/0+|1+/g)) blocks[+m[0][0]].push([m.index * 28, j * 28, m[0].length * 28, 28]);
  });
  function field(f) {
    c.save();
    track(f);
    c.scale(28.36 / 28, 28.36 / 28);
    c.translate(5.6 - 28 * 28, 1.4 - 19 * 28);
    if (f < 71) {
      c.globalAlpha = last(f, [
        [50, 0.72],
        [53, 0.29],
        [54, 0],
        [56, 0.39],
        [60, 0],
        [62, 0.16],
        [65, 1],
        [66, 0.38],
        [68, 1],
      ]);
      c.beginPath();
      for (const r of blocks[0]) c.rect(...r);
      c.clip();
      rect(0, 0, 1568, 1064, '#182356');
      for (let i = 0; i < 1064; i += 4)
        rect(0, i, 1568, 2, 'rgba(0,0,0,' + (0.12 + 0.11 * Math.sin(i * 0.42)) + ')');
    } else {
      c.fillStyle = f < 130 ? tiles[Object.keys(tiles).findLast((t) => t <= f)] : blue;
      // Rasterise the union once. Separate antialiased rows leave partially
      // transparent pixels along their shared edges at fractional zoom.
      c.beginPath();
      for (const r of blocks[1]) c.rect(...r);
      c.fill();
    }
    c.restore();
  }
  function marking(x, y) {
    c.save();
    c.translate(x, y);
    rect(0, 0, 30, 30, lime);
    c.strokeStyle = 'black';
    c.lineWidth = 2.5;
    c.stroke(new Path2D('M6 6L24 24M6 24L24 6'));
    c.fillStyle = lime;
    c.fill(new Path2D('M37 17L61 0V35ZM37 53L61 36V70Z'));
    c.font = 'bold 7px monospace';
    c.fillText('▰ ▀', 10, 38);
    c.fillText('INV', 13, 53);
    c.fillText('CNTRL', 6, 61);
    c.fillRect(0, 69, 2, 2);
    c.fillRect(28, 69, 2, 2);
    c.translate(76, 69);
    c.rotate(-Math.PI / 2);
    c.font = '13px Maratype';
    c.fillText('R-04 //', 0, 0);
    c.restore();
  }
  function details(f) {
    c.save();
    track(f);
    c.translate(-960, -540);
    if (f >= 116) image('pattern', 1269, 163, 155, 93);
    if (f >= 121) {
      c.fillStyle = white;
      c.beginPath();
      for (const [x, y, n] of [
        [801, 284, 3],
        [1167, 605, 5],
      ])
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < n; j++) {
            c.moveTo(x + i * 24.4 + 3.3, y + j * 24.4);
            c.arc(x + i * 24.4, y + j * 24.4, 3.3, 0, 7);
          }
      c.fill();
    }
    if (f >= 126) {
      for (let i = 0; i < 4; i++) rect(1312 + i * 10, 718 - i * 10, 10, 10, red);
      c.fillStyle = red;
      c.font = 'bold 19px monospace';
      c.fillText('8', 514, 343);
      c.fillText('8', 1321, 371);
      c.font = '14px monospace';
      for (const [x, y] of [
        [796, 236],
        [1288, 786],
        [1178, 815],
        [646, 878],
      ])
        c.fillText('⇦⇨', x, y);
    }
    if (f >= 128)
      for (const [x, y, t] of [
        [451, 412, 143],
        [1136, 485, 155],
        [1278, 458, 146],
        [785, 897, 149],
        [1236, 939, 154],
      ]) {
        if (f >= t || (f < 132 && t === 146)) {
          c.globalAlpha = f < t + 6 ? 0.48 : 1;
          image('icon', x, y, 35, 35);
          c.globalAlpha = 1;
        }
      }
    if (f >= 149) {
      c.globalAlpha = last(f, [
        [149, 0.1],
        [153, 1],
        [159, 0.38],
        [168, 0.78],
        [174, 0.48],
        [185, 1],
      ]);
      image('pm1829', 683, 188, 150, 139);
      c.globalAlpha = 1;
    }
    if (f >= 158) {
      marking(613, 317);
      if (f >= 163) {
        c.globalAlpha = f < 172 ? 0.55 : 1;
        marking(529, 824);
        marking(1534, 525);
        c.globalAlpha = 1;
      }
    }
    if (f >= 173) image('label', 869, 881, 64, 115);
    c.restore();
  }
  // Each outline has its own camera depth. Values are half-widths at 480px.
  const outlines = [
    [90, 194, 196, 199, 202, 210, 217, 231, 249, 275, 320, 410, 540, 800],
    [92, 142, 144, 145, 147, 151, 155, 162, 175, 189, 218, 265, 310, 390],
    [95, 112, 113, 114, 115, 118, 120, 124, 132, 140, 155, 190, 210, 246, 295],
    null, // The second innermost outline shares its neighbours' motion.
    [92, 79, 80, 80, 81, 82, 83, 85, 89, 92, 98, 111, 118, 132, 147, 171, 190, 216, 255, 345],
  ];
  const times = [98, 150, 180, 210, 230, 240, 250, 260, 270, 280, 290, 295, 300, 305, 308, 311, 312, 314, 317];
  // Measured widths were rounded at 480px. Collapse equal samples into one
  // knot so quantization does not introduce a pause during the slow push.
  function outlineCurve([start, ...widths], offset = 0, initialRate) {
    const knots = [];
    widths.forEach((width, i) => {
      const prev = knots.at(-1);
      if (prev && prev.width === width) {
        if (knots.length > 1) prev.time = (prev.time + times[offset + i]) / 2;
      } else {
        knots.push({ time: i ? times[offset + i] : start, width });
      }
    });
    // Monotone cubic Hermite interpolation. Both sides of a knot share
    // a tangent, and the harmonic mean prevents overshoot.
    const rates = knots.slice(1).map((k, i) => (k.width - knots[i].width) / (k.time - knots[i].time));
    knots.forEach((k, i) => {
      const a = rates[i - 1], b = rates[i];
      k.rate = i === 0 ? b : b === undefined ? a : (2 * a * b) / (a + b);
    });
    if (initialRate !== undefined) knots[0].rate = initialRate;
    const sample = (time) => {
      if (time < start) return 0;
      const i = knots.findIndex((k) => k.time > time);
      if (i < 0) return 0;
      const a = knots[i - 1], b = knots[i];
      const span = b.time - a.time, t = (time - a.time) / span;
      return a.width + (b.width - a.width) * t * t * (3 - 2 * t)
        + span * t * (1 - t) * ((1 - t) * a.rate - t * b.rate);
    };
    return Object.assign(sample, { knots });
  }
  const curves = outlines.map(row => row && outlineCurve(row));
  // Keep the two gaps in a fixed ratio while all three rings are visible.
  // Independent easing can reverse one gap even when every radius grows.
  const between = (inner, outer) => inner + (outer - inner) * 0.42;
  const exitIndex = times.indexOf(305);
  // Continue at the same speed when the outer neighbour exits at F305.
  const [innerExit, outerExit] = [4, 2].map(i => curves[i].knots.find(k => k.time === 305));
  const exitWidth = between(innerExit.width, outerExit.width);
  const exitRate = between(innerExit.rate, outerExit.rate);
  const exitCurve = outlineCurve([305, exitWidth, 237, 278, 340], exitIndex, exitRate);
  curves[3] = time => {
    if (time < 98) return 0;
    if (time >= 305) return exitCurve(time);
    return between(curves[4](time), curves[2](time));
  };
  let frameLayer, framePath, innerEdges;
  function frames(time) {
    if (time < 90 || window.__mbSplashHost) return;
    if (time >= times.at(-1)) {
      if (frameLayer) frameLayer.remove();
      frameLayer = framePath = innerEdges = null;
      return;
    }
    // Rasterize thin strokes at display resolution instead of resampling
    // a 1920px bitmap. The viewBox uses the same centered fit as the canvas.
    if (!frameLayer) {
      const ns = 'http://www.w3.org/2000/svg';
      frameLayer = document.createElementNS(ns, 'svg');
      frameLayer.setAttribute('viewBox', '-960 -540 1920 1080');
      frameLayer.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
      framePath = document.createElementNS(ns, 'path');
      framePath.style.cssText = 'fill:none;stroke:#48ff3e;stroke-width:3.6;shape-rendering:geometricPrecision';
      frameLayer.appendChild(framePath);
      // Feather just the moving rim of this ring. Separate strokes avoid
      // quantizing the whole compound path as its outer bounds change.
      innerEdges = [[5.6, 0.22], [4.1, 0.6], [2.8, 1]].map(([width, opacity]) => {
        const edge = framePath.cloneNode(false);
        edge.style.strokeWidth = width;
        edge.style.strokeOpacity = opacity;
        frameLayer.appendChild(edge);
        return edge;
      });
      canvas.parentNode.appendChild(frameLayer);
    }
    let path = '';
    let inner = '';
    for (const [index, widthAt] of curves.entries()) {
      const w = widthAt(time) * 4;
      if (!w) continue;
      const h = w * 0.453;
      const d = `M${-w} ${-h}H${w}V${h}H${-w}Z`;
      if (index === 3) inner = d;
      else path += d;
    }
    framePath.setAttribute('d', path);
    for (const edge of innerEdges) {
      if (edge.getAttribute('d') !== inner) edge.setAttribute('d', inner);
    }
  }
  function brand(f) {
    c.save();
    c.globalAlpha = last(f, [
      [0, 1],
      [450, 0.9],
      [452, 0.67],
      [455, 0.39],
      [456, 0.14],
      [458, 0],
    ]);
    c.shadowColor = '#0009';
    c.shadowBlur = 8;
    image('logo', 960, 486, 115, 115);
    c.fillStyle = '#c0fd04';
    c.textAlign = 'center';
    c.font = '44px Maratype';
    c.textBaseline = 'middle';
    c.fillText('deepseek Harness', 960, 561);
    c.font = '16px Maratype';
    c.letterSpacing = '10px';
    c.fillText('Into the Unknown', 965, 600);
    c.restore();
  }

  let raf = 0,
    lastFrame = -1,
    handed = false,
    stopped = false;
  const startTime = performance.now();
  function draw(f) {
    if (f >= 458) {
      if (window.__mbMarathon) window.__mbMarathon.start(startTime);
      else if (window.__mbBootDone) window.__mbBootDone();
      return;
    }
    c.clearRect(0, 0, canvas.width, canvas.height);
    if (f >= 323 || window.__mbSplashHost) {
      rect(
        0,
        0,
        1920,
        1080,
        last(f, [
          [0, blue],
          [450, '#100f83'],
          [455, '#17148b'],
          [456, '#1b17a0'],
        ]),
      );
    }
    // Keep the whale and the HUD undistorted on non-16:9 windows.
    c.save();
    const aspect = window.innerWidth / Math.max(1, window.innerHeight) / (1920 / 1080);
    c.translate(960, 540);
    c.scale(Math.min(1, 1 / aspect), Math.min(1, aspect));
    c.translate(-960, -540);
    if (!window.__mbSplashHost && f >= 50 && f <= 322) {
      field(f);
      details(f);
    }
    brand(f);
    c.restore();
  }
  function advance(timestamp) {
    if (stopped) return;
    const time = Math.max(0, ((timestamp ?? performance.now()) - startTime) * 0.06);
    const f = Math.floor(time);
    if (time < times.at(-1) || frameLayer) frames(time);
    if (f !== lastFrame) {
      draw(f);
      lastFrame = f;
    }
    if (!handed && f >= 323) {
      handed = true;
      forceTransparent(false);
      if (window.__mbSplashOnly) {
        // Present the opaque frame before Windows begins showing the main window.
        document.body.style.setProperty('background', blue, 'important');
        raf = requestAnimationFrame(() => {
          if (!stopped) document.title = '__MAR_SPLASH_HANDOVER__';
        });
        return;
      }
    }
    if (f < 458) raf = requestAnimationFrame(advance);
  }
  window.__mbIntroStart = function () {
    if (!handed) {
      forceTransparent(true);
      setChrome(false);
    }
  };
  window.__mbIntroStop = function () {
    stopped = true;
    if (frameLayer) frameLayer.remove();
    cancelAnimationFrame(raf);
    forceTransparent(false);
    assertRestoreSteps();
    window.__mbIntroStart = null;
    window.__mbIntroStop = null;
  };
  window.__mbIntroStart();
  if (window.__mbSplashHost) {
    // Hidden windows can miss animation frames before their first show.
    rect(0, 0, canvas.width, canvas.height, blue);
  } else makeTiles();
  raf = requestAnimationFrame(advance);
})();
