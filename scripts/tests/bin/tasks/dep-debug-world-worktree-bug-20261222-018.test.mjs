// BUG-20261222-018 既有依赖库调试用例在条目工作区布局下无法装配测试环境（fs 排除缺
// i_dependencyExcludeRoots）：依赖调试系列用例文件（dep-debug-cli-req-20261216-004、
// dep-debug-disk-truth-bug-20261217-027、dep-debug-batch-apply-bug-20261217-022、
// dep-debug-off-link-bug-20261217-020、mergeback-depdebug-restore-bug-20261218-005）的世界
// 装配自建 fs.t_mock 排除清单，只排除仓库根与 litenvi，未带工作区依赖排除（i_dependencyExcludeRoots，
// BUG-20261221-012）。条目工作区布局下 npm 依赖在存放根共享 node_modules 链接里，链接不在排除
// 清单内就被内存卷遮住，mock agent 首条命令的内置 npm 依赖就绪检查即报「npm 依赖未准备：
// cron-parser」，用例代码尚未执行。本文件按同批文件的自建装配形态（修复前的清单形态）聚焦验证
// 装配行为：条目工作区布局下自建排除清单补上依赖排除后，依赖调试世界可装配、命令可执行；
// 主仓布局下依赖排除为空数组、行为不变。
// 修复动作：本文件与上述 5 个文件的 fs.t_mock 排除清单各补 i_dependencyExcludeRoots()（同
// BUG-20261221-012 修复形态），业务断言不变（见条目 test-cases.md 与 design.md）。世界装配与
// 收尾写在文件内 f_world helper（同受影响 5 文件形态，2026-12-23 修订），用例体只留业务断言。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_dependencyExcludeRoots } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));

// 私有：装配依赖调试形态的独立项目世界并返回 Agent 与世界路径（装配与收尾在用例外完成，不含
// 断言；同受影响 5 文件的 f_world helper 形态）——fs.t_mock 自建排除清单（本单修复动作：接线
// i_dependencyExcludeRoots）、命令替身、看板目录骨架、package.json 依赖声明、父目录同名开发
// 目录、任务设置残留记录与 npm 安装态 node_modules。
function f_world(t) {
  // 先交还可能残留的上一卷再建新卷（未 mock 时为安全空操作）——lite-fs 内存实现未覆盖
  // mkdtempSync，上一卷未交还就建卷会报「未覆盖根内操作」。
  fs.t_unmock();
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-dep-debug-world-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const f_LIBS_DIR = `${f_ROOT}-libs`;
  t.after(() => {
    fs.rmSync(f_ROOT, { recursive: true, force: true });
    fs.rmSync(f_LIBS_DIR, { recursive: true, force: true });
    mgr.command('git').t_onRun(null);
    mgr.command('node').t_onRun(null);
    mgr.command('npm').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
  });
  // 排除清单附存放根依赖链接（i_dependencyExcludeRoots，BUG-20261222-018）：工作区布局下依赖
  // 在存放根 node_modules 链接里，清单不含该链接会被内存卷遮住，依赖检查误报缺失。
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs'))), ...i_dependencyExcludeRoots()] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', dependencies: { 'demo-lib': '1.0.0' } }, null, 2)}\n`);
  fs.mkdirSync(`${f_LIBS_DIR}/demo-lib`, { recursive: true });
  fs.writeFileSync(`${f_LIBS_DIR}/demo-lib/package.json`, JSON.stringify({ name: 'demo-lib', version: '1.0.0' }));
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ depDebug: { parentDir: f_LIBS_DIR, deps: { 'demo-lib': true } } }));
  fs.mkdirSync(`${f_ROOT}/node_modules`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/node_modules/demo-lib`, { recursive: true });
  fs.writeFileSync(`${f_ROOT}/node_modules/demo-lib/package.json`, JSON.stringify({ name: 'demo-lib', version: '1.0.0' }));
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), f_ROOT, f_LIBS_DIR };
}

// 私有：断言消息里只放可打印净化后的输出尾部（CLI 报错原文含控制字节会卡报告器，同既有用例口径）。
function f_tail(value) {
  return String(value ?? '').replace(/[^\x20-\x7e\u4e00-\u9fff]/g, ' ').trim().slice(0, 200);
}

/** 场景：条目工作区布局下，自建排除清单的依赖调试世界能解析存放根链接里的已装依赖并执行命令
 * （EXPECT-01）。实现前红灯：排除清单只有仓库根与 litenvi（同依赖调试系列用例文件的现行形态），
 * 存放根共享 node_modules 链接被内存卷遮住，首条命令的内置 npm 依赖就绪检查报「npm 依赖未准备」
 * 并在「装配不应拒绝」断言处失败。
 * 输入：f_world 装配的内存卷世界——项目根 package.json 声明 demo-lib 依赖，node_modules/demo-lib
 * 为 npm 安装普通目录；任务设置 deps['demo-lib']=true（残留记录）；fs.t_mock 排除清单同依赖调试
 * 系列用例文件的本单接线形态（仓库根 + litenvi + i_dependencyExcludeRoots）。
 * 操作：模拟 Agent 终端执行 atb deps list --json。
 * 预期：装配不因依赖检查拒绝，命令成功且依赖识别结果正确（分项见预期 1-3）。
 * 预期 1：装配与启动不抛错（内置 npm 依赖就绪检查能沿存放根链接解析已装依赖）。
 * 预期 2：命令成功（退出码 0）且输出可解析 JSON。
 * 预期 3：deps 恰为 demo-lib 一项，识别到开发目录；磁盘为普通目录时 debug 报 false。
 * 单号：BUG-20261222-018（EXPECT-01）
 */
test('SC-01 条目工作区布局下依赖调试世界可装配并执行命令', async function testDepDebugWorldAssemblesInWorktree(t) {
  // 输入：f_world helper 装配依赖调试形态世界（装配与收尾在用例外，同受影响 5 文件形态）
  const { agent, f_LIBS_DIR } = f_world(t);

  // 预期 1：装配与启动不抛错（实现前红灯：依赖链接被内存卷遮住，内置 npm 依赖就绪检查抛
  // 「lite-cmd-node：npm 依赖未准备：cron-parser」，在「不应拒绝」断言处失败）
  let result;
  await assert.doesNotReject(async () => {
    result = await agent.run(['deps', 'list', '--json']);
  }, '依赖调试世界在条目工作区布局下应能解析存放根链接里的已装依赖并启动命令');

  // 预期 2：命令成功且输出 JSON
  assert.equal(result.code, 0, `atb deps list --json 应成功：${f_tail(result.err || result.out)}`);
  const view = JSON.parse(result.out.trim());

  // 预期 3：按磁盘实际形态识别（残留记录不影响 debug 显示），业务在装配好的世界里真实执行
  assert.deepEqual(view.deps, [
    { name: 'demo-lib', stack: 'node', devDir: `${f_LIBS_DIR}/demo-lib`, debug: false },
  ], `依赖清单应识别 demo-lib 且 debug 为 false，实得：${JSON.stringify(view.deps)}`);
});
