## 概览

- 关联提交：3 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：3 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：无法准确区分 AI 开发后变更——开发中途退回已计划后重新认领。撤单重排或待人工决策复工后，被退回轮次的改动已混入工作区，无法再区分它们与开发前已有内容。下列差异按 Git 提交逐笔展示，不等于开发新增
- 用例总数：1（test-cases.md 登记引用解析到的现存用例；下列差异为 Git 提交逐笔口径，不等于开发新增）
- ce4ea84 test: 站点 i18n 精确词典同值覆盖：中文下筛选档「待接受」显示为「等待中」（SC-SITE-I18N-01 稳定红） BUG-20261205-004
  - `scripts/tests/ui/site/site-i18n.test.mjs`（修改文件）：修改用例「SC-SITE-I18N-01 顶栏切换往返」；未改 2 个；行 +4 −1
    - +   await expect(f.page.locator('#filterBar .filter-chip').first(), '切换前需求筛选档应显示待接受及条目计数').toHaveText('待接受 1');
    - +   // 筛选档竖排布局使 innerText 恒含盒间换行（REQ-20261010-012），断言用 toHaveText 空白归一化形态；
    - +   // 预期文本仍是「待接受 1」，切回中文显示「等待中 1」仍失败。
    - +   await expect(f.page.locator('#filterBar .filter-chip').first(), '切回中文后筛选档应恢复原文并保留条目计数').toHaveText('待接受 1');
    - −   await expect(f.page.locator('#filterBar .filter-chip').first(), "全部还原——页签、按钮、档位、lang 属性：f.page.locator('#filterBar .filter-chip').first()").toHaveText('待接受 1');

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 0ee187a doc: 站点 i18n 精确词典同值覆盖：中文下筛选档「待接受」显示为「等待中」（SC-SITE-I18N-01 稳定红） BUG-20261205-004
  - `agent-team-board/data/bugs/BUG-20261205-004/README.md`（修改文件）：行 +15 −14
    - + # BUG-20261205-004 中文需求筛选档在切换语言后显示错误
    - + ## 问题现象
    - + 从英文切回中文后，需求页顶栏的「待接受 1」变成「等待中 1」。登记时的连续三次单文件测试均遇到同样的结果。排查线索是「待接受」和「等待中」都译为 Pending，反查时两条文案发生冲突。词典消歧方式交由开发阶段确定。
    - + 1. 打开包含一条待接受需求的看板，进入中文需求页，确认顶栏筛选档显示「待接受 1」。
    - + 2. 点击右上角 EN，确认同一筛选档显示 Pending 1。
    - + 3. 点击右上角「中」，查看同一筛选档。
    - + ## 预期行为
    - + 
    - + ### EXPECT-01 需求筛选档往返后恢复中文原文
    - + 
    - + 中文需求筛选档从「待接受 1」切换为「Pending 1」，切回中文时恢复「待接受 1」。往返只改变界面语言，保留筛选档含义与条目计数。
    - + 
    - + ### 界面展示
    - + 
    - + 筛选档位于需求页顶栏，语言按钮在同栏右侧，显示可切换的目标语言。正常态有数据时显示档位与数量，暂无条目时显示空列表，读取失败时显示错误并可重试，加载时显示进度提示。后三种状态用于展示上下文，本单修复范围是往返后的筛选档文案。[打开交互演示](./ui-demo.html)
    - − # BUG-20261205-004 站点 i18n 精确词典同值覆盖：中文下筛选档「待接受」显示为「等待中」（SC-SITE-I18N-01 稳定红）
    - − - 状态：submitted（待人工接受）
    - − - 归属：独立 Bug（引入来源见 design.md）
    - − - 创建：2026-12-05T14:31:50.703Z
    - − ## 现象
    - − 问题现象：中文模式顶栏需求筛选档显示「等待中 1」，应为「待接受 1」（scripts/tests/ui/site/site-i18n.test.mjs 的 SC-SITE-I18N-01 稳定失败，单文件连跑 3 次同签名）。
    - − 复现步骤：中文切英文再切回中文，观察顶栏需求筛选 chip 文案。
    - − 期望行为：往返翻译后「待接受」档位文案保持不变。
    - − 机制线索（BUG-20261204-005 验证轮探针证实，HEAD 快照同败）：ZH_EXACT 精确反向词典按 EN 词条文件序构建、同英文值后者覆盖；REQ-20261204-001（d0757f58）新增 '等待中': 'Pending'（i18n.js 约 1826 行）与既有 '待接受': 'Pending'（约 532 行）撞值，ZH_EXACT['Pending'] 被覆盖为「等待中」。
    - − 证据：agent-team-board/runtime/dispatch/runs/run-20261205-790/i18n-fix-verification.md（SC-SITE-I18N-01 归因节）。
    - − 修复方向属词典设计取舍（删并冲突词条或反查歧义策略），引入来源待开发阶段归因。
    - − 
    - − 1.
    - − ## 期望行为

## 本次合回的文件

- `scripts/web/i18n.js`
- `scripts/tests/ui/site/site-i18n.test.mjs`
- `agent-team-board/data/bugs/BUG-20261205-004/README.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261205-004","commits":3,"excluded":0,"unreadable":[],"timeline":[{"short":"0ee187a","subject":"doc: 站点 i18n 精确词典同值覆盖：中文下筛选档「待接受」显示为「等待中」（SC-SITE-I18N-01 稳定红） BUG-20261205-004","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261205-004/README.md","status":"M","lines":{"added":["# BUG-20261205-004 中文需求筛选档在切换语言后显示错误","## 问题现象","从英文切回中文后，需求页顶栏的「待接受 1」变成「等待中 1」。登记时的连续三次单文件测试均遇到同样的结果。排查线索是「待接受」和「等待中」都译为 Pending，反查时两条文案发生冲突。词典消歧方式交由开发阶段确定。","1. 打开包含一条待接受需求的看板，进入中文需求页，确认顶栏筛选档显示「待接受 1」。","2. 点击右上角 EN，确认同一筛选档显示 Pending 1。","3. 点击右上角「中」，查看同一筛选档。","## 预期行为","","### EXPECT-01 需求筛选档往返后恢复中文原文","","中文需求筛选档从「待接受 1」切换为「Pending 1」，切回中文时恢复「待接受 1」。往返只改变界面语言，保留筛选档含义与条目计数。","","### 界面展示","","筛选档位于需求页顶栏，语言按钮在同栏右侧，显示可切换的目标语言。正常态有数据时显示档位与数量，暂无条目时显示空列表，读取失败时显示错误并可重试，加载时显示进度提示。后三种状态用于展示上下文，本单修复范围是往返后的筛选档文案。[打开交互演示](./ui-demo.html)"],"removed":["# BUG-20261205-004 站点 i18n 精确词典同值覆盖：中文下筛选档「待接受」显示为「等待中」（SC-SITE-I18N-01 稳定红）","- 状态：submitted（待人工接受）","- 归属：独立 Bug（引入来源见 design.md）","- 创建：2026-12-05T14:31:50.703Z","## 现象","问题现象：中文模式顶栏需求筛选档显示「等待中 1」，应为「待接受 1」（scripts/tests/ui/site/site-i18n.test.mjs 的 SC-SITE-I18N-01 稳定失败，单文件连跑 3 次同签名）。","复现步骤：中文切英文再切回中文，观察顶栏需求筛选 chip 文案。","期望行为：往返翻译后「待接受」档位文案保持不变。","机制线索（BUG-20261204-005 验证轮探针证实，HEAD 快照同败）：ZH_EXACT 精确反向词典按 EN 词条文件序构建、同英文值后者覆盖；REQ-20261204-001（d0757f58）新增 '等待中': 'Pending'（i18n.js 约 1826 行）与既有 '待接受': 'Pending'（约 532 行）撞值，ZH_EXACT['Pending'] 被覆盖为「等待中」。","证据：agent-team-board/runtime/dispatch/runs/run-20261205-790/i18n-fix-verification.md（SC-SITE-I18N-01 归因节）。","修复方向属词典设计取舍（删并冲突词条或反查歧义策略），引入来源待开发阶段归因。","","1.","## 期望行为"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"del","t":"# BUG-20261205-004 站点 i18n 精确词典同值覆盖：中文下筛选档「待接受」显示为「等待中」（SC-SITE-I18N-01 稳定红）"},{"k":"add","t":"# BUG-20261205-004 中文需求筛选档在切换语言后显示错误"},{"k":"ctx","t":""},{"k":"del","t":"- 状态：submitted（待人工接受）"},{"k":"del","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"del","t":"- 创建：2026-12-05T14:31:50.703Z"},{"k":"add","t":"## 问题现象"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"add","t":"从英文切回中文后，需求页顶栏的「待接受 1」变成「等待中 1」。登记时的连续三次单文件测试均遇到同样的结果。排查线索是「待接受」和「等待中」都译为 Pending，反查时两条文案发生冲突。词典消歧方式交由开发阶段确定。"},{"k":"ctx","t":""},{"k":"del","t":"问题现象：中文模式顶栏需求筛选档显示「等待中 1」，应为「待接受 1」（scripts/tests/ui/site/site-i18n.test.mjs 的 SC-SITE-I18N-01 稳定失败，单文件连跑 3 次同签名）。"},{"k":"del","t":"复现步骤：中文切英文再切回中文，观察顶栏需求筛选 chip 文案。"},{"k":"del","t":"期望行为：往返翻译后「待接受」档位文案保持不变。"},{"k":"del","t":"机制线索（BUG-20261204-005 验证轮探针证实，HEAD 快照同败）：ZH_EXACT 精确反向词典按 EN 词条文件序构建、同英文值后者覆盖；REQ-20261204-001（d0757f58）新增 '等待中': 'Pending'（i18n.js 约 1826 行）与既有 '待接受': 'Pending'（约 532 行）撞值，ZH_EXACT['Pending'] 被覆盖为「等待中」。"},{"k":"del","t":"证据：agent-team-board/runtime/dispatch/runs/run-20261205-790/i18n-fix-verification.md（SC-SITE-I18N-01 归因节）。"},{"k":"del","t":"修复方向属词典设计取舍（删并冲突词条或反查歧义策略），引入来源待开发阶段归因。"},{"k":"del","t":""},{"k":"ctx","t":"## 复现步骤"},{"k":"ctx","t":""},{"k":"del","t":"1."},{"k":"add","t":"1. 打开包含一条待接受需求的看板，进入中文需求页，确认顶栏筛选档显示「待接受 1」。"},{"k":"add","t":"2. 点击右上角 EN，确认同一筛选档显示 Pending 1。"},{"k":"add","t":"3. 点击右上角「中」，查看同一筛选档。"},{"k":"ctx","t":""},{"k":"del","t":"## 期望行为"},{"k":"add","t":"## 预期行为"},{"k":"add","t":""},{"k":"add","t":"### EXPECT-01 需求筛选档往返后恢复中文原文"},{"k":"add","t":""},{"k":"add","t":"中文需求筛选档从「待接受 1」切换为「Pending 1」，切回中文时恢复「待接受 1」。往返只改变界面语言，保留筛选档含义与条目计数。"},{"k":"add","t":""},{"k":"add","t":"### 界面展示"},{"k":"add","t":""},{"k":"add","t":"筛选档位于需求页顶栏，语言按钮在同栏右侧，显示可切换的目标语言。正常态有数据时显示档位与数量，暂无条目时显示空列表，读取失败时显示错误并可重试，加载时显示进度提示。后三种状态用于展示上下文，本单修复范围是往返后的筛选档文案。[打开交互演示](./ui-demo.html)"}]}]}}],"entryFields":[]},{"short":"ce4ea84","subject":"test: 站点 i18n 精确词典同值覆盖：中文下筛选档「待接受」显示为「等待中」（SC-SITE-I18N-01 稳定红） BUG-20261205-004","config":[],"tests":[{"path":"scripts/tests/ui/site/site-i18n.test.mjs","status":"M","added":[],"removed":[],"modified":["SC-SITE-I18N-01 顶栏切换往返"],"unchanged":["SC-SITE-I18N-02 动态渲染跟译与插值回填","SC-SITE-I18N-03 属性翻译与语言记忆"],"harness":false,"unknown":false,"lines":{"added":["  await expect(f.page.locator('#filterBar .filter-chip').first(), '切换前需求筛选档应显示待接受及条目计数').toHaveText('待接受 1');","  // 筛选档竖排布局使 innerText 恒含盒间换行（REQ-20261010-012），断言用 toHaveText 空白归一化形态；","  // 预期文本仍是「待接受 1」，切回中文显示「等待中 1」仍失败。","  await expect(f.page.locator('#filterBar .filter-chip').first(), '切回中文后筛选档应恢复原文并保留条目计数').toHaveText('待接受 1');"],"removed":["  await expect(f.page.locator('#filterBar .filter-chip').first(), \"全部还原——页签、按钮、档位、lang 属性：f.page.locator('#filterBar .filter-chip').first()\").toHaveText('待接受 1');"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":21,"rows":[{"k":"ctx","t":"    '中文态按钮 title 应指向英文');"},{"k":"ctx","t":"  assert.equal(await f.page.evaluate(() => document.documentElement.getAttribute('lang')), 'zh-CN',"},{"k":"ctx","t":"    '初始 html lang 应为 zh-CN');"},{"k":"add","t":"  await expect(f.page.locator('#filterBar .filter-chip').first(), '切换前需求筛选档应显示待接受及条目计数').toHaveText('待接受 1');"},{"k":"ctx","t":"  // 输入：点击 #btnLang 切英文"},{"k":"ctx","t":"  await f.page.locator('#btnLang').click();"},{"k":"ctx","t":"  // 预期 2：静态界面被译——页签、新建按钮、筛选档；html lang=en、按钮变「中」"}]},{"start":37,"rows":[{"k":"ctx","t":"  // 预期 3：全部还原——页签、按钮、档位、lang 属性"},{"k":"ctx","t":"  await expect(f.page.locator('.module-nav .view-tab').first(), \"全部还原——页签、按钮、档位、lang 属性：f.page.locator('.module-nav .view-tab').first()\").toHaveText('需求');"},{"k":"ctx","t":"  await expect(f.page.locator(i_SEL.newButton), \"全部还原——页签、按钮、档位、lang 属性：f.page.locator(t_SEL.newButton)\").toHaveText('＋ 新建');"},{"k":"del","t":"  await expect(f.page.locator('#filterBar .filter-chip').first(), \"全部还原——页签、按钮、档位、lang 属性：f.page.locator('#filterBar .filter-chip').first()\").toHaveText('待接受 1');"},{"k":"add","t":"  // 筛选档竖排布局使 innerText 恒含盒间换行（REQ-20261010-012），断言用 toHaveText 空白归一化形态；"},{"k":"add","t":"  // 预期文本仍是「待接受 1」，切回中文显示「等待中 1」仍失败。"},{"k":"add","t":"  await expect(f.page.locator('#filterBar .filter-chip').first(), '切回中文后筛选档应恢复原文并保留条目计数').toHaveText('待接受 1');"},{"k":"ctx","t":"  assert.equal(await f.page.evaluate(() => document.documentElement.getAttribute('lang')), 'zh-CN',"},{"k":"ctx","t":"    '切回应还原 zh-CN');"},{"k":"ctx","t":"});"}]}]}}],"api":[],"docs":[],"entryFields":[]},{"short":"b68f53e","subject":"fix: 站点 i18n 精确词典同值覆盖：中文下筛选档「待接受」显示为「等待中」（SC-SITE-I18N-01 稳定红） BUG-20261205-004","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[{"path":"scripts/tests/ui/site/site-i18n.test.mjs","status":"M","added":[],"removed":[],"lines":{"added":["  await expect(f.page.locator('#filterBar .filter-chip').first(), '切换前需求筛选档应显示待接受及条目计数').toHaveText('待接受 1');","  // 筛选档竖排布局使 innerText 恒含盒间换行（REQ-20261010-012），断言用 toHaveText 空白归一化形态；","  // 预期文本仍是「待接受 1」，切回中文显示「等待中 1」仍失败。","  await expect(f.page.locator('#filterBar .filter-chip').first(), '切回中文后筛选档应恢复原文并保留条目计数').toHaveText('待接受 1');"],"removed":["  await expect(f.page.locator('#filterBar .filter-chip').first(), \"全部还原——页签、按钮、档位、lang 属性：f.page.locator('#filterBar .filter-chip').first()\").toHaveText('待接受 1');"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":21,"rows":[{"k":"ctx","t":"    '中文态按钮 title 应指向英文');"},{"k":"ctx","t":"  assert.equal(await f.page.evaluate(() => document.documentElement.getAttribute('lang')), 'zh-CN',"},{"k":"ctx","t":"    '初始 html lang 应为 zh-CN');"},{"k":"add","t":"  await expect(f.page.locator('#filterBar .filter-chip').first(), '切换前需求筛选档应显示待接受及条目计数').toHaveText('待接受 1');"},{"k":"ctx","t":"  // 输入：点击 #btnLang 切英文"},{"k":"ctx","t":"  await f.page.locator('#btnLang').click();"},{"k":"ctx","t":"  // 预期 2：静态界面被译——页签、新建按钮、筛选档；html lang=en、按钮变「中」"}]},{"start":37,"rows":[{"k":"ctx","t":"  // 预期 3：全部还原——页签、按钮、档位、lang 属性"},{"k":"ctx","t":"  await expect(f.page.locator('.module-nav .view-tab').first(), \"全部还原——页签、按钮、档位、lang 属性：f.page.locator('.module-nav .view-tab').first()\").toHaveText('需求');"},{"k":"ctx","t":"  await expect(f.page.locator(i_SEL.newButton), \"全部还原——页签、按钮、档位、lang 属性：f.page.locator(t_SEL.newButton)\").toHaveText('＋ 新建');"},{"k":"del","t":"  await expect(f.page.locator('#filterBar .filter-chip').first(), \"全部还原——页签、按钮、档位、lang 属性：f.page.locator('#filterBar .filter-chip').first()\").toHaveText('待接受 1');"},{"k":"add","t":"  // 筛选档竖排布局使 innerText 恒含盒间换行（REQ-20261010-012），断言用 toHaveText 空白归一化形态；"},{"k":"add","t":"  // 预期文本仍是「待接受 1」，切回中文显示「等待中 1」仍失败。"},{"k":"add","t":"  await expect(f.page.locator('#filterBar .filter-chip').first(), '切回中文后筛选档应恢复原文并保留条目计数').toHaveText('待接受 1');"},{"k":"ctx","t":"  assert.equal(await f.page.evaluate(() => document.documentElement.getAttribute('lang')), 'zh-CN',"},{"k":"ctx","t":"    '切回应还原 zh-CN');"},{"k":"ctx","t":"});"}]}]}}],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261205-004/README.md","status":"M"}],"entryFields":[],"testBaseline":{"state":"missing","reason":"开发中途退回已计划后重新认领","detail":"撤单重排或待人工决策复工后，被退回轮次的改动已混入工作区，无法再区分它们与开发前已有内容。"},"testCases":{"total":1,"invalidRefs":[],"added":null,"modified":null,"removed":null,"unknownFiles":0}}
```
