// REQ-20261107-001：供覆盖率页签端到端归属验证的真实测试源码（.fixture.mjs 不被全量测试
// 命令自动发现；经条目 test-cases.md 的 code-ref 引用由覆盖率命令执行——直接在真实仓库
// 跑或复制进临时项目均可：仓库根优先按自身位置推得，临时项目内经装配端输入通道获取）。
// 测试体内经官方 Linter 执行真实项目配置——配置的 atb-eslint-plugin import 经
// node_modules 符号链接解析为真实路径，规则模块由 Node 原生加载，V8 直接按真实源码归集覆盖率。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Linter } from 'eslint';
import liteFs from 'litenvi-node/lite-fs.mjs';

// 私有：真实仓库根——本文件位于真实仓库时按位置上溯推得（直跑 / 复制源均为本仓库路径）。
// 判别标志用根级 AGENTS.md：装配端只复制执行夹具，装配输入不含根文档；未命中时
// 经装配端 BroadcastChannel 输入通道获取真实仓库根。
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
 * 场景：真实项目配置按真实路径加载自研规则并对受管文件执行检查（覆盖率归属夹具）。
 * 输入：【文件】原生导入真实 eslint.config.mjs 的公共工厂，内存项目提供清单与合法受检源码。
 * 预期：官方 Linter 按真实配置检查合法样例零诊断，并检出空 catch；规则模块按真实源码路径
 * 执行，供宿主覆盖率运行归集归属。
 * 单号：REQ-20261107-001
 */
test('覆盖率归属夹具真实配置加载执行', async function testCoverageRuleFixtureRunsRealConfig() {
  // 输入：【文件】配置与规则仍来自真实源码，受检项目与源码文本留在内存卷。
  const repositoryRoot = f_repositoryRoot;
  const projectRoot = '/mock/coverage-rule';
  liteFs.t_unmock();
  try {
    liteFs.t_mock({ exclude: [repositoryRoot] });
    liteFs.mkdirSync(path.join(projectRoot, 'scripts/lib'), { recursive: true });
    liteFs.writeFileSync(path.join(projectRoot, 'package.json'), JSON.stringify({
      name: 'coverage-rule-fixture', version: '1.0.0', type: 'module',
    }));
    const filename = path.join(projectRoot, 'scripts/lib/entry.mjs');
    liteFs.writeFileSync(filename, 'console.log(1);\n');
    const { createConfig } = await import(pathToFileURL(path.join(repositoryRoot, 'eslint.config.mjs')).href);
    const config = createConfig(projectRoot);
    const linter = new Linter({ cwd: projectRoot });
    const messages = linter.verify(liteFs.readFileSync(filename, 'utf8'), config, { filename });
    // 预期 1：合法基线经过真实配置与规则检查，零诊断（含配置或解析错误）。
    assert.deepEqual(messages, [], '合法基线应通过真实项目配置检查');
    // 预期 2：违规样例必须检出，不能仅加载规则模块而未实际执行检查。
    const invalid = linter.verify('try { console.log(1); } catch {}\n', config, { filename });
    assert.equal(invalid.length, 1, '空 catch 应恰好产生一条诊断');
    assert.equal(invalid[0].ruleId, 'atb/no-silent-catch', '应执行真实配置中的吞错规则');
    assert.equal(invalid[0].messageId, 'swallowedError', '应报告吞错消息而非配置或解析错误');
    assert.equal(invalid[0].severity, 2, '吞错应以错误级别报告');
  } finally {
    liteFs.t_unmock();
  }
});
