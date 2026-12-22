// REQ-20261216-001 守卫用例：根目录产品文档（README/GUIDE/FEATURES/CHANGELOG/AGENTS/DESIGN/LICENSE
// 及语言变体 <KEY>_<lang>.md，SPEC-18 清单）加入无锁修改豁免，且独立工作区内获得合规提交通道。
// 守卫由虚拟 node 子进程按 hooks/hooks.json 声明调起（stdin 喂宿主协议输入，退出码 2 即拦截、
// 0 即放行）；工作区由真实 CLI 的 claim 创建；放行后的命令由用例真实执行并核对提交结果。
// 世界说明：整个世界放在真盘临时目录（列入文件门面排除清单，套件结束整目录清理），守卫以自身
// 所在位置解析插件根（= 世界里的项目根），Git 走内存 Git（含 worktree）。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installNode } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_dependencyExcludeRoots, i_dependencyRoot } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
// 真盘临时世界（文件门面 mock 之前创建，父目录先取真实路径，避免 macOS 临时目录的 /var 软链）；
// 项目根既是看板目录也是插件根。
const f_WORLD = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'atb-root-doc-guard-'));
const f_PROJECT = path.join(f_WORLD, 'board');
const f_ID = 'REQ-20261008-001';
const f_ID_OTHER = 'REQ-20261008-002';
const f_SOURCE = 'scripts/web/app.js';
const f_ORIGINAL = '// original\n';
// 根目录文档基线（进 dev 基线提交，工作区检出后可直接改动并按 pathspec 提交；
// REQ-20261220-007 起许可证文件为无扩展名的 LICENSE）
const f_ROOT_DOCS = {
  'DESIGN.md': '# DESIGN\n\n基线设计说明。\n',
  'GUIDE.md': '# GUIDE\n\n基线使用说明。\n',
  'LICENSE': 'MIT License\n\n基线许可说明。\n',
  'README.md': '# README\n\n基线自述。\n',
  'NOTES.md': '# NOTES\n\n清单外的随手记录。\n',
};
after(() => { fs.t_unmock(); fs.rmSync(f_WORLD, { recursive: true, force: true }); });

// 私有：认领锁目录与单个条目的认领锁文件（运行数据始终在看板目录）。
const f_locksDir = path.join(f_PROJECT, 'agent-team-board', 'runtime', '.locks');
const f_lockFile = (id) => path.join(f_locksDir, `${id}.lock`);

// 私有：把守卫副本相对导入的仓库文件也复制进世界（守卫新增依赖时用例不用跟改）。
function f_copyRelativeImports(rel, pluginRoot = f_PROJECT) {
  const source = path.join(f_REPOSITORY, rel);
  for (const match of fs.readFileSync(source, 'utf8').matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
    const target = path.relative(f_REPOSITORY, path.resolve(path.dirname(source), match[1]));
    const destination = path.join(pluginRoot, target);
    if (!fs.existsSync(destination)) {
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.copyFileSync(path.join(f_REPOSITORY, target), destination);
      f_copyRelativeImports(target, pluginRoot);
    }
  }
}

// 私有：模拟宿主按 hooks.json 的声明调起世界里的守卫副本——按工具名匹配 matcher，取其 handler
// 的模式参数，stdin 喂宿主协议输入。返回 { blocked, code, reason }。
async function f_guard(toolName, toolInput, cwd, pluginRoot = f_PROJECT) {
  const hooks = JSON.parse(fs.readFileSync(new URL('../../../../hooks/hooks.json', import.meta.url), 'utf8')).hooks.PreToolUse;
  const entry = hooks.find((candidate) => new RegExp(`^(?:${candidate.matcher})$`).test(toolName));
  const mode = entry.hooks[0].args[1];
  const guardProcess = child.spawn('node', [path.join(pluginRoot, 'scripts/state-guard.mjs'), mode], {
    cwd,
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: toolName, cwd, tool_input: toolInput }),
  });
  let reason = '';
  guardProcess.stderr.on('data', (chunk) => { reason += chunk; });
  const closed = await child.waitForClose(guardProcess);
  return { blocked: closed.code === 2, code: closed.code, reason: reason.trim() };
}

// 私有：清空锁目录里的全部锁（认领锁与实施占用），模拟认领已释放。
function f_clearLocks() {
  for (const name of fs.readdirSync(f_locksDir)) fs.rmSync(path.join(f_locksDir, name), { force: true });
}

// 私有：逐例重建世界——世界在真盘、跨例保留，先清掉上一例留下的全部内容再重新装配。
function f_world(t) {
  child.t_mock();
  fs.t_unmock();
  // 排除清单补存放根依赖链接（i_dependencyExcludeRoots，BUG-20261222-007）：模拟安装的依赖检查沿
  // 源码根逐级向上找依赖，工作区布局的依赖链接不在清单内会被内存卷遮住，已装依赖被误判缺失。
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT, f_WORLD, ...i_dependencyExcludeRoots()] });
  t_installNode();
  t_installGit();
  t_installOs();
  child.t_reset();
  t.after(() => { child.t_unmock(); fs.t_unmock(); });
  for (const name of fs.readdirSync(f_WORLD)) fs.rmSync(path.join(f_WORLD, name), { recursive: true, force: true });
  for (const dir of ['agent-team-board/data/requirements', 'agent-team-board/data/bugs', 'agent-team-board/runtime/status', 'agent-team-board/runtime/.locks', 'scripts/web']) {
    fs.mkdirSync(path.join(f_PROJECT, dir), { recursive: true });
  }
  fs.copyFileSync(path.join(f_REPOSITORY, 'scripts/state-guard.mjs'), path.join(f_PROJECT, 'scripts/state-guard.mjs'));
  f_copyRelativeImports('scripts/state-guard.mjs');
  // 守卫副本的裸说明符（litenvi-node）向上解析到世界根下的 node_modules 链接（依赖实际所在的那份，
  // i_dependencyRoot——写死仓库根在工作区布局悬空，BUG-20261222-007）。
  // 链接放在项目之外，避免内存 Git 扫描工作树时遍历整棵依赖树。
  fs.symlinkSync(i_dependencyRoot(), path.join(f_WORLD, 'node_modules'), 'dir');
  fs.writeFileSync(path.join(f_PROJECT, f_SOURCE), f_ORIGINAL);
  for (const [name, text] of Object.entries(f_ROOT_DOCS)) {
    fs.writeFileSync(path.join(f_PROJECT, name), text);
  }
  fs.writeFileSync(path.join(f_PROJECT, '.gitignore'), 'agent-team-board/runtime/\nnode_modules/\n');
  for (const id of [f_ID, f_ID_OTHER]) {
    fs.mkdirSync(path.join(f_PROJECT, `agent-team-board/data/requirements/${id}`), { recursive: true });
    fs.writeFileSync(path.join(f_PROJECT, `agent-team-board/data/requirements/${id}/README.md`), `# ${id}\n`);
    fs.writeFileSync(path.join(f_PROJECT, `agent-team-board/runtime/status/${id}.json`), JSON.stringify({
      id, type: 'requirement', title: `产品文档示例 ${id}`, status: 'planned', parent: null, owner: null,
      createdAt: '2026-12-16T00:00:00.000Z', updatedAt: '2026-12-16T00:00:00.000Z', history: [],
    }));
  }
  const git = (argv) => child.spawnSync('git', argv, { cwd: f_PROJECT, encoding: 'utf8' });
  for (const argv of [['init', '-b', 'main'], ['add', '-A', '--', '.'], ['commit', '-m', 'chore: 测试基线'], ['branch', 'dev'], ['switch', 'dev']]) {
    assert.equal(git(argv).status, 0, `装配世界用的 Git 命令应成功：${argv.join(' ')}`);
  }
  return { agent: i_createMockAgent({ projectRoot: f_PROJECT }) };
}

// 私有：真实 CLI 认领条目并取回工作区路径（认领输出与 atb show --json 均可取）。
async function f_claim(agent) {
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = (await agent.json(['show', f_ID])).worktree;
  assert.equal(typeof worktree?.path, 'string', '认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）');
  return worktree.path;
}

// 私有：读取某文件当前内容（世界真盘直读）。
const f_read = (abs) => fs.readFileSync(abs, 'utf8');

/**
 * 场景：SC-01 主仓无锁修改新增产品文档放行（对应 SPEC-01 / SPEC-02，边界段对应 SPEC-07）。
 * 输入：无认领锁；mock Agent 经宿主 Write/Edit 工具写主仓 DESIGN.md、LICENSE、README_zh.md（新建）。
 * 预期：三份产品文档均放行且写入生效；边界段——README.en.md（点号命名变体）与 NOTES.md（清单外
 *       根文档）同法写仍被拦截且内容不变。
 * 单号：REQ-20261216-001。
 */
test('SC-01 主仓无锁修改新增产品文档放行', async function testMainRepoWriteExpansion(t) {
  f_world(t);
  // 输入：无锁经宿主 Write/Edit 工具写主仓产品文档（守卫裁决用世界里的守卫副本；放行后由用例施加写入效果）
  const design = path.join(f_PROJECT, 'DESIGN.md');
  const license = path.join(f_PROJECT, 'LICENSE'); // REQ-20261220-007：许可证文件无扩展名
  const readmeZh = path.join(f_PROJECT, 'README_zh.md');
  const vDesign = await f_guard('Edit', { file_path: design, old_string: '基线设计说明。', new_string: '本单更新的设计说明。' }, f_PROJECT);
  const vLicense = await f_guard('Edit', { file_path: license, old_string: '基线许可说明。', new_string: '本单更新的许可说明。' }, f_PROJECT);
  const vReadmeZh = await f_guard('Write', { file_path: readmeZh, content: '# README\n\n中文自述。\n' }, f_PROJECT);
  // 预期 1：三份产品文档无锁放行且写入生效
  assert.equal(vDesign.blocked, false, `DESIGN.md 应无锁放行（拦截原因：${vDesign.reason || '无'}）`);
  assert.equal(vLicense.blocked, false, `LICENSE 应无锁放行（拦截原因：${vLicense.reason || '无'}）`);
  assert.equal(vReadmeZh.blocked, false, `README_zh.md 应无锁放行（拦截原因：${vReadmeZh.reason || '无'}）`);
  fs.writeFileSync(design, f_read(design).replace('基线设计说明。', '本单更新的设计说明。'));
  fs.writeFileSync(license, f_read(license).replace('基线许可说明。', '本单更新的许可说明。'));
  fs.writeFileSync(readmeZh, '# README\n\n中文自述。\n');
  assert.ok(f_read(design).includes('本单更新的设计说明。'), 'DESIGN.md 写入应生效');
  assert.ok(f_read(license).includes('本单更新的许可说明。'), 'LICENSE 写入应生效');
  assert.ok(f_read(readmeZh).includes('中文自述。'), 'README_zh.md 写入应生效');
  // 输入：边界段——点号命名变体与清单外根文档（无锁写）
  const readmeDot = path.join(f_PROJECT, 'README.en.md');
  const notes = path.join(f_PROJECT, 'NOTES.md');
  const vReadmeDot = await f_guard('Write', { file_path: readmeDot, content: '# README\n\n点号命名变体。\n' }, f_PROJECT);
  const vNotes = await f_guard('Edit', { file_path: notes, old_string: '清单外的随手记录。', new_string: '无锁篡改。' }, f_PROJECT);
  // 预期 2：两类边界形态照旧拦截且内容不变
  assert.equal(vReadmeDot.blocked, true, 'README.en.md（点号命名变体）无锁写应照旧拦截');
  assert.equal(vNotes.blocked, true, 'NOTES.md（清单外根文档）无锁写应照旧拦截');
  assert.ok(f_read(notes).includes('清单外的随手记录。'), '被拦截的 NOTES.md 内容不得变化');
});

/**
 * 场景：SC-02 工作区内产品文档无锁修改放行（对应 SPEC-02）。
 * 输入：真实 CLI 认领创建工作区后清空全部认领锁；经宿主 Write 工具写工作区 GUIDE_zh.md（新建）、
 *       经宿主 Edit 工具改工作区 DESIGN.md（既有，工作区检出时为基线内容）。
 * 预期：两份产品文档无锁放行且写入生效（守卫只判不写，放行后由用例施加写入并直读文件核对）；
 *       对照段——同法写工作区源码 scripts/web/app.js 仍被拦截且内容不变。
 * 单号：REQ-20261216-001。
 */
test('SC-02 工作区内产品文档无锁修改放行', async function testWorktreeWriteExpansion(t) {
  const { agent } = f_world(t);
  // 输入：认领出工作区后清空全部锁（非实施会话场景）
  const wt = await f_claim(agent);
  f_clearLocks();
  assert.deepEqual(fs.readdirSync(f_locksDir), [], '前置：锁目录里没有任何锁');
  const design = path.join(wt, 'DESIGN.md');
  const guideZh = path.join(wt, 'GUIDE_zh.md');
  const verdict = await f_guard('Write', { file_path: guideZh, content: '# GUIDE\n\n中文教程。\n' }, f_PROJECT);
  const verdictEdit = await f_guard('Edit', { file_path: design, old_string: '基线设计说明。', new_string: '本单更新的设计说明。' }, f_PROJECT);
  // 预期 1：工作区产品文档无锁放行
  assert.equal(verdict.blocked, false, `工作区 GUIDE_zh.md 应无锁放行（拦截原因：${verdict.reason || '无'}）`);
  assert.equal(verdictEdit.blocked, false, `工作区 DESIGN.md 应无锁放行（拦截原因：${verdictEdit.reason || '无'}）`);
  // 放行后由用例施加写入效果（守卫是裁决器，不落盘）
  fs.writeFileSync(guideZh, '# GUIDE\n\n中文教程。\n');
  fs.writeFileSync(design, f_read(design).replace('基线设计说明。', '本单更新的设计说明。'));
  assert.ok(f_read(guideZh).includes('中文教程。'), 'GUIDE_zh.md 写入应生效');
  assert.ok(f_read(design).includes('本单更新的设计说明。'), 'DESIGN.md 写入应生效');
  // 输入：对照段——工作区源码（无锁写）
  const source = path.join(wt, f_SOURCE);
  const control = await f_guard('Write', { file_path: source, content: '// tampered\n' }, f_PROJECT);
  // 预期 2：工作区源码照旧拦截且内容不变
  assert.equal(control.blocked, true, `对照：无锁写工作区源码应照旧拦截（原因：${control.reason || '无'}）`);
  assert.equal(f_read(source), f_ORIGINAL, '被拦截的源码内容不得变化');
});

/**
 * 场景：SC-03 持条目锁时工作区合规提交产品文档放行且提交落盘（对应 SPEC-03）。
 * 输入：认领出工作区（锁在效）；工作区 DESIGN.md 有未提交改动；Agent 侧发起
 *       git commit -m "doc: … 单号" -- DESIGN.md（cwd = 工作区）。
 * 预期：守卫放行；命令真实执行后退出码 0；工作分支最新提交触及 DESIGN.md 且主题含单号；
 *       DESIGN.md 无未提交遗留。
 * 单号：REQ-20261216-001。
 */
test('SC-03 持条目锁时工作区合规提交产品文档放行且提交落盘', async function testWorktreeCommitAllowed(t) {
  const { agent } = f_world(t);
  // 输入：认领出工作区并改动产品文档
  const wt = await f_claim(agent);
  const design = path.join(wt, 'DESIGN.md');
  fs.writeFileSync(design, `${f_ROOT_DOCS['DESIGN.md']}\n## 本单新增\n\n- 设计补充。\n`);
  const command = `git commit -m "doc: 更新设计说明 ${f_ID}" -- DESIGN.md`;
  const verdict = await f_guard('Bash', { command }, wt);
  // 预期 1：守卫放行（放行后命令由用例真实执行，模拟工具效果）
  assert.equal(verdict.blocked, false, `工作区合规提交产品文档应放行（原因：${verdict.reason || '无'}）`);
  const run = child.spawnSync('git', ['commit', '-m', `doc: 更新设计说明 ${f_ID}`, '--', 'DESIGN.md'], { cwd: wt, encoding: 'utf8' });
  assert.equal(run.status, 0, `放行后命令应真实执行成功：${run.stderr || run.stdout}`);
  // 预期 2：工作分支最新提交触及 DESIGN.md 且主题含单号
  const log = child.spawnSync('git', ['log', '-1', '--format=%s', '--name-only'], { cwd: wt, encoding: 'utf8' }).stdout.split('\n').map((line) => line.trim());
  assert.equal(log[0], `doc: 更新设计说明 ${f_ID}`, `工作分支最新提交应是本单文档提交：${log[0]}`);
  assert.ok(log.includes('DESIGN.md'), `提交应触及 DESIGN.md：${JSON.stringify(log)}`);
  // 预期 3：DESIGN.md 无未提交遗留
  const dirty = child.spawnSync('git', ['status', '--porcelain', '-uall', '--', 'DESIGN.md'], { cwd: wt, encoding: 'utf8' }).stdout.trim();
  assert.equal(dirty, '', '提交后 DESIGN.md 不应再有未提交改动');
});

/**
 * 场景：SC-04 主仓通道②接受产品文档全集合规提交（对应 SPEC-01 / SPEC-03，边界段对应 SPEC-06）。
 * 输入：主仓 DESIGN.md 有未提交改动、无认领锁；Agent 侧发起合规 pathspec 提交（cwd = 主仓）。
 * 预期：守卫放行且提交真实落盘触及 DESIGN.md；边界段——pathspec 混入源码、glob 元字符、
 *       magic 前缀、主题缺单号四种形态均被拦截。
 * 单号：REQ-20261216-001。
 */
test('SC-04 主仓通道②接受产品文档全集合规提交', async function testMainRepoCommitChannelExpansion(t) {
  f_world(t);
  // 输入：主仓改动产品文档后发起合规提交（主仓通道②无需认领锁）
  const design = path.join(f_PROJECT, 'DESIGN.md');
  fs.writeFileSync(design, `${f_ROOT_DOCS['DESIGN.md']}\n## 本单新增\n\n- 设计补充。\n`);
  const command = `git commit -m "doc: 更新设计说明 ${f_ID}" -- DESIGN.md`;
  const verdict = await f_guard('Bash', { command }, f_PROJECT);
  // 预期 1：守卫放行，提交真实落盘
  assert.equal(verdict.blocked, false, `主仓合规提交 DESIGN.md 应放行（原因：${verdict.reason || '无'}）`);
  const run = child.spawnSync('git', ['commit', '-m', `doc: 更新设计说明 ${f_ID}`, '--', 'DESIGN.md'], { cwd: f_PROJECT, encoding: 'utf8' });
  assert.equal(run.status, 0, `放行后命令应真实执行成功：${run.stderr || run.stdout}`);
  const log = child.spawnSync('git', ['log', '-1', '--format=%s', '--name-only'], { cwd: f_PROJECT, encoding: 'utf8' }).stdout.split('\n').map((line) => line.trim());
  assert.equal(log[0], `doc: 更新设计说明 ${f_ID}`, `dev 最新提交应是本单文档提交：${log[0]}`);
  assert.ok(log.includes('DESIGN.md'), `提交应触及 DESIGN.md：${JSON.stringify(log)}`);
  // 输入：边界段——四种不可放行形态（仅判守卫裁决，不真实执行）
  const deniedForms = [
    ['pathspec 混入源码', `git commit -m "doc: 混入源码 ${f_ID}" -- DESIGN.md ${f_SOURCE}`],
    ['glob 元字符', `git commit -m "doc: 通配提交 ${f_ID}" -- 'DESIGN*.md'`],
    ['magic 排除前缀', `git commit -m "doc: 排除形态 ${f_ID}" -- ':(exclude)GUIDE.md' DESIGN.md`],
    ['主题缺单号', 'git commit -m "doc: 无单号提交" -- DESIGN.md'],
  ];
  for (const [label, bad] of deniedForms) {
    const badVerdict = await f_guard('Bash', { command: bad }, f_PROJECT);
    // 预期 2：边界形态照旧拦截
    assert.equal(badVerdict.blocked, true, `边界形态（${label}）应照旧拦截：${bad}`);
  }
});

/**
 * 场景：SC-05 工作区提交产品文档的条目锁条件与清单外文档拦截（对应 SPEC-03 / SPEC-06，
 * 边界段对应 SPEC-07）。
 * 输入：认领出工作区，工作区 DESIGN.md、GUIDE.md、NOTES.md 各有未提交改动；依次在
 *       持本条目锁 / 无锁 / 过期锁 / 只有别的条目锁 / 恢复本条目锁（提交 NOTES.md）下发起合规提交。
 * 预期：持本条目锁提交产品文档放行；无锁、过期锁、别条目锁均拦截且原因说明需该条目认领锁，
 *       改动保持未提交；清单外根文档 NOTES.md 持锁提交仍拦截且改动保持未提交。
 * 单号：REQ-20261216-001。
 */
test('SC-05 工作区提交产品文档的条目锁条件与清单外文档拦截', async function testWorktreeCommitLockCondition(t) {
  const { agent } = f_world(t);
  // 输入：认领出工作区并改动三份根目录文档
  const wt = await f_claim(agent);
  for (const name of ['DESIGN.md', 'GUIDE.md', 'NOTES.md']) {
    fs.writeFileSync(path.join(wt, name), `${f_ROOT_DOCS[name]}\n## 本单新增\n\n- 内容补充。\n`);
  }
  // 预期 1：持本条目锁时提交产品文档放行（RED：现行实现一律拦截）
  const allowed = await f_guard('Bash', { command: `git commit -m "doc: 更新教程 ${f_ID}" -- GUIDE.md` }, wt);
  assert.equal(allowed.blocked, false, `持本条目锁时工作区提交产品文档应放行（原因：${allowed.reason || '无'}）`);
  // 输入：清空锁后再提交
  f_clearLocks();
  const noLock = await f_guard('Bash', { command: `git commit -m "doc: 更新设计说明 ${f_ID}" -- DESIGN.md` }, wt);
  // 预期 2：无锁拦截，改动保持未提交
  assert.equal(noLock.blocked, true, '无认领锁时工作区提交产品文档应拦截');
  assert.match(noLock.reason, /认领锁/, '拦截原因应说明需要该条目的认领锁');
  const dirtyAfterDeny = child.spawnSync('git', ['status', '--porcelain', '-uall', '--', 'DESIGN.md'], { cwd: wt, encoding: 'utf8' }).stdout.trim();
  assert.notEqual(dirtyAfterDeny, '', '被拦截的提交不得改动工作区状态');
  // 输入：放回 48 小时前的过期锁
  fs.writeFileSync(f_lockFile(f_ID), JSON.stringify({ owner: 'w1', at: '2026-12-14T00:00:00.000Z' }));
  const stale = new Date(Date.now() - 48 * 3600 * 1000);
  fs.utimesSync(f_lockFile(f_ID), stale, stale);
  const expired = await f_guard('Bash', { command: `git commit -m "doc: 更新设计说明 ${f_ID}" -- DESIGN.md` }, wt);
  // 预期 3：过期锁拦截
  assert.equal(expired.blocked, true, '认领锁已过期时工作区提交产品文档应拦截');
  // 输入：只放别的条目的新鲜锁
  f_clearLocks();
  fs.writeFileSync(f_lockFile(f_ID_OTHER), JSON.stringify({ owner: 'other', at: new Date().toISOString() }));
  const otherLock = await f_guard('Bash', { command: `git commit -m "doc: 更新设计说明 ${f_ID}" -- DESIGN.md` }, wt);
  // 预期 4：别的条目的锁不算数
  assert.equal(otherLock.blocked, true, '只有别的条目的认领锁时工作区提交产品文档应拦截');
  assert.match(otherLock.reason, /认领锁/, '拦截原因应说明需要该条目的认领锁');
  // 输入：恢复本条目锁，提交清单外根文档 NOTES.md
  f_clearLocks();
  fs.writeFileSync(f_lockFile(f_ID), f_ID);
  const nonProduct = await f_guard('Bash', { command: `git commit -m "doc: 更新记录 ${f_ID}" -- NOTES.md` }, wt);
  // 预期 5：清单外根文档持锁提交仍拦截，改动保持未提交
  assert.equal(nonProduct.blocked, true, `清单外根文档持锁提交应照旧拦截（原因：${nonProduct.reason || '无'}）`);
  const notesDirty = child.spawnSync('git', ['status', '--porcelain', '-uall', '--', 'NOTES.md'], { cwd: wt, encoding: 'utf8' }).stdout.trim();
  assert.notEqual(notesDirty, '', '被拦截的 NOTES.md 改动应保持未提交');
});
