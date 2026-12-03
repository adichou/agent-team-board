## 概览

- 关联提交：6 条（其中纯报告留痕 2 条不计入本报告）
- 开发变更文件：3 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：文件状态、用例增删改与代码差异均相对本轮 AI 开发开始时的工作区（认领时留存基线）；开发前已有且内容未改的测试文件不计开发变更
- 用例总数：1（test-cases.md 登记引用解析到的现存用例）· AI 开发后变更：新增 0 · 修改 0 · 删除 0
- 40235c9 test: 变更详情弹层布局优化，去掉右上部分的描述 BUG-20261203-008
  - `scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs`（修改文件）：修改用例「SC-01 测试详情的复制是标题行图标并与关闭同行」；未改 5 个；用例外代码有变更；行 +3 −3
    - +  * 代码差异的可见说明行隐去。
    - +  * 单号：BUG-20261203-002（EXPECT-01、EXPECT-02、EXPECT-03）、BUG-20261203-008（EXPECT-01）。 */
    - +   assert.equal(await tips.right.getByRole('region', { name: f_CODE_TITLE }).locator('.case-tips-sec').isVisible(), false, '代码差异顶部的说明和增删行数应整行隐藏');
    - −  * 单号：BUG-20261203-002（EXPECT-01、EXPECT-02、EXPECT-03）。 */
    - −   // 只去掉文件级头部行；代码差异区域自己的标题行「代码变更（相对上一笔）」属于区域分框，保留。
    - −   await expect(tips.right.getByRole('region', { name: f_CODE_TITLE }).locator('.case-tips-sec'), '代码差异区域的标题行应保留').toContainText(f_CODE_TITLE);

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 0f257e6 doc: 创建条目 BUG-20261203-008
  - `agent-team-board/data/bugs/BUG-20261203-008/README.md`（新增文件）：行 +15 −0
    - + # BUG-20261203-008 变更详情弹层布局优化，去掉右上部分的描述
    - + 
    - + - 状态：submitted（待人工接受）
    - + - 归属：独立 Bug（引入来源见 design.md）
    - + - 创建：2026-12-03T07:40:28.608Z
    - + 
    - + ## 现象
    - + 
    - + ![截图](attachments/paste-1796283614097.png)
    - + 
    - + ## 复现步骤
    - + 
    - + 1.
    - + 
    - + ## 期望行为
  - `agent-team-board/data/bugs/BUG-20261203-008/design.md`（新增文件）：行 +25 −0
    - + # 设计 — BUG-20261203-008 变更详情弹层布局优化，去掉右上部分的描述
    - + 
    - + > 由 Agent 在 /dev 开发前补充，人可随时批注。
    - + 
    - + ## 引入来源（源单）
    - + 
    - + 本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：
    - + 
    - + - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - + - 引入来源：未定位（排查过程：…）
    - + - （登记时暂空：尚未排查）
    - + 
    - + ## 根因分析
    - + 
    - + ## 方案
    - + 
    - + **开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
    - + （Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
    - + 且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
    - + MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
    - + 强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
    - + 引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
    - + 未使用开源库的条目不创建该文件。
    - + 
    - + ## 风险与边界
- 62e15c5 doc: 变更详情弹层布局优化，去掉右上部分的描述 BUG-20261203-008
  - `agent-team-board/data/bugs/BUG-20261203-008/README.md`（修改文件）：行 +17 −3
    - + ## 问题现象
    - + 打开测试用例变更详情后，右栏代码差异上方显示「代码变更（相对上一笔）」和增删行数，占用差异阅读空间。原截图所用版本待确认。
    - + 
    - + 1. 在有测试文件变更的条目中生成代码检视报告。
    - + 2. 在条目基本信息的报告摘要中打开「测试用例变更」详情。
    - + 3. 展开一笔提交并选择有代码差异的测试文件，查看右栏差异顶部的说明和行数。
    - + ## 预期行为
    - + 
    - + ### 规格
    - + 
    - + - EXPECT-01 有逐笔代码差异的测试文件已出现在代码检视报告中时，打开测试用例变更详情并选中文件，右栏直接显示差异，隐藏「代码变更（相对上一笔）」与增删行数所在的整行。
    - + 
    - + 文件切换、差异内容、区域的读屏名称及弹层标题行的复制和关闭行为沿用现有方式。空分类和请求失败继续显示原有反馈。
    - + 
    - + ## 界面展示
    - + 
    - + [打开交互演示](./ui-demo.html)。左栏选文件，右栏从差异内容开始。可切换修复前后布局，以及加载、空列表和请求失败状态。
    - − ## 现象
    - − 1.
    - − ## 期望行为
  - `agent-team-board/data/bugs/BUG-20261203-008/design.md`（修改文件）：行 +5 −3
    - + - 引入来源：REQ-20261125-002（编号已经 `atb list` 核验真实存在）。该需求给测试用例变更详情的右栏引入了「用例明细 / 代码变更（相对上一笔）」两框，每框顶部带区域标题与增删行数说明行；BUG-20261203-002 把复制入口移到弹层标题行后，代码差异框顶部的说明行不再承担任何功能，只剩占位，本 Bug 把它去掉。
    - + 右栏区域渲染在 `scripts/web/app.js` 的 `f_renderDetail`：每个区域固定输出 `<div class="case-tips-sec">`（区域标题 + 增删行数）。测试文件详情（含「用例明细」区域的条目）在 BUG-20261203-001 / BUG-20261203-002 后已去掉文件级头部行、复制移到弹层标题行，但代码差异区域内部的说明行仍照常输出，占用差异阅读空间。
    - + 
    - + 开源选型：纯界面渲染微调，无合适开源库也不需要引入，自研改动。在 `f_renderDetail` 中，测试文件详情（`isCaseDetail`）的区域不再输出区域标题说明行，只保留 `role="region"` + `aria-label`（读屏名称沿用「代码变更（相对上一笔）」）与差异内容；配置变更等其他区域条目沿用既有渲染不动。文案键与复制内容不变，i18n 无需改动。验证：`npm run lint` 与 `node --test --test-name-pattern=SC-01 scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs`。
    - + 
    - − - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - − - 引入来源：未定位（排查过程：…）
    - − - （登记时暂空：尚未排查）

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261203-008","commits":4,"excluded":2,"unreadable":[],"timeline":[{"short":"0f257e6","subject":"doc: 创建条目 BUG-20261203-008","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261203-008/README.md","status":"A","lines":{"added":["# BUG-20261203-008 变更详情弹层布局优化，去掉右上部分的描述","","- 状态：submitted（待人工接受）","- 归属：独立 Bug（引入来源见 design.md）","- 创建：2026-12-03T07:40:28.608Z","","## 现象","","![截图](attachments/paste-1796283614097.png)","","## 复现步骤","","1.","","## 期望行为"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"# BUG-20261203-008 变更详情弹层布局优化，去掉右上部分的描述"},{"k":"add","t":""},{"k":"add","t":"- 状态：submitted（待人工接受）"},{"k":"add","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"add","t":"- 创建：2026-12-03T07:40:28.608Z"},{"k":"add","t":""},{"k":"add","t":"## 现象"},{"k":"add","t":""},{"k":"add","t":"![截图](attachments/paste-1796283614097.png)"},{"k":"add","t":""},{"k":"add","t":"## 复现步骤"},{"k":"add","t":""},{"k":"add","t":"1."},{"k":"add","t":""},{"k":"add","t":"## 期望行为"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261203-008/design.md","status":"A","lines":{"added":["# 设计 — BUG-20261203-008 变更详情弹层布局优化，去掉右上部分的描述","","> 由 Agent 在 /dev 开发前补充，人可随时批注。","","## 引入来源（源单）","","本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：","","- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）","","## 根因分析","","## 方案","","**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入","（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道","且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：","MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等","强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /","引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），","未使用开源库的条目不创建该文件。","","## 风险与边界"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"# 设计 — BUG-20261203-008 变更详情弹层布局优化，去掉右上部分的描述"},{"k":"add","t":""},{"k":"add","t":"> 由 Agent 在 /dev 开发前补充，人可随时批注。"},{"k":"add","t":""},{"k":"add","t":"## 引入来源（源单）"},{"k":"add","t":""},{"k":"add","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"add","t":""},{"k":"add","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"add","t":"- 引入来源：未定位（排查过程：…）"},{"k":"add","t":"- （登记时暂空：尚未排查）"},{"k":"add","t":""},{"k":"add","t":"## 根因分析"},{"k":"add","t":""},{"k":"add","t":"## 方案"},{"k":"add","t":""},{"k":"add","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"add","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"add","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："},{"k":"add","t":"MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等"},{"k":"add","t":"强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /"},{"k":"add","t":"引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），"},{"k":"add","t":"未使用开源库的条目不创建该文件。"},{"k":"add","t":""},{"k":"add","t":"## 风险与边界"}]}]}}],"entryFields":[]},{"short":"62e15c5","subject":"doc: 变更详情弹层布局优化，去掉右上部分的描述 BUG-20261203-008","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261203-008/README.md","status":"M","lines":{"added":["## 问题现象","打开测试用例变更详情后，右栏代码差异上方显示「代码变更（相对上一笔）」和增删行数，占用差异阅读空间。原截图所用版本待确认。","","1. 在有测试文件变更的条目中生成代码检视报告。","2. 在条目基本信息的报告摘要中打开「测试用例变更」详情。","3. 展开一笔提交并选择有代码差异的测试文件，查看右栏差异顶部的说明和行数。","## 预期行为","","### 规格","","- EXPECT-01 有逐笔代码差异的测试文件已出现在代码检视报告中时，打开测试用例变更详情并选中文件，右栏直接显示差异，隐藏「代码变更（相对上一笔）」与增删行数所在的整行。","","文件切换、差异内容、区域的读屏名称及弹层标题行的复制和关闭行为沿用现有方式。空分类和请求失败继续显示原有反馈。","","## 界面展示","","[打开交互演示](./ui-demo.html)。左栏选文件，右栏从差异内容开始。可切换修复前后布局，以及加载、空列表和请求失败状态。"],"removed":["## 现象","1.","## 期望行为"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"ctx","t":"- 创建：2026-12-03T07:40:28.608Z"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"add","t":"## 问题现象"},{"k":"ctx","t":""},{"k":"add","t":"打开测试用例变更详情后，右栏代码差异上方显示「代码变更（相对上一笔）」和增删行数，占用差异阅读空间。原截图所用版本待确认。"},{"k":"add","t":""},{"k":"ctx","t":"![截图](attachments/paste-1796283614097.png)"},{"k":"ctx","t":""},{"k":"ctx","t":"## 复现步骤"},{"k":"ctx","t":""},{"k":"del","t":"1."},{"k":"add","t":"1. 在有测试文件变更的条目中生成代码检视报告。"},{"k":"add","t":"2. 在条目基本信息的报告摘要中打开「测试用例变更」详情。"},{"k":"add","t":"3. 展开一笔提交并选择有代码差异的测试文件，查看右栏差异顶部的说明和行数。"},{"k":"ctx","t":""},{"k":"del","t":"## 期望行为"},{"k":"add","t":"## 预期行为"},{"k":"add","t":""},{"k":"add","t":"### 规格"},{"k":"add","t":""},{"k":"add","t":"- EXPECT-01 有逐笔代码差异的测试文件已出现在代码检视报告中时，打开测试用例变更详情并选中文件，右栏直接显示差异，隐藏「代码变更（相对上一笔）」与增删行数所在的整行。"},{"k":"add","t":""},{"k":"add","t":"文件切换、差异内容、区域的读屏名称及弹层标题行的复制和关闭行为沿用现有方式。空分类和请求失败继续显示原有反馈。"},{"k":"add","t":""},{"k":"add","t":"## 界面展示"},{"k":"add","t":""},{"k":"add","t":"[打开交互演示](./ui-demo.html)。左栏选文件，右栏从差异内容开始。可切换修复前后布局，以及加载、空列表和请求失败状态。"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261203-008/design.md","status":"M","lines":{"added":["- 引入来源：REQ-20261125-002（编号已经 \u0060atb list\u0060 核验真实存在）。该需求给测试用例变更详情的右栏引入了「用例明细 / 代码变更（相对上一笔）」两框，每框顶部带区域标题与增删行数说明行；BUG-20261203-002 把复制入口移到弹层标题行后，代码差异框顶部的说明行不再承担任何功能，只剩占位，本 Bug 把它去掉。","右栏区域渲染在 \u0060scripts/web/app.js\u0060 的 \u0060f_renderDetail\u0060：每个区域固定输出 \u0060<div class=\"case-tips-sec\">\u0060（区域标题 + 增删行数）。测试文件详情（含「用例明细」区域的条目）在 BUG-20261203-001 / BUG-20261203-002 后已去掉文件级头部行、复制移到弹层标题行，但代码差异区域内部的说明行仍照常输出，占用差异阅读空间。","","开源选型：纯界面渲染微调，无合适开源库也不需要引入，自研改动。在 \u0060f_renderDetail\u0060 中，测试文件详情（\u0060isCaseDetail\u0060）的区域不再输出区域标题说明行，只保留 \u0060role=\"region\"\u0060 + \u0060aria-label\u0060（读屏名称沿用「代码变更（相对上一笔）」）与差异内容；配置变更等其他区域条目沿用既有渲染不动。文案键与复制内容不变，i18n 无需改动。验证：\u0060npm run lint\u0060 与 \u0060node --test --test-name-pattern=SC-01 scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs\u0060。",""],"removed":["- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":6,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"ctx","t":""},{"k":"del","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"del","t":"- 引入来源：未定位（排查过程：…）"},{"k":"del","t":"- （登记时暂空：尚未排查）"},{"k":"add","t":"- 引入来源：REQ-20261125-002（编号已经 \u0060atb list\u0060 核验真实存在）。该需求给测试用例变更详情的右栏引入了「用例明细 / 代码变更（相对上一笔）」两框，每框顶部带区域标题与增删行数说明行；BUG-20261203-002 把复制入口移到弹层标题行后，代码差异框顶部的说明行不再承担任何功能，只剩占位，本 Bug 把它去掉。"},{"k":"ctx","t":""},{"k":"ctx","t":"## 根因分析"},{"k":"ctx","t":""},{"k":"add","t":"右栏区域渲染在 \u0060scripts/web/app.js\u0060 的 \u0060f_renderDetail\u0060：每个区域固定输出 \u0060<div class=\"case-tips-sec\">\u0060（区域标题 + 增删行数）。测试文件详情（含「用例明细」区域的条目）在 BUG-20261203-001 / BUG-20261203-002 后已去掉文件级头部行、复制移到弹层标题行，但代码差异区域内部的说明行仍照常输出，占用差异阅读空间。"},{"k":"add","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"add","t":"开源选型：纯界面渲染微调，无合适开源库也不需要引入，自研改动。在 \u0060f_renderDetail\u0060 中，测试文件详情（\u0060isCaseDetail\u0060）的区域不再输出区域标题说明行，只保留 \u0060role=\"region\"\u0060 + \u0060aria-label\u0060（读屏名称沿用「代码变更（相对上一笔）」）与差异内容；配置变更等其他区域条目沿用既有渲染不动。文案键与复制内容不变，i18n 无需改动。验证：\u0060npm run lint\u0060 与 \u0060node --test --test-name-pattern=SC-01 scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs\u0060。"},{"k":"add","t":""},{"k":"ctx","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"ctx","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"ctx","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："}]}]}}],"entryFields":[]},{"short":"40235c9","subject":"test: 变更详情弹层布局优化，去掉右上部分的描述 BUG-20261203-008","config":[],"tests":[{"path":"scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs","status":"M","added":[],"removed":[],"modified":["SC-01 测试详情的复制是标题行图标并与关闭同行"],"unchanged":["SC-02 切换文件后标题行复制随当前文件变化","SC-03 配置与文档详情的复制同样在标题行","SC-04 空分类的标题行不显示复制","SC-05 标题行复制失败保留原剪贴板且可重试","SC-06 标题行复制提示随界面语言切换"],"harness":true,"unknown":false,"lines":{"added":[" * 代码差异的可见说明行隐去。"," * 单号：BUG-20261203-002（EXPECT-01、EXPECT-02、EXPECT-03）、BUG-20261203-008（EXPECT-01）。 */","  assert.equal(await tips.right.getByRole('region', { name: f_CODE_TITLE }).locator('.case-tips-sec').isVisible(), false, '代码差异顶部的说明和增删行数应整行隐藏');"],"removed":[" * 单号：BUG-20261203-002（EXPECT-01、EXPECT-02、EXPECT-03）。 */","  // 只去掉文件级头部行；代码差异区域自己的标题行「代码变更（相对上一笔）」属于区域分框，保留。","  await expect(tips.right.getByRole('region', { name: f_CODE_TITLE }).locator('.case-tips-sec'), '代码差异区域的标题行应保留').toContainText(f_CODE_TITLE);"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":152,"rows":[{"k":"ctx","t":" * 输入：【文件】混合用例与装配差异的测试文件；【界面】从基本信息摘要区打开「测试用例变更」详情并选中该文件。"},{"k":"ctx","t":" * 预期：复制入口是弹层标题行里的图标按钮（无文字、悬停提示与读屏名称为「复制」），与关闭按钮同行对齐并在其左侧；"},{"k":"ctx","t":" * 右栏不再有复制按钮，直接从代码差异开始；点它复制的仍是当前文件的全部变更内容并提示已复制。"},{"k":"del","t":" * 单号：BUG-20261203-002（EXPECT-01、EXPECT-02、EXPECT-03）。 */"},{"k":"add","t":" * 代码差异的可见说明行隐去。"},{"k":"add","t":" * 单号：BUG-20261203-002（EXPECT-01、EXPECT-02、EXPECT-03）、BUG-20261203-008（EXPECT-01）。 */"},{"k":"ctx","t":"test('SC-01 测试详情的复制是标题行图标并与关闭同行', async function testHeadCopyIconAlignsWithClose(t) {"},{"k":"ctx","t":"  // 输入：真实生成报告后打开测试用例变更，选中 mixed.test.mjs。"},{"k":"ctx","t":"  const f = await f_review(t);"}]},{"start":184,"rows":[{"k":"ctx","t":"  assert.ok(copyBox.x > dialogBox.x + dialogBox.width / 2, \u0060复制应在弹层右半边：复制 ${JSON.stringify(copyBox)}，弹层 ${JSON.stringify(dialogBox)}\u0060);"},{"k":"ctx","t":""},{"k":"ctx","t":"  // 预期 4：测试文件详情右栏直接从代码差异开始，不留只剩按钮的空头部行（文件级头部）。"},{"k":"del","t":"  // 只去掉文件级头部行；代码差异区域自己的标题行「代码变更（相对上一笔）」属于区域分框，保留。"},{"k":"ctx","t":"  assert.equal(await tips.right.locator(':scope > .case-tips-sec').count(), 0, '测试详情右栏不应保留文件级头部行');"},{"k":"ctx","t":"  assert.equal(await tips.right.locator(':scope > .case-tips-file-title').count(), 0, '测试详情右栏不应显示文件级标题');"},{"k":"ctx","t":"  assert.equal(await tips.right.locator(':scope > .case-tips-region').count(), 1, '测试详情右栏应直接由代码差异区域开始');"},{"k":"ctx","t":"  await expect(tips.right.getByRole('region', { name: f_CODE_TITLE }), '右栏应直接显示代码差异').toContainText('const early = 11;');"},{"k":"del","t":"  await expect(tips.right.getByRole('region', { name: f_CODE_TITLE }).locator('.case-tips-sec'), '代码差异区域的标题行应保留').toContainText(f_CODE_TITLE);"},{"k":"ctx","t":""},{"k":"ctx","t":"  // 预期 5：复制内容与提示沿用现状——仍是当前文件的区域标题与逐行差异。"},{"k":"ctx","t":"  await f.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);"}]},{"start":202,"rows":[{"k":"ctx","t":"    '标题行复制的内容应仍是该文件的区域标题与逐行差异',"},{"k":"ctx","t":"  );"},{"k":"ctx","t":"  assert.equal(f.environment.fs.readTextFile(f.reportPath), f.report, '复制只读，报告文字应保持原样');"},{"k":"add","t":"  assert.equal(await tips.right.getByRole('region', { name: f_CODE_TITLE }).locator('.case-tips-sec').isVisible(), false, '代码差异顶部的说明和增删行数应整行隐藏');"},{"k":"ctx","t":"});"},{"k":"ctx","t":""},{"k":"ctx","t":"/** 场景：同一弹层里切换所选文件。"}]}]}}],"api":[],"docs":[],"entryFields":[]},{"short":"e1d453b","subject":"fix: 变更详情弹层布局优化，去掉右上部分的描述 BUG-20261203-008","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261203-008/README.md","status":"A"},{"path":"agent-team-board/data/bugs/BUG-20261203-008/design.md","status":"A"}],"entryFields":[],"testBaseline":{"state":"ok"},"testCases":{"total":1,"invalidRefs":[],"added":0,"modified":0,"removed":0,"unknownFiles":0}}
```
