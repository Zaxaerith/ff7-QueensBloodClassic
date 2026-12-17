# Queen’s Blood Classic

<p align="center"><img src="docs/media/banner.svg" alt="Queen's Blood Classic" width="100%"></p>

<p align="center"><strong>以 1997 年 FFVII 经典蓝窗风格重新诠释 Queen’s Blood 卡牌玩法。</strong></p>

<p align="center">
  <a href="https://github.com/Zaxaerith/ff7-QueensBloodClassic/releases/latest"><img alt="Latest published release" src="https://img.shields.io/github/v/release/Zaxaerith/ff7-QueensBloodClassic?style=flat-square"></a>
  <a href="LICENSE"><img alt="Code license: GPL-3.0-only" src="https://img.shields.io/badge/code%20license-GPL--3.0--only-506779?style=flat-square"></a>
  <img alt="Web browser" src="https://img.shields.io/badge/platform-Web-287ca3?style=flat-square">
  <img alt="Windows x64" src="https://img.shields.io/badge/Windows-x64-0078D4?style=flat-square">
</p>
<p align="center"><a href="https://github.com/Zaxaerith/ff7-QueensBloodClassic/releases/latest"><strong>下载 Windows 版</strong></a> · <a href="https://github.com/Zaxaerith/ff7-QueensBloodClassic/releases">发行记录</a> · <a href="https://github.com/Zaxaerith/ff7-QueensBloodClassic/issues">反馈问题</a></p>
<p align="center">166 张卡牌定义（含衍生卡） · 世界巡礼 · 竞技场 · 谜题 · 经典蓝窗</p>

当前源码为 v1.9.0 候选体验；上方动态徽章显示已正式发布的版本。

---

[English](README.md)

这是受 Queen’s Blood 启发的非官方开源单机卡牌游戏。当前版本 **1.9.0** 提供扩展后的完整 Classic 候选体验。

## 功能

- 血之猎人数据分析仪表盘（`player-analytics.ts`）：生涯总览、各模式胜率、核心王牌统计、可分享名片导出与自定义规则断点续战恢复（`match-archive.ts`）。
- 竞技场选秀模式（`arena-draft.ts`）：15 轮 3 选 1 构筑 15 张卡组，挑战 7 胜 / 3 败阶梯对手。
- 自定义规则词缀（`custom-rules.ts`）：在自定义单人对局中自由配置开局阵地、行加成与规则词缀。
- Blood Crawl 2.0 肉鸽模式：三幕分支魔晄地图、30 种五色魔晶石遗物与 Mastering 精通升级、魔晄吉尔商店、Heat 0–3、无尽深渊模式、卡牌与遗物选秀、篝火和金碟事件。
- AI 复盘教练（`replay-coach.ts`）：在回放中提供逐手胜率/估值曲线、失误与错杀检测以及反事实最佳着法推荐。
- 每日血战试炼（基于日期种子的每日词缀挑战与连胜纪录）及 4 节交互式新手教学。
- 40 项奖杯成就展示（含白金奖杯、历史进度同步与实时解锁提示）及 17 项荣誉外观（4 项默认 + 13 项可解锁卡背、牌桌、边框与徽章，支持纯 CSS FrameUI v3 样式及可选本地像素贴图）。

- 3×5 棋盘、145 张编号卡牌定义、21 张衍生卡、8 套预设流派卡组、Deck Builder 等级曲线与机制分析、紧凑 `QBC1-` 牌组分享码，以及卡牌详情母卡 ↔ 衍生 Token 双向实时预览链接。
- 三档 Bot、横跨 9 大区域的全部 33 名世界巡礼对手（含 6 名赤红血守护者 Keepers of the Cruor，支持地区筛选栏）、Rank 1–12 血之猎人段位档案、暗影血女王，以及键盘和手柄操作。
- 第八神罗丸游轮锦标赛（5 轮淘汰赛 + 赤红十三特邀表演赛）、金碟奇想广场（6 关特殊规则挑战与 3 档跨轮生存赛）。
- 实时悬停落子预览（行/总分差与摧毁准星预警）、1997 FF7 经典战斗跳字、像素碎裂摧毁特效、经典 FF7 蓝窗赛前/赛后对话与可选 PS1 CRT 扫描线滤镜。
- 11 种界面语言、FrameUI v3（1997 FF7 OG 经典蓝窗 × Rebirth 牌桌统一）与 Web Audio 程序化合成 PS1 风格音效（SFX）。
- 可选的本地 BGM 播放、音量与静音设置；仓库不含音乐文件。
- Card Carnival 包含 22 关 Classic 候选谜题及谜题工坊，支持 DFS 可解性验证与 `QBP1-` 分享码。
- 可选生涯收藏模式可通过世界挑战者、Boss、锦标赛、卡牌嘉年华和金碟挑战解锁全部 145 张编号卡。
- 本地生成支持 166 张卡（145 张编号卡和 21 张衍生 Token），替代资源标明来源，3 张水晶 Token 为 PS1 风格程序化生成。

部分复杂卡牌互动仍属于候选规则。#066 Two Face 的反馈行为和 #134 J-Squad 细节仍待对照原作核验。

## 浏览器运行

安装 Node.js 22.12 或更新版本，然后运行：

```sh
npm ci
npm run dev
```

打开 Vite 显示的本机地址。普通 Web 构建无需卡图即可运行，也不含私人生成图片。

## 本地生成并导入私人卡图

请自行准备合法取得的 FF7 Original PC 游戏资源。仓库包含 145 张编号牌与 21 张衍生牌（共 166 个 ID）的本地生成路线，但不含原版游戏档案、提取模型或纹理，也不含生成后的私人卡图。已接受的 M9 美术库覆盖全部 166 个 ID，仍为私人资料。其美术来源包含原版游戏资源、相近替代、原版资源与同人原创组件组合，以及同人原创模型；这些图片和源素材均不在本仓库中。请按[本地生成指南](docs/LOCAL_ART_GENERATOR.md)操作，再将你自己生成的 Art Pack 导入桌面版或浏览器。公开生成器不保证复现私人美术库的精修效果。

## Windows 桌面版

仓库包含桌面宿主和[构建说明](desktop/README.md)。云端构建的 Windows 发行包可从 [GitHub Releases](https://github.com/Zaxaerith/ff7-QueensBloodClassic/releases) 下载。已发布构建尚未完成独立干净 Windows 虚拟机兼容认证。

## 构建与检查

```sh
npm ci
npm run check
npm test
npm run build
```

另见[玩法与当前限制](docs/GAMEPLAY.md)、[本地音乐设置](docs/LOCAL_AUDIO.md)、[Art Pack v1 契约](docs/ART_PACK_CONTRACT.md)和[第三方来源说明](THIRD_PARTY_NOTICES.md)。

## 许可证与项目说明

项目源码采用 GPL-3.0-only，见[许可证](LICENSE)。本项目是非官方同人作品，与 Square Enix 无关联，也未获其认可。Final Fantasy VII 及相关名称和素材归其各自权利人所有。GPL 仅覆盖本仓库源码，不授予第三方游戏素材或角色的权利。
