# 资产政策 —— DSH 主题 · Marathon

> **一句话**：本主题**以**《失落星船：马拉松》(Marathon, Bungie)**为灵感**，
> **不含**任何 Bungie / Marathon 的官方截图、渲染图、音频、模型或受保护字体；
> 启动图形采用 Canvas 绘制，配合鲸鱼标记和四个 SVG 装饰。设置页
> 「主题色」用的七张图形（`assets/factions/*.svg`：六个阵营标记 + 马拉松 LOGO），
> 它们是维护者手绘的矢量重绘，见 §2 与 §3。

## 1. 灵感 vs 抄袭

《Marathon》（Bungie 的游戏）在这里**只作为视觉参考**：配色气质、HUD 语汇、
栅格纪律、故障语言。本插件**不**复现以下任何东西：

- 不使用 Bungie / Marathon 拥有的截图、渲染图、logo 或图标；
- 不含游戏音频、视频、3D 模型；
- 不含提取或再分发的 Bungie 字体；
- 除描述性主题名 `dsh-theme-marathon` 外，不以任何商标名作为产品身份
  （它是给一个无关工具 deepseekHarness 做的、非商业的同人皮肤）。

## 2. 本插件实际随包发布的东西

| 资产 | 来源 | 许可 / 说明 |
| ---- | ---- | ----------- |
| `client.js`（生成物） | 本项目编写 | MIT |
| CSS（调色板 token、品牌点缀、启动覆盖层） | 在 `src/client.template.js` 里程序化生成 | MIT |
| 启动覆盖层 CSS（`src/boot/boot.css`） | 程序化 + base64 内联图；无版权素材 | MIT |
| 启动覆盖层图像（`assets/boot/green-logo.png`、`blue-pixel.png`、`invert-blue-pixel.png`） | 把 DeepSeek 公司品牌标记程序化重绘为 PNG，用于启动转场 | DeepSeek 品牌标记 —— 合理引用；**不是** Bungie / Marathon |
| 启动装饰（`assets/boot/{icon,label,pattern,pm1829}.svg`） | 维护者提供的定位图标、竖排标签、棋盘格和 PM1829 字形 | 构建时内联。启动动画不包含参考视频或桌面截图。 |
| `Maratype.otf` | 启动覆盖层的装饰字体，**由维护者随包分发**，以保证所有人渲染一致 | 见 §3（权利与下架承诺） |
| `assets/factions/*.svg`（马拉松LOGO）与 `assets/swatches/*.png`（赛博艾克米 / 阿拉克尼 / 纽卡洛里 / 特莱克斯 / 米达 / 关口） | 设置页「主题色」那排色块的图案。**维护者手绘并像素化的重绘**：六个阵营符号（PNG 黑字蒙版）+ 默认色那格的马拉松 LOGO（矢量）；构建时（`scripts/build.cjs`）把 PNG 套进 366×237 的 SVG 色板、URL-encode 成 data URI 内联进 `client.js` | 指向 Bungie《Marathon》的符号 —— **合理引用的同人重绘，不是提取自游戏的美术**；与字体同一条下架承诺（见 §3）。想排掉就删 `assets/swatches/` 与 `assets/factions/` 并重新构建（那排色块会退回纯色填充） |
| `assets/icons/*.png`（发送 / 停止 / 浅色 / 深色 / 开关开 / 开关关）与 `assets/run/figure-*.png`（空心 / 实心人形） | 界面控件的像素蒙版，维护者手绘；构建时 base64 内联进 `client.js`，通过 CSS mask / canvas 按主题墨色上色 | MIT（本项目原创） |
| `design-language.md`、`README.md` | 本项目编写的文档 | MIT |

## 3. Maratype 字体与阵营标记 —— 随包分发与下架承诺

`Maratype.otf` 是启动覆盖层用的装饰字体，**由维护者直接放进本仓库随包分发**
（`assets/fonts/Maratype.otf`），这样每个装到这个主题的人看到的启动动画都一致。
插件在构建时（`scripts/build.cjs`）把它以 base64 data-URI 内联，因此运行时不发起任何网络请求。

`assets/factions/*.svg`（马拉松 LOGO）与 `assets/swatches/*.png`（六个阵营标记）同样是
**维护者手绘并像素化的重绘**，在设置页「主题色」里充当七个色块的图案。构建时按
`data-accent` 生成一条规则、URL-encode 成 `data:image/svg+xml` 就地内联，运行时同样
不发起网络请求。`assets/icons/` 与 `assets/run/` 的控件蒙版同理，由构建 base64 内联。

对这两项的共同态度：

- 维护者不对 Maratype 主张任何所有权，也不声称自己签发了它的再分发许可；
  阵营标记是对 Bungie《Marathon》阵营符号的**同人重绘**，维护者同样不主张权利；
- **若你享有其中任何一项的权利并认为这里的再分发不妥**，请在仓库里开 issue，
  维护者会在 14 天内移除它并改发回落方案（见 §5）；
- 移掉字体后**构建照样成功**：`@font-face` 只会解析到回落字体栈 `ui-monospace, monospace`，
  启动覆盖层的版式不受影响（只是字面不同）；
- 移掉阵营标记后**构建照样成功**：那六个色块退回纯色填充（`--sw`），
  默认色 `#C0FE04` 本来就一直是纯色 —— 想自己排掉就删 `assets/factions/`。
- 想自己排掉它：删掉 `assets/fonts/Maratype.otf`（并把它从 `package.json` 的 `files` 里去掉）。

## 4. 发布与市场

提交到 `dsh-market` 时，条目必须声明本主题为 **`type: theme`** 并链接本政策。
审核方应确认：

- 未以 Bungie / Marathon 商标作为商店身份；
- 未打包任何版权媒体；
- 装饰字体的再分发权利由上传者负责。

## 5. 下架

若日后发现某项资产构成侵权，维护者会移除它并改发回落方案。
请在仓库里开 issue；14 天内响应。
