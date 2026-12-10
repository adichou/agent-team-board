// REQ-20261201-012 去掉批次概念后，与批次无关的「登记条目 / 初始化看板」命令行入口照常可用——命令行黑盒用例。
// atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明，按 npm 目录安装后的 atb 命令），Git 走内存 Git，
// 项目数据只落 lite 内存卷。断言只看命令行输出与磁盘上的条目文档 / 状态文件 / 计数器 / Git 提交，
// 不读产品源码、不替换业务函数。
// 用例注释格式：用例上方「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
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
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-new-entry-')));
// 私有：真实仓库根（排除在卷外：atb 源码与依赖走真实盘）。
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
// 私有：litenvi-node 包根（同走真实盘）。
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
// 私有：看板目录与当日计数器文件。
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_CONFIG = `${f_BOARD}/runtime/config.json`;
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：当日本地日期戳，格式对齐单号的日期段（测试侧独立推导，不导入生产内部实现）。
function f_today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

// 私有：读一个 JSON 文件。
function f_readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// 私有：runtime/status 下全部状态文件名（不含 .json），即当前被登记成条目的单号。
function f_statusIds() {
  return fs.readdirSync(`${f_BOARD}/runtime/status`).map((name) => name.replace(/\.json$/, '')).sort();
}

// 私有：条目状态文件路径（状态始终落在看板的 runtime 目录，不进条目目录）。
const f_statusFile = (id) => `${f_BOARD}/runtime/status/${id}.json`;
// 私有：条目目录路径（需求在 requirements 下，Bug 在 bugs 下）。
const f_itemDir = (id) => `${f_BOARD}/data/${id.startsWith('BUG') ? 'bugs' : 'requirements'}/${id}`;
// 私有：条目目录里的文件名（排序后），用于核对生成了哪些文档。
const f_itemFiles = (id) => fs.readdirSync(f_itemDir(id)).sort();

// 私有：一个条目的只读快照——目录内全部文件内容加状态文件原文，用于核对之后的读取没有改动任何东西。
function f_snapshot(id) {
  const files = Object.fromEntries(f_itemFiles(id).map((name) => [name, fs.readFileSync(path.join(f_itemDir(id), name), 'utf8')]));
  files['runtime/status.json'] = fs.readFileSync(f_statusFile(id), 'utf8');
  return files;
}

// 私有：装配一个独立项目。initialized 为真时是「刚初始化好的空看板」：看板目录、当日计数器为 0、
// dev 上一笔基线提交（相当于新项目 atb init 之后、还没有登记任何条目的现场）；为假时只有一个空项目目录
//（没有看板，也不是 Git 仓库），留给 atb init 从零开始。
function f_world(t, { initialized = true } = {}) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  t_installOs();
  t_installGit();
  t.after(() => { mgr.command('git').t_onRun(null); child.t_unmock(); fs.t_unmock(); });
  fs.mkdirSync(f_ROOT, { recursive: true });
  const git = i_gitFace(f_ROOT);
  if (initialized) {
    for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) {
      fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
    }
    fs.writeFileSync(f_CONFIG, JSON.stringify({ version: 1, date: f_today(), counters: { requirement: 0, bug: 0 } }));
    fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
    git.i_run(['init', '-b', 'dev']);
    git.i_run(['add', '-A', '--', '.']);
    git.i_run(['commit', '-m', 'chore: 测试基线']);
  }
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), human: i_createHumanTerminal({ projectRoot: f_ROOT }), git };
}

/**
 * 场景：SC-16 在刚初始化好的空看板里，用真实命令 atb new req "<标题>" --desc "<描述>" 登记第一条需求，随后 atb list 读两次。
 * 输入：【文件】空看板（当日计数器为 0）、dev 上一笔基线提交；【命令】atb new req "登记一条新需求" --desc "这是通过命令行登记的需求描述。"，再执行两次 atb list --json。
 * 预期：命令退出码 0、输出「已创建 REQ-<今天>-001」；状态为待接受（submitted）；条目目录生成 README / design / test-cases，
 *       描述写进 README 的「描述」节；需求计数加 1、Bug 计数不变；新增恰好一笔只含该条目目录的创建提交；
 *       Bug 目录仍为空；两次读取结果一致，且读取不改动条目文档、状态文件和计数器。
 * 单号：REQ-20261201-012（SPEC-05-2）。
 */
test('SC-16 全新看板 atb new req 成功创建首条需求且落盘为待接受', async function test_SC_16_全新看板_new_req_成功创建首条需求(t) {
  const { agent, git } = f_world(t);
  const stamp = f_today();
  const title = '登记一条新需求';
  const desc = '这是通过命令行登记的需求描述。';
  const id = `REQ-${stamp}-001`;
  // 基线：空看板，没有任何条目，两类计数都是 0
  assert.deepEqual(f_statusIds(), [], '基线：全新看板不应有任何条目');
  assert.deepEqual(fs.readdirSync(`${f_BOARD}/data/requirements`), [], '基线：需求目录应为空');
  assert.deepEqual([f_readJson(f_CONFIG).date, f_readJson(f_CONFIG).counters], [stamp, { requirement: 0, bug: 0 }], '基线：当日两类计数应为 0');
  const commitsBefore = git.i_log();
  // 输入：真实命令登记第一条需求
  const created = await agent.run(['new', 'req', title, '--desc', desc]);
  // 预期 1：命令成功，输出带「REQ-日期-序号」形式的编号
  assert.equal(created.code, 0, `atb new req 应成功（退出码应为 0）：${created.err || created.out}`);
  assert.ok(!created.err.includes('✗'), `atb new req 成功时不应有错误提示（实际 stderr：${created.err}）`);
  assert.match(created.out, /REQ-\d{8}-\d{3}/, `输出应含 REQ-YYYYMMDD-NNN 形式的编号（实际输出：${created.out}）`);
  assert.ok(created.out.includes(`已创建 ${id}：${title}`), `空看板的第一条需求应是 ${id}，输出应写明已创建（实际输出：${created.out}）`);
  assert.ok(created.out.includes('状态 submitted'), `输出应写明条目状态为待接受（实际输出：${created.out}）`);
  // 预期 2：状态真实落盘为待接受
  const st = f_readJson(f_statusFile(id));
  assert.equal(st.id, id, '状态文件的编号应与输出一致');
  assert.equal(st.type, 'requirement', '状态文件的类型应为需求');
  assert.equal(st.title, title, '状态文件的标题应与命令传入的一致');
  assert.equal(st.status, 'submitted', '新建需求的初始状态应为待接受（submitted）');
  assert.equal(st.parent, null, '新建需求不应归属其他条目');
  assert.equal(st.owner, null, '新建需求尚未被任何人认领');
  assert.deepEqual(st.history.map((h) => [h.from, h.to]), [[null, 'submitted']], '状态历史应只有一条「创建为待接受」');
  // 预期 3：条目目录生成登记文档，描述写进 README
  assert.deepEqual(f_itemFiles(id), ['README.md', 'design.md', 'test-cases.md'], '新建需求应生成 README、设计与用例三份文档');
  const readme = fs.readFileSync(path.join(f_itemDir(id), 'README.md'), 'utf8');
  assert.ok(readme.startsWith(`# ${id} ${title}\n`), `README 首行应是「# ${id} ${title}」（实际首行：${readme.split('\n')[0]}）`);
  assert.ok(readme.includes(`## 描述\n\n${desc}\n`), 'README 的「描述」节应写入命令传入的描述');
  for (const [name, head] of [['design.md', `# 设计 — ${id} ${title}`], ['test-cases.md', `# 测试用例 — ${id} ${title}`]]) {
    assert.ok(fs.readFileSync(path.join(f_itemDir(id), name), 'utf8').startsWith(head), `${name} 首行应带单号与标题`);
  }
  // 预期 4：当日计数器只有需求加 1
  assert.deepEqual(f_readJson(f_CONFIG), { version: 1, date: stamp, counters: { requirement: 1, bug: 0 } }, '创建后需求计数应为 1、Bug 计数应仍为 0');
  // 预期 5：创建留痕——恰好新增一笔提交，只包含这条需求的目录
  const commitsAfter = git.i_log();
  assert.equal(commitsAfter.length, commitsBefore.length + 1, '创建条目应恰好新增一笔留痕提交');
  assert.ok(commitsAfter.at(-1).subject.includes(id), `留痕提交的主题应含单号 ${id}（实际主题：${commitsAfter.at(-1).subject}）`);
  assert.deepEqual(commitsAfter.at(-1).paths.slice().sort(), ['README.md', 'design.md', 'test-cases.md'].map((name) => `agent-team-board/data/requirements/${id}/${name}`), '留痕提交应只包含这条需求的目录');
  // 预期 6：不应发生的变化——没有生成 Bug，登记的条目只有这一条
  assert.deepEqual(fs.readdirSync(`${f_BOARD}/data/bugs`), [], '登记需求不应在 bugs 目录生成任何东西');
  assert.deepEqual(f_statusIds(), [id], '被登记成条目的应只有这一条需求');
  // 预期 7：读两次——结果一致，且读取没有改动条目文档、状态文件和计数器
  const beforeReads = f_snapshot(id);
  const counterBeforeReads = fs.readFileSync(f_CONFIG, 'utf8');
  const firstRead = await agent.json(['list']);
  const secondRead = await agent.json(['list']);
  assert.deepEqual(secondRead, firstRead, '两次 atb list 的结果应一致');
  assert.equal(firstRead.count, 1, 'atb list 应只列出这一条需求');
  assert.deepEqual([firstRead.items[0].id, firstRead.items[0].title, firstRead.items[0].status], [id, title, 'submitted'], 'atb list 应按落盘内容列出编号、标题与状态');
  assert.deepEqual(f_snapshot(id), beforeReads, '读取不应改动条目文档与状态文件');
  assert.equal(fs.readFileSync(f_CONFIG, 'utf8'), counterBeforeReads, '读取不应改动计数器');
});

/**
 * 场景：SC-17 在刚初始化好的空看板里，用真实命令 atb new bug "<标题>" --desc "<描述>" 登记第一条缺陷，随后 atb list 读两次。
 * 输入：【文件】空看板（当日计数器为 0）、dev 上一笔基线提交；【命令】atb new bug "登记一个新缺陷" --desc "打开列表后发生故障。"，再执行两次 atb list --json。
 * 预期：命令退出码 0、输出「已创建 BUG-<今天>-001」；状态为待接受（submitted）；条目目录生成 README / design，
 *       描述写进 README 的「现象」节；Bug 计数加 1、需求计数不变；新增恰好一笔只含该条目目录的创建提交；
 *       需求目录仍为空；两次读取结果一致，且读取不改动条目文档、状态文件和计数器。
 * 单号：REQ-20261201-012（SPEC-05-2）。
 */
test('SC-17 全新看板 atb new bug 成功创建首条缺陷且落盘为待接受', async function test_SC_17_全新看板_new_bug_成功创建首条缺陷(t) {
  const { agent, git } = f_world(t);
  const stamp = f_today();
  const title = '登记一个新缺陷';
  const desc = '打开列表后发生故障。';
  const id = `BUG-${stamp}-001`;
  // 基线：空看板，没有任何条目，两类计数都是 0
  assert.deepEqual(f_statusIds(), [], '基线：全新看板不应有任何条目');
  assert.deepEqual(fs.readdirSync(`${f_BOARD}/data/bugs`), [], '基线：Bug 目录应为空');
  assert.deepEqual([f_readJson(f_CONFIG).date, f_readJson(f_CONFIG).counters], [stamp, { requirement: 0, bug: 0 }], '基线：当日两类计数应为 0');
  const commitsBefore = git.i_log();
  // 输入：真实命令登记第一条缺陷
  const created = await agent.run(['new', 'bug', title, '--desc', desc]);
  // 预期 1：命令成功，输出带「BUG-日期-序号」形式的编号
  assert.equal(created.code, 0, `atb new bug 应成功（退出码应为 0）：${created.err || created.out}`);
  assert.ok(!created.err.includes('✗'), `atb new bug 成功时不应有错误提示（实际 stderr：${created.err}）`);
  assert.match(created.out, /BUG-\d{8}-\d{3}/, `输出应含 BUG-YYYYMMDD-NNN 形式的编号（实际输出：${created.out}）`);
  assert.ok(created.out.includes(`已创建 ${id}：${title}`), `空看板的第一条缺陷应是 ${id}，输出应写明已创建（实际输出：${created.out}）`);
  assert.ok(created.out.includes('状态 submitted'), `输出应写明条目状态为待接受（实际输出：${created.out}）`);
  // 预期 2：状态真实落盘为待接受
  const st = f_readJson(f_statusFile(id));
  assert.equal(st.id, id, '状态文件的编号应与输出一致');
  assert.equal(st.type, 'bug', '状态文件的类型应为 Bug');
  assert.equal(st.title, title, '状态文件的标题应与命令传入的一致');
  assert.equal(st.status, 'submitted', '新建缺陷的初始状态应为待接受（submitted）');
  assert.equal(st.parent, null, '新建的 Bug 一律独立，不归属其他条目');
  assert.equal(st.owner, null, '新建缺陷尚未被任何人认领');
  assert.deepEqual(st.history.map((h) => [h.from, h.to]), [[null, 'submitted']], '状态历史应只有一条「创建为待接受」');
  // 预期 3：条目目录生成登记文档，描述写进 README 的「现象」节
  assert.deepEqual(f_itemFiles(id), ['README.md', 'design.md'], '新建 Bug 应生成 README 与设计两份文档');
  const readme = fs.readFileSync(path.join(f_itemDir(id), 'README.md'), 'utf8');
  assert.ok(readme.startsWith(`# ${id} ${title}\n`), `README 首行应是「# ${id} ${title}」（实际首行：${readme.split('\n')[0]}）`);
  assert.ok(readme.includes(`## 现象\n\n${desc}\n`), 'README 的「现象」节应写入命令传入的描述');
  assert.ok(fs.readFileSync(path.join(f_itemDir(id), 'design.md'), 'utf8').startsWith(`# 设计 — ${id} ${title}`), 'design.md 首行应带单号与标题');
  // 预期 4：当日计数器只有 Bug 加 1
  assert.deepEqual(f_readJson(f_CONFIG), { version: 1, date: stamp, counters: { requirement: 0, bug: 1 } }, '创建后 Bug 计数应为 1、需求计数应仍为 0');
  // 预期 5：创建留痕——恰好新增一笔提交，只包含这条缺陷的目录
  const commitsAfter = git.i_log();
  assert.equal(commitsAfter.length, commitsBefore.length + 1, '创建条目应恰好新增一笔留痕提交');
  assert.ok(commitsAfter.at(-1).subject.includes(id), `留痕提交的主题应含单号 ${id}（实际主题：${commitsAfter.at(-1).subject}）`);
  assert.deepEqual(commitsAfter.at(-1).paths.slice().sort(), ['README.md', 'design.md'].map((name) => `agent-team-board/data/bugs/${id}/${name}`), '留痕提交应只包含这条缺陷的目录');
  // 预期 6：不应发生的变化——没有生成需求，登记的条目只有这一条
  assert.deepEqual(fs.readdirSync(`${f_BOARD}/data/requirements`), [], '登记 Bug 不应在 requirements 目录生成任何东西');
  assert.deepEqual(f_statusIds(), [id], '被登记成条目的应只有这一条缺陷');
  // 预期 7：读两次——结果一致，且读取没有改动条目文档、状态文件和计数器
  const beforeReads = f_snapshot(id);
  const counterBeforeReads = fs.readFileSync(f_CONFIG, 'utf8');
  const firstRead = await agent.json(['list']);
  const secondRead = await agent.json(['list']);
  assert.deepEqual(secondRead, firstRead, '两次 atb list 的结果应一致');
  assert.equal(firstRead.count, 1, 'atb list 应只列出这一条缺陷');
  assert.deepEqual([firstRead.items[0].id, firstRead.items[0].title, firstRead.items[0].status], [id, title, 'submitted'], 'atb list 应按落盘内容列出编号、标题与状态');
  assert.deepEqual(f_snapshot(id), beforeReads, '读取不应改动条目文档与状态文件');
  assert.equal(fs.readFileSync(f_CONFIG, 'utf8'), counterBeforeReads, '读取不应改动计数器');
});

/**
 * 场景：SC-18 全新项目执行 atb init：看板初始化成功、产物完整，之后能直接登记第一条需求；重复初始化被拒绝且不动已有数据。
 * 输入：【文件】一个空的项目目录（没有看板，也不是 Git 仓库）；【命令】人工终端 atb init → atb new req "初始化后的第一条需求" --desc "…"
 *       → 人工终端再次 atb init。
 * 预期：init 退出码 0、输出「已初始化看板数据目录」；生成看板目录、运行说明、计数器（当日日期、两类计数为 0）、
 *       Git 忽略规则，当前分支为 dev，看板里没有条目；随后 new req 成功拿到 REQ-<今天>-001；
 *       再次 init 退出码非 0、提示「已初始化」，已有条目与计数器保持不变。
 * 单号：REQ-20261201-012（SPEC-05-2）。
 */
test('SC-18 全新项目 atb init 成功且初始化产物完整可用', async function test_SC_18_全新项目_init_成功且初始化产物完整可用(t) {
  const { agent, human, git } = f_world(t, { initialized: false });
  const stamp = f_today();
  const firstId = `REQ-${stamp}-001`;
  // 基线：全新项目只有一个空目录
  assert.deepEqual(fs.readdirSync(f_ROOT), [], '基线：全新项目目录应为空');
  assert.equal(fs.existsSync(f_BOARD), false, '基线：项目里还不应该有看板目录');
  // 输入：人工终端在新项目里初始化看板
  const inited = await human.run(['init']);
  // 预期 1：初始化成功
  assert.equal(inited.code, 0, `atb init 应成功（退出码应为 0）：${inited.err || inited.out}`);
  assert.ok(inited.out.includes('已初始化看板数据目录'), `输出应说明看板已初始化（实际输出：${inited.out}）`);
  // 预期 2：看板目录与运行说明生成，看板里没有条目
  for (const rel of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) {
    assert.equal(fs.statSync(`${f_BOARD}/${rel}`).isDirectory(), true, `初始化应生成目录 ${rel}`);
  }
  assert.deepEqual(f_statusIds(), [], '刚初始化的看板不应有任何条目');
  assert.deepEqual(fs.readdirSync(`${f_BOARD}/data/requirements`), [], '刚初始化的看板需求目录应为空');
  assert.ok(fs.readFileSync(`${f_BOARD}/runtime/README.md`, 'utf8').includes('运行应用数据'), '初始化应写一份说明 runtime 目录用途的 README');
  // 预期 3：计数器文件记录当日日期，两类计数为 0
  assert.deepEqual(f_readJson(f_CONFIG), { version: 1, date: stamp, counters: { requirement: 0, bug: 0 } }, '初始化应写入当日计数器，两类计数为 0');
  // 预期 4：Git 工作流与忽略规则
  assert.ok(fs.readFileSync(`${f_ROOT}/.gitignore`, 'utf8').split('\n').includes('agent-team-board/runtime/'), '初始化应让 Git 忽略 runtime 目录');
  assert.equal(git.i_run(['branch', '--show-current']).stdout.trim(), 'dev', '初始化后当前分支应为 dev');
  // 预期 5：初始化后的看板可以直接登记第一条需求（init 输出里提示的下一步）
  const created = await agent.run(['new', 'req', '初始化后的第一条需求', '--desc', '全新项目初始化后登记的第一条需求。']);
  assert.equal(created.code, 0, `初始化后 atb new req 应成功（退出码应为 0）：${created.err || created.out}`);
  assert.ok(created.out.includes(`已创建 ${firstId}`), `初始化后的第一条需求应是 ${firstId}（实际输出：${created.out}）`);
  assert.equal(f_readJson(f_statusFile(firstId)).status, 'submitted', '初始化后登记的需求应落盘为待接受');
  assert.ok(fs.readFileSync(path.join(f_itemDir(firstId), 'README.md'), 'utf8').startsWith(`# ${firstId} 初始化后的第一条需求\n`), '初始化后登记的需求应生成自己的 README');
  // 预期 6：重复初始化被拒绝，已有条目与计数器保持不变
  const again = await human.run(['init']);
  assert.notEqual(again.code, 0, `已有看板时再次 atb init 应被拒绝（实际输出：${again.out}）`);
  assert.ok(`${again.out}${again.err}`.includes('已初始化'), `再次初始化应提示已初始化（实际输出：${again.out}${again.err}）`);
  assert.deepEqual(f_statusIds(), [firstId], '被拒绝的重复初始化不应改动已有条目');
  assert.deepEqual(f_readJson(f_CONFIG).counters, { requirement: 1, bug: 0 }, '被拒绝的重复初始化不应重置计数器');
});
