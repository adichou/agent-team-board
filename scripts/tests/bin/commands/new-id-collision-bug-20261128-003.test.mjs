// BUG-20261128-003 新建条目时单号不复用已有条目的命令行黑盒用例。
// 背景：单号只由 runtime/config.json 里的当日计数器决定；计数器丢失或被重置后，新条目会拿到与已有条目
// 相同的单号，并把已有条目的文档整份覆盖。atb 经 lite 虚拟子进程执行真实入口，项目数据只落内存卷。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：内存卷里的项目根（真盘临时目录只借一个路径，数据全部落卷，结束时清理）。
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-new-id-collision-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_CONFIG = `${f_BOARD}/runtime/config.json`;
const f_MARK = '【保留标记】这段内容是已有条目自己写的，不能被新建条目覆盖。';
// 私有：当日本地日期戳，格式对齐单号的日期段（测试侧独立推导，不导入生产内部实现）。
function f_today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}
// 私有：条目编号对应的类型目录名。
const f_typeDir = (id) => (id.startsWith('BUG') ? 'bugs' : 'requirements');
// 私有：读一个条目目录下全部文件的内容快照（相对路径 → 文本），只读，用于核对没有被改动。
function f_snapshot(id) {
  const dir = `${f_BOARD}/data/${f_typeDir(id)}/${id}`;
  const out = {};
  const walk = (rel) => {
    for (const entry of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const name = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(name);
      else out[name] = fs.readFileSync(path.join(dir, name), 'utf8');
    }
  };
  walk('');
  return out;
}
// 私有：装配一个独立项目：内存卷里的空看板、当日计数器为 0，以及 dev 上的一笔基线提交。
function f_world(t) {
  fs.t_mock({ exclude: [f_REPOSITORY, path.dirname(fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs'))))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  t.after(() => { mgr.command('git').t_onRun(null); child.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(f_CONFIG, JSON.stringify({ version: 1, date: f_today(), counters: { requirement: 0, bug: 0 } }));
  const git = i_gitFace(f_ROOT);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git };
}

/**
 * 场景：SC-01 当日计数器被重置后新建 Bug，新条目顺延到下一个未占用单号，已有条目原样保留。
 * 输入：【命令】先建「甲：第一个条目」并在它的 design.md 末尾追加保留标记；【文件】删除 runtime/config.json（模拟计数器丢失）；【命令】再建「乙：第二个条目」和「丙：第三个条目」。
 * 预期：甲拿到 <今天>-001；乙拿到 <今天>-002、丙拿到 <今天>-003；甲的文档与状态文件内容逐字不变，atb list 里三条都在。
 * 单号：BUG-20261128-003。
 */
test('SC-01 计数器重置后新建条目顺延单号且不覆盖已有条目', async function testCounterResetSkipsExistingId(t) {
  const { agent } = f_world(t);
  const stamp = f_today();
  // 基线：计数器正常时第一条是 001
  const first = await agent.run(['new', 'bug', '甲：第一个条目']);
  assert.equal(first.code, 0, `基线：新建甲应成功：${first.err || first.out}`);
  const firstId = `BUG-${stamp}-001`;
  assert.ok(first.out.includes(firstId), `基线：甲的单号应是 ${firstId}（实际输出：${first.out}）`);
  const designFile = `${f_BOARD}/data/bugs/${firstId}/design.md`;
  fs.appendFileSync(designFile, `${f_MARK}\n`);
  const before = f_snapshot(firstId);
  assert.ok(before['design.md'].includes(f_MARK), '基线：保留标记应已写入甲的 design.md');
  fs.rmSync(f_CONFIG);
  // 输入：计数器丢失后新建乙、丙
  const second = await agent.run(['new', 'bug', '乙：第二个条目']);
  const third = await agent.run(['new', 'bug', '丙：第三个条目']);
  // 预期 1：两条命令都成功，乙、丙分别拿到 002、003（跳过已被甲占用的 001）
  assert.equal(second.code, 0, `新建乙应成功：${second.err || second.out}`);
  assert.equal(third.code, 0, `新建丙应成功：${third.err || third.out}`);
  assert.ok(second.out.includes(`BUG-${stamp}-002`), `乙应拿到 ${stamp}-002（实际输出：${second.out}）`);
  assert.ok(third.out.includes(`BUG-${stamp}-003`), `丙应拿到 ${stamp}-003（实际输出：${third.out}）`);
  // 预期 2：甲目录下全部文件逐字不变（含保留标记），状态文件标题仍是甲
  assert.deepEqual(f_snapshot(firstId), before, '甲的文档与文件内容应逐字保留');
  assert.equal(JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/status/${firstId}.json`, 'utf8')).title, '甲：第一个条目', '甲的状态文件不应被替换');
  // 预期 3：乙、丙各自有独立目录和状态文件
  for (const [id, title] of [[`BUG-${stamp}-002`, '乙：第二个条目'], [`BUG-${stamp}-003`, '丙：第三个条目']]) {
    assert.equal(JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/status/${id}.json`, 'utf8')).title, title, `${id} 的状态文件标题应正确`);
    assert.ok(fs.existsSync(`${f_BOARD}/data/bugs/${id}/README.md`), `${id} 应有自己的 README`);
  }
  // 预期 4：列表里三条都在
  const listed = await agent.json(['list']);
  assert.deepEqual(listed.items.map((it) => it.title).sort(), ['丙：第三个条目', '乙：第二个条目', '甲：第一个条目'].sort(), 'atb list 应列出全部三条');
  assert.equal(listed.count, 3, 'atb list 的 count 应为 3');
});

/**
 * 场景：SC-02 需求类型同样适用：计数器被重置后新建需求顺延单号，不覆盖已有需求。
 * 输入：【命令】先建「需求甲」；【文件】把计数器改回 requirement=0；【命令】再建「需求乙」。
 * 预期：需求乙拿到 REQ-<今天>-002；需求甲的目录文件逐字不变。
 * 单号：BUG-20261128-003。
 */
test('SC-02 需求计数器重置后新建需求顺延单号', async function testReqCounterResetSkipsExistingId(t) {
  const { agent } = f_world(t);
  const stamp = f_today();
  const first = await agent.run(['new', 'req', '需求甲']);
  assert.equal(first.code, 0, `基线：新建需求甲应成功：${first.err || first.out}`);
  const firstId = `REQ-${stamp}-001`;
  const before = f_snapshot(firstId);
  const cfgFile = `${f_BOARD}/runtime/config.json`;
  fs.writeFileSync(cfgFile, JSON.stringify({ version: 1, date: stamp, counters: { requirement: 0, bug: 5 } }));
  const second = await agent.run(['new', 'req', '需求乙']);
  assert.equal(second.code, 0, `新建需求乙应成功：${second.err || second.out}`);
  assert.ok(second.out.includes(`REQ-${stamp}-002`), `需求乙应拿到 REQ-${stamp}-002（实际输出：${second.out}）`);
  assert.deepEqual(f_snapshot(firstId), before, '需求甲的文档应逐字保留');
  const after = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  assert.equal(after.counters.requirement, 2, '计数器应记到 2');
  assert.equal(after.counters.bug, 5, '另一类型的计数不应被改动');
});

/**
 * 场景：SC-04 与下一号同名的目录被人预先放好（里面只有一份手工文件、没有状态文件）时新建 Bug。
 * 输入：【文件】在 data/bugs/BUG-<今天>-001 下预放「手工留下的文件.txt」，当日计数器为 0；【命令】atb new bug "丁：跳过预放目录"。
 * 预期：命令成功，丁拿到 BUG-<今天>-002；预放目录里仍只有那份手工文件且内容逐字不变；atb list 里只有丁一条；计数器记到 2。
 * 单号：BUG-20261128-003。
 */
test('SC-04 下一号目录已被预放时新建条目跳过它且预放内容不变', async function testPreplacedDirectoryIsSkipped(t) {
  const { agent } = f_world(t);
  const stamp = f_today();
  // 输入：预放与下一号同名的目录和一份手工文件
  const preId = `BUG-${stamp}-001`;
  const preDir = `${f_BOARD}/data/bugs/${preId}`;
  const preName = '手工留下的文件.txt';
  const preContent = '【预放内容】这份文件不属于任何条目，不能被新建条目改动。\n';
  fs.mkdirSync(preDir, { recursive: true });
  fs.writeFileSync(`${preDir}/${preName}`, preContent);
  assert.deepEqual(fs.readdirSync(preDir), [preName], '基线：预放目录里应只有手工文件');
  const created = await agent.run(['new', 'bug', '丁：跳过预放目录']);
  // 预期 1：命令成功，丁拿到 002（跳过预放的 001），不报错
  assert.equal(created.code, 0, `新建丁应成功：${created.err || created.out}`);
  assert.ok(!created.err.includes('✗'), `跳过预放目录不应报错（实际 stderr：${created.err}）`);
  assert.ok(created.out.includes(`BUG-${stamp}-002`), `丁应拿到 ${stamp}-002（实际输出：${created.out}）`);
  // 预期 2：预放目录里仍只有那份手工文件，内容逐字不变，也没有被登记成条目
  assert.deepEqual(fs.readdirSync(preDir), [preName], '预放目录里不应多出条目文档');
  assert.equal(fs.readFileSync(`${preDir}/${preName}`, 'utf8'), preContent, '预放的手工文件内容应逐字保留');
  assert.equal(fs.existsSync(`${f_BOARD}/runtime/status/${preId}.json`), false, '预放目录不应被登记成条目');
  // 预期 3：被登记成条目的只有丁，计数器记到 2
  const createdId = `BUG-${stamp}-002`;
  assert.equal(JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/status/${createdId}.json`, 'utf8')).title, '丁：跳过预放目录', `${createdId} 的状态文件标题应正确`);
  assert.deepEqual(fs.readdirSync(`${f_BOARD}/runtime/status`).map((name) => name.replace(/\.json$/, '')).sort(), [createdId], '状态文件应只有丁一条');
  const listed = await agent.json(['list']);
  assert.deepEqual(listed.items.map((it) => [it.id, it.title]), [[createdId, '丁：跳过预放目录']], 'atb list 应只有丁一条');
  assert.equal(listed.count, 1, 'atb list 的 count 应为 1');
  assert.equal(JSON.parse(fs.readFileSync(f_CONFIG, 'utf8')).counters.bug, 2, '计数器应记到 2，之后再新建接着往后排');
});

/**
 * 场景：SC-06 计数器文件 runtime/config.json 内容损坏（不是合法 JSON）时新建 Bug。
 * 输入：【命令】先建「甲：第一个条目」；【文件】把 config.json 改写成一段非法 JSON；【命令】再建「戊：计数器损坏后的新条目」。
 * 预期：命令成功且没有错误提示；戊拿到 BUG-<今天>-002（按计数为 0 顺延）；甲的文档逐字不变；计数器被重写为合法 JSON 且记到 2。
 * 单号：BUG-20261128-003。
 */
test('SC-06 计数器文件内容损坏时新建条目按计数为 0 顺延且不报错', async function testCorruptCounterStillSkipsExistingId(t) {
  const { agent } = f_world(t);
  const stamp = f_today();
  const first = await agent.run(['new', 'bug', '甲：第一个条目']);
  assert.equal(first.code, 0, `基线：新建甲应成功：${first.err || first.out}`);
  const firstId = `BUG-${stamp}-001`;
  const designFile = `${f_BOARD}/data/bugs/${firstId}/design.md`;
  fs.appendFileSync(designFile, `${f_MARK}\n`);
  const before = f_snapshot(firstId);
  assert.ok(before['design.md'].includes(f_MARK), '基线：保留标记应已写入甲的 design.md');
  // 输入：把计数器文件改写成非法 JSON
  fs.writeFileSync(f_CONFIG, '{ 这不是合法的 JSON');
  const second = await agent.run(['new', 'bug', '戊：计数器损坏后的新条目']);
  // 预期 1：命令成功、没有错误提示，戊拿到 002
  assert.equal(second.code, 0, `计数器损坏时新建戊应成功：${second.err || second.out}`);
  assert.ok(!second.err.includes('✗'), `计数器损坏不需要额外报错（实际 stderr：${second.err}）`);
  assert.ok(second.out.includes(`BUG-${stamp}-002`), `戊应拿到 ${stamp}-002（实际输出：${second.out}）`);
  // 预期 2：甲的文档逐字不变
  assert.deepEqual(f_snapshot(firstId), before, '甲的文档与文件内容应逐字保留');
  // 预期 3：计数器被重写为合法 JSON 且记到 2
  const cfg = JSON.parse(fs.readFileSync(f_CONFIG, 'utf8'));
  assert.equal(cfg.counters.bug, 2, '计数器应恢复为合法文件并记到 2');
});
