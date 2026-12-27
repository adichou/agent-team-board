// 需求页状态生命周期（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境
// 边界使用 litenvi-node（lite 链）。覆盖面：空看板创建需求的完整持久化与创建留痕（编号/时间/
// 历史/三文档/独立 Git 事实源）、创建并接受进完善候选与移入计划、接受/驳回/移入/移出/重规划
// 闭环的历史与备注、独立 Bug 创建删除与编号不回退。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_openReqBoard, i_readItems, i_readState, i_itemDirectory } from '../../lib/lite-board.mjs';
import { i_SEL, i_row, i_lane, i_openItem, i_drawerAct } from '../../lib/req-selectors.mjs';

// lite 口径为真实时钟：确定性单号的日期段按当日动态计算（格式对齐生产 localDateStamp，
// 期望值在测试侧独立推导，不导入生产内部实现——REQ-20261031-001 R7）
const f_localDateStamp = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
};


/** 场景：空看板创建需求的完整持久化与创建留痕——确定性编号/创建时间/未认领 submitted/一条创建历史/三份标准文档/独立 Git 事实源，重复读取不再创建。
 * 输入：【界面】标准空看板创建需求（标题 + 描述），创建后连续两次整页刷新。
 * 预期：编号确定性（当日起 001）、创建时间来自创建时刻服务端时钟、未认领 submitted、历史恰一
 * 条创建事件、三份标准文档都带单号且 README 保存描述；创建留痕恰一次（主题绑定单号、pathspec
 * 限本单三份文档），响应与独立 Git 账本相符；刷新重读保持同一状态、不追加创建与留痕。
 * 单号：REQ-20261025-001（来源 create-requirement.mjs#boardStartsEmpty、createRequirementEndToEnd）。 */
test('SC-REQ-LIFE-01 创建需求完整持久化与留痕', async function test_SC_REQ_LIFE_01_创建需求完整持久化与留痕(t) {
  const startedAt = Date.now(); // lite 口径为真实时钟（无冻结时钟面）：创建时刻以窗口断言
  // 输入：标准空看板
  const f = await i_openReqBoard(t);
  // 预期 1：空看板三个数据目录均为空且无留痕提交
  for (const dir of ['runtime/status', 'data/requirements', 'data/bugs']) assert.deepEqual(f.environment.fs.listDir(`${i_BOARD_ROOT}/${dir}`), [], '空看板三个数据目录均为空');
  assert.deepEqual(f.environment.git.i_log(), [], '空看板无留痕提交');
  // 输入：创建「首个端到端创建需求」，描述「验证创建后的持久化结果」
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('首个端到端创建需求');
  await f.page.locator(i_SEL.newDescInput).fill('验证创建后的持久化结果');
  await f.page.locator(i_SEL.newSubmitButton).click();
  await expect(f.page.locator(i_SEL.newModal), "空看板三个数据目录均为空且无留痕提交：f.page.locator(t_SEL.newModal)").toBeHidden();
  // 预期 2：确定性编号与创建时间，类型/标题正确持久化，未认领 submitted
  const [stored] = i_readItems(f);
  assert.equal(stored.id, `REQ-${f_localDateStamp()}-001`, '初始计数器从 001 起生成确定性单号');
  assert.equal(stored.type, 'requirement', '需求类型应正确持久化');
  assert.equal(stored.title, '首个端到端创建需求', '标题应真实保存');
  assert.equal(stored.status, 'submitted', '普通创建不能自动接受');
  assert.equal(stored.owner, null, '创建不能自动认领');
  const createdAtMs = Date.parse(stored.createdAt);
  assert.ok(createdAtMs >= startedAt - 1_000 && createdAtMs <= Date.now() + 1_000, '创建时间应来自创建时刻的服务端时钟');
  // 预期 3：仅一条创建历史，三份标准文档且都带单号，README 保存描述
  assert.deepEqual(stored.history.map(({ from, to, by }) => ({ from, to, by })), [{ from: null, to: 'submitted', by: 'board' }], '创建历史只含创建事件');
  assert.deepEqual(f.environment.fs.listDir(i_itemDirectory(stored)).sort(), ['README.md', 'design.md', 'test-cases.md'], '需求应生成三份标准文档');
  for (const name of ['README.md', 'design.md', 'test-cases.md']) assert.ok(f.environment.fs.readTextFile(`${i_itemDirectory(stored)}/${name}`).includes(stored.id), '每份标准文档都应带单号');
  assert.match(f.environment.fs.readTextFile(`${i_itemDirectory(stored)}/README.md`), /验证创建后的持久化结果/, 'README保存描述');
  // 预期 4：创建留痕恰一次，主题绑定单号且 pathspec 限本单
  const commits = f.environment.git.i_log();
  assert.equal(commits.length, 1, '创建只产生一条留痕提交');
  assert.equal(commits[0].subject, `doc: 创建条目 ${stored.id}`, '留痕主题绑定创建单号');
  assert.deepEqual(commits[0].paths.sort(), ['README.md', 'design.md', 'test-cases.md'].map(name => `agent-team-board/data/requirements/${stored.id}/${name}`).sort(), '实际提交树仅包含本单三份文档');
  // 预期 5：创建结果来自真实服务端 201 响应，Git 留痕回执与独立账本相符
  const response = f.requests('POST', '/api/new')[0].serverResponse;
  assert.equal(response.status, 201, '创建结果来自真实服务端201响应');
  assert.equal(response.json.gitCommit.status, 'committed', '创建留痕返回成功状态');
  assert.equal(response.json.gitCommit.subject, commits[0].subject, '响应主题应来自真实Git留痕');
  assert.match(response.json.gitCommit.shortHash, /^[0-9a-f]{7}$/, '响应短号应为七位十六进制');
  assert.ok(f.environment.git.i_isCommitted(`agent-team-board/data/requirements/${stored.id}`), '条目目录应确实纳入Git');
  assert.equal(response.json.gitCommit.shortHash, commits[0].hash.slice(0, 7), '响应短号应与独立Git账本相符');
  // 输入：连续两次整页刷新
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await expect(i_row(f, stored.id), "创建结果来自真实服务端 201 响应，Git 留痕回执与独立账本相符：t_row(f, stored.id)").toContainText(stored.title);
    assert.deepEqual(i_readItems(f), [stored], '刷新重读保持同一完整状态');
  }
  // 预期 6：重复读取不再创建、不追加留痕
  assert.equal(f.requests('POST', '/api/new').length, 1, '两次刷新不能追加创建');
  assert.deepEqual(f.environment.git.i_log(), commits, '读取不产生额外留痕');
});

/** 场景：创建并接受产生两条历史并进入未完善候选，移入计划后刷新保持 planned 与三份文档。
 * 输入：【界面】空看板「创建并接受」，打开详情移入计划后连续两次刷新重开。
 * 预期：创建历史恰两条（第二条备注「创建并接受」）且进入未完善候选；规划后历史追加第三条；
 * 刷新重读保留 planned、详情暴露完整三份文档且目录不变；状态流转与重读不产生额外 Git 留痕。
 * 单号：REQ-20261025-001（来源 create-accept.mjs#createAndAccept、plan-refresh.mjs#plannedRetainedAfterFreshRead）。 */
test('SC-REQ-LIFE-02 创建并接受及计划刷新', async function test_SC_REQ_LIFE_02_创建并接受及计划刷新(t) {
  // 输入：空看板；创建并接受「一步接受需求」
  const f = await i_openReqBoard(t);
  assert.equal(i_readItems(f).length, 0, '初始没有条目');
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('一步接受需求');
  await f.page.locator(i_SEL.newSubmitAcceptButton).click();
  await expect(f.page.locator(i_SEL.newModal), "SC-REQ-LIFE-02 创建并接受及计划刷新：f.page.locator(t_SEL.newModal)").toBeHidden();
  // 预期 1：创建历史恰两条且备注「创建并接受」
  const [a] = i_readItems(f);
  assert.deepEqual(a.history.map(({ from, to, note }) => ({ from, to, note })), [{ from: null, to: 'submitted', note: undefined }, { from: 'submitted', to: 'accepted', note: '创建并接受' }], '创建并接受应恰含两条历史');
  // 输入：打开详情、移入计划、刷新两次
  await i_lane(f, 'accepted');
  await i_openItem(f, a.id);
  // 预期 2：已接受需求详情为未完善候选（refineState=unrefined）
  assert.equal(f.requests('GET', `/api/item/${a.id}`).at(-1).serverResponse.json.refineState, 'unrefined', '已接受需求应进入未完善候选');
  await f.page.locator(i_drawerAct('planned')).click();
  // 预期 3：规划后历史追加第三条
  await expect.poll(() => i_readState(f, a.id).status, { message: "规划后历史追加第三条：() => t_readState(f, a.id).status" }).toBe('planned');
  assert.equal(i_readState(f, a.id).history.length, 3, '直接移入计划追加第三条历史');
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await i_lane(f, 'planned');
    await i_openItem(f, a.id);
    // 预期 4：刷新重读保留计划状态、详情暴露完整三份文档且目录不变
    assert.equal(i_readState(f, a.id).status, 'planned', '重开应保留计划状态');
    assert.deepEqual(f.requests('GET', `/api/item/${a.id}`).at(-1).serverResponse.json.docs.slice().sort(), ['README.md', 'design.md', 'test-cases.md'], '计划状态详情应暴露完整三份文档');
    assert.deepEqual(f.environment.fs.listDir(i_itemDirectory(a)).sort(), ['README.md', 'design.md', 'test-cases.md'], '重读不改变三份文档');
  }
  // 预期 5：状态流转与重读不产生额外 Git 留痕（仅创建一次）
  assert.equal(f.environment.git.i_log().length, 1, '状态流转与重读不产生额外提交');
});

/** 场景：接受/驳回/再接受/移入/移出/重规划六步闭环——历史顺序与备注准确、owner 始终为空、不追加 Git 留痕。
 * 输入：【界面】创建需求后从详情动作按钮依次执行六步状态流转，再连续两次刷新重读。
 * 预期：每次状态真实落盘且 owner 始终为空（不自动认领）；完整历史顺序逐步保留，驳回 / 移出
 * 计划 / 重新规划备注准确；刷新重读不改历史；六次流转不新增留痕提交。
 * 单号：REQ-20261025-001（来源 reject-requirement.mjs#rejectAcceptedBackToSubmitted、unplan-requirement.mjs#unplanThenReplan）。 */
test('SC-REQ-LIFE-03 驳回再接受与计划重入完整历史', async function test_SC_REQ_LIFE_03_驳回再接受与计划重入完整历史(t) {
  // 输入：空看板；创建「循环流转需求」
  const f = await i_openReqBoard(t);
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('循环流转需求');
  await f.page.locator(i_SEL.newSubmitButton).click();
  await expect(f.page.locator(i_SEL.newModal), "SC-REQ-LIFE-03 驳回再接受与计划重入完整历史：f.page.locator(t_SEL.newModal)").toBeHidden();
  const [a] = i_readItems(f);
  // 输入：依次操作 accepted→submitted→accepted→planned→accepted→planned（逐档从详情动作按钮流转）
  for (const [from, to] of [['submitted', 'accepted'], ['accepted', 'submitted'], ['submitted', 'accepted'], ['accepted', 'planned'], ['planned', 'accepted'], ['accepted', 'planned']]) {
    await i_lane(f, from);
    await i_openItem(f, a.id);
    await f.page.locator(i_drawerAct(to)).click();
    // 预期 1：每次状态真实落盘且 owner 始终为空（不自动认领）
    await expect.poll(() => i_readState(f, a.id).status, { message: "每次状态真实落盘且 owner 始终为空（不自动认领）：() => t_readState(f, a.id).status" }).toBe(to);
    assert.equal(i_readState(f, a.id).owner, null, '人工状态流转不能自动认领');
    await f.page.locator(i_SEL.drawerCloseButton).click();
  }
  // 预期 2：完整历史顺序逐步保留，驳回/移出计划/重新规划的备注准确
  const saved = i_readState(f, a.id);
  assert.deepEqual(saved.history.map(x => x.to), ['submitted', 'accepted', 'submitted', 'accepted', 'planned', 'accepted', 'planned'], '完整历史顺序应逐步保留');
  assert.equal(saved.history[2].note, '人工驳回接受，退回待接受', '驳回接受的历史备注应准确');
  assert.equal(saved.history[5].note, '人工移出计划，退回已接受', '移出计划的历史备注应准确');
  assert.equal(saved.history[6].note, '人工置为已计划', '重新规划应保留人工规划备注');
  // 输入：连续两次刷新重读
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await i_lane(f, 'planned');
    await expect(i_row(f, a.id), "完整历史顺序逐步保留，驳回/移出计划/重新规划的备注准确：t_row(f, a.id)").toBeVisible();
    // 预期 3：刷新重读与最终状态一致（不改历史）
    assert.deepEqual(i_readState(f, a.id), saved, '重复读取不改历史');
  }
  // 预期 4：六次状态流转不新增留痕提交（仅创建一次）
  assert.equal(f.environment.git.i_log().length, 1, '六次状态流转不能新增留痕提交');
});

/** 场景：独立 Bug 只生成两份文档，删除清理目录与状态且计数器不回退，下一编号连续递增。
 * 输入：【界面】两轮创建独立 Bug（第一轮创建后从详情删除并确认，第二轮在删除之后创建）。
 * 预期：编号连续递增（删除后不回退）、parent 为空独立创建、仅两份文档；删除清理条目目录、
 * 状态文件与 bugs 目录归空，计数器保持不回退。
 * 单号：REQ-20261025-001（来源 create-bug.mjs#createBugIndependent（废弃parent输入保留旧契约））；
 * REQ-20260908-003（来源 item-delete.test.mjs）。 */
test('SC-REQ-LIFE-04 独立Bug删除与编号递增', async function test_SC_REQ_LIFE_04_独立Bug删除与编号递增(t) {
  // 输入：空看板；两轮创建 Bug（第二轮在第一轮删除之后）
  const f = await i_openReqBoard(t);
  for (const number of [1, 2]) {
    await f.page.locator(i_SEL.newButton).click();
    await f.page.locator(i_SEL.newTypeSelect).selectOption('bug');
    await f.page.locator(i_SEL.newTitleInput).fill(`独立Bug${number}`);
    await f.page.locator(i_SEL.newSubmitButton).click();
    await expect(f.page.locator(i_SEL.newModal), "SC-REQ-LIFE-04 独立Bug删除与编号递增：f.page.locator(t_SEL.newModal)").toBeHidden();
    // 预期 1：编号连续递增（删除后不回退）、parent 为空独立创建、仅两份文档
    const [a] = i_readItems(f);
    assert.equal(a.id, `BUG-${f_localDateStamp()}-00${number}`, '删除后编号不应回退');
    assert.equal(a.parent, null, 'Bug应独立创建');
    assert.deepEqual(f.environment.fs.listDir(i_itemDirectory(a)).sort(), ['README.md', 'design.md'], 'Bug应只生成两份文档');
    if (number === 1) {
      // 输入：第一轮创建后从详情删除并确认
      await i_openItem(f, a.id);
      await f.page.locator(i_SEL.drawerDeleteButton).click();
      await f.page.locator('.confirm-box').getByRole('button', { name: '删除', exact: true }).click();
      // 预期 2：删除清理条目目录、状态文件与 bugs 目录归空，计数器不回退
      await expect.poll(() => i_readItems(f).length, { message: "删除清理条目目录、状态文件与 bugs 目录归空，计数器不回退：() => t_readItems(f).length" }).toBe(0);
      assert.equal(f.environment.fs.exists(i_itemDirectory(a)), false, '删除应清除Bug目录');
      assert.equal(f.environment.fs.exists(`${i_BOARD_ROOT}/runtime/status/${a.id}.json`), false, '删除应清除状态');
      assert.deepEqual(f.environment.fs.listDir(`${i_BOARD_ROOT}/data/bugs`), [], 'Bug目录应回空');
      assert.equal(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/config.json`)).counters.bug, 1, '删除不能回退计数器');
    }
  }
});