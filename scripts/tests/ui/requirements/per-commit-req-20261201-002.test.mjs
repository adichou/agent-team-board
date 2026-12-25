import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_boardData, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_drawerTab, i_lane, i_openItem } from '../../lib/req-selectors.mjs';

function f_commit(git, subject, files) {
  for (const [file, contents] of Object.entries(files)) {
    const target = `${i_PROJECT_ROOT}/${file}`;
    if (contents === null) fs.rmSync(target);
    else fs.writeFileSync(target, contents);
  }
  const stage = git.i_run(['add', '--', ...Object.keys(files)]);
  if (stage.status !== 0) throw new Error(stage.stderr);
  const commit = git.i_run(['commit', '-m', subject]);
  if (commit.status !== 0) throw new Error(commit.stderr);
  return git.i_run(['rev-parse', 'HEAD']).stdout.trim().slice(0, 7);
}

/**
 * 场景：从待测试条目的基本信息生成逐笔代码检视。
 * 输入：【文件】条目 README、eslint.config.mjs、公开入口 index.mjs；【Git】分析轮新增临时测试，文档轮更新临时测试，纯报告留痕，混合提交删除临时测试；【界面】点击「代码检视」并打开测试变化详情。
 * 预期：六个分类可见且保留各自提交标识（REQ-20261215-005 第五分类「产品文档变更」、REQ-20261221-004 第六分类「SKILLS 文件变更」加入摘要区，BUG-20261225-008 同步本用例行数断言），测试新增、修改和删除按时间展示，纯报告被过滤且混合提交的测试仍在。
 * 单号：REQ-20261201-002。
 */
test('SC-PER-COMMIT-01 保留临时测试及分析与混合提交', async function testPerCommitReview(t) {
  // 输入：内存 Git 中创建四笔关联提交，并从真实看板触发报告。
  const item = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-21T00:00:00.000Z' });
  const dir = i_itemDirectory(item);
  const readme = `${dir.slice(i_PROJECT_ROOT.length + 1)}/README.md`;
  const artifact = `${dir.slice(i_PROJECT_ROOT.length + 1)}/dev-changes.md`;
  const fixture = await i_openReqBoard(t, i_boardData({ items: [item], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, '{"type":"module","exports":"./index.mjs"}');
    volume.writeFileSync(`${i_PROJECT_ROOT}/index.mjs`, 'export const base = 1;\n');
  } }));
  const git = fixture.environment.git;
  const file = 'scripts/tests/history.test.mjs';
  const added = f_commit(git, `doc: 分析轮准备 ${item.id}`, {
    [file]: 'import { test } from "node:test";\ntest("临时初版", function example() {});\n',
    [readme]: '# 规格\n逐笔保留验收记录\n',
    'eslint.config.mjs': 'export default [{ rules: { eqeqeq: "error" } }];\n',
    'index.mjs': 'export const base = 1;\nexport function publicExample() {}\n',
  });
  const changed = f_commit(git, `doc: 文档轮调整 ${item.id}`, {
    [file]: 'import { test } from "node:test";\ntest("临时新版", function example() {});\n',
  });
  const pure = f_commit(git, `doc: 开发代码变更报告 ${item.id}`, { [artifact]: '# 纯留痕夹具\n' });
  const mixed = f_commit(git, `doc: 开发代码变更报告与清理 ${item.id}`, {
    [artifact]: '# 混合留痕夹具\n',
    [file]: null,
  });
  // 预期 1：基线确实有四笔历史，最终树没有临时测试。
  assert.equal(new Set([added, changed, pure, mixed]).size, 4, '夹具应真实创建四笔独立提交');
  assert.equal(git.i_isCommitted(file), false, '最终提交树应已删除临时测试');

  await i_lane(fixture, 'developing'); // REQ-20261215-003：已上报未合入条目在开发中档（原待测试档取消）
  await i_openItem(fixture, item.id);
  await fixture.page.locator('#drawer [data-report-gen]').click();
  await expect(fixture.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；修复前生成会切到该页签，这里回到基本信息再读摘要区
  if (!(await fixture.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await fixture.page.locator(i_drawerTab("info")).click();
  const report = fixture.environment.fs.readTextFile(`${dir}/dev-changes.md`);

  // 预期 2：报告保留各笔历史差异，过滤留痕文件。
  assert.ok(report.includes(added) && report.includes(changed) && report.includes(mixed), '落盘报告应保留新增、修改与删除三个提交编号');
  assert.ok(!report.includes(pure) && !report.includes('混合留痕夹具'), '报告应排除纯留痕提交与混合提交中的留痕文件');
  assert.ok(report.includes('临时初版') && report.includes('临时新版'), '落盘报告应包括临时测试的两版变更');
  assert.ok(report.includes('逐笔保留验收记录') && report.includes('eqeqeq') && report.includes('publicExample'), '同笔提交的规格、配置与公开接口差异应保存在报告');

  // 预期 3：从真实分类入口打开详情，测试提交顺序从旧到新。
  const changes = fixture.page.locator('#reportSummary .report-row');
  // REQ-20261221-004：第六分类「SKILLS 文件变更」行加入后（BUG-20261225-008 同步行数断言，
  // 第五分类见 REQ-20261215-005），新报告摘要共六行；本夹具无 SKILLS 文件条目，该行显示空态「无变更」
  await expect(changes, '检视应提供六个分类').toHaveCount(6);
  await expect(changes.filter({ hasText: 'SKILLS 文件变更' }), '第六分类 SKILLS 文件变更行应显示空态「无变更」').toContainText('无变更');
  await changes.filter({ hasText: '测试用例变更' }).getByRole('button', { name: '详情' }).click();
  const details = await fixture.page.getByRole('dialog').innerText();
  assert.ok(details.indexOf(added) >= 0 && details.indexOf(added) < details.indexOf(changed) && details.indexOf(changed) < details.indexOf(mixed), '测试详情应按新增、修改、删除的提交顺序显示');
});

/**
 * 场景：用户生成含不可读历史的代码检视。
 * 输入：【Git】一笔测试提交读取文件清单失败，后一笔测试提交仍可读；【界面】打开条目并生成代码检视。
 * 预期：报告指出哪笔无法读取，仍展示后续测试变更，空分类提示无变更。
 * 单号：REQ-20261201-002。
 */
test('SC-PER-COMMIT-02 无法读取一笔时保留其余记录', async function testMissingCommitDoesNotHideNeighbors(t) {
  // 输入：两笔真实测试提交，注入第一笔 Git 树读取失败。
  const item = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-21T00:00:00.000Z' });
  const fixture = await i_openReqBoard(t, i_boardData({ items: [item], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
  } }));
  const git = fixture.environment.git;
  const unavailable = f_commit(git, `test: 历史无法读取 ${item.id}`, { 'scripts/tests/unread.test.mjs': 'export const sample = 1;\n' });
  const readable = f_commit(git, `test: 邻接提交 ${item.id}`, { 'scripts/tests/visible.test.mjs': 'export const visibleSample = 2;\n' });
  const command = mgr.command('git');
  command.t_onRun(call => {
    if (call.argv[0] === 'diff-tree' && call.argv.some(arg => arg.startsWith(unavailable))) {
      return { status: 128, stdout: '', stderr: 'fatal: unable to read tree' };
    }
    return undefined;
  });
  t.after(() => command.t_onRun(null));

  await i_lane(fixture, 'developing'); // REQ-20261215-003：已上报未合入条目在开发中档（原待测试档取消）
  await i_openItem(fixture, item.id);
  await fixture.page.locator('#drawer [data-report-gen]').click();
  await expect(fixture.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；修复前生成会切到该页签，这里回到基本信息再读摘要区
  if (!(await fixture.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await fixture.page.locator(i_drawerTab("info")).click();

  // 预期 1：报告指出缺失提交，同时保存后续仍可读的差异。
  const report = fixture.environment.fs.readTextFile(`${i_itemDirectory(item)}/dev-changes.md`);
  assert.ok(report.includes(unavailable) && report.includes('无法读取'), '报告应注明哪一笔提交无法读取');
  assert.ok(report.includes(readable) && report.includes('visibleSample = 2'), '报告应保留随后提交的编号与测试差异');

  // 预期 2：页面可区分不可读历史与真正没有变更的分类。
  const changes = fixture.page.locator('#reportSummary [data-summary-block="changes"]');
  await expect(changes, '页面应显示不可读提交编号').toContainText(unavailable);
  await expect(changes.locator('.report-row').filter({ hasText: '需求说明文档变更' }), '没有文档差异的分类应显示空态').toContainText('无变更');
});
