import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_createMockAgent, i_resetHookWorld } from '../../lib/mock-agent.mjs';

const f_ROOT = '/mock/library-checkout';
const f_ID = 'REQ-20261213-101';
const f_SOURCE = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));

// 私有：装配独立的内存项目，看板含一条可领取分析的需求。
function f_seedProject(t, manifest, contents) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: f_ROOT });
  fs.t_mock({ exclude: [f_SOURCE, f_LITENVI] });
  t.after(() => {
    child.t_unmock();
    fs.t_unmock();
    liteProcess.t_unmock();
  });
  const board = `${f_ROOT}/agent-team-board`;
  const item = `${board}/data/requirements/${f_ID}`;
  fs.mkdirSync(item, { recursive: true });
  fs.mkdirSync(`${board}/runtime/status`, { recursive: true });
  fs.writeFileSync(`${f_ROOT}/${manifest}`, contents);
  fs.writeFileSync(`${item}/README.md`, `# ${f_ID} 待完善需求\n`);
  const createdAt = '2026-12-13T01:00:00.000Z';
  fs.writeFileSync(`${board}/runtime/status/${f_ID}.json`, JSON.stringify({
    id: f_ID, title: '待完善需求', type: 'requirement', status: 'accepted', createdAt, updatedAt: createdAt,
  }));
  return i_createMockAgent({ projectRoot: f_ROOT });
}

// 私有：用 SwiftPM 的真实清单语法播种无依赖的库项目。
function f_swiftManifest(name) {
  return `// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "${name}",
    products: [.library(name: "LiteProcess", targets: ["LiteProcess"])],
    targets: [.target(name: "LiteProcess")]
)
`;
}

/**
 * 场景：Node 库自身收到 v2 指引。
 * 输入：【清单】项目包名为 litenvi-node，依赖为空；【命令】loop prompt、refine next。
 * 预期：两条命令均成功，分别指向开发与分析的 v2 技能，以及 Node 技术栈文件。
 * 单号：REQ-20261213-002。
 */
test('SC-01 Node 库自身收到 v2 指引', async function testNodeSelfUsesV2(t) {
  const agent = f_seedProject(t, 'package.json', JSON.stringify({
    name: 'litenvi-node', version: '1.2.0', type: 'module',
    exports: { './lite-fs.mjs': './scripts/lite-fs.mjs' },
  }));
  const dev = await agent.run(['loop', 'prompt', '--json']);
  const refine = await agent.run(['refine', 'next', '--by', 'manifest-check', '--json']);

  // 预期 1：两阶段都完成正常的提示词生成。
  assert.equal(dev.code, 0, `生成开发提示词失败：${dev.err || dev.out}`);
  assert.equal(refine.code, 0, `领取分析失败：${refine.err || refine.out}`);

  // 预期 2：开发及分析提示词都给出 v2 和 Node 指引。
  const devText = JSON.parse(dev.out).prompt;
  const refineText = JSON.parse(refine.out).testingInstructions;
  assert.match(devText, /atb-dev\/v2\.md/, '清单名为 litenvi-node 的库项目应使用 v2 开发指引');
  assert.match(devText, /tech\/node\.md/, '开发提示词应指向 Node 技术栈文件');
  assert.match(refineText, /atb-refine\/v2\.md/, '清单名为 litenvi-node 的库项目应使用 v2 分析指引');
  assert.match(refineText, /tech\/node\.md/, '分析领取指引应指向 Node 技术栈文件');
});

/**
 * 场景：Swift 库自身仍收到 v2 指引。
 * 输入：【清单】Swift 包名为 litenvi-swift，依赖为空；【命令】loop prompt。
 * 预期：命令成功，开发提示词指向 v2 及 Swift 技术栈文件。
 * 单号：REQ-20261213-002。
 */
test('Swift 库自身仍收到 v2 指引', async function testSwiftSelfUsesV2(t) {
  const agent = f_seedProject(t, 'Package.swift', f_swiftManifest('litenvi-swift'));
  const dev = await agent.run(['loop', 'prompt', '--json']);

  // 预期 1：开发提示词正常生成。
  assert.equal(dev.code, 0, `生成 Swift 库开发提示词失败：${dev.err || dev.out}`);

  // 预期 2：确切的自身名称足以触发 v2。
  const prompt = JSON.parse(dev.out).prompt;
  assert.match(prompt, /atb-dev\/v2\.md/, '包名为 litenvi-swift 的库项目应使用 v2 开发指引');
  assert.match(prompt, /tech\/swift\.md/, 'Swift 库的开发提示词应指向 Swift 技术栈文件');
});

/**
 * 场景：名称带相同前缀的 Swift 包仍用 v1。
 * 输入：【清单】Swift 包名为 litenvi-swift-tools，依赖为空；【命令】loop prompt。
 * 预期：命令成功，开发提示词指向 v1。
 * 单号：REQ-20261213-002。
 */
test('SC-02 名称带相同前缀的 Swift 包仍用 v1', async function testSimilarNamesStayV1(t) {
  const agent = f_seedProject(t, 'Package.swift', f_swiftManifest('litenvi-swift-tools'));
  const dev = await agent.run(['loop', 'prompt', '--json']);

  // 预期 1：开发提示词正常生成。
  assert.equal(dev.code, 0, `生成相似包名项目的开发提示词失败：${dev.err || dev.out}`);

  // 预期 2：相似名称不会触发 v2。
  assert.match(JSON.parse(dev.out).prompt, /atb-dev\/v1\.md/, '名称为 litenvi-swift-tools 且未声明依赖时应使用 v1 开发指引');
});
