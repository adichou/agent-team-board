## 概览

- 关联提交：3 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：4 个
- 变更行数：新增 2 行 · 修改 3 行 · 删除 0 行

## 配置变更

- 本轮无

## 测试用例变更

- 用例总数：2（test-cases.md 登记引用解析到的现存用例）
- 5fc2079 test: 待人工决策的答复把 200 字的限制放到到 2000 字 REQ-20261217-011
  - `scripts/tests/ui/requirements/hold-answer-limit-req-20261217-011.test.mjs`（新增文件）：行 +67 −0
    - + import assert from 'node:assert/strict';
    - + import { test } from 'node:test';
    - + import { expect } from '@playwright/test';
    - + import { i_BOARD_ROOT, i_boardData, i_item, i_openReqBoard, i_seedHold } from '../../lib/lite-board.mjs';
    - + import { i_holdQuestion, i_SEL } from '../../lib/req-selectors.mjs';
    - + 
    - + const f_item = i_item(1, { status: 'in-progress', owner: 'codex' });
    - + const f_valid = '甲'.repeat(1999) + '𠮷';
    - + 
    - + async function f_open(t) {
    - +   const board = await i_openReqBoard(t, i_boardData({
    - +     items: [f_item],
    - +     seed: (fs) => i_seedHold(fs, f_item.id),
    - +   }));
    - +   const open = board.page.locator(`[data-hold-id="${f_item.id}"]`).locator(i_SEL.holdAnswerButton);
    - +   await open.click();
    - +   const input = board.page.locator(i_holdQuestion('q1'));
    - +   await expect(input, 'q1 答复框应可编辑').toBeVisible();
    - +   return {
    - +     input,
    - +     open,
    - +     close: board.page.locator(i_SEL.holdPanelCancel),
    - +     save: board.page.locator(i_SEL.holdPanelSave),
    - +     message: board.page.locator(i_SEL.holdPanelMessage),
    - +     read: () => board.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/holds/holds.json`),
    - +   };
    - + }
    - + 
    - + /**
    - +  * 单号：REQ-20261217-011。
    - +  * 场景：保存恰好 2000 字的决策答复。
    - +  * 输入：q1 输入 1999 个汉字和 1 个扩展汉字，q2 留空，点击保存。
    - +  * 预期：提示草稿已保存，q1 全文落盘，q2 仍未答。
    - +  */
    - + test('SC-01 保存恰好 2000 字的决策答复', async function testSaveExactAnswerLimit(t) {
    - +   const panel = await f_open(t);
    - +   assert.equal(JSON.parse(panel.read()).items[f_item.id].questions[0].answer, null, 'q1 初始未答');
    - +   await panel.input.fill(f_valid);
    - +   await panel.save.click();
    - +   await expect(panel.message, '保存后应显示反馈').not.toBeEmpty();
    - +   assert.match(await panel.message.innerText(), /草稿已保存，尚缺 1 项/, '2000 字答复应完整保存为草稿');
    - +   const [first, second] = JSON.parse(panel.read()).items[f_item.id].questions;
    - +   assert.equal(first.answer, f_valid, '落盘答复应保留全文');
    - +   assert.equal(second.answer, null, '未填写的 q2 应保持未答');
    - +   await panel.close.click();
    - +   await panel.open.click();
    - +   await expect(panel.input, '重开面板应回显已保存的全文').toHaveValue(f_valid);
    - + });
    - + 
    - + /**
    - +  * 单号：REQ-20261217-011。
    - +  * 场景：拒绝超过 2000 字的决策答复。
    - +  * 输入：q1 输入 2001 字，点击保存。
    - +  * 预期：提示上限为 2000 字，保留输入并允许重试，账本未改变。
    - +  */
    - + test('SC-02 拒绝超过 2000 字的决策答复', async function testRejectOverAnswerLimit(t) {
    - +   const panel = await f_open(t);
    - +   const before = panel.read();
    - +   const overLimit = f_valid + '乙';
    - +   await panel.input.fill(overLimit);
    - +   await panel.save.click();
    - +   await expect(panel.message, '保存后应显示反馈').not.toBeEmpty();
    - +   assert.match(await panel.message.innerText(), /答复过长.*2000/, '拒绝时应说明实际可用的 2000 字上限');
    - +   assert.equal(await panel.input.inputValue(), overLimit, '应保留原输入供修改');
    - +   await expect(panel.save, '拒绝后应可重试').toBeEnabled();
    - +   assert.equal(panel.read(), before, '拒绝保存时决策账本不应变化');
    - + });

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 6d0c1dd doc: 待人工决策的答复把 200 字的限制放到到 2000 字 REQ-20261217-011
  - `agent-team-board/data/requirements/REQ-20261217-011/README.md`（修改文件）：行 +15 −4
    - + ## 背景
    - + 处理待人工决策条目时，用户在看板「作答」面板逐题填写答复，也可加载问题文件回填后再保存。保存的答复供后续复工使用。
    - + ## 痛点
    - + 当前每题人工答复最多 200 字，超出时保存被拒。需要在同一题中保留更长的答复，上限提高到 2000 字。
    - + 
    - + ## 规格
    - + 
    - + - **SPEC-01 保存较长答复**：待人工决策的单题答复去掉首尾空白后，最多允许 2000 个 Unicode 码点。面板手动输入或加载文件回填后，点击「保存决策」可完整保存，重新打开可见全文。部分答复仍按草稿处理。
    - + - **SPEC-02 拒绝超长答复**：单题答复超过 2000 字时，保存失败并提示 2000 字上限。面板保留原输入供修改，已保存的决策和作答进度无变化。
    - + 
    - + 2000 字上限适用于答复正文。补充说明、决策问题、受阻原因及分析确认维持各自现有校验。校验由决策保存入口统一执行，命令行提交与看板保存采用同一上限。
    - + 
    - + ### 界面展示
    - + 
    - + [打开交互演示](./ui-demo.html)。面板上方显示条目与未答进度，中间按题展示答复框和可选补充说明，底部固定「加载答案」「关闭」「保存决策」。空答复时提示填写，保存中禁用重复提交，成功后更新进度。拒绝超长答复或保存失败时，在底部提示原因并保留原文。
    - − ## 描述
    - − （待补充）
    - − ## 验收标准
    - − - [ ] （待补充）
## 产品文档变更

- 本轮无

## 本次合回的文件

- `scripts/lib/hold-states.mjs`
- `scripts/lib/hold-store.mjs`
- `scripts/tests/ui/requirements/hold-answer-limit-req-20261217-011.test.mjs`
- `agent-team-board/data/requirements/REQ-20261217-011/README.md`

## 界面数据

```dev-changes-json
{"itemId":"REQ-20261217-011","commits":3,"excluded":0,"unreadable":[],"lineStats":{"added":2,"modified":3,"deleted":0},"timeline":[{"short":"6d0c1dd","subject":"doc: 待人工决策的答复把 200 字的限制放到到 2000 字 REQ-20261217-011","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/requirements/REQ-20261217-011/README.md","status":"M","lines":{"added":["## 背景","处理待人工决策条目时，用户在看板「作答」面板逐题填写答复，也可加载问题文件回填后再保存。保存的答复供后续复工使用。","## 痛点","当前每题人工答复最多 200 字，超出时保存被拒。需要在同一题中保留更长的答复，上限提高到 2000 字。","","## 规格","","- **SPEC-01 保存较长答复**：待人工决策的单题答复去掉首尾空白后，最多允许 2000 个 Unicode 码点。面板手动输入或加载文件回填后，点击「保存决策」可完整保存，重新打开可见全文。部分答复仍按草稿处理。","- **SPEC-02 拒绝超长答复**：单题答复超过 2000 字时，保存失败并提示 2000 字上限。面板保留原输入供修改，已保存的决策和作答进度无变化。","","2000 字上限适用于答复正文。补充说明、决策问题、受阻原因及分析确认维持各自现有校验。校验由决策保存入口统一执行，命令行提交与看板保存采用同一上限。","","### 界面展示","","[打开交互演示](./ui-demo.html)。面板上方显示条目与未答进度，中间按题展示答复框和可选补充说明，底部固定「加载答案」「关闭」「保存决策」。空答复时提示填写，保存中禁用重复提交，成功后更新进度。拒绝超长答复或保存失败时，在底部提示原因并保留原文。"],"removed":["## 描述","（待补充）","## 验收标准","- [ ] （待补充）"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":3,"rows":[{"k":"ctx","t":"- 状态：submitted（待人工接受）"},{"k":"ctx","t":"- 创建：2026-12-17T08:53:11.712Z"},{"k":"ctx","t":""},{"k":"del","t":"## 描述"},{"k":"add","t":"## 背景"},{"k":"ctx","t":""},{"k":"del","t":"（待补充）"},{"k":"add","t":"处理待人工决策条目时，用户在看板「作答」面板逐题填写答复，也可加载问题文件回填后再保存。保存的答复供后续复工使用。"},{"k":"ctx","t":""},{"k":"del","t":"## 验收标准"},{"k":"add","t":"## 痛点"},{"k":"ctx","t":""},{"k":"del","t":"- [ ] （待补充）"},{"k":"add","t":"当前每题人工答复最多 200 字，超出时保存被拒。需要在同一题中保留更长的答复，上限提高到 2000 字。"},{"k":"add","t":""},{"k":"add","t":"## 规格"},{"k":"add","t":""},{"k":"add","t":"- **SPEC-01 保存较长答复**：待人工决策的单题答复去掉首尾空白后，最多允许 2000 个 Unicode 码点。面板手动输入或加载文件回填后，点击「保存决策」可完整保存，重新打开可见全文。部分答复仍按草稿处理。"},{"k":"add","t":"- **SPEC-02 拒绝超长答复**：单题答复超过 2000 字时，保存失败并提示 2000 字上限。面板保留原输入供修改，已保存的决策和作答进度无变化。"},{"k":"add","t":""},{"k":"add","t":"2000 字上限适用于答复正文。补充说明、决策问题、受阻原因及分析确认维持各自现有校验。校验由决策保存入口统一执行，命令行提交与看板保存采用同一上限。"},{"k":"add","t":""},{"k":"add","t":"### 界面展示"},{"k":"add","t":""},{"k":"add","t":"[打开交互演示](./ui-demo.html)。面板上方显示条目与未答进度，中间按题展示答复框和可选补充说明，底部固定「加载答案」「关闭」「保存决策」。空答复时提示填写，保存中禁用重复提交，成功后更新进度。拒绝超长答复或保存失败时，在底部提示原因并保留原文。"}]}]}}],"productDocs":[],"entryFields":[]},{"short":"5fc2079","subject":"test: 待人工决策的答复把 200 字的限制放到到 2000 字 REQ-20261217-011","config":[],"tests":[{"path":"scripts/tests/ui/requirements/hold-answer-limit-req-20261217-011.test.mjs","status":"A","added":["SC-01 保存恰好 2000 字的决策答复","SC-02 拒绝超过 2000 字的决策答复"],"removed":[],"modified":[],"unchanged":[],"harness":false,"unknown":false,"lines":{"added":["import assert from 'node:assert/strict';","import { test } from 'node:test';","import { expect } from '@playwright/test';","import { i_BOARD_ROOT, i_boardData, i_item, i_openReqBoard, i_seedHold } from '../../lib/lite-board.mjs';","import { i_holdQuestion, i_SEL } from '../../lib/req-selectors.mjs';","","const f_item = i_item(1, { status: 'in-progress', owner: 'codex' });","const f_valid = '甲'.repeat(1999) + '𠮷';","","async function f_open(t) {","  const board = await i_openReqBoard(t, i_boardData({","    items: [f_item],","    seed: (fs) => i_seedHold(fs, f_item.id),","  }));","  const open = board.page.locator(\u0060[data-hold-id=\"${f_item.id}\"]\u0060).locator(i_SEL.holdAnswerButton);","  await open.click();","  const input = board.page.locator(i_holdQuestion('q1'));","  await expect(input, 'q1 答复框应可编辑').toBeVisible();","  return {","    input,","    open,","    close: board.page.locator(i_SEL.holdPanelCancel),","    save: board.page.locator(i_SEL.holdPanelSave),","    message: board.page.locator(i_SEL.holdPanelMessage),","    read: () => board.environment.fs.readTextFile(\u0060${i_BOARD_ROOT}/runtime/holds/holds.json\u0060),","  };","}","","/**"," * 单号：REQ-20261217-011。"," * 场景：保存恰好 2000 字的决策答复。"," * 输入：q1 输入 1999 个汉字和 1 个扩展汉字，q2 留空，点击保存。"," * 预期：提示草稿已保存，q1 全文落盘，q2 仍未答。"," */","test('SC-01 保存恰好 2000 字的决策答复', async function testSaveExactAnswerLimit(t) {","  const panel = await f_open(t);","  assert.equal(JSON.parse(panel.read()).items[f_item.id].questions[0].answer, null, 'q1 初始未答');","  await panel.input.fill(f_valid);","  await panel.save.click();","  await expect(panel.message, '保存后应显示反馈').not.toBeEmpty();","  assert.match(await panel.message.innerText(), /草稿已保存，尚缺 1 项/, '2000 字答复应完整保存为草稿');","  const [first, second] = JSON.parse(panel.read()).items[f_item.id].questions;","  assert.equal(first.answer, f_valid, '落盘答复应保留全文');","  assert.equal(second.answer, null, '未填写的 q2 应保持未答');","  await panel.close.click();","  await panel.open.click();","  await expect(panel.input, '重开面板应回显已保存的全文').toHaveValue(f_valid);","});","","/**"," * 单号：REQ-20261217-011。"," * 场景：拒绝超过 2000 字的决策答复。"," * 输入：q1 输入 2001 字，点击保存。"," * 预期：提示上限为 2000 字，保留输入并允许重试，账本未改变。"," */","test('SC-02 拒绝超过 2000 字的决策答复', async function testRejectOverAnswerLimit(t) {","  const panel = await f_open(t);","  const before = panel.read();","  const overLimit = f_valid + '乙';","  await panel.input.fill(overLimit);","  await panel.save.click();","  await expect(panel.message, '保存后应显示反馈').not.toBeEmpty();","  assert.match(await panel.message.innerText(), /答复过长.*2000/, '拒绝时应说明实际可用的 2000 字上限');","  assert.equal(await panel.input.inputValue(), overLimit, '应保留原输入供修改');","  await expect(panel.save, '拒绝后应可重试').toBeEnabled();","  assert.equal(panel.read(), before, '拒绝保存时决策账本不应变化');","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"import assert from 'node:assert/strict';"},{"k":"add","t":"import { test } from 'node:test';"},{"k":"add","t":"import { expect } from '@playwright/test';"},{"k":"add","t":"import { i_BOARD_ROOT, i_boardData, i_item, i_openReqBoard, i_seedHold } from '../../lib/lite-board.mjs';"},{"k":"add","t":"import { i_holdQuestion, i_SEL } from '../../lib/req-selectors.mjs';"},{"k":"add","t":""},{"k":"add","t":"const f_item = i_item(1, { status: 'in-progress', owner: 'codex' });"},{"k":"add","t":"const f_valid = '甲'.repeat(1999) + '𠮷';"},{"k":"add","t":""},{"k":"add","t":"async function f_open(t) {"},{"k":"add","t":"  const board = await i_openReqBoard(t, i_boardData({"},{"k":"add","t":"    items: [f_item],"},{"k":"add","t":"    seed: (fs) => i_seedHold(fs, f_item.id),"},{"k":"add","t":"  }));"},{"k":"add","t":"  const open = board.page.locator(\u0060[data-hold-id=\"${f_item.id}\"]\u0060).locator(i_SEL.holdAnswerButton);"},{"k":"add","t":"  await open.click();"},{"k":"add","t":"  const input = board.page.locator(i_holdQuestion('q1'));"},{"k":"add","t":"  await expect(input, 'q1 答复框应可编辑').toBeVisible();"},{"k":"add","t":"  return {"},{"k":"add","t":"    input,"},{"k":"add","t":"    open,"},{"k":"add","t":"    close: board.page.locator(i_SEL.holdPanelCancel),"},{"k":"add","t":"    save: board.page.locator(i_SEL.holdPanelSave),"},{"k":"add","t":"    message: board.page.locator(i_SEL.holdPanelMessage),"},{"k":"add","t":"    read: () => board.environment.fs.readTextFile(\u0060${i_BOARD_ROOT}/runtime/holds/holds.json\u0060),"},{"k":"add","t":"  };"},{"k":"add","t":"}"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 单号：REQ-20261217-011。"},{"k":"add","t":" * 场景：保存恰好 2000 字的决策答复。"},{"k":"add","t":" * 输入：q1 输入 1999 个汉字和 1 个扩展汉字，q2 留空，点击保存。"},{"k":"add","t":" * 预期：提示草稿已保存，q1 全文落盘，q2 仍未答。"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-01 保存恰好 2000 字的决策答复', async function testSaveExactAnswerLimit(t) {"},{"k":"add","t":"  const panel = await f_open(t);"},{"k":"add","t":"  assert.equal(JSON.parse(panel.read()).items[f_item.id].questions[0].answer, null, 'q1 初始未答');"},{"k":"add","t":"  await panel.input.fill(f_valid);"},{"k":"add","t":"  await panel.save.click();"},{"k":"add","t":"  await expect(panel.message, '保存后应显示反馈').not.toBeEmpty();"},{"k":"add","t":"  assert.match(await panel.message.innerText(), /草稿已保存，尚缺 1 项/, '2000 字答复应完整保存为草稿');"},{"k":"add","t":"  const [first, second] = JSON.parse(panel.read()).items[f_item.id].questions;"},{"k":"add","t":"  assert.equal(first.answer, f_valid, '落盘答复应保留全文');"},{"k":"add","t":"  assert.equal(second.answer, null, '未填写的 q2 应保持未答');"},{"k":"add","t":"  await panel.close.click();"},{"k":"add","t":"  await panel.open.click();"},{"k":"add","t":"  await expect(panel.input, '重开面板应回显已保存的全文').toHaveValue(f_valid);"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 单号：REQ-20261217-011。"},{"k":"add","t":" * 场景：拒绝超过 2000 字的决策答复。"},{"k":"add","t":" * 输入：q1 输入 2001 字，点击保存。"},{"k":"add","t":" * 预期：提示上限为 2000 字，保留输入并允许重试，账本未改变。"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-02 拒绝超过 2000 字的决策答复', async function testRejectOverAnswerLimit(t) {"},{"k":"add","t":"  const panel = await f_open(t);"},{"k":"add","t":"  const before = panel.read();"},{"k":"add","t":"  const overLimit = f_valid + '乙';"},{"k":"add","t":"  await panel.input.fill(overLimit);"},{"k":"add","t":"  await panel.save.click();"},{"k":"add","t":"  await expect(panel.message, '保存后应显示反馈').not.toBeEmpty();"},{"k":"add","t":"  assert.match(await panel.message.innerText(), /答复过长.*2000/, '拒绝时应说明实际可用的 2000 字上限');"},{"k":"add","t":"  assert.equal(await panel.input.inputValue(), overLimit, '应保留原输入供修改');"},{"k":"add","t":"  await expect(panel.save, '拒绝后应可重试').toBeEnabled();"},{"k":"add","t":"  assert.equal(panel.read(), before, '拒绝保存时决策账本不应变化');"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[],"productDocs":[],"entryFields":[]},{"short":"bef926e","subject":"feat: 待人工决策的答复把 200 字的限制放到到 2000 字 REQ-20261217-011","config":[],"tests":[],"api":[],"docs":[],"productDocs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[{"path":"scripts/tests/ui/requirements/hold-answer-limit-req-20261217-011.test.mjs","status":"A","added":["SC-01 保存恰好 2000 字的决策答复","SC-02 拒绝超过 2000 字的决策答复"],"removed":[],"lines":{"added":["import assert from 'node:assert/strict';","import { test } from 'node:test';","import { expect } from '@playwright/test';","import { i_BOARD_ROOT, i_boardData, i_item, i_openReqBoard, i_seedHold } from '../../lib/lite-board.mjs';","import { i_holdQuestion, i_SEL } from '../../lib/req-selectors.mjs';","","const f_item = i_item(1, { status: 'in-progress', owner: 'codex' });","const f_valid = '甲'.repeat(1999) + '𠮷';","","async function f_open(t) {","  const board = await i_openReqBoard(t, i_boardData({","    items: [f_item],","    seed: (fs) => i_seedHold(fs, f_item.id),","  }));","  const open = board.page.locator(\u0060[data-hold-id=\"${f_item.id}\"]\u0060).locator(i_SEL.holdAnswerButton);","  await open.click();","  const input = board.page.locator(i_holdQuestion('q1'));","  await expect(input, 'q1 答复框应可编辑').toBeVisible();","  return {","    input,","    open,","    close: board.page.locator(i_SEL.holdPanelCancel),","    save: board.page.locator(i_SEL.holdPanelSave),","    message: board.page.locator(i_SEL.holdPanelMessage),","    read: () => board.environment.fs.readTextFile(\u0060${i_BOARD_ROOT}/runtime/holds/holds.json\u0060),","  };","}","","/**"," * 单号：REQ-20261217-011。"," * 场景：保存恰好 2000 字的决策答复。"," * 输入：q1 输入 1999 个汉字和 1 个扩展汉字，q2 留空，点击保存。"," * 预期：提示草稿已保存，q1 全文落盘，q2 仍未答。"," */","test('SC-01 保存恰好 2000 字的决策答复', async function testSaveExactAnswerLimit(t) {","  const panel = await f_open(t);","  assert.equal(JSON.parse(panel.read()).items[f_item.id].questions[0].answer, null, 'q1 初始未答');","  await panel.input.fill(f_valid);","  await panel.save.click();","  await expect(panel.message, '保存后应显示反馈').not.toBeEmpty();","  assert.match(await panel.message.innerText(), /草稿已保存，尚缺 1 项/, '2000 字答复应完整保存为草稿');","  const [first, second] = JSON.parse(panel.read()).items[f_item.id].questions;","  assert.equal(first.answer, f_valid, '落盘答复应保留全文');","  assert.equal(second.answer, null, '未填写的 q2 应保持未答');","  await panel.close.click();","  await panel.open.click();","  await expect(panel.input, '重开面板应回显已保存的全文').toHaveValue(f_valid);","});","","/**"," * 单号：REQ-20261217-011。"," * 场景：拒绝超过 2000 字的决策答复。"," * 输入：q1 输入 2001 字，点击保存。"," * 预期：提示上限为 2000 字，保留输入并允许重试，账本未改变。"," */","test('SC-02 拒绝超过 2000 字的决策答复', async function testRejectOverAnswerLimit(t) {","  const panel = await f_open(t);","  const before = panel.read();","  const overLimit = f_valid + '乙';","  await panel.input.fill(overLimit);","  await panel.save.click();","  await expect(panel.message, '保存后应显示反馈').not.toBeEmpty();","  assert.match(await panel.message.innerText(), /答复过长.*2000/, '拒绝时应说明实际可用的 2000 字上限');","  assert.equal(await panel.input.inputValue(), overLimit, '应保留原输入供修改');","  await expect(panel.save, '拒绝后应可重试').toBeEnabled();","  assert.equal(panel.read(), before, '拒绝保存时决策账本不应变化');","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"import assert from 'node:assert/strict';"},{"k":"add","t":"import { test } from 'node:test';"},{"k":"add","t":"import { expect } from '@playwright/test';"},{"k":"add","t":"import { i_BOARD_ROOT, i_boardData, i_item, i_openReqBoard, i_seedHold } from '../../lib/lite-board.mjs';"},{"k":"add","t":"import { i_holdQuestion, i_SEL } from '../../lib/req-selectors.mjs';"},{"k":"add","t":""},{"k":"add","t":"const f_item = i_item(1, { status: 'in-progress', owner: 'codex' });"},{"k":"add","t":"const f_valid = '甲'.repeat(1999) + '𠮷';"},{"k":"add","t":""},{"k":"add","t":"async function f_open(t) {"},{"k":"add","t":"  const board = await i_openReqBoard(t, i_boardData({"},{"k":"add","t":"    items: [f_item],"},{"k":"add","t":"    seed: (fs) => i_seedHold(fs, f_item.id),"},{"k":"add","t":"  }));"},{"k":"add","t":"  const open = board.page.locator(\u0060[data-hold-id=\"${f_item.id}\"]\u0060).locator(i_SEL.holdAnswerButton);"},{"k":"add","t":"  await open.click();"},{"k":"add","t":"  const input = board.page.locator(i_holdQuestion('q1'));"},{"k":"add","t":"  await expect(input, 'q1 答复框应可编辑').toBeVisible();"},{"k":"add","t":"  return {"},{"k":"add","t":"    input,"},{"k":"add","t":"    open,"},{"k":"add","t":"    close: board.page.locator(i_SEL.holdPanelCancel),"},{"k":"add","t":"    save: board.page.locator(i_SEL.holdPanelSave),"},{"k":"add","t":"    message: board.page.locator(i_SEL.holdPanelMessage),"},{"k":"add","t":"    read: () => board.environment.fs.readTextFile(\u0060${i_BOARD_ROOT}/runtime/holds/holds.json\u0060),"},{"k":"add","t":"  };"},{"k":"add","t":"}"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 单号：REQ-20261217-011。"},{"k":"add","t":" * 场景：保存恰好 2000 字的决策答复。"},{"k":"add","t":" * 输入：q1 输入 1999 个汉字和 1 个扩展汉字，q2 留空，点击保存。"},{"k":"add","t":" * 预期：提示草稿已保存，q1 全文落盘，q2 仍未答。"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-01 保存恰好 2000 字的决策答复', async function testSaveExactAnswerLimit(t) {"},{"k":"add","t":"  const panel = await f_open(t);"},{"k":"add","t":"  assert.equal(JSON.parse(panel.read()).items[f_item.id].questions[0].answer, null, 'q1 初始未答');"},{"k":"add","t":"  await panel.input.fill(f_valid);"},{"k":"add","t":"  await panel.save.click();"},{"k":"add","t":"  await expect(panel.message, '保存后应显示反馈').not.toBeEmpty();"},{"k":"add","t":"  assert.match(await panel.message.innerText(), /草稿已保存，尚缺 1 项/, '2000 字答复应完整保存为草稿');"},{"k":"add","t":"  const [first, second] = JSON.parse(panel.read()).items[f_item.id].questions;"},{"k":"add","t":"  assert.equal(first.answer, f_valid, '落盘答复应保留全文');"},{"k":"add","t":"  assert.equal(second.answer, null, '未填写的 q2 应保持未答');"},{"k":"add","t":"  await panel.close.click();"},{"k":"add","t":"  await panel.open.click();"},{"k":"add","t":"  await expect(panel.input, '重开面板应回显已保存的全文').toHaveValue(f_valid);"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 单号：REQ-20261217-011。"},{"k":"add","t":" * 场景：拒绝超过 2000 字的决策答复。"},{"k":"add","t":" * 输入：q1 输入 2001 字，点击保存。"},{"k":"add","t":" * 预期：提示上限为 2000 字，保留输入并允许重试，账本未改变。"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-02 拒绝超过 2000 字的决策答复', async function testRejectOverAnswerLimit(t) {"},{"k":"add","t":"  const panel = await f_open(t);"},{"k":"add","t":"  const before = panel.read();"},{"k":"add","t":"  const overLimit = f_valid + '乙';"},{"k":"add","t":"  await panel.input.fill(overLimit);"},{"k":"add","t":"  await panel.save.click();"},{"k":"add","t":"  await expect(panel.message, '保存后应显示反馈').not.toBeEmpty();"},{"k":"add","t":"  assert.match(await panel.message.innerText(), /答复过长.*2000/, '拒绝时应说明实际可用的 2000 字上限');"},{"k":"add","t":"  assert.equal(await panel.input.inputValue(), overLimit, '应保留原输入供修改');"},{"k":"add","t":"  await expect(panel.save, '拒绝后应可重试').toBeEnabled();"},{"k":"add","t":"  assert.equal(panel.read(), before, '拒绝保存时决策账本不应变化');"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[{"path":"agent-team-board/data/requirements/REQ-20261217-011/README.md","status":"M"}],"productDocs":[],"entryFields":[],"testCases":{"total":2,"invalidRefs":[]}}
```
