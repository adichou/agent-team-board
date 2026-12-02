// 隐藏模块下线（REQ-20261201-005）命令行黑盒用例：atb 只为已隐藏模块服务的 oncall（工单）
// 与 disc（讨论）子命令删除后，应按未知命令报错退出；发布包白名单目录里只为隐藏模块服务
// 的文件也应一并消失（npm pack 的 files 白名单整目录收进 scripts/lib 与 scripts/web，
// 白名单目录里的文件不复存在即发布产物不再携带它们）。
// 当前两个子命令仍可执行（空看板列表正常返回退出码 0）、模块文件仍在仓库里，用例在分析
// 阶段登记为红灯，开发删除子命令与模块文件后跑绿。
// 命令经 npm 标准安装获得 package.json bin 声明的 atb 命令后驱动（对齐 cli-bin 用例装配），
// 项目数据只落内存卷。release-apple.mjs 的 App Store Connect 工具函数按规格迁给内测流程
// 继续使用，不在产物删除清单。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installNode } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';

const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-hidden-modules-cli-')));
const f_ROOT = path.join(f_TEMP, 'project'); // 内存卷里的最小看板项目（执行目录）
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url)); // scripts/tests/bin/commands → 仓库根
after(() => { fs.t_unmock(); fs.rmSync(f_TEMP, { recursive: true, force: true }); });

// 只为已隐藏模块服务的文件（全部位于发布包白名单目录 scripts/web、scripts/lib 内）。
const f_MODULE_FILES = [
  'scripts/web/oncall.js',
  'scripts/web/marketing.js',
  'scripts/web/release.js',
  'scripts/web/req-disc.js',
  'scripts/web/wunderbaum.umd.min.js',
  'scripts/web/wunderbaum.css',
  'scripts/web/actions/files.mjs',
  'scripts/web/actions/marketing.mjs',
  'scripts/web/actions/release.mjs',
  'scripts/web/actions/discussion.mjs',
  'scripts/web/actions/reqDiscussion.mjs',
  'scripts/lib/oncall-store.mjs',
  'scripts/lib/marketing-store.mjs',
  'scripts/lib/release-store.mjs',
  'scripts/lib/release-git.mjs',
  'scripts/lib/product-release-git.mjs',
  'scripts/lib/product-release-pipeline.mjs',
  'scripts/lib/product-release-store.mjs',
  'scripts/lib/growth-store.mjs',
];

// 私有：经安装生成的 atb 命令运行子命令，收集输出与退出码（对齐 cli-bin 用例的驱动形态）。
async function f_runAtb(args, cwd) {
  const bin = path.join('/mock/atb-test-install', 'bin');
  const task = child.spawn('atb', args, { cwd, env: { PATH: bin + path.delimiter + process.env.PATH } });
  let stdout = '', stderr = '';
  task.stdout.on('data', chunk => { stdout += chunk; });
  task.stderr.on('data', chunk => { stderr += chunk; });
  const closed = await child.waitForClose(task);
  return { code: closed.code, stdout, stderr };
}

/** 场景：只为隐藏模块服务的 atb 子命令与发布包白名单内的模块文件删除。
 * 输入：【文件】内存卷最小看板项目；【命令行】经安装的 atb 分别执行 oncall list 与 disc list；
 * 【文件】仓库白名单目录 scripts/web、scripts/lib 内的隐藏模块文件清单。
 * 预期：①两条命令均以退出码 1 失败并提示未知命令（删除前正常列出空数据、退出码 0，红灯登记）；
 * ②白名单目录内的模块文件清单全部不复存在（删除前文件都在，红灯登记）。
 * 单号：REQ-20261201-005。 */
test('SC-HIDDEN-CLI-01 工单与讨论子命令及模块文件删除', async function test_SC_HIDDEN_CLI_01_工单与讨论子命令及模块文件删除(t) {
  // 装配：内存卷 + 虚拟子进程，声明命令 atb 经 npm 安装进内存前缀
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installNode();
  t_installOs();
  t.after(() => { child.t_unmock(); fs.t_unmock(); });
  i_installedAtbEnv();
  for (const dir of ['agent-team-board/data/requirements', 'agent-team-board/data/bugs', 'agent-team-board/runtime/status']) {
    fs.mkdirSync(path.join(f_ROOT, dir), { recursive: true });
  }
  // 输入：① 工单子命令列表
  const oncall = await f_runAtb(['oncall', 'list'], f_ROOT);
  // 预期 1：未知命令失败（删除前退出码为 0，断言不成立形成红灯）
  assert.equal(oncall.code, 1, 'atb oncall list 应按未知命令失败（退出码 1）');
  assert.match(oncall.stderr, /未知命令/, 'atb oncall list 应提示未知命令');
  // 输入：② 讨论子命令列表
  const disc = await f_runAtb(['disc', 'list'], f_ROOT);
  // 预期 2：未知命令失败
  assert.equal(disc.code, 1, 'atb disc list 应按未知命令失败（退出码 1）');
  assert.match(disc.stderr, /未知命令/, 'atb disc list 应提示未知命令');
  // 输入：③ 仓库发布包白名单目录内的隐藏模块文件清单
  fs.t_unmock(); // 产物核对读真实仓库文件：先解除内存卷装配
  // 预期 3：白名单目录内不再有只为隐藏模块服务的文件（npm pack 产物因此不含它们）
  for (const rel of f_MODULE_FILES) {
    assert.equal(fs.existsSync(path.join(f_REPOSITORY, rel)), false, `发布包白名单目录内不应再有隐藏模块文件：${rel}`);
  }
});
