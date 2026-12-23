<h1 align="center">dsh-prompt</h1>

<div align="center">

**中文** · [English](docs/README.en.md)

**将所有重复的Prompt变成模板。**<br>
点击一下即可注入到对话框中。

你的 ⭐ 是我夜空中最亮的星。

*Stop copy-pasting — one click, template in chat.*

[![版本](https://img.shields.io/npm/v/dsh-prompt?label=%E7%89%88%E6%9C%AC&color=2563EB)](https://www.npmjs.com/package/dsh-prompt) [![下载量](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fapi.npmjs.org%2Fdownloads%2Fpoint%2Flast-month%2Fdsh-prompt&query=%24.downloads&label=%E4%B8%8B%E8%BD%BD%E9%87%8F&suffix=%2F%E6%9C%88&color=059669)](https://www.npmjs.com/package/dsh-prompt) [![最近更新](https://img.shields.io/github/last-commit/FeatherHunter/dsh-prompt?label=%E6%9C%80%E8%BF%91%E6%9B%B4%E6%96%B0&color=7C3AED)](https://github.com/FeatherHunter/dsh-prompt/commits/main) [![提交数](https://img.shields.io/github/commit-activity/m/FeatherHunter/dsh-prompt?label=%E6%8F%90%E4%BA%A4%E6%95%B0&color=DB2777)](https://github.com/FeatherHunter/dsh-prompt/graphs/commit-activity) [![期待你参与](https://img.shields.io/badge/%E6%9C%9F%E5%BE%85%E4%BD%A0%E5%8F%82%E4%B8%8E-EA580C.svg)](https://github.com/FeatherHunter/dsh-prompt/issues)

</div>

<div align="center">

## 安装 <sub>INSTALL</sub>

</div>

<div align="center">

前置要求：[DSH](https://www.npmjs.com/package/@deepseek-ai/dsh)（DeepSeek Harness）。

</div>

```bash
# ① 安装 DSH CLI（已装跳过）
npm install -g @deepseek-ai/dsh

# ② 安装 dsh-prompt —— --profile 必填：装进你实际使用的 DSH 入口对应的 profile
#    （装错 profile 等于没装，重启多少次都不会加载）
dsh plugin --profile web add dsh-prompt     # 用自启 web 服务（dsh web）
#     或者
dsh plugin --profile desktop add dsh-prompt   # 用 DSH Desktop 桌面应用
# 锁定最新版更稳（当前 0.4.41）：
dsh plugin --profile web add dsh-prompt@0.4.41 --registry https://registry.npmjs.org
#     或者
dsh plugin --profile desktop add dsh-prompt@0.4.41 --registry https://registry.npmjs.org
```

<div align="center">

安装完成后重启一次DSH。

**👇 装完重启，输入框左侧多出这枚按钮就是成功。**

<img src="assets/readme/01-install-ready.png" width="720" alt="安装成功后输入框左侧的 Prompt 按钮" style="border:1px solid #30363d;border-radius:6px">

</div>

<div align="center">

## 入口一<br>Prompt 按钮

</div>

<div align="center">

鼠标移到输入框左侧的「Prompt」按钮，列表自动展开——官方预置模板和我们自定义的模板都能看到。

**👇 按钮一点，面板长这样。**

点模板右侧的「全文」可以展开阅读，点「收起」折叠。预览不会修改草稿。要插入模板，直接点模板名称。在设置页里，点模板行也能展开全文。

<img src="assets/readme/02-panel-button.png" width="640" alt="Prompt 按钮悬浮面板：范围与标签筛选、模板列表、底栏一键屏蔽预制模板" style="border:1px solid #30363d;border-radius:6px">

点底栏「屏蔽预制模板」后，列表、标签云和智能推荐都会隐藏预制模板，包括最近使用和手动展开的推荐。点「展示预制模板」即可恢复。输入 `/prompt` 或 `/p` 仍可查看全部模板。

不想鼠标划过就展开？点底栏「当前：悬浮触发」（或设置面板里的「触发方式」行右侧按钮），此后只有点击按钮才开合，鼠标偶然划过不再闪烁；按钮变成「当前：点击触发」即是已切过去，再点切回。

</div>

<div align="center">

## 入口二<br>/prompt 触发源

</div>

<div align="center">

只敲一个 `/` 不再列出模板，命令菜单保持干净；敲 `/prompt` 或者 `/p` 才看到全部模板。<br>
`/prompt` 后面继续输入可以缩小范围（如 `/prompt复盘`；不要加空格，宿主遇到空格会关掉菜单）。

**👇 /prompt 看到全部模板。**

<img src="assets/readme/03-trigger-prompt.png" width="640" alt="`/prompt` 触发源：模板名 + 标签 + 正文开头的候选列表" style="border:1px solid #30363d;border-radius:6px">

</div>

<div align="center">

## 设置面板<br>SETTINGS

</div>

<div align="center">

**👇 设置面板提供各种功能。**

<img src="assets/readme/05-templates-gallery.png" width="640" alt="模板一览：设置页中的 24 条预制模板" style="border:1px solid #30363d;border-radius:6px">

</div>

<div align="center">

## 自定义与管理<br>CUSTOM

</div>

换设备或账号时，打开「设置 → 提示词模板 → 自定义模板备份」，点「导出模板」，在新环境点「导入模板」选择保存的 JSON 文件。备份保留名称、正文、标签、文字颜色和描边，不包含预制模板、使用次数、置顶或设备设置。文件含明文提示词，请妥善保管。

导入会跳过重复模板，同名但内容不同的模板会分别保留。文件格式错误时不会写入。若保存中断，可重新导入同一文件。

<div align="center">

**👇 新增自定义Prompt提示词模板：名称、标签、文字颜色、正文 全部可以DIY。**

<img src="assets/readme/06-custom-manage.png" width="560" alt="自定义管理：新增自定义模板弹窗（名称、标签、文字颜色、正文）" style="border:1px solid #30363d;border-radius:6px">

正文会按你写的原样保留：换行都在，包括开头和结尾的空行（只忽略首尾的空格与制表符）。想让插入后的光标停在指定位置，就在正文里放 `{{cursor}}`——只认第一个，其余会被删掉。不带标记时，光标落在插入文本之后；`/prompt` 斜杠插入只去掉标记、不移动光标。插入后按一次撤销，可能先撤销「落光标」那一步（会看到标记文本回来），再按一次才撤销插入。另外，字面 `{{cursor}}` 这串字符本身暂时无法表达——把它写进正文，它就会被当作光标标记。

**👇 文字颜色可以修改，支持文字描边。**

<img src="assets/readme/07-custom-manage-color.png" width="560" alt="文字颜色浮层：60 色可选、默认跟随主题、文字描边开关" style="border:1px solid #30363d;border-radius:6px">

**👇 自定义提示词：可配置文字颜色。**

<img src="assets/readme/02-panel-button-only-custom.png" width="640" alt="Prompt 按钮悬浮面板：预制模板已收起，只显示自定义模板" style="border:1px solid #30363d;border-radius:6px">

</div>

<!-- MORE-START -->
<div align="center">

## 作者的其他作品 <sub>MORE</sub>

</div>

<div align="left">

喜欢这个插件的话，这些可能你也用得上：

**[dsh-mattpocock-skills-deck](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck)** —— 近 30 万 star 的 mattpocock/skills 整套预置好（27 个技能），装好即用。

**[dsh-opencode-palette](https://github.com/FeatherHunter/dsh-opencode-palette)** —— 38 款 opencode 经典配色 + 20+自定义主题 一键换装 DSH。

**[dsh-im-companion](https://github.com/FeatherHunter/dsh-im-companion)** —— 给 dsh-im 加了「助理」和「家」的概念。

**[ilife](https://github.com/FeatherHunter/ilife)** —— ⚠️建设中⚠️爱生活：居家生活套件，记账、运动、饮食、体重、食谱、物品管理、作息规划、备忘录等。

</div>
<!-- MORE-END -->

<div align="center">

## 致谢 <sub>THANKS</sub>

</div>

<div align="left">

有任何问题、建议、想法、IDEA、灵感、随谈：欢迎提交 [ISSUE](https://github.com/FeatherHunter/dsh-prompt/issues)🌹

感谢每一位提交 Issue、PR 与Star的朋友，是你们让这个工具箱一点点变好。万分感谢！🎉🎉🎉🎉🎉🎉🎉🎉🎉

<!-- THANKS-TABLE-ZH-START -->
| 贡献者 | 致敬 | 贡献 |
| --- | --- | --- |
| [@wqzhellohhwy](https://github.com/wqzhellohhwy) | 🌹🌹🌹 | [#146](https://github.com/FeatherHunter/dsh-prompt/issues/146) [#147](https://github.com/FeatherHunter/dsh-prompt/issues/147) [#148](https://github.com/FeatherHunter/dsh-prompt/issues/148) |
| [@zuojinxin](https://github.com/zuojinxin) | 🌹🌹 | [#195](https://github.com/FeatherHunter/dsh-prompt/issues/195) [#196](https://github.com/FeatherHunter/dsh-prompt/issues/196) |
| [@SunWe-success](https://github.com/SunWe-success) | 🌹 | [#194](https://github.com/FeatherHunter/dsh-prompt/issues/194) |
| [@minevery512](https://github.com/minevery512) | 🌹 | [#179](https://github.com/FeatherHunter/dsh-prompt/issues/179) |
| [@kBlankii](https://github.com/kBlankii) | 🌹 | [#178](https://github.com/FeatherHunter/dsh-prompt/issues/178) |
| [@dagangwo](https://github.com/dagangwo) | 🌹 | [#175](https://github.com/FeatherHunter/dsh-prompt/issues/175) |
| [@jheroy](https://github.com/jheroy) | 🌹 | [#165](https://github.com/FeatherHunter/dsh-prompt/issues/165) |
<!-- THANKS-TABLE-ZH-END -->

</div>

---

<!-- CONTACT-START -->
<div align="center">

## 反馈与联系 <sub>CONNECT</sub>

</div>

<div align="center">

👏欢迎提交PR、ISSUE。星星之火可以燎原🔥有任何建议、意见、想法、吐槽、idea都可以进群交流。

<table align="center"><tr><td align="center"><b>飞书群（主）</b></td><td align="center"><b>QQ群（新）</b></td><td align="center"><b>微信群（新）</b></td></tr><tr><td><img src="https://cdn.jsdelivr.net/npm/dsh-featherhunter-plugin-base@0.1.9/data/img/card-feishu.png" width="260" alt="DSH 插件交流群 飞书群二维码" /></td><td><img src="https://cdn.jsdelivr.net/npm/dsh-featherhunter-plugin-base@0.1.9/data/img/card-qq.png" width="260" alt="DSH 插件交流群 QQ 群二维码" /></td><td><img src="https://cdn.jsdelivr.net/npm/dsh-featherhunter-plugin-base@0.1.9/data/img/card-wechat-2026-11-08.png?v=20261108" width="260" alt="DSH 插件交流群微信群二维码" /></td></tr></table>

</div>
<!-- CONTACT-END -->

<!-- STAR-HISTORY-START -->
<div align="center">

![星标增长曲线（双轴）：左轴累计星标，右轴每日新增](https://raw.githubusercontent.com/FeatherHunter/dsh-prompt/main/docs/star-history.svg?v=202611010000)

</div>
<!-- STAR-HISTORY-END -->

