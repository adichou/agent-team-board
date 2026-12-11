// BUG-20261210-006 人工确认完成入口的残留防呆黑盒用例：条目完成之前，看板目录里本条目条目
// 目录的未提交文档应拦下完成，而不是随完成静默变成无人再提示的残留。发布成功自动完成入口
// （系统专用出口）的同类防呆另见 ui/build/board-residue-release-autodone-bug-20261210-006.test.mjs。
// atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），Git 走内存 Git（支持 worktree），
// 项目数据只落 lite 内存卷；人工专属操作经 i_createHumanTerminal 直接执行完整 atb 命令。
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
import { i_createHumanTerminal, i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：内存卷里的项目根（真盘临时目录只借一个路径，数据全部落卷，结束时清理）。
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-residue-on-done-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261210-101';
const f_ID_OTHER = 'REQ-20261210-102';
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：条目在仓库里的相对目录（看板数据区）。文案刻意不含界面关键词，避免触发界面演示门槛。
const f_itemRel = (id) => `agent-team-board/data/requirements/${id}`;

// 私有：条目状态文件（运行数据始终在看板目录，不进工作区）。
const f_statusFile = (id) => `${f_BOARD}/runtime/status/${id}.json`;

// 私有：读条目状态（独立于命令回显的落盘事实）。
function f_state(id) {
  return JSON.parse(fs.readFileSync(f_statusFile(id), 'utf8'));
}

// 私有：在某个目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：条目夹具——README 按需求三段组织、test-cases.md 带统计节，保证 report 的登记与规格映射检查放行。
function f_item(id) {
  const title = `完成入口防呆示例 ${id}`;
  return {
    id,
    readme: `# ${id} ${title}\n\n## 背景\n\n这是一条用于验证完成入口防呆的示例需求，说明文字足够长。\n\n## 痛点\n\n完成条目时没有人核对看板目录里的残留，说明文字足够长。\n\n## 规格\n\n条目完成前核对看板目录里本条目的未提交文档，说明文字足够长。\n`,
  };
}

// 私有：装配一个独立项目：内存卷里的看板目录、条目、基线文件，以及 dev 上的一笔基线提交。
function f_world(t, { items = [f_item(f_ID)] } = {}) {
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
  for (const it of items) {
    f_write(f_ROOT, `${f_itemRel(it.id)}/README.md`, it.readme);
    f_write(f_ROOT, `${f_itemRel(it.id)}/design.md`, `# 设计 — ${it.id}\n\n示例设计说明。\n`);
    f_write(f_ROOT, `${f_itemRel(it.id)}/test-cases.md`, `# 测试用例 — ${it.id}\n\n## 用例统计\n\n示例：暂无可执行用例。\n`);
    fs.writeFileSync(f_statusFile(it.id), JSON.stringify({
      id: it.id, type: 'requirement', title: `完成入口防呆示例 ${it.id}`, status: 'planned', parent: null, owner: null,
      createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z',
      agentCompletedAt: null, lastReport: null, history: [],
    }));
  }
  f_write(f_ROOT, 'src/legacy.js', 'export const legacy = 1;\n');
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const gitFace = i_gitFace(f_ROOT);
  gitFace.i_run(['init', '-b', 'dev']);
  gitFace.i_run(['add', '-A', '--', '.']);
  gitFace.i_run(['commit', '-m', 'chore: 测试基线']);
  // 人工终端：接受、置计划、确认完成等人工专属操作经它直接执行命令，不经宿主工具与钩子。
  const human = i_createHumanTerminal({ projectRoot: f_ROOT });
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), human, git: gitFace };
}

/**
 * 场景：SC-01 看板目录有本单残留时，人工确认完成被拒绝并点名残留文件。
 * 输入：【Git】dev 上有一笔基线提交；【命令】条目认领进入开发中（未上报）；【文件】在看板目录里往该条目条目目录写一份未提交文档 notes.md；【命令】人工执行 atb status <ID> done。
 * 预期：完成失败（退出码非 0）且提示包含 notes.md；条目保持 in-progress、历史无完成记录；notes.md 原样留在看板目录。
 * 单号：BUG-20261210-006。
 */
test('SC-01 看板目录有本单残留时人工确认完成被拒绝并点名残留文件', async function test_看板目录有本单残留时人工确认完成被拒绝(t) {
  const { agent, human } = f_world(t);
  // 输入：认领进入开发中（未上报），在看板目录条目目录写一份未提交文档
  await agent.call(['claim', f_ID, '--by', 'w1']);
  assert.equal(f_state(f_ID).status, 'in-progress', '认领后条目应处于开发中');
  const residueRel = `${f_itemRel(f_ID)}/notes.md`;
  const residueText = '复验后的人工补记，未随收口提交\n';
  f_write(f_ROOT, residueRel, residueText);
  // 输入：人工确认完成
  const done = await human.run(['status', f_ID, 'done']);
  // 预期 1：完成被拒绝，提示点名残留文件
  assert.notEqual(done.code, 0, `看板目录有本单残留时确认完成应失败（当前实现静默完成）：${done.out || done.err}`);
  assert.ok((done.out + done.err).includes('notes.md'), `拒绝提示应点名残留文件 notes.md：${done.out}${done.err}`);
  // 预期 2：条目保持开发中、历史无完成记录、残留文件原样保留
  const st = f_state(f_ID);
  assert.equal(st.status, 'in-progress', '完成被拒后条目应保持开发中');
  assert.equal((st.history || []).some((event) => event.to === 'done'), false, '历史不应出现完成记录');
  assert.equal(fs.readFileSync(path.join(f_ROOT, residueRel), 'utf8'), residueText, '残留文件应原样保留，不被提交或清理');
});

// ---------- 以下为护栏（既有行为不得被完成防呆改变，不登记为条目用例） ----------

/**
 * 场景：护栏——看板目录干净时人工确认完成照旧。
 * 输入：【命令】条目认领进入开发中（未上报、条目目录无未提交文档）；【命令】人工执行 atb status <ID> done。
 * 预期：完成成功；条目 done 且历史末笔为完成。
 * 单号：BUG-20261210-006。
 */
test('护栏：看板目录干净时人工确认完成照旧', async function test_看板目录干净时人工确认完成照旧(t) {
  const { agent, human } = f_world(t);
  // 输入：认领进入开发中，不写任何残留
  await agent.call(['claim', f_ID, '--by', 'w1']);
  // 输入：人工确认完成
  const done = await human.run(['status', f_ID, 'done']);
  // 预期：完成成功且历史留痕
  assert.equal(done.code, 0, `无残留时确认完成应成功：${done.err || done.out}`);
  const st = f_state(f_ID);
  assert.equal(st.status, 'done', '无残留时条目应完成');
  assert.equal((st.history || []).at(-1)?.to, 'done', '历史末笔应是完成记录');
});

/**
 * 场景：护栏——别的条目目录里有残留时不拦本条目完成。
 * 输入：【文件】另一个条目目录里写一份未提交文档；【命令】本条目认领后人工确认完成。
 * 预期：完成成功；别的条目的残留原样留存（不归本条目完成处理）。
 * 单号：BUG-20261210-006。
 */
test('护栏：别的条目目录有残留时不拦本条目完成', async function test_别的条目目录有残留时不拦本条目完成(t) {
  const { agent, human } = f_world(t, { items: [f_item(f_ID), f_item(f_ID_OTHER)] });
  // 输入：别的条目目录里写未提交文档
  const otherRel = `${f_itemRel(f_ID_OTHER)}/notes.md`;
  f_write(f_ROOT, otherRel, '别的条目的未提交文档\n');
  // 输入：本条目认领后人工确认完成
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const done = await human.run(['status', f_ID, 'done']);
  // 预期：本条目完成成功，别的条目残留原样
  assert.equal(done.code, 0, `核对只针对本条目条目目录，别的条目残留不应拦完成：${done.err || done.out}`);
  assert.equal(f_state(f_ID).status, 'done', '本条目应完成');
  assert.equal(fs.readFileSync(path.join(f_ROOT, otherRel), 'utf8'), '别的条目的未提交文档\n', '别的条目的残留应原样留存');
});
