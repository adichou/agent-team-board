// BUG-20261210-006 发布成功自动完成入口的残留防呆黑盒用例（浏览器 + 生产前后端）：版本计划
// 置为已发布那一刻的条目自动完成，应先核对看板目录里本条目条目目录的未提交文档——有残留时
// 跳过该条目并在发布运行账本留痕（不阻塞发布），而不是把残留静默留在已完成的条目下。
// 远端 Git 经 scripts/tests/lib/publish-remote.mjs 在「git 命令」环境边界上模拟；发布夹具
// （已合并版本 + 九份发布文档 + main/dev 与测试远端）沿用 REQ-20261210-003 用例的装配口径。
// 人工确认完成入口（CLI）的同类防呆另见 bin/agent/board-residue-on-done-bug-20261210-006.test.mjs。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_readState } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_NAMES = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_FILES = Object.fromEntries(f_NAMES.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const f_REVIEWED = Object.fromEntries(Object.entries(f_FILES).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
// 已合入条目（REQ-20261215-003：发布自动完成只认 merged 状态）；无关联提交时由用例自行落归属提交
const f_awaiting = (overrides = {}) => i_item(1, { status: 'merged', agentCompletedAt: '2026-10-01T08:00:00.000Z', ...overrides });

// 已合并发布版版本计划：九份文档已审核、条目提交占位（装配时替换为真实 main 提交）
function f_releaseVersion(itemIds) {
  return {
    ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged',
    items: itemIds.map(id => ({ itemId: id, commits: ['01'.repeat(20)] })),
    review: { files: f_REVIEWED },
    docs: { commitHash: '01'.repeat(20), files: f_FILES, scopeFp: 'test-scope', scopeStale: false },
  };
}

// 发布夹具：已合并版本 + 待测试条目 + main/dev 与测试远端。返回 fixture（附 remote 句柄）。
async function f_openPublish(t, { items = [], remote = {} } = {}) {
  let handle;
  const itemIds = items.map(it => it.id);
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items, seed(fs) {
    for (const name of f_NAMES) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
  } }), versions: [f_releaseVersion(itemIds)], async setup(env) {
    handle = i_createPublishRemote(remote);
    t.after(i_installPublishRemote(handle));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '发布夹具应初始化实际 main 分支');
    // 条目文档入基线提交、runtime 被忽略——对齐真实 dev：条目收口后条目目录在 dev 上是干净的，
    // 残留判定不受夹具简化影响
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
    assert.equal(env.git.i_run(['add', '--', ...f_NAMES, '.gitignore', 'agent-team-board/data']).status, 0, '发布文档与条目文档应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', `feat: 发布条目 ${itemIds.join(' ')}`]).status, 0, '发布文档应实际提交');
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

// 私有：读发布运行账本（版本记录 release.confirmedRunId 指向 runtime/builds/publish-runs/<runId>/run.json）。
function f_publishRunOf(f, versionId = i_VERSION.id) {
  const record = JSON.parse(f.environment.fs.readTextFile(i_versionFile(versionId)));
  const runId = record.release?.confirmedRunId;
  return { record, run: runId ? JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/builds/publish-runs/${runId}/run.json`)) : null };
}

/**
 * 场景：SC-02 看板目录有本单残留时，发布成功自动完成跳过该条目并留痕，不阻塞发布。
 * 输入：【文件】一条待测试条目 + 已合并版本（条目提交在 main）；【文件】发布前在看板目录里往该条目条目目录写一份未提交文档 notes.md；【Git】main/dev + 测试远端 origin；【界面】发布页签检查并确认发布。
 * 预期：发布成功（版本计划落账发布确认）；条目保持待测试、历史无完成记录；运行账本 autoDone.skipped 的跳过理由包含 notes.md；notes.md 原样留在看板目录。
 * 单号：BUG-20261210-006。
 */
test('SC-02 看板目录有本单残留时发布成功自动完成跳过条目并留痕', async function test_看板目录有本单残留时发布自动完成跳过条目(t) {
  // 输入：一条待测试条目 + 已合并版本，远端 origin 可推送
  const item = f_awaiting();
  const f = await f_openPublish(t, { items: [item] });
  // 预期 1：基线——发布前条目处于待测试
  assert.equal(i_readState(f, item.id).status, 'merged', '发布前条目应处于已合入（REQ-20261215-003）');
  // 输入：在看板目录条目目录写一份未提交文档（复验后人工补记、子代理误写的残留形态）
  const residueRel = `agent-team-board/data/requirements/${item.id}/notes.md`;
  const residueText = '复验后的人工补记，未随收口提交\n';
  f.environment.fs.writeTextFile(`${i_PROJECT_ROOT}/${residueRel}`, residueText);
  // 输入：检查并确认发布
  await f_checkAndConfirm(f);
  // 预期 2：发布成功不受影响，版本计划落账发布确认
  await expect(f.page.locator('[data-rel-publish]'), '发布成功后主按钮应显示已发布').toHaveText('已发布');
  const { record, run } = f_publishRunOf(f);
  assert.ok(record.release?.confirmedAt, '版本计划应落账发布确认（release.confirmedAt）');
  // 预期 3：自动完成跳过本条目（独立事实：状态文件 + 历史无完成记录 + 运行账本留痕）
  const state = i_readState(f, item.id);
  assert.equal(state.status, 'merged', `有残留时发布自动完成应跳过条目（保持已合入，不流转）：${state.status}`);
  assert.equal((state.history || []).some((event) => event.to === 'done'), false, '历史不应出现完成记录');
  const skipped = (run?.autoDone?.skipped || []).find((entry) => entry.itemId === item.id);
  assert.ok(skipped, `发布运行账本应留痕跳过本条目：${JSON.stringify(run?.autoDone || {})}`);
  assert.ok(String(skipped.reason || '').includes('notes.md'), `跳过理由应点名残留文件 notes.md：${skipped.reason}`);
  // 预期 4：残留文件原样保留，不被提交或清理
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${residueRel}`), residueText, '残留文件应原样保留');
});

// ---------- 以下为护栏（既有行为不得被完成防呆改变，不登记为条目用例） ----------

/**
 * 场景：护栏——看板目录干净时发布成功自动完成照旧。
 * 输入：【文件】一条待测试条目 + 已合并版本，无任何残留；【Git】main/dev + 测试远端 origin；【界面】发布页签检查并确认发布。
 * 预期：发布成功；条目随发布自动完成且历史留痕「发布成功自动完成」。
 * 单号：BUG-20261210-006。
 */
test('护栏：看板目录干净时发布成功自动完成照旧', async function test_看板目录干净时发布自动完成照旧(t) {
  // 输入：一条待测试条目 + 已合并版本，不写任何残留
  const item = f_awaiting();
  const f = await f_openPublish(t, { items: [item] });
  // 输入：检查并确认发布
  await f_checkAndConfirm(f);
  // 预期：发布成功且条目自动完成
  await expect(f.page.locator('[data-rel-publish]'), '发布成功后主按钮应显示已发布').toHaveText('已发布');
  const state = i_readState(f, item.id);
  assert.equal(state.status, 'done', '无残留时条目应随发布成功自动完成');
  const note = (state.history || []).map((entry) => String(entry.note || '')).join('；');
  assert.match(note, /发布成功自动完成/, '条目历史应留痕由发布自动完成');
});
