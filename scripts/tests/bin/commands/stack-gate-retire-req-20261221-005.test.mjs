// REQ-20261221-005 的用例（bin/commands 分区）：删除启动门禁（SPEC-03）。
// SC-11 读 scripts/atb.mjs 仓库工作区原文断言三个门禁符号零出现（lite-fs 门面 exclude 仓库根透传
// 真实盘；符号零出现同时覆盖定义与 refine next / loop prompt / serve 三处调用点的删除——调用点
// 以引用符号的形式存在）。bin 入口证据沿 stack-support-dist-req-20261218-010 的先例：经模拟
// npm pack（scripts/tests/lib/npm-atb-snapshot.mjs）装配 lite 门面后读取仓库原文断言。
// 「坏栈目录不再拦命令启动」的行为断言不可注入：静态路由下命令入口执行的是真实仓库源码，测试
// 不得改坏真实栈文件，安装副本经模拟 npm 链接回真实仓库也无法隔离改写（REQ-20261218-004 /
// REQ-20261218-011 的既有豁免口径）——该行为面登记为本单未覆盖范围（UC-1），由人工按 README
// 验收标准手工核验；命令照常可用的行为不变面由 code-parser-req-20261218-004 SC-01（loop prompt
// 退出码 0）护栏承接。
// 红绿基线（分析轮）：SC-11 为本单红灯（三个门禁符号仍在），随本单合回转绿。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';
import { i_packAtbSnapshot } from '../../lib/npm-atb-snapshot.mjs';

const f_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
// 启动门禁的三个符号（函数、必选方法表、语言清单）——SPEC-03 要求从 scripts/atb.mjs 一并删除。
const f_GATE_SYMBOLS = ['f_ensureStackSupport', 'f_REQUIRED_STACK_METHODS', 'f_STACK_ROUTE_LANGUAGES'];

// 私有：装配测试世界并生成包快照（bin 入口证据 + lite 门面 mock）；只做装配，断言留在用例内。
function f_pack(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
  return i_packAtbSnapshot();
}

/**
 * 场景：SC-11 命令入口不再含启动门禁符号（SPEC-03）。
 * 输入：【文件】scripts/atb.mjs 仓库工作区原文（经 lite-fs 门面透传真实盘）；
 *       【命令】模拟 npm pack（bin 入口证据，同 stack-support-dist 先例）。
 * 预期 1：模拟打包成功（交付链路可走通，装配前置）。
 * 预期 2：f_ensureStackSupport、f_REQUIRED_STACK_METHODS、f_STACK_ROUTE_LANGUAGES 三个符号零出现
 *         （定义与 refine next / loop prompt / serve 三处调用点一并删除；当前都在，红灯）。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 SC-11 命令入口不再含启动门禁符号', function testGateSymbolsRemovedFromCliEntry(t) {
  // 输入：bin 入口证据（模拟打包）与 CLI 入口文件原文。
  const packed = f_pack(t);
  assert.equal(packed.result.status, 0, `模拟 npm 应生成发布包：${packed.result.stderr}`);
  const source = liteFs.readFileSync(`${f_ROOT}scripts/atb.mjs`, 'utf8');
  // 预期：三个门禁符号零出现（当前定义与调用点都在，红灯）。
  const hits = f_GATE_SYMBOLS.filter(symbol => source.includes(symbol));
  assert.deepEqual(hits, [], `scripts/atb.mjs 不应再含启动门禁符号（仍出现：${hits.join('、')}）`);
});
