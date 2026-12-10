## 概览

- 关联提交：2 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：2 个

## 配置变更

- 本轮无

## 测试用例变更

- 用例总数：无法统计——test-cases.md（或 testcase.md）无登记引用（code-ref-js），无法确定本条目登记用例
- 0a9668e test: 性能日志在看板初始化前落盘，让项目被认成已初始化 BUG-20261209-001
  - `scripts/tests/ui/requirements/init-perf-bug-20261209-001.test.mjs`（新增文件）：行 +33 −0
    - + import assert from 'node:assert/strict';
    - + import { test } from 'node:test';
    - + import { expect } from '@playwright/test';
    - + import { i_boardData, i_openReqBoard, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
    - + import { i_SEL } from '../../lib/req-selectors.mjs';
    - + 
    - + /**
    - +  * 场景：请求达到性能日志阈值时，空项目仍可从首页初始化。
    - +  * 输入：未初始化项目，阈值为 0，从首页点击初始化。
    - +  * 预期：初始化前显示引导且无运行目录，初始化后看板、配置和请求日志均可用。
    - +  * 单号：BUG-20261209-001。
    - +  */
    - + test('testInitRemainsAvailableWhenPerfLoggingIsEnabled', async function testInitRemainsAvailableWhenPerfLoggingIsEnabled(t) {
    - +   const originalThreshold = process.env.ATB_PERF_THRESHOLD_MS;
    - +   t.after(() => {
    - +     if (originalThreshold === undefined) delete process.env.ATB_PERF_THRESHOLD_MS;
    - +     else process.env.ATB_PERF_THRESHOLD_MS = originalThreshold;
    - +   });
    - +   process.env.ATB_PERF_THRESHOLD_MS = '0';
    - +   const f = await i_openReqBoard(t, i_boardData({ uninitializedBoard: true }));
    - +   const runtime = `${i_BOARD_ROOT}/runtime`;
    - +   // 预期：首轮请求结束后，卡片可操作，运行目录未被日志创建。
    - +   await expect(f.page.locator(i_SEL.initCard), '阈值为零时仍应显示初始化卡片').toBeVisible();
    - +   assert.equal(f.environment.fs.exists(runtime), false, '初始化前性能日志不得创建运行目录');
    - + 
    - +   await f.page.locator(i_SEL.initButton).click();
    - +   // 预期：初始化成功后，配置写入且后续看板请求照常写入日志。
    - +   await expect(f.page.locator(i_SEL.board), '初始化后应显示看板').toBeVisible();
    - +   assert.ok(f.environment.fs.exists(`${runtime}/config.json`), '初始化应写入配置');
    - +   const lines = f.environment.fs.readTextFile(`${runtime}/logs/perf.log`).trim().split('\n');
    - +   assert.ok(lines.map((line) => JSON.parse(line)).some((record) => record.kind === 'request' && record.status === 200),
    - +     '初始化后日志应包含成功请求的 JSON 记录');
    - + });

## 公开接口变更

- 本轮无

## 需求说明文档变更

- e76a1b7 doc: 性能日志在看板初始化前落盘，让项目被认成已初始化 BUG-20261209-001
  - `agent-team-board/data/bugs/BUG-20261209-001/README.md`（修改文件）：行 +5 −2
    - + ## 问题现象
    - + ## 预期行为
    - + 
    - + 
    - + [打开交互演示](./ui-demo.html)。切换复现模式可比较修复前后的初始化入口。修复后点击「初始化」可以演示初始化中、失败后重试和进入空看板的反馈。
    - − ## 现象
    - − ## 期望行为

## 本次合回的文件

- `scripts/tests/ui/requirements/init-perf-bug-20261209-001.test.mjs`
- `agent-team-board/data/bugs/BUG-20261209-001/README.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261209-001","commits":2,"excluded":0,"unreadable":[],"timeline":[{"short":"e76a1b7","subject":"doc: 性能日志在看板初始化前落盘，让项目被认成已初始化 BUG-20261209-001","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261209-001/README.md","status":"M","lines":{"added":["## 问题现象","## 预期行为","","","[打开交互演示](./ui-demo.html)。切换复现模式可比较修复前后的初始化入口。修复后点击「初始化」可以演示初始化中、失败后重试和进入空看板的反馈。"],"removed":["## 现象","## 期望行为"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"ctx","t":"- 创建：2026-12-08T16:11:08.386Z"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"add","t":"## 问题现象"},{"k":"ctx","t":""},{"k":"ctx","t":"打开一个还没有初始化看板的项目时，页面本应显示「初始化」卡片。但在机器较慢的情况下，卡片可能不出现，页面直接显示一个空看板。"},{"k":"ctx","t":""}]},{"start":29,"rows":[{"k":"ctx","t":"3. 用浏览器打开这个项目的看板。"},{"k":"ctx","t":"4. 观察页面和项目目录。"},{"k":"ctx","t":""},{"k":"del","t":"## 期望行为"},{"k":"add","t":"## 预期行为"},{"k":"ctx","t":""},{"k":"ctx","t":"### EXPECT-01 初始化前不落盘性能日志"},{"k":"ctx","t":""}]},{"start":50,"rows":[{"k":"ctx","t":"### 界面展示"},{"k":"ctx","t":""},{"k":"ctx","t":"未初始化的项目打开后，页面中央显示「初始化」卡片，上面有「初始化」按钮；初始化完成后卡片消失，显示看板。本单修复范围是服务端写日志的时机，页面的外观和文案不变。"},{"k":"add","t":""},{"k":"add","t":""},{"k":"add","t":"[打开交互演示](./ui-demo.html)。切换复现模式可比较修复前后的初始化入口。修复后点击「初始化」可以演示初始化中、失败后重试和进入空看板的反馈。"}]}]}}],"entryFields":[]},{"short":"0a9668e","subject":"test: 性能日志在看板初始化前落盘，让项目被认成已初始化 BUG-20261209-001","config":[],"tests":[{"path":"scripts/tests/ui/requirements/init-perf-bug-20261209-001.test.mjs","status":"A","added":["testInitRemainsAvailableWhenPerfLoggingIsEnabled"],"removed":[],"modified":[],"unchanged":[],"harness":false,"unknown":false,"lines":{"added":["import assert from 'node:assert/strict';","import { test } from 'node:test';","import { expect } from '@playwright/test';","import { i_boardData, i_openReqBoard, i_BOARD_ROOT } from '../../lib/lite-board.mjs';","import { i_SEL } from '../../lib/req-selectors.mjs';","","/**"," * 场景：请求达到性能日志阈值时，空项目仍可从首页初始化。"," * 输入：未初始化项目，阈值为 0，从首页点击初始化。"," * 预期：初始化前显示引导且无运行目录，初始化后看板、配置和请求日志均可用。"," * 单号：BUG-20261209-001。"," */","test('testInitRemainsAvailableWhenPerfLoggingIsEnabled', async function testInitRemainsAvailableWhenPerfLoggingIsEnabled(t) {","  const originalThreshold = process.env.ATB_PERF_THRESHOLD_MS;","  t.after(() => {","    if (originalThreshold === undefined) delete process.env.ATB_PERF_THRESHOLD_MS;","    else process.env.ATB_PERF_THRESHOLD_MS = originalThreshold;","  });","  process.env.ATB_PERF_THRESHOLD_MS = '0';","  const f = await i_openReqBoard(t, i_boardData({ uninitializedBoard: true }));","  const runtime = \u0060${i_BOARD_ROOT}/runtime\u0060;","  // 预期：首轮请求结束后，卡片可操作，运行目录未被日志创建。","  await expect(f.page.locator(i_SEL.initCard), '阈值为零时仍应显示初始化卡片').toBeVisible();","  assert.equal(f.environment.fs.exists(runtime), false, '初始化前性能日志不得创建运行目录');","","  await f.page.locator(i_SEL.initButton).click();","  // 预期：初始化成功后，配置写入且后续看板请求照常写入日志。","  await expect(f.page.locator(i_SEL.board), '初始化后应显示看板').toBeVisible();","  assert.ok(f.environment.fs.exists(\u0060${runtime}/config.json\u0060), '初始化应写入配置');","  const lines = f.environment.fs.readTextFile(\u0060${runtime}/logs/perf.log\u0060).trim().split('\\n');","  assert.ok(lines.map((line) => JSON.parse(line)).some((record) => record.kind === 'request' && record.status === 200),","    '初始化后日志应包含成功请求的 JSON 记录');","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"import assert from 'node:assert/strict';"},{"k":"add","t":"import { test } from 'node:test';"},{"k":"add","t":"import { expect } from '@playwright/test';"},{"k":"add","t":"import { i_boardData, i_openReqBoard, i_BOARD_ROOT } from '../../lib/lite-board.mjs';"},{"k":"add","t":"import { i_SEL } from '../../lib/req-selectors.mjs';"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：请求达到性能日志阈值时，空项目仍可从首页初始化。"},{"k":"add","t":" * 输入：未初始化项目，阈值为 0，从首页点击初始化。"},{"k":"add","t":" * 预期：初始化前显示引导且无运行目录，初始化后看板、配置和请求日志均可用。"},{"k":"add","t":" * 单号：BUG-20261209-001。"},{"k":"add","t":" */"},{"k":"add","t":"test('testInitRemainsAvailableWhenPerfLoggingIsEnabled', async function testInitRemainsAvailableWhenPerfLoggingIsEnabled(t) {"},{"k":"add","t":"  const originalThreshold = process.env.ATB_PERF_THRESHOLD_MS;"},{"k":"add","t":"  t.after(() => {"},{"k":"add","t":"    if (originalThreshold === undefined) delete process.env.ATB_PERF_THRESHOLD_MS;"},{"k":"add","t":"    else process.env.ATB_PERF_THRESHOLD_MS = originalThreshold;"},{"k":"add","t":"  });"},{"k":"add","t":"  process.env.ATB_PERF_THRESHOLD_MS = '0';"},{"k":"add","t":"  const f = await i_openReqBoard(t, i_boardData({ uninitializedBoard: true }));"},{"k":"add","t":"  const runtime = \u0060${i_BOARD_ROOT}/runtime\u0060;"},{"k":"add","t":"  // 预期：首轮请求结束后，卡片可操作，运行目录未被日志创建。"},{"k":"add","t":"  await expect(f.page.locator(i_SEL.initCard), '阈值为零时仍应显示初始化卡片').toBeVisible();"},{"k":"add","t":"  assert.equal(f.environment.fs.exists(runtime), false, '初始化前性能日志不得创建运行目录');"},{"k":"add","t":""},{"k":"add","t":"  await f.page.locator(i_SEL.initButton).click();"},{"k":"add","t":"  // 预期：初始化成功后，配置写入且后续看板请求照常写入日志。"},{"k":"add","t":"  await expect(f.page.locator(i_SEL.board), '初始化后应显示看板').toBeVisible();"},{"k":"add","t":"  assert.ok(f.environment.fs.exists(\u0060${runtime}/config.json\u0060), '初始化应写入配置');"},{"k":"add","t":"  const lines = f.environment.fs.readTextFile(\u0060${runtime}/logs/perf.log\u0060).trim().split('\\n');"},{"k":"add","t":"  assert.ok(lines.map((line) => JSON.parse(line)).some((record) => record.kind === 'request' && record.status === 200),"},{"k":"add","t":"    '初始化后日志应包含成功请求的 JSON 记录');"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[{"path":"scripts/tests/ui/requirements/init-perf-bug-20261209-001.test.mjs","status":"A","added":["testInitRemainsAvailableWhenPerfLoggingIsEnabled"],"removed":[],"lines":{"added":["import assert from 'node:assert/strict';","import { test } from 'node:test';","import { expect } from '@playwright/test';","import { i_boardData, i_openReqBoard, i_BOARD_ROOT } from '../../lib/lite-board.mjs';","import { i_SEL } from '../../lib/req-selectors.mjs';","","/**"," * 场景：请求达到性能日志阈值时，空项目仍可从首页初始化。"," * 输入：未初始化项目，阈值为 0，从首页点击初始化。"," * 预期：初始化前显示引导且无运行目录，初始化后看板、配置和请求日志均可用。"," * 单号：BUG-20261209-001。"," */","test('testInitRemainsAvailableWhenPerfLoggingIsEnabled', async function testInitRemainsAvailableWhenPerfLoggingIsEnabled(t) {","  const originalThreshold = process.env.ATB_PERF_THRESHOLD_MS;","  t.after(() => {","    if (originalThreshold === undefined) delete process.env.ATB_PERF_THRESHOLD_MS;","    else process.env.ATB_PERF_THRESHOLD_MS = originalThreshold;","  });","  process.env.ATB_PERF_THRESHOLD_MS = '0';","  const f = await i_openReqBoard(t, i_boardData({ uninitializedBoard: true }));","  const runtime = \u0060${i_BOARD_ROOT}/runtime\u0060;","  // 预期：首轮请求结束后，卡片可操作，运行目录未被日志创建。","  await expect(f.page.locator(i_SEL.initCard), '阈值为零时仍应显示初始化卡片').toBeVisible();","  assert.equal(f.environment.fs.exists(runtime), false, '初始化前性能日志不得创建运行目录');","","  await f.page.locator(i_SEL.initButton).click();","  // 预期：初始化成功后，配置写入且后续看板请求照常写入日志。","  await expect(f.page.locator(i_SEL.board), '初始化后应显示看板').toBeVisible();","  assert.ok(f.environment.fs.exists(\u0060${runtime}/config.json\u0060), '初始化应写入配置');","  const lines = f.environment.fs.readTextFile(\u0060${runtime}/logs/perf.log\u0060).trim().split('\\n');","  assert.ok(lines.map((line) => JSON.parse(line)).some((record) => record.kind === 'request' && record.status === 200),","    '初始化后日志应包含成功请求的 JSON 记录');","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"import assert from 'node:assert/strict';"},{"k":"add","t":"import { test } from 'node:test';"},{"k":"add","t":"import { expect } from '@playwright/test';"},{"k":"add","t":"import { i_boardData, i_openReqBoard, i_BOARD_ROOT } from '../../lib/lite-board.mjs';"},{"k":"add","t":"import { i_SEL } from '../../lib/req-selectors.mjs';"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：请求达到性能日志阈值时，空项目仍可从首页初始化。"},{"k":"add","t":" * 输入：未初始化项目，阈值为 0，从首页点击初始化。"},{"k":"add","t":" * 预期：初始化前显示引导且无运行目录，初始化后看板、配置和请求日志均可用。"},{"k":"add","t":" * 单号：BUG-20261209-001。"},{"k":"add","t":" */"},{"k":"add","t":"test('testInitRemainsAvailableWhenPerfLoggingIsEnabled', async function testInitRemainsAvailableWhenPerfLoggingIsEnabled(t) {"},{"k":"add","t":"  const originalThreshold = process.env.ATB_PERF_THRESHOLD_MS;"},{"k":"add","t":"  t.after(() => {"},{"k":"add","t":"    if (originalThreshold === undefined) delete process.env.ATB_PERF_THRESHOLD_MS;"},{"k":"add","t":"    else process.env.ATB_PERF_THRESHOLD_MS = originalThreshold;"},{"k":"add","t":"  });"},{"k":"add","t":"  process.env.ATB_PERF_THRESHOLD_MS = '0';"},{"k":"add","t":"  const f = await i_openReqBoard(t, i_boardData({ uninitializedBoard: true }));"},{"k":"add","t":"  const runtime = \u0060${i_BOARD_ROOT}/runtime\u0060;"},{"k":"add","t":"  // 预期：首轮请求结束后，卡片可操作，运行目录未被日志创建。"},{"k":"add","t":"  await expect(f.page.locator(i_SEL.initCard), '阈值为零时仍应显示初始化卡片').toBeVisible();"},{"k":"add","t":"  assert.equal(f.environment.fs.exists(runtime), false, '初始化前性能日志不得创建运行目录');"},{"k":"add","t":""},{"k":"add","t":"  await f.page.locator(i_SEL.initButton).click();"},{"k":"add","t":"  // 预期：初始化成功后，配置写入且后续看板请求照常写入日志。"},{"k":"add","t":"  await expect(f.page.locator(i_SEL.board), '初始化后应显示看板').toBeVisible();"},{"k":"add","t":"  assert.ok(f.environment.fs.exists(\u0060${runtime}/config.json\u0060), '初始化应写入配置');"},{"k":"add","t":"  const lines = f.environment.fs.readTextFile(\u0060${runtime}/logs/perf.log\u0060).trim().split('\\n');"},{"k":"add","t":"  assert.ok(lines.map((line) => JSON.parse(line)).some((record) => record.kind === 'request' && record.status === 200),"},{"k":"add","t":"    '初始化后日志应包含成功请求的 JSON 记录');"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261209-001/README.md","status":"M"}],"entryFields":[],"testCases":{"total":null,"invalidRefs":[]}}
```
