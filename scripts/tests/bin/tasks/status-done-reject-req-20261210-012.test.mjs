// REQ-20261210-012 已完成条目不允许驳回完成——CLI 侧拒绝（命令行黑盒：全部动作经 atb CLI
// 入口驱动——new / status；账本以 runtime 状态文件直读为可观测面，不经进程内 import 直驱生产
// 内部接口）。装配在 litenvi 内存世界：项目建在内存卷路径下（/mock/…），lite-fs 与
// lite-child_process 门面由 f_mountWorld 逐例显式 t_mock，atb 经内存卷里装好的命令由虚拟子进程
// 异步执行（零真实 OS 进程、零真实磁盘写入）；f_cleanup 在用例 finally 里卸载两处门面。
// 状态推进链 new → accepted → planned → in-progress → done 全部经 atb status（与人工在终端
// 操作等价）；被测行为是「已完成条目执行 atb status <ID> in-progress（驳回完成）应被拒绝」。
// 看板界面与状态接口侧由 ui/requirements/cancel-publish-req-20261210-012.test.mjs 承接（SC-1
// 至 SC-6、SC-8）；本文件承接 README SC-7。
import assert from 'node:assert/strict';
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';

const f_REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
// litenvi-node 自身源码目录：门面与虚拟命令实现须留在真实盘（与既有内存世界用例同口径）
const f_LITENVI_ROOT = path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-fs.mjs')));
// 虚拟 node/npm 命令集：显式安装（导入不登记，mgr 不自动加载命令集）；幂等
t_installNodeCommands();
// 内存卷里的项目根计数：逐卷新建的项目互不串账
let f_projectSeq = 0;

// ---------- 动作面：虚拟 CLI 子进程；观测面：runtime 状态文件直读 ----------

// 私有：经虚拟子进程执行一条 atb 命令并等到结束，返回 { status, stdout, stderr }。
// 内存世界的虚拟 node 命令只支持异步执行，所以经 spawn + waitForClose 而非 spawnSync。
async function f_atbRaw(p, args) {
  const child = liteChildProcess.spawn('atb', args, { cwd: p.root, env: i_installedAtbEnv(process.env) });
  let stdout = '', stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  const { code, signal } = await liteChildProcess.waitForClose(child);
  return { status: code, signal, stdout, stderr };
}

// 私有：读内存卷里指定条目的状态文件原文（观测面：runtime/status/<ID>.json）。
function f_statusOf(p, id) {
  return JSON.parse(fs.readFileSync(path.join(p.dataDir, 'runtime', 'status', `${id}.json`), 'utf8'));
}

// ---------- 测试脚手架：litenvi 内存世界里的虚拟项目（CLI 入口装配） ----------

// 私有：世界装配（文件卷 + 虚拟子进程）——先卸载上一例的世界，再显式 mock 两个门面；
// 仓库根与 litenvi 源码排除在卷外（门面、虚拟命令与 atb 源码须从真实盘读取）。
function f_mountWorld() {
  liteChildProcess.t_unmock();
  fs.t_unmock();
  fs.t_mock({ exclude: [f_REPO_ROOT, f_LITENVI_ROOT] });
  liteChildProcess.t_mock();
}

// 私有：新建一个内存卷项目——项目根先在卷内建好（atb init 需要项目根存在），再经 CLI 入口初始化。
async function f_mkProject() {
  f_mountWorld();
  const root = path.join('/mock', 'atb-req-20261210-012', `p${++f_projectSeq}`);
  fs.mkdirSync(root, { recursive: true });
  const p = { root, dataDir: path.join(root, 'agent-team-board') };
  const init = await f_atbRaw(p, ['init']);
  assert.equal(init.status, 0, `atb init 应成功：${init.stdout}${init.stderr}`);
  return p;
}

// 私有：经 CLI 把一条新需求一路人工推进到已完成（new → accepted → planned → in-progress → done，
// 每步都等价于人工在终端执行 atb status），返回条目编号。
async function f_mkDoneItem(p) {
  const created = await f_atbRaw(p, ['new', 'req', '已完成条目', '--desc', '用于验证驳回完成被拒绝。']);
  assert.equal(created.status, 0, `atb new 应成功：${created.stdout}${created.stderr}`);
  const id = /([A-Z]+-\d{8}-\d{3,})/.exec(created.stdout)?.[1];
  assert.ok(id, `条目创建应回显单号：${created.stdout}${created.stderr}`);
  for (const to of ['accepted', 'planned', 'in-progress', 'done']) {
    const step = await f_atbRaw(p, ['status', id, to]);
    assert.equal(step.status, 0, `前置推进 atb status ${id} ${to} 应成功：${step.stdout}${step.stderr}`);
  }
  return id;
}

/**
 * 场景：SC-7 终端 atb status 拒绝已完成条目的驳回完成（README SC-7）。
 * 输入：【命令】atb new 建需求并经 atb status 一路推进到 done；再执行 atb status <编号> in-progress。
 * 预期：驳回命令失败（非零退出码）并说明已完成条目不允许驳回完成；状态保持 done、历史无 done → in-progress 记录。
 * 单号：REQ-20261210-012（SC-7）。
 */
test('SC-7-01 atb status 拒绝已完成条目驳回完成', async function testCliStatusRejectsDoneToInProgress(t) {
  try {
    // 输入：一条已完成条目（全程经 CLI 入口推进）
    const p = await f_mkProject();
    const id = await f_mkDoneItem(p);
    assert.equal(f_statusOf(p, id).status, 'done', '前置：条目应已推进到已完成');

    // 输入：对已完成条目执行驳回完成（行为未实现时当前成功返回 0，断言红灯）
    const r = await f_atbRaw(p, ['status', id, 'in-progress']);

    // 预期 1：命令失败（非零退出码），错误说明已完成条目不允许驳回完成
    assert.notEqual(r.status, 0, `已完成条目驳回完成应被拒绝：${r.stdout}${r.stderr}`);
    assert.match(
      `${r.stdout}${r.stderr}`,
      /已完成/,
      `错误输出应说明已完成条目不允许驳回完成：${r.stdout}${r.stderr}`,
    );

    // 预期 2：条目保持已完成、历史无驳回记录（独立观测：状态文件）
    const st = f_statusOf(p, id);
    assert.equal(st.status, 'done', '驳回被拒后条目应保持已完成');
    assert.equal(
      (st.history || []).some((event) => event.from === 'done' && event.to === 'in-progress'),
      false,
      '驳回被拒后历史不应出现 done → in-progress 记录',
    );
  } finally {
    liteChildProcess.t_unmock();
    fs.t_unmock();
  }
});
