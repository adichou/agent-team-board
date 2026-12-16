// REQ-20261210-003 发布候选范围（待测试中已合入）与发布成功自动完成条目：浏览器黑盒用例，
// 真实页面与生产前后端，经 lite 链驱动；远端 Git 用 scripts/tests/lib/publish-remote.mjs 在
// 「git 命令」环境边界上模拟，npm 用 mgr.command('npm') 命令钩子模拟仓库拒绝。覆盖面：候选
// 范围过滤（新建 / 添加面板）、候选空态文案、创建与添加接口对候选范围外条目的兜底拒绝、
// 发布成功（版本计划置为已发布）那一刻自动完成条目、推送失败保持待测试并可在修复重试后
// 自动完成、npm 失败不影响已发布与自动完成。分析阶段登记：实现前这些用例均为有效断言红灯。
// REQ-20261215-003 修订：「已合入」成为独立状态（merged）后，候选与发布自动完成的口径从
// 「开发中 + 已上报 + 合回账本」推算改为按状态本身判定——候选与自动完成只认 status=merged
// 的条目；种子构造随口径搬迁（f_merged），原契约（候选范围、空态、拒绝兜底、发布落账、
// 推送失败重试、npm 不回退）保持不变。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';

import { i_openBuild, i_selectVersion, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_item, i_openBoard, i_PROJECT_ROOT, i_readState } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_REGISTRY = 'https://registry.example.test/';
const f_NAMES = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_FILES = Object.fromEntries(f_NAMES.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const f_REVIEWED = Object.fromEntries(Object.entries(f_FILES).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
const f_T0 = '2026-10-01T08:00:00.000Z';
// 待测试条目（开发中且已上报 = agentCompletedAt 已置）；无关联提交时由用例自行落归属提交
const f_awaiting = (number, overrides = {}) => i_item(number, { status: 'in-progress', agentCompletedAt: f_T0, ...overrides });
// 已合入条目（独立状态 merged，REQ-20261215-003）：候选与发布自动完成的新口径主形态
const f_merged = (number, overrides = {}) => i_item(number, { status: 'merged', agentCompletedAt: f_T0, ...overrides });

// 已合并发布版版本计划：九份文档已审核、条目提交占位（装配时替换为真实 main 提交）
function f_releaseVersion(itemIds) {
  return {
    ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged',
    items: itemIds.map(id => ({ itemId: id, commits: ['01'.repeat(20)] })),
    review: { files: f_REVIEWED },
    docs: { commitHash: '01'.repeat(20), files: f_FILES, scopeFp: 'test-scope', scopeStale: false },
  };
}

// 发布夹具：已合并版本 + 待测试条目 + main/dev 与测试远端；options.npm 时配置 npm 仓库、
// options.remote 透传远端模拟（diverged 等）。返回 fixture（附 remote 句柄）。
// 基线口径（BUG-20261210-006 修订）：条目文档随基线提交进 dev、runtime 被 .gitignore 忽略——
// 对齐真实 dev：条目收口后条目目录在 dev 上是干净的，完成防呆（有残留则自动完成跳过）不因
// 夹具简化而误命中。
async function f_openPublish(t, { items = [], remote = {}, npm = false } = {}) {
  let handle;
  const itemIds = items.map(it => it.id);
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items, seed(fs) {
    for (const name of f_NAMES) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    if (npm) fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'release-demo', version: '1.2.3', publishConfig: { registry: f_REGISTRY } }));
  } }), versions: [f_releaseVersion(itemIds)], async setup(env) {
    handle = i_createPublishRemote(remote);
    t.after(i_installPublishRemote(handle));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '发布夹具应初始化实际 main 分支');
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
    const tracked = npm ? [...f_NAMES, 'package.json'] : f_NAMES;
    assert.equal(env.git.i_run(['add', '--', ...tracked, '.gitignore', 'agent-team-board/data']).status, 0, '发布文档与条目文档应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', `feat: 发布条目 ${itemIds.join(' ')}`]).status, 0, '发布文档与条目文档应实际提交');
    const hash = env.git.i_log()[0].hash;
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '发布夹具应在 dev 分支');
    const record = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));
    for (const item of record.items) item.commits = item.commits.map(value => value === '01'.repeat(20) ? hash : value);
    if (record.docs.commitHash === '01'.repeat(20)) record.docs.commitHash = hash;
    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(record));
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  await expect(f.page.locator('[data-rel-publish]'), '发布按钮应可见').toBeVisible();
  f.remote = handle;
  return f;
}

// 检查 → 等待二次确认 → 确认发布 → 等执行弹窗关闭（结果在发布页签显示）
async function f_checkAndConfirm(f) {
  await f.page.locator('[data-rel-publish]').click();
  await expect(f.page.locator('#bldRelGo'), '发布确认按钮应显示确认发布').toHaveText('确认发布');
  await f.page.locator('#bldRelGo').click();
  await expect(f.page.locator('#bldPublishWrap'), '发布执行弹窗应关闭，结果改在发布页签显示').toHaveCount(0);
}

// 失败后点「重试」：重新检查并再次确认 → 等执行弹窗关闭
async function f_retryPublish(f) {
  await f.page.locator('[data-rel-retry-publish]').click();
  await expect(f.page.locator('#bldRelGo'), '重试后应再次进入发布确认').toHaveText('确认发布');
  await f.page.locator('#bldRelGo').click();
  await expect(f.page.locator('#bldPublishWrap'), '重试发布执行弹窗应关闭').toHaveCount(0);
}

/**
 * 场景：发布页「新建版本」「添加条目」候选只列已合入（merged）条目（SC-1；REQ-20261215-003
 * SPEC-08 修订后候选口径按已合入状态判定）。
 * 输入：【文件】四条条目——001 已合入（merged，dev 上有其归属提交）、002 开发中已上报未合入
 * （提交留在工作分支）、003 已完成、004 开发中未上报；【Git】dev 分支 + 条目二工作分支；【界面】
 * 打开新建版本面板与添加条目面板。
 * 预期：两个面板候选都只有 001；002、003、004 不出现在候选列表。
 * 单号：REQ-20261210-003（候选口径随 REQ-20261215-003 SPEC-08 修订）
 */
test('SC-1-01 新建与添加面板只列已合入条目', async function testCreatePanelListsOnlyMergedInTestItems(t) {
  // 输入：四条条目 + 默认草稿版本；dev 落条目一归属提交，条目二提交切到工作分支不合回
  const items = [f_merged(1), f_awaiting(2), i_item(3, { status: 'done' }), f_awaiting(4, { agentCompletedAt: null })];
  const f = await i_openBuild(t, { ...i_boardData({ items }), async setup(env) {
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/feature-1.txt`, '需求一已合回 dev\n');
    assert.equal(env.git.i_run(['add', '--', 'feature-1.txt']).status, 0, '条目一提交应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', `feat: 需求一实现 ${items[0].id}`]).status, 0, '条目一归属提交应落在 dev');
    assert.equal(env.git.i_run(['switch', '-c', 'work-item-2']).status, 0, '应切出条目二工作分支');
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/feature-2.txt`, '需求二尚未合回 dev\n');
    assert.equal(env.git.i_run(['add', '--', 'feature-2.txt']).status, 0, '条目二提交应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', `feat: 需求二实现 ${items[1].id}`]).status, 0, '条目二归属提交应留在工作分支');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '应切回 dev 分支');
  } });
  // 输入：打开新建版本面板，等面板本体渲染（候选为空时面板也照常打开，只有空态文案）；
  // 装配等待：候选异步装载完成（候选行或空态先出现一个再进入断言——行为未实现时条目一进不了
  // 候选，空态出现，下方断言照旧红灯，等待不改变断言语义）
  await f.page.locator('#bldNewBtn').click();
  await f.page.locator('.rel-panel[role="dialog"]').waitFor({ state: 'visible' });
  await f.page.locator('[data-pick="createPanel"], .bld-cand-empty').first().waitFor({ state: 'visible' });
  // 预期 1：候选只含已合入的条目一（行为未实现时这里断言红灯：候选仍是旧口径，merged 条目不进候选）
  assert.equal(await f.page.locator(`[data-pick="createPanel"][data-item="${items[0].id}"]`).count(), 1, '新建面板候选应为已合入的条目一');
  assert.equal(await f.page.locator('[data-pick="createPanel"]').count(), 1, '新建面板应恰有一个候选行');
  // 预期 2：开发中已上报未合入条目、已完成条目、开发中未上报条目都不进候选
  assert.equal(await f.page.locator(`[data-pick="createPanel"][data-item="${items[1].id}"]`).count(), 0, '开发中已上报未合入条目不应进候选');
  assert.equal(await f.page.locator(`[data-pick="createPanel"][data-item="${items[2].id}"]`).count(), 0, '已完成条目不应进候选');
  assert.equal(await f.page.locator(`[data-pick="createPanel"][data-item="${items[3].id}"]`).count(), 0, '开发中未上报条目不应进候选');
  // 输入：关闭面板，选中草稿版本打开添加条目面板
  await f.page.locator('#bldPanelClose').click();
  await i_selectVersion(f);
  await f.page.locator('#bldAddItem').click();
  await f.page.locator('.rel-panel[role="dialog"]').waitFor({ state: 'visible' });
  // 装配等待：添加面板候选异步装载完成（口径同上，不改断言语义）
  await f.page.locator('[data-pick="addPanel"], .bld-cand-empty').first().waitFor({ state: 'visible' });
  // 预期 3：添加面板同口径——候选只含条目一
  assert.equal(await f.page.locator(`[data-pick="addPanel"][data-item="${items[0].id}"]`).count(), 1, '添加面板候选应为已合入的条目一');
  assert.equal(await f.page.locator('[data-pick="addPanel"]').count(), 1, '添加面板应恰有一个候选行');
  assert.equal(await f.page.locator(`[data-pick="addPanel"][data-item="${items[2].id}"]`).count(), 0, '添加面板不应列出已完成条目');
});

/**
 * 场景：候选面板两种空态文案（SC-2；REQ-20261215-003 SPEC-08 修订后口径说明为「已合入」）。
 * 输入：【文件】看板 A：一条开发中已上报未合入条目（无归属提交，两种口径下都进不了候选）；
 * 看板 B：一条已合入（merged）条目且被草稿版本占用；【Git】dev 分支 + 条目归属提交；【界面】
 * 分别打开新建版本面板读取空态。
 * 预期：A 显示「暂无已合入的条目…」且只出现一次；B 显示「已合入的条目均已纳入版本计划…」。
 * 单号：REQ-20261210-003（文案口径随 REQ-20261215-003 SPEC-08 修订）
 */
test('SC-2-01 候选面板空态区分无候选与全部占用', async function testCandidateEmptyStatesExplainScope(t) {
  // 输入：看板只有一条开发中已上报未合入条目（无归属提交，两种口径下都不是候选），打开新建版本面板
  const f = await i_openBuild(t, { ...i_boardData({ items: [f_awaiting(5)] }), versions: [] });
  await f.page.locator('#bldNewBtn').click();
  await f.page.locator('.bld-cand-empty').waitFor({ state: 'visible' });
  const emptyText = await f.page.locator('#buildView').innerText();
  // 预期 1：无候选空态按新口径说明「已合入」且只出现一次（行为未实现时这里断言红灯：仍是旧文案）
  assert.match(emptyText, /暂无已合入的条目/, '无候选空态应说明候选口径为已合入');
  assert.ok(!emptyText.includes('待测试中已合入'), `空态不应再有「待测试中已合入」推算式说法：${emptyText.slice(0, 200)}`);
  assert.equal(emptyText.split('暂无已合入的条目').length - 1, 1, '无候选空态口径不得重复出现');
  // 输入：已合入条目被草稿版本占用，打开新建版本面板
  const items = [f_merged(2)];
  const f2 = await i_openBuild(t, { ...i_boardData({ items }), versions: [{ ...i_VERSION, id: 'BLD-20261008-002', items: [{ itemId: items[0].id, commits: [] }] }], async setup(env) {
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/feature-2.txt`, '需求二已合回 dev\n');
    assert.equal(env.git.i_run(['add', '--', 'feature-2.txt']).status, 0, '条目二提交应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', `feat: 需求二实现 ${items[0].id}`]).status, 0, '条目二归属提交应落在 dev');
  } });
  await f2.page.locator('#bldNewBtn').click();
  await f2.page.locator('.bld-cand-empty').waitFor({ state: 'visible' });
  const busyText = await f2.page.locator('#buildView').innerText();
  // 预期 2：全部占用空态说明候选条目均已纳入版本计划（新口径文案；行为未实现时这里断言红灯）
  assert.match(busyText, /已合入的条目均已纳入版本计划/, '全部占用空态应说明候选均已纳入版本计划');
  assert.ok(!busyText.includes('待测试中已合入'), `占用空态不应再有「待测试中已合入」说法：${busyText.slice(0, 200)}`);
});

/**
 * 场景：创建与添加条目接口对候选范围外条目的兜底拒绝（SC-4；REQ-20261215-003 SPEC-08 修订后
 * 候选口径按已合入状态判定）。
 * 输入：【文件】001 已合入（merged，dev 归属提交）、002 开发中已上报未合入（无关联提交）、
 * 003 已完成；【Git】dev 分支；【接口】经 fixture.environment.http.request 直调创建与添加条目
 * 接口（页面控件无法表达这些非法输入，服务契约口径与 build-service-contract 同源）。
 * 预期：001 创建成功；003、002 创建 400；003 添加条目 400；被拒创建不残留版本目录。
 * 单号：REQ-20261210-003（候选口径随 REQ-20261215-003 SPEC-08 修订）
 */
test('SC-4-01 非候选条目创建与添加被拒绝', async function testVersionEntryRejectsItemsOutsideScope(t) {
  // 输入：三条条目；dev 落条目一归属提交
  const items = [f_merged(1), f_awaiting(2), i_item(3, { status: 'done' })];
  const f = await i_openBoard(t, { ...i_boardData({ items }), async setup(env) {
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/feature-1.txt`, '需求一已合回 dev\n');
    assert.equal(env.git.i_run(['add', '--', 'feature-1.txt']).status, 0, '条目一提交应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', `feat: 需求一实现 ${items[0].id}`]).status, 0, '条目一归属提交应落在 dev');
  } });
  const http = f.environment.http;
  const hash = String(f.environment.git.i_run(['rev-parse', 'HEAD']).stdout || '').trim();
  const suffix = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;
  const create = (body) => http.request('POST', `/api/build/version${suffix}`, body);
  // 预期 1：已合入条目创建成功（行为未实现时这里断言红灯：候选接口还不认 merged 状态）
  const legal = await create({ items: [{ itemId: items[0].id, commits: [hash] }] });
  assert.equal(legal.status, 201, `已合入条目应可创建版本：${legal.text}`);
  // 预期 2：已完成条目拒绝且带说明
  const done = await create({ items: [{ itemId: items[2].id, commits: [hash] }] });
  assert.equal(done.status, 400, '已完成条目应被创建接口拒绝（候选范围外）');
  assert.ok(String(done.json?.error || done.text || ''), '创建拒绝应说明原因');
  // 预期 3：开发中已上报未合入（无关联提交）拒绝
  const unmerged = await create({ items: [{ itemId: items[1].id, commits: [hash] }] });
  assert.equal(unmerged.status, 400, '开发中已上报未合入条目应被创建接口拒绝');
  // 预期 4：已完成条目经添加条目接口同样拒绝
  const add = await http.request('POST', `/api/build/version/items${suffix}`, { id: legal.json.version.id, action: 'add', items: [{ itemId: items[2].id, commits: [hash] }] });
  assert.equal(add.status, 400, '已完成条目应被添加条目接口拒绝');
  // 预期 5：被拒创建不残留版本目录（仅合法创建落盘一份）
  const versionsDir = `${i_PROJECT_ROOT}/agent-team-board/runtime/builds/versions`;
  const stored = f.environment.fs.exists(versionsDir) ? f.environment.fs.listDir(versionsDir).filter(name => /^BLD-/.test(name)) : [];
  assert.equal(stored.length, 1, '被拒创建不得残留版本目录（仅合法创建落盘一份）');
});

/**
 * 场景：发布成功（版本计划置为已发布）那一刻，版本计划内已合入条目自动完成（SC-3；
 * REQ-20261215-003 SPEC-07 修订后自动完成只认已合入状态）。
 * 输入：【文件】一条已合入（merged）条目 + 已合并版本（条目提交在 main）；【Git】main/dev +
 * 测试远端 origin；【界面】发布页签检查并确认发布。
 * 预期：发布成功后主按钮显示已发布、版本计划落账确认；条目状态文件为 done 且历史留痕
 * 「发布成功自动完成」。
 * 单号：REQ-20261210-003（自动完成口径随 REQ-20261215-003 SPEC-07 修订）
 */
test('SC-3-01 发布成功后版本计划内已合入条目自动完成', async function testReleaseSuccessCompletesVersionItems(t) {
  // 输入：一条已合入条目 + 已合并版本，远端 origin 可推送
  const item = f_merged(1);
  const f = await f_openPublish(t, { items: [item] });
  // 预期 1：基线——发布前条目处于已合入
  assert.equal(i_readState(f, item.id).status, 'merged', '发布前条目应处于已合入');
  // 输入：检查并确认发布
  await f_checkAndConfirm(f);
  // 预期 2：发布成功，版本计划落账发布确认
  await expect(f.page.locator('[data-rel-publish]'), '发布成功后主按钮应显示已发布').toHaveText('已发布');
  const record = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  assert.ok(record.release?.confirmedAt, '版本计划应落账发布确认（release.confirmedAt）');
  // 预期 3：条目随发布成功自动完成（独立事实：状态文件 + 历史留痕；行为未实现时这里断言红灯）
  const state = i_readState(f, item.id);
  assert.equal(state.status, 'done', '发布成功那一刻条目应自动置为已完成');
  const note = (state.history || []).map(entry => String(entry.note || '')).join('；');
  assert.match(note, /发布成功自动完成/, '条目历史应留痕由发布自动完成');
});

/**
 * 场景：自动完成只作用于已合入条目——已完成条目保持不变；开发中已上报未合入条目（发布前
 * 尚未合回）与发布前已退回（已接受）的条目跳过且不阻塞发布（SC-3；REQ-20261215-003 SPEC-07
 * 修订后非已合入条目一律不流转并写明原因）。
 * 输入：【文件】版本纳入四条条目：001 已合入、002 已完成（存量历史形态）、003 已接受（发布前
 * 退回）、004 开发中已上报未合入；【Git】main/dev + 远端；【界面】确认发布。
 * 预期：发布成功；001 自动完成；002 保持已完成；003 保持已接受；004 保持开发中（非已合入，
 * 不流转）。
 * 单号：REQ-20261210-003（自动完成口径随 REQ-20261215-003 SPEC-07 修订）
 */
test('SC-3-02 已完成条目不变且非已合入条目跳过不阻塞', async function testReleaseAutoCompleteSkipsNonTestItems(t) {
  // 输入：多种状态的条目同版发布
  const merged = f_merged(1);
  const doneItem = i_item(2, { status: 'done' });
  const returned = i_item(3, { status: 'accepted' });
  const awaiting = f_awaiting(4);
  const f = await f_openPublish(t, { items: [merged, doneItem, returned, awaiting] });
  await f_checkAndConfirm(f);
  await expect(f.page.locator('[data-rel-publish]'), '发布成功后主按钮应显示已发布').toHaveText('已发布');
  // 预期 1：已合入条目自动完成（行为未实现时这里断言红灯：merged 条目被跳过）
  assert.equal(i_readState(f, merged.id).status, 'done', '已合入条目应随发布成功自动完成');
  // 预期 2：已完成条目保持不变（幂等）
  assert.equal(i_readState(f, doneItem.id).status, 'done', '已完成条目应保持已完成');
  // 预期 3：已退回（已接受）条目不流转且不阻塞发布
  assert.equal(i_readState(f, returned.id).status, 'accepted', '非已合入条目应保持原状态不流转');
  // 预期 4：开发中已上报未合入条目不流转（非已合入，不随发布完成；行为未实现时这里断言红灯：
  // 当前实现按「待测试」口径把它置为 done）
  assert.equal(i_readState(f, awaiting.id).status, 'in-progress', '开发中已上报未合入条目不应随发布完成');
});

/**
 * 场景：推送 dev 被远端拒绝时发布失败、条目保持已合入；修复远端后重试发布成功、条目自动
 * 完成（SC-5；REQ-20261215-003 SPEC-07 修订后主形态为已合入条目）。
 * 输入：【文件】一条已合入条目 + 已合并版本；【Git】远端 dev 配置为「远端有本地没有的提交」，
 * 首轮推送被拒后解除；【界面】确认发布 → 失败 → 重试发布。
 * 预期：首轮失败原因指向推送 dev，版本未发布、条目保持已合入；重试成功后条目自动完成。
 * 单号：REQ-20261210-003（自动完成口径随 REQ-20261215-003 SPEC-07 修订）
 */
test('SC-5-01 推送失败条目保持已合入修复重试后自动完成', async function testPushFailureKeepsItemsUntilRetrySucceeds(t) {
  // 输入：远端 dev 有本地没有的提交（推送被拒）
  const item = f_merged(1);
  const f = await f_openPublish(t, { items: [item], remote: { diverged: ['dev'] } });
  await f_checkAndConfirm(f);
  // 预期 1：发布失败且原因指向推送 dev
  const alert = f.page.locator('[data-rel-ver] [role="alert"]');
  await alert.waitFor({ state: 'visible' });
  assert.match(await alert.textContent(), /推送 dev/, '失败原因应指向推送 dev 被拒');
  // 预期 2：版本计划未置为已发布、条目保持已合入
  const failed = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  assert.equal(failed.release?.confirmedAt, undefined, '推送失败时版本计划不得置为已发布');
  assert.equal(i_readState(f, item.id).status, 'merged', '推送失败时条目应保持已合入');
  // 输入：解除远端拒绝后重试发布
  f.remote.diverged.delete('dev');
  await f_retryPublish(f);
  await expect(f.page.locator('[data-rel-publish]'), '重试成功后主按钮应显示已发布').toHaveText('已发布');
  // 预期 3：重试发布成功后条目自动完成（行为未实现时这里断言红灯）
  assert.equal(i_readState(f, item.id).status, 'done', '重试发布成功后条目应自动完成');
});

/**
 * 场景：npm 上传失败不影响发布成功与条目自动完成，失败原因如实展示（SC-6）。
 * 输入：【文件】一条已合入条目 + 已合并版本 + 配置 npm 仓库的 package.json；【Git】远端可推送；
 * 【命令边界】npm publish 回包 E403 仓库拒绝；【界面】确认发布。
 * 预期：npm 步骤失败且原因展示；版本计划保持已发布；条目已完成。
 * 单号：REQ-20261210-003（自动完成口径随 REQ-20261215-003 SPEC-07 修订）
 */
test('SC-6-01 npm 失败保留已发布与自动完成并如实展示', async function testNpmFailureKeepsReleasedAndCompleted(t) {
  // 输入：配置 npm 仓库的发布夹具，命令边界注入仓库拒绝
  const item = f_merged(1);
  const f = await f_openPublish(t, { items: [item], npm: true });
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun(call => call.argv[0] === 'publish' ? { status: 1, stdout: '', stderr: 'E403 仓库拒绝上传' } : undefined);
  await f_checkAndConfirm(f);
  // 预期 1：npm 失败原因在发布页签如实展示
  const alert = f.page.locator('[data-rel-ver] [role="alert"]');
  await alert.waitFor({ state: 'visible' });
  assert.match(await alert.textContent(), /仓库拒绝上传/, 'npm 失败原因应如实展示');
  // 预期 2：版本计划保持已发布（npm 不回退推送成功后的发布确认）
  const record = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  assert.ok(record.release?.confirmedAt, 'npm 失败时版本计划应保持已发布');
  // 预期 3：条目已自动完成（发布成功发生在 npm 之前；行为未实现时这里断言红灯）
  assert.equal(i_readState(f, item.id).status, 'done', 'npm 失败不影响条目自动完成');
});
