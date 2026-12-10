// REQ-20261116-002：覆盖率归属夹具——官方 Linter + 看板真实配置执行真实规则。
// .fixture.mjs 后缀不被全量测试命令（scripts/tests/**/*.test.mjs）自动发现；经条目
// test-cases.md 的 code-ref 引用由覆盖率命令执行。可直接运行：
//   node --test scripts/tests/lib/fixtures/coverage-rule-attribution.fixture.mjs
//   node --test --experimental-test-coverage scripts/tests/lib/fixtures/coverage-rule-attribution.fixture.mjs
// 复制进临时项目执行时（覆盖率页签用例），真实仓库根经装配端 BroadcastChannel 输入通道获取。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Linter } from 'eslint';
import liteFs from 'litenvi-node/lite-fs.mjs';

// 私有：真实仓库根——本文件位于真实仓库时按位置上溯推得（根级 AGENTS.md 为判别标志）；
// 复制进临时项目（无根文档）时经装配端 BroadcastChannel 输入通道获取真实仓库根。
const f_ownRoot = path.resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const f_repositoryRoot = liteFs.existsSync(path.join(f_ownRoot, 'AGENTS.md'))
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
 * 场景：官方 Linter 按看板真实配置加载真实规则并检查内存卷受检项目（覆盖率归属夹具）。
 * 输入：【文件】原生导入真实 eslint.config.mjs 的公共工厂；内存卷受检项目含清单与合法
 * 源码（console.log(1)），另以空 catch 违规样例确认规则真实执行。
 * 预期：合法样例经真实配置与全部真实规则检查零诊断；空 catch 样例恰好产生一条
 * atb/no-silent-catch 错误级诊断（swallowedError）——规则模块已按真实源码路径加载执行，
 * 供宿主覆盖率运行按源码文件归集归属。
 * 单号：REQ-20261116-002
 */
test('覆盖率归属夹具真实配置加载执行', async function testCoverageRuleFixtureRunsRealConfig() {
  // 输入：【文件】配置与规则仍来自真实源码，受检项目与源码文本留在内存卷。
  const repositoryRoot = f_repositoryRoot;
  const projectRoot = '/mock/coverage-attribution';
  liteFs.t_unmock();
  try {
    liteFs.t_mock({ exclude: [repositoryRoot] });
    liteFs.mkdirSync(path.join(projectRoot, 'scripts/lib'), { recursive: true });
    liteFs.writeFileSync(path.join(projectRoot, 'package.json'), JSON.stringify({
      name: 'coverage-attribution-fixture', version: '1.0.0', type: 'module',
    }));
    const filename = path.join(projectRoot, 'scripts/lib/entry.mjs');
    liteFs.writeFileSync(filename, 'console.log(1);\n');
    const { createConfig } = await import(pathToFileURL(path.join(repositoryRoot, 'eslint.config.mjs')).href);
    const config = createConfig();
    const linter = new Linter({ cwd: projectRoot });
    const messages = linter.verify(liteFs.readFileSync(filename, 'utf8'), config, { filename });
    // 预期 1：合法样例经过真实配置与全部真实规则检查，零诊断（含配置或解析错误）。
    assert.deepEqual(messages, [], `合法样例应通过真实配置检查：${JSON.stringify(messages)}`);
    // 预期 2：违规样例必须检出，不能仅加载规则模块而未实际执行检查。
    const invalid = linter.verify('try { console.log(1); } catch {}\n', config, { filename });
    assert.equal(invalid.length, 1, `空 catch 应恰好产生一条诊断：${JSON.stringify(invalid)}`);
    assert.equal(invalid[0].ruleId, 'atb/no-silent-catch', '应执行真实配置中的吞错规则');
    assert.equal(invalid[0].messageId, 'swallowedError', '应报告吞错消息而非配置或解析错误');
    assert.equal(invalid[0].severity, 2, '吞错应以错误级别报告');
  } finally {
    liteFs.t_unmock();
  }
});
