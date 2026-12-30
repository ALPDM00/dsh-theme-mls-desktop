# Changelog

所有显著改动都列在这。版本号遵循 [SemVer](https://semver.org/)：
主版本号 = 不兼容的 API/视觉变更；
次版本号 = 向后兼容的新功能；
修订号 = 向后兼容的 bug 修复。

## [0.8.0] - 2026-12-30

- 新增「额度耗尽动画」。在主题设置中可切换「神经突破」和「额度耗尽」、手动预览或关闭自动触发。默认开启「额度耗尽」。
- 仅在会话新增的回合结束事件报告 `QUOTA` 或 `ACCOUNT_QUOTA` 时自动播放。加载历史、普通限流和重试不会触发，同一轮也不会播放任务完成动画。
- 警告图标出现时背景渐黑，结尾红条持续反色。点击画面或按 Esc 即可渐显返回。开启系统「减少动态效果」时显示静态提示。
- 修复设置页打开时热重载插件可能导致设置面板和会话监听初始化失败的问题。

## [0.7.8] - 2026-12-28

- 重做启动动画，保留绿色鲸鱼标志，加入蓝色像素反转、五层绿框和定位标记。蓝块边缘对齐像素，消除拼接细缝。由内向外第二层绿框随相邻两层同步推进，避免前后回摆。
- 第 323 帧切入纯蓝画面。主窗口最大化时，启动层等主界面铺满窗口再退出，避免任务栏图标出现时右侧和底部短暂露黑。
- 按侧栏和输入卡片的位置生成绿十字、空心方格和白点。界面分块显现，局部红十字保留到第 623 帧同时消失。启用场景背景时，背景动画在界面完全露出约 3 秒后开始。
- 适配 DSH Desktop 0.4.0-rc.1 的 Windows 标题栏颜色回调，修复升级后壳补丁找不到匹配片段的问题。保留旧版回调兼容、消息来源检查和备份校验。

## [0.7.7] - 2026-12-28

- 适配 DSH Desktop 0.4.0-rc.1 的 Windows 标题栏颜色回调，修复启动动画壳补丁找不到匹配片段的问题。保留旧版回调、消息来源检查和备份校验。
- 重做启动动画。保留绿色鲸鱼，加入蓝色像素反转、五层绿框和定位标记。镜头居中推进，在第 323 帧切入纯蓝。
- 根据侧栏与输入卡片的位置绘制绿十字、空心方格和白点。界面分块显现，局部红十字在第 623 帧同时消失。启用场景背景时，在界面完全露出约 3 秒后进场。

## [0.7.6] - 2026-12-17

### 修复

- **POI 图标与子区域文字现在跟随「背景动画 → 透明度」滑块**（`src/scene/engine-scene.js`）：
  2D 覆盖层的透明度原来只乘了入场淡入系数 `state.alpha`，没有乘 `state.opts.opacity`，
  所以滑块拉到很低时 POI / 子区域仍停在 90–95% 的可见度（同一帧里 WebGL 线框与热区
  早已一起变淡）。现在 `drawMarkers()` 与线框、热区使用同一组
  `state.alpha * state.opts.opacity`，三个图层一起跟随透明度。
- `check.cjs` 增加对应断言，防止 2D 覆盖层再次漏乘透明度。

## [0.7.5] - 2026-12-17

**DSH 0.3.0-rc.3 又换了壳：electron import 列表多出 `sharedTexture`，旧补丁的
`main: import screen` 锚点直接 0 命中，透明启动 / 启动最大化 / 隐藏右上角按钮
全部失效。此次同时把壳补丁改得更耐换壳，并在设置页末尾加了「重新安装 / 修复启动动画」。**

### 修复

- **适配 DSH 0.3.0-rc.3 的壳**（`shell-patch/patches.cjs`）：不再改主进程的
  electron import 列表；启动闪屏用的 `screen` 改从 bundle 自带的 `__require`
  （`createRequire(import.meta.url)`）取，删除 `main: import screen` 条目。
  同时删掉两条已经不起作用的 no-op 锚点 —— 它们只会在原版壳改动时让整包补丁
  失败。`lib/main.js` 的 revision 现为 `aed0210781f4`。实测：在 0.3.0-rc.3 上
  `auto.cjs` 能把它从 `unpatched` 打到 `current`；旧修订也能安全自动 repair。
- **设置 › 主题设置 › 最末尾新增「重新安装 / 修复启动动画」**：显示壳补丁状态
  （已安装 / 未安装 / 待修复 / 无法识别）和一句说明；点按钮走宿主
  `POST /dsh-mls-shell/repair`，在后台子进程里运行 `auto.cjs`（旧修订仅在
  pristine 判据通过时先安全回滚再重打），完成后提示从托盘完全退出并重新打开。
  宿主侧新增 `shell-patch/service.cjs`、`shell-patch/repair-run.cjs`；路由带
  同源 / 回环栅栏，且只有插件确实跑在桌面安装内时才可用。`DSH_THEME_AUTO_PATCH=0`
  只关自动钩子，不关这个用户显式触发的按钮。

## [0.7.4] - 2026-12-03

**补 0.7.3 的漏口：运行时钩子遇到 STALE 仍然不调用 auto.cjs，pnpm 又跳过 postinstall，
旧壳就永远修不上。**

### 修复

- **运行时壳补丁钩子只处理 `unpatched`，不处理 `STALE` / `MIXED`**（`index.js`）：
  `scheduleShellPatch()` 原来在 `!needsPatch(state)` 时直接打印「run --repair」并返回，
  而 `auto.cjs` 的安全自动修复只在 `postinstall` 或手动运行时才会被调用。pnpm 10+
  默认拒跑依赖的 `postinstall`（`ERR_PNPM_IGNORED_BUILDS`），两条叠在一起：从旧版
  升上来的机器既不会在安装时重打、也不会在启动钩子里重打，Win10 的透明主窗口就一直
  留着。现在钩子把 `STALE` / `MIXED` 也交给 `auto.cjs`，由它先做 pristine 证明再决定
  修不修；不安全的归档仍然只提示。
- **安装文档补 `ERR_PNPM_IGNORED_BUILDS` 的说明**：主题照常加载；下次启动钩子会补；
  想安装当下就打上，在 profile 里跑 `pnpm approve-builds` 或手动 `node shell-patch/auto.cjs`。

## [0.7.3] - 2026-12-02

**修 0.7.1 带出来的两处回归：星球不转了；从 0.5.x/0.6.x 升级后壳补丁停在旧修订
（Win10 贴不了屏）。**

### 修复

- **星球无法转动 / 拖拽松手就弹回（0.7.1 回归）**：`src/scene/engine-scene.js`
  的 `tick()` 在 0.7.1 加地图时，把"进入动画的机位"从 0.7.0 的
  `if (intro < 1) { 写 yaw/pitch } else if (spin) { 累加 }` 改成了每帧都从
  `intro` 重算。`intro` 到 1 后 `camE` 恒为 1，于是每一帧都把 `yaw` 写回
  `YAW_B`（0）：自转被下一帧抹平，手动拖拽也在松手后的下一帧弹回原处。现在
  用 `camSettled` 让进入动画的机位只在落地那一帧前写入，落地后 `yaw/pitch`
  归自转与拖拽所有；地图的 dolly 同理，落地后不再每帧把 `dist` 写回
  `baseDist`。
  验证：`.generated/verify-scene-spin.cjs`（真 WebGL + 真 `.msc` 几何）——
  0.7.2 的 bundle 自转 15s 只有 Δy=-0.0004、拖拽后弹回 0.3927；修复后自转
  持续累积，拖拽停在 -0.41 并继续自转。
- **Win10 贴屏：升级插件后桌面壳停在旧修订**（`shell-patch/`）：`--repair`
  一直是 opt-in，npm 升级只换插件、不会重打 `app.asar`；从 0.5.x/0.6.x 升上来
  的机器主窗口仍是 `transparent:true`，而 Windows 10 的透明窗口拿不到 Aero
  Snap（半屏 / 1/4 屏 / Win+方向键）。现在 `auto.cjs` 在 `STALE` / `MIXED`
  时会先证明再修：把当前 `app.asar` 与 pristine 备份逐文件比较（大小 +
  SHA-256，`shell-patch/lib/pristine-match.cjs`），只有**除本插件三个补丁文件
  外完全一致**才自动 `--repair`（等价于只替换我们自己的旧块，不会丢掉第三方
  改动）；任何别的差异（别的插件、DSH 整包升级过的壳）都拒绝并给出原来的
  提示。`--no-auto-repair` / `DSH_THEME_AUTO_REPAIR=0` 可关掉自动修复。
  注意：修复落地后仍要**从托盘完全退出并重新打开桌面端**，Electron 在进程启动
  时就把 `app.asar` 读进内存了。

## [0.7.2] - 2026-12-02

**修 #8：背景动画开启时，滚到输入框下方的对话文字会压在输入卡与 token 计量行上。**

### 修复

- **转录文字与 token 计量行重叠（issue #8）**：DSH 的 `.composerSeat` 自带一条
  「0 → 36px，从透明渐到 `--dsw-alias-bg-base`」的溶解带，座位是
  `position:sticky; bottom:0`，转录从它下面滚过时靠这条带把字淡掉。主题为了让
  WebGL 背景一路露到底部，把座位和页面底板一起打上 `.mar-bg-clear`
  （`background-image:none!important`），这条带也被删掉 —— 最后几行文字就直接
  透在输入卡和 `185 tok/s · 缓存命中 97% · 8%` 那一行上（原生主题不会）。
  现在只给座位恢复这条带，颜色改取主题自己的 `--mar-bg-void`（主黑 `#0B0D0B` /
  主白 `#FFFFFF`），36px 的止点与 DSH 原生一致；座位上方和带内的 36px 仍透出
  场景，只有座位占住的那一条恢复成实底 —— 与原生主题、也与本主题关闭背景动画
  时的样子一致。规则用 `[data-phase="active"]` 限定，只作用于贴底停靠的
  composer：欢迎页那个居中、静态的同一个座位不会因此多出一块底板。
  验证：`.generated/verify-issue8.cjs`（active 深色 / active 主白 / hero 三组，
  修复前 dock 行的红色转录 canary 有 4396px 透出，修复后 0px；座位仍保留
  `.mar-bg-clear` 标记、卡片仍不透明，#3 的结论不回退）。

## [0.7.1] - 2026-11-29

**三张城市地图进背景层 + 官方同款的进入动画 / 切换过渡页 + 10 分钟自动轮播。**

### 新增

- **PERIMETER / DIRE MARSH / OUTPOST 三张地图**（2026-11-29 用户："一共有 3 个
  PERIMETER（外围区域）、DIRE MARSH（恐怖沼泽）、OUTPOST（前哨）"）：把官方
  `/explorer` 左上角那三个选项集成进「背景动画」的场景选择，和原来的天仓五星球并列。
  几何由 `tools/build-scene.cjs` 从官方 `.chunks` 转码（丢 <0.02 单位的碎段 → int16
  量化 → gzip），落盘 `assets/scene/{perimeter,diremarsh,outpost}.msc.gz`，合计
  **12.5 MB**（gzip 后；加三份热区后整包场景资产 **14.5 MB**），仍由宿主路由
  `/dsh-mls-scene/*.msc` 按需发出，不进 `client.js`。
- **地图进入动画（与官方逐参数一致）**：相机 `fov 6 / position [0,3000,0.001] /
  target [0,0,0]`、up = −Z（北朝上），进入时 **2s 从 3000 推进到 400**
  （`power2.inOut`），线框 `opacity 0→1` 1s（`power2.inOut`）。我们的几何统一乘
  `WORLD = 2`（星球那边官方 group scale），所以引擎里是 6000 → 800。
- **地面网格**：官方每张地图页都铺一层 10000×10000、emissive `#5200FF` 的地面，
  截图里那圈稀疏紫色格子就是它。这里用 `GL_LINES` 按 10 单位（×2）间距程序生成，
  只画视口附近（±4000），压在 `y = -20`。
- **切换过渡页（官方素材本体）**（用户 2026-11-29 给了官方过渡页文件
  `官方网页/过渡页.html`）：那段 1920×1080 / 2s / 无音轨的 webm 已从中抽出，
  存成 `assets/scene/wipe.msc.gz`（1.47 MB），走**既有的** `/dsh-mls-scene/*.msc`
  路由取回、客户端包成 `Blob(video/webm)` 播放 —— 不需要宿主支持新文件类型，
  老宿主也能用。播放节奏照官方：`opacity` 510ms 淡入 / 1010ms 保持 / 460ms 淡出
  （合计 1980ms，`mix-blend-mode:screen` 让视频黑底变透明、只留紫色图案）。
  **淡出开始那一拍切场景**（新地图在视频下面淡入，不会出现旧图突然跳成小图的
  硬切），相机的 2s 推进用新的 `introDelay` 推迟到淡出结束（460ms）才起算 ——
  视频完全消失的同一刻放大开始，用户 2026-11-29 的"播放完成后，就可以播放地图的
  镜头放大动画了"成立。
  视频取不到时退回 CSS 块阵（同一段 1.9s 时间线，仍然是放完再切）。主动切换与
  自动轮播都播。
- **POI / 子区域 / 热区三个图层**（2026-11-29 用户："原版中是有 3 个功能选项的，
  我们集成在主题设置里""地图上会有许多的绿色或其他颜色的符号，这里缺失了"）——
  就是官方 `/explorer` 左上角那三个勾选项：
  · **POI**：从 `pages/explorer_config.json` 抽出三张地图的 exfils / landmarks /
    lore_points / uesc_troops / runner_spawn_points（合计 167 个点），用 2D canvas
    投影后画成 lime `#C0FE04` 的同语义图形（房子 / 圆环 / 三角 / 菱形 / 方块）；
  · **子区域**：regions 的名字（AIRFIELD、PINWHEEL BASE…）画成地图上的白色小字；
  · **热区**：官方 `hotzones.chunks` 转码成 `*hz.msc.gz`，用 RED `#F24723` 线段画。
  三个开关默认全开，跟场景一起存进 `mar.scene.v1`（`poi` / `sub` / `hot`）。
  POI 坐标很小（8.7 KB），随 `SCENE_PAYLOAD.poi` 内联，不额外发请求。
- **会动的图标（已按用户要求取消）**：2026-11-29 一度把跑者 / UESC 做成沿官方
  `runner_paths` / `uesc_troop_paths` 曲线移动的图标；同日用户明确要求"先取消跑者
  和 UESC 部队，地图上目前只需要显示不会动的图标即可"，所以运行期不再加载
  `assets/scene/PATHS.json`，也不再有移动图标或呼吸动画 —— POI / 子区域 / 热区
  全部是静态的。路径数据与 `tools/build-paths.cjs` 保留，以后要恢复时把 paths
  重新塞回 `SCENE_PAYLOAD` 即可。
- **地图平移**（2026-11-29 用户："左右键一起按住可以进行地图的平移，单击左键实现
  视角的调整"）：左键单独按仍然是旋转（原有行为）；**左右键同按**或**右键单独按**
  平移，拖拽方向跟手（`panBy()` 把屏幕位移换算成世界位移，沿相机 right / screen-up
  移动 target），平移范围限制在 ±600 世界单位；地图页同时屏蔽了右键菜单。
- **自动轮播**（用户："需要一个自动轮播的选项，目前设置为每十分钟一次"）：默认
  **600s**，按 天仓五 → 外围区域 → 恐怖沼泽 → 前哨 循环，到点播过渡页再切。
  候选 关 / 5 / 10 / 30 分钟（`SCENE_AUTO_STEPS`）；页面隐藏时暂停、回来重新计时；
  手动切换 / 开关变化都会重置计时器，避免刚切完又被自动切走。
- **场景预取**：挂载后 1.2s 起把另外三个场景的几何也拉下来并上传。切换时不用等
  4 MB 的 fetch，过渡层一撤就是能画的地图；代价是四个场景约 32 MB 显存。

### 调整

- 「背景动画」设置组：场景一格扩成四个（天仓五 / 外围区域 / 恐怖沼泽 / 前哨），
  新增「兴趣点 POI」「子区域」「热区」三个图层开关、「自动轮播」四格与「切换过渡」
  开关；状态小字改为显示**当前场景 + 轮播间隔**。存储键仍是 `mar.scene.v1`，
  新增 `auto` / `transition` / `poi` / `sub` / `hot` 字段（旧存盘不受影响，
  缺字段时取默认 600 / true / 全开）。
- 地图拖拽范围按官方 `OrbitControls{minPolarAngle:0, maxPolarAngle:75°}` 限制为
  俯角 15°–90°，不再允许把镜头翻到地图下面；星球仍可翻到南半球。

### 修复

- **切背景完全无效、也看不到过渡页**（2026-11-29 用户："现在无法切换背景，只有关闭
  背景动画，再选择需要的背景，再打开才能切换；目前还是没看到过渡页的效果"）：根因是
  过渡播放函数里误用了 Node 的 `global.performance` —— 浏览器客户端作用域没有
  `global`，抛 `ReferenceError: global is not defined`，把整个场景按钮的点击回调
  打断在切换之前。已改成 `typeof performance !== 'undefined'`，并且把**切换**与
  **过渡动画**彻底解耦：先起覆盖层，铺满（视频 510ms / 块阵 300ms）后用
  `setTimeout` 切场景；覆盖层起不来就立刻切。任何动画异常都不再能挡住切换。

### 未做 / 已知边界

- 过渡页用的是官方那段 webm 本身（从用户给的 `过渡页.html` 里抽出），不是重画的；
  CSS 块阵只作为视频加载失败时的兜底。
- 官方地图页没有自转、也没有轮播；轮播是本主题自己的行为。跑者 / UESC 只做了
  沿路线移动，没有做原站的战斗、撤离与 eliminate 模拟。
- 地图按官方固定机位出画（地图本体 48–121 单位、fov 6° 下视野只有 41.9 单位），
  所以画面边缘溢出是**预期**的，和官方截图一致。

## [0.7.0] - 2026-11-27

**一个版本收口：星球背景（TAU CETI IV）替换原来的 ASCII 点阵场、「背景动画」设置组、
运行动画两个人形 / 点阵开关，以及发布前修掉的三处回归。**

### 新增

- **星球背景（TAU CETI IV）**：把官方 `/explorer` 的线框星球搬进背景层 —— 紫经纬线
  `#5200FF` + 红飞船 `#F24723`，fov 6° 长焦、1s 等距扫掠进入（与官方 `tR()` 逐参数一致）、
  1s 线框淡入、3°/s 逆时针自转、空白处可拖拽。几何是官方 `.chunks` 转码的自带资产
  （`assets/scene/`，0.4MB），由宿主路由 `/dsh-mls-scene/*.msc` 按需发出；渲染器是自写的
  WebGL（`src/scene/engine-scene.js`）。**深浅两套底盘都支持**，底板色跟配色走。
  设置页对应一组「背景动画」：启用 / 场景 / 透明度 / 允许拖拽 / 一行状态小字。
- **运行动画里的「点阵动画」保留为独立开关**：输入卡右侧那团 21×21 点阵有机体
  （`engine-dot.js` + `think-anim1.js`、`DOT_PAYLOAD`、`mar.dot.v1`）。发布前它被
  固定在**窗口右下角**（`position:fixed`，离右下各 20px，边长
  `clamp(64,120, min(vw,vh)×10%)`，`z-index:2147482000`：界面之上、启动揭幕之下），
  与输入卡 / 右侧边栏 / 任何面板无关，窗口多窄、边栏开不开都看得见。

### 调整

- **设置页**：「星球背景 · TAU CETI IV」组名改为 **「背景动画」**；**删掉「自动自转」开关**
  （自转常开，只有系统「减少动态效果」会停它，旧存盘里的 `spin:false` 忽略）；
  「运行动画」组两个开关按用户要求排成 **「人形动画」**（原「启用」）+ **「点阵动画」**。
- **每轮 Token 结算改用 DSH 自带的用量口径**：缓存命中 / 未缓存输入 / 缓存读取 / 缓存写入 /
  输出 + 本次费用（含峰谷计价），样式不变。
- 适配 DSH **0.2.3-alpha.2**：回合进行中那行改读 `[data-chat-running]:not([data-holding])`
  （旧 `_turnStatus` 判据在 0.2.3 上恒为 false，任务完成动画的 DOM 兜底因此失效）；
  `package.json` 去掉两个已不存在的 `dsh.client.inject` 包名。

### 修复（发布前）

- **星球背景整块消失**：删 ASCII 点阵时 `var bgCanvas = null, bgCtx = null, bgMounted = false;`
  整行被删，`bgMount()` 首句 `if (bgMounted) return` 抛 `ReferenceError`，函数在创建
  canvas 之前就退出 —— 场景层从来没挂过。声明补回 `bgObserver` 旁边。
- **启动动画还没播完，客户端就露出来**：上一步让 `apply()` 抛错，DSH 会重跑客户端插件；
  重跑的 `apply()` 开头无条件清 `html[data-mar-boot]`，揭幕遮罩标记被提前摘掉。
  现在清标记前先看 `#dshMarBootHost` 在不在（与 `bootFlagDrop()` 同一条判据）。
- **点阵动画「设置里开了、界面上没有」**：旧实现贴在输入卡右侧空白里，要求空白 ≥120px；
  1186px 宽的窗口里两侧各只剩 ~93px（右侧边栏展开只剩 16px），于是永远被收起。
  现在改成窗口右下角的固定层（见上），彻底不再依赖 composer 几何。

### 删除

- **原来的背景点阵（ASCII 点阵场）**：画布与绘制链路、点阵密度 / 透明度 / 呼吸速度、
  `#mar-ascii-bg`、`BG_PALETTE` 一并删除，页面后面只剩星球这一层背景。
- 清掉 v0.7.0 模板合并留下的重复代码块（`bootIsPageLoad` / `bootAlreadyPlayed` /
  `markBootPlayed` 与 `BOOT_ONCE_KEY` 上方逐字重复的第二份）。

### 测试 / 文档

- `test/dispose.test.cjs` 的断言从已删除的 `#mar-ascii-bg` 改为 `#mar-scene-bg`；
  `check.cjs` 的背景层断言改成"点阵必须都在、必须是窗口右下角固定层、不许有 composer 几何"。
- `docs/SETTINGS.md` / `docs/RUNNING.md` / `README.md` 同步改名、加回与位置变更。

## [0.6.15] - 2026-11-18

### 调整

- **发送 / 停止按钮**：换成像素图标 —— 发送是上箭头（30px）；停止生成是红底 + 黑色骷髅
  （35px）。发送中转圈与重试三角保持原样。
- **外观**：浅色 / 深色改成太阳 / 月亮两个图标按钮，选中亮起（主题色底 + 深墨图形），
  未选中灰掉；「跟随系统」仍是文字按钮。
- **开关**：八处开关改为方形按钮 —— 开 = 主题色底 + 深色对勾，关 = 按钮自身 2px 边框；
  控件语义、键盘操作与 `change` 事件不变。
- **运行动画**：左右两个小人换成新的位图（左空心 86×158、右实心 48×88），
  高度仍是 46px（窄窗 38px），宽度按原图比例。
- **主题色**：六个阵营色块的中心图案换成新的像素图形；默认色「马拉松 LOGO」不变。

### 资源

- 新增 `assets/icons`、`assets/swatches`、`assets/run` 三组 PNG 蒙版，
  由构建脚本内联进 `client.js`，运行时不发网络请求。

## [0.6.14] - 2026-11-16

**适配 DSH Desktop 0.2.2-rc.3：修复升级后"启动窗口只缺透明"，并把任务完成动画拆成两段。
本版 `shell-patch` 的 `lib/main.js` revision 变了，装好后先跑一次
`node shell-patch/revert.cjs` + `node shell-patch/auto.cjs`，再重启桌面端。**

### 新增

- **任务完成动画拆成两段开关**（用户 2026-11-16："不需要前半段的红扫 + 点阵，只想要后续的
  绿带 + 小点"）：设置页的单一「启用」改为「红扫 + 点阵」与「绿带 + 小点」两个独立开关，
  默认都开。
  - 都开 = 原来的整段四拍；
  - 只开前半段 = 红扫 + 矩阵照播，淡成纯黑后自动收场（`CFG.AUTO_END`）；
  - 只开后半段 = 跳过 ①②③ 与逐块显示：小点 0.5s 内直接在界面上渐显，再出绿带；
  - 都关 = 整段不播；旧存储 `{on:false}` 按两段全关读入，`on` 仍随两段状态写回。
  - 引擎入口 `start({ text, sweep, finish })`；预览在只开半段时照常播那一段。
- 回归：`test/plugin.test.cjs` 覆盖两段开关的读写与旧键迁移；`test/done-engine.test.cjs`
  新增"只播后半段 / 只播前半段 + 自动收场"三组。

### 调整

- 设置 ›「主题设置」›「运行动画」组里的开关标签由「启用」改为「人形运行动画」
  （用户 2026-11-16）。
- 启动动画的绿色鲸鱼 logo 去掉石灰绿光晕（`drop-shadow(0 0 26px rgba(192,254,4,.38))`），
  但**保留**原来那层 4px 黑色柔影（`drop-shadow(0 0 4px rgba(0,0,0,.55))`）作为唯一暗边：
  光晕从 v0.1.0 就在，只是窗口透明恢复后落到真实壁纸上才显眼；用户 2026-11-16 确认只删光晕、暗边加回。

### 修复

- **rc.3 重启后"只缺透明"**（用户 2026-11-16 二次反馈）：DSH 0.2.2-rc.3 在 Windows 上新增了两处
  `window.setBackgroundColor(chromeFallbackFill())` —— 一处挂在 `nativeTheme` 更新里，一处在
  `enterWorkspace()` 的 `window.show()` 之前。`transparent: true` 只在建窗时给出 alpha 面，
  这两处不透明底色会立刻把它盖住，于是启动板不再透视，而最大化和隐藏原生按钮都还正常
  （正好是"只缺透明"）。补丁把这两处改成
  `bootChromeEnabled() ? "#00000000" : chromeFallbackFill()`：补丁启用时保持 alpha，
  `DSH_DESKTOP_BOOT_CHROME=0` 关闭整套功能时仍回到原版的不透明底色。
  新增 2 条锚点，`patch-revision` 变更 → 需 `revert.cjs` + `apply.cjs` 后重启。

### 兼容

- 桌面端 `0.2.2-rc.3`（2026-11-16 升级）复测：壳补丁 11 条锚点全部命中，`doctor.cjs` 报
  `state current`。若升级安装发生在应用已启动之后，当前窗口仍是原版壳 —— 需再来一次
  **托盘退出 → 重新打开**（窗口不透明 / 不最大化 / 右上角三按钮重现即此原因）。

## [0.6.13] - 2026-11-10

**修「每轮 TOKEN 结算」自己打开关闭、反复重复（用户 2026-11-10 报，且"只要点过就会出现"）。
本版不改视觉；装好后**重载一次窗口**（Ctrl+R）即可，旧实例无法被新代码救回来。**

### 修复

- **结算纸条被两个实例拉锯**：DSH 的 client HMR 会重跑 `apply()`，但上一次的 dispose 不保证
  跑到（v0.6.11 的点阵/条带已踩过同一坑）。旧实例的 2s 计费轮询还活着，手里是**它自己**那份
  `billingOpen` 表；用户点开的纸条记在新实例的表里，于是旧实例每次 tick 按空表把
  `mlsb-open` 删掉、新实例下一次 tick 又加回来 —— 那张纸条每秒「关→开」一次。
  没点过的纸条两边都是收起态，所以只有点过的那张会现（与用户描述逐字对上）。
  - `billingTick()` / `billingFetch()` / `billingApply()` 入口先 `staleInstance()` 自检，
    旧实例调 `billingRetire()` **停表、丢状态、不碰 DOM**；
  - `retireStale()`（点阵/条带那条退场路径）一并退掉计费轮询，退场延迟从 2s 降到 400ms；
  - 纸条带 `data-mlsb-instance` 实例令牌：`billingTick()` 认领到上一实例建的纸条就重建，
    确保它的 click 监听、展开状态和 DOM 都归**当前实例**（否则点开仍会被旧表关回去）。
- 现场证据（真机 CDP 探针）：修前 mtime-only 触发一次 HMR，`/dsh-mls-billing/state`
  从 5 次/10s 变成 10 次/10s（两个 2s 轮询，间隔 588/1407/595/1401…），点开的纸条 0.8s 后
  收起并循环；修后同样步骤仍是 5 次/10s，点开的纸条 10s 内不动。
- 回归：`test/billing-ui.test.cjs` 新增「第二个实例接管（HMR 半拆除）」一组 —— 同一页面
  再 apply 一次后，纸条必须被当前实例重建、点开后跨多轮巡扫仍保持展开。

## [0.6.12] - 2026-11-10

**壳补丁"写坏了却报成功"的防线（议题 #6 的加固部分）。本版不改视觉、不改壳补丁 payload
（`patch-revision` 不变），装好后重启桌面端即可，不需要 `--repair`。**

### 新增

- `shell-patch/doctor.cjs`（`npm run patch:doctor`）：**只读**体检。报告找到的安装与
  `.bak`、三个目标文件的字节数 / SHA-256 / 修订状态 / 文档结构问题、与 pristine `.bak`
  的第一处差异字节（带两侧上下文），以及归档里 `index.html` 的字节数。`--json` 供机器读；
  返回码 0 = 未发现损坏（stock 也算），1 = 有问题。

### 修复 / 加固

- `apply.cjs`：**提交后回读** —— 安装目录里的 `app.asar` 再按归档头部把三个文件读一遍，
  校验修订摘要与每个片段；失败自动从 `.bak` 还原并以非 0 退出。这一步覆盖 Windows 上
  rename 被拒后走"原地重写"的路径（那条路不经 rename，只有回读能保证）。
- `apply.cjs`：`index.html` 增加**文档结构校验**（`documentProblems()`）——`<head>` /
  `<body>` / `</html>` 在场、`<script>`↔`</script>` 与 `<style>`↔`</style>` 数量相等、
  无 `U+FFFD` / NUL、首帧脚本仍在 `<head>`。提交前读回暂存归档时同样执行，坏文档不会落地。
- `apply.cjs`：`archiveMatchesDirectory()` 改为**双向**比对 —— 打包器丢条目以前查不出来
  （单向遍历只会少检查几个），现在报 `not in the archive: <路径>`。
- `apply.cjs`：补丁文本替换改用**函数式 replacer**，`$&` / `$'` / `` $` `` / `$$` / `$1`
  不再被当成替换模式（当前 9 条 payload 不含这些序列，属预防性修复）。
- `lib/asar.cjs`：`writeSync` 改为**循环写满**（`writeAll()`）。短写会让后面所有 payload
  整体错位、且在写入时静默 —— 现在直接失败。
- `auto.cjs`：`apply` / `revert` 抛出的异常被捕获，**原因写进 `auto-apply.log`**
  （`FAILED <目录> (state …, via …): <原因>`）并打印一行摘要。此前这条日志只在 apply
  正常返回却没成功时才有，锚点变化这类直接抛异常的情况完全静默（hook 用 `stdio: 'ignore'`）。
- 测试：`shell-patch/tests.cjs` 10 → 20 项（文档结构、`$` 模式、双向比对、条目 census、
  差异定位）。
- 文档：`docs/SHELL-PATCH.md` 新增"两次回读 + 文档结构校验 + doctor"一节。

### 未包含

- issue #7（npm 上仍 404）不在本次范围内：需要先完成 registry 的首次发布。

## [0.6.11] - 2026-11-06

**发布准备：本版起发布到 npm registry，更新检查改读 npm；发布后从 registry 安装的用户
可以在 DSH 插件管理器里一键更新。**

### 新增

- npm 发布配置：`publishConfig`（`registry.npmjs.org` + `public`）、
  `prepublishOnly`（发布前自动 `node scripts/build.cjs`，保证 `client.js` 与 `src/` 同步）、
  `files` 精确白名单（约 410 KB tarball，**不含** `src/`、`scripts/`、测试脚本、
  以及本机的 `shell-patch/.target.json` 与日志）。
- `docs/PUBLISHING.md`：首次发布、每次发版顺序（先改版本 → 构建 → 回归 → commit/tag →
  publish）、常见 npm 报错、以及「用户怎么一键更新」。
- `.github/workflows/publish.yml`：推 `v*` tag 时自动 `npm publish`（需仓库 Secret
  `NPM_TOKEN`；先校验 tag 与 `package.json` 版本一致）。
- README / `docs/INSTALL.md` 增加 npm 安装路径：插件管理器按包名安装会自己写
  `dsh.profile.bundles` 并启用；之后 `listVersions` / `updateBundle` 提供可更新提示与
  一键更新（失败回滚）。INSTALL 章节顺延重排，npm 成为第一节。

### 调整

- 客户端更新检查（`mar-has-update` 小圆点 + 「可更新」横幅）改为**优先读**
  `https://registry.npmjs.org/dsh-theme-mls-desktop/latest`，失败再退 GitHub API
  contents → raw → gh-proxy。npm 是插件管理器判断更新的同一来源，发布后即时可见，
  不受 raw 的 CDN 缓存影响。
- README「更新提示」与 `docs/SETTINGS.md` 的对应表述同步。
- 回归：`verify-run.cjs` **103 项全绿**（含 npm 版本 v0.6.11 的可更新横幅）；
  `check.cjs` 与文档相对链接检查全过。

### 修复

- **审批 / 提问卡接管 composer 时，点阵动画跳到输入框上方**（2026-11-06 用户报：
  审批一出现，右下角点阵跑到输入框上面；审批消失又恢复）。根因：接管时 slot 链的
  overlay fallback 只给原生 composer 套了一层 `display:none`，`[data-composer-card]`
  仍在 DOM 里但 rect 全 0，旧 `top = card.bottom - seat.top - size - 8` 变成负数并被
  clamp 到 0 → 点阵停在 seat 顶部。现在锚点取**当前可见**的卡：平时是输入卡，接管
  时是 `[data-approval-key]` / `[data-question-key]` 里的卡片；零尺寸卡直接拒绝，
  一张可见卡都量不到时收起（不再钳到 0）。
- **审批出现时点阵还会轻微横移**（同日第二轮：审批卡 `max-width` 是
  `chat-content-width`，输入卡是它 +32，按接管卡重算会让点阵左移 8px）。现在基准
  几何（宽度 + 底边距）**只在原生输入卡可见时更新**，接管期间沿用缓存；纵向改用
  seat 底边做锚。实测审批出现/消失前后点阵 rect 完全一致（`l=1385,t=712,w=120`），
  真正“钉住”。
- **插件热更新（client HMR）后点阵掉到输入框左下、主题变淡**（用户第一轮问的
  “只要改插件就会这样”）。根因：`dsh-client-modules` 的 `replace()` 会先
  `removeOwnedStyles(id)` 摘掉我们的 `<style data-plugin>`，再重跑 `apply()`；上一次的
  dispose 不一定跑完，幂等闸门让新 apply 直接 return，页面停在“样式表没了、旧实例
  还在”的半死状态 —— 点阵失去 `position:absolute`，变成座位里的普通块。
  修法：① 幂等闸门改成“样式表还在才短路”，样式表被摘掉就当作全新 apply（主题自愈）；
  ② 点阵 host 的 `position:absolute / pointer-events / z-index` 内联，不依赖样式表；
  ③ 每次安装递增实例令牌，旧实例的 400ms 定时器在下一个 tick 自行退场；
  ④ `runApply` / 挂载前按 id 清掉上一个实例留下的 host。
- `verify-run.cjs` 新增 6 项接管/冻结 + 7 项 HMR（脏/干净路径）回归
  （先复现失败再修，**103 项全绿**）。

## [0.6.5] – [0.6.10] - 2026-11-05

**人形几何：同一功能的六轮参数迭代，定稿在 0.6.10（此后不再改动）。**

> 这六轮是本地调试期的连续微调，**没有对外发布过**；`0.6.4 → 0.6.10` 的全部代码差异
> 只有 `src/run/engine-run.js` 的 35 行（外加重建的 `client.js`）。按版本语义它们属于同一个
> 改动，所以合并成这一条记录，六轮的取舍保留在下面的表里，不再各占一个版本号。

### 定稿几何（0.6.10，此后不变）

- 头 65×68、躯干 65×101、手臂 41×101、腿 41×121（手臂与腿同宽）；
- 臂—躯干隙 **18**、颈隙 **13**、空心描边 **12**、局部 **183×291**、圆角 4.5；
- 腰部「错位相接」：手臂/躯干下沿 182、腿从 170 起，腿外沿落在手臂内侧；
- `metrics().figure` 暴露 `headW` / `torsoW` / `armW` / `legW` / `armGap` / `neckGap` /
  `hollowInset` 与 `armX` / `torsoX` / `legX`；`verify-run.cjs` 断言这组数值，**90 项全绿**。

### 六轮迭代记录

| 版本 | 用户反馈 | 这一轮改了什么 |
| --- | --- | --- |
| 0.6.5 | 按参考图：肩/头与躯干拉开约一个腿宽，线条更细 | 头 50×53、颈隙 26、臂 24×91 / 臂隙 29、腿 25×121、描边 6；局部 164×291；新增 `figure` 几何与断言（87 项） |
| 0.6.6 | 「改得太多」：只微调距离 | 恢复四肢粗细（臂 41 / 腿 41）、颈隙 13、臂隙 13、腰部错位相接、描边 12；局部 173×291（90 项） |
| 0.6.7 | 用手调的臂隙 18，两条线各削细约 1px | 臂隙 18、臂/腿 41→35、描边 12→6；局部 171×291 |
| 0.6.8 | 「退回我自己改的版本」 | 撤回线宽收细：臂/腿 35→41、描边 6→12，保留臂隙 18；局部 183×291 |
| 0.6.9 | 采用用户手调的描边 | 描边 12→8，其余不动 |
| 0.6.10 | 「改为之前的 12」 | 描边 8→12，定稿；90 项全绿 |

## [0.6.4] - 2026-11-05

**v0.6.3 更新提示的两个收尾修复：① nav 小圆点被主题的「所有伪元素一律直角」
总规则压成了方块 → 已用更高特异性抢回圆形，选中格上改用 `--mar-accent-ink`
保证可见；② 更新源改为 GitHub API contents 优先（raw.githubusercontent 有约 5 分钟
CDN 缓存，刚发版会读到旧版本），两个 raw 入口留作限流/网络失败备选。**

### 修复

- **nav 小圆点形状**：`body.theme-marathon *::after{border-radius:0!important}` 会
  覆盖 `border-radius:50%`；新增
  `body.theme-marathon [data-mar-nav].mar-has-update::after{border-radius:50%!important}`。
  选中状态（整格是主题色面）下圆点改用 `--mar-accent-ink` + `--mar-accent` 外圈，
  未选中时仍是主题色实心点。
- **更新检查的新鲜度**：优先
  `api.github.com/repos/.../contents/package.json?ref=main`（响应无长 CDN 缓存，
  浏览器 CORS 可用；实测 push 后立即返回新版本）；失败再退到
  `raw.githubusercontent.com` 与 `gh-proxy.com`。API 未认证限流 60 次/小时/IP，
  配合 6 小时缓存足够。
- 新增 `window.__marUpdateDebug()`（当前版本 / 最新版本 / 检查时间 / skip 版本 /
  状态），排查“为什么没提示”时直接读它。

## [0.6.3] - 2026-11-05

**新增轻量「更新提示」（只提示、不自动安装）。已安装用户不会从 DSH 得到更新通知
（本包不在 npm registry，插件管理器的更新检查只认 registry 来源），所以改由插件自己
读 GitHub `main` 的 `package.json`：发现版本比本地新时，在「主题设置」nav 格右上角
点一个**跟主题色**的小圆点；进入主题设置后在面板最上方显示
「可更新 / 检查更新 / 不再提示」横幅。**

### 新增

- **客户端更新检查**：`src/client.template.js` 的 `updateCheck()` 依次尝试
  `raw.githubusercontent.com` 与 `gh-proxy.com`，8 秒超时；结果缓存 6 小时
  （`mar.update.v1`），页面加载时静默检查，失败不打扰。
- **版本比较**：构建时把 `package.json` 的版本注入 `PLUGIN_VERSION`；用本地
  `x.y.z` 与远端 `package.json.version` 做 semver 比较（预发布视为低于正式版）。
- **nav 小圆点**：`[data-mar-nav].mar-has-update::after`，6px 圆形，
  `background: var(--mar-accent)`，外圈用 `--mar-bg-void` 保证在深/浅底盘都看得见。
- **面板顶部横幅**：`#mar-update-bar`，含 `可更新` 标签、`vX（当前 vY）` 文案、
  `检查更新`（手动重查，显示“正在检查 / 已是最新 / 检查失败”）、`不再提示`
  （记住 `skipVersion`；之后出现更新的版本仍会再提示）。
- **只提示不安装**：没有任何下载/替换逻辑；用户仍需按 README 手动覆盖安装包并重启。

## [0.6.2] - 2026-11-05

**修“只推送、不改功能，界面却闪成任务完成动画”的问题。根因不是 git，而是推送前
习惯性跑的 `node scripts/build.cjs`：源码没变它也会重写 `client.js`，刷新 mtime，
DSH 的 client-hmr 就按“bundle 变了”把客户端插件热重载一次，正在跑/刚结束的收尾动画
被从中间截断。现在构建脚本在内容逐字节一致时**不写盘**。**

### 修复

- `scripts/build.cjs`：组装完成后先读现有 `client.js`，与本次输出做**完整字符串比较**；
  相同就只打印 `client.js unchanged … not rewriting`，不调用 `fs.writeFileSync`。
  这样推送、复查构建、跑 `check.cjs` 都不会再碰 bundle 的 mtime / ctime / size，
  client-hmr 不会误判“插件被重新编译”，界面不会再无缘无故热重载。
- 源码真的变了（改 `src/**`、`scripts/build.cjs` 的注入内容等）时仍照常写盘并触发
  HMR —— 这是开发时想要的行为。

### 说明

- 推送本身（`git push`）从不改动工作区文件，不会触发 HMR。以后预推送检查可以放心跑
  `node scripts/build.cjs`：没有源码改动时它已经是纯只读的。
- 已经停在收尾动画上的界面：那层动画的既定行为是**点一下 / 按任意键关闭**；实在关不掉
  就刷新页面，不会留下持久损坏。

## [0.6.1] - 2026-11-05

**「主题设置 → 外观·配色」接进 DSH 的「通用设置 → 外观」：浅色 / 深色 / 跟随系统
三格双向同步，跟随系统会随 Windows 的深浅色自动切换；两处任一入口都能改整个界面的
深浅，切换时同样播 0.341s 拼块「灌注」动画。另修两个运行动画反馈：点阵随输入框
尺寸重贴右下角、人形传送线改为矩形圆头。**

> 版本号说明：纯新增功能 + 一处行为修正，数据格式向后兼容；按 SemVer 打修订号
> `0.6.1`。**这次没有改壳补丁**，不需要 `--repair`；重载页面 / 重启桌面端即可。

### 新增

- **外观·配色改成三格：浅色 / 深色 / 跟随系统**，并在三格下面加了一行小字说明
  「跟随系统：随 Windows 的深浅色自动切换，与『通用设置 → 外观』同步」。
  三格的选中态跟的是 DSH 的 `preference`，不是解析后的 `active.colorScheme`——
  跟随系统时选中的永远是「跟随系统」，哪怕它此刻解析成深色。
- **双向同步**：DSH 的主题偏好成为唯一数据源。点击本页任一格 = `theme.setTheme(pref)`
  （通用设置那边立刻跟着选中）；反过来在通用设置里改、或系统切黑白，插件在
  `theme/change` 里重新读 `getTheme()` 并换底盘。两条路径都走同一个拼块「灌注」
  动画入口（`themeAdoptScheme(scheme, animate)` → `vtPour(bgApplyMode)`）。
- **没有主题服务的宿主**（网页版 / 旧宿主）退化为自己读
  `matchMedia('(prefers-color-scheme: dark)')`，并监听它的 `change` 事件。

### 修复

- **真机复现的根因：`theme` 服务在 apply 时还没注册，旧代码把它缓存成了 `null`。**
  2026-11-05 从桌面端 `mar.debug.v1` 读到 `themeService:false` —— DSH 的客户端服务由各
  插件自己注册，激活顺序不保证，插件 apply 时 `ctx.get('theme')` 是空的；只取一次就把
  整条服务路径（`overrideTokens` / `getTheme` / `setTheme`）钉死成 null。表现正是用户
  报的：**通用设置点「深色」只改了一部分卡片，主题设置还停在浅色，也没有动画。**
  修法（与 `sessions` 服务 2026-10-10 那次同一个教训）：
  - 改成 `themeSvc()` **每次现取**、只缓存真正拿到的实例；`overrideTokens` 也改成
    可重试（`themeOverrideTokens()`，巡扫里补挂一次）。
  - 再加一层不依赖服务的兜底：presenter 会把偏好投到
    `html[data-ds-theme-source]`、把解析结果投到 `body[data-ds-dark-theme]`，插件直接读
    这两个属性，并用 `MutationObserver` 监听它们 —— 通用设置一改，哪怕服务句柄还拿不到，
    也会在同一帧换底盘并播放「灌注」动画。
  - 万一服务句柄一直拿不到：点击三格时改由插件自己写 presenter 那三个信号
    （`color-scheme` / `data-ds-theme-source` / `data-ds-dark-theme`），界面和原生
    标题栏仍会立刻跟着走；等 DSH 自己的投影回来时再由它接管。
  - `mar.debug.v1` 的 `themeService` 现在反映**实时**可见性，自查不再被缓存误导。
- **「跟随系统」以前不生效**：旧版 `syncThemePreference()` 在挂载、换配色和每 1.2s 巡扫里
  都会把 DSH 的偏好强制改写成显式 `light`/`dark`，等于把用户在通用设置里选的
  「跟随系统」顶掉；同时插件自己的底盘又不会跟着通用设置变，两处会各说各话。
  现在删掉了这条反向写入，改为只读并对齐。
- `mar.debug.v1` 自检增加 `preference` / `colorScheme` 两个字段，排查"到底谁说了算"时
  不用再猜。

### 测试 / 文档

- `check.cjs` 增加双向读写的静态断言（`themeSnapshot` / `themeSetPreference` /
  `themeAdopt` / 三格 / 说明行），并禁止旧的强制写入回潮。
- `test/plugin.test.cjs` 增加四组：三格与说明行的结构断言、用假主题服务验证
  「主题设置 → 通用设置」「通用设置 → 主题设置」「系统翻转」三条链路、**服务晚注册**
  （apply 时 null、之后可见）和**只靠 presenter 属性**（无服务句柄）两条真机路径
  （共 170 项）。
- `.generated/verify-accent.cjs` 增加真浏览器场景 4（跟随系统选中 + 偏好落盘），
  并把主题服务换成有状态的假实现（原来 `setTheme` 是空函数，测不出真实路径）。
- [docs/SETTINGS.md](docs/SETTINGS.md)、[README.md](README.md)、
  [docs/INSTALL.md](docs/INSTALL.md) 同步更新外观三格的说明。

### 运行动画修复（2026-11-05）

- **输入框改变大小后点阵“乱跑”。** 症状：输入框长高 / 变宽后，右侧点阵仍停在原来的
  绝对坐标，不再贴着输入卡右下角。根因：宿主只在挂载时量一次 `right/top`，之后仅监听
  `window.resize`；而 textarea 长高只改变 card / seat 的尺寸，不触发 window resize。
  修法：抽出 `dotGeom()/dotPlace()`，把锚点改成**输入卡右下角**（右边居中于右侧空白、
  底边距卡片底 8px）；用 `ResizeObserver` 同时观察 `[data-composer-seat]` 与
  `[data-composer-card]`，加上 400ms 轮询兜底，尺寸一变就重算 top / right / size。
- **传送线两端变尖。** 原实现沿弧线采样、两端按 `fade` 把半高收到 0，所以在直线模式下
  两端是尖头。改成一条**标准直线**：矩形截面、两端各 1.5px 圆角（不超过半线厚），
  不再有渐细段；线厚仍按人形高 × 4.1%。

无头夹具 `.generated/verify-run.cjs` 扩到 **77 项**：新增端部与中部同厚、
矩形圆角、输入框变高变宽后重贴右下角、恢复后回位等断言。

## [0.6.0] - 2026-11-05

**新增两个**互相独立**的运行动画选项，各自有设置页开关（默认都开）：**
**①「运行动画」——把输入框上方那条原生运行提示（鲸鱼 +「深度求索中，用时 N 秒…」）
换成 132px 条带：居中的人形 + 一条短直线 + 光点，下面三行文字跟随真实状态**
**（标题 / 用时 / 当前工具）。②「点阵动画」——《动画1》的 21×21 点阵有机体放在**
**输入框右侧的空白里，从零逐格生长；它不替换、也不改动原生文字提示。**
**两个动画默认用固定色（#C0FE04 / #8F96B2），「运行动画」组里另有「跟随主题色」开关，**
**由用户主动决定是否改用当前主题强调色。**

> 版本号说明：纯新增功能，不动既有视觉与数据；按 SemVer 打次版本号 `0.6.0`。
> **这次没有改壳补丁**，不需要 `--repair`；重载页面 / 重启桌面端即可看到。

### 新增

- **运行动画条带（独立开关 1）。** 位置：`[data-composer-seat]`（宿主那个
  `position:sticky` 的输入框座位）的第一个子节点，所以它**永远贴在输入框正上方**，
  不随转录滚动，也不会像原生运行行那样在短会话里被 `margin-top:auto` 拉到屏幕中间。
  视觉：`src/run/engine-run.js`（`运行动画.html` 的 BEAM/PKT/FIG 几何）。
  2026-11-05 按用户提供的原始截图改为**居中紧凑构图**：两个人形高度 46px、
  之间是一条**直线**（sag=0，长度 220px，不再铺满整个条带），下面三行文字居中。
  原生行的两个可见子节点被隐藏，`role="status"` 的读屏 span 保留。
- **三行实时文字**（画在同一个 canvas 里，13px / 行高 22）：三条文字**同字重（400）、
  同色**、没有标题后的呼吸点动画，视觉上跟左边空心人形一致：
  - 标题直接读宿主 `[data-chat-running]` 里 `role="status"` 的隐藏 span，所以中英文
    跟着 DSH 自己的语言走；
  - 用时取会话面 `ConversationSnapshot.turnTimings` 中**当前打开轮次**的 `startTime`；
    真机上 `sessions` 服务面没有 `list`（拿不到当前 id），所以第二优先是**解析原生
    运行行自己的「用时 N 秒」文案**并继续累加，再退回「第一次看见运行行」的时刻；
    跨分钟格式化成 `用时 N 分 M 秒`；
  - 当前动作取 `snapshot.runningCalls` 最后一个工具的 `name`（`调用工具 · read`）；
    快照不可用时读 DOM：`[data-tool][data-state="running"|"preparing"]`（ui-tool 的
    `ToolRow` 根节点，`data-tool` 就是 wire name）→ `[data-variant="think"]
    [data-state="running"]`（正在分析）→ `[data-streaming]`（正在生成回复）→
    `等待模型响应`。条带本身始终是“人形 + 传送线”视觉，不再按状态切换成点阵。
- **点阵动画（独立开关 2，《动画1》）。** 位置：`[data-composer-seat]` 内、**输入卡右侧
  的空白**（`[data-composer-card]` 与 seat 边缘之间；实测 1600 视口每侧约 213px）。
  宿主是绝对定位的 `#dshMarDotHost`，垂直对齐输入卡；尺寸按可用空白算，64–120px
  （空白不足 120px 时自动缩小，再不够就不显示）。它**不碰** `[data-chat-running]`、
  不加 `mar-run-on`，所以原生「深度求索中，用时 N 秒」文字保持原样。
  绘制上是纯 21×21 有机体：**没有静态点阵底/边框**，每个格子第一次亮起时做 8 帧淡入，
  从“几乎空”逐渐长成一团；`reduced-motion` 下只画一帧静止帧。
  配色固定：新生格闪 `#C0FE04` 酸绿，成熟后回到 `#8F96B2` 蓝灰（用户指定的原成熟色）；
  只有用户打开「跟随主题色」时新生格才改读主题强调色，成熟色仍是 `#8F96B2`。
- **设置页「运行动画」组里三个开关**：运行动画、点阵动画、跟随主题色。
  存储键 `mar.run.v1` / `mar.dot.v1` / `mar.run.follow.v1`；前两个默认都开，
  跟随主题色默认关（保持固定色）。关掉任一动画不影响另一个。

### 实现要点 / 兼容

- **挂载不使用 CSS-module 类名。** 运行态只看 `[data-chat-running]`（0.2.2-rc.1 的 asar
  里这个属性只出现一次；`[class*="_running"]` 会命中 7 个节点，不能用）；输入卡用
  `[data-composer-card]`。原生两个可见子节点用
  `[data-chat-running] > span:not([role="status"]){display:none}` 隐藏，
  `role="status"` 的读屏 span 保留，所以「深度求索中」仍然会被播报。
- **两个引擎各自一个 payload**（`RUN_PAYLOAD` / `DOT_PAYLOAD`），互不依赖：只开点阵时
  不会加载条带引擎，只开条带时也不会加载点阵引擎。CSP 或引擎脚本被拦下时，对应宿主
  不挂载并撤掉，不会留空壳。
- **减少动态效果**：系统 `prefers-reduced-motion: reduce` 时两者都只画一帧静态；
  页面隐藏时暂停 RAF 并补偿时间。
- **配色由用户决定**：两个动画默认固定 `#C0FE04`（条带 / 点阵新生格）与
  `#8F96B2`（点阵成熟格），不跟主题色；「跟随主题色」打开后，条带墨色与点阵新生格
  改读 `--mar-accent-text`（浅色底盘也跟随），点阵成熟格仍保持 `#8F96B2`。
- **生命周期**：条带与点阵都只在运行行出现时挂载；运行行消失 / 进入 `data-holding`
  （轮次刚结束、动作行还没替换）→ 立刻卸载；点阵在窗口 resize 时重新量右侧空白。
  `dispose()` 会摘掉两个宿主、销毁两个引擎、删注入脚本、移除 resize 监听与 body 类。
- **验证**：无头夹具 `.generated/verify-run.cjs`（不随包发布）对真实 `client.js` 断言
  72 项：两个动画开关互相独立 / 条带挂载与几何（高度 132、底 ≤ 卡顶、**直线 sag=0、
  线长 220、人形 46、无呼吸点、三条同字重**）/ 点阵挂载在卡右侧且垂直对齐、尺寸与
  逐格像素、**新生绿 / 成熟 #8F96B2 双色** / 跟随主题色开关（开 = `#FF00AA` 主题色，
  关 = 回 `#C0FE04`）/ 原生子节点隐藏与读屏保留 / 用时与工具名（快照 + DOM 双路）/
  行消失与重挂 / 三个 `localStorage` 键。全绿。

## [0.5.4] - 2026-11-04

**三处用户可见的缺陷（热重载后整页文字不可见 / 提问卡片被清成透明 / 侧栏选中行的次级内容与「…」按钮），
外加一条 caption 加固（右上角三个原生按钮「看不见但能点」）；主题设置面板补上自己的关闭按钮。**

> 版本号说明：全部是向后兼容的修复，外加一个纯增量的小按钮，按维护者的约定打修订号 `0.5.4`。

### 修复

- **热重载后整页文字不可见（议题 #5）。** 症状：热重载 / 停用再启用主题（或揭幕播放途中被停掉）
  之后，页面只剩背景，所有文字与控件都不可见；开发者工具里 `<html>` 上仍挂着 `data-mar-boot`。
  根因：`data-mar-boot` 是揭幕的阶段标记，`boot.css` 把它翻译成
  `html[data-mar-boot] body > *:not(#dshMarBootHost){visibility:hidden}`（藏起界面、只留揭幕）。
  它原本只在 `dispose()` 的最后一步摘掉，但"热重载"实际是**同一页面里再跑一次 `apply()`** ——
  旧实例没走完 dispose，属性就留在 html 上；下一次启用重新注入样式表，属性立刻生效，
  而遮罩宿主已经不在，于是整个应用被藏进一层看不见的遮罩后面。
  修法：把摘除提到 `apply()` 的入口，**无条件、幂等**执行；属性只在**遮罩宿主确实挂进 DOM 之后**
  才写；watchdog 每次 `apply()` 重设（不继承上一次的定时器状态）；再加一道兜底 ——
  8 秒内 `#dshMarBootHost` 仍不存在而属性还在，就直接摘掉，覆盖"引擎脚本被异常/CSP 打断"这条路。
- **提问卡片被背景动画清成透明（议题 #3）。** 症状：开背景动画后，`ask_user_question` 弹出来的
  提问卡片整块变透明，文字直接浮在点阵上；卡片越大越容易中招。
  根因：背景动画的"清底"扫描（`bgPaintWalker`）遍历中列时，会把尺寸 ≥200×200、带不透明底色的
  容器打上 `.mar-bg-clear`（把底色让给点阵）。提问卡片正好落在输入区 `[data-composer-seat]` 里、
  又比门槛大，于是被当成"界面底板"清掉了。
  修法三层：① 扫描器遇到 `[data-composer-seat]` 直接返回，**不进座位内部**（座位本身该清，
  里面的卡片是内容）；② 新增 `bgUnmarkComposer()`，在每次清底 / 补扫时把座位内部遗留的
  `.mar-bg-clear` 摘掉，覆盖"节点被复用、标记跟着旧节点留下来"这条；
  ③ CSS 兜底：座位里的卡片强制回 `--dsw-specific-input-major` 并清空背景图 ——
  即使前两层都失手，卡片也不会透。
- **侧栏选中行里的次级内容仍是深色，「…」按钮底下还压着一块方底（议题 #4）。** 症状：选中行整行是
  主题色填充（这是对的），但行内第二层信息（时间标签一类）还是浅灰 / 深灰，读起来像没被选中；
  行右端「…」按钮下面有一块深色方底，鼠标移上去更明显。
  根因：旧规则只把**行根节点**的前景色钉成 `--mar-accent-ink`，行内那些自己声明颜色的后代不受继承影响；
  「…」按钮的底色不在 `button` 上，而在外层 `[class*="_rowActions"] span[class*="_root_"]` 的包装层上，
  所以只压按钮压不掉。
  修法：选中行内**一切前景**统一到 `--mar-accent-ink`，行内后代自带的
  `background-color` / `background-image` / `box-shadow` 一律清掉，`_rowActions` 下那层 span 单独压一次；
  **不再强灌 `fill`** —— 行内那批图标是 `fill:none` + `stroke:currentColor` 的线性图标，
  给 `fill` 灌色会把它们糊成实心墨块（旧规则就是这个坑，这次一并收窄）。
- **右上角三个原生窗口按钮「看不见，但点得到」。** 症状：正常界面下三个原生窗口按钮看不见，
  但按钮位置仍可点击生效；在「主题设置 → 外观」里切一次浅色 / 深色后恢复正常。
  为什么会看不见：壳补丁把主窗口做成 `transparent` + `titleBarStyle:'hidden'`，三个按钮是 Electron 的
  `titleBarOverlay` —— 当底色 `color` 与字形 `symbolColor` 同值时，按钮就"隐形但仍占点击区域"。
  启动动画期间壳正是这样隐藏它们的（两者都是 `rgba(0, 0, 0, 0)`），动画结束必须再由页面要一次
  「恢复可见」。所以问题不在绘制，而在**恢复链丢了**。恢复链有两处会丢：
  ① 主进程对"窗口还没显示"的请求是排队 `window.once('show', apply)`，**每次排队只带自己那一次调用的
  `visible`**；只要 `show` 事件落在「恢复之后、更晚的一次隐藏请求之前」，最后画上去的就是隐藏态。
  ② 壳自己的配色测量（preload 的 `syncWindowsAppearance`）只在 `<head>` 变更和 `<body>` 的
  `style` / `data-ds-dark-theme` 上重跑，**不监听 `body.class`**；主题切浅色 / 深色只改 `class`，
  所以壳量到的是上一套配色。用户手动切一次时主题会顺带给宿主设 theme（`data-ds-dark-theme` 变动），
  壳才重测 —— 这就是「切一次就正常」的真相：不是切一下能修好，而是碰巧触发了重测。
  修法（0.5.4，三条在页面侧、一条在壳补丁里）：
  - `src/boot/engine-intro.js`：动画结束的恢复改成 `assertChrome`（旁路 `chromeSent` 去重）+
    400ms / 1200ms 各再断言一次，抢在壳排队的 `show` 之后落地；每次要「可见」都顺手 poke 一次
    `<head>`（append / remove 一个空 `<style>`）逼壳重测。调色板变化后的持续对齐由下面
    `client.template.js` 的 caption 自愈负责。
  - `src/client.template.js`：新增 **caption 自愈** —— 起手 90 秒内每 2 秒按壳的同一口径重新量一次
    （隐藏 span 取 `--dsw-specific-sidebar-fill` / `--dsw-alias-label-primary`）；
    **一对颜色变了就立刻无去重地要一次「可见」并 poke `<head>`，没变时最多每 15 秒补一次「可见」**
    （90 秒窗口内约 6 次，只重发、不再 poke；poke 另外限前 3 次）；启动动画期间
    （`html[data-mar-boot]` 或 `#dshMarBootHost` 还在）一律不动，避免把动画要隐藏的按钮又画回去。
  - `shell-patch/patches.cjs`（`lib/main.js` 的 `windowsAppearance` handler）：`parkedCaptionPalette`
    改成**每次有效测量都更新**，`bootChromeSuppressed` 只决定"画不画"、不再决定"记不记"。
    原来只有启动动画期间才记，导致恢复之后任何一次「要可见」都会重放启动期那一对颜色，把刚测到的
    新配色盖回去。**这是 0.5.4 唯一一处壳补丁改动，`patch-revision` 变了（`lib/main.js`
    `bbea47336549`、`lib/preload-app.cjs` `f5937c0a5fa6`、`dist/index.html` `782304e689f7`），
    需要重打一次。**
  用户侧：**需要对壳补丁做一次重打** —— `node shell-patch/auto.cjs --repair`（它会先用 pristine 备份
  还原再打，所以先确认你没有手改过 `app.asar`，这条路会丢弃对它的其它手动改动），打完重启桌面端。
  0.5.3 及更早的安装会被 `auto.cjs` 判成 `STALE`（旧 revision），这是设计上的"要人来决定"；
  本机这份安装本次已经重打完毕，只需要重启。

### 新增

- **主题设置面板有了自己的关闭按钮（议题 #1）。** 设置 ›「主题设置」面板的右上角现在有关闭按钮
  （方角、跟随主题的次级墨色，hover 变主墨色，不参与内容流、不遮任何一行）。
  它不改宿主的设置弹窗结构：优先点宿主**自己的**关闭控件，探测不到就退到宿主的状态切换，
  Escape 键兜底。`sweepSettingsPanel` / `[data-mar-pane]` 那套清理机制照旧，按钮跟着面板一起摘。

### 核实

- **分发包里的素材是完整的，`assets/factions/` 下七个文件一张不少。**
  `马拉松LOGO.svg` / `赛博艾克米.svg` / `阿拉克尼.svg` / `纽卡洛里.svg` / `米达.svg` /
  `特莱克斯.svg` / `关口.svg` —— 文件名是正常 UTF-8，内容都是合法 SVG；`node scripts/build.cjs`
  在本机成功，七个 SVG 全部按 `FACTIONS` 内联进 `client.js`。
- 会看到乱码文件名或"缺一张"的只有一种情况：**取包通道不是 UTF-8**。`git clone` 在非 UTF-8 locale
  的机器上（或被中间层转成八进制转义）、以及某些镜像重打 tarball 时只保留 ASCII 文件名，
  都会让 `assets/factions/*.svg` 变成乱码名；镜像若还按扩展名 / 去重过滤，就会看起来少一张。
- 处理办法：用 GitHub 官方 zip / tarball 重新取一次；或明确让 git 走 UTF-8
  （`git config --global i18n.logOutputEncoding utf-8`、`core.quotepath false`），
  并在 UTF-8 代码页下解压。验收入口：`assets/factions/` 下正好 7 个 `.svg`，名字就是上面那七个，
  `npm run build` 不报 `ENOENT`。细节写进 [docs/INSTALL.md](docs/INSTALL.md) 第六节。
- **并且让"名字坏了"不再挡住构建。** `scripts/build.cjs` 现在不只看字面文件名：每张图都带自己的
  `<title>`，所以先按 `<title>` 解析，命中就把那份图读进来；两条路都失败才报错，并把目录里实际
  有的文件名与读到的 `<title>` 全列出来。这样即使某次检出把 UTF-8 文件名按 ANSI 代码页写坏
  （`赛博艾克米.svg` → `璧涘崥鑹惧厠绫?svg`），构建照样成功，只在结尾打一行警告 ——
  构建能过，但检出该修（重新 clone / 切 UTF-8 代码页）。
  实测（`.generated/verify-faction-names.cjs`）：把 `赛博艾克米.svg` 改成乱码名后构建仍成功、
  打出一行 rescue 警告，`client.js` 里仍是 7 条 swatch 规则。
  顺带修了构建日志把字符串长度（UTF-16）当磁盘字节数打的那个 bug（495963 vs 462019），
  现在打的是 `Buffer.byteLength`。

### 校验

- **被测构建**：`client.js` **495785 bytes**，sha256
  `94B27DA1EF7CFC25EB52DFDCDF5E8B16660AB93F5C0E4CE73C68595C28189BF5`。
  `.generated/verify-issues-all.cjs` 一次跑完五组、对 pre / new 双跑，机器可读结果在
  `.generated/probe-out/issues-all.json`。
- **五组矩阵（`.generated/client.pre-issuefix.js`（0.5.3）→ 0.5.4 构建）**：
  - 议题 #1：`FAIL 2P/2F` → `PASS 10P/0F`
  - 议题 #3：`FAIL 9P/3F` → `PASS 12P/0F`
  - 议题 #4：`FAIL 10P/6F` → `PASS 16P/0F`
  - 议题 #5：`FAIL 9P/3F` → `PASS 12P/0F`
  - caption：`FAIL 11P/13F` → `PASS 24P/0F`。同一份构建用 `--old-parked`（旧主进程语义）跑
    caption 是 `FAIL 20P/3F`，失败项正是「壳语义」「D: color 跟着变」
    「D: 恢复后 chrome(true) 重放最后一次测量」—— 所以 caption 组是真绿，不是放宽断言。
- **caption 关键实测**（`.generated/verify-caption.cjs`：无头页面里搭「假主进程 + 假壳 preload」，
  照抄真实 `syncWindowsAppearance` 与补丁过的 handler）：
  - **A（启动动画期间）**：最后一次覆盖层 `color` / `symbolColor` 都是 `rgba(0,0,0,0)`；
    期间测到并 park 的一对是 `rgba(11,13,11,1)` / `rgba(223,222,224,1)`（`suppressed=true`）——
    动画期间不会把按钮画回来。
  - **B（动画结束 3 秒内）**：恢复为 `rgba(11,13,11,1)` / `rgba(223,222,224,1)`，对比度 **14.55**；
    这次恢复用的就是 boot 期 park 的那一对（`usedParked=true`）。
  - **B（人为补一发晚到的隐藏请求）**：自愈 **187ms** 内回到可见。
  - **C（竞态：先留在隐藏态）**：自愈 **111ms**，对比度 **14.55**。
  - **D（切浅色 / 深色）**：壳的测量被重新触发（`preloadSends` 2→3），覆盖层 `color` 从
    `rgba(11,13,11,1)` 变成 `rgba(255,255,255,1)`、`symbol` `rgba(11,13,11,1)`、对比度 **19.51**；
    之后再强制一次 `chrome(true)`，重放的是**最后一次测量**（白），boot 期那对深色不再回来。
    这两条正是壳改动（`parked` 每次测量都更新）的验收点。
- **`check.cjs` 新增 5 条守卫**（#5 的 `data-mar-boot` 入口清理 + 8s 兜底、#3 的 `bgUnmarkComposer`
  与座位内卡片 CSS 兜底、#4 的选中行不得再强灌 `fill`、#1 的关闭按钮必须挂在 `.mar-set-pane` 里、
  caption 自愈不得在揭幕期间动手），并**证明会红**：`MLS_CLIENT_JS` 指向 pre-issuefix 构建时这 5 条
  全部 FAIL，对 0.5.4 构建全 PASS；其余既有守卫一条没失效。
- **`test/*.test.cjs` 全绿**：plugin 158/158、dispose 28/28、boot-engine 全过、done-engine 全过、
  billing-ui 37/37、auto-apply 47/47、`test/shell-patch.test.cjs` 23/23；
  `node shell-patch/tests.cjs` 10/10。
- **壳补丁这一处改动单独验证**：`.generated/simulate-pristine.cjs` 从 pristine 备份整组重放 ——
  9 条锚点全部命中一次、三个文件重放后都是 `current`、`node --check` 全过，并断言了两条新语义
  （`parked on every measurement: true` / `painting still gated by suppression: true`）；
  `.generated/verify-installed.cjs` 对本机安装包逐条 OK（含新加的那两条：park 每次测量都更新、
  paint 仍受 suppressed 闸门）。本机安装已用 `auto.cjs --repair` 重打成新 revision，
  `auto.cjs --check` 显示 `already patched (this revision)`。
- `node scripts/build.cjs` 成功（包括按 `<title>` 找图的兜底），最终构建已产出。

### 致谢

- **议题 #2（`dsh-TUI`）是社区成员用同一套视觉语言做的 CLI 版本**，与桌面主题是两个独立项目、
  不属于本插件的功能或缺陷范围，这里只致谢。想用 CLI 版请直接去那个仓库。

## [0.5.3] - 2026-11-04

**修「设置页先点别的选项卡、再点主题设置时，上一页的信息残留」。**

> 版本号说明：一次性兼容修复，按维护者的约定打修订号 `0.5.3`。

### 修复
- **主题设置的内容列隐藏规则跟上了 DSH 0.2.2 的改名。** 设置的弹窗仍然是「188px 导航列 +
  内容列」，但 `dsh-client-ui-settings-general` 里那层内容列的 CSS-module token 从
  `_content` 改成了 **`_options`**（`SettingsRoot` 的 `AnXs9G_options`，直接子节点、
  里面 `renderSlot("settings.section")`）。主题那条
  `.mar-tab-on > [class*="_content"]{visibility:hidden}` 于是**一个节点都匹配不到**：
  切回主题设置时，上一个选项卡（截图里是通用设置）仍画在透明的主题面板底下，两页叠在一起。
- 修法三层，任何一层单独失效都不再回到"重影"：
  1. 隐藏选择器同时命中 `_content` / `_options` 两个 token；
  2. `mountSettingsTab` 里按**几何**找真正的宿主内容列（面板的直接子节点中，排除我们的面板、
     导航列、标题/头部行，剩下的最大一块），打 `[data-mar-host-content]` 标记，样式按标记隐藏
     —— 下次再改名只要面板结构不变就不会静默失效；sweep 每 1.2s 重申一次（React 换节点时标记会跟着走）；
  3. 主题面板自己的背景从 `transparent` 改成宿主 panel 用的同一个 token
     （`--dsw-alias-bg-layer-2`，被主题覆盖为 `--mar-bg-panel`），像素上与背后的面板完全一致，
     但即使前两层全部失手，宿主页面也不可能再透上来。
- 点回任意原生选项卡时，标记移除、内容列恢复（并顺手把主题面板隐藏，原逻辑不变）。

### 校验
- 新增 `.generated/verify-settings.cjs`（不入库）：无头 Chrome 载入**真实的 `client.js`**，
  配一个按 0.2.2 结构搭的假设置弹窗（`AnXs9G_overlay > panel > navTitle / nav>navList>navCell×3 /
  header / options`），复现用户的操作顺序「通用设置 → 主题设置」并断言：
  内容列 `visibility:hidden`、内容列中心的像素命中主题面板、面板背景 alpha=1、
  切回原生选项卡后内容列恢复。`--old` 跑修复前的构建：内容列可见、面板 `rgba(0,0,0,0)`，
  按预期复现 bug（测试真的能失败）。
- `check.cjs` 新增两条守卫：`_options` + `[data-mar-host-content]` 隐藏规则必须都在；
  `markHostContent(true/false)`、`panel.__marMarkHost` 的结构化兜底不许被删。

## [0.5.2] - 2026-11-04

**适配 deepseekHarness 桌面端 `0.2.2-rc.1`（Electron 44）：桌面端升级后启动动画的三条症状
（不会全屏 / 不会透明 / 右上角按钮突兀显示）修好。**

> 版本号说明：按维护者的判断，补一次性兼容是"小更新"，打成修订号 `0.5.2`
> （本文件开头的 SemVer 约定里"向后兼容的 bug 修复"= 修订号，这里正好对得上）。

### 修复
- **壳补丁的 `windowsAppearance` 锚点跟上新壳。** 桌面端升级把 `<install>/resources/app.asar`
  整体换回原版，补丁随之消失；页面侧仍在请求隐藏 caption 按钮、仍在给 `html` 挂
  `data-mar-boot`，但窗口没有 alpha 通道、没有 `boot-chrome` IPC 通道，所以表现是三条一起回来：
  窗口按原版 1280×820 出现（**不全屏**）、底色不透明（**不透出桌面**）、
  `titleBarOverlay` 三个原生按钮画在启动动画上（**突兀显示**）。
  `0.2.2-rc.1` 里 `lib/main.js` 的 handler 签名从
  `(event, language, color, symbolColor)` 变成 `(event, _language, color, symbolColor)`，
  并且**不再在那里写 `windowsLanguage`**；`APPEARANCE_ANCHOR` 与 `MAIN_CAPTION_STATE`
  已按新构建重写（parked palette 的抑制逻辑不变）。另外八个锚点经核对一字未变。
- 新壳的 `dsh/node_modules/@deepseek-ai/dsh-web-frontend/dist/index.html` 结构与旧版一致
  （`<head>` 下仍是 `<meta charset>`），首帧脚本照旧插在最前；`serveWebDocument()` 仍然
  不拼接 `webserver/index-inject` 行，所以首帧可透视仍然只能写进文档本身。
  顺手确认前端启动板标记没变：`#root > [data-dsh-boot]` + `data-dsh-boot-spinner`
  （boot kernel 用 `dataset.dshBootSpinner` 落属性），主题的"只在 spinner 还在时隐藏"规则继续成立。

### 校验
- 对从**实装 `app.asar` 里直接读出来的** `0.2.2-rc.1` 源文件做了全量锚点模拟：9 条补丁全部
  命中恰好一次、`already` 标记全部出现、改后 `main.js` / `preload-app.cjs` 均通过 `node --check`。
- 实机应用：`node shell-patch/auto.cjs`（STOCK → PATCHED），随后逐条复核 —— 三个文件
  `patch-revision` 全部 current、`transparentWindowOptions()` 已在窗口选项里展开、
  `maximizeWindowAtStartup(window)` 已在 `createMainWindow` 里调用、`boot-chrome` IPC 与
  parked-palette 抑制都在、preload 暴露了 `dshDesktopBootChrome`、`dist/index.html` 带首帧脚本。
- `app.asar.dsh-theme-marathon.bak` 确认是这次 `0.2.2-rc.1` 的原版（三个目标文件 revision
  均为 `unpatched`），`revert.cjs` 仍然可用。
- `node check.cjs`（静态检查）与 `node shell-patch/tests.cjs`（10 项打包器/头部测试）全绿；
  逐条目对比补丁包与原版的 22102 个归档条目：无缺失、无新增，只有三个目标文件大小变化。
- 新增 `.generated/`（不入库）里的 `dump-shell.cjs` / `simulate.cjs` / `verify-installed.cjs` /
  `scan-*.cjs`：把壳文件直接从 asar 里读出来、先模拟再落盘、落盘后再逐条复核。

## [0.5.1] - 2026-10-19

**背景点阵（背景动画）接入主题色，并新增「透明度」旋钮。**

> 版本号说明：按维护者的判断这是"小更新"，所以打成修订号 `0.5.1`。
> 严格按本文件开头的 SemVer 约定（次版本号 = 向后兼容的**新功能**）它其实够得上 `0.6.0` ——
> 记在这里以免以后对不上号。

### 新增
- **点阵的字形色跟着主题色走。** 用户："将主题色适配到背景动画中"。点阵场的字形色此前被钉死在
  `BG_MODES.ink = '192,254,4'`（那是 2026-10-11"配色只调整 UI，不动其他"的决定），现在
  `bgInk()` 直接取 `accentRgb(ACCENT_STATE.color)`，七选一的主题色同时决定 UI 强调色与点阵字形色。
  `BG_MODES` 只剩 `field`（白/黑底盘）与 `light`。
  改色后 `accentApply()` 会**立刻重画当前帧**（`bgDraw`）——否则在「减少动态效果」下（那一档只画
  一帧静态点阵、没有 rAF 循环）点阵会一直停在旧颜色。
- **背景动画新增「透明度」**（用户："再给背景动画添加一个透明度，用于调节可见范围"）。
  0–100%，默认 100%；乘在每条字形的 alpha 上（`(BG_ALPHA0 + (v - BG_FLOOR) * BG_ALPHA1) * alpha`），
  所以 100% 与旧版本逐像素一致，0% 什么都不画。拖动即时重画；与点阵密度 / 呼吸速度同组、同一个
  `dsh-theme-marathon.bg.v1` 存储键，场关闭时一起变暗并 `disabled`。旧存档没有 `alpha` → 读回 1。

### 校验
- 新增 `.generated/verify-field.cjs`（真实 Chrome，14 项）：**读 canvas 像素**验证 ——
  默认色点阵是 `#C0FE04`、换红色后是 `#E60B10`、40% 透明度下峰值 alpha ≈ 满值的 0.4 且可见像素更少、
  0% 时画布全透明、浅色底盘照样上色、**点一下色块会重画已经画好的那帧**（在 reduced-motion 下没有
  rAF 循环可依赖，所以这一条真正证明了 `accentApply` 的重画）。
- `check.cjs` 新增一条守卫链（`bgInk` 必须读 `ACCENT_STATE`、`ink: '192,254,4'` 不许再出现、
  `alpha` 的默认/迁移/乘法/滑杆/重画五处）；`test/plugin.test.cjs`(158) 新增透明度四条。

## [0.5.0] - 2026-10-16

**主题配色：UI 强调色从"只有一种酸绿"变成设置页里七选一；「外观」下的两套配色改名成
浅色 / 深色。同时把 UI 上最后几处**原生蓝**（链接 / 深度思考 / 文档选区 / 附件色块 /
toast 操作 / 轨迹强调 / 上下文计量 / 引导卡片）一并收回主题配色。强调色只改 UI，
点阵场与两个动画用色一个字节没动。**

**并且修掉了一个一直存在、只是被掩盖着的根因：整套调色板从未真正落到页面上**
（见下面「修复」一节）。用户 2026-10-16 的原话是"上一轮对话中改动的东西，其实并没有实现"。

### 修复
- **调色板现在真的落到 `<body>` 上了。** `theme.overrideTokens()` 在桌面端这一侧
  **静默地什么都没做**：实测（`cap-window.py` 抓运行中的窗口 + 读像素）body 背景是
  `#151517`（= DSH 深色底 `--dsw-static-neutral-bluish-950`），而不是主题的 `#0B0D0B`；
  左上角「对话 / 轨迹」的选中字色与下划线、侧栏工作区文件夹图标是 `#7AAFF`
  （= `--dsw-static-deepseek-400`，DSH 的 business 蓝）。主题自己那批 `!important`
  CSS 规则（选中会话行 / 发送按钮 / 计费横幅…）一直在生效，所以肉眼看起来"主题在跑"，
  实际上**所有走 DSH 别名的表面都还是原生配色**。
  修法：把那张 token 表抽成唯一的 `MAR_TOKEN_MAP`，除了照旧交给主题服务，**再逐条 inline 写到
  `<body>` 上** —— 这正是 DSH 自己的 presenter 干的事
  （`dsh-client-ui-layout` 的 `theme-presenter.js`：alias token 以 inline 变量写在 body 上），
  所以这不是绕开它，而是用同一条通道、只是由我们自己写。presenter 每次投影前会**删掉它上次写的
  那批名字**（正是同一批），因此重写时机是：挂载时、`bgApplyMode()`（换底盘）、
  `ctx.on('theme/change')`（滞后一个 tick 落在其它监听器之后）、以及每 1.2s 的那趟巡扫
  （与 `syncThemePreference` 同一个理由、同一个位置）。dispose 会把整批变量摘干净。
- **新增自检 `mar.debug.v1`**：一次性把「主题服务是否可用 / 当前强调色 / body 计算背景 /
  `--dsw-alias-bg-base` 的计算值」写进 localStorage。判"调色板到底落没落"就靠它，
  不必再靠肉眼看颜色（第 1 条就是靠这个思路抓出来的）。support 可直接从 profile 的
  leveldb 里读回来。
- **`.generated/verify-blues.cjs` 之外新增三把取证工具**：`scan-blue-aliases.cjs`
  （递归解析 `var()` 链，找**最终**是蓝的 token —— 之前两个扫描器都只看字面蓝，
  `--dsw-alias-x: var(--dsw-static-blue-450)` 这种完全漏掉）、`cap-window.py`
  （`PrintWindow` 离屏抓真机窗口，不抢焦点）、`scan-blue-literals.cjs`（CSS 规则里的字面蓝）。

### 新增
- **冷启动揭幕有了自己的开关**（2026-10-17 用户要求："为启动动画添加一个开关"）。
  此前它**没有 UI 开关**——想关只能停用整个插件（`docs/INSTALL.md` 当时就是这么写的）。
  现在是设置页里独立的一组「**启动动画**」：**默认开**（老用户行为一个字节不变），
  存自己的键 **`mar.boot.v1`**，开关关掉时 `buildBoot()` 直接返回——不建 host、不注样式、
  不跑引擎脚本、不留看门狗（`test/plugin.test.cjs` 用一条端到端断言锁住："存了 `{on:false}` 就
  **一定**见不到 `#dshMarBootHost`"）。
  ⚠️ 它**只在下次冷启动生效**：揭幕发生在插件 mount 的当下，等设置页能打开时它早结束了。
  这一组因此**只有一个开关**——最初还写了一行"只在下次冷启动生效（…本次改不了）"的说明，
  用户当天看到就要求删掉（"这句话删除掉"），所以那行连同 `.mar-set-boot` 的调暗豁免一起撤掉
  （只剩一个开关行，它本身带 `.mar-set-switch`，天然不在"场关就调暗"的名单里）。
  另外关掉时如果揭幕**正好还在跑**（装载后几秒内就打开设置），会立刻调 `bootCleanup()` 收掉它。
- **设置页新增主题色分组**（在「外观」正下方；2026-10-11 叫「配色」，2026-10-17 按用户要求
  改名为「**主题色**」）：七个色块、**无文本**，点一下即切换 UI 强调色。候选与默认值：
  `#05C938` / `#E60B10` / `#E7337C` / `#E5710C` / `#C272E9` / `#81E8B1` / **`#C0FE04`（默认）**。
  2026-10-17 又按用户要求把图形**放大到一行 4 个**（`flex:0 0 calc((100% - 24px)/4)`，
  7 格排成 4 + 3、后一排左对齐；不再用 `flex-grow` 挤成一行 7 个）。
- **「外观」那一行去掉预览图案，并且不再被"关闭背景动画就变暗"连坐。** 用户 2026-10-17：
  「外观-配色，只需要显示浅色和深色即可，目前两个按钮前方还有图案」+「这里的颜色一直是更深的，
  像是有一层灰黑色蒙住了」。两件事都对上了：按钮前面的 `bgSegChip()` 预览块删掉（连 CSS）；
  而 `.mar-set-pane.mar-anim-off .mar-set-row{opacity:.45}` 那条"场关闭就把描述场的行调暗"的规则
  把**外观行也一起调暗了**——背景动画默认关闭，所以那排按钮一直顶着 45% 的透明压在深色面板上。
  现在给它加了 `.mar-set-appearance` 并在规则里 `:not(...)` 排除；顺带把副标题的「主题配色」
  改成「主题色」。
- **七格色块全部画上了图形**（用户 2026-10-11 提供 `6大阵营/svg`，2026-10-16 接上并补齐默认色）：
  赛博艾克米→`#05C938`、阿拉克尼→`#E60B10`、纽卡洛里→`#E7337C`、特莱克斯→`#E5710C`、
  米达→`#C272E9`、关口→`#81E8B1`，**默认色 `#C0FE04` 那格是马拉松 LOGO**
  （`马拉松LOGO.svg`，2026-10-16 追加；此前它是唯一的纯色格）。构建时 `scripts/build.cjs` 把每张 SVG
  URL-encode 成 `data:image/svg+xml` 内联，并按 `data-accent` 生成一条 `--sw-img` 规则 ——
  **必须连成一行、且不能含裸的单引号 / 反斜杠**，因为它落在模板样式表里一个普通的
  单引号 JS 字符串里（踩过两次：换行/单引号会把整个 bundle 变成语法错误，七个色块全空白）。
  图形的长宽比是 366:237，色块用 `flex:1 1 0` + `aspect-ratio` 铺满一行。
  注：图形自己画的那层底色与调色板取值有一点点差（如特莱克斯画在 `#EA710B`、
  调色板是 `#E5710C`），**以调色板为准**（那才是 UI 真正穿上的颜色）。
- **强调色的墨色是量出来的。** `--mar-accent` / `--mar-accent-ink` / `--mar-solid-ink` /
  `--mar-accent-text` / `--mar-wash-accent` 由 `accentApply()` inline 写到 `<body>`。
  旧的 `#0B0D0B` 墨色只在单一酸绿下成立；`#E60B10` 这类偏暗的强调色黑墨只有 4.4:1，
  所以按相对亮度二选一（该色拿到 `#FFFFFF`，其余仍是 `#0B0D0B`）。浅色底盘上强调色
  永远只做**面**不做**字**，`--mar-accent-text` 取主墨色。
- **「每轮 Token 结算」便签固定用最初那支酸绿，不再跟主题色走。** 用户 2026-10-17：
  「你多更改了我 TOKEN 结算的颜色，这里保持我们原来的绿色就好」。便签（`.mlsb-*`）以前直接吃
  `--mar-accent` / `--mar-accent-ink` / `--mar-accent-text`，换主题色时整张纸条跟着变色。
  现在有自己的常量对：`--mar-bill-accent`（绿条填充）/ `--mar-bill-ink`（条上的黑字与十字）/
  `--mar-bill-acid`（明细行里那几个酸绿数字，浅色底盘上翻成主墨色）。
  用独立常量不只是"复制一遍 accent"——偏暗的主题色会把 `--mar-accent-ink` 翻成**白墨**
  （见上面的 `accentInk`），白字压在**固定绿**的横幅上就废了，所以条的墨色必须是常量。
- **存储键 `dsh-theme-marathon.accent.v1`**：一个十六进制字符串，读写都归一化成大写；
  不在那七个里的值（手改 localStorage、旧版残留）一律读回默认，绝不让 pane 选不回去的颜色
  留在页面上。dispose 会把五个 inline 变量一并摘掉。
- **预留配色切换动画接口** `accentSwitchFx(next, apply)`（用户 2026-10-11："切换颜色时也需要
  有一个动画，我们先预留动画接口"）。目前是空实现——点色块即时生效、不播动画。契约：
  动画必须**恰好调用一次** `apply()`，且同步从播放器里调；现成的 `vtPour(apply)` 就是同一形状。
  `check.cjs` 盯着这个接口存在、且点色块的路径只走它。

### 变更
- **`--dsw-alias-link` 退回 DSH 默认。** 会话正文里的链接是**用户内容**，不是界面 chrome
  （用户 2026-10-16：「我们对话中所输出的文本，有些是蓝色的内容，这部分不用改，保持默认就行」）。
  Markdown 代码块的高亮色阶本来就没动。界面 chrome 的蓝继续收：选中的「对话 / 轨迹」与侧栏
  文件夹图标走 `--dsw-alias-state-business-primary`，那个一直钉着（调色板落地后它们才真的变绿）。
- **「外观」下的两套配色改名：主白 + 绿 / 主黑 + 绿 → 浅色 / 深色。** 旧名字把强调色写进了
  底盘里，而强调色现在是另一件事。分段按钮里的预览色块同步改成"底盘 + 该底盘的主墨色"，
  不再画成绿。**只改文案与预览**：`BG_STATE.scheme` 的取值仍是 `light` / `dark`，
  存储键与迁移逻辑一个字没动，旧存档照常读回。
- **只调 UI，不动其他。** 点阵场的字形色仍是 `BG_MODES.ink = '192,254,4'`，启动入场动画
  （绿鲸鱼 / 蓝像素 / 红扫）与任务完成动画（四拍 / 横幅）的用色都不跟主题配色走
  （用户 2026-10-11："配色只调整 UI 的，不动其他"）。

### 校验
- `check.cjs` 新增一条守卫（七个色值 / 浅色-深色文案 / 色块填充与选中态 / 五个变量 /
  量测墨色 / `accentSwitchFx` 接口 / dispose 清理）。
- `test/plugin.test.cjs` 新增 6 条断言（默认值、越界回退、大小写归一、深色强调色拿白墨、
  浅色底盘上 `--mar-accent-text` 是主墨、dispose 摘 inline 变量），分组标题断言改为五组。
- 新增 `.generated/verify-accent.cjs`：在**真 Chrome** 里跑构建后的 `client.js`，用一个
  800x560 的假设置面板驱动同一条代码路径，**读回像素**确认七个色块各自画对了颜色、
  选中的那个带内嵌 void 描边，并在切色 / 切底盘后复验（23 项全绿，截图在
  `.generated/probe-out/accent/`）。

### 其余原生蓝（2026-10-11 第二轮，用户："先改了看看效果"）
原先列出来的"仍有原生蓝"里，用户点名了五处，其余按维护者判断处理。两条机制，用哪条不是风格选择：
- **DSH 自己声明的别名 → `overrideTokens` 直接钉**（五个）：`--dsw-alias-link`（链接）、
  `--dsw-alias-label-deep-diving(-shimmer)`（「深度思考」那行）、
  `--dsw-alias-bg-document-selection`（文档预览选区，新增 `--mar-select` = 强调色 40%，
  与原生同样的浓度）、`--dsw-alias-onboarding-accent`（引导卡片）。文字类的两个走
  `--mar-accent-text`（深色底盘=强调色，浅色底盘=主墨），与主题自己「强调色不做浅底盘上的字」同一条规则。
- **组件自持的令牌 → 样式表规则，按可读类名半段匹配**（五个）：
  `--trajectory-turn-accent`（`[class*="_table"]`）、`[class*="_turnLabelActive"]`、
  `[class*="_toast_"] [class*="_action_"]`（toast 的「操作」）、
  `[class*="_colorMessages"]`（上下文计量的 `--meter-tint`）、
  `[class*="_code_"/"_html_"/"_markdown_"/"_word_"/"_other_"]`（附件类型色块）。
  这些令牌声明在**消费它的元素自己身上**，从 `<body>` 继承的覆盖压不过它，只能去匹配那个元素；
  选择器只认类名的可读半段（`_code_`、`_table`…），因为 hash 段每次 DSH 构建都会变。
- **故意不动**：`--dsw-static-blue-*` / `--dsw-static-deepseek-*` / `--dsw-static-neutral-bluish-*`
  三档静态色阶——它们同时喂着 Markdown 代码块高亮（bundle 里有 `"85,85,255" → --dsw-static-blue-400`
  这类映射），整档钉掉会连语法高亮一起改；`--dsh-file-type-violet`（图片/视频类型色，DSH 自己
  注明是刻意选的紫）；三条新手引导卡片的渐变边框。
- 复核：`.generated/verify-blues.cjs`（20 项）。它把 `app.asar` 里**消费这些蓝色的宿主规则逐字**
  抽出来、配上真实的哈希类名做夹具，在真 Chrome 里跑两遍——主题关掉那遍必须仍是蓝的（证明夹具真的
  生效、检查能变红），打开那遍必须全变成强调色。另有 `check.cjs` 一条守卫链与 `plugin.test.cjs`
  三条断言（别把 static 色阶钉进去）。取证脚本：`.generated/scan-blue-tokens.cjs` /
  `scan-blue-usage.cjs`。

## [0.4.3] - 2026-10-11

**安装与卸载文档按实测补墙。只改文档与版本号，运行时行为一个字节没动。**

### 文档
- **README 安装节重写。** `dsh plugin --profile desktop add …` 从"第 ① 步"降级为
  "**别用**" —— 它在桌面端自带的 0.2.0-rc.2 与 npm 全局的 0.1.5-rc.1 上**都是**死路
  （前者靠无人置 `true` 的 `manageDesktopProfile`，后者无条件拒绝），且报错不提任何替代
  路径。替换为不依赖 CLI 的三步：**node 抓 codeload tarball → 解进 `node_modules` →
  补 `bundles`**。
- **README 新增「卸载」节。** 卸载会把磁盘清干净，但**不会把主题从正在运行的窗口里拔掉**，
  详见下面那条实测结论。
- **`docs/INSTALL.md` 新增第〇节「如果你让 AI 代装（在 DSH 会话里）」。** 把"把链接丢给自己
  的 AI 让它装"这条路实测会撞的五道关列成表：github 直连不通 / PowerShell 执行策略挡
  `dsh.ps1`（`npm.ps1` 同理）/ `desktop` 闸门 / 会话沙箱写 `$DSH_HOME` 报 `EPERM` /
  `git clone` 的 schannel 建不起 TLS。并给出**唯一走得通的取包通道**：node 抓 `codeload`
  的 `tar.gz`（实测 454,892 字节，`tar -xzf` 解出 44 文件 / 1,188,203 字节，与仓库一致）。
  同一节还点明 `web_fetch` 顶不上这条路 —— 它只返回文本，`.png` / `.otf` 拿不到。顺带记下
  本地开发用 `link:` 的注意事项（不跑生命周期脚本）。
- **`docs/INSTALL.md` 新增第八节「卸载与残留」。**
- **`docs/INSTALL.md` 第五节补上壳补丁的确切改动面。** 用游标逐文件比对补丁前后的
  `app.asar`，改动**只有三处**：`dsh-web-frontend/dist/index.html`（825 → 3328 字节，
  首帧脚本 + 把透明移交给主题的 `data-mar-boot`）、`lib/main.js`、`lib/preload-app.cjs`。
- **`docs/INSTALL.md` 第二节补一句**：`allowBuilds` 里若留下 `set this to true or false`
  占位符，说明 `pnpm approve-builds` 从没走完、`postinstall` 一次都没跑过。

### 实测结论（本轮新增两条）
- **卸载后动画还在放，不是残留配置。** 2026-10-11 实测：卸载后
  `package.json` 的 `dependencies` / `bundles`、`cordis.yml`、`node_modules/` 三处全部干净，
  宿主半的计费账本 `storages/mls-billing-ledger.json` 最后一次写入停在卸载之前且不再更新
  —— **但「任务完成动画」仍然照放**。原因是**已经注入页面的客户端半活在渲染进程里**，
  卸载只改磁盘配置，不会把它从 DOM/JS 里摘走；**刷新页面 / 重启桌面端即消失**。
  以后遇到"卸载了还有动静"先按这条判，别去翻 `bundles`。
- **别把这个 tarball URL 当 pnpm 依赖 spec。** 插件管理器把依赖写成
  `dsh-theme-mls-desktop@https://gh-proxy.com/…/tar.gz/refs/heads/main` 之后，pnpm 反复报
  `ERR_PNPM_TARBALL_INTEGRITY`（镜像来回重打包，字节不稳定 → 校验和对不上），最后
  `dsh: pnpm printed nothing for 600000ms and was terminated`。要装 tarball 就自己
  `tar -xzf` 解进 `node_modules`。

---

## [0.4.2] - 2026-10-11

**修「任务完成动画」一次都播不出来，以及计费便签认错会话。** 同一个根因：客户端读了
一个**宿主根本没有的字段** —— 会话列表快照的 `current`。源码里它被**三处各自独立**
读取，全部恒为 null。

### 修复
- **`snap.current` 不存在。** 宿主 0.2.0-rc.2 的列表快照
  （`@deepseek-ai/dsh-api-session-controller` 的 `createSnapshotStore`）只有
  `ids` / `byId` / `phase` / `projectionsBySession` 四项。三处读取分别是：
  - `doneCurrentId()`：原先 `(snap && snap.current) ? ... : null` 恒为 null，于是
    会话面 `doneWatchFace(current)` 从不执行（**会话面永不订阅**）、
    `doneWrapCancel()` 从不包装。
  - `doneOnList()` 里**另有一份独立副本** `var current = snap.current ? ... : null`，
    它不调用 `doneCurrentId()` —— 列表的下降沿被
    `if (!current || id !== current) continue` 全数吞掉，`doneEndedRound()` 一次都
    调不到。**这是动画播不出来的直接原因。**
  - `billingDisplayedSessionId()`（每轮 token 结算便签认「当前显示的会话」）：
    `billingTick()` 因此退到「最近有账的那个会话」，会把别的会话的数字贴到当前会话
    的尾巴上；`billingFetch()` 也不再带 `?session=`，宿主不会为当前这段对话回填
    历史账，重启后旧轮次贴不上便签。

  2026-10-11 在真实安装上取 `__marDoneDebug()` 实测：`face: null`、
  `faceSubscribed: false`、`facePublishes: 0`、`lastEnds: []`，而
  `stopped: {<本会话>: false}` 恰好证明列表**看到了**开跑——结束那一步全被吞掉。

  三处统一改为宿主自己的算法：`byId` 里 `retainedBy.mainView > 0` 的那一个
  （DSH 客户端自身有 8 处这么写）。保留 `snap.current` 以兼容真给了该字段的老宿主。
- **顺带去掉 `billingDisplayedSessionId()` 里那次性的 `ctx.get('sessions')` 抓取。**
  服务的注册顺序不保证，抓到 null 就永久失效 —— 完成动画那半边 2026-10-10 已经踩过
  同一个坑。现在每次现取。
- **`doneStateText()` 报假绿灯。** 原先只要有列表订阅就显示"会话面已盯住"，并不检查
  `doneFaceId`；正是这句话把排查往"触发链没问题"的方向带偏了一整轮。现在如实区分
  "会话面未订上 —— 当前会话认不出来"。
- **纯 DOM 兜底判据在虚拟滚动下恒失灵。** 老判据只看上一个尾巴节点的 `isConnected`，
  而 `dsh-client-ui-chat` 的 virtualizer 会回收/重建尾巴节点，`isConnected` 就无规律
  地翻假——实测 `domRenders` 涨 23 次而 `domHits` 恒为 0。改为「容器没变 + 基线当时
  的会话身份没变」，切会话仍能被识别为换转录；容器认不出来时才退回那条老判据。
- **`src/client.template.js` 里一处换行被吃掉的损坏。** `__marDoneDebug()` 的
  `listPublishes:` 整行被并进了上一行注释里，于是诊断输出里一直没有这个字段
  （对照实测输出：其它字段按字母序齐全，唯独缺它）。已修复。

### 诊断
- `__marDoneDebug()` 新增 `domSession`（转录基线建立时的"当前会话" id）。

### 教训
- 同一个事实在源码里被读了三遍（`doneCurrentId()` / `doneOnList()` / 计费半边），
  修一处不够。发版前应当直接 `grep` 那个字段名，而不是只顺着调用链看。

## [0.4.1] - 2026-10-11

**安装文档按实测重写。只改文档与版本号，运行时行为一个字节没动。**

2026-10-11 在一台真实机器上照公开 README 走了一遍完整的第三方安装，发现原文档里三处
与实际不符，逐条改掉，并把可复现的证据写进 [docs/INSTALL.md](docs/INSTALL.md)。

### 修复
- **文档：闸门的真实范围。** 原文说「只有 `dsh plugin` 一条路放行」，实测不成立 ——
  `rejectElectronProfile()` 同样挡在 `plugin` 子命令前。桌面端自带 0.2.0-rc.2 写的是
  `if (!manageDesktopProfile) rejectElectronProfile(plugin, options.profile)`，而
  `manageDesktopProfile` 是 `runCli()` 的函数参数、默认 `false`，随包发布的代码里
  **没有任何地方把它设成 `true`**（扫过 `app.asar` 里 296 个非 `node_modules` 的 JS，
  无命中）；npm 全局 0.1.5-rc.1 则是无条件拒绝。新增按构建分列的可用性对照表，
  并给出**不依赖 CLI 的全手工装法**。
- **文档：pnpm 会把 `postinstall` 判成 ignored build。** pnpm 11 对未列入 profile 的
  `pnpm-workspace.yaml` → `allowBuilds` 白名单的依赖不跑生命周期脚本，报
  `ERR_PNPM_IGNORED_BUILDS` 并让 `dsh plugin … add` **以退出码 1 结束** —— 而依赖其实
  已经装好，症状极具误导性。文档里"装完下一次启动就有全部效果"因此要先放行白名单；
  放行不了的，说明 `shell-patch` 的第二条钩子路径会兜底。
- **文档：人工打补丁找不到非标准安装目录。** 在普通 shell 里跑 `node shell-patch/auto.cjs`
  时，自动发现只覆盖「桌面端子进程环境 / `process.execPath` / 上次缓存 / 平台常规目录」，
  装在别的盘（例如 `D:\Software\DeepSeek_Desktop`）会直接报 `state: unresolved`；
  必须 `--app <安装目录>`。已把解析顺序与这条实测补进 README 的安装步骤与本文档。
- **文档：顺手修掉 `docs/INSTALL.md` 里指向自己的链接**（README 拆页时留下的残留），
  并去掉一处把两代 dsh 机制混写的解释 —— `reconcilePlugins` 只存在于 0.1.1-rc.2 的
  `plugin-9h8shc4d.js`，`runProfilePnpm` / `runPluginCommand` 只存在于 0.2.0-rc.2。
  现在改成按当前构建的源码说话，并保留「不管哪一代，desktop 都不会被写 `bundles`」
  这个实测结论。

## [0.4.0] - 2026-10-10

**新增「任务完成动画」**：一轮任务正常结束时，在正常界面之上叠一层四拍收尾动画 ——
反向红 S 扫屏 → 矩阵像素定格 → 渐变为黑 → 纯黑方块逐块硬切、露出正常界面并衔接墨色点阵、
绿色横幅展开；最后那一屏必须**点一下鼠标或按任意键**才消失。

### 新增
- **覆盖层 payload**（`src/boot/done.html` + `done.css` + `engine-done.js`，由
  `scripts/build.cjs` 内嵌成 `client.js` 的 `DONE_PAYLOAD`）：与启动覆盖层同一套注入契约，
  独立 host `#dshMarDoneHost`（z-index 比 `#dshMarBootHost` 低一档）、独立 id 前缀 `md-`。
- **四拍时间线**（`engine-done.js` 的 `CFG`）：
  ① 反向红色 S 扫屏 —— 与启动动画同一条 S 路径**倒过来**（zone2 R→L → zone1 R→L 反向 →
  zone1 L→R → zone0 R→L，右下起、左上收），分块粒度与 `RED_RISE/RED_HOLD/RED_EXIT` 系数
  与启动动画逐字一致；
  ② 矩阵像素定格 —— **参数取自用户的 `网格符号测试.html`**：晶格 **24px**、符号 **12px**
  （`GLYPH_SCALE 0.50`）、线宽 **1.4px**、圆头圆角、**符号不贴边**；**判的是「格位」**
  （整格落在哪块地盘才算它的），四块地盘互相让出整整一格空档。四种符号只换形状：
  侧栏红十字、输入框红方框、输出文本区墨方框、其余空白墨实心圆。
  **矩阵跟着红扫逐块亮起**：某一块的红一开始溶解，那一块的矩阵就在它底下淡入；
  ③ 渐变为纯黑；
  ④ 80px **纯黑硬切方块**（与「配色切换」同一尺寸、同一套 `mosaicOrder` 乱序、JS 驱动）
  逐块消失，露出来的就是底下的正常界面；随后墨色点阵（`任务完成动画.html` 那片会漂移会
  闪灭的点阵，去掉了原稿的 `#04060a` 底色与暗角/扫描线，因为它要浮在界面之上）接上，
  再约 1s 绿色横幅自左向右展开。
- **触发**：`ctx.get('sessions').list` 快照里**当前会话**的 `running`（与应用的回合状态、
  停止按钮、侧栏绿点同一权威位），只认 `true → false` 边沿，每个会话第一个读到的值只作
  基线；**用户按停止**、**收尾 assistant 节点带 `interrupted: true`**、**失败收尾
  （`turn-error`）**都不播；落点后 350ms 再复查一次（连续追问 / 队列续跑让位），播放期间
  又开一轮则整段收掉。
- **关闭**：`document` 捕获阶段的 `pointerdown` / `keydown`，任意时刻按下即整段跳过。
  这一层始终 `pointer-events:none` —— 那一次按下不会被吞掉，它同时抵达用户真正瞄准的元素
  （与 `dsh-theme-endfield` 的雷霆大字同款做法）。
- **设置**：浮动抽屉新增「任务完成动画」开关（默认开）、「完成文案」（默认
  `//RUN_COMPLETE`，可改任意文本）、「预览」按钮，以及一行**触发状态**小字（已挂上会话
  订阅 / 等待服务 / 已关闭）；存储键 `mar.done.v1`。尊重系统「减少动态效果」：整段跳过。
- **两套配色都适配**：④ 那一拍浮在**正常界面**上，墨色由 `done.css` 的 `--md-ink` 给出，
  并在 `body.mar-bg-light`（主白 + 绿）下翻成 `#0B0D0B` —— 否则白点阵会画在白色界面上。
  ② 那一拍不吃这个变量：它底下是自铺的黑幕，两套配色下都是"黑幕 + 红十字/红方框/墨符号"。

### 修复
- **触发链根本没挂上**（用户首测："预览能播、真触发不播"）：客户端服务是各插件自己
  `register` 的，`apply()` 那一刻 `ctx.get('sessions')` 还是空的，而原实现只取一次 ——
  订阅于是永远没建立。现在首选 `ctx.inject(['sessions'], …)`（宿主半边挂 `webServer` 用的
  是同一个写法），并保留"现取 + 每 400ms 补挂（约 30s）"这条兜底；`connection/reset` 后
  再补一次。`document` 上还留了一个 `__marDoneDebug()`，一眼能看出订阅在不在。
- **用户按停止不播**：不再只靠收尾节点上的 `interrupted` 标记（那是 projection 的产物，
  这一代构建未必带上），而是就地包一层会话面的 `cancel()`（DSH 停止按钮唯一调用的取消
  动词）—— 直取用户意图；`interrupted` 与 `turn-error` 两条判据都保留。标记只在本轮有效，
  下一轮开始即清。
- **CFG 名字撞车**：④ 的方块尺寸最初也叫 `TILE_SIZE`，把 ① 的迷宫 tile 边长（5）覆盖成
  80 —— 面板划分整个塌成 3 条整幅横带（角度对不上启动动画）。已改名 `REVEAL_TILE` 并加
  check 守卫。真机复现与定位靠 `.generated/probe-done-regions.cjs`。
- **设置页排版**：`标签`槽位 88px 会把「每轮 Token 结算」折成两行（现在 112px +
  `white-space:nowrap`）；开关行的「开/关」也不再被推进那个 58px 的定宽槽、而是紧贴开关。

### 变更（第五轮真机反馈，2026-10-10）
- **矩阵缩小到与启动动画的标记同尺寸**（用户："矩阵似乎有些太大了…与启动动画里蓝扫的大小
  类似"）：符号从 12px 改到 **8.16px** —— 正是启动动画收尾那套标记自己的取值（它的格子是
  `CELL_SIZE 12 × UI_CROSS_STEP 2 = 24px`、缩放取 0.34），线宽也换成它那条公式
  `max(0.9, size × 0.20)`（于是 8.16px 的符号配 1.63px 线）。晶格仍是同一个 24px、相位不变，
  启动动画的收尾标记与任务完成动画的矩阵因此读起来是同一套像素。守卫加了两条：一侧的参数
  变了、或启动动画那侧的 0.34 / 步长 2 变了，都会立刻报红。
- **设置页重新分组、加大标题**（用户："需要有一个大标题来区分功能"，参考同类 endfield 主题的
  分法）：主题设置（大标题）+ 一句话副标题，下面四组 —— **外观 / 背景动画 / 任务完成动画 /
  每轮 Token 结算**，每组一个带色块与横线的大标题；开关行的文案统一成「启用」（分组标题即
  功能名）。组内行距 10px、组间 24px，小字与输入框左对齐（124px）。
- **背景动画的开关与它的参数归位**（用户："背景设置的开关与点阵密度和呼吸速度离得太远"）：
  这三行现在是同一组里紧挨着的连续三行（以前开关和参数之间隔着整个"任务完成动画"分组与配色
  单选），关掉时下面两行照旧变暗禁用。
- 回归：`selftest`（`test/plugin.test.cjs`）新增三条 —— 分区标题必须按
  `外观|背景动画|任务完成动画|每轮 Token 结算` 排列、背景开关必须**紧贴**它的密度/呼吸两行、
  面板必须保留大标题与副标题。

### 修复（第三轮真机实测，2026-10-10）
- **真凶：客户端 `sessions` 服务面没有 `list`**（用户第三次反馈"还是无法触发"）。用 Cordis
  Inspect 向运行中的客户端核实：真机服务面是
  `{ retain, using, retainInfo, refreshProjections, search, fork, scope, binding }` ——
  **根本没有 `list`**。而 `installDone()` 要求 `sessions.list.subscribe` 是函数，否则直接
  `return false`，于是整条触发链**从来没装上**（`pokeDone` 空转 30s 后放弃）——"预览能播
  （预览不需要服务）、真任务永远不播"就是这么来的。现在只要服务面可用就装上，`list` 有就
  顺带订阅。
- **触发主判据换成不依赖会话 id 的 DOM 锚点**：`[data-turn-tail]` 新增一个节点 = 刚结束一轮
  （**计费纸条就是贴这个锚点的，所以它在真机上已经被验证可用**），加上
  `[class*="_turnStatus"]` 从有到无。没有会话面可用时，收尾节点里的"已中断 / 已停止"字样由
  DOM 读出，照样抑制中断收尾。会话面的 `turnEnds` 单调计数器与两条 `running` 边沿都保留为
  额外判据。
- **按了停止不再吞掉正常完成**：`cancel()` 包装只在那**一刻真的在跑**时记"用户按过停止"
  （有些收尾路径自己也会调 `cancel`，原来会把正常完成一起吞掉）；新一轮的上升沿会清掉它。
- **诊断升级**：设置页那行小字会写清用了哪条判据、最近一次判定的结果；每次判定往 console 打
  一行 `[theme-mls] 任务完成动画：…`；`__marDoneDebug()` 多了 `listPublishes /
  facePublishes / faceEdges / domTails / domStatus / lastEnds`。预览按钮也会顺带把触发状态
  贴在下面 —— 一次点击就能读出"为什么没播"。
- **矩阵填满整屏**（用户："矩阵之间有明显的分界线，这些分界线也需要填充上去"）：去掉"符号放
  不下就留空"的判定（它会在 UI 边界上连成一条条空档），改成**按格心归属、每格都有符号**；
  格位与相位不变。像素复核新增"四块地盘加起来的符号数 = 视口内格位数"的断言（实测 480 /
  132 / 1925 / 143，一个不差）。
- **空白区的实心圆缩小一档**（用户："白色圆形实心小点，缩小一点"）：半径 = 符号边长 ×
  `UI_DOT_SCALE`（0.30，即 3.6px，原先是 6px）；方框与十字不变。
- **DOM 判据把"转录挂载"误判成"刚结束一轮"**（用户第四轮：启动动画一结束自己播了一次；
  切回已经播过的会话又重复播）：上一版一看到"回合尾巴数量变多"就触发，而转录**首次挂载 /
  切换会话 / 整屏重绘**都会把历史里的尾巴一次铺出来。现在加两道闸 ——
  ① **同一个转录**：上次看到的尾巴节点还在文档里（说明没人换过转录），或（还没有尾巴时）
  容器还是同一个且仍在文档里；② **先看见回合在跑**（`[class*="_turnStatus"]` 出现过一次）
  之后多出来的尾巴才算结束。挂载 / 切会话只更新基线，并在 console 记一行"转录换了…不触发"。
  回归测试：挂载历史不播、之后真的结束一轮照播、切会话不重复播。
- **回归测试**：`test/done-engine.test.cjs` 新增"服务面没有 `list`"的两条（触发照播 / 中断照
  抑制）与 DOM 判据路径（含上面那三条挂载/切换的用例）；`check.cjs` 为 `installDone` 可用
  服务面的形状、以及 DOM 判据的"同一个转录 + 回合在跑"两道闸加了专门守卫（各带
  `MLS_CLIENT_JS` 变异证明可证伪）。

### 修复（第二轮真机实测，2026-10-10）
- **短任务还是不播**（用户："是不是因为任务时间太短了？"）：上一版只认列表 `running` 的
  `true → false` 边沿，而一轮很短时完全可能**在两次快照推送之间就把整个翻转走完**
  （快照批量推送时更看不到边沿）—— 于是整轮被漏掉。现在盯**会话面**
  （`sessions.binding(id).session`，应用自己的回合状态标签读的那一份视图）的快照里那个
  **单调计数器** `ConversationSnapshot.turnEnds`：**它涨了就是"刚结束一轮"**，中间态有没有
  被看到都不影响；列表的 `running` 边沿降级为兜底（老宿主照样能触发）。会话面订阅随
  "当前显示的会话"切换而重挂，每会话第一次读到的计数器只作基线。jsdom 里新增两条测试：
  "列表一次 `running=true` 都没推、只有计数器涨了 —— 必须照播"、"第二轮也得各有一次"。
- **矩阵改成跟着红扫逐块亮起**（用户："红扫后应该就可以逐渐看到背景了，而不是红扫完成了过
  一会才显示矩阵"）：原来是"红扫整个走完 → 等 40ms → 整屏矩阵同时淡入"，中间那一段是死的
  黑屏。现在 `paint()` 把画布按 **黑底 → 矩阵 → 红块** 三层重画，矩阵的每一格按**它所在那
  一块红扫面板**的进度淡入（`regionMarkAlpha` 读 `r.holdEnd`）：红扫走到哪一块，那一块的
  矩阵就在它底下亮起来，红块仍然盖在上面。`MARK_AT` 因此提前到第一块的 `holdEnd`，
  `MARK_DONE` = 最后一块铺满。像素复核里加了可证伪的一条：红扫还在跑时矩阵已出现，
  且**只出现在下半屏**（最先被扫过的地带）。
- **矩阵参数与"格位"重做**（用户："现在的矩阵密集，且排列不规范"，并给了
  `网格符号测试.html`）：换成参考页的 **24px 晶格 / 12px 符号 / 1.4px 线宽 / 圆头圆角**，
  并把判定从"符号实体"改成**「格位」**—— 整格（24px 见方）落在哪块地盘里才算它的，
  于是四块地盘互相让出整整一格空档、符号永不贴边也永不互相咬，放不下的格**留空**而不内缩
  网格。实测四块地盘 pitch 全 24、phase 全 0，符号数 380 / 93 / 1782 / 84。
- **黑屏时间加长**（用户："矩阵后逐渐变黑的时间可以再延长一点，多留一点'黑屏'的时间"）：
  `BLACK_FADE` 600 → **900ms**，并新增 `BLACK_HOLD` **700ms** 的**纯黑静置**再开始逐块揭示
  （`TILES_AT = BLACK_AT + BLACK_FADE + BLACK_HOLD`）。
- **触发链再加一层可见性**：设置页那行小字现在会带上**最近一次的判定结果**（已播放 /
  新一轮已经开跑，跳过 / 那轮是停止·中断·报错收尾 / 刚结束的那轮不在当前显示的会话里 / …），
  `__marDoneDebug()` 也多了 `faceSubscribed` / `turnSeen` / `last`。以后再"没触发"，
  页面上直接写着原因。

### 工程质量
- `test/done-engine.test.cjs`（jsdom，`npm run test:done`）：基线静默、边沿触发、
  **订阅迟到**（`ctx.inject` 回调 与 无 inject 时的补挂轮询，两条路各测一遍）、
  **短任务**（列表一次 `running=true` 都没推、只有会话面 `turnEnds` 涨一轮 —— 必须照播）、
  每一轮各有一次、列表边沿单独也能触发（兜底）、
  用户按停止（`session.cancel`）抑制且不泄漏到下一轮、中断/报错抑制、中途 interrupted 但
  收尾正常的那一轮照播、新一轮让位、点按关闭、开关关掉 / `prefers-reduced-motion` 都不挂载、
  无 sessions 服务也能 apply、dispose 退订并摘掉覆盖层，以及"24px 晶格 + 矩阵跟着红扫 +
  反向 S 顺序与启动动画同系数 + CFG 不撞名"的结构断言。
- `.generated/verify-done.cjs`（无头 Chromium + 假 DSH DOM + 像素读回，按 `.gitignore`
  不入库）：1600x952 下按真机几何搭 rail 276 / `RlGAzG_card` 780x94 贴底 /
  `[data-conversation-scroll]`，然后逐拍断言 ——
  红扫 150ms 时只有右下那一块是红的、结束前 200ms 只有左上那一块是红的（方向可证伪）；
  **矩阵跟着红扫亮起**（红扫还在跑时矩阵已出现 250 个十字，且最上面的十字 y=335 —— 只在
  下半屏，即最先被扫过的地带）；
  四块地盘的符号**都在 24px 晶格、同一相位**（pitch 全 24、phase 全 0；侧栏 10 列 / 输入框
  31 列 / 输出区 54 列 / 空白 21 列），十字 380 + 红方框 93 + 墨方框 1782 + 墨点 84，
  全部零越界、空白点零侵入任何一块地盘；黑幕那一拍 1523200/1523200 像素全黑；硬切方块
  240 块（中途 120 开 / 120 未开，同一帧里既有黑块也有界面本色）；绿色横幅 96448px
  完全展开、不透（点阵不穿透）、下方界面仍可读（107 万像素是界面本色）；切到主白 + 绿后
  墨色翻成 `#0B0D0B`、墨点仍在（195 个暗点）且白点归零。
  ①②③ 与方块揭示都是时间的纯函数（方块由 JS 驱动，不是 CSS 动画），用 `__mbDone.seek()`
  （测试专用 hook）按 16ms 小步重放抓帧；只有横幅的 CSS 展开走墙钟，必须实时采样 ——
  截图会晚到 300-600ms，那是唯一能把"最后一拍"拍准的办法。
- `check.cjs` 新增一组完成动画守卫（payload 内嵌 + 反向循环 + 红扫系数 +
  网格符号测试页的三档矩阵参数（`UI_CELL` 24 / `UI_GLYPH_SCALE` 0.50 / `UI_LINE_WIDTH` 1.4）
  + 格位判定 + 矩阵跟着红扫 + 四块地盘配色 + 三层绘制顺序（黑底→矩阵→红块）+ 渐黑与纯黑静置 +
  硬切方块（并禁止 `backdrop-filter`/玻璃回归）+ `--md-ink` 双配色 + 捕获阶段关闭 +
  迟到挂载 + **`turnEnds` 单调计数器**），`.generated/falsify-check.cjs` 用 **15 个变异**
  逐个证明它们**真能变红**（走 check.cjs 自己的 `MLS_CLIENT_JS` 临时副本通道，
  不再改写 client.js）。
- 诊断工具（`.generated/`，不入库）：`probe-done-regions.cjs`（把面板/晶格的真实几何打出来
  —— 上面那条撞名就是这么抓到的）、`dump-done-engine.cjs`（从 client.js 里抽出内嵌 payload
  源码）、`scan-asar.cjs`（按字节扫 `app.asar` 里的 token，用来确认 `interrupted` 的真实
  写法与来源）。

## [0.3.1] - 2026-10-10

**修启动动画末尾的两块红色标记**：方框点阵不再压在左侧栏的十字上，也不再铺到输入框之外。

### 修复
- **输入框方框点阵改用真卡片**：`uV2eYG_card` / `uV2eYG_root` 这两个锚点在当前
  `app.asar` 里**一个字节都不存在**（全量扫描 0 命中），所以方框一直落在
  `composerStack` / `composerHero` 上 —— 那是**整段条带**：hero 相位实测 903x264，
  而卡片只有 780x118。现在由 `composerRect()` 按"类名 token 以 `_card` 结尾"
  （现役构建 `RlGAzG_card`，`fileCard` / `cardWorkspaceTrigger` 因此被排除）
  在 composer 栈里就地量出真卡片，旧的整段条带只作兜底。
- **方框不再进侧栏**：落点先与侧栏矩形对一次，**连符号实体（含线宽）碰到侧栏的整格
  直接丢弃** —— 只判中心点不够：中心差一格时方框的边仍会压住十字臂尖（实测这种
  漏网的有 3 格）。窄窗口（<1024）下把侧栏展开压在中栏上时，条带会伸到侧栏底下，
  实测这一条能拦下 48 个越界格；十字保住自己的地盘，两块标记不再重叠。
- **方框不再探出卡片**：只有整格（含线宽）都在卡片矩形内的点才画，方框网格变成
  卡片内一圈整齐的内缩点阵（780x118 卡片 → 31x4 格），「超出应有的区域」消失。

### 工程质量
- `check.cjs` 新增 3 条守卫（`cardIn` / `composerRect` 存在、按符号实体对侧栏做减法、
  `drawComposerBox(alpha, rect, avoid)` 参数形状），复现旧行为即变红。
- 判定依据可复核（都在 `.generated/`，按 `.gitignore` 不入库）：
  - `png-scan.cjs` / `png-profile.cjs` / `png-map.cjs` / `png-decode.cjs`：把启动帧
    解码成像素分布与文本布局 —— 真机帧 `boot3-frame-029` 即"侧栏十字 x[0..276] 满高
    + 方框铺到 x=1381、高 264"的那一帧；
  - `asar-ls.cjs` / `cls-find.cjs` / `css-find.cjs` / `css-dump.cjs`：在 `app.asar`
    里反查真实类名与布局 CSS（`uV2eYG` 正是这样确认 0 命中的）；
  - `verify-marks.cjs`：无头浏览器里按真机几何搭一套 DSH DOM（rail 276 宽、hero 条带
    903x264 里放 780x118 卡片、active 卡片贴底、以及"卡片类名不可得 + 侧栏压住中栏"
    三种场景），跑完启动动画末尾那一拍，把像素按**连通域**分类成十字/方框（靠四角
    是否着色区分），断言：十字都在侧栏内、方框都在卡片内、两者零重叠。
    修复前（`--old`，把两处修改还原）必须变红，实测：hero 232/360 个方框探出卡片、
    active 63/159 个探出、overlay 48 个压在侧栏上；修复后三种场景全部 PASS。


## [0.3.0] - 2026-10-09

**内置「每轮 token 结算」**：每一轮任务结束后，在它的轮次尾巴上贴一张结算小纸条
（`TOKEN USAGE` 绿条 + 八行明细 + 灰色「任务用时」条）。计费不再是独立插件。

### 新增
- **计费半侧**（`billing/`，ESM，由 `index.js` 动态 import）：逐笔 token 折叠
  （`fold.mjs`）、DeepSeek 官方分时价目表与峰谷判定（`pricing.mjs`）、日账/会账
  与原子写（`ledger.mjs`）、装配与只读接口（`host.mjs`）。
- **结算块**（客户端）：贴在 `[data-turn-tail="<轮次号>"]` 的动作行之前 ——
  跟着转录滚动、切会话随转录销毁，没有跨会话状态。
- **接口**：`GET /dsh-mls-billing/state`、`/health`、`POST /balance/refresh`、
  `GET /backfill?session=<id>`（同源/回环栅栏，凭据不下发浏览器）。

### 计费口径
- 四桶互不重叠：未命中（`inputTokens`）、命中（`cacheReadTokens`）、缓存写入
  （按**未命中**价）、输出（**已含** reasoning）；命中率 = `hit / (hit + miss)`。
- 高峰 = 周一至周五（不含中国法定节假日）北京 09:00–12:00、14:00–18:00；
  周末与法定节假日全天为谷价（生效分界：周末 2026-08-23、节假日 2026-09-19）。
- 定档时刻用 `step/end.time`；钱在**读取时**按当前价目表算，历史峰谷档不被篡改；
  未定价模型单列（`UNPRICED`，走告警色），不静默算进总额。
- 「任务用时」= `turn/end − turn/start`，`turn/end` 之后**冻住**（DSH 自己的页脚两种模式都不显示耗时）。

### 交互与外观
- 尺寸只有一个旋钮 `--mlsb-s:1.5`；居中；绿条只有 `TOKEN USAGE` + 左右两个黑色十字；
  圆角 6px×缩放（展开时绿条下方直角接面板、面板下方圆角）；绿条与灰条之间留 5px；
  字体回到宿主默认栈（数字仍走等宽栈）。
- 动效：落地时**从中间向两端展开**（`clip-path`，`.18s`）；展开/收起走
  `grid-template-rows:0fr → 1fr` + 透明度（`.2s`）；`prefers-reduced-motion` 下全部关闭。
- **主题设置里多一个开关**「每轮 Token 结算」（`localStorage['mar.billing.v1']`，默认开）：
  关掉立即摘掉所有纸条并停止轮询。

### 修复
- **重启桌面端后当前这段对话没有纸条**：
  ① 账本新增**逐轮**数据（每会话最近 40 轮），启动时回填；
  ② 贴纸前用 `ctx.get('sessions').list.current` **精确**判断"客户端显示的是哪段对话"，
  避免把另一段对话的数字贴到本段尾巴上；
  ③ 本功能上线**之前**跑过的轮次按需回填：客户端带 `?session=` 来，宿主用
  `ctx.sessionPersistence.readFrom(id, 0)` 重放日志补出逐轮数据（走 DSH 自己的服务，
  不碰磁盘格式；每会话一次、8s 超时、失败静默）。
- 余额失败只缓存 10s（原先 60s），避免"启动时账号服务还没就绪"导致界面上一分钟读不到余额。

### 工程质量
- 新增测试：`npm run test:billing`（43 项：价目表/峰谷、折叠含用时与空轮次、账本容错、
  宿主装配与栅栏、回填）+ `npm run test:billing-ui`（35 项 jsdom：落位、八行口径、
  用时冻结、圆角/间隙/尺寸、动画、开关、会话精确匹配）；`npm test` 113 → 116 项
  （新增主题设置面板里的开关回归）。
- `check.cjs` 全绿（含 accent-as-text、直角豁免、背景清场放行结算块等既有断言）。
- `docs/COMPATIBILITY.md` 与 `docs/ASSET_POLICY.md` 改为中文，并补上计费半侧的宿主契约。

## [0.2.0] - 2026-10-08

「主题设置」页与网页版对齐：点阵动画变成独立开关，两组配色成为互斥单选。

### 变更
- **背景动画** 从原来的三段式 `关闭背景动画 / 主白 + 绿 / 主黑 + 绿` 里拆出来，成为
  **独立开关**，**默认关闭**（新装 / 清空 `localStorage` 后不播放点阵场）。
- **主白 + 绿 / 主黑 + 绿** 变成单选组：恒有且只有一个被选中，与动画开关互不影响 ——
  关掉动画不会把配色弹回主黑 + 绿，换配色也不会顺带把动画打开。
- 状态模型由 `BG_STATE.mode (off|light|dark)` 拆成 `BG_STATE.anim`（布尔）+
  `BG_STATE.scheme`（light|dark）；`bgApplyMode` / `bgDraw` / `bgStart` / `bgKick` /
  `sweepReveals` 全部改读新字段。
- 存储形状 `dsh-theme-marathon.bg.v1` 从 `{mode, scheme, cell, speed}` 变为
  `{anim, scheme, cell, speed}`；旧形状读取时按语义迁移（`mode: off` → `anim: false` 且
  保留 `scheme`，`mode: light|dark|green` → `anim: true` + 对应配色）。
- 点阵密度 / 呼吸速度在场关闭时变暗且 `disabled`；面板在挂载时就同步当前状态（不再等到
  第一次点击 tab）。
- 换配色只在真的换了另一对时重放马赛克灌注。
- 面板结构与文案与网页版 `dsh-theme-marathon` 的 `buildPane` **逐字节一致**（顺带补上了
  桌面版缺的 `.mar-val` 数值样式）。

### 工程质量
- `check.cjs` 与 `test/plugin.test.cjs`（113 项）增加与网页版相同的断言：
  默认关闭、四种存储形状迁移、配色单选组、旧 `data-bg=` / `aria-pressed` 不得回来、
  以及通过真实面板控件驱动的「开关不影响配色 / 配色不影响开关」交互回归。

## [0.1.0] - 2026-10-02

首次正式发布（GitHub 上传前的整理快照）。

### 视觉与启动
- 启动背景真透明（依赖 `shell-patch/` 改 `lib/main.js` 的 `transparentWindowOptions()`）。
- 启动即最大化，规避 alpha 窗口被合成器拒绝最大化（`setBounds()` 后异步 `maximize()` 重试）。
- 原生 caption 按钮在动画期间隐藏、动画结束后恢复；`windows-appearance` handler 被加闸，被它复位的覆盖层重新保存/恢复。
- 冷启动流程：绿鲸鱼先行 → 五个绿框依次出现 → 蓝色像素块逐个释放 → S 路径红色横扫 → 蓝色"LOADING..."字幕带 → 揭幕。
- 切换动画：与网页版 `dsh-theme-marathon` 对齐 —— 9×5 网格 + 路径遮罩，`clip-path: path()` 路径坐标按 `devicePixelRatio` 缩放。
- 反转蓝 logo 闪烁：1.20s 起 0.25s 内单次出现，复用 `assets/boot/invert-blue-pixel.png`。

### 主题与组件
- `client.js` 覆盖 `theme` 服务的 `overrideTokens`（仅改 token，不动 DOM/路由）。
- 发送按钮 (`button._primary`) 取同款绿（`--mar-accent`）作为底色 + 边框，禁用态同样生效。
- 左侧栏的新会话项：hover 时绿色块亮起，选中态取 `--mar-accent`，未选中项不染色。
- 设置面板：进入瞬间 5×5 马赛克铺设 + 2px 边框；任务板：每选项板 + 4 个 reticle + 2px 边框 1-2-4-3 顺序登场。
- 菜单板项：`--mar-bg-void` 矩形与 `--dsw-default-tab` 对比鲜明。

### 工程质量
- `npm run build` → `npm run check`（103 项静态断言）+ `npm test`（101 项 jsdom）+ `npm run verify:*`（patch 23 / auto 47）全过。
- `shell-patch/` 的所有路径都做 SHA256 校验、Pickle 头字段、`process.noAsar` 兜底，verbatim 字节比对。
- `lib/asar.cjs` 自己解包/重打包，结果与源文件**逐字节相同**。
- 升级路径：`revert.cjs` + `apply.cjs`，**不再就地升级阶梯**（旧版会留下重复的 handler）。
- `.gitignore` 屏蔽 5 个 .bak 调试快照、`preview.html`、`auto-apply.log`、`assets/screenshots/` 等开发期遗留。
- `package.json` 加 `repository` / `bugs` / `homepage` 指向 `github.com/ALPDM00/dsh-theme-mls-desktop`。

### 与网页版的边界
- 本包是 `dsh-theme-marathon`（网页版）的桌面专版；视觉一致，差异在启动那一刻。
- 不同时启用两者 —— 同时挂载会重复注入启动覆盖层。
- 共享同一套 `mar-` 命名空间。
