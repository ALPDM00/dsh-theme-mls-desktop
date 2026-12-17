/* src/scene/engine-scene.js — TAU CETI IV 场景背景（WebGL，零依赖）
 *
 * 一个引擎四个场景：星球（planet）与三张城市地图（perimeter / diremarsh /
 * outpost，即官方 /explorer 左上角那三个地点）。地图几何在
 * assets/scene/<name>.msc.gz，由宿主路由 /dsh-mls-scene/<name>.msc 按需发出。
 *
 * 构建时被 scripts/build.cjs 读成字符串，JSON 内联进 client.js 的
 * SCENE_PAYLOAD.engine；客户端在需要时把它当一个 classic <script> 追加进文档
 * （same trick as BOOT_PAYLOAD，见 client.template.js 的 injectScript）。
 *
 * 对外只有 window.__marScene 一个对象：
 *   available()             WebGL 能否用（禁用硬件加速 / 远程桌面 → false）
 *   mount(canvas, opts)     canvas 由客户端创建并挂好，这里只接管它的 GL
 *   unmount()               停 rAF、摘监听、释放 GL 资源
 *   setOption(key, value)   opacity | drag | spin | fps | place | transition
 *   setPlace(name)          切场景：planet | perimeter | diremarsh | outpost
 *   stats()                 调试用 {fps, segments, place, gl}
 *
 * 进入动画（2026-11-29，逐帧对拍官方）：
 *   - 星球：相机沿半径 20.78 的球面扫掠 + 线框 1s 淡入（原有行为，未改）；
 *   - 地图：相机从 [0,3000,0.001] 推进到 [0,400,0.001]（我们 6000 → 800），2.0s，
 *     power2.inOut；同时线框 opacity 0→1，1s。
 *
 * 数据走宿主路由（.msc v1，见 docs/PLAN-SCENE-BACKGROUND.md §6），宿主解压后的
 * 二进制正好是 Int16Array / Uint32Array 的视图 —— 客户端不需要 DecompressionStream。
 *
 * 视觉参数全部来自官方 /explorer（技术分析.md §3.1）：
 *   相机 fov 6°（长焦）、初始机位 (-12,12,12)、星球线 #5200FF、飞船线 #F24723、
 *   group scale = 2（PLANET_RADIUS = 0.5 → 世界半径 1）。
 *   官方那颗 29KB 的 FBX 星球网格在背景里只干一件事：**写深度**，把背面的线和
 *   被星球挡住的飞船藏起来。这里用一个程序生成的球面顶替它（只写深度、不写
 *   颜色），否则线框会前后两层叠在画面里，观感完全不同。
 */
(function (global) {
  'use strict';

  var ROUTE = '/dsh-mls-scene/';           // host 路由前缀，见 index.js
  var WORLD = 2;                           // 官方 <group scale={1 / PLANET_RADIUS}>, PLANET_RADIUS = 0.5

  /* ---- 相机：全部照官方 862914f853440105.js 的数值 ------------------------
   *
   * 官方进入动画（用户实测 + `tR()` 源码对齐）：
   *   - **星球全程在画面里**，一开始只是 opacity 0（看不见），1s 内淡入；
   *   - 相机半径从头到尾不变（20.7846），只插值两个角：
   *       仰角 35.26° → 9.47°、方位角 −45° → 0°，缓动 power1.inOut（二次）；
   *   - 视线目标**一直是原点**（`tR` 里那句 `controls.target → (0,0,0)` 在官方
   *     运行时本来就是 (0,0,0)，是个空动画）。所以画面上是"球面经纬线向左上方
   *     滑过去"，而不是"星球从画面外扫进来"（我第一版按计划书的 dolly-in 描述做错，
   *     第二版又把视线目标拉回原点、等于把星球甩出画面，都改了）。
   *   - 线框淡入是独立时间线：几何就绪后 1s，power2.inOut（官方 `LineSegments fade`）。
   *
   * 自转：OrbitControls autoRotate / autoRotateSpeed 0.5
   *   angle/s = (2π/60) × 0.5 = 0.05236 rad/s（3°/s），方向 rotateLeft → 方位角递减
   *   （= 从观察者看**逆时针**，与用户 2026-11-26 的要求一致）。
   */
  var RADIUS = Math.sqrt(432);             // |(-12,12,12)| = 20.7846，官方全程不变的机位半径
  var YAW_A = -Math.PI / 4;                // 起始方位角 atan2(-12, 12)
  var PITCH_A = Math.asin(12 / RADIUS);    // 起始仰角 35.26°
  var YAW_B = 0;                           // 终点方位角：官方把相机落到 +z 轴上
  var PITCH_B = Math.asin(5 / Math.sqrt(925));   // 终点仰角 9.47°（h × normalize(0,5,30)）
  var INTRO_MS = 1000;                     // 官方 duration: 1
  var FADE_MS = 1000;                      // 官方 LineSegments fade：opacity 0→1，1s
  var SPIN = (Math.PI * 2 / 60) * 0.5;     // autoRotateSpeed 0.5
  var SPIN_SIGN = -1;                      // rotateLeft：方位角递减

  /* ---- 地图：官方三张城市地图的相机与进入动画（2026-11-29，源码 + 逐帧实测）
   *
   * 官方源码（_mirror/_next/static/chunks/7aa719a10d09167c.js）：
   *   PerspectiveCamera{fov:6, near:1, far:1e9, position:[0,3000,0.001]}
   *   OrbitControls{minDistance:100, maxDistance:3000, maxPolarAngle:75°, target:[0,0,0]}
   *   进入动画：gsap.to(camera.position,{x:0,y:400,z:.001,duration:2,ease:"power2.inOut"})
   *             —— 是**相机推进**（3000 → 400，7.5 倍），不是缩放地图；
   *   线框 / 地面 opacity 0→1，duration 1，power2.inOut。
   *
   * 坐标：地图躺在 XZ 平面、+Y 是高度（地形 / 楼体），**北 = −Z，东 = +X**。
   * 相机在正上方，所以 up 向量必须是 (0,0,-1)，否则 lookAt 退化、画面上北朝下。
   * fov 仍是 6°（与星球同一个长焦），在 400 的高度上视野只有 41.9 个单位，
   * 而地图本体 48–121 个单位宽 —— 所以官方截图里地图本来就该溢出画面。
   *
   * 我们的几何统一乘了 WORLD=2（官方 group scale），所以官方 3000/400 在这里是
   * 6000/800；地面网格同理放大一倍。
   */
  var MAP_DIST = 800;                      // 官方 400 × WORLD
  var MAP_START_DIST = 6000;               // 官方 3000 × WORLD
  var MAP_PITCH = Math.PI / 2 - 2.5e-6;    // 正上方；z 的 0.001 偏移由 up 向量接管
  var MAP_UP = [0, 0, -1];                 // 北朝上
  var MAP_INTRO_MS = 2000;
  var MAP_GRID_EXTENT = 4000;              // 官方地面是 10000×10000 × WORLD；只画视口附近
  var MAP_GRID_STEP = 20;                  // 官方 10 × WORLD
  var MAP_GRID_Y = -20;                    // 官方 floor y = -10 × WORLD

  //  底板色（深色 = --mar-bg-void #0B0D0B，浅色 = #FFFFFF）由客户端传进来，
  //  清屏色、深度球的填充、画布 CSS 底色三者必须同一个色 —— 否则 WebGL 的纯黑
  //  会和 DSH 的底盘差一档（用户 2026-11-26："背景的黑色应该要与 deepseekharness
  //  的黑色保持一致，目前的更黑"）。
  var DEFAULT_BG = [0x0B / 255, 0x0D / 255, 0x0B / 255];
  //  线色：深色底盘用官方 PRIMARY / RED；浅色底盘同色相压暗一点，白底上够清楚。
  var INK = {
    dark: { planet: [0x52 / 255, 0x00 / 255, 0xFF / 255], ship: [0xF2 / 255, 0x47 / 255, 0x23 / 255] },
    light: { planet: [0x46 / 255, 0x00 / 255, 0xD8 / 255], ship: [0xCE / 255, 0x33 / 255, 0x14 / 255] }
  };

  /* 每个场景要拉的文件 + 相机预设。
   *   planet = 星球线框 + 贴在球面上的飞船（官方 /explorer）；
   *   三张地图 = 各自一个文件（官方 /explorer/Outpost 等，左上角那三个选项）。
   * 地图的 yaw 决定"北"在屏幕上的朝向（官方 HUD 的罗盘 N 在最上方，yaw = 0）。 */
  var PLACES = {
    planet:    { kind: 'planet', files: ['planet', 'ship'], fov: 6,  dist: RADIUS,      yaw: YAW_A, pitch: PITCH_A, spin: true },
    perimeter: { kind: 'map',    files: ['perimeter'], hot: 'perimeterhz', fov: 6, dist: MAP_DIST, yaw: 0, pitch: MAP_PITCH, spin: false },
    diremarsh: { kind: 'map',    files: ['diremarsh'], hot: 'diremarshhz', fov: 6, dist: MAP_DIST, yaw: 0, pitch: MAP_PITCH, spin: false },
    outpost:   { kind: 'map',    files: ['outpost'],   hot: 'outposthz',   fov: 6, dist: MAP_DIST, yaw: 0, pitch: MAP_PITCH, spin: false }
  };

  var state = {
    canvas: null,
    gl: null,
    loc: null,
    buffers: {},             // name -> { kind, vbo, ibo, count, V, indexType, center, half, segments }
    occluder: null,          // 只写深度的球
    grid: null,              // 地图页的地面网格（GL_LINES）
    place: 'planet',
    cam: { yaw: YAW_A, pitch: PITCH_A, dist: RADIUS, fov: 6, baseDist: RADIUS, target: [0, 0, 0] },
    opts: {
      opacity: 0.85, drag: true, spin: true, fps: 30, still: false,
      bg: DEFAULT_BG.slice(0),   // 底板色（客户端按当前配色传 --mar-bg-void）
      light: false,              // 浅色底盘：线色压暗、深度球填白底
      // 三张图层开关（官方左上角那三个勾选项）：POI 图标 / 子区域文字 / 热区线框
      layers: { poi: true, sub: true, hot: true }
    },
    poiData: null,           // SCENE_PAYLOAD.poi：{ perimeter: {pois, regions}, ... }（官方单位）
    markCanvas: null,        // POI / 子区域文字层（2D canvas，盖在 WebGL 之上）
    markCtx: null,
    alpha: 0,
    fadeStart: 0,            // 几何第一次就绪的时刻；线框淡入从这一刻起算
    started: 0,
    delayMs: 0,              // 本次进场把相机动画推迟多少 ms（过渡视频淡出用）
    nextDelay: 0,            // setOption('introDelay') 写进来，下一次 setPlace 消费
    intro: 0,                // 0..1，进入动画进度
    camSettled: false,       // 进入动画的机位已经落到终点（之后 yaw/pitch 归自转/拖拽）
    raf: 0,
    lastMs: 0,
    drawMs: 0,
    frames: 0,
    fpsAt: 0,
    fpsValue: 0,
    drag: null,
    pan: null,               // 平移拖拽（右键 / 左右键同按）
    buttons: 0,
    mounted: false,
    supported: null,
    pending: {}              // name -> { ok: [fn], fail: [fn] }
  };

  /* ---------------------------------------------------------------- 矩阵 -- */

  function mat4() { return new Float32Array(16); }

  function perspective(out, fovyDeg, aspect, near, far) {
    var f = 1 / Math.tan(fovyDeg * Math.PI / 360);
    var nf = 1 / (near - far);
    out[0] = f / aspect; out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0; out[5] = f; out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0; out[10] = (far + near) * nf; out[11] = -1;
    out[12] = 0; out[13] = 0; out[14] = 2 * far * near * nf; out[15] = 0;
    return out;
  }

  function lookAt(out, eye, center, up) {
    var zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
    var zl = Math.sqrt(zx * zx + zy * zy + zz * zz) || 1;
    zx /= zl; zy /= zl; zz /= zl;
    var xx = up[1] * zz - up[2] * zy;
    var xy = up[2] * zx - up[0] * zz;
    var xz = up[0] * zy - up[1] * zx;
    var xl = Math.sqrt(xx * xx + xy * xy + xz * xz) || 1;
    xx /= xl; xy /= xl; xz /= xl;
    var yx = zy * xz - zz * xy;
    var yy = zz * xx - zx * xz;
    var yz = zx * xy - zy * xx;
    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    out[15] = 1;
    return out;
  }

  function mul(out, a, b) {
    var o = (out === a || out === b) ? mat4() : out;
    for (var c = 0; c < 4; c++) {
      var b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      o[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return o;
  }

  /* ------------------------------------------------------------------ GL -- */

  var VS = [
    'attribute vec3 aPos;',
    'uniform vec3 uCenter;',
    'uniform vec3 uHalf;',
    'uniform mat4 uMVP;',
    'uniform float uPointSize;',
    'void main() {',
    '  vec3 p = uCenter + aPos * uHalf;',
    '  gl_Position = uMVP * vec4(p, 1.0);',
    '  gl_PointSize = uPointSize;',
    '}'
  ].join('\n');

  var FS = [
    'precision mediump float;',
    'uniform vec4 uColor;',
    'void main() {',
    '  gl_FragColor = uColor;',
    '}'
  ].join('\n');

  function createGL(canvas) {
    var attrs = {
      alpha: false, antialias: true, depth: true, stencil: false,
      premultipliedAlpha: false, preserveDrawingBuffer: false,
      powerPreference: 'low-power'
    };
    var gl = null;
    try { gl = canvas.getContext('webgl2', attrs); } catch (e) { gl = null; }
    if (!gl) {
      try {
        gl = canvas.getContext('webgl', attrs) ||
          canvas.getContext('experimental-webgl', attrs);
      } catch (e2) { gl = null; }
    }
    return gl || null;
  }

  function compile(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error('scene shader: ' + log);
    }
    return s;
  }

  function buildProgram(gl) {
    var prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error('scene program: ' + gl.getProgramInfoLog(prog));
    }
    return {
      prog: prog,
      aPos: gl.getAttribLocation(prog, 'aPos'),
      uCenter: gl.getUniformLocation(prog, 'uCenter'),
      uHalf: gl.getUniformLocation(prog, 'uHalf'),
      uMVP: gl.getUniformLocation(prog, 'uMVP'),
      uColor: gl.getUniformLocation(prog, 'uColor'),
      uPointSize: gl.getUniformLocation(prog, 'uPointSize')
    };
  }

  /* --------------------------------------------------------- .msc 解码 -- */

  function parseMsc(buf) {
    var dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x3143534D) throw new Error('bad .msc magic');
    var kind = dv.getUint32(4, true);
    var V = dv.getUint32(8, true);
    var I = dv.getUint32(12, true);
    var bbox = [];
    for (var k = 0; k < 6; k++) bbox.push(dv.getFloat32(16 + k * 4, true));
    var pad = (4 - (V * 6) % 4) % 4;
    var idxOff = 40 + V * 6 + pad;
    if (idxOff + I * 4 !== buf.byteLength) throw new Error('bad .msc size');
    return {
      kind: kind, V: V, I: I,
      pos: new Int16Array(buf, 40, V * 3),
      idx: new Uint32Array(buf, idxOff, I),
      center: [(bbox[0] + bbox[1]) / 2 * WORLD,
               (bbox[2] + bbox[3]) / 2 * WORLD,
               (bbox[4] + bbox[5]) / 2 * WORLD],
      half: [(bbox[1] - bbox[0]) / 2 * WORLD,
             (bbox[3] - bbox[2]) / 2 * WORLD,
             (bbox[5] - bbox[4]) / 2 * WORLD]
    };
  }

  function upload(gl, data) {
    // 飞船 78,680 个索引 > 65535，必须走 uint32 索引 —— 那是 WebGL2 或
    // OES_element_index_uint 才有的能力。老机器（WebGL1 且无该扩展）上宁可少一条
    // 飞船，也不要 drawElements 抛异常把整个循环带停下。
    var shortIndex = data.I <= 65535 && data.V <= 65535;
    if (!shortIndex) {
      var isGL2 = !!(global.WebGL2RenderingContext && gl instanceof global.WebGL2RenderingContext);
      if (!isGL2 && !gl.getExtension('OES_element_index_uint')) {
        throw new Error('uint32 indices unsupported on this GL');
      }
    }
    var vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data.pos, gl.STATIC_DRAW);
    var idx = shortIndex ? new Uint16Array(data.idx) : data.idx;
    var ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    return {
      vbo: vbo, ibo: ibo,
      count: data.I, V: data.V,
      indexType: shortIndex ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT,
      center: data.center, half: data.half,
      segments: data.I / 2
    };
  }

  /* 只写深度的球面：官方那颗 FBX mesh 的替身。
   * 半径比线框小 0.5%（0.995）+ LEQUAL：前半球线不会 z-fight，
   * 后半球线（以及藏进球里的飞船）被挡住 —— 这就是"正面网格"观感的来源。 */
  function buildOccluder(gl, radius) {
    var SEG = 64, RING = 40, i, j;
    var verts = [];
    for (i = 0; i <= RING; i++) {
      var v = i / RING * Math.PI;
      var sy = Math.cos(v), sr = Math.sin(v);
      for (j = 0; j <= SEG; j++) {
        var u = j / SEG * Math.PI * 2;
        verts.push(Math.cos(u) * sr * radius, sy * radius, Math.sin(u) * sr * radius);
      }
    }
    var idx = [];
    for (i = 0; i < RING; i++) {
      for (j = 0; j < SEG; j++) {
        var a = i * (SEG + 1) + j, b = a + SEG + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    var vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    var ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    return { vbo: vbo, ibo: ibo, count: idx.length };
  }

  /* --------------------------------------------------------------- 加载 -- */

  /* 地面网格：官方每张地图页都有一张 10000×10000 的地面（floor_texture，repeat
   * 100×100、emissive #5200FF），截图里那层稀疏的紫色网格就是它。这里用 GL_LINES
   * 画同一套线（间距 10 单位 × WORLD=2），比贴图省事且在任何分辨率下都锐利。 */
  function buildGrid(gl) {
    var verts = [];
    var e = MAP_GRID_EXTENT, s = MAP_GRID_STEP, y = MAP_GRID_Y;
    for (var x = -e; x <= e; x += s) verts.push(x, y, -e, x, y, e);
    for (var z = -e; z <= e; z += s) verts.push(-e, y, z, e, y, z);
    var data = new Float32Array(verts);
    var vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return { vbo: vbo, count: data.length / 3 };
  }

  function loadScene(name, ok, fail) {
    if (state.buffers[name]) {
      if (ok) ok(state.buffers[name]);
      return;
    }
    if (state.pending[name]) {
      if (ok) state.pending[name].ok.push(ok);
      if (fail) state.pending[name].fail.push(fail);
      return;
    }
    var entry = { ok: ok ? [ok] : [], fail: fail ? [fail] : [] };
    state.pending[name] = entry;
    fetch(ROUTE + name + '.msc', { credentials: 'same-origin' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.arrayBuffer();
      })
      .then(function (buf) {
        if (!state.gl) return;                     // 已经 unmount，丢掉这次结果
        var rec = upload(state.gl, parseMsc(buf));
        state.buffers[name] = rec;
        delete state.pending[name];
        for (var i = 0; i < entry.ok.length; i++) { try { entry.ok[i](rec); } catch (e) {} }
      })
      .catch(function (err) {
        delete state.pending[name];
        for (var i = 0; i < entry.fail.length; i++) { try { entry.fail[i](err); } catch (e) {} }
        if (global.console && global.console.warn) global.console.warn('[scene] ' + name, err);
      });
  }

  /* 空闲时把另外几个场景也拉下来并上传。切换时不用等 4 MB 的 fetch，
   * 过渡层一撤就是已经能画的满屏地图 —— 代价是每个场景 8 MB 显存，
   * 四个场景约 32 MB，对这个用途完全可接受。 */
  var prefetchTimer = 0;

  function prefetchOthers() {
    prefetchTimer = 0;
    if (!state.mounted || !state.gl) return;
    var names = [];
    for (var k in PLACES) {
      if (!Object.prototype.hasOwnProperty.call(PLACES, k)) continue;
      if (k === state.place) continue;
      names.push(k);
    }
    for (var i = 0; i < names.length; i++) {
      var p = PLACES[names[i]];
      for (var j = 0; j < p.files.length; j++) loadScene(p.files[j]);
      if (p.hot) loadScene(p.hot);
    }
  }

  /* --------------------------------------------------------------- 相机 -- */

  function eyeOf(cam) {
    var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    var t = cam.target || [0, 0, 0];
    return [t[0] + cam.dist * cp * Math.sin(cam.yaw),
            t[1] + cam.dist * sp,
            t[2] + cam.dist * cp * Math.cos(cam.yaw)];
  }

  function resize() {
    var c = state.canvas, gl = state.gl;
    if (!c || !gl) return;
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round((c.clientWidth || global.innerWidth || 1) * dpr));
    var h = Math.max(1, Math.round((c.clientHeight || global.innerHeight || 1) * dpr));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
      gl.viewport(0, 0, w, h);
    }
    var mc = state.markCanvas;
    if (mc && (mc.width !== w || mc.height !== h)) {
      mc.width = w;
      mc.height = h;
    }
  }

  //  GSAP 的缓动名要照字面翻译：power1 = 二次，power2 = 三次。
  function power1InOut(t) {          // 相机角度（power1.inOut）
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function power2InOut(t) {          // 线框淡入（power2.inOut）
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function power2Out(t) {            // 备用缓动（power2.out）
    return 1 - Math.pow(1 - t, 3);
  }

  // '#0B0D0B' -> [0.043, 0.051, 0.043]，给 clearColor / 深度球用。
  function parseHex(hex) {
    var s = String(hex || '').replace('#', '');
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
    return [parseInt(s.slice(0, 2), 16) / 255,
            parseInt(s.slice(2, 4), 16) / 255,
            parseInt(s.slice(4, 6), 16) / 255];
  }

  function setBg(hex) {
    var rgb = parseHex(hex);
    if (rgb) state.opts.bg = rgb;
  }

  /* ------------------------------------------------------- POI / 子区域层 -- */
  /* 官方把所有 POI 画成躺在地图上的图标（PoiMarker，depthTest:false、renderOrder
   * 999），子区域是躺在地图上的白色小字。这里用一张盖在 WebGL 之上的 2D canvas
   * 复刻：每个点用当前 mvp 投影到屏幕，再画同语义的简化图形。 */

  function rad(c, a) { return 'rgba(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ',' + a + ')'; }

  function drawGlyph(ctx, type, x, y, s) {
    var r = s;
    ctx.lineWidth = Math.max(1, s * 0.18);
    ctx.lineJoin = 'miter';
    if (type === 'lore') {
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r * 0.92, y + r * 0.72);
      ctx.lineTo(x - r * 0.92, y + r * 0.72);
      ctx.closePath();
      ctx.stroke();
    } else if (type === 'landmark') {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1, r * 0.16), 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'exfil') {
      // 官方 exfil.svg 是一个"房子"轮廓
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r * 0.92, y - r * 0.2);
      ctx.lineTo(x + r * 0.92, y + r);
      ctx.lineTo(x - r * 0.92, y + r);
      ctx.lineTo(x - r * 0.92, y - r * 0.2);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - r * 0.3, y + r);
      ctx.lineTo(x - r * 0.3, y + r * 0.2);
      ctx.lineTo(x + r * 0.3, y + r * 0.2);
      ctx.lineTo(x + r * 0.3, y + r);
      ctx.stroke();
    } else if (type === 'uesc') {
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y - r * 0.42);
      ctx.lineTo(x, y + r * 0.18);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y + r * 0.5, Math.max(1, r * 0.14), 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'runner') {
      ctx.beginPath();
      ctx.rect(x - r * 0.75, y - r * 0.75, r * 1.5, r * 1.5);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawMarkers(mvp, w, h) {
    var cv = state.markCanvas, ctx = state.markCtx;
    if (!cv || !ctx) return;
    ctx.clearRect(0, 0, w, h);
    var preset = PLACES[state.place];
    if (!preset || preset.kind !== 'map' || !state.poiData) return;
    var data = state.poiData[state.place];
    if (!data) return;
    // 透明度旋钮也要压住 POI 图标与子区域文字：2D 覆盖层原来只乘入场
    // 淡入系数 state.alpha，滑块拉到很低时它们仍停在 90–95% 可见度
    // （WebGL 线框与热区一直乘的是 state.alpha * state.opts.opacity）。
    var a = state.alpha * state.opts.opacity;
    if (a <= 0.01) return;
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    var toPx = function (p) { return p * Math.max(0.75, dpr); };

    if (state.opts.layers.sub && data.regions) {
      ctx.font = Math.round(13 * dpr) + 'px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,' + (0.9 * a) + ')';
      for (var r = 0; r < data.regions.length; r++) {
        var reg = data.regions[r];
        var rp = projectPoint(mvp, reg.x * WORLD, (reg.y || 0) * WORLD, reg.z * WORLD, w, h);
        if (!rp) continue;
        ctx.fillText(reg.n, rp[0] + 6 * dpr, rp[1]);
      }
    }

    if (state.opts.layers.poi && data.pois) {
      for (var i = 0; i < data.pois.length; i++) {
        var poi = data.pois[i];
        var p = projectPoint(mvp, poi.x * WORLD, (poi.y || 0) * WORLD, poi.z * WORLD, w, h);
        if (!p || p[0] < -20 || p[0] > w + 20 || p[1] < -20 || p[1] > h + 20) continue;
        ctx.strokeStyle = rad(MARKER_INK, 0.95 * a);
        ctx.fillStyle = rad(MARKER_INK, 0.95 * a);
        drawGlyph(ctx, poi.t, p[0], p[1], toPx(6.4));
      }
    }
  }

  var MARKER_INK = [0xC0 / 255, 0xFE / 255, 0x04 / 255];   // ACCENT（官方 POI 色）
  var HOT_INK = [0xF2 / 255, 0x47 / 255, 0x23 / 255];      // RED（官方热区色）

  function projectPoint(mvp, x, y, z, w, h) {
    var cx = mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12];
    var cy = mvp[1] * x + mvp[5] * y + mvp[9] * z + mvp[13];
    var cw = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15];
    if (cw <= 0.0001) return null;
    return [(cx / cw * 0.5 + 0.5) * w, (0.5 - cy / cw * 0.5) * h];
  }

  function draw() {
    var gl = state.gl;
    if (!gl || !state.canvas) return;
    resize();
    var w = state.canvas.width, h = state.canvas.height;
    var cam = state.cam;
    var preset = PLACES[state.place] || PLACES.planet;

    //  官方地图相机 near = 1、far = 1e9（R3F 默认值）；星球是长焦 + 大场景。
    //  far 不真的给 1e9：地面网格铺到 20000，给 12 倍距离就够，深度精度更好。
    var near = preset.kind === 'map' ? 4 : Math.max(0.5, cam.dist * 0.008);
    var far = preset.kind === 'map' ? 12000 : cam.dist * 12;
    var proj = perspective(mat4(), cam.fov, w / h, near, far);
    // 星球：视线目标恒为原点（官方 tR 里那句 controls.target → (0,0,0) 在运行时
    // 是空动画）。地图：官方 target 也是 [0,0,0]，up 换成 −Z 让北朝上。
    var target = cam.target || [0, 0, 0];
    var up = preset.kind === 'map' ? MAP_UP : [0, 1, 0];
    var view = lookAt(mat4(), eyeOf(cam), target, up);
    var mvp = mul(mat4(), proj, view);

    var bg = state.opts.bg || DEFAULT_BG;
    var ink = state.opts.light ? INK.light : INK.dark;

    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearColor(bg[0], bg[1], bg[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    var L = state.loc;
    gl.useProgram(L.prog);
    gl.uniformMatrix4fv(L.uMVP, false, mvp);
    gl.uniform1f(L.uPointSize, 1);
    gl.enableVertexAttribArray(L.aPos);

    /* 1) 深度球（只有星球有）：用**底板色**填满，把背面的线和被挡住的飞船盖掉。
     *    深色底盘上就是原来的"只写深度"（黑盖黑，看不出区别）；浅色底盘必须是
     *    白色填充 —— 只写深度的话背面线框会透在白底上，星球就不是实心的了。
     *    地图没有球体，楼体前后关系交给线框自己的深度测试。 */
    if (state.occluder && preset.kind === 'planet') {
      gl.uniform3f(L.uCenter, 0, 0, 0);
      gl.uniform3f(L.uHalf, 1, 1, 1);
      gl.uniform4f(L.uColor, bg[0], bg[1], bg[2], 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, state.occluder.vbo);
      gl.vertexAttribPointer(L.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, state.occluder.ibo);
      gl.drawElements(gl.TRIANGLES, state.occluder.count, gl.UNSIGNED_SHORT, 0);
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    var a = state.alpha * state.opts.opacity;
    var dpr = Math.min(global.devicePixelRatio || 1, 2);

    /* 地面网格：只在地图页出现，压在地形下面（y = -20），透明度约 1/3。
     * 这是官方截图中那层稀疏紫色格子的复刻。 */
    if (preset.kind === 'map' && state.grid) {
      gl.uniform3f(L.uCenter, 0, 0, 0);
      gl.uniform3f(L.uHalf, 1, 1, 1);
      gl.uniform4f(L.uColor, ink.planet[0], ink.planet[1], ink.planet[2], a * 0.3);
      gl.bindBuffer(gl.ARRAY_BUFFER, state.grid.vbo);
      gl.vertexAttribPointer(L.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.LINES, 0, state.grid.count);
    }

    var names = preset.files;
    for (var i = 0; i < names.length; i++) {
      var rec = state.buffers[names[i]];
      if (!rec || !rec.count) continue;
      var col = names[i] === 'ship' ? ink.ship : ink.planet;
      gl.uniform3f(L.uCenter, rec.center[0], rec.center[1], rec.center[2]);
      gl.uniform3f(L.uHalf, rec.half[0], rec.half[1], rec.half[2]);
      gl.uniform4f(L.uColor, col[0], col[1], col[2], a);
      gl.bindBuffer(gl.ARRAY_BUFFER, rec.vbo);
      gl.vertexAttribPointer(L.aPos, 3, gl.SHORT, true, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, rec.ibo);
      gl.drawElements(gl.LINES, rec.count, rec.indexType, 0);
      /* 顶点点云（官方的 PointsField）：深度测试让背面的点自然消失。
       * 只有星球有；地图上画 70 万个点只会把它糊成一片。 */
      if (names[i] === 'planet') {
        gl.uniform1f(L.uPointSize, Math.max(1, 1.6 * dpr));
        gl.uniform4f(L.uColor, col[0], col[1], col[2], a * 0.35);
        gl.drawArrays(gl.POINTS, 0, rec.V);
        gl.uniform1f(L.uPointSize, 1);
      }
    }

    /* 热区层（官方左上角第三个勾选）：红色线段，盖在地图线框之后画。 */
    if (preset.kind === 'map' && preset.hot && state.opts.layers.hot) {
      var hz = state.buffers[preset.hot];
      if (hz && hz.count) {
        gl.uniform3f(L.uCenter, hz.center[0], hz.center[1], hz.center[2]);
        gl.uniform3f(L.uHalf, hz.half[0], hz.half[1], hz.half[2]);
        gl.uniform4f(L.uColor, HOT_INK[0], HOT_INK[1], HOT_INK[2], a * 0.9);
        gl.bindBuffer(gl.ARRAY_BUFFER, hz.vbo);
        gl.vertexAttribPointer(L.aPos, 3, gl.SHORT, true, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, hz.ibo);
        gl.drawElements(gl.LINES, hz.count, hz.indexType, 0);
      }
    }

    //  POI 图标 + 子区域文字（2D canvas 覆盖层）
    drawMarkers(mvp, w, h);

    state.frames++;
    var now = (global.performance && performance.now()) || Date.now();
    if (!state.fpsAt) state.fpsAt = now;
    else if (now - state.fpsAt >= 1000) {
      state.fpsValue = Math.round(state.frames * 1000 / (now - state.fpsAt));
      state.frames = 0;
      state.fpsAt = now;
    }
  }

  function tick(now) {
    state.raf = 0;
    if (!state.mounted) return;
    if (global.document && global.document.hidden) return;   // visibilitychange 会把它拉回来
    var dt = state.lastMs ? Math.min(0.1, (now - state.lastMs) / 1000) : 0;
    state.lastMs = now;

    // ---- 进入动画 ----------------------------------------------------------
    //  星球：官方 tR() 的等距球面扫掠（视线目标恒在原点），1s；
    //  地图：相机 6000 → 800 的推进，2s，power2.inOut。
    var preset = PLACES[state.place] || PLACES.planet;
    if (state.started) {
      var delay = state.delayMs || 0;
      var elapsed = now - state.started - delay;
      var dur = preset.kind === 'map' ? MAP_INTRO_MS : INTRO_MS;
      state.intro = elapsed <= 0 ? 0 : Math.min(1, elapsed / dur);
      //  进入动画的机位只写到 intro 落地的那一帧为止。0.7.1 把这里写成"每帧
      //  都从 intro 重算 yaw/pitch"：intro 到 1 之后 camE 恒为 1，于是每一帧都
      //  把 yaw 钉回 YAW_B(=0) —— 自转被下一帧抹平，手动拖拽也在松手后的下一
      //  帧弹回原处（用户："星球目前无法转动了"）。camSettled 让它只收尾一次，
      //  之后 yaw/pitch 归自转与拖拽所有；地图的 dolly 同理，落地后不再每帧
      //  把 dist 写回 baseDist。
      if (elapsed > 0 && !state.camSettled && preset.kind === 'planet') {
        var camE = power1InOut(state.intro);
        state.cam.yaw = preset.yaw + (YAW_B - preset.yaw) * camE;
        state.cam.pitch = preset.pitch + (PITCH_B - preset.pitch) * camE;
        if (state.intro >= 1) state.camSettled = true;
      } else if (elapsed > 0 && !state.camSettled && preset.kind === 'map') {
        //  官方地图进入动画：相机 3000 → 400（我们 6000 → 800），2s，power2.inOut。
        var dollyE = power2InOut(state.intro);
        state.cam.dist = MAP_START_DIST + (state.cam.baseDist - MAP_START_DIST) * dollyE;
        if (state.intro >= 1) state.camSettled = true;
      }
      if (state.intro >= 1 && elapsed > 0 && preset.kind === 'planet' && state.opts.spin) {
        state.cam.yaw += SPIN_SIGN * SPIN * dt;
      }
    }

    // ---- 线框不透明度 ------------------------------------------------------
    //  星球：几何就绪后 1s 淡入，power2.inOut（官方 LineSegments fade）；
    //  地图：官方也是 opacity 0→1、1s、power2.inOut。
    if (preset.kind === 'map') {
      state.alpha = (state.opts.still || !state.started) ? (state.started ? 1 : 0)
        : power2InOut(Math.min(1, (now - state.started) / FADE_MS));
    } else if (state.opts.still) {
      state.alpha = 1;
    } else {
      state.alpha = state.fadeStart
        ? power2InOut(Math.min(1, (now - state.fadeStart) / FADE_MS)) : 0;
    }

    if (now - state.drawMs >= 1000 / Math.max(1, state.opts.fps || 30)) {
      state.drawMs = now;
      draw();
    }
    state.raf = requestAnimationFrame(tick);
  }

  function start() {
    state.lastMs = 0;
    // 减少动态效果（opts.still）：只画一帧"已经到位"的静态图，不启动循环。
    // 与点阵场 bgStart() 的既有语义一致 —— 用户仍然看得见星球，只是它不动。
    if (state.opts.still) {
      state.intro = 1;
      state.alpha = 1;
      state.cam.dist = state.cam.baseDist;
      draw();
      return;
    }
    if (state.raf || !state.mounted) return;
    state.drawMs = 0;
    state.raf = requestAnimationFrame(tick);
  }

  function stop() {
    if (state.raf) cancelAnimationFrame(state.raf);
    state.raf = 0;
  }

  /* --------------------------------------------------------------- 拖拽 -- */
  /* 背景层是 pointer-events:none，收不到自己的事件，所以走 document 级监听：
   * 命中任何可交互元素就让路 —— DSH 的 .mar-bg-clear 底板铺满视口，
   * "点到空白处"这个判据永远不成立（计划书 §7.5）。 */
  var INTERACTIVE = 'input,textarea,select,button,a,[contenteditable],[role=button],' +
    '[role=slider],[role=dialog],[data-composer-seat],.mar-set-pane,[class*="_composerSeat"]';

  function hitsInteractive(target) {
    if (!target || !target.closest) return false;
    try { return !!target.closest(INTERACTIVE); } catch (e) { return false; }
  }

  var dragHandler = null;

  function attachDrag() {
    if (dragHandler) return;
    function mapScene() {
      var p = PLACES[state.place] || PLACES.planet;
      return p.kind === 'map';
    }
    function down(e) {
      state.buttons = e.buttons;
      if (!state.opts.drag || hitsInteractive(e.target)) return;
      // 地图：右键单独按、或左右键同按 = 平移（用户 2026-11-29："左右键一起按住
      // 可以进行地图的平移"）；左键单独按 = 视角旋转（原有行为）。
      if (mapScene() && (e.button === 2 || ((e.buttons & 1) && (e.buttons & 2)))) {
        state.pan = { x: e.clientX, y: e.clientY };
        state.drag = null;
        state.lastMs = 0;
        start();
        return;
      }
      if (e.button !== 0) return;
      state.drag = { x: e.clientX, y: e.clientY };
      state.lastMs = 0;
      start();
    }
    function move(e) {
      state.buttons = e.buttons;
      // 左键拖拽途中再按下右键 → 无缝切成平移
      if (state.drag && mapScene() && (e.buttons & 2)) {
        state.pan = { x: e.clientX, y: e.clientY };
        state.drag = null;
      }
      if (state.pan) {
        var pdx = e.clientX - state.pan.x, pdy = e.clientY - state.pan.y;
        state.pan.x = e.clientX;
        state.pan.y = e.clientY;
        panBy(pdx, pdy);
        return;
      }
      if (!state.drag) return;
      var dx = e.clientX - state.drag.x, dy = e.clientY - state.drag.y;
      state.drag.x = e.clientX;
      state.drag.y = e.clientY;
      // 手感照 OrbitControls：rotateSpeed 0.5，2π/视口高 的系数
      var vh = (state.canvas && state.canvas.clientHeight) || global.innerHeight || 1000;
      var k = (Math.PI * 2 * 0.5) / Math.max(1, vh);
      state.cam.yaw -= dx * k;
      //  星球可以翻到南半球（-1.25..1.25）；地图是俯视图，按官方
      //  OrbitControls{maxPolarAngle:75°} 限制在俯角 15°–90°。
      var preset = PLACES[state.place] || PLACES.planet;
      var lo = preset.kind === 'map' ? 0.30 : -1.25;
      var hi = preset.kind === 'map' ? Math.PI / 2 : 1.25;
      state.cam.pitch = Math.max(lo, Math.min(hi, state.cam.pitch + dy * k));
      state.lastMs = 0;
      start();
    }
    function up(e) {
      state.buttons = (e && typeof e.buttons === 'number') ? e.buttons : 0;
      if (state.buttons === 0) {
        state.drag = null;
        state.pan = null;
      } else if (state.pan) {
        // 松开一只键但另一只还按着：把锚点挪到当前位置，避免跳一下
        state.pan = { x: e.clientX, y: e.clientY };
      }
    }
    function ctxMenu(e) {
      if (!mapScene() || !state.opts.drag || hitsInteractive(e.target)) return;
      e.preventDefault();
    }
    global.addEventListener('pointerdown', down, true);
    global.addEventListener('pointermove', move, true);
    global.addEventListener('pointerup', up, true);
    global.addEventListener('pointercancel', up, true);
    global.addEventListener('contextmenu', ctxMenu, true);
    dragHandler = { down: down, move: move, up: up, ctx: ctxMenu };
  }

  /* 平移：把屏幕位移换算成世界位移，沿相机的 right / screen-up 两个轴移动 target。
   * 地图是俯视，这两个轴都落在地面附近；k = 每像素对应的世界长度。 */
  function panBy(dx, dy) {
    var preset = PLACES[state.place] || PLACES.planet;
    if (preset.kind !== 'map' || state.intro < 1) return;
    var cam = state.cam;
    var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    var fx = -cp * Math.sin(cam.yaw), fy = -sp, fz = -cp * Math.cos(cam.yaw);  // forward
    var ux = 0, uy = 0, uz = -1;                                               // up = −Z
    var rx = fy * uz - fz * uy;
    var ry = fz * ux - fx * uz;
    var rz = fx * uy - fy * ux;
    var rl = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;
    var sx = ry * fz - rz * fy;
    var sy = rz * fx - rx * fz;
    var sz = rx * fy - ry * fx;
    var vh = (state.canvas && state.canvas.clientHeight) || global.innerHeight || 1000;
    var k = 2 * cam.dist * Math.tan(cam.fov * Math.PI / 360) / Math.max(1, vh);
    var tx = cam.target[0] + (-rx * dx + sx * dy) * k;
    var tz = cam.target[2] + (-rz * dx + sz * dy) * k;
    // 别让用户把地图拖到完全看不见：限制在 ±600 世界单位内
    cam.target[0] = Math.max(-600, Math.min(600, tx));
    cam.target[2] = Math.max(-600, Math.min(600, tz));
    state.lastMs = 0;
    start();
  }

  function detachDrag() {
    if (!dragHandler) return;
    global.removeEventListener('pointerdown', dragHandler.down, true);
    global.removeEventListener('pointermove', dragHandler.move, true);
    global.removeEventListener('pointerup', dragHandler.up, true);
    global.removeEventListener('pointercancel', dragHandler.up, true);
    global.removeEventListener('contextmenu', dragHandler.ctx, true);
    dragHandler = null;
    state.drag = null;
    state.pan = null;
    state.buttons = 0;
  }

  function onVisibility() {
    if (!state.mounted) return;
    if (global.document && global.document.hidden) stop();
    else start();
  }

  /* ----------------------------------------------------------------- API -- */

  var api = {
    available: function () {
      if (state.supported === null) {
        state.supported = false;
        try {
          var c = global.document.createElement('canvas');
          var gl = createGL(c);
          if (gl) {
            state.supported = true;
            var lose = gl.getExtension('WEBGL_lose_context');
            if (lose) lose.loseContext();
          }
        } catch (e) { state.supported = false; }
      }
      return state.supported;
    },

    mount: function (canvas, opts) {
      if (!canvas || !api.available()) return false;
      if (state.mounted) api.unmount();
      state.canvas = canvas;
      state.gl = createGL(canvas);
      if (!state.gl) return false;
      try {
        state.loc = buildProgram(state.gl);
      } catch (err) {
        if (global.console && global.console.warn) global.console.warn('[scene]', err);
        state.gl = null;
        return false;
      }
      state.occluder = buildOccluder(state.gl, 0.995);
      state.grid = buildGrid(state.gl);
      //  POI / 子区域的 2D 覆盖层：和主 canvas 同尺寸、同位置，紧跟在它后面，
      //  这样它画在 WebGL 之上，但仍然垫在 #root 下面。
      try {
        var mc = global.document.createElement('canvas');
        mc.id = 'mar-scene-markers';
        mc.setAttribute('aria-hidden', 'true');
        mc.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;' +
          'pointer-events:none;z-index:0;';
        var parent = canvas.parentNode;
        if (parent) parent.insertBefore(mc, canvas.nextSibling);
        else global.document.body.appendChild(mc);
        state.markCanvas = mc;
        state.markCtx = mc.getContext('2d');
        mc.width = canvas.width || 1;
        mc.height = canvas.height || 1;
      } catch (e) {
        state.markCanvas = null;
        state.markCtx = null;
      }
      if (opts) {
        if (typeof opts.opacity === 'number') state.opts.opacity = opts.opacity;
        if (typeof opts.drag === 'boolean') state.opts.drag = opts.drag;
        if (typeof opts.spin === 'boolean') state.opts.spin = opts.spin;
        if (typeof opts.fps === 'number') state.opts.fps = opts.fps;
        if (opts.still) state.opts.still = true;
        if (typeof opts.bg === 'string') setBg(opts.bg);
        if (typeof opts.light === 'boolean') state.opts.light = opts.light;
        if (typeof opts.yaw === 'number') state.cam.yaw = opts.yaw;
        if (typeof opts.pitch === 'number') state.cam.pitch = opts.pitch;
        if (typeof opts.dist === 'number') state.cam.baseDist = opts.dist;
        if (opts.layers && typeof opts.layers === 'object') {
          for (var lk in opts.layers) {
            if (Object.prototype.hasOwnProperty.call(opts.layers, lk) &&
                Object.prototype.hasOwnProperty.call(state.opts.layers, lk)) {
              state.opts.layers[lk] = !!opts.layers[lk];
            }
          }
        }
        if (opts.poi) state.poiData = opts.poi;
      }
      state.mounted = true;
      state.lastMs = 0;
      attachDrag();
      global.document.addEventListener('visibilitychange', onVisibility);
      api.setPlace((opts && opts.place && PLACES[opts.place]) ? opts.place : 'planet');
      start();
      //  1.2s 后（首屏进入动画已经播完）再把另外三个场景悄悄拉下来。
      if (prefetchTimer) clearTimeout(prefetchTimer);
      prefetchTimer = setTimeout(prefetchOthers, 1200);
      return true;
    },

    unmount: function () {
      stop();
      if (prefetchTimer) { clearTimeout(prefetchTimer); prefetchTimer = 0; }
      state.mounted = false;
      detachDrag();
      global.document.removeEventListener('visibilitychange', onVisibility);
      var gl = state.gl;
      if (gl) {
        try {
          for (var k in state.buffers) {
            if (Object.prototype.hasOwnProperty.call(state.buffers, k)) {
              gl.deleteBuffer(state.buffers[k].vbo);
              gl.deleteBuffer(state.buffers[k].ibo);
            }
          }
          if (state.occluder) {
            gl.deleteBuffer(state.occluder.vbo);
            gl.deleteBuffer(state.occluder.ibo);
          }
          if (state.grid) gl.deleteBuffer(state.grid.vbo);
          if (state.loc) gl.deleteProgram(state.loc.prog);
        } catch (e) {}
      }
      state.buffers = {};
      state.pending = {};
      state.occluder = null;
      state.grid = null;
      state.loc = null;
      state.gl = null;
      state.canvas = null;
      if (state.markCanvas && state.markCanvas.parentNode) {
        try { state.markCanvas.parentNode.removeChild(state.markCanvas); } catch (e) {}
      }
      state.markCanvas = null;
      state.markCtx = null;
      state.intro = 0;
      state.alpha = 0;
      state.fadeStart = 0;
      state.cam.yaw = YAW_A;
      state.cam.pitch = PITCH_A;
    },

    setOption: function (key, value) {
      if (key === 'place') { api.setPlace(value); return; }
      // 底板色 / 浅色底盘 / 图层开关是"下一帧就要生效"的，直接重画一次。
      if (key === 'bg') { setBg(value); if (state.mounted) draw(); return; }
      if (key === 'light') { state.opts.light = !!value; if (state.mounted) draw(); return; }
      if (key === 'layers' && value && typeof value === 'object') {
        for (var lk in value) {
          if (Object.prototype.hasOwnProperty.call(value, lk) &&
              Object.prototype.hasOwnProperty.call(state.opts.layers, lk)) {
            state.opts.layers[lk] = !!value[lk];
          }
        }
        if (state.mounted) draw();
        return;
      }
      if (key === 'poi') { state.poiData = value; if (state.mounted) draw(); return; }
      if (key === 'introDelay') { state.nextDelay = Math.max(0, Number(value) || 0); return; }
      if (!Object.prototype.hasOwnProperty.call(state.opts, key)) return;
      state.opts[key] = value;
      if (key === 'drag' && !value) { state.drag = null; state.pan = null; }
      state.lastMs = 0;
      if (state.mounted) start();
    },

    setPlace: function (name) {
      var preset = PLACES[name];
      if (!preset) return;
      state.place = name;
      state.cam.fov = preset.fov;
      state.cam.dist = preset.kind === 'map' ? MAP_START_DIST : (preset.dist || RADIUS);
      state.cam.baseDist = preset.dist || RADIUS;
      state.cam.target = [0, 0, 0];
      //  进入动画的起点 = **几何就绪**那一刻（地图 4 MB，从 setPlace 起算会让
      //  2s 的推进全部播在加载期间）。所以这里只清零，等 onOk 再起算。
      state.delayMs = state.opts.still ? 0 : (state.nextDelay || 0);
      state.nextDelay = 0;
      state.started = 0;
      state.intro = 0;
      state.camSettled = false;
      state.alpha = 0;
      state.fadeStart = 0;
      state.lastMs = 0;
      //  每次进场都从预设机位重来：星球是官方 (-12,12,12) 看向原点；地图是
      //  正上方 [0,3000,0.001]（我们 [0,6000,0]）看向原点，up = −Z。
      state.cam.yaw = preset.yaw;
      state.cam.pitch = preset.pitch;
      var files = preset.files.slice();
      var onOk = function (rec) {
        //  第一块几何到位 → 起算进入动画。同一场景的第二块（星球的 ship）
        //  不会把计时重置。
        if (!state.started) {
          state.started = (global.performance && performance.now()) || Date.now();
          state.fadeStart = state.started;
          state.intro = 0;
        }
        if (state.opts.still) {
          state.intro = 1;
          state.alpha = 1;
          state.cam.dist = state.cam.baseDist;
          draw();
        }
      };
      for (var i = 0; i < files.length; i++) loadScene(files[i], onOk);
      if (preset.hot) loadScene(preset.hot);
      if (state.mounted) start();
    },

    stats: function () {
      var segs = 0;
      var preset = PLACES[state.place];
      if (preset) {
        for (var i = 0; i < preset.files.length; i++) {
          var rec = state.buffers[preset.files[i]];
          if (rec) segs += rec.segments;
        }
      }
      return {
        fps: state.fpsValue,
        segments: segs,
        place: state.place,
        loaded: Object.keys(state.buffers),
        mounted: state.mounted,
        gl: state.gl ? ((global.WebGL2RenderingContext && state.gl instanceof global.WebGL2RenderingContext) ? 'webgl2' : 'webgl') : null
      };
    },

    /* 只读：调参 / 截图对拍用。想知道"这一帧是不是进入动画的某一拍"就看 intro。 */
    debug: function () {
      return {
        mounted: state.mounted,
        place: state.place,
        intro: state.intro,
        delayMs: state.delayMs,
        alpha: state.alpha,
        fadeStart: state.fadeStart,
        yaw: state.cam.yaw,
        pitch: state.cam.pitch,
        dist: state.cam.dist,
        baseDist: state.cam.baseDist,
        target: state.cam.target,
        bg: state.opts.bg,
        light: state.opts.light,
        layers: state.opts.layers,
        poi: !!state.poiData,
        loaded: Object.keys(state.buffers)
      };
    }
  };

  global.__marScene = api;
})(window);
