// REQ-20261129-003 上报时的「主仓遗留文件」提醒（SPEC-03）：条目在独立工作区里开发并收口合回后，主仓里不属于
// 任何条目目录、未被 Git 忽略的源码改动与未跟踪文件也列进提醒，由人工决定如何处理（不自动清理）。
// atb 经 lite 虚拟 node 子进程执行真实入口，Git 走内存 Git（支持 worktree），项目数据只落 lite 内存卷；
// 工作区路径一律取自产品接口（atb show --json 的 worktree 字段）。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：内存卷里的项目根（真盘临时目录只借一个路径，数据全部落卷，结束时清理）。
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-worktree-stray-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261129-003';
const f_ID_OTHER = 'REQ-20261129-004';
const f_WORKTREE_HINT = '认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）';
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：条目在仓库里的相对目录（看板数据区）。
const f_itemRel = (id) => `agent-team-board/data/requirements/${id}`;

// 私有：条目夹具——文案刻意不含界面关键词，避免触发界面演示门槛。
function f_item(id) {
  const title = `主仓遗留提醒示例 ${id}`;
  return {
    id,
    readme: `# ${id} ${title}\n\n## 背景\n\n这是一条用于验证上报提醒的示例需求，说明文字足够长。\n\n## 痛点\n\n误写进主仓的文件没有人发现，说明文字足够长。\n\n## 规格\n\n上报时列出主仓里的遗留文件，说明文字足够长。\n`,
  };
}

// 私有：在某个目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：装配一个独立项目：内存卷里的看板目录、两个条目、基线文件，以及 dev 上的一笔基线提交。
function f_world(t) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  t_installOs();
  t_installGit();
  t.after(() => { mgr.command('git').t_onRun(null); child.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  f_write(f_ROOT, 'node_modules/.keep', '');
  for (const it of [f_item(f_ID), f_item(f_ID_OTHER)]) {
    f_write(f_ROOT, `${f_itemRel(it.id)}/README.md`, it.readme);
    f_write(f_ROOT, `${f_itemRel(it.id)}/design.md`, `# 设计 — ${it.id}\n\n示例设计说明。\n`);
    f_write(f_ROOT, `${f_itemRel(it.id)}/test-cases.md`, `# 测试用例 — ${it.id}\n\n## 用例统计\n\n示例：暂无可执行用例。\n`);
    fs.writeFileSync(`${f_BOARD}/runtime/status/${it.id}.json`, JSON.stringify({
      id: it.id, type: 'requirement', title: `主仓遗留提醒示例 ${it.id}`, status: 'planned', parent: null, owner: null,
      createdAt: '2026-11-29T00:00:00.000Z', updatedAt: '2026-11-29T00:00:00.000Z',
      agentCompletedAt: null, lastReport: null, history: [],
    }));
  }
  f_write(f_ROOT, 'src/legacy.js', 'export const legacy = 1;\n');
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const gitFace = i_gitFace(f_ROOT);
  gitFace.i_run(['init', '-b', 'dev']);
  gitFace.i_run(['add', '-A', '--', '.']);
  gitFace.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git: gitFace };
}

// 私有：真实 CLI 认领、只在工作区里写实现，然后手工上报；返回上报命令的输出。
async function f_claimImplementAndReport(agent) {
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = (await agent.json(['show', f_ID])).worktree;
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_write(worktree.path, 'src/fix.js', 'export const fix = 1;\n');
  return agent.run(['report', f_ID, '--summary', '完成', '--by', 'w1']);
}

/**
 * 场景：SC-04 上报时主仓里有不属于任何条目目录的改动与未跟踪文件，提醒逐个列出路径。
 * 输入：【文件】认领后往主仓写一份未跟踪草稿 src/draft.js、改一个已跟踪文件 src/legacy.js、改另一个条目目录里的 README、写一个被 Git 忽略的文件；【命令】在工作区写实现后 atb report。
 * 预期：上报成功；回执里有一行以「主仓遗留」开头的提醒，包含 src/draft.js 与 src/legacy.js，不包含别的条目目录文件和被忽略文件；两份遗留文件原样留在主仓且未被提交。
 * 单号：REQ-20261129-003。
 */
test('SC-04 上报时主仓里的遗留改动与未跟踪文件被逐个列进提醒', async function testReportListsStraySourceChangesOutsideItemDirs(t) {
  const { agent, git } = f_world(t);
  // 输入：认领后往主仓放四类文件
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = (await agent.json(['show', f_ID])).worktree;
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  const draftRel = 'src/draft.js';
  const modifiedRel = 'src/legacy.js';
  f_write(f_ROOT, draftRel, '// 误写进主仓的调试草稿\n');
  f_write(f_ROOT, modifiedRel, 'export const legacy = 2;\n');
  fs.appendFileSync(path.join(f_ROOT, `${f_itemRel(f_ID_OTHER)}/README.md`), '\n别的条目的人工批注\n');
  f_write(f_ROOT, 'node_modules/scratch.txt', '被忽略\n');
  f_write(worktree.path, 'src/fix.js', 'export const fix = 1;\n');
  // 输入：上报
  const report = await agent.run(['report', f_ID, '--summary', '完成', '--by', 'w1']);
  // 预期 1：上报成功
  assert.equal(report.code, 0, `上报应成功：${report.err || report.out}`);
  // 预期 2：回执里的遗留提醒列出两份遗留文件，不列别的条目目录文件与被忽略文件
  const strayNotice = report.out.split('\n').find((line) => line.includes('⚠') && line.includes('主仓遗留') && line.includes(draftRel)) || '';
  assert.notEqual(strayNotice, '', `上报回执应有遗留提醒并列出 ${draftRel}：\n${report.out}`);
  assert.ok(strayNotice.includes(modifiedRel), `遗留提醒应同时列出已跟踪文件的改动 ${modifiedRel}：${strayNotice}`);
  assert.equal(strayNotice.includes(`${f_itemRel(f_ID_OTHER)}/README.md`), false, `别的条目目录的改动不属于源码遗留：${strayNotice}`);
  assert.equal(strayNotice.includes('scratch.txt'), false, `被 Git 忽略的文件不应列入遗留提醒：${strayNotice}`);
  // 预期 3：遗留文件原样留在主仓，未被提交、未被清理
  assert.equal(fs.readFileSync(path.join(f_ROOT, draftRel), 'utf8'), '// 误写进主仓的调试草稿\n', '遗留草稿应原样留在主仓');
  assert.equal(fs.readFileSync(path.join(f_ROOT, modifiedRel), 'utf8'), 'export const legacy = 2;\n', '遗留改动应原样留在主仓');
  assert.equal(git.i_isCommitted(draftRel), false, '遗留草稿不得被提交');
  assert.equal(git.i_isCommitted('src/fix.js'), true, '对照：工作区里的实现应随收口合回');
});

/**
 * 场景：SC-05 主仓里的遗留文件超过 5 个时，提醒列出前 5 个并给出总数。
 * 输入：【文件】认领后往主仓写 7 份未跟踪草稿；【命令】在工作区写实现后 atb report。
 * 预期：上报成功；遗留提醒含前 5 个路径与「等 7 个」；7 份草稿都还在主仓。
 * 单号：REQ-20261129-003。
 */
test('SC-05 遗留文件超过 5 个时提醒给出总数', async function testStrayNoticeCapsListAndReportsTotal(t) {
  const { agent } = f_world(t);
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = (await agent.json(['show', f_ID])).worktree;
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  // 输入：7 份未跟踪草稿
  const drafts = Array.from({ length: 7 }, (_, index) => `src/draft-0${index + 1}.js`);
  for (const rel of drafts) f_write(f_ROOT, rel, '// 草稿\n');
  f_write(worktree.path, 'src/fix.js', 'export const fix = 1;\n');
  const report = await agent.run(['report', f_ID, '--summary', '完成', '--by', 'w1']);
  // 预期：提醒含前 5 个路径与总数
  assert.equal(report.code, 0, `上报应成功：${report.err || report.out}`);
  const strayNotice = report.out.split('\n').find((line) => line.includes('⚠') && line.includes('主仓遗留') && line.includes(drafts[0])) || '';
  assert.notEqual(strayNotice, '', `上报回执应有遗留提醒：\n${report.out}`);
  for (const rel of drafts.slice(0, 5)) {
    assert.ok(strayNotice.includes(rel), `遗留提醒应列出 ${rel}：${strayNotice}`);
  }
  assert.ok(strayNotice.includes('等 7 个'), `超过 5 个时应给出总数：${strayNotice}`);
  for (const rel of drafts) {
    assert.equal(fs.existsSync(path.join(f_ROOT, rel)), true, `${rel} 应仍留在主仓`);
  }
});

// ---------- 以下为护栏（既有行为不得被 SPEC-03 改变，不登记为条目用例） ----------

/**
 * 场景：护栏——主仓没有遗留文件时，上报回执不出现遗留提醒。
 * 输入：【命令】认领、只在工作区写实现后 atb report。
 * 预期：上报成功；回执里没有「主仓遗留」提醒行。
 * 单号：REQ-20261129-003。
 */
test('护栏：主仓没有遗留文件时上报回执不出遗留提醒', async function testNoStrayNoticeWhenMainRepoClean(t) {
  const { agent } = f_world(t);
  // 输入：认领、只在工作区写实现、上报
  const report = await f_claimImplementAndReport(agent);
  // 预期：上报成功且没有遗留提醒
  assert.equal(report.code, 0, `上报应成功：${report.err || report.out}`);
  assert.equal(report.out.split('\n').some((line) => line.includes('⚠') && line.includes('主仓遗留')), false, `主仓干净时不应出现主仓遗留提醒：\n${report.out}`);
});
