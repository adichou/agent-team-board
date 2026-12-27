# 设计 — BUG-20261225-004 设置模块中的模块开关改为特性开关

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261219-004（该单标题与概念口径是「发布模块的**特性开关**」，但其确认规格 SPEC-04 正文与界面设计节把设置分区命名为「**模块开关**」，英文词条据此另造 Module flags；实现提交 d4c23af2b 照规格落地，造成分区标题叫「模块开关」而同一面板内说明写「发布模块特性开关」的同屏分叉。来源单据经 `atb show REQ-20261219-004` 核验真实存在，状态 merged。）

## 根因分析

**命名在需求内部就已经分叉，实现照规格落地后固化。** REQ-20261219-004 的需求标题、背景与痛点通篇用「特性开关」（Feature Flag），但 SPEC-04 与界面设计节写的是「设置页新增『模块开关』分区」——同一份确认文档里两种叫法并存，实现按 SPEC-04 的字面落地：

- `scripts/web/app.js` `f_paintSettingsView`：左栏第八入口按钮文本「模块开关」（约 8465 行）；
- `scripts/web/app.js` `f_moduleFlagsSettingsHtml`：面板标题 `<h4>模块开关</h4>`（约 245 行）；
- `scripts/web/i18n.js`：词条 `'模块开关': 'Module flags'`（约 2427 行）——而同一需求自己写的面板说明「发布模块特性开关。…」沿用了「特性开关」叫法，于是同屏分叉。

术语坐标系里还有一层：REQ-20261211-007（需求特性开关）已在产品里确立「特性开关」叫法与英文词条 `'特性开关': 'Feature flags'`（增加 / 去掉特性开关按钮、版本计划创建面板提示区、合回登记机制），Module flags 是产品里的第二套译名，没有其他使用点。

**上下文调用链（步骤四核对留痕）**：文案产生点仅上述两处（app.js 渲染 + i18n.js 词典）；英文经 i18n 运行时翻译层按「中文原文为键」全文匹配渲染，改中文名后自动落到既有「特性开关」词条，无需新增词条。消费方反查：全仓检索「模块开关」，用户可见命中仅上述三处；测试侧 5 个文件断言该文案（build-flag-beta、build-flag-default、project-dirs-panel、settings-homepage-offline、settings-layout）；根产品文档（README / GUIDE / CHANGELOG / FEATURES / AGENTS / DESIGN 及语言变体）0 命中；aria-label、快捷键帮助、悬停提示均无。**无其他使用点存在同类问题，不扩大改动范围。**

## 方案

**纯文案修订**——用户可见的中英文文案改名，内部标识与行为零改动：

1. `scripts/web/app.js`：
   - `f_moduleFlagsSettingsHtml`：`<h4>模块开关</h4>` → `<h4>特性开关</h4>`；
   - `f_paintSettingsView`：左栏入口按钮文本「模块开关」→「特性开关」（`data-panel="settings-modules"` 不变）；
   - 两处函数的当前事实注释同步（历史登记注记保留修订前原文）。
2. `scripts/web/i18n.js`：删除词条 `'模块开关': 'Module flags'`（改后无中文原文命中，词条成为死键）；「特性开关」直接复用既有词条 `'特性开关': 'Feature flags'`（约 2069 行，REQ-20261211-007 登记）；REQ-20261219-004 分节注释同步说明复用。
3. 测试修订（分析阶段已完成，清单与依据见 test-cases.md 影响表）：5 个断言旧文案的用例文件同步选择器 / deepEqual 清单 / 遍历名 / 诊断消息；新增红灯用例文件 `scripts/tests/ui/setting/feature-flag-copy-bug-20261225-004.test.mjs`（2 例，EXPECT-01 / EXPECT-02）。

**明确不改（边界）**：面板 id `settings-modules`、开关选择器 `[data-module-flag="build"]`、存储键 `atb.moduleFlags.build`、函数名（`f_moduleFlagsSettingsHtml` / `f_bindModuleFlagSettings` 等）、CSS 类 `module-flags` 全部不动。理由：①存储键被 REQ-20261219-004 SPEC-05 写入确认规格，改键会丢用户已保存的显式选择；②内部标识不是用户可见文案，不属于本单「改为特性开关」的范围；③约 15 个既有用例以存储键为种子装配，改键将无意义地打断它们。

**开源选型（REQ-20260909-015）**：本单为纯文案修订，不引入任何依赖，不创建 licenses.md。

## 风险与边界

- **用户显式选择不受影响**：存储键不变，升级后用户保存的「开 / 关」仍生效。
- **i18n 优雅降级**：旧词条删除后，若未来代码再出现中文原文「模块开关」，未命中词典将保持中文显示，无副作用；本次改名后全仓不再有该原文的显示点。
- **历史存档不回改**：REQ-20261219-004 条目目录内的 README / test-cases / ui-demo.html 记录的是当时交付口径（其 SPEC-04 确实写的是「模块开关」），如实保留；本产品根文档无「模块开关」字样，无文档同步面。
- **测试波及面已反查**：断言文案的 5 个文件全部修订（详见 test-cases.md 影响表，含修订前后红绿状态）；仅引用存储键 / 面板 id 的用例（settings.test.mjs 15 例、site-nav、site-layout、layout-req、project 等）不受影响，以 settings.test.mjs 交叉验证绿留证。
- **解读口径风险**：本单把标题解读为「只改用户可见文案」；若人工核对时认为需要连内部命名一并改，属范围扩大，应退回分析补充规格，不在开发阶段自行扩大。

## 实施记录（开发阶段，BUG-20261225-004）

本轮按上文方案落地纯文案修订，只改用户可见文案与当前事实注释，内部标识与行为零改动：

- `scripts/web/app.js`：面板标题 `<h4>模块开关</h4>` → `<h4>特性开关</h4>`（`f_moduleFlagsSettingsHtml`）；左栏第八入口按钮文本 →「特性开关」（`f_paintSettingsView`，`data-panel="settings-modules"` 不变）；两处函数及 `f_bindModuleFlagSettings` 的当前事实注释同步注明改名，`f_paintSettingsView` 内「REQ-… 起」历史登记注记按方案保留修订前原文。
- `scripts/web/i18n.js`：删除死键 `'模块开关': 'Module flags'`；分节注释改为注明复用 REQ-20261211-007 既有词条 `'特性开关': 'Feature flags'`；`'发布模块'` 与开关说明词条原样保留。
- 测试侧沿用停放现场（上一轮已提交的 5 个既有用例文件修订 + 新增红灯文件 `feature-flag-copy-bug-20261225-004.test.mjs`），本轮未再改任何测试。
- 验证（工作区实测，2026-12-25）：`npm run lint` 0 错误 0 警告；关联用例全绿——新文件 2/2、build-flag-beta 2/2、build-flag-default 4/4、project-dirs-panel 4/4、settings-homepage-offline 3/3、settings-layout 4/4，settings.test.mjs 15/15 交叉验证（存储键契约不受影响）。新增界面用例稳定性复核：单跑循环 5 轮全绿，与 ui/setting 同族 4 文件并行一次 28/28 全绿。
