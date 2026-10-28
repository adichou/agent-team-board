import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { BOARD_ROOT, openReqBoard, readItems, readState, itemDirectory } from '../lite-board.mjs';
import { localDateStamp } from '../../../lib/core.mjs'; // lite 口径为真实时钟：确定性单号的日期段按当日动态计算
import { SEL, row, lane, openItem, drawerAct } from './req-util.mjs';


/**
 * 编号：SC-REQ-LIFE-01
 * 场景：从空看板创建需求，验证完整状态、文档和独立Git事实源。
 * 输入：【文件】标准空看板。【界面】创建「首个端到端创建需求」，描述「验证创建后的持久化结果」，刷新两次。
 * 预期：确定性编号与创建时间，未认领submitted，仅一条创建历史，三份文档；创建留痕恰一次且pathspec限本单，重复读取不再创建。
 * 单号：REQ-20261025-001；来源：create-requirement.mjs#boardStartsEmpty、createRequirementEndToEnd
 */
test('SC-REQ-LIFE-01 创建需求完整持久化与留痕', { timeout: 30_000 }, async t => {
  const startedAt = Date.now(); // lite 口径为真实时钟（无冻结时钟面）：创建时刻以窗口断言
  const f = await openReqBoard(t, { backend: 'process' });
  for (const dir of ['runtime/status', 'data/requirements', 'data/bugs']) assert.deepEqual(f.environment.fs.listDir(`${BOARD_ROOT}/${dir}`), [], '空看板三个数据目录均为空');
  assert.deepEqual(f.environment.git.log(), [], '空看板无留痕提交');
  await f.page.locator(SEL.newButton).click();
  await f.page.locator(SEL.newTitleInput).fill('首个端到端创建需求');
  await f.page.locator(SEL.newDescInput).fill('验证创建后的持久化结果');
  await f.page.locator(SEL.newSubmitButton).click();
  await expect(f.page.locator(SEL.newModal)).toBeHidden();
  const [stored] = readItems(f);
  assert.equal(stored.id, `REQ-${localDateStamp()}-001`, '初始计数器从 001 起生成确定性单号');
  assert.equal(stored.type, 'requirement', '需求类型应正确持久化');
  assert.equal(stored.title, '首个端到端创建需求', '标题应真实保存');
  assert.equal(stored.status, 'submitted', '普通创建不能自动接受');
  assert.equal(stored.owner, null, '创建不能自动认领');
  const createdAtMs = Date.parse(stored.createdAt);
  assert.ok(createdAtMs >= startedAt - 1_000 && createdAtMs <= Date.now() + 1_000, '创建时间应来自创建时刻的服务端时钟');
  assert.deepEqual(stored.history.map(({ from, to, by }) => ({ from, to, by })), [{ from: null, to: 'submitted', by: 'board' }], '创建历史只含创建事件');
  assert.deepEqual(f.environment.fs.listDir(itemDirectory(stored)).sort(), ['README.md', 'design.md', 'test-cases.md'], '需求应生成三份标准文档');
  for (const name of ['README.md', 'design.md', 'test-cases.md']) assert.ok(f.environment.fs.readTextFile(`${itemDirectory(stored)}/${name}`).includes(stored.id), '每份标准文档都应带单号');
  assert.match(f.environment.fs.readTextFile(`${itemDirectory(stored)}/README.md`), /验证创建后的持久化结果/, 'README保存描述');
  const commits = f.environment.git.log();
  assert.equal(commits.length, 1, '创建只产生一条留痕提交');
  assert.equal(commits[0].subject, `doc: 创建条目 ${stored.id}`, '留痕主题绑定创建单号');
  assert.deepEqual(commits[0].paths, [`agent-team-board/data/requirements/${stored.id}`], '留痕范围仅本单目录');
  const response = f.requests('POST', '/api/new')[0].serverResponse;
  assert.equal(response.status, 201, '创建结果来自真实服务端201响应');
  assert.equal(response.json.gitCommit.status, 'committed', '创建留痕返回成功状态');
  assert.equal(response.json.gitCommit.subject, commits[0].subject, '响应主题应来自真实Git留痕');
  assert.match(response.json.gitCommit.shortHash, /^[0-9a-f]{7}$/, '响应短号应为七位十六进制');
  assert.ok(f.environment.git.isCommitted(`agent-team-board/data/requirements/${stored.id}`), '条目目录应确实纳入Git');
  assert.equal(response.json.gitCommit.shortHash, commits[0].hash.slice(0, 7), '响应短号应与独立Git账本相符');
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await expect(row(f, stored.id)).toContainText(stored.title);
    assert.deepEqual(readItems(f), [stored], '刷新重读保持同一完整状态');
  }
  assert.equal(f.requests('POST', '/api/new').length, 1, '两次刷新不能追加创建');
  assert.deepEqual(f.environment.git.log(), commits, '读取不产生额外留痕');
});

/**
 * 编号：SC-REQ-LIFE-02
 * 场景：创建并接受后进入完善候选，并可直接移入计划。
 * 输入：【文件】空看板。【界面】创建并接受「一步接受需求」、打开详情、移入计划、刷新两次。
 * 预期：创建历史恰两条且备注创建并接受，详情为unrefined；规划后历史三条、三文档不变，只有创建一次Git留痕。
 * 单号：REQ-20261025-001；来源：create-accept.mjs#createAndAccept、plan-refresh.mjs#plannedRetainedAfterFreshRead
 */
test('SC-REQ-LIFE-02 创建并接受及计划刷新', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t);
  assert.equal(readItems(f).length, 0, '初始没有条目');
  await f.page.locator(SEL.newButton).click();
  await f.page.locator(SEL.newTitleInput).fill('一步接受需求');
  await f.page.locator(SEL.newSubmitAcceptButton).click();
  await expect(f.page.locator(SEL.newModal)).toBeHidden();
  const [a] = readItems(f);
  assert.deepEqual(a.history.map(({ from, to, note }) => ({ from, to, note })), [{ from: null, to: 'submitted', note: undefined }, { from: 'submitted', to: 'accepted', note: '创建并接受' }], '创建并接受应恰含两条历史');
  await lane(f, 'accepted');
  await openItem(f, a.id);
  assert.equal(f.requests('GET', `/api/item/${a.id}`).at(-1).serverResponse.json.refineState, 'unrefined', '已接受需求应进入未完善候选');
  await f.page.locator(drawerAct('planned')).click();
  await expect.poll(() => readState(f, a.id).status).toBe('planned');
  assert.equal(readState(f, a.id).history.length, 3, '直接移入计划追加第三条历史');
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await lane(f, 'planned');
    await openItem(f, a.id);
    assert.equal(readState(f, a.id).status, 'planned', '重开应保留计划状态');
    assert.deepEqual(f.requests('GET', `/api/item/${a.id}`).at(-1).serverResponse.json.docs.slice().sort(), ['README.md', 'design.md', 'test-cases.md'], '计划状态详情应暴露完整三份文档');
    assert.deepEqual(f.environment.fs.listDir(itemDirectory(a)).sort(), ['README.md', 'design.md', 'test-cases.md'], '重读不改变三份文档');
  }
  assert.equal(f.environment.git.log().length, 1, '状态流转与重读不产生额外提交');
});

/**
 * 编号：SC-REQ-LIFE-03
 * 场景：接受、驳回、再接受、移入移出并重新移入计划完整闭环。
 * 输入：【文件】空看板。【界面】创建需求，依次操作accepted→submitted→accepted→planned→accepted→planned。
 * 预期：每次状态真实落盘且owner始终为空，备注与历史顺序正确；状态变化不追加Git提交，刷新重读一致。
 * 单号：REQ-20261025-001；来源：reject-requirement.mjs#rejectAcceptedBackToSubmitted、unplan-requirement.mjs#unplanThenReplan
 */
test('SC-REQ-LIFE-03 驳回再接受与计划重入完整历史', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t);
  await f.page.locator(SEL.newButton).click();
  await f.page.locator(SEL.newTitleInput).fill('循环流转需求');
  await f.page.locator(SEL.newSubmitButton).click();
  await expect(f.page.locator(SEL.newModal)).toBeHidden();
  const [a] = readItems(f);
  for (const [from, to] of [['submitted', 'accepted'], ['accepted', 'submitted'], ['submitted', 'accepted'], ['accepted', 'planned'], ['planned', 'accepted'], ['accepted', 'planned']]) {
    await lane(f, from);
    await openItem(f, a.id);
    await f.page.locator(drawerAct(to)).click();
    await expect.poll(() => readState(f, a.id).status).toBe(to);
    assert.equal(readState(f, a.id).owner, null, '人工状态流转不能自动认领');
    await f.page.locator(SEL.drawerCloseButton).click();
  }
  const saved = readState(f, a.id);
  assert.deepEqual(saved.history.map(x => x.to), ['submitted', 'accepted', 'submitted', 'accepted', 'planned', 'accepted', 'planned'], '完整历史顺序应逐步保留');
  assert.equal(saved.history[2].note, '人工驳回接受，退回待接受', '驳回接受的历史备注应准确');
  assert.equal(saved.history[5].note, '人工移出计划，退回已接受', '移出计划的历史备注应准确');
  assert.equal(saved.history[6].note, '人工置为已计划', '重新规划应保留人工规划备注');
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await lane(f, 'planned');
    await expect(row(f, a.id)).toBeVisible();
    assert.deepEqual(readState(f, a.id), saved, '重复读取不改历史');
  }
  assert.equal(f.environment.git.log().length, 1, '六次状态流转不能新增留痕提交');
});

/**
 * 编号：SC-REQ-LIFE-04
 * 场景：独立Bug创建、删除与编号不回退。
 * 输入：【文件】空看板。【界面】创建Bug、从详情删除并确认，重新创建第二条Bug。
 * 预期：独立bugs目录两份文档，删除清理目录与状态；下一编号连续递增。
 * 单号：REQ-20261025-001；来源：create-bug.mjs#createBugIndependent（废弃parent输入保留旧契约）
 */
test('SC-REQ-LIFE-04 独立Bug删除与编号递增', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t);
  for (const number of [1, 2]) {
    await f.page.locator(SEL.newButton).click();
    await f.page.locator(SEL.newTypeSelect).selectOption('bug');
    await f.page.locator(SEL.newTitleInput).fill(`独立Bug${number}`);
    await f.page.locator(SEL.newSubmitButton).click();
    await expect(f.page.locator(SEL.newModal)).toBeHidden();
    const [a] = readItems(f);
    assert.equal(a.id, `BUG-${localDateStamp()}-00${number}`, '删除后编号不应回退');
    assert.equal(a.parent, null, 'Bug应独立创建');
    assert.deepEqual(f.environment.fs.listDir(itemDirectory(a)).sort(), ['README.md', 'design.md'], 'Bug应只生成两份文档');
    if (number === 1) {
      await openItem(f, a.id);
      await f.page.locator(SEL.drawerDeleteButton).click();
      await f.page.locator('.confirm-box').getByRole('button', { name: '删除', exact: true }).click();
      await expect.poll(() => readItems(f).length).toBe(0);
      assert.equal(f.environment.fs.exists(itemDirectory(a)), false, '删除应清除Bug目录');
      assert.equal(f.environment.fs.exists(`${BOARD_ROOT}/runtime/status/${a.id}.json`), false, '删除应清除状态');
      assert.deepEqual(f.environment.fs.listDir(`${BOARD_ROOT}/data/bugs`), [], 'Bug目录应回空');
      assert.equal(JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/config.json`)).counters.bug, 1, '删除不能回退计数器');
    }
  }
});
