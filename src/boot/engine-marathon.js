// S sweep and transparent reveal. All coordinates are in a 1920 x 1080 design space.
(function () {
  'use strict';
  const host = document.getElementById('dshMarBootHost');
  if (!host) return;
  const canvas = host.querySelector('#mb-canvas'),
    c = canvas.getContext('2d');
  if (!c) {
    window.__mbMarathonBroken = true;
    return;
  }
  const CFG = {
    ZONES: 3,
    UI_ANCHORS: {
      // 侧栏根元素在指针进入侧栏时会摘掉 _quietBars，打开会话后更是整个换掉
      // （真机取证 .generated/probe-bgwho.cjs：active 相位侧栏根只剩 _root）。
      // 所以兜底一定是 _sidebarCol 本身 —— 两个相位都在，矩形都是整列。
      sidebar: ['[class*="_quietBars"]', '[class*="_railIn"]', '[class*="_sidebarCol"]'],
      // 输入框：这张表保留历史顺序（uV2eYG_* 是旧构建里的卡片与其居中容器），
      //  但**现役构建里 `uV2eYG` 一个字节都没有**（全量搜 app.asar：0 命中），
      //  所以实际命中的一直是 composerStack / composerHero —— 那是**整段条带**：
      //  比卡片左右各宽一圈留白、高出一整块（hero 实测 903x264，卡片只有 780x118），
      //  方框因此铺到卡片之外（"超出了应有的区域"）；打开会话后这条带子一路顶到
      //  中栏左沿（x≈276，正是侧栏右沿），方框于是与左侧栏的十字贴在一起/压进去。
      //  真正的卡片在现役构建里叫 `RlGAzG_card`（ui-conversation），由 composerRect()
      //  按"类名 token 以 `_card` 结尾"在 composer 栈里就地量出来（fileCard /
      //  cardWorkspaceTrigger 这类干扰项因此被排除）；下面这张表只作兜底。
      //  真机数据：hero 卡片 780x118@y471，active 卡片 780x94@y854。
      composer: [
        '[class*="uV2eYG_card"]',
        '[class*="uV2eYG_root"]',
        '[class*="composerStack"]',
        '[class*="composerHero"]',
      ],
    },
  };
  var lastRect = { sidebar: null, composer: null };

  // 元素自己（或任一祖先）被隐藏了吗？DSH 在 hero→active 的过渡里用
  // `visibility:hidden` 停放 composerSeat，那种"藏着但量得到"的元素几何仍然正确，
  // 所以它只是**降级**条件（见 pickRect 的两趟扫描），不是排除条件。
  function hiddenTree(el) {
    var n = el;
    while (n && n.nodeType === 1) {
      var s = window.getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden') return true;
      n = n.parentElement;
    }
    return false;
  }

  function rectOf(el) {
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return null;
    if (r.right < 0 || r.bottom < 0 || r.left > window.innerWidth || r.top > window.innerHeight) return null;
    return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom, hidden: hiddenTree(el) };
  }

  // 按 UI_ANCHORS 的顺序取第一个可用元素。两趟：先只收"真的可见"的，都不行才退回
  // 隐藏但量得到的（启动那一刻 DSH 还在 settling，可见性判定不该让标记整块消失）。
  function pickRect(key) {
    var list = CFG.UI_ANCHORS[key];
    var fallback = null,
      i,
      el,
      r;
    for (i = 0; i < list.length; i++) {
      el = document.querySelector(list[i]);
      if (!el) continue;
      r = rectOf(el);
      if (!r) continue;
      if (!r.hidden) return r;
      if (!fallback) fallback = r;
    }
    return fallback;
  }

  // 在 scope 子树里找"类名 token 以 `_card` 结尾"并且真的量得到的元素。
  // 两趟与 pickRect 同口径：真可见的优先，都没有才退回"藏着但量得到"的
  // （DSH 在 hero -> active 的 settling 相位把 composerSeat 停在 visibility:hidden）。
  function cardIn(scope) {
    if (!scope || !scope.querySelectorAll) return null;
    var els = scope.querySelectorAll('[class*="_card"]');
    var fallback = null;
    for (var i = 0; i < els.length; i++) {
      var cls = els[i].className;
      if (typeof cls !== 'string') continue; // SVG 的 className 是 SVGAnimatedString
      var tok = cls.split(/\s+/),
        hit = false;
      for (var j = 0; j < tok.length; j++) {
        if (/_card$/.test(tok[j])) {
          hit = true;
          break;
        }
      }
      if (!hit) continue;
      var r = rectOf(els[i]);
      if (!r) continue;
      if (!r.hidden) return r;
      if (!fallback) fallback = r;
    }
    return fallback;
  }

  // 输入框矩形：先在 composer 栈里找**真卡片**（现役构建 RlGAzG_card，780 宽），
  // 找不着才退回旧的整段条带锚点（composerStack / composerHero）。
  // 2026-10-10（用户）：重启后输入框在底部时，方框点阵压在左侧栏的十字上；
  // 根因就是条带锚点比卡片宽出一圈，左侧整列方框落到侧栏矩形里。
  function composerRect() {
    var r =
      cardIn(document.querySelector('[class*="composerStack"]')) ||
      cardIn(document.querySelector('[class*="composerHero"]'));
    if (r) return r;
    return pickRect('composer');
  }

  // 选择器全部落空时回退到上一帧量到的矩形
  // （DSH 侧栏在指针进入时会摘掉 _quietBars，那一帧不该整块消失）
  function anchorRect(key) {
    var r = key === 'composer' ? composerRect() : pickRect(key);
    if (r) lastRect[key] = r;
    else r = lastRect[key];
    return r;
  }

  const layer = (w, h) => {
    const a = document.createElement('canvas');
    a.width = w;
    a.height = h;
    return a.getContext('2d');
  };
  function rect(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  // Pre-render glyphs once so seeking and replaying produce the same sequence.
  const grid = layer(1920, 1080),
    flash = layer(1920, 1080);
  const cells = new Uint8Array(16 * 32 * 25);
  function makeGrid() {
    let seed = 1829;
    const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (const g of [grid, flash]) {
      g.fillStyle = g === flash ? '#e2ddff' : '#020116';
      g.fillRect(0, 0, 1920, 1080);
    }
    for (let j = 0; j < 16; j++)
      for (let i = 0; i < 32; i++) {
        const type = rnd(),
          kind = type < 0.56 ? 0 : type < 0.82 ? 1 : 2;
        for (let v = 0; v < 5; v++)
          for (let u = 0; u < 5; u++) {
            let x = i * 60 + 6 + u * 12,
              y = j * 68 + 6.8 + v * 13.6;
            const pop = rnd() < 0.08;
            cells[(j * 5 + v) * 160 + i * 5 + u] = pop ? 2 : kind;
            for (let g of [grid, flash]) {
              const k = cells[(j * 5 + v) * 160 + i * 5 + u];
              g.fillStyle = g.strokeStyle = g === flash ? '#7963db' : k === 1 ? '#2922bc' : '#1c18a6';
              g.beginPath();
              if (k === 1) {
                g.lineWidth = 2;
                g.moveTo(x - 5, y - 5);
                g.lineTo(x + 5, y + 5);
                g.moveTo(x + 5, y - 5);
                g.lineTo(x - 5, y + 5);
                g.stroke();
              } else {
                g.arc(x, y, k === 2 ? 1.75 : 5.55, 0, 7);
                g.fill();
              }
            }
          }
      }
  }
  const panels = [
    // left, right, row, blue, coral, reveal
    [0, 548, 0, 497, 551, 552],
    [548, 1920, 0, 500, 554, 564],
    [912, 1920, 1, 504, 557, 569],
    [738, 912, 1, 509, 558, 572],
    [172, 738, 1, 512, 560, 576],
    [0, 172, 1, 516, 564, 580],
    [0, 364, 2, 521, 569, 583],
    [364, 732, 2, 524, 572, 586],
    [732, 1920, 2, 528, 578, 591],
  ];

  const greenMap = layer(1920, 1080),
    tail = [],
    sprite = layer(32, 32);
  function prepareTail() {
    greenMap.fillStyle = '#050609';
    greenMap.fillRect(0, 0, 1920, 1080);
    const rand = (i, j) => {
      const n = Math.sin(i * 34.13 + j * 71.37) * 18371.42;
      return n - Math.floor(n);
    };
    const pitch = 15.36,
      cols = 125,
      rows = 71;
    // Read geometry only. Never take a screenshot or read conversation text.
    function bounds(key, fallback) {
      const r = anchorRect(key);
      if (!r) return fallback;
      const sx = cols / Math.max(1, window.innerWidth),
        sy = 1080 / pitch / Math.max(1, window.innerHeight);
      return [r.x0 * sx, r.y0 * sy, r.x1 * sx, r.y1 * sy];
    }
    const rail = bounds('sidebar', [0, 0, 22, 70]),
      card = bounds('composer', [39, 34, 107, 44]);
    const [l, t, r, b] = card;
    const green = new Float32Array(cols * rows),
      whitePins = new Float32Array(cols * rows);
    function grow(buffer, i, j, rx, ry) {
      for (let b = Math.max(0, j - ry); b <= Math.min(rows - 1, j + ry); b++)
        for (let a = Math.max(0, i - rx); a <= Math.min(cols - 1, i + rx); a++) {
          const k = b * cols + a,
            u = Math.abs(a - i) / rx,
            v = Math.abs(b - j) / ry;
          buffer[k] = Math.max(buffer[k], 1 - Math.max(u, v) - 0.24 * Math.min(u, v));
        }
    }

    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        if (i >= rail[0] && i < rail[2] && j >= rail[1] && j < rail[3]) {
          if (j % 5 === 2 && i % 3 === 1 && rand(i, j) > 0.32) grow(whitePins, i, j, 5, 3);
          if ((j === 2 || j === Math.round(rail[3] * 0.43)) && i % 4 === 0) grow(green, i, j, 10, 7);
          if (i === Math.floor(rail[0]) + 2 && j % 13 === 0) grow(green, i, j, 5, 7);
        }
        if (i >= l && i <= r && j >= t && j <= b) {
          grow(whitePins, i, j, 4, 4);
          if (rand(i >> 2, j >> 2) > 0.56) grow(green, i, j, 10, 9);
        }
      }
    grow(green, r - 2, b - 1, 11, 7);
    grow(green, l + 2, t, 8, 6);
    if (t < 45) grow(green, (l + r) / 2, t - 6, 13, 5);
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const x = (i + 0.5) * pitch,
          y = (j + 0.5) * pitch,
          k = j * cols + i;
        const n = rand(i, j),
          light = 0.5 + 0.25 * Math.sin(i * 0.31 + j * 0.13) + 0.25 * Math.cos(j * 0.48 - i * 0.17);
        const edge = 0.06 + 0.26 * rand(i >> 2, j >> 2);
        const pins = whitePins[k] > edge && whitePins[k] > 0.89 * green[k];
        const crosses = !pins && green[k] > edge;
        if (crosses) {
          const h = 4.6 + n * 0.9;
          greenMap.fillStyle =
            'rgba(' +
            Math.round(78 + 65 * n) +
            ',255,' +
            Math.round(89 + 96 * light) +
            ',' +
            (0.52 + 0.29 * light + 0.18 * n) +
            ')';
          greenMap.fillRect(x - h, y - 0.79, 2 * h, 1.58);
          greenMap.fillRect(x - 0.79, y - h, 1.58, 2 * h);
        } else if (pins) {
          greenMap.fillStyle = 'rgba(239,241,255,' + (0.7 + n * 0.28) + ')';
          greenMap.beginPath();
          greenMap.arc(x, y, 1.45, 0, 7);
          greenMap.fill();
        } else {
          greenMap.lineWidth = 1.18;
          greenMap.strokeStyle = 'rgba(167,175,193,' + (0.13 + 0.28 * light + 0.12 * n) + ')';
          greenMap.strokeRect(x - 4.65, y - 4.65, 9.3, 9.3);
        }
      }
    // Cross pitch is 21.6 px at 1080p. Each patch contains eight by eight marks.
    sprite.translate(16, 16);
    sprite.fillStyle = '#ff493f';
    sprite.shadowColor = '#ff1927';
    sprite.shadowBlur = 5;
    sprite.fillRect(-7, -0.8, 14, 1.6);
    sprite.fillRect(-0.8, -7, 1.6, 14);
    sprite.shadowBlur = 0;
    sprite.fillStyle = '#ff9980';
    sprite.fillRect(-1.2, -1.2, 2.4, 2.4);
    const noise = (x, y) => {
      const n = Math.sin(x * 78.233 + y * 12.9898) * 43758.5453;
      return n - Math.floor(n);
    };
    const patches = [
      '010011100100',
      '110000100000',
      '100100011000',
      '100001001100',
      '110001011000',
      '010000111000',
      '100000001100',
    ];
    for (let j = 0; j < 50; j++)
      for (let i = 0; i < 89; i++) {
        const x = 5 + i * 21.6,
          y = 9 + j * 21.6,
          tx = i >> 3,
          ty = (j + 5) >> 3;
        const p = panels.find(([l, r, row]) => x >= l && x < r && Math.floor(y / 360) === row);
        if (patches[ty][tx] !== '1') continue;
        tail.push({ x, y, at: p[5], level: 0.64 + 0.32 * noise(i, j) });
      }
  }
  // Stagger the handoff in connected islands, leaving a few blue tiles for one extra beat.
  const revealFrames = Array.from({ length: 512 }, (_, k) => {
    const i = k % 32,
      j = k >> 5;
    const t =
      0.46 * Math.sin(i * 0.72 + j * 0.31) +
      0.34 * Math.cos(j * 1.37 - i * 0.22) +
      0.2 * Math.sin(i * 1.6 + j * 0.89);
    return 538 + Math.round(5 * (1 + t));
  });
  function end(f) {
    if (f < 497) {
      rect(0, 0, 1920, 1080, '#1c19ae');
      return;
    }
    if (f >= 552) c.clearRect(0, 0, 1920, 1080);
    else rect(0, 0, 1920, 1080, '#1c19ae');
    for (const [x, r, row, start, coral, clear] of panels) {
      if (f < start || f >= clear) continue;
      const y = row * 360,
        w = r - x;
      if (f >= coral) {
        rect(x, y, w, 360, '#e9564e');
        continue;
      }
      const flashFrames = [509, 516, 521].includes(start)
        ? 1
        : [512, 524].includes(start)
          ? 3
          : start === 528
            ? 5
            : 0;
      const g = f >= 548 ? greenMap : f - start < flashFrames ? flash : grid;
      c.drawImage(g.canvas, x, y, w, 360, x, y, w, 360);
    }
    if (f >= 538 && f < 548) {
      for (let j = 0; j < 16; j++)
        for (let i = 0; i < 32; i++) {
          const x = i * 60,
            y = Math.round(j * 67.5),
            h = Math.round((j + 1) * 67.5) - y;
          if (f >= revealFrames[j * 32 + i]) c.drawImage(greenMap.canvas, x, y, 60, h, x, y, 60, h);
        }
    }
    if (f < 552) return;
    for (const { x, y, at, level } of tail) {
      if (f < at) continue;
      c.globalAlpha = level;
      c.drawImage(sprite.canvas, Math.round(x) - 16, Math.round(y) - 16);
    }
    c.globalAlpha = 1;
  }

  let raf = 0,
    running = false,
    previous = -1,
    origin = 0,
    prepared = false;
  function tick() {
    if (!running) return;
    const f = Math.floor((performance.now() - origin) * 0.06);
    if (f >= 623) {
      c.clearRect(0, 0, 1920, 1080);
      stop();
      if (window.__mbBootDone) window.__mbBootDone();
      return;
    }
    if (f >= 500 && !prepared) {
      prepareTail();
      prepared = true;
    }
    if (f !== previous) {
      end(f);
      previous = f;
    }
    raf = requestAnimationFrame(tick);
  }
  function start(epoch) {
    if (running) return;
    running = true;
    origin = epoch === undefined ? performance.now() - 458 / 0.06 : epoch;
    tick();
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
    window.__mbMarathon = null;
    window.__mbEngineState = null;
  }
  makeGrid();
  window.__mbMarathon = { start, stop, cfg: CFG };
  window.__mbEngineState = () => ({ cells, TOTAL_REGIONS: panels.length, frame: previous });
})();
