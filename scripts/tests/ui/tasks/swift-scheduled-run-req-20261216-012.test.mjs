// REQ-20261216-012 统一接入 ATB 各测试场景的 Swift V1/V2 执行与覆盖率：定时测试对 SwiftPM 项目按
// 模式发起 Swift 命令（SPEC-07）。入口为真实页面与生产前后端（lite 链：lite-board 装配 +
// /api/cron-tasks 创建与运行路由）；swift 在外部命令边界装配输出与退出码，命令账本（argv、cwd）
// 作路由观测面；阶段编排、结论落账为 ATB 真实实现。覆盖面：无 npm 脚本的 SwiftPM 项目可创建并
// 运行定时测试，静态检查与覆盖率测试按 V1 发起 swift 命令（SC-07，登记红灯）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openBoard, i_boardData, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

const f_PROJECT_Q = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;

// 只声明 litenvi-swift 的清单（Swift V1）；项目不写 package.json（无 npm 脚本可依赖）。
const f_PACKAGE_LITENVI = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    targets: [',
  '        .testTarget(name: "ExampleTests", dependencies: [], path: "Tests")',
  '    ]',
  ')',
].join('\n');

// swift 命令替身：build 与 test --enable-code-coverage 返回通过；账本（argv、cwd）作路由观测面。
function f_installSwift(calls) {
  mgr.t_defineUserCommand('swift', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '样例世界只装配了 swift build / swift test --enable-code-coverage\n' }),
    i_run(argv, ctx, proc) {
      calls.push({ argv: [...argv], cwd: String(ctx?.options?.cwd ?? '') });
      const expected = (argv[0] === 'build') || (argv[0] === 'test' && argv.includes('--enable-code-coverage'));
      if (expected) {
        if (argv[0] === 'test') proc.stdout.write('✔ Test testSave passed after 0.001 seconds\n✔ Test run with 1 test passed after 0.001 seconds\n');
        proc.emit('exit', 0, null);
        proc.emit('close', 0, null);
        return;
      }
      proc.stderr?.write('样例世界只装配了 swift build / swift test --enable-code-coverage\n');
      proc.emit('exit', 1, null);
      proc.emit('close', 1, null);
    },
  });
}

// 私有：读取定时运行账本（轮询面：运行落账异步，读取失败按 null 交给 expect.poll 重试）。
const f_lastCronRun = (f) => {
  try {
    const ledger = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/cron/runs.json`));
    return Array.isArray(ledger.runs) && ledger.runs.length ? ledger.runs.at(-1) : null;
  } catch {
    return null;
  }
};

/**
 * 场景：SC-07 SwiftPM 项目创建并运行定时测试，静态检查与覆盖率测试按 V1 发起 swift 命令。
 * 输入：【文件】只声明 litenvi-swift 的清单、项目无 package.json（无 npm 脚本）；【接口】POST
 * /api/cron-tasks 创建任务、POST /api/cron-tasks/<id>/run 触发一轮；【命令】swift build 与
 * swift test --enable-code-coverage 装配为通过。
 * 预期 1：任务创建成功（修复前要求 npm 脚本返回 409 → 断言红灯）；预期 2：一轮运行发起 swift build
 * （静态检查段）与 swift test --enable-code-coverage（覆盖率测试段），均在项目根执行；预期 3：运行
 * 结论按真实退出码落账为通过（既有定时任务口径：通过轮账本 status 'ok'）。
 * 单号：REQ-20261216-012（SPEC-07）。
 */
test('SC-07 定时测试按 V1 发起 swift 命令', async function testScheduledRunIssuesSwiftCommands(t) {
  const swiftCalls = [];
  const f = await i_openBoard(t, i_boardData({
    items: [],
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, f_PACKAGE_LITENVI);
    },
    setup() { f_installSwift(swiftCalls); },
  }));
  // 输入：创建定时任务
  const created = await f.environment.http.request('POST', `/api/cron-tasks${f_PROJECT_Q}`, { name: 'swift-定时测试', cron: '0 3 * * *', enabled: true });
  // 预期 1：SwiftPM 项目无需 npm 脚本即可创建（修复前 409 缺脚本 → 断言红灯）
  assert.equal(created.status, 201, `SwiftPM 项目应可创建定时测试：${JSON.stringify(created.json)}`);
  const taskId = created.json?.task?.id;
  assert.ok(taskId, `创建响应应带任务 id：${JSON.stringify(created.json)}`);
  // 输入：触发一轮运行
  const run = await f.environment.http.request('POST', `/api/cron-tasks/${encodeURIComponent(String(taskId))}/run${f_PROJECT_Q}`, {});
  assert.equal(run.status, 200, `定时测试应可触发：${JSON.stringify(run.json)}`);
  // 预期 2：静态检查与覆盖率测试按 V1 发起 swift 命令
  await expect.poll(() => f_lastCronRun(f)?.status, { timeout: 30_000, message: '定时运行应落定' }).not.toBe('running');
  const buildCalls = swiftCalls.filter((c) => c.argv[0] === 'build');
  const coverageCalls = swiftCalls.filter((c) => c.argv[0] === 'test' && c.argv.includes('--enable-code-coverage'));
  assert.ok(buildCalls.length >= 1, `静态检查段应发起 swift build：${JSON.stringify(swiftCalls)}`);
  assert.ok(coverageCalls.length >= 1, `覆盖率测试段应发起 swift test --enable-code-coverage：${JSON.stringify(swiftCalls)}`);
  assert.ok(swiftCalls.every((c) => c.cwd === i_PROJECT_ROOT), `swift 命令应在项目根执行：${JSON.stringify(swiftCalls.map((c) => c.cwd))}`);
  // 预期 3：运行结论按真实退出码按既有定时任务口径落账为通过（轮账本 status 'ok'；'passed' 仅用于 stages 阶段记录）
  const record = f_lastCronRun(f);
  assert.equal(record?.status, 'ok', `定时运行应按既有口径落账通过（status 'ok'）：${JSON.stringify(record)?.slice(0, 400)}`);
});
