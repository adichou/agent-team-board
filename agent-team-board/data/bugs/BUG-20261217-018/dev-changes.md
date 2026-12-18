## 概览

- 关联提交：3 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：3 个
- 变更行数：新增 3 行 · 修改 1 行 · 删除 0 行

## 配置变更

- 本轮无

## 测试用例变更

- 用例总数：1（test-cases.md 登记引用解析到的现存用例）
- b19aa6f test: 任务设置「测试运行器」保存按钮报错 saveTaskSettingsFlow is not a function BUG-20261217-018
  - `scripts/tests/ui/setting/test-runner-save-bug-20261217-018.test.mjs`（新增文件）：行 +40 −0
    - + import assert from 'node:assert/strict';
    - + import { test } from 'node:test';
    - + import { expect } from '@playwright/test';
    - + import { i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
    - + import { i_openSettings } from '../../lib/setting_util.mjs';
    - + 
    - + /**
    - +  * 场景：通过任务设置保存测试运行器配置并刷新。
    - +  * 输入：TypeScript 项目、目录 tests、显式测试命令。
    - +  * 预期：提示保存成功，两个字段写入设置文件并可从页面读回。
    - +  * 单号：BUG-20261217-018。
    - +  */
    - + test('SC-01 测试运行器设置通过按钮保存并读回', async function test_SC01_测试运行器设置通过按钮保存并读回(t) {
    - +   // 输入：播种 TypeScript 项目，从真实设置页面填写两个字段。
    - +   const f = await i_openSettings(t, { seed(fs) {
    - +     fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ devDependencies: { typescript: '5.9.3' } }));
    - +   } });
    - +   const dirs = f.page.locator('#trtDirs');
    - +   const command = f.page.locator('#trtTsTestCommand');
    - +   const tsCommand = 'node --import tsx --test';
    - +   await dirs.fill('tests');
    - +   await command.fill(tsCommand);
    - +   await f.page.locator('#trtSave').click();
    - + 
    - +   // 预期 1：保存按钮触发成功反馈。
    - +   await expect(f.page.locator('#trtSave'), '保存结算后按钮应恢复可用').toBeEnabled();
    - +   const status = await f.page.locator('#trtStatus').textContent();
    - +   assert.equal(status, '已保存测试运行器设置', '测试运行器状态应显示保存成功');
    - + 
    - +   // 预期 2：生产服务真实持久化两项配置。
    - +   const saved = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/tasks/settings.json`));
    - +   assert.deepEqual(saved.testing.testDirs, ['tests'], '设置文件应包含填写的测试目录');
    - +   assert.equal(saved.testing.tsTestCommand, tsCommand, '设置文件应包含填写的 TypeScript 命令');
    - + 
    - +   // 输入：整页刷新。
    - +   await f.page.reload();
    - +   // 预期 3：页面重新加载文件中的两个值。
    - +   await expect(dirs, '刷新后应读回测试目录').toHaveValue('tests');
    - +   await expect(command, '刷新后应读回 TypeScript 命令').toHaveValue(tsCommand);
    - + });

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 2609502 doc: 任务设置「测试运行器」保存按钮报错 saveTaskSettingsFlow is not a function BUG-20261217-018
  - `agent-team-board/data/bugs/BUG-20261217-018/README.md`（修改文件）：行 +14 −4
    - + ## 问题现象
    - + 设置没有写入 `agent-team-board/runtime/tasks/settings.json`。受影响的是整个「测试运行器」分区：当前界面展示的测试目录及按技术栈出现的 Swift target、TypeScript 测试命令均经同一按钮保存。
    - + ## 预期行为
    - + ### 验收条件
    - + 
    - + 保存请求未完成时，按钮显示「保存中…」并禁止重复提交。请求失败时显示原因，保留输入供重试，按钮恢复可用。
    - + 
    - + ## 界面展示
    - + 
    - + 「测试运行器」分区按技术栈显示对应输入，保存按钮和状态提示位于输入下方。[可交互演示](./ui-demo.html) 可切换缺陷与修复后的反馈，并体验空值、保存中及失败重试。
    - + 
    - + ## 规格
    - + 
    - + - EXPECT-01 从页面保存测试目录和 TypeScript 测试命令，成功后写入设置文件，刷新读回两项配置。
    - − ## 现象
    - − 设置没有写入 `agent-team-board/runtime/tasks/settings.json`。受影响的是整个「测试运行器」分区：测试目录、Swift target、scheme、destination、Python 命令、TypeScript 测试命令，全部无法从界面保存。
    - − ## 期望行为
    - − ## 验收条件
## 产品文档变更

- 本轮无

## 本次合回的文件

- `scripts/web/app.js`
- `scripts/tests/ui/setting/test-runner-save-bug-20261217-018.test.mjs`
- `agent-team-board/data/bugs/BUG-20261217-018/README.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261217-018","commits":3,"excluded":0,"unreadable":[],"lineStats":{"added":3,"modified":1,"deleted":0},"timeline":[{"short":"2609502","subject":"doc: 任务设置「测试运行器」保存按钮报错 saveTaskSettingsFlow is not a function BUG-20261217-018","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261217-018/README.md","status":"M","lines":{"added":["## 问题现象","设置没有写入 \u0060agent-team-board/runtime/tasks/settings.json\u0060。受影响的是整个「测试运行器」分区：当前界面展示的测试目录及按技术栈出现的 Swift target、TypeScript 测试命令均经同一按钮保存。","## 预期行为","### 验收条件","","保存请求未完成时，按钮显示「保存中…」并禁止重复提交。请求失败时显示原因，保留输入供重试，按钮恢复可用。","","## 界面展示","","「测试运行器」分区按技术栈显示对应输入，保存按钮和状态提示位于输入下方。[可交互演示](./ui-demo.html) 可切换缺陷与修复后的反馈，并体验空值、保存中及失败重试。","","## 规格","","- EXPECT-01 从页面保存测试目录和 TypeScript 测试命令，成功后写入设置文件，刷新读回两项配置。"],"removed":["## 现象","设置没有写入 \u0060agent-team-board/runtime/tasks/settings.json\u0060。受影响的是整个「测试运行器」分区：测试目录、Swift target、scheme、destination、Python 命令、TypeScript 测试命令，全部无法从界面保存。","## 期望行为","## 验收条件"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":5,"rows":[{"k":"ctx","t":"- 引入来源：REQ-20261203-001（引入「测试运行器」面板时，保存按钮的调用写错了对象）"},{"k":"ctx","t":"- 创建：2026-12-17T02:24:18.302Z"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"add","t":"## 问题现象"},{"k":"ctx","t":""},{"k":"ctx","t":"在任意项目的 Status Board 打开「任务设置 → 测试运行器」，填写任意一项（例如测试目录填 \u0060tests\u0060）后点「保存」，按钮下方提示："},{"k":"ctx","t":""}]},{"start":13,"rows":[{"k":"ctx","t":"保存失败：f_applicationActions(...).settings.saveTaskSettingsFlow is not a function"},{"k":"ctx","t":"\u0060\u0060\u0060"},{"k":"ctx","t":""},{"k":"del","t":"设置没有写入 \u0060agent-team-board/runtime/tasks/settings.json\u0060。受影响的是整个「测试运行器」分区：测试目录、Swift target、scheme、destination、Python 命令、TypeScript 测试命令，全部无法从界面保存。"},{"k":"add","t":"设置没有写入 \u0060agent-team-board/runtime/tasks/settings.json\u0060。受影响的是整个「测试运行器」分区：当前界面展示的测试目录及按技术栈出现的 Swift target、TypeScript 测试命令均经同一按钮保存。"},{"k":"ctx","t":""},{"k":"ctx","t":"同一页面的其它保存入口（完善流转、定时发布、litenvi 开关、依赖库本地调试）不受影响。"},{"k":"ctx","t":""}]},{"start":23,"rows":[{"k":"ctx","t":"2. 滚动到「测试运行器」分区，在「测试目录」里填一行 \u0060tests\u0060。"},{"k":"ctx","t":"3. 点「保存」。"},{"k":"ctx","t":""},{"k":"del","t":"## 期望行为"},{"k":"add","t":"## 预期行为"},{"k":"ctx","t":""},{"k":"ctx","t":"保存成功，状态栏显示「已保存测试运行器设置」；刷新页面后输入框里仍是刚才填的值；\u0060settings.json\u0060 的 \u0060testing\u0060 分区写入对应内容。"},{"k":"ctx","t":""},{"k":"del","t":"## 验收条件"},{"k":"add","t":"### 验收条件"},{"k":"ctx","t":""},{"k":"ctx","t":"1. 界面上点保存成功，刷新后读回一致，覆盖测试目录与 TypeScript 测试命令两个字段。"},{"k":"ctx","t":"2. 补一条从页面操作的用例（打开任务设置 → 填测试目录 → 点保存 → 刷新后读回），在修复前是红灯。原有 \u0060SC-TR-03\u0060 直接调接口、不经过按钮，不能作为本按钮的防护。"},{"k":"ctx","t":"3. 运行 lint 与设置模块关联用例。"},{"k":"add","t":""},{"k":"add","t":"保存请求未完成时，按钮显示「保存中…」并禁止重复提交。请求失败时显示原因，保留输入供重试，按钮恢复可用。"},{"k":"add","t":""},{"k":"add","t":"## 界面展示"},{"k":"add","t":""},{"k":"add","t":"「测试运行器」分区按技术栈显示对应输入，保存按钮和状态提示位于输入下方。[可交互演示](./ui-demo.html) 可切换缺陷与修复后的反馈，并体验空值、保存中及失败重试。"},{"k":"add","t":""},{"k":"add","t":"## 规格"},{"k":"add","t":""},{"k":"add","t":"- EXPECT-01 从页面保存测试目录和 TypeScript 测试命令，成功后写入设置文件，刷新读回两项配置。"}]}]}}],"productDocs":[],"entryFields":[]},{"short":"b19aa6f","subject":"test: 任务设置「测试运行器」保存按钮报错 saveTaskSettingsFlow is not a function BUG-20261217-018","config":[],"tests":[{"path":"scripts/tests/ui/setting/test-runner-save-bug-20261217-018.test.mjs","status":"A","added":["SC-01 测试运行器设置通过按钮保存并读回"],"removed":[],"modified":[],"unchanged":[],"harness":false,"unknown":false,"lines":{"added":["import assert from 'node:assert/strict';","import { test } from 'node:test';","import { expect } from '@playwright/test';","import { i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';","import { i_openSettings } from '../../lib/setting_util.mjs';","","/**"," * 场景：通过任务设置保存测试运行器配置并刷新。"," * 输入：TypeScript 项目、目录 tests、显式测试命令。"," * 预期：提示保存成功，两个字段写入设置文件并可从页面读回。"," * 单号：BUG-20261217-018。"," */","test('SC-01 测试运行器设置通过按钮保存并读回', async function test_SC01_测试运行器设置通过按钮保存并读回(t) {","  // 输入：播种 TypeScript 项目，从真实设置页面填写两个字段。","  const f = await i_openSettings(t, { seed(fs) {","    fs.writeFileSync(\u0060${i_PROJECT_ROOT}/package.json\u0060, JSON.stringify({ devDependencies: { typescript: '5.9.3' } }));","  } });","  const dirs = f.page.locator('#trtDirs');","  const command = f.page.locator('#trtTsTestCommand');","  const tsCommand = 'node --import tsx --test';","  await dirs.fill('tests');","  await command.fill(tsCommand);","  await f.page.locator('#trtSave').click();","","  // 预期 1：保存按钮触发成功反馈。","  await expect(f.page.locator('#trtSave'), '保存结算后按钮应恢复可用').toBeEnabled();","  const status = await f.page.locator('#trtStatus').textContent();","  assert.equal(status, '已保存测试运行器设置', '测试运行器状态应显示保存成功');","","  // 预期 2：生产服务真实持久化两项配置。","  const saved = JSON.parse(f.environment.fs.readTextFile(\u0060${i_BOARD_ROOT}/runtime/tasks/settings.json\u0060));","  assert.deepEqual(saved.testing.testDirs, ['tests'], '设置文件应包含填写的测试目录');","  assert.equal(saved.testing.tsTestCommand, tsCommand, '设置文件应包含填写的 TypeScript 命令');","","  // 输入：整页刷新。","  await f.page.reload();","  // 预期 3：页面重新加载文件中的两个值。","  await expect(dirs, '刷新后应读回测试目录').toHaveValue('tests');","  await expect(command, '刷新后应读回 TypeScript 命令').toHaveValue(tsCommand);","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"import assert from 'node:assert/strict';"},{"k":"add","t":"import { test } from 'node:test';"},{"k":"add","t":"import { expect } from '@playwright/test';"},{"k":"add","t":"import { i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';"},{"k":"add","t":"import { i_openSettings } from '../../lib/setting_util.mjs';"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：通过任务设置保存测试运行器配置并刷新。"},{"k":"add","t":" * 输入：TypeScript 项目、目录 tests、显式测试命令。"},{"k":"add","t":" * 预期：提示保存成功，两个字段写入设置文件并可从页面读回。"},{"k":"add","t":" * 单号：BUG-20261217-018。"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-01 测试运行器设置通过按钮保存并读回', async function test_SC01_测试运行器设置通过按钮保存并读回(t) {"},{"k":"add","t":"  // 输入：播种 TypeScript 项目，从真实设置页面填写两个字段。"},{"k":"add","t":"  const f = await i_openSettings(t, { seed(fs) {"},{"k":"add","t":"    fs.writeFileSync(\u0060${i_PROJECT_ROOT}/package.json\u0060, JSON.stringify({ devDependencies: { typescript: '5.9.3' } }));"},{"k":"add","t":"  } });"},{"k":"add","t":"  const dirs = f.page.locator('#trtDirs');"},{"k":"add","t":"  const command = f.page.locator('#trtTsTestCommand');"},{"k":"add","t":"  const tsCommand = 'node --import tsx --test';"},{"k":"add","t":"  await dirs.fill('tests');"},{"k":"add","t":"  await command.fill(tsCommand);"},{"k":"add","t":"  await f.page.locator('#trtSave').click();"},{"k":"add","t":""},{"k":"add","t":"  // 预期 1：保存按钮触发成功反馈。"},{"k":"add","t":"  await expect(f.page.locator('#trtSave'), '保存结算后按钮应恢复可用').toBeEnabled();"},{"k":"add","t":"  const status = await f.page.locator('#trtStatus').textContent();"},{"k":"add","t":"  assert.equal(status, '已保存测试运行器设置', '测试运行器状态应显示保存成功');"},{"k":"add","t":""},{"k":"add","t":"  // 预期 2：生产服务真实持久化两项配置。"},{"k":"add","t":"  const saved = JSON.parse(f.environment.fs.readTextFile(\u0060${i_BOARD_ROOT}/runtime/tasks/settings.json\u0060));"},{"k":"add","t":"  assert.deepEqual(saved.testing.testDirs, ['tests'], '设置文件应包含填写的测试目录');"},{"k":"add","t":"  assert.equal(saved.testing.tsTestCommand, tsCommand, '设置文件应包含填写的 TypeScript 命令');"},{"k":"add","t":""},{"k":"add","t":"  // 输入：整页刷新。"},{"k":"add","t":"  await f.page.reload();"},{"k":"add","t":"  // 预期 3：页面重新加载文件中的两个值。"},{"k":"add","t":"  await expect(dirs, '刷新后应读回测试目录').toHaveValue('tests');"},{"k":"add","t":"  await expect(command, '刷新后应读回 TypeScript 命令').toHaveValue(tsCommand);"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[],"productDocs":[],"entryFields":[]},{"short":"c6027f3","subject":"fix: 任务设置「测试运行器」保存按钮报错 saveTaskSettingsFlow is not a function BUG-20261217-018","config":[],"tests":[],"api":[],"docs":[],"productDocs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[{"path":"scripts/tests/ui/setting/test-runner-save-bug-20261217-018.test.mjs","status":"A","added":["SC-01 测试运行器设置通过按钮保存并读回"],"removed":[],"lines":{"added":["import assert from 'node:assert/strict';","import { test } from 'node:test';","import { expect } from '@playwright/test';","import { i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';","import { i_openSettings } from '../../lib/setting_util.mjs';","","/**"," * 场景：通过任务设置保存测试运行器配置并刷新。"," * 输入：TypeScript 项目、目录 tests、显式测试命令。"," * 预期：提示保存成功，两个字段写入设置文件并可从页面读回。"," * 单号：BUG-20261217-018。"," */","test('SC-01 测试运行器设置通过按钮保存并读回', async function test_SC01_测试运行器设置通过按钮保存并读回(t) {","  // 输入：播种 TypeScript 项目，从真实设置页面填写两个字段。","  const f = await i_openSettings(t, { seed(fs) {","    fs.writeFileSync(\u0060${i_PROJECT_ROOT}/package.json\u0060, JSON.stringify({ devDependencies: { typescript: '5.9.3' } }));","  } });","  const dirs = f.page.locator('#trtDirs');","  const command = f.page.locator('#trtTsTestCommand');","  const tsCommand = 'node --import tsx --test';","  await dirs.fill('tests');","  await command.fill(tsCommand);","  await f.page.locator('#trtSave').click();","","  // 预期 1：保存按钮触发成功反馈。","  await expect(f.page.locator('#trtSave'), '保存结算后按钮应恢复可用').toBeEnabled();","  const status = await f.page.locator('#trtStatus').textContent();","  assert.equal(status, '已保存测试运行器设置', '测试运行器状态应显示保存成功');","","  // 预期 2：生产服务真实持久化两项配置。","  const saved = JSON.parse(f.environment.fs.readTextFile(\u0060${i_BOARD_ROOT}/runtime/tasks/settings.json\u0060));","  assert.deepEqual(saved.testing.testDirs, ['tests'], '设置文件应包含填写的测试目录');","  assert.equal(saved.testing.tsTestCommand, tsCommand, '设置文件应包含填写的 TypeScript 命令');","","  // 输入：整页刷新。","  await f.page.reload();","  // 预期 3：页面重新加载文件中的两个值。","  await expect(dirs, '刷新后应读回测试目录').toHaveValue('tests');","  await expect(command, '刷新后应读回 TypeScript 命令').toHaveValue(tsCommand);","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"import assert from 'node:assert/strict';"},{"k":"add","t":"import { test } from 'node:test';"},{"k":"add","t":"import { expect } from '@playwright/test';"},{"k":"add","t":"import { i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';"},{"k":"add","t":"import { i_openSettings } from '../../lib/setting_util.mjs';"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：通过任务设置保存测试运行器配置并刷新。"},{"k":"add","t":" * 输入：TypeScript 项目、目录 tests、显式测试命令。"},{"k":"add","t":" * 预期：提示保存成功，两个字段写入设置文件并可从页面读回。"},{"k":"add","t":" * 单号：BUG-20261217-018。"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-01 测试运行器设置通过按钮保存并读回', async function test_SC01_测试运行器设置通过按钮保存并读回(t) {"},{"k":"add","t":"  // 输入：播种 TypeScript 项目，从真实设置页面填写两个字段。"},{"k":"add","t":"  const f = await i_openSettings(t, { seed(fs) {"},{"k":"add","t":"    fs.writeFileSync(\u0060${i_PROJECT_ROOT}/package.json\u0060, JSON.stringify({ devDependencies: { typescript: '5.9.3' } }));"},{"k":"add","t":"  } });"},{"k":"add","t":"  const dirs = f.page.locator('#trtDirs');"},{"k":"add","t":"  const command = f.page.locator('#trtTsTestCommand');"},{"k":"add","t":"  const tsCommand = 'node --import tsx --test';"},{"k":"add","t":"  await dirs.fill('tests');"},{"k":"add","t":"  await command.fill(tsCommand);"},{"k":"add","t":"  await f.page.locator('#trtSave').click();"},{"k":"add","t":""},{"k":"add","t":"  // 预期 1：保存按钮触发成功反馈。"},{"k":"add","t":"  await expect(f.page.locator('#trtSave'), '保存结算后按钮应恢复可用').toBeEnabled();"},{"k":"add","t":"  const status = await f.page.locator('#trtStatus').textContent();"},{"k":"add","t":"  assert.equal(status, '已保存测试运行器设置', '测试运行器状态应显示保存成功');"},{"k":"add","t":""},{"k":"add","t":"  // 预期 2：生产服务真实持久化两项配置。"},{"k":"add","t":"  const saved = JSON.parse(f.environment.fs.readTextFile(\u0060${i_BOARD_ROOT}/runtime/tasks/settings.json\u0060));"},{"k":"add","t":"  assert.deepEqual(saved.testing.testDirs, ['tests'], '设置文件应包含填写的测试目录');"},{"k":"add","t":"  assert.equal(saved.testing.tsTestCommand, tsCommand, '设置文件应包含填写的 TypeScript 命令');"},{"k":"add","t":""},{"k":"add","t":"  // 输入：整页刷新。"},{"k":"add","t":"  await f.page.reload();"},{"k":"add","t":"  // 预期 3：页面重新加载文件中的两个值。"},{"k":"add","t":"  await expect(dirs, '刷新后应读回测试目录').toHaveValue('tests');"},{"k":"add","t":"  await expect(command, '刷新后应读回 TypeScript 命令').toHaveValue(tsCommand);"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261217-018/README.md","status":"M"}],"productDocs":[],"entryFields":[],"testCases":{"total":1,"invalidRefs":[]}}
```
