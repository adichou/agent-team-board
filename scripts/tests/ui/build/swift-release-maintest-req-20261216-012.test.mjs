// REQ-20261216-012 统一接入 ATB 各测试场景的 Swift V1/V2 执行与覆盖率：发布前验证按 main 隔离
// 工作树实际检出的清单判定模式（SPEC-08）。本用例为开发阶段补齐的写出即绿用例（不属分析轮红灯
// 登记，见条目 test-cases.md SPEC-08 的豁免说明）：经真实发布链（lite 链：lite-board 装配 +
// /api/build-publish/from-build 与 /start 真实接口驱动十三步动作清单）验证——项目同时携带
// package.json（版本核对与打包路径不变）与两依赖齐备的 Package.swift 时，main-test 步在 main
// 隔离工作树按实际清单判 V2 并执行 swift package --disable-sandbox atb-lintest（不做 npm 依赖
// 安装），判定模式与执行命令随运行记录留痕。swift / npm 在外部命令边界装配输出与退出码，
// 命令账本（argv、cwd）作路由观测面；模式判定、命令构造与运行记录落账为 ATB 真实实现。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openBoard, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_VERSION = { id: 'BLD-20261008-001', name: '示例版本', status: 'draft', version: '2.0.2', items: [{ itemId: 'REQ-20261001-001', commits: ['01'.repeat(20)], title: '需求 1' }] };
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_PKG_FILE = `${i_PROJECT_ROOT}/package.json`;
const f_LOCK_FILE = `${i_PROJECT_ROOT}/package-lock.json`;
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md'];

// package.json 与锁文件（版本核对、dev 全量测试与打包路径沿 npm 口径不变）。
const f_manifest = (version) => `${JSON.stringify({ name: 'release-demo', version, private: true, scripts: { test: 'node --test "tests/**/*.test.mjs"' } }, null, 2)}\n`;
const f_lock = (version) => `${JSON.stringify({ name: 'release-demo', version, lockfileVersion: 3, requires: true, packages: { '': { name: 'release-demo', version } } }, null, 2)}\n`;

// 两依赖齐备的 Package.swift（Swift V2 判定依据）：litenvi-swift 依赖 + atb-lintest 命令插件。
const f_PACKAGE_BOTH = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "ReleaseSwift",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    targets: [',
  '        .testTarget(name: "ReleaseTests", dependencies: [])',
  '        ,.plugin(name: "ATBLintest", capability: .command(intent: .custom(verb: "atb-lintest", description: "运行测试和静态检查")))',
  '    ]',
  ')',
].join('\n');

// npm test 全部通过时的 TAP 输出（dev-test 步沿 npm 口径执行）。
const f_TAP_PASS = [
  '> release-demo@2.0.2 test',
  '> node --test "tests/**/*.test.mjs"',
  '',
  'TAP version 13',
  'ok 1 - 用例 1',
  '1..1',
  '# tests 1',
  '# pass 1',
  '# fail 0',
].join('\n');

// swift 命令替身：V2 全量命令（swift package --disable-sandbox atb-lintest）装配为通过并记入
// 账本（argv、cwd）；其余 swift 调用按失败回答，便于暴露意外发起的命令形态。
function f_installSwift(calls) {
  mgr.t_defineUserCommand('swift', {
    i_runSync(argv, ctx) {
      calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
      if (argv[0] === 'package' && argv.includes('atb-lintest')) return { status: 0, stdout: '✔ Test run with 2 tests passed after 0.001 seconds\n', stderr: '' };
      return { status: 1, stdout: '', stderr: '样例世界只装配了 swift package --disable-sandbox atb-lintest\n' };
    },
    i_run(argv, ctx, proc) {
      calls.push({ argv: [...argv], cwd: String(ctx?.options?.cwd ?? '') });
      if (argv[0] === 'package' && argv.includes('atb-lintest')) {
        proc.stdout.write('✔ Test run with 2 tests passed after 0.001 seconds\n');
        proc.emit('exit', 0, null);
        proc.emit('close', 0, null);
        return;
      }
      proc.stderr?.write('样例世界只装配了 swift package --disable-sandbox atb-lintest\n');
      proc.emit('exit', 1, null);
      proc.emit('close', 1, null);
    },
  });
}

// 装配：六份发布文档、版本计划（2.0.2）与已合入条目种子；package.json / package-lock.json /
// Package.swift（两依赖齐备）提交进 main，dev 指向同一提交并检出；npm test / view 按脚本回包，
// swift 按 V2 全量命令回包，git 推送挂测试远端；pack / publish 交给环境内建实现（本地版本包模式）。
async function f_openPublish(t) {
  let remote = null;
  const swiftCalls = [];
  const f = await i_openBoard(t, { git: false, seed(fs) {
    for (const name of f_DOCS) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}/version.json`, JSON.stringify(f_VERSION));
    fs.mkdirSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001/README.md`, '# REQ-20261001-001 需求 1\n\n## 描述\n\n示例需求。\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/runtime/status/REQ-20261001-001.json`, JSON.stringify(i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T09:00:00.000Z' })));
  }, async setup(env) {
    remote = i_createPublishRemote({});
    t.after(i_installPublishRemote(remote));
    const npm = mgr.command('npm');
    t.after(() => npm.t_onRun(null));
    npm.t_onRun(async (call) => {
      const [action, name] = call.argv;
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      if (action === 'view') {
        const target = String(call.argv[1] || '');
        if (target.includes(`@${f_VERSION.version}`)) return { status: 1, stdout: '', stderr: 'npm error code E404' };
        return { status: 0, stdout: '1.0.0\n1.2.2\n', stderr: '' };
      }
      if (action === 'test' || (action === 'run' && name === 'test')) return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      return undefined;
    });
    env.fs.writeTextFile(f_PKG_FILE, f_manifest(f_VERSION.version));
    env.fs.writeTextFile(f_LOCK_FILE, f_lock(f_VERSION.version));
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/Package.swift`, f_PACKAGE_BOTH);
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_DOCS, 'package.json', 'package-lock.json', 'Package.swift']).status, 0, '夹具文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261001-001']).status, 0, '夹具应实际提交');
    const hash = env.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
    f_installSwift(swiftCalls);
  } });
  f.remote = remote;
  f.swiftCalls = swiftCalls;
  return f;
}

// 私有：读取发布运行记录（run.json 落盘事实；缺失返回 null）。
function f_readRun(runId) {
  try {
    return JSON.parse(liteFs.readFileSync(`${f_RUNS_ROOT}/${runId}/run.json`, 'utf8'));
  } catch (error) {
    assert.equal(error?.code, 'ENOENT', `读取运行记录失败：${error?.message}`);
    return null;
  }
}

// 私有：等待运行收尾（succeeded / failed / canceled 任一终态）。
async function f_waitRunFinished(http, runId) {
  await expect.poll(() => {
    const run = f_readRun(runId);
    return run ? run.status : 'missing';
  }, { timeout: 30_000, message: '发布运行应收尾（进入 succeeded / failed / canceled）' }).toMatch(/^(succeeded|failed|canceled)$/);
  return f_readRun(runId);
}

/**
 * 场景：SC-12 发布前验证在 main 隔离工作树按实际检出的清单判定 Swift 执行模式（开发阶段补齐的
 * 写出即绿用例，SPEC-08）。
 * 输入：【文件】项目同时携带 package.json 2.0.2 / 锁文件（npm 打包与版本核对路径不变）和两依赖
 * 齐备的 Package.swift，已提交进 main，dev 指向同一提交；【接口】创建发布运行并直接启动（十三步
 * 动作清单真实执行到 main-test 步）；【命令】npm test 装配为通过（dev-test 步），swift 的 V2 全量
 * 命令装配为通过。
 * 预期 1：发布成功（main-test 步不因 Package.swift 存在而走 npm 路径失败）；预期 2：main-test 步
 * 的运行记录按隔离工作树实际清单判 V2——mode 'v2'、command 'swift package --disable-sandbox
 * atb-lintest'、status 'passed'；预期 3：swift 调用恰为该 V2 全量命令形态、在 main 隔离工作树
 * （.atb-main-test 下）执行，且全程未发起 swift test。
 * 单号：REQ-20261216-012（SPEC-08）。
 */
test('SC-12 发布前验证按 main 隔离工作树清单判定模式', async function testReleaseMainTestUsesSwiftMode(t) {
  const f = await f_openPublish(t);
  // 输入：创建发布运行并直接启动（新契约：不再有独立检查与二次确认）
  const created = await f.environment.http.request('POST', '/api/build-publish/from-build', { bldId: f_VERSION.id, version: f_VERSION.version });
  assert.equal(created.status, 200, `应能从版本计划创建发布运行，实得：${created.status} ${JSON.stringify(created.json)}`);
  const runId = created.json?.run?.id;
  assert.ok(runId, `应返回发布运行编号，实得：${JSON.stringify(created.json)}`);
  const started = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(String(runId))}/start`, {});
  assert.equal(started.status, 200, `点发布应直接启动动作清单，实得：${started.status} ${JSON.stringify(started.json)}`);
  // 预期 1：发布成功（main-test 步按 Swift 通路真实通过）
  const run = await f_waitRunFinished(f.environment.http, String(runId));
  assert.equal(run?.status, 'succeeded', `携带 Package.swift 的项目应发布成功，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  // 预期 2：main-test 步留痕按隔离工作树实际清单判定的模式与命令
  const mainTest = run?.mainTest || {};
  assert.equal(mainTest.mode, 'v2', `main 全量测试应按工作树清单判 V2：${JSON.stringify(mainTest)?.slice(0, 400)}`);
  assert.equal(mainTest.command, 'swift package --disable-sandbox atb-lintest', `留痕应记录真实执行命令：${JSON.stringify(mainTest)?.slice(0, 400)}`);
  assert.equal(mainTest.status, 'passed', `main 全量测试应按真实结果留痕通过：${JSON.stringify(mainTest)?.slice(0, 400)}`);
  // 预期 3：swift 调用为 V2 全量命令形态、在 main 隔离工作树执行，且无 swift test
  const lintest = f.swiftCalls.filter((c) => c.argv[0] === 'package' && c.argv.includes('atb-lintest'));
  assert.ok(lintest.length >= 1, `main 全量测试应发起 V2 全量命令：${JSON.stringify(f.swiftCalls)}`);
  assert.deepEqual(lintest[0].argv, ['package', '--disable-sandbox', 'atb-lintest'], `V2 全量命令形态应为约定形态：${JSON.stringify(lintest[0].argv)}`);
  assert.ok(lintest.every((c) => String(c.cwd).includes('.atb-main-test')), `V2 全量命令应在 main 隔离工作树执行：${JSON.stringify(f.swiftCalls.map((c) => c.cwd))}`);
  assert.equal(f.swiftCalls.filter((c) => c.argv[0] === 'test').length, 0, `SwiftPM 项目发布前验证不得执行 swift test：${JSON.stringify(f.swiftCalls)}`);
});
