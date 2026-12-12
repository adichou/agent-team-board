// BUG-20261211-007 atb rename --desc 更新含二级标题的说明后，README 描述一节重复追加旧说明而不是整体替换。
// 命令行黑盒用例：atb 经 lite 内存世界里的命令（package.json bin 声明，按 npm 目录安装后的 atb 命令）驱动
// 真实 rename --desc 流程，账本以条目 README.md 直读为可观测面，不经进程内 import 直驱生产内部接口。
// 说明文本经 --desc <文本> 参数传入（与 --desc - 从标准输入读取落在同一条 i_editItem 写回路径；lite 世界
// 的虚拟 bin 命令不承接流式 stdin，装配差异不影响被测行为）。覆盖 README 预期行为 EXPECT-01（说明整体
// 替换）与 EXPECT-02（单次调用后结构正确）。
// 装配在 litenvi 内存世界：项目建在内存卷路径下（/mock/…），lite-fs 与 lite-child_process 门面逐例显式
// t_mock，零真实 OS 进程、零真实磁盘写入；每例收尾卸载世界。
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

// ---------- 动作面：虚拟 CLI 子进程；观测面：条目 README.md 直读 ----------

// 私有：经虚拟子进程执行一条 atb 命令并等到结束，返回 { status, stdout, stderr }。
async function f_atbRaw(p, args) {
  const child = liteChildProcess.spawn('atb', args, { cwd: p.root, env: i_installedAtbEnv(process.env) });
  let stdout = '', stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  const { code } = await liteChildProcess.waitForClose(child);
  return { status: code, stdout, stderr };
}
// 私有：预期成功的 CLI 调用，失败时把输出带进断言消息
async function f_atb(p, args) {
  const r = await f_atbRaw(p, args);
  assert.equal(r.status, 0, `atb ${args.join(' ')} 应成功：${r.stdout}${r.stderr}`);
  return r;
}

// 私有：条目 README.md 路径与读取（观测面：条目文档本身）
function f_readmePath(p, id) {
  const sub = id.startsWith('BUG') ? 'bugs' : 'requirements';
  return path.join(p.dataDir, 'data', sub, id, 'README.md');
}
function f_readme(p, id) {
  return fs.readFileSync(f_readmePath(p, id), 'utf8');
}
// 私有：统计某个标记在文本中出现的次数（用于「只出现一次」的断言）
function f_count(text, needle) {
  return text.split(needle).length - 1;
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

// 私有：新建一个内存卷项目——项目根先在卷内建好（atb init 需要项目根存在），再经 CLI 入口初始化
async function f_mkProject() {
  f_mountWorld();
  const root = path.join('/mock', 'atb-bug-20261211-007', `p${++f_projectSeq}`);
  fs.mkdirSync(root, { recursive: true });
  await f_atb({ root, dataDir: path.join(root, 'agent-team-board') }, ['init']);
  return { root, dataDir: path.join(root, 'agent-team-board') };
}

// 私有：登记一条待接受条目（bug 或 req），返回单号；descText 为登记时的简单一句话描述
async function f_mkItem(p, kind, title, descText) {
  const args = descText == null ? ['new', kind, title] : ['new', kind, title, '--desc', descText];
  const r = await f_atb(p, args);
  const id = /(?:BUG|REQ)-\d{8}-\d{3,}/.exec(r.stdout)?.[0];
  assert.ok(id, `条目创建应回显单号：${r.stdout}${r.stderr}`);
  return id;
}

// 私有：用例收尾——卸载本例的虚拟子进程与内存卷（项目数据随卷丢弃，不触碰真实磁盘）
function f_cleanup() {
  liteChildProcess.t_unmock();
  fs.t_unmock();
}

// ---------- 说明文本（含二级标题的分析稿形态，即看板上分析流程写入「描述 / 现象」节的标准写法） ----------

const f_DESC_V1 = [
  '## 问题现象',
  '',
  '第一版现象：看板列表偶发空白，刷新后恢复。',
  '',
  '## 复现步骤',
  '',
  '1. 第一版步骤：打开看板列表页，连续刷新十次观察。',
  '',
  '## 预期行为',
  '',
  '第一版预期：列表持续可见，不再空白。',
  '',
  '### 待确认',
  '',
  '第一版待确认：是否与浏览器缓存有关。',
  '',
].join('\n');
const f_DESC_V2 = f_DESC_V1.replace(/第一版/g, '第二版');

/**
 * 场景：EXPECT-01 说明整体替换——连续两次 atb rename --desc 更新同一条 Bug 的说明（BUG-20261211-007
 * 复现步骤的回归：第二次更新后 README 现象一节只应保留本次传入的说明，上一版完整消失）。
 * 输入：一条待接受 Bug（登记描述为无二级标题的占位句）；第一次 rename --desc 写入含二级标题的第一版
 * 说明并带新标题，第二次 rename --desc 写入第二版说明再带新标题；说明经 --desc <文本> 参数传入。
 * 预期：两次命令都成功；第二次更新后 README 含第二版各标记恰好一次，第一版各标记零残留；
 * 「## 现象」节标题仍只有一行，模板尾节「## 期望行为」保留一份。
 * 单号：BUG-20261211-007。
 */
test('SC-01 Bug 连续两次更新说明只保留最后一版', async function testBugDescReplacedWholeBySuccessiveRenames() {
  const p = await f_mkProject();
  try {
    const a = await f_mkItem(p, 'bug', '复现条目', '占位描述');
    // 输入：第一次更新写入第一版说明，第二次更新写入第二版说明（各带新标题）
    const r1 = await f_atb(p, ['rename', a, '第一次更新', '--desc', f_DESC_V1]);
    const afterFirst = f_readme(p, a);
    assert.equal(f_count(afterFirst, '第一版现象'), 1, '基线：第一次更新后第一版说明应恰好出现一次');
    const r2 = await f_atb(p, ['rename', a, '第二次更新', '--desc', f_DESC_V2]);

    // 预期 0（基线）：第一次更新成功且第一版说明已写入 README 恰好一次
    assert.match(r1.stdout, /已编辑/, `第一次更新应回显已编辑：${r1.stdout}${r1.stderr}`);
    assert.match(r2.stdout, /已编辑/, `第二次更新应回显已编辑：${r2.stdout}${r2.stderr}`);

    const readme = f_readme(p, a);
    // 预期 1：第一版说明整体消失（整体替换的核心断言，当前实现会保留旧说明，这里是红灯）
    assert.equal(f_count(readme, '第一版现象'), 0, `第二版写入后第一版现象不应残留：\n${readme}`);
    assert.equal(f_count(readme, '第一版步骤'), 0, `第二版写入后第一版步骤不应残留：\n${readme}`);
    assert.equal(f_count(readme, '第一版预期'), 0, `第二版写入后第一版预期不应残留：\n${readme}`);
    assert.equal(f_count(readme, '第一版待确认'), 0, `第二版写入后第一版待确认不应残留：\n${readme}`);

    // 预期 2：第二版说明写入且各标记恰好一次（不做重复追加）
    assert.equal(f_count(readme, '第二版现象'), 1, `第二版现象应恰好出现一次：\n${readme}`);
    assert.equal(f_count(readme, '第二版预期'), 1, `第二版预期应恰好出现一次：\n${readme}`);

    // 预期 3：节结构不变量——现象节标题唯一，模板尾节保留一份
    assert.equal(f_count(readme, '## 现象'), 1, `「## 现象」节标题应恰好一行：\n${readme}`);
    assert.equal(f_count(readme, '## 期望行为'), 1, `模板尾节「## 期望行为」应保留一份：\n${readme}`);
  } finally {
    f_cleanup();
  }
});

/**
 * 场景：EXPECT-01 说明整体替换——需求条目同样适用（用户报告的入口是待接受需求；README 描述节为
 * 「## 描述」，模板尾节为「## 验收标准」）。
 * 输入：一条待接受需求（登记描述为无二级标题的占位句）；连续两次 rename --desc 分别写入含二级标题的
 * 第一版、第二版说明，各带新标题。
 * 预期：第二次更新后 README 描述节只保留第二版说明，第一版零残留；「## 描述」与「## 验收标准」
 * 各保留一份。
 * 单号：BUG-20261211-007。
 */
test('SC-02 需求连续两次更新说明只保留最后一版', async function testReqDescReplacedWholeBySuccessiveRenames() {
  const p = await f_mkProject();
  try {
    const a = await f_mkItem(p, 'req', '复现需求', '占位描述');
    // 输入：第一次更新写入第一版说明，第二次更新写入第二版说明（各带新标题）
    await f_atb(p, ['rename', a, '第一次更新', '--desc', f_DESC_V1]);
    await f_atb(p, ['rename', a, '第二次更新', '--desc', f_DESC_V2]);

    const readme = f_readme(p, a);
    // 预期 1：第一版说明整体消失（当前实现会保留旧说明，这里是红灯）
    assert.equal(f_count(readme, '第一版现象'), 0, `第二版写入后第一版现象不应残留：\n${readme}`);
    assert.equal(f_count(readme, '第一版预期'), 0, `第二版写入后第一版预期不应残留：\n${readme}`);

    // 预期 2：第二版说明写入且各标记恰好一次
    assert.equal(f_count(readme, '第二版现象'), 1, `第二版现象应恰好出现一次：\n${readme}`);
    assert.equal(f_count(readme, '第二版预期'), 1, `第二版预期应恰好出现一次：\n${readme}`);

    // 预期 3：节结构不变量——描述节标题唯一，验收标准节保留一份
    assert.equal(f_count(readme, '## 描述'), 1, `「## 描述」节标题应恰好一行：\n${readme}`);
    assert.equal(f_count(readme, '## 验收标准'), 1, `「## 验收标准」节应保留一份：\n${readme}`);
  } finally {
    f_cleanup();
  }
});

/**
 * 场景：EXPECT-01 说明整体替换的幂等面——重复提交同一份说明时不得再次写入（既有契约：标题与描述
 * 均无变化时拒绝保存；当前实现把说明内部首个二级标题当成节结束、把当前说明误读为空，导致同一份
 * 说明被当成新内容再叠一份）。
 * 输入：一条待接受 Bug；第一次 rename --desc 写入含二级标题的说明（带新标题）；第二次以完全相同的
 * 说明再次执行 rename --desc，标题省略（带 --desc 时标题可省略的既有口径）。
 * 预期：第二次命令非 0 退出且输出含「无变化」；README 与第一次更新后逐字节一致，不新增任何副本。
 * 单号：BUG-20261211-007。
 */
test('SC-03 重复提交同一份说明不再重复写入', async function testRepeatedSameDescRejectedWithoutRewrite() {
  const p = await f_mkProject();
  try {
    const a = await f_mkItem(p, 'bug', '幂等条目', '占位描述');
    // 基线：第一次更新成功，记录其后的 README 原文
    await f_atb(p, ['rename', a, '第一次更新', '--desc', f_DESC_V1]);
    const before = f_readme(p, a);
    assert.equal(f_count(before, '第一版现象'), 1, '基线：第一次更新后说明应恰好出现一次');

    // 输入：完全相同的说明再次提交（不带标题）
    const r2 = await f_atbRaw(p, ['rename', a, '--desc', f_DESC_V1]);

    // 预期 1：无变化应拒绝保存（当前实现照常写入并叠加副本，退出码为 0，这里是红灯）
    assert.notEqual(r2.status, 0, `重复提交同一份说明应被拒绝（退出码应为非 0）：${r2.stdout}${r2.stderr}`);

    // 预期 2：错误输出说明原因是无变化
    assert.match(`${r2.stdout}${r2.stderr}`, /无变化/, `拒绝输出应含「无变化」：${r2.stdout}${r2.stderr}`);

    // 预期 3：README 与第一次更新后逐字节一致（独立观测：条目文档本身）
    const after = f_readme(p, a);
    assert.equal(after, before, '重复提交同一份说明后 README 应保持原样，不得新增副本');
  } finally {
    f_cleanup();
  }
});

/**
 * 场景：EXPECT-02 单次调用后结构正确——当前说明已含二级标题（看板上分析流程写入 README 的标准
 * 形态）时，单次 rename --desc 的边界判断：说明内部的二级标题不得被当成描述一节的结束，旧说明的
 * 任何片段不得留在新说明之后。
 * 输入：一条待接受 Bug，其 README 现象一节预置为含二级标题的第一版说明（模拟分析流程已写入的
 * 现场，属初始条件播种）；随后单次 rename --desc 写入第二版说明并带新标题。
 * 预期：命令成功；第二版说明完整写入（含三级标题行）；各二级标题数量正确——「## 问题现象」「## 预期
 * 行为」各一次、「## 复现步骤」两次（第二版说明自带一次 + 模板尾节一次）；第一版零残留；
 * 「## 现象」「## 期望行为」各一次。
 * 单号：BUG-20261211-007。
 */
test('SC-04 已含二级标题的说明单次更新后各节唯一', async function testSingleRenameKeepsSectionsUnique() {
  const p = await f_mkProject();
  try {
    const a = await f_mkItem(p, 'bug', '结构条目');
    // 初始条件播种：现象一节预置为含二级标题的第一版说明（模板占位句只有一处，直接替换该句）
    const seedPath = f_readmePath(p, a);
    const seeded = fs.readFileSync(seedPath, 'utf8').replace('（待补充）', f_DESC_V1);
    fs.writeFileSync(seedPath, seeded);
    assert.equal(f_count(f_readme(p, a), '第一版现象'), 1, '基线：预置的第一版说明应恰好出现一次');

    // 输入：单次 rename --desc 写入第二版说明（带新标题）
    const r = await f_atb(p, ['rename', a, '第二次更新', '--desc', f_DESC_V2]);
    assert.match(r.stdout, /已编辑/, `单次更新应回显已编辑：${r.stdout}${r.stderr}`);

    const readme = f_readme(p, a);
    // 预期 1：边界判断正确——说明内部的二级标题不被当作节结束，各节标题数量正确
    // （当前实现把第一版首个内部二级标题当成节结束、把旧说明整体保留在后，这里是红灯）
    assert.equal(f_count(readme, '## 问题现象'), 1, `「## 问题现象」应恰好一次（说明内部标题不算节边界）：\n${readme}`);
    assert.equal(f_count(readme, '## 复现步骤'), 2, `「## 复现步骤」应恰两次（第二版说明自带一次 + 模板尾节一次）：\n${readme}`);
    assert.equal(f_count(readme, '## 预期行为'), 1, `「## 预期行为」应恰好一次：\n${readme}`);

    // 预期 2：第二版说明完整写入，三级标题内容保留
    assert.equal(f_count(readme, '第二版现象'), 1, `第二版现象应恰好出现一次：\n${readme}`);
    assert.equal(f_count(readme, '第二版待确认'), 1, `第二版说明内的三级标题内容应保留：\n${readme}`);

    // 预期 3：旧说明零残留（单次调用也不得把旧说明片段留在新说明之后）
    assert.equal(f_count(readme, '第一版现象'), 0, `旧说明现象不应残留：\n${readme}`);
    assert.equal(f_count(readme, '第一版预期'), 0, `旧说明预期不应残留：\n${readme}`);

    // 预期 4：节结构不变量——现象节标题唯一，模板尾节保留一份
    assert.equal(f_count(readme, '## 现象'), 1, `「## 现象」节标题应恰好一行：\n${readme}`);
    assert.equal(f_count(readme, '## 期望行为'), 1, `模板尾节「## 期望行为」应保留一份：\n${readme}`);
  } finally {
    f_cleanup();
  }
});
