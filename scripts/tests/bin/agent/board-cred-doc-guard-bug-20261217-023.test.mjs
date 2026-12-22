// BUG-20261217-023 守卫用例：业务项目（package.json name 不是 agent-team-board）里，仓库识别改用
// 看板凭据（SPEC-01），文档与配置按位置判定（任意位置 .md + 常见配置扩展名，排除 agent-team-board/
// 目录，SPEC-02），疑似密钥文件按文件名强制排除（SPEC-03）；工作区合规提交须持本单认领锁（SPEC-05），
// 主仓合规提交不要求认领锁（SPEC-06），拦截提示写明文档与配置的提交通道（SPEC-08）。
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
// 项目根既是看板目录也是插件根。业务项目清单 name 不是 agent-team-board（SPEC-01 的识别对象）。
const f_WORLD = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'atb-board-cred-guard-'));
const f_PROJECT = path.join(f_WORLD, 'board');
const f_ID = 'REQ-20261008-001';
const f_ID_OTHER = 'REQ-20261008-002';
const f_SOURCE = 'scripts/lib/util.mjs';
const f_ORIGINAL = '// original\n';
// 业务项目基线：根文档 + 子目录文档 + SKILL 文档 + 配置 + 疑似密钥文件（全部进 dev 基线提交，
// 工作区检出后可直接改动并按 pathspec 提交）。
const f_BASE_FILES = {
  'README.md': '# README\n\n基线自述。\n',
  'docs/api.md': '# API\n\n基线接口说明。\n',
  'skills/litenvi-node-use/SKILL.md': '---\nname: litenvi-node-use\n---\n\n基线技能说明。\n',
  'config/settings.yaml': 'level: info\n',
  'package.json': '{"name":"litenvi-node","version":"1.0.0","type":"module"}\n',
  '.env': 'TOKEN=baseline\n',
  'server.key': 'baseline-key\n',
  'cert.pem': 'baseline-cert\n',
  'db-credentials.json': '{"user":"baseline"}\n',
  'scripts/lib/util.mjs': f_ORIGINAL,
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

// 守卫副本目录（模拟插件缓存安装位置）：与项目根分离——业务项目会话里的守卫钩子从插件安装
// 目录加载，插件根不等于业务仓库根，主仓通道不能靠「守卫恰好装在仓库里」命中（SPEC-06）。
const f_PLUGIN = path.join(f_WORLD, 'plugin');

// 私有：模拟宿主按 hooks.json 的声明调起世界里的守卫副本——按工具名匹配 matcher，取其 handler
// 的模式参数，stdin 喂宿主协议输入。返回 { blocked, code, reason }。
async function f_guard(toolName, toolInput, cwd, pluginRoot = f_PLUGIN) {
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
  fs.mkdirSync(path.join(f_PLUGIN, 'scripts'), { recursive: true });
  fs.copyFileSync(path.join(f_REPOSITORY, 'scripts/state-guard.mjs'), path.join(f_PLUGIN, 'scripts/state-guard.mjs'));
  f_copyRelativeImports('scripts/state-guard.mjs', f_PLUGIN);
  // 守卫副本的裸说明符（litenvi-node）向上解析到世界根下的 node_modules 链接（依赖实际所在的那份，
  // i_dependencyRoot——写死仓库根在工作区布局悬空，BUG-20261222-007）。
  // 链接放在项目之外，避免内存 Git 扫描工作树时遍历整棵依赖树。
  fs.symlinkSync(i_dependencyRoot(), path.join(f_WORLD, 'node_modules'), 'dir');
  for (const [rel, text] of Object.entries(f_BASE_FILES)) {
    fs.mkdirSync(path.dirname(path.join(f_PROJECT, rel)), { recursive: true });
    fs.writeFileSync(path.join(f_PROJECT, rel), text);
  }
  fs.writeFileSync(path.join(f_PROJECT, '.gitignore'), 'agent-team-board/runtime/\nnode_modules/\n');
  for (const id of [f_ID, f_ID_OTHER]) {
    fs.mkdirSync(path.join(f_PROJECT, `agent-team-board/data/requirements/${id}`), { recursive: true });
    fs.writeFileSync(path.join(f_PROJECT, `agent-team-board/data/requirements/${id}/README.md`), `# ${id}\n`);
    fs.writeFileSync(path.join(f_PROJECT, `agent-team-board/runtime/status/${id}.json`), JSON.stringify({
      id, type: 'requirement', title: `业务项目文档示例 ${id}`, status: 'planned', parent: null, owner: null,
      createdAt: '2026-12-18T00:00:00.000Z', updatedAt: '2026-12-18T00:00:00.000Z', history: [],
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


/**
 * 场景：SC-01 业务项目工作区内持锁合规提交根目录文档放行（对应 SPEC-01 / SPEC-05）。
 * 输入：业务项目（清单 name=litenvi-node）认领出工作区（锁在效）；工作区 README.md 有未提交改动；
 *       Agent 侧发起 git commit -m "doc: … 单号" -- README.md（cwd = 工作区）。
 * 预期：守卫放行；命令真实执行后退出码 0；工作分支最新提交触及 README.md 且主题含单号，无未提交
 *       遗留。对照段——无锁提交拦截且原因说明需该条目认领锁；pathspec 混入源码拦截。
 * 单号：BUG-20261217-023。
 */
test('SC-01 业务项目工作区内持锁合规提交根目录文档放行', async function testBusinessWorktreeDocCommit(t) {
  const { agent } = f_world(t);
  // 输入：认领出工作区并改动根目录 README.md
  const wt = await f_claim(agent);
  fs.writeFileSync(path.join(wt, 'README.md'), `${f_BASE_FILES['README.md']}\n## 本单新增\n\n- 自述补充。\n`);
  const command = `git commit -m "doc: 更新自述 ${f_ID}" -- README.md`;
  const verdict = await f_guard('Bash', { command }, wt);
  // 预期 1：持本条目锁时守卫放行（RED：现行实现按清单名识别仓库，业务项目一律拦截）
  assert.equal(verdict.blocked, false, `业务项目工作区合规提交 README.md 应放行（原因：${verdict.reason || '无'}）`);
  const run = child.spawnSync('git', ['commit', '-m', `doc: 更新自述 ${f_ID}`, '--', 'README.md'], { cwd: wt, encoding: 'utf8' });
  assert.equal(run.status, 0, `放行后命令应真实执行成功：${run.stderr || run.stdout}`);
  const log = child.spawnSync('git', ['log', '-1', '--format=%s', '--name-only'], { cwd: wt, encoding: 'utf8' }).stdout.split('\n').map((line) => line.trim());
  assert.equal(log[0], `doc: 更新自述 ${f_ID}`, `工作分支最新提交应是本单文档提交：${log[0]}`);
  assert.ok(log.includes('README.md'), `提交应触及 README.md：${JSON.stringify(log)}`);
  const dirty = child.spawnSync('git', ['status', '--porcelain', '-uall', '--', 'README.md'], { cwd: wt, encoding: 'utf8' }).stdout.trim();
  assert.equal(dirty, '', '提交后 README.md 不应再有未提交改动');
  // 输入：对照段——清锁后重新改动 README.md 再同法提交（预期 1 的真实提交已消费上一处改动，
  // 不重新改动就没有可观测的未提交状态）
  f_clearLocks();
  fs.writeFileSync(path.join(wt, 'README.md'), `${f_BASE_FILES['README.md']}\n## 对照段新增\n\n- 无锁对照改动。\n`);
  const noLock = await f_guard('Bash', { command }, wt);
  // 预期 2：无认领锁拦截，原因说明需要该条目的认领锁，改动保持未提交
  assert.equal(noLock.blocked, true, '无认领锁时工作区提交文档应拦截');
  assert.match(noLock.reason, /认领锁/, '拦截原因应说明需要该条目的认领锁');
  const dirtyAfterDeny = child.spawnSync('git', ['status', '--porcelain', '-uall', '--', 'README.md'], { cwd: wt, encoding: 'utf8' }).stdout.trim();
  assert.notEqual(dirtyAfterDeny, '', '被拦截的提交不得改动工作区状态');
  // 输入：对照段——pathspec 混入源码（持锁场景需恢复本条目锁）
  fs.writeFileSync(f_lockFile(f_ID), f_ID);
  const mixed = await f_guard('Bash', { command: `git commit -m "doc: 混入源码 ${f_ID}" -- README.md ${f_SOURCE}` }, wt);
  // 预期 3：混入源码拦截
  assert.equal(mixed.blocked, true, 'pathspec 混入源码的工作区提交应拦截');
});

/**
 * 场景：SC-02 工作区内子目录文档与 SKILL 文档按位置放行（对应 SPEC-02 / SPEC-05）。
 * 输入：认领出工作区（锁在效）；工作区 skills/litenvi-node-use/SKILL.md 与 docs/api.md 各有未提交
 *       改动；Agent 侧分别发起合规 pathspec 提交（cwd = 工作区）。
 * 预期：两类子目录文档提交均放行（按位置判定，不再限根目录第一层名单）；对照段——同法提交
 *       scripts/lib/util.mjs 源码仍拦截。
 * 单号：BUG-20261217-023。
 */
test('SC-02 工作区内子目录文档与 SKILL 文档按位置放行', async function testPositionScopeDocCommit(t) {
  const { agent } = f_world(t);
  // 输入：认领出工作区并改动子目录文档与 SKILL 文档
  const wt = await f_claim(agent);
  const skillRel = 'skills/litenvi-node-use/SKILL.md';
  const apiRel = 'docs/api.md';
  fs.writeFileSync(path.join(wt, skillRel), `${f_BASE_FILES[skillRel]}\n\n本单补充：文档提交做法。\n`);
  fs.writeFileSync(path.join(wt, apiRel), `${f_BASE_FILES[apiRel]}\n## 本单新增\n\n- 接口补充。\n`);
  const skillVerdict = await f_guard('Bash', { command: `git commit -m "doc: 补充技能文档 ${f_ID}" -- ${skillRel}` }, wt);
  const apiVerdict = await f_guard('Bash', { command: `git commit -m "doc: 补充接口说明 ${f_ID}" -- ${apiRel}` }, wt);
  // 预期 1：子目录 SKILL 文档与文档提交放行（RED：现行实现只认工作区第一层产品文档名单）
  assert.equal(skillVerdict.blocked, false, `工作区 SKILL 文档合规提交应放行（原因：${skillVerdict.reason || '无'}）`);
  assert.equal(apiVerdict.blocked, false, `工作区子目录文档合规提交应放行（原因：${apiVerdict.reason || '无'}）`);
  // 输入：对照段——同法提交源码
  const sourceVerdict = await f_guard('Bash', { command: `git commit -m "fix: 改源码 ${f_ID}" -- ${f_SOURCE}` }, wt);
  // 预期 2：源码提交照旧拦截
  assert.equal(sourceVerdict.blocked, true, '工作区源码提交应照旧拦截');
});

/**
 * 场景：SC-03 工作区内配置文件放行、疑似密钥文件强制排除（对应 SPEC-03 / SPEC-02 / SPEC-05）。
 * 输入：认领出工作区（锁在效）；工作区 config/settings.yaml、package.json 各有未提交改动；
 *       .env、server.key、cert.pem、db-credentials.json（credential 子串，配置扩展名内）同有改动；
 *       依次发起合规 pathspec 提交（cwd = 工作区）。
 * 预期：两份配置文件提交放行（配置扩展名白名单，含 package.json）；四份疑似密钥文件即使扩展名
 *       在白名单内也按文件名排除拦截，改动保持未提交。
 * 单号：BUG-20261217-023。
 */
test('SC-03 工作区内配置文件放行、疑似密钥文件强制排除', async function testConfigAllowedSecretsExcluded(t) {
  const { agent } = f_world(t);
  // 输入：认领出工作区并改动配置与疑似密钥文件
  const wt = await f_claim(agent);
  const yamlRel = 'config/settings.yaml';
  fs.writeFileSync(path.join(wt, yamlRel), 'level: debug\n');
  fs.writeFileSync(path.join(wt, 'package.json'), '{"name":"litenvi-node","version":"1.0.1","type":"module"}\n');
  const yamlVerdict = await f_guard('Bash', { command: `git commit -m "chore: 调整日志级别 ${f_ID}" -- ${yamlRel}` }, wt);
  const pkgVerdict = await f_guard('Bash', { command: `git commit -m "fix: 修正版本号 ${f_ID}" -- package.json` }, wt);
  // 预期 1：配置文件提交放行（RED：现行实现没有配置文件通道）
  assert.equal(yamlVerdict.blocked, false, `工作区 YAML 配置合规提交应放行（原因：${yamlVerdict.reason || '无'}）`);
  assert.equal(pkgVerdict.blocked, false, `工作区 package.json 合规提交应放行（原因：${pkgVerdict.reason || '无'}）`);
  // 输入：疑似密钥文件（.env 前缀通配、.key/.pem 后缀通配、credential 子串）
  for (const rel of ['.env', 'server.key', 'cert.pem', 'db-credentials.json']) {
    fs.writeFileSync(path.join(wt, rel), 'tampered\n');
    const secretVerdict = await f_guard('Bash', { command: `git commit -m "doc: 更新 ${f_ID}" -- ${rel}` }, wt);
    // 预期 2：疑似密钥文件持锁提交仍拦截，改动保持未提交
    assert.equal(secretVerdict.blocked, true, `疑似密钥文件 ${rel} 持锁提交应排除拦截`);
    const secretDirty = child.spawnSync('git', ['status', '--porcelain', '-uall', '--', rel], { cwd: wt, encoding: 'utf8' }).stdout.trim();
    assert.notEqual(secretDirty, '', `被拦截的 ${rel} 改动应保持未提交`);
  }
});

/**
 * 场景：SC-04 业务项目主仓文档合规提交放行（对应 SPEC-06）。
 * 输入：主仓 README.md 有未提交改动、无认领锁；Agent 侧发起合规 pathspec 提交（cwd = 主仓）。
 * 预期：守卫放行且提交真实落盘触及 README.md；对照段——pathspec 混入源码、主题缺单号两种
 *       形态均被拦截。
 * 单号：BUG-20261217-023。
 */
test('SC-04 业务项目主仓文档合规提交放行', async function testMainRepoDocCommitAllowed(t) {
  f_world(t);
  // 输入：主仓改动 README.md 后发起合规提交（主仓通道不要求认领锁）
  fs.writeFileSync(path.join(f_PROJECT, 'README.md'), `${f_BASE_FILES['README.md']}\n## 本单新增\n\n- 自述补充。\n`);
  const command = `git commit -m "doc: 更新自述 ${f_ID}" -- README.md`;
  const verdict = await f_guard('Bash', { command }, f_PROJECT);
  // 预期 1：守卫放行，提交真实落盘（RED：现行实现主仓通道按插件根判定，业务项目永远拦截）
  assert.equal(verdict.blocked, false, `业务项目主仓合规提交 README.md 应放行（原因：${verdict.reason || '无'}）`);
  const run = child.spawnSync('git', ['commit', '-m', `doc: 更新自述 ${f_ID}`, '--', 'README.md'], { cwd: f_PROJECT, encoding: 'utf8' });
  assert.equal(run.status, 0, `放行后命令应真实执行成功：${run.stderr || run.stdout}`);
  const log = child.spawnSync('git', ['log', '-1', '--format=%s', '--name-only'], { cwd: f_PROJECT, encoding: 'utf8' }).stdout.split('\n').map((line) => line.trim());
  assert.equal(log[0], `doc: 更新自述 ${f_ID}`, `dev 最新提交应是本单文档提交：${log[0]}`);
  assert.ok(log.includes('README.md'), `提交应触及 README.md：${JSON.stringify(log)}`);
  // 输入：对照段——两种不可放行形态（仅判守卫裁决，不真实执行）
  const deniedForms = [
    ['pathspec 混入源码', `git commit -m "doc: 混入源码 ${f_ID}" -- README.md ${f_SOURCE}`],
    ['主题缺单号', 'git commit -m "doc: 无单号提交" -- README.md'],
  ];
  for (const [label, bad] of deniedForms) {
    const badVerdict = await f_guard('Bash', { command: bad }, f_PROJECT);
    // 预期 2：边界形态照旧拦截
    assert.equal(badVerdict.blocked, true, `边界形态（${label}）应照旧拦截：${bad}`);
  }
});

/**
 * 场景：SC-05 拦截提示写明文档与配置的提交通道（对应 SPEC-08）。
 * 输入：无认领锁；工作区内对文档发起合规 pathspec 提交被拦截，读取守卫拦截原因文本。
 * 预期：拦截原因说明文档与配置可经工作区通道提交（提示含「配置」口径），Agent 照提示即可
 *       找到合规做法。
 * 单号：BUG-20261217-023。
 */
test('SC-05 拦截提示写明文档与配置的提交通道', async function testHintMentionsConfigScope(t) {
  const { agent } = f_world(t);
  // 输入：清锁后对工作区文档发起提交，读取拦截原因（f_claim 会建锁，前提要求无锁须显式清除）
  const wt = await f_claim(agent);
  fs.writeFileSync(path.join(wt, 'README.md'), `${f_BASE_FILES['README.md']}\n## 本单新增\n\n- 自述补充。\n`);
  f_clearLocks();
  const verdict = await f_guard('Bash', { command: `git commit -m "doc: 更新自述 ${f_ID}" -- README.md` }, wt);
  assert.equal(verdict.blocked, true, '无锁提交应拦截（前提）');
  // 预期：拦截原因写明文档与配置可按位置经通道提交（RED：现行提示只提产品文档，无配置口径）
  assert.match(verdict.reason, /配置/, `拦截提示应写明配置文件也在文档提交通道范围内：${verdict.reason}`);
});
