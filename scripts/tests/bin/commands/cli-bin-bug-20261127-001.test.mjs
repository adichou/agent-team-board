// BUG-20261127-001 切换分支后全局 atb 命令报 Permission denied：npm 安装生成的全局命令链接必须指向
// 带执行位的 Shell 启动器 bin/atb，由它转交 Node 读取普通文件 scripts/atb.mjs。用例在独立源码根里
// 用内存 Git 准备两个都含修复的分支，按标准 npm 流程安装后经链接运行帮助与列表，再在分支间切换
// （Git 重写启动器与 CLI 实现）并复用同一次安装生成的链接重跑命令。内存卷没有文件权限语义，
// 启动器执行位与 Git 文件模式由真实 Git 抽验；本用例核对链接目标、命令转交与切换后的可用性。
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import 'litenvi-node/lite-cmd-node.mjs';
import { i_openSourceFixture } from '../../lib/source-fixture.mjs';

const f_REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url)); // scripts/tests/bin/commands → 仓库根
const f_PREFIX = '/mock/atb-switch-prefix'; // 内存卷内的模拟 npm 全局安装前缀
const f_ELSEWHERE = '/mock/switch-elsewhere'; // 另一目录（运行帮助，与源码目录、项目目录都不同）
const f_PROJECT = '/mock/switch-project'; // 另一临时看板项目（运行列表的执行目录）
const f_SEED_ID = 'BUG-20261127-901';
const f_SEED_TITLE = '分支切换验收样例条目';
const f_BRANCH_A = 'fix-a'; // 安装时所在的修复分支
const f_BRANCH_B = 'fix-b'; // 另一个包含修复的分支（启动器与 CLI 实现内容不同）
const f_TRACKED = ['bin/atb', 'package.json', 'scripts/atb.mjs']; // 两个分支都纳入 Git 跟踪的文件

// 私有：按命令名运行安装生成的 atb，收集输出与退出码。
async function f_runAtb(argv, cwd) {
  const bin = path.join(f_PREFIX, 'bin');
  const child = liteChildProcess.spawn('atb', argv, { cwd, env: { PATH: bin + path.delimiter + process.env.PATH } });
  let stdout = '', stderr = '';
  child.stdout.on('data', chunk => { stdout += chunk; });
  child.stderr.on('data', chunk => { stderr += chunk; });
  const { code } = await liteChildProcess.waitForClose(child);
  return { code, stdout, stderr };
}

// 私有：经安装生成的全局命令运行帮助与列表，返回两次执行的结果。
async function f_runInstalledCommands() {
  return { help: await f_runAtb(['--help'], f_ELSEWHERE), list: await f_runAtb(['list', '--json'], f_PROJECT) };
}

// 私有：在源码根执行内存 Git 命令，返回原始结果（断言留在用例中）。
function f_git(root, ...argv) {
  return liteChildProcess.spawnSync('git', argv, { cwd: root, encoding: 'utf8' });
}

// 私有：在内存卷播种一个最小看板项目（条目文档 + 状态数据），供安装后的 atb list 读取。
function f_seedProject() {
  const dir = `${f_PROJECT}/agent-team-board/data/bugs/${f_SEED_ID}`;
  liteFs.mkdirSync(dir, { recursive: true });
  liteFs.writeFileSync(`${dir}/README.md`, `# ${f_SEED_ID} ${f_SEED_TITLE}\n\n## 问题现象\n\n验证安装生成的 atb 命令能列出本条目。\n`);
  const status = {
    id: f_SEED_ID, type: 'bug', title: f_SEED_TITLE, status: 'accepted', parent: null, owner: null,
    createdAt: '2026-11-27T00:00:00.000Z', updatedAt: '2026-11-27T00:00:00.000Z', agentCompletedAt: null, lastReport: null, history: [],
  };
  liteFs.mkdirSync(`${f_PROJECT}/agent-team-board/runtime/status`, { recursive: true });
  liteFs.writeFileSync(`${f_PROJECT}/agent-team-board/runtime/status/${f_SEED_ID}.json`, JSON.stringify(status));
}

// 私有：把一组文件写入源码根（按需建父目录）。
function f_seedSource(root, files) {
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(root, name);
    liteFs.mkdirSync(path.dirname(target), { recursive: true });
    liteFs.writeFileSync(target, content);
  }
}

/**
 * 场景：用户在修复版按 npm 流程全局安装 atb 后，在两个都包含修复的分支之间切换，继续使用原命令。
 * 输入：【文件】独立源码根含 Shell 启动器、npm 清单与 CLI 实现，内存 Git 有两个内容不同的修复分支；内存卷另有已播种的临时看板项目。
 * 预期：安装退出 0，全局链接指向 bin/atb；经链接运行帮助与列表成功；切换分支重写启动器与 CLI 实现后，同一条链接无需重装仍能运行两命令。
 * 单号 BUG-20261127-001。
 */
test('SC-ATB-01 分支切换重写脚本后全局 atb 仍可执行', async function test_SC_ATB_01_分支切换重写脚本后全局atb仍可执行(t) {
  // 输入：【文件】独立源码根含 Shell 启动器、npm 清单与 CLI 实现，内存 Git 有两个内容不同的修复分支；内存卷另有已播种的临时看板项目。
  t_installGit();
  const { root, installFiles } = i_openSourceFixture(t, f_PROJECT);
  try {
    liteFs.mkdirSync(f_ELSEWHERE, { recursive: true });
    f_seedProject();
    // 两个修复分支：启动器与 CLI 实现都是「真内容 + 分支标注」，切换时 Git 必然重写这两个文件
    const launcher = installFiles['bin/atb'];
    const cli = liteFs.readFileSync(path.join(f_REPO_ROOT, 'scripts', 'atb.mjs'), 'utf8');
    const treeA = { ...installFiles, 'scripts/atb.mjs': cli };
    const treeB = {
      'bin/atb': launcher.replace('#!/bin/sh\n', `#!/bin/sh\n# ${f_BRANCH_B}：启动器所在分支\n`),
      'package.json': installFiles['package.json'],
      'scripts/atb.mjs': `${cli}\n// ${f_BRANCH_B}：CLI 实现所在分支\n`,
    };
    f_seedSource(root, treeA);
    for (const argv of [
      ['init', '-b', f_BRANCH_A], ['add', '--', ...f_TRACKED],
      ['-c', 'user.name=Tester', '-c', 'user.email=t@example.com', 'commit', '-m', '修复版 A'],
      ['switch', '-c', f_BRANCH_B],
    ]) {
      const step = f_git(root, ...argv);
      assert.equal(step.status, 0, `准备修复分支应成功（git ${argv[0]}）：${step.stderr || step.stdout}`);
    }
    f_seedSource(root, treeB);
    for (const argv of [
      ['add', '--', ...f_TRACKED],
      ['-c', 'user.name=Tester', '-c', 'user.email=t@example.com', 'commit', '-m', '修复版 B'],
      ['switch', f_BRANCH_A],
    ]) {
      const step = f_git(root, ...argv);
      assert.equal(step.status, 0, `准备修复分支应成功（git ${argv[0]}）：${step.stderr || step.stdout}`);
    }
    const commandLink = path.join(f_PREFIX, 'bin', 'atb');
    const launcherPath = path.join(f_PREFIX, 'lib', 'node_modules', 'agent-team-board', 'bin', 'atb');
    const before = liteChildProcess.spawnSync('atb', ['--help'], { cwd: f_ELSEWHERE, env: { PATH: path.join(f_PREFIX, 'bin') }, encoding: 'utf8' });
    assert.equal(before.error?.code, 'ENOENT', '安装前 atb 命令应不可寻址（操作前基线）');

    // 真实入口操作：npm install -g <修复版源码目录> --prefix <内存前缀>
    const install = liteChildProcess.spawnSync('npm', ['install', '-g', root, '--prefix', f_PREFIX], { cwd: root, encoding: 'utf8' });
    assert.equal(install.status, 0, `修复版目录安装应成功：${install.stderr || install.stdout}`);

    // 预期 1：全局链接指向 Shell 启动器 bin/atb，包目录直指源码根（链接式安装）
    assert.equal(liteFs.readlinkSync(path.join(f_PREFIX, 'lib', 'node_modules', 'agent-team-board')), root, '包目录应是直指源码根的符号链接');
    assert.equal(liteFs.lstatSync(commandLink).isSymbolicLink(), true, '全局命令应以符号链接形式生成');
    assert.equal(path.resolve(path.dirname(commandLink), liteFs.readlinkSync(commandLink)), launcherPath, '全局命令链接应指向 Shell 启动器 bin/atb');

    // 预期 2：安装后、切到另一修复分支后、切回原分支后，同一条链接都能运行帮助与列表
    for (const { name, branch, tree } of [
      { name: '安装后', branch: null, tree: treeA },
      { name: '切到另一修复分支后', branch: f_BRANCH_B, tree: treeB },
      { name: '切回原分支后', branch: f_BRANCH_A, tree: treeA },
    ]) {
      if (branch) {
        const switched = f_git(root, 'switch', branch);
        assert.equal(switched.status, 0, `${name}：切换分支应成功：${switched.stderr || switched.stdout}`);
        assert.equal(liteFs.readFileSync(path.join(root, 'bin', 'atb'), 'utf8'), tree['bin/atb'], `${name}：Git 应把启动器重写为该分支版本`);
        assert.equal(liteFs.readFileSync(path.join(root, 'scripts', 'atb.mjs'), 'utf8'), tree['scripts/atb.mjs'], `${name}：Git 应把 CLI 实现重写为该分支版本`);
        const tracked = f_git(root, 'ls-files', '--error-unmatch', '--', 'bin/atb');
        assert.equal(tracked.status, 0, `${name}：Git 仍应跟踪启动器 bin/atb：${tracked.stderr}`);
        assert.equal(path.resolve(path.dirname(commandLink), liteFs.readlinkSync(commandLink)), launcherPath, `${name}：原安装链接的目标应保持不变`);
      }

      const { help, list } = await f_runInstalledCommands();
      assert.equal(help.code, 0, `${name}：经全局链接运行 atb --help 应成功：${help.stderr}`);
      assert.ok(help.stdout.includes('atb —— 智能体团队看板 CLI'), `${name}：帮助应输出用法主体（真实源码执行证据）`);
      assert.equal(list.code, 0, `${name}：经全局链接运行 atb list --json 应成功：${list.stderr}`);
      const listed = JSON.parse(list.stdout);
      assert.equal(listed.count, 1, `${name}：列表应恰好列出播种的 1 条条目`);
      assert.equal(listed.items[0].id, f_SEED_ID, `${name}：列表条目编号应与播种数据一致`);
      assert.equal(listed.items[0].title, f_SEED_TITLE, `${name}：列表条目标题应与播种数据一致`);
      assert.equal(listed.items[0].status, 'accepted', `${name}：列表条目状态应与播种数据一致`);
    }
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  }
});
