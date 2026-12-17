# 安装与排错

> 这一页原本是 README 里的一节，为公开仓库拆出来独立成页；内容与主线一致。
> 返回 [README](../README.md)。

---

## 〇、如果你让 AI 代装（在 DSH 会话里）

越来越多的人是**把仓库链接丢给自己的 AI，让它装**。下面这张表是 2026-10-11 在
「从 GitHub 取包 + 手工拷」这条路上的实测：五道墙，其中两道是结构性的。
**首个 npm 发布版本是 0.6.13**（见第一节）：发布之后让插件管理器按包名安装即可，
第 ①、⑤ 道墙不再存在；发布之前（registry 上 404）或只能从 GitHub 取包时，下表用来排错。

| # | 关卡 | 实测结果 | 属于谁 |
| --- | --- | --- | --- |
| 1 | 拿到仓库 | `web_fetch` 抓 `github.com` / `raw.githubusercontent.com` 报 `resolves to a non-public IP address` | 网络环境 |
| 2 | 调用 `dsh` | 命中 `dsh.ps1`，默认执行策略报 `无法加载文件…禁止运行脚本`（`npm.ps1` 同理） | 环境 / 写法 |
| 3 | `dsh plugin --profile desktop add …` | **被闸门拒绝，exit 1**（详见第二节） | 宿主闸门 |
| 4 | 手工补 `bundles`（手工路径第五节；插件管理器会自动写） | **`EPERM: operation not permitted`** + `[sandbox: file access denied under workspace-write mode]` | 会话沙箱 |
| 5 | 取包本体 | `git clone` → `schannel: AcquireCredentialsHandle failed: SEC_E_NO_CREDENTIALS` | git 后端 |

第 3 与第 4 是致命的：走手工路径时，本文第五节说「手工路径必需」，
而**第五节恰恰是最先死的一步**（AI 的会话沙箱写不了 `$DSH_HOME`），
死的时候报的还是与插件无关的 `EPERM`。走插件管理器就没有这两步。

### 唯一走得通的取包通道：node 抓 codeload tarball

关键对比：**git 的 schannel 建不起 TLS，但 node 自己的网络栈是好的。**

```bash
# node 能连通 registry（0.6.13 起对本包返回 200 = 已发布；404 = 还没发布 / 网络不通）
node -e "fetch('https://registry.npmjs.org/dsh-theme-mls-desktop').then(r=>console.log(r.status))"

# 所以直接抓 GitHub 的 tar.gz（走镜像绕开 github.com 直连）：
node -e "
  fetch('https://gh-proxy.com/https://codeload.github.com/ALPDM00/dsh-theme-mls-desktop/tar.gz/refs/heads/main')
    .then(r => r.arrayBuffer())
    .then(b => require('fs').writeFileSync('mls.tar.gz', Buffer.from(b)))
"
tar -xzf mls.tar.gz     # 实测 454,892 字节，解出 44 个文件 / 1,188,203 字节，与仓库一致
```

⚠️ **`web_fetch` 顶不上这条路**：它只返回解码后的文本，`.png` / `.otf` 这类二进制资产拿不到，
而本主题的启动图和字体全在其中。**tarball 是 AI 侧唯一能完整落地的通道。**

### 权限：第 ② ③ 步注定要离开会话沙箱

会话沙箱默认只让写会话工作区，而 `$DSH_HOME` 在它外面。所以：

- 把包装进 `$DSH_HOME/profiles/desktop/node_modules/` —— 需要授权；
- 改 `$DSH_HOME/profiles/desktop/package.json` 的 `bundles` —— 需要授权；
- 打 `app.asar` 壳补丁 —— 需要更大授权，改的还是正在运行的壳。

**AI 卡在 `EPERM` 上不是它做错了，是缺一次用户批准。** 看到 `EPERM` / `file access denied`
就该停下来问用户，而不是换个写法硬闯。

### 顺带一条：别用 `pnpm add <这个 tarball URL>`

2026-10-11 实测，插件管理器把依赖写成
`dsh-theme-mls-desktop@https://gh-proxy.com/https://codeload.github.com/…/tar.gz/refs/heads/main`
之后，pnpm 反复报：

```
[WARN] GET https://gh-proxy.com/…/tar.gz error (ERR_PNPM_TARBALL_INTEGRITY). Will retry in 10 seconds.
[WARN] GET https://gh-proxy.com/…/tar.gz error (ERR_PNPM_TARBALL_INTEGRITY). Will retry in 1 minute.
dsh: pnpm printed nothing for 600000ms and was terminated
```

镜像来回重打包，字节不稳定 → 校验和对不上，最后卡满 10 分钟被终止。
**要装 tarball 就自己 `tar -xzf` 解进 `node_modules`（第四节路径），别把它当 pnpm 依赖 spec。**

### 本地开发用 `link:`

改本机代码时，profile 里写 `link:D:/PythonCode/ma/dsh-theme-mls-desktop213` 最省事：pnpm 只建
链接，改完 `npm run build` 后重启就能看到。注意 `link:` 依赖**不跑生命周期脚本**，
所以壳补丁只能靠插件加载时的钩子兜底（见第六节）。

---

## 一、npm registry 安装（0.6.13 起，推荐）

本包已发布到 npm：包名 **`dsh-theme-mls-desktop`**。先确认 registry 上有它：

```bash
npm view dsh-theme-mls-desktop version
# PowerShell 执行策略拦 npm.ps1 时用 npm.cmd
```

### 走插件管理器（唯一能一键更新的路）

设置 › **插件**（插件管理器）→ 安装 → 包名 `dsh-theme-mls-desktop`；在 DSH 会话里也可以
用 `plugin_manager` 工具的 `install_bundle`（`target` = 包名）。插件管理器安装时会：

- 用 pnpm 把包装进 profile，并**把包名写进 `dsh.profile.bundles` 后启用**
  —— 不需要再按第五节手工补；
- 尽量通过 HMR 立刻应用；`postinstall` 被 pnpm 拦下（`ERR_PNPM_IGNORED_BUILDS`）也没关系，
  壳补丁还有「插件加载时的钩子」兜底。

**更新**：插件管理器会列出该包比当前新的已发布版本；选中目标版本点更新即可。它先用
`pnpm view` 校验目标版本（存在、声明 `dsh.bundle`、兼容当前 DSH），再原地替换，
**装失败会回滚到旧版本**。更新完重启桌面端（壳补丁 revision 变了时见第六节）。
想钉死某个版本就装 `dsh-theme-mls-desktop@0.6.10` 这种精确版本。

> 主题设置页 nav 上的「可更新」小圆点 / 横幅也会读 npm 的 `latest`，给下面这条
> 「npm pack + 手工拷贝」的路兜底；它只提示，不自动安装。

### 不走插件管理器：npm pack 再手工拷

npm 的 tarball 字节稳定，比 GitHub 镜像可靠（镜像重打包会让 pnpm 的完整性校验来回失败）：

```bash
npm.cmd pack dsh-theme-mls-desktop@latest   # → dsh-theme-mls-desktop-0.6.13.tgz
tar -xzf dsh-theme-mls-desktop-0.6.13.tgz
# 把解出来的 package/ 内容拷进
#   <DSH_HOME>/profiles/desktop/node_modules/dsh-theme-mls-desktop
# 再按第五节手工补 bundles
```

这条路的包与 registry 上的完全一致，但 profile 里没有「registry 来源」记录，
插件管理器不会替它做一键更新 —— 下次更新只能重新 pack + 覆盖 + 重启。

---

## 二、先看这一节：`dsh plugin` 未必给你走

`@deepseek-ai/dsh/lib/bin.js` 里对 `profile === "desktop"` 有一道闸门：

```
error: profile "desktop" is managed exclusively by the Electron application
```

**这道闸门同样挡在 `plugin` 子命令前面。** 桌面端自带的那份 dsh（0.2.0-rc.2）里它是这样写的：

```js
plugin.requiredOption("--profile <name>", ...).action((args, options) => {
  if (options.profile === "") program.error('error: --profile needs a name');
  if (!manageDesktopProfile) rejectElectronProfile(plugin, options.profile);
  ...
});
```

`manageDesktopProfile` 是 `runCli(options)` 的**函数参数**，默认 `false`；它的注释写明用途是
「permit Desktop's installed carrier to manage its reserved profile's plugins」—— 那扇门只留给
桌面端自己的载体进程。**随包发布的代码里没有任何地方把它设成 `true`**：2026-10-11 扫过
`app.asar` 里 296 个非 `node_modules` 的 `.js/.cjs/.mjs`，没有一处引用它。

npm 全局装的那份（0.1.5-rc.1）更干脆 —— `rejectElectronProfile(plugin, options.profile)` 是
**无条件**调用的，连这个参数都没有。

所以「只有 `dsh plugin` 一条路放行」这个说法**不成立**。按 dsh 构建实测：

| 你手上的 dsh | `dsh plugin --profile desktop add …` | `--profile desktop --dump-config` |
| --- | --- | --- |
| 桌面端自带 0.2.0-rc.2 | ❌ 被闸门拒绝 | ❌ 被闸门拒绝 |
| npm 全局 0.1.5-rc.1 | ❌ 被闸门拒绝（无条件） | ❌ 被闸门拒绝 |
| 不带闸门的老构建（实测 0.1.1-rc.2） | ✅ 转发给 pnpm | ✅ |

手边没有不带闸门的构建也没关系 —— 走「三、全手工安装」，效果一样。
**无论走哪条路，第「四、补 `bundles`」都是必需的。**

---

## 三、CLI 路径（手上那份 dsh 不带闸门时）

```bash
# ① 装插件本体（依赖、shell-patch/、client.js 全跟着进）
dsh plugin --profile desktop add github:ALPDM00/dsh-theme-mls-desktop
```

⚠️ **这个命令很可能以退出码 1 结束，而依赖其实已经装好了。**

pnpm 11 对没写进 profile 的 `pnpm-workspace.yaml` → `allowBuilds` 白名单的依赖，
**不跑它的生命周期脚本**，并报：

```
[ERR_PNPM_IGNORED_BUILDS] Ignored build scripts: dsh-theme-mls-desktop@…
Run "pnpm approve-builds" to pick which dependencies should be allowed to run scripts.
```

`dsh` 会把 pnpm 的非零退出码原样透出（`dsh: pnpm failed in profile directory …`）。
但这时去看 profile：`dependencies` 已经有了、`pnpm-lock.yaml` 已更新、`node_modules` 里
也能看到包。**唯一被拦下的是 `postinstall`** —— 也就是壳补丁那一步。

⚠️ 如果 `pnpm-workspace.yaml` 的 `allowBuilds` 里留下的是一行
`…: set this to true or false`（pnpm 的待决占位符），说明 `pnpm approve-builds` 从没被走完，
`postinstall` 一次都没跑过 —— 这不影响主题，只影响壳补丁的"装完即生效"。

想让它真的跑起来（装完第一次启动就带壳效果），二选一：

- 把包名加进 profile 的 `pnpm-workspace.yaml` → `allowBuilds`；或
- 在 profile 目录跑一次 `pnpm approve-builds`。

没放行也不会坏：`shell-patch` 还有第二条自动路径（插件被加载时的钩子）兜底，
见「五、桌面壳补丁」。

---

## 四、全手工安装（不依赖任何 CLI）

profile 启动时真正需要的只有两样东西：**能在 `node_modules` 里解析到本包**，
以及 **`dsh.profile.bundles` 里有它**。任何能达成这两件事的做法都可以。

```bash
# ① 把包装进 profile 的 node_modules
#    —— 仓库内容直接解压拷进去，或者用任意包管理器往 profile 目录装都行
<把 dsh-theme-mls-desktop 放到> $DSH_HOME/profiles/desktop/node_modules/dsh-theme-mls-desktop

# ② 补 bundles（见下一节）
```

---

## 五、补 `bundles`（手工路径必需；插件管理器会自动写）

⚠️ **手工路径（`dsh plugin add` / 拷目录）不会替你挂载插件 —— 装完必须再手工补一行 `bundles`。**

> 走插件管理器安装的话**跳过本节**：它在安装成功后会调用 `selectBundle()`，把包名写进
> `dsh.profile.bundles` 并启用（见第一节）；只有「CLI 转发 pnpm」和「手工拷目录」两条路
> 才需要下面这一步。

这不是配置习惯问题，是 desktop profile 的代码路径决定的。0.2.0-rc.2 的
`@deepseek-ai/dsh/lib/plugin-BGnVfe_D.js` 里，分支长这样：

```js
const result = profile === "desktop" ? await withFileLock(join(dir, "package.json"), async () => {
  requireDesktopProfile(dir);
  return runProfilePnpm(context, args, options);     // ← 把参数原样交给 pnpm
}, { waitMs: 12e4 }) : await runPluginCommand(context, args, options);
```

**desktop 分支只做一件事：把参数转发给 pnpm。** 于是 CLI 会写 `dependencies`、更新
`pnpm-lock.yaml`、在 `node_modules` 里建好链接 —— 全绿，**但 `bundles` 一行不加**。
而 `bundles` 才是 profile 启动时真正拼进来的层列表。

> 早期构建的机制与现在不同：0.1.1-rc.2 的 `plugin-9h8shc4d.js` 里有一个 `reconcilePlugins`，
> 它在 0.2.0-rc.2 里已经不存在。但**不管哪一代，实测结果一致**：desktop profile 不会被写
> `bundles`。

症状因此极具迷惑性：命令成功（或"失败"于 ignored-build）、lockfile 一致、`node_modules`
里能看到包，插件却完全不生效。

> 2026-10-11 复现：用不带闸门的 dsh 装完，`dependencies` 与 `pnpm-lock.yaml` 都已指向本包、
> `node_modules/dsh-theme-mls-desktop` 已就位（`client.js` 的 SHA-256 与仓库发布内容一致），
> `bundles` 仍然是空的 —— 补上之后 `--dump-config` 才出现本包的层。

所以：**装完去 `$DSH_HOME/profiles/desktop/package.json` 手工补一行**。补完长这样：

```json
"dependencies": { "dsh-theme-mls-desktop": "<装它的方式>" },
"dsh": { "profile": { "bundles": ["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app", "dsh-theme-mls-desktop"] } }
```

补完怎么确认真的挂上了：用**另一个不带闸门的 dsh 安装**去拼一次这个 profile ——

```bash
node <那个 dsh 安装>/node_modules/@deepseek-ai/dsh/lib/bin.js --profile desktop --dump-config
```

会打印拼好的层树，应当在**末尾**看到：

```
# == dsh-theme-mls-desktop
- id: theme-mls-desktop
  name: dsh-theme-mls-desktop
```

注意这行补丁行来自本包的 `cordis.patch.yml`（`insert:` 一条 `id: theme-mls-desktop`），
所以 `bundles` 里写的是**包名** `dsh-theme-mls-desktop`，不是 `theme-mls-desktop`。

> 用比桌面端旧的 dsh 拼时，会多报几条 `entry "ui-chat" not found` /
> `"ui-settings-account" not found`，那是版本差噪声，不影响"本包在不在层里"这个判断。

---

## 六、桌面壳补丁（透明窗口 + 隐藏原生按钮 + 首帧透明 + 启动即最大化）

这一步改的是宿主应用的 `app.asar`，不可能靠"页面里的代码"完成，所以有两条自动路径：

| 入口 | 谁触发 | 时机 |
| --- | --- | --- |
| `postinstall` → `auto.cjs --quiet --lenient` | 安装器跑生命周期脚本时 | 安装期间，**下一次启动就已经生效** |
| `index.js` 的 `scheduleShellPatch()` → 分离子进程跑 `auto.cjs` | 插件被加载时 | 每次启动都会问一次，但已经打过就直接返回 |
| 设置 › 主题设置 › 最末尾「重新安装 / 修复启动动画」 | 用户点击（0.7.5 起） | 任意时候；完成后仍需从托盘完全退出再重新打开 |

第二条是兜底，而且**经常是唯一真正生效的一条**：pnpm 会拦 `postinstall`（见上文
`ERR_PNPM_IGNORED_BUILDS`），`link:` 依赖也**不跑**生命周期脚本。两条都不需要用户知道
`shell-patch/` 的存在。

第三条是给「DSH 更新后再把壳补丁冲掉」准备的：按钮先 `GET /dsh-mls-shell/state`
显示状态（已安装 / 未安装 / 待修复 / 无法识别），点了以后宿主在子进程里运行
`shell-patch/auto.cjs`（旧修订只在 pristine 判据通过时先回滚再重打），完成后页面
会提示从托盘完全退出并重新打开。它只在桌面端、且进程确实跑在安装目录内时可用；
`DSH_THEME_AUTO_PATCH=0` 只关自动钩子，不会拦住这个显式按钮。

补丁**只改三处**（2026-10-11 用游标逐文件比对补丁前后的 `app.asar` 得到）：

| 文件 | 改动 |
| --- | --- |
| `dsh/node_modules/@deepseek-ai/dsh-web-frontend/dist/index.html` | 注入首帧脚本（825 → 3328 字节）：置 `data-dsh-desktop`、把透明与隐藏 caption 移交给主题的 `data-mar-boot`，并保证 15 秒后一定交还窗口 |
| `lib/main.js` | 透明窗口 / 隐藏原生 caption / 启动即最大化 |
| `lib/preload-app.cjs` | 暴露 `window.dshDesktopBootChrome` 桥 |

### 手工打补丁

```bash
node node_modules/dsh-theme-mls-desktop/shell-patch/auto.cjs --app "<桌面端安装目录>"
node node_modules/dsh-theme-mls-desktop/shell-patch/auto.cjs --check --app "<桌面端安装目录>"   # 只看不动
```

⚠️ **`--app` 在目录非标准时是必须的。** `auto.cjs` / `target.cjs` 的自动发现顺序是：

1. `--app` / `DSH_THEME_APP`（显式指定，是断言 —— 指错了就直接报错，不会退而求其次）；
2. 桌面端泄漏给它子进程的环境变量（`DSH_DESKTOP_NODE_EXECUTABLE`、`DSH_DESKTOP_EXECUTABLE`）；
3. `process.execPath`；
4. 上一次成功解析写下的缓存 `shell-patch/.target.json`；
5. 平台常规安装目录（`%LOCALAPPDATA%\Programs`、`Program Files` 等）。

2、3 只有**跑在桌面端内部**时才存在。所以在一个普通 shell 里手工跑，若缓存还没写过、
安装目录又不是常规位置，就会得到 `state: unresolved` 与一串"找过这些地方"的列表 ——
**它找不到你的壳，不是你的壳有问题**，加 `--app` 即可。

它的行为边界（都写在 `shell-patch/auto.cjs` 的头注释里）：

- **不打无准备的补丁**：只有在壳确实是原装（`unpatched`）时才动手；已经是本修订就
  一个字节都不碰；
- **旧修订：先证明，再自动修**：盘上是**上一版**补丁时，`auto.cjs` 会比较当前
  `app.asar` 与 pristine 备份（逐文件大小 + SHA-256）。只有**除本插件三个补丁文件外
  完全一致**时才会自动 `--repair`（等价于只替换我们自己的旧块，不会丢第三方改动）；
  任何别的差异都保持只报告，`--repair` 仍是显式选项。`--no-auto-repair` /
  `DSH_THEME_AUTO_REPAIR=0` 可关掉自动修复；
- **不同时打**：`shell-patch/.auto-apply.lock` 挡住并发（安装器的钩子 + 加载钩子）；
- **不在别人家里动手**：钩子路径要求本进程确实跑在那个安装目录**里面**才会自动执行 ——
  同机器上另开一个 `dsh web` 会话不会去改桌面端的包；
- **不阻塞启动**：补丁要解包+重打包 100 MiB 量级，所以走**分离子进程**；
- **不在宿主进程里留下痕迹**：`index.js` 在 **DSH 宿主进程内部**加载 `shell-patch/`
  只做只读探测，绝不改任何进程级状态（尤其 `process.noAsar`，见
  [docs/SHELL-PATCH.md](SHELL-PATCH.md) 的复盘）；
- **不会让安装失败**：`--lenient` 下任何情况都退 0，日志写进 `shell-patch/auto-apply.log`；
- **总开关**：`DSH_THEME_AUTO_PATCH=0` 关掉全部自动行为，只剩手动的 `npm run patch`。

首次安装的时序：`postinstall` 跑到了 → 第一次启动就有全部效果；没跑到（pnpm 拦了、或
`link:` 装法）→ 第一次启动时钩子打好补丁，**再启动一次**才看得到（因为被改的那个壳
正在运行中）。

**升级时检查一次 revision**：补丁集本身也会变（例如 0.5.4 改了 caption 一处语义，
2026-11-16 为 rc.3 补了透明保护，`lib/main.js` 的 `patch-revision` 变成
`e5bab1a100d5`）。升级后先跑
`node shell-patch/auto.cjs --check`：

- 显示 `already patched (this revision)` → 不用做任何事，重启桌面端即可；
- 显示 `STALE`（盘上是上一版补丁）→ 先看 `auto.cjs` 自己的输出：归档除本插件
  补丁文件外与 pristine 备份一致时，它会在安装 / 加载钩子里**自动 repair**，不用
  手动跑；只有当它报告 `auto-repair skipped: ...`（说明 `app.asar` 里还有别的改动）
  时才需要手动 `node shell-patch/auto.cjs --repair`（会连带丢掉对 `app.asar` 的
  其它手改，确认没有手改再跑），然后重启桌面端。

**pnpm 10+ 报 `ERR_PNPM_IGNORED_BUILDS: dsh-theme-mls-desktop`**：pnpm 默认不执行
依赖的 `postinstall`，所以"安装时就打壳补丁"这一步被跳过 —— 这不是装坏了，主题照常
加载。0.7.4 起运行时的 `index.js` 钩子连 `STALE` 也会交给 `auto.cjs` 的安全判据
（见上一条），所以**下一次启动**会自己补上陈旧补丁；想让它在安装当下就执行，在该
profile 目录跑 `pnpm approve-builds`（勾选 `dsh-theme-mls-desktop`），或直接
`node shell-patch/auto.cjs`。

**页面看起来坏了（空白 / 把自己的 JS 当正文渲染）时**，先跑只读体检，别急着回退：

```bash
node node_modules/dsh-theme-mls-desktop/shell-patch/doctor.cjs --app "<桌面端安装目录>"
node node_modules/dsh-theme-mls-desktop/shell-patch/doctor.cjs --json --out doctor.json   # 贴进 issue 用
```

它不写任何文件，逐个报告三个目标文件的大小 / SHA-256 / 修订 / 文档结构，跟 pristine `.bak`
的第一处差异字节（带上下文），以及归档里 `index.html` 的字节数 —— 桌面的产品页只会比它
多 72 B；如果你在 `/` 抓到的文档远大于这个数，多出来的部分是 Host 在服务时拼进去的插件
注入行，不在 `app.asar` 里（那种情况请把 `doctor --json` 的输出和插件清单一并贴到 issue）。

---

## 七、装完能拿到什么

补丁本身是可选的，行为契约见 [docs/SHELL-PATCH.md](SHELL-PATCH.md)。

| 效果 | 靠什么 | 装插件即有？ |
| --- | --- | --- |
| 主题配色 / 组件样式 | `client.js` | ✅ |
| 冷启动绿鲸鱼动画 | `client.js` + `assets/` | ✅ |
| 窗口真透明（能看到桌面） | `shell-patch` 改 `lib/main.js` | ✅ 自动（每台机器各自打一次） |
| 启动期间隐藏右上角三个按钮 | `shell-patch` 改 `lib/main.js` | ✅ 同上 |
| 首帧就不黑屏 | `shell-patch` 改打包的 `dist/index.html` | ✅ 同上 |
| 启动即最大化 | `shell-patch` 改 `lib/main.js` | ✅ 同上 |
| 插件确实被挂载 | `profiles/desktop/package.json` 的 `bundles` | ❌ 安装/启用动作本身 |

> **取包后先验一下素材文件名。** `assets/factions/` 下必须是这七个：
> `马拉松LOGO.svg`、`赛博艾克米.svg`、`阿拉克尼.svg`、`纽卡洛里.svg`、`米达.svg`、
> `特莱克斯.svg`、`关口.svg`（正常 UTF-8 文件名）。看到乱码名或数量不对，那不是包的问题，
> 是取包 / 解压通道没走 UTF-8：用 GitHub 官方 zip 或 tarball 重取，或者先
> `git config --global i18n.logOutputEncoding utf-8`、`git config --global core.quotepath false`
> 再 clone，并用 UTF-8 代码页解压（`tar -xzf` 或 7-Zip）。`npm run build` 报 `ENOENT`
> 多半就是这一步。
>
> **0.5.4 起构建对文件名免疫**：`scripts/build.cjs` 先按 SVG 自带的 `<title>` 找图，找不到才按字面
> 文件名 —— 所以即使检出把 UTF-8 名字按 ANSI 代码页写坏（`赛博艾克米.svg` → `璧涘崥鑹惧厠绫?svg`），
> `npm run build` 也能过，只在结尾打一行警告提醒去修检出。

---

## 八、两个必须知道的边界

⚠️ **不要同时启用 `dsh-theme-marathon` 和本包** —— 两者是同一套主题的网页/桌面两份，
同时挂载会重复注入启动覆盖层。二选一。

⚠️ 本包的**启动动画**从 2026-10-17 起有自己的开关了（设置 ›「主题设置」› **启动动画**，
默认开）。它**只在下次冷启动生效** —— 揭幕发生在设置页能打开之前，所以那一组只有一个开关，
连说明行都没有（用户当天要求删掉那句）。要彻底不加载就仍然只能停用插件；停用/启用已做过回归
（卸载/重挂载回归）。这里说的**不是**设置里的「主题设置」页 ——
那一页有「背景动画」独立开关（默认关闭）+ 浅色 / 深色 / 跟随系统底盘三选一（与「通用设置 → 外观」双向同步）+ 「主题色」七个色块
（七选一的 UI 强调色，默认 `#C0FE04`）+ 「启动动画」/「任务完成动画」/「每轮 Token 结算」三个独立开关。
前两组与网页版共用同一份底盘设置，「主题色」「启动动画」这两组（2026-10-11 / 2026-10-17 起）
目前只有桌面版有。

---

## 九、卸载与残留：为什么"卸载了动画还在放"

先说结论：**卸载会把磁盘清干净，但不会把主题从正在运行的窗口里拔掉 —— 要重载/重启。**

### 卸载后磁盘上是什么样（2026-10-11 实测）

| 检查点 | 结果 |
| --- | --- |
| `profiles/desktop/package.json` 的 `dependencies` / `bundles` | 都没有本包 ✅ |
| `profiles/desktop/node_modules/dsh-theme-mls-desktop` | 已删除 ✅（`link:` 装法只删链接，不动开发目录） |
| 启动时拼出的 `profiles/desktop/cordis.yml` | 没有本包 ✅ |
| `storages/mls-billing-ledger.json`（宿主半的计费账本） | 最后一次写入停在卸载前，之后不再更新 ✅ |

也就是说：**宿主半确实随卸载下线了。**

### 但客户端半还活着

已经注入页面的那一份**客户端代码活在渲染进程里**，卸载动作不会把它从 DOM/JS 里摘走。
于是：宿主半已经不在写账本了，**收尾动画却还照放** —— 一直放到窗口重载。

实测时间线（同一台机器）：

```
03:39:22  账本最后一次写入（宿主半还活着）
03:40:05  桌面端进程启动（此时插件仍装，客户端半被注入页面）
03:42:52  卸载：package.json / cordis.yml / node_modules 全部清干净
03:53:04  又一次 pnpm 操作卡在 tarball 完整性校验，等满 600s 被终止
  之后    「任务完成动画」仍然照放 ← 症状
```

### 处理办法

1. **刷新页面 / 重启桌面端** —— 客户端半才会真正消失，动画随之停止。
2. 重启后若还有动静，那与插件残留无关：`shell-patch` 仍留在 `app.asar` 里。
   它只影响透明 / 原生按钮 / 启动最大化，**不含**收尾动画，`npm run patch:revert` 还原即可。
   判断方法：`npm run patch:check` 只报告、不改动。

### 不影响功能的残留（介意可手删）

- `node_modules/.package-map.json` 与 `pnpm-workspace.yaml` 的 `allowBuilds` 里可能还留着一行
  包名 —— pnpm 的记账文件，**不是"仍然启用"**；
- `node_modules/.removed-<name>-<日期>/` —— 某些卸载路径会把包改名留下而不是删掉，
  它不在 `bundles` 里就不会被加载，但占空间；
- `$DSH_HOME/storages/mls-billing-ledger.json` —— 本主题的计费账本（逐日 / 逐会话 / 逐轮），
  卸载不会删它。
