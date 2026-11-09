// REQ-20261107-001：供覆盖率页签端到端归属验证的真实测试源码（.fixture.mjs 不被全量测试
// 命令自动发现；经条目 test-cases.md 的 code-ref 引用由覆盖率命令执行——直接在真实仓库
// 跑或复制进临时项目均可：仓库根优先按自身位置推得，临时项目内经装配端输入通道获取）。
// 测试体内经 lite-cmd-eslint 跑一次真实项目配置检查——配置的 lint-rules import 为真实路径，
// 规则模块由 Node 原生加载，V8 直接按真实源码归集覆盖率。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import realFs from 'node:fs';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { t_install } from 'litenvi-node/lite-cmd-eslint.mjs';
import { t_seedNativeConfig, t_runEslint, t_cleanupNativeConfigs } from '../../lint/native-eslint-fixture.mjs';

// 私有：真实仓库根——本文件位于真实仓库时按位置上溯推得（直跑 / 复制源均为本仓库路径）；
// 复制进临时项目（无 lint-rules）时经装配端 BroadcastChannel 输入通道获取。
const f_ownRoot = path.resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const f_repositoryRoot = realFs.existsSync(path.join(f_ownRoot, 'lint-rules', 'prefix-boundary.mjs'))
  ? f_ownRoot
  : await new Promise(resolve => {
      const channel = new BroadcastChannel(`atb-case-inputs:${process.cwd()}`);
      const request = crypto.randomUUID();
      channel.onmessage = function f_receive(event) {
        if (event.data.id === request) { channel.close(); resolve(event.data.repositoryRoot); }
      };
      channel.postMessage({ type: 'inputs', id: request });
    });

/**
 * 场景：真实项目配置按真实路径加载自研规则并对受管文件执行检查（覆盖率归属夹具）。
 * 输入：【文件】内存卷项目装入真实 eslint.config.mjs（lint-rules import 改写为真实仓库
 * 绝对路径，规则不复制卷内副本）；scripts/lib/entry.mjs 为合法基线。
 * 预期：内存 eslint 命令成功加载配置与全部真实规则模块（无 fatal / 启动失败），合法基线
 * 零诊断退出 0——规则模块已按真实源码路径执行，供宿主覆盖率运行归集归属。
 * 单号：REQ-20261107-001
 */
test('覆盖率归属夹具真实配置加载执行', async function testCoverageRuleFixtureRunsRealConfig() {
  // 输入：【文件】内存卷项目装入真实 eslint.config.mjs（lint-rules import 为真实仓库绝对
  // 路径，规则不复制卷内副本）；scripts/lib/entry.mjs 为合法基线。
  const repositoryRoot = f_repositoryRoot;
  const projectRoot = '/mock/coverage-rule';
  liteChildProcess.t_unmock();
  liteFs.t_unmock();
  try {
    liteFs.t_mock({ exclude: [repositoryRoot] });
    liteChildProcess.t_mock();
    t_install();
    liteFs.mkdirSync(path.join(projectRoot, 'scripts/lib'), { recursive: true });
    t_seedNativeConfig(repositoryRoot, projectRoot);
    liteFs.writeFileSync(path.join(projectRoot, 'scripts/lib/entry.mjs'), 'export const value = 1;\n');
    const result = await t_runEslint(['scripts/lib/entry.mjs', '--format', 'json'],
      { cwd: projectRoot, encoding: 'utf8' });
    // 预期 1：真实配置与全部自研规则模块成功加载——不能以配置 fatal 或启动失败冒充检查。
    assert.equal(result.error, undefined, '内存 eslint 命令应成功启动并加载真实配置');
    assert.equal(result.stderr, '', `加载真实配置不应有配置或执行错误：${result.stderr}`);
    // 预期 2：合法基线零诊断退出 0（规则模块已被加载执行，供覆盖率按源码文件归属）。
    assert.equal(result.status, 0, `合法基线应通过真实项目配置检查：${result.stdout}`);
    const reports = JSON.parse(result.stdout);
    assert.equal(reports.length, 1, '应实际检查受管目标文件');
    assert.deepEqual(reports[0].messages, [], '合法基线不应产生诊断');
  } finally {
    t_cleanupNativeConfigs();
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  }
});
