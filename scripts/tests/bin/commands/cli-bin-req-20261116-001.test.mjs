// REQ-20261116-001 终端命令收敛到 package.json bin 声明：自研安装器（cli install/uninstall/status）
// 退役后的 CLI 可观察行为——用法输出不再宣传自研安装器并给出 npm install -g 指引；旧入口非零退出、
// 给迁移指引且零文件系统副作用。经声明的 bin 入口 scripts/atb.mjs 驱动（mock-agent 虚拟子进程
// 完整执行 CLI），环境边界为 litenvi-node 内存卷（仓库根透传只读，/mock 假根承接观测）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import liteOs from 'litenvi-node/lite-os.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { i_createMockAgent, i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';

// OS 命令集显式安装（导入不登记，mgr 不自动加载命令集）：退役提示经 f_die → liteProcess.exit(1)
// 在假世界干净退出，退出码语义与真实终端一致。
t_installOsCommands();

// 私有：逐例装配内存世界（卷复位 + 虚拟 cwd + 虚拟子进程），断言留在各用例中。
function f_setupWorld(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
  return i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
}

/**
 * 场景：用户查看 atb 用法，确认终端命令安装方式。
 * 输入：【文件】真实仓库 CLI；Agent 执行 atb help。
 * 预期：用法正常输出；不再出现自研安装器三条命令；出现 npm install -g 安装指引。
 * 单号 REQ-20261116-001。
 */
test('SC-CLIBIN-02 用法不再宣传自研安装器并给出 npm install -g 指引', async function test_SC_CLIBIN_02_用法不再宣传自研安装器并给出npm_install_g指引(t) {
  // 输入：内存世界装配后，Agent 从终端执行 atb help
  const agent = f_setupWorld(t);
  const result = await agent.run(['help']);

  assert.equal(result.code, 0, `atb help 应正常退出：${result.err || result.out}`);
  assert.ok(result.out.includes('atb —— 智能体团队看板 CLI'), '应输出用法主体（基线：命令真实执行）');

  // 预期 1：自研安装器三条命令从用法中消失
  for (const token of ['cli install', 'cli uninstall', 'cli status']) {
    assert.equal(result.out.includes(token), false, `用法不应再宣传自研安装器命令：${token}`);
  }

  // 预期 2：用法给出 npm bin 声明配套的安装指引
  assert.equal(/npm install -g/.test(result.out), true, '用法应包含 npm install -g 安装指引');
});

/**
 * 场景：老用户按旧文档执行 atb cli install 安装终端命令。
 * 输入：【文件】目标目录 /mock/legacy-atb-bin 不存在（基线）；Agent 执行 atb cli install --to 该目录。
 * 预期：非零退出；输出迁移指引（含 npm install -g）；不创建符号链接，也不产生安装副作用目录。
 * 单号 REQ-20261116-001。
 */
test('SC-CLIBIN-03 旧安装入口零副作用并给迁移指引', async function test_SC_CLIBIN_03_旧安装入口零副作用并给迁移指引(t) {
  // 输入：内存世界装配，安装目标目录预检
  const agent = f_setupWorld(t);
  const targetDir = '/mock/legacy-atb-bin';
  assert.equal(liteFs.existsSync(targetDir), false, '安装目标目录应不存在（基线）');

  const result = await agent.run(['cli', 'install', '--to', targetDir]);

  // 预期 1：旧安装入口以非零退出失败
  assert.notEqual(result.code, 0, '退役后的 cli install 不应再以 0 退出码假装安装成功');
  // 预期 2：失败输出包含 npm install -g 迁移指引
  assert.equal(/npm install -g/.test(result.out + result.err), true, '失败输出应指引改用 npm install -g 安装');
  // 预期 3：不创建任何 atb 链接与安装副作用目录
  assert.equal(liteFs.existsSync(`${targetDir}/atb`), false, '不得在目标目录创建 atb 链接');
  assert.equal(liteFs.existsSync(targetDir), false, '不得留下安装副作用目录');
});

/**
 * 场景：老用户执行 atb cli uninstall / cli status 查询或卸载旧安装。
 * 输入：【文件】假 home 的 .local/bin 预置一个无关文件（非本插件链接）；Agent 依次执行两命令。
 * 预期：均非零退出并给 npm install -g 指引；既有无关文件不被触碰。
 * 单号 REQ-20261116-001。
 */
test('SC-CLIBIN-04 卸载与状态旧入口同样退役且不碰无关文件', async function test_SC_CLIBIN_04_卸载与状态旧入口同样退役且不碰无关文件(t) {
  // 输入：内存世界装配，假 home 候选目录预置无关文件
  const agent = f_setupWorld(t);
  liteOs.t_mock({ homedir: '/mock/home' });
  t.after(() => { liteOs.t_unmock(); });
  const foreignDir = '/mock/home/.local/bin';
  liteFs.mkdirSync(foreignDir, { recursive: true });
  liteFs.writeFileSync(`${foreignDir}/unrelated-tool`, '#!/bin/sh\n');

  for (const sub of ['uninstall', 'status']) {
    const result = await agent.run(['cli', sub]);

    // 预期 1：两个旧入口均非零退出并指引 npm install -g
    assert.notEqual(result.code, 0, `退役后的 cli ${sub} 不应以 0 退出码继续工作`);
    assert.equal(/npm install -g/.test(result.out + result.err), true, `cli ${sub} 失败输出应指引改用 npm install -g`);
  }

  // 预期 2：候选目录中的无关文件不被旧卸载逻辑触碰
  assert.equal(liteFs.readFileSync(`${foreignDir}/unrelated-tool`, 'utf8'), '#!/bin/sh\n', '无关文件内容应保持原样');
  assert.equal(liteFs.readdirSync(foreignDir).includes('atb'), false, '候选目录不应出现任何 atb 链接');
});

// ---------- SPEC-01 标准目录安装：npm install -g <本地源码目录> 的完整验收链 ----------
// 安装与运行均走模拟 npm/node 公共命令面（lite-cmd-node 命令集，经 mock-agent 导入即登记）：
// 真实源码根透传真实盘（exclude 只读），安装前缀、临时项目与错误包落内存卷。bin 生成后从
// 另一目录按命令名运行，由登记的本地命令分派真实 scripts/atb.mjs 完整执行（节点异步面）。
// 不 mock 自研业务：CLI 输出、条目读取与文件产物均为真实生产逻辑的结果。

const f_REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..'); // scripts/tests/bin/commands → 仓库根
const f_LITENVI_ROOT = path.dirname(fileURLToPath(new URL(import.meta.resolve('litenvi-node/lite-fs.mjs'))));
const f_ATB_PREFIX = '/mock/atb-prefix'; // 内存卷内的模拟 npm 全局安装前缀
const f_INSTALL_ENV = { PATH: `${f_ATB_PREFIX}/bin` }; // 安装生成命令的唯一寻址途径（真实 PATH 语义）
const f_TEMP_PROJECT = '/mock/temp-project'; // 另一临时看板项目（业务命令的执行目录）
const f_SEED_ID = 'REQ-20261116-101';
const f_SEED_TITLE = '目录安装验收样例条目';

// 私有：逐例装配安装世界（卷复位 + 虚拟子进程；不 mock liteProcess——bin 分派经当前执行
// 环境提供 argv/cwd 视图，与真实终端口径一致），断言留在各用例中。
function f_setupInstallWorld(t) {
  liteChildProcess.t_unmock();
  liteProcess.t_unmock();
  liteFs.t_unmock();
  liteFs.t_mock({ exclude: [f_REPO_ROOT, f_LITENVI_ROOT] });
  liteChildProcess.t_mock();
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
}

// 私有：在内存卷播种一个最小看板项目（条目文档 + 状态数据），供安装后的 atb show 读取。
function f_seedTempProject() {
  const dir = `${f_TEMP_PROJECT}/agent-team-board/data/requirements/${f_SEED_ID}`;
  liteFs.mkdirSync(dir, { recursive: true });
  liteFs.writeFileSync(`${dir}/README.md`, `# ${f_SEED_ID} ${f_SEED_TITLE}\n\n## 描述\n\n验证安装生成的 atb 命令能读取本条目。\n`);
  const status = {
    id: f_SEED_ID, type: 'requirement', title: f_SEED_TITLE, status: 'accepted', parent: null, owner: null,
    createdAt: '2026-11-25T00:00:00.000Z', updatedAt: '2026-11-25T00:00:00.000Z', agentCompletedAt: null, lastReport: null, history: [],
  };
  liteFs.mkdirSync(`${f_TEMP_PROJECT}/agent-team-board/runtime/status`, { recursive: true });
  liteFs.writeFileSync(`${f_TEMP_PROJECT}/agent-team-board/runtime/status/${f_SEED_ID}.json`, JSON.stringify(status));
  return status;
}

// 私有：从指定目录按命令名运行安装生成的 atb（异步 spawn——node 入口仅有异步执行面），
// 收集 stdout/stderr 与退出码；帮助与业务命令的完整生产逻辑经此入口驱动。
async function f_runAtb(argv, cwd) {
  const child = liteChildProcess.spawn('atb', argv, { cwd, env: f_INSTALL_ENV });
  let stdout = '', stderr = '';
  child.stdout.on('data', chunk => { stdout += chunk; });
  child.stderr.on('data', chunk => { stderr += chunk; });
  const code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); });
  return { code, stdout, stderr };
}

// 私有：对真实源码根执行模拟 npm 目录全局安装，返回同步结果（安装面为同步命令）。
function f_npmInstallAtb() {
  return liteChildProcess.spawnSync('npm', ['install', '-g', f_REPO_ROOT, '--prefix', f_ATB_PREFIX], { encoding: 'utf8' });
}

/**
 * 场景：用户在依赖已准备的本地源码目录执行 npm install -g，随后在别的目录使用 atb。
 * 输入：【文件】真实 ATB 源码根（exclude 透传）；内存卷另一目录与已播种的临时看板项目。
 * 预期：安装前命令不可寻址；安装退出 0 且以符号链接挂接源码（不复制源码）；跨目录 help 与
 * 临时项目 show 均为真实源码执行结果，show 返回播种条目的原始内容。
 * 单号 REQ-20261116-001（SPEC-01）。
 */
test('SC-CLIBIN-01 目录安装生成 atb 命令并跨目录执行真实源码', async function test_SC_CLIBIN_01_目录安装生成atb命令并跨目录执行真实源码(t) {
  f_setupInstallWorld(t);
  // 输入：另一目录与临时项目播种；安装前基线——命令不可寻址
  liteFs.mkdirSync('/mock/elsewhere', { recursive: true });
  f_seedTempProject();
  const before = liteChildProcess.spawnSync('atb', ['help'], { cwd: '/mock/elsewhere', env: f_INSTALL_ENV, encoding: 'utf8' });
  assert.equal(before.error?.code, 'ENOENT', '安装前 atb 命令应不可寻址（操作前基线）');

  // 真实入口操作：npm install -g <真实源码目录> --prefix <内存前缀>
  const install = f_npmInstallAtb();
  assert.equal(install.status, 0, `目录安装应成功：${install.stderr || install.stdout}`);

  // 预期 1：链接式安装——包目录符号链接直指源码根，bin/atb 为符号链接（源码零复制零改写）
  assert.equal(liteFs.readlinkSync(`${f_ATB_PREFIX}/lib/node_modules/agent-team-board`), f_REPO_ROOT, '包目录应是直指真实源码根的符号链接');
  assert.equal(liteFs.lstatSync(`${f_ATB_PREFIX}/bin/atb`).isSymbolicLink(), true, 'bin/atb 应以符号链接形式生成');

  // 预期 2：跨目录 help——另一目录按命令名运行，输出为真实 CLI 用法
  const help = await f_runAtb(['help'], '/mock/elsewhere');
  assert.equal(help.code, 0, `安装后的 atb help 应执行成功：${help.stderr}`);
  assert.ok(help.stdout.includes('atb —— 智能体团队看板 CLI'), 'help 应输出用法主体（真实源码执行证据）');
  assert.ok(help.stdout.includes('atb show <ID>'), 'help 应包含业务命令用法');

  // 预期 3：临时项目业务命令——show --json 返回播种条目的原始内容（数据保真）
  const show = await f_runAtb(['show', f_SEED_ID, '--json'], f_TEMP_PROJECT);
  assert.equal(show.code, 0, `临时项目内 atb show 应执行成功：${show.stderr}`);
  const detail = JSON.parse(show.stdout);
  assert.equal(detail.id, f_SEED_ID, '详情 id 应与播种数据一致');
  assert.equal(detail.title, f_SEED_TITLE, '详情标题应与播种数据一致');
  assert.equal(detail.status, 'accepted', '详情状态应与播种数据一致');
  assert.ok(detail.docs.includes('README.md'), '详情应列出条目文档');
  const commandLink = path.join(f_ATB_PREFIX, 'bin', 'atb');
  const target = liteFs.readlinkSync(commandLink);
  assert.equal(path.resolve(path.dirname(commandLink), target),
    path.join(f_ATB_PREFIX, 'lib', 'node_modules', 'agent-team-board', 'bin', 'atb'),
    '标准 npm 安装生成的全局命令应指向可执行的 Shell 启动器');
});

/**
 * 场景：用户升级或卸载时执行 npm uninstall -g agent-team-board。
 * 输入：【文件】已安装的模拟前缀（含无关命令文件）；另一目录与临时项目播种数据。
 * 预期：卸载退出 0 并只清理本包产物；卸载后命令失效（ENOENT）；无关命令、真实源码与
 * 临时项目数据保持不变。
 * 单号 REQ-20261116-001（SPEC-01）。
 */
test('SC-CLIBIN-05 卸载后命令失效且源码与项目数据保持不变', function test_SC_CLIBIN_05_卸载后命令失效且源码与项目数据保持不变(t) {
  f_setupInstallWorld(t);
  // 输入：安装 + 预置无关命令文件（卸载只清理本包产物的对照物）
  liteFs.mkdirSync('/mock/elsewhere', { recursive: true });
  f_seedTempProject();
  liteFs.mkdirSync(`${f_ATB_PREFIX}/bin`, { recursive: true });
  liteFs.writeFileSync(`${f_ATB_PREFIX}/bin/unrelated-tool`, '#!/bin/sh\n');
  assert.equal(f_npmInstallAtb().status, 0, '前置目录安装应成功');

  // 真实入口操作：npm uninstall -g agent-team-board
  const uninstall = liteChildProcess.spawnSync('npm', ['uninstall', '-g', 'agent-team-board', '--prefix', f_ATB_PREFIX], { encoding: 'utf8' });
  assert.equal(uninstall.status, 0, `卸载应成功：${uninstall.stderr}`);

  // 预期 1：本包产物清理，命令失效
  assert.equal(liteFs.existsSync(`${f_ATB_PREFIX}/lib/node_modules/agent-team-board`), false, '包目录应被清理');
  assert.equal(liteFs.existsSync(`${f_ATB_PREFIX}/bin/atb`), false, 'atb 命令链接应被清理');
  const after = liteChildProcess.spawnSync('atb', ['help'], { cwd: '/mock/elsewhere', env: f_INSTALL_ENV, encoding: 'utf8' });
  assert.equal(after.error?.code, 'ENOENT', '卸载后 atb 命令应失效');

  // 预期 2：无关命令、真实源码与临时项目数据保持不变
  assert.equal(liteFs.readFileSync(`${f_ATB_PREFIX}/bin/unrelated-tool`, 'utf8'), '#!/bin/sh\n', '卸载不得删除无关命令');
  assert.equal(liteFs.existsSync(path.join(f_REPO_ROOT, 'scripts', 'atb.mjs')), true, '卸载不得删除真实源码');
  const reread = JSON.parse(liteFs.readFileSync(`${f_TEMP_PROJECT}/agent-team-board/runtime/status/${f_SEED_ID}.json`, 'utf8'));
  assert.equal(reread.title, f_SEED_TITLE, '卸载不得触碰临时项目数据');
});

/**
 * 场景：依赖未在源码目录准备、或安装目标不在可写域时执行 npm install -g。
 * 输入：【文件】声明缺失依赖的本地包（bin 入口齐备但 node_modules 无 missing-dep）。
 * 预期：两种失败均非零退出并保留 npm 原始错误，不伪报成功；不生成任何命令链接或包目录。
 * 单号 REQ-20261116-001（SPEC-01 异常流程）。
 */
test('SC-CLIBIN-06 依赖未准备或目标不可写的安装明确失败且零副作用', function test_SC_CLIBIN_06_依赖未准备或目标不可写的安装明确失败且零副作用(t) {
  f_setupInstallWorld(t);
  // 输入：播种缺依赖的本地包（依赖未准备）
  liteFs.mkdirSync('/mock/pkg-unprepared', { recursive: true });
  liteFs.writeFileSync('/mock/pkg-unprepared/package.json', JSON.stringify({
    name: 'unprepared-demo', version: '1.0.0', bin: { 'unprepared-demo': 'cli.mjs' }, dependencies: { 'missing-dep': '^1.0.0' },
  }));
  liteFs.writeFileSync('/mock/pkg-unprepared/cli.mjs', '#!/usr/bin/env node\n');

  // 预期 1：依赖未准备——非零退出、错误信息保留、零产物
  const failed = liteChildProcess.spawnSync('npm', ['install', '-g', '/mock/pkg-unprepared', '--prefix', f_ATB_PREFIX], { encoding: 'utf8' });
  assert.notEqual(failed.status, 0, '依赖未准备的安装不得以 0 退出码伪报成功');
  assert.ok(failed.stderr.includes('missing-dep'), `失败输出应保留依赖错误：${failed.stderr}`);
  assert.equal(liteFs.existsSync(`${f_ATB_PREFIX}/bin/unprepared-demo`), false, '失败安装不得生成命令链接');
  assert.equal(liteFs.existsSync(`${f_ATB_PREFIX}/lib/node_modules/unprepared-demo`), false, '失败安装不得生成包目录');

  // 预期 2：目标不在可写域（模拟环境的写权限等价边界）——同样明确失败且无产物
  const denied = liteChildProcess.spawnSync('npm', ['install', '-g', '/mock/pkg-unprepared', '--prefix', '/not-memory-prefix'], { encoding: 'utf8' });
  assert.notEqual(denied.status, 0, '不可写目标的安装不得以 0 退出码伪报成功');
  assert.ok(denied.stderr.length > 0, '失败应保留 npm 原始错误输出');
  assert.equal(liteFs.existsSync('/not-memory-prefix'), false, '不可写目标不得遗留任何产物');
});
