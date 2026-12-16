// BUG-20261215-016 的用例（bin/agent 分区）：两份随插件分发的 Swift 技术栈指引
// （skills/atb-refine/tech/swift.md 与 skills/atb-dev/tech/swift.md）引用了不随插件分发的个人技能
// ut-swift，其他使用者的环境里永远找不到它。覆盖面：指引全文不再出现 ut-swift 字样、删除引用后
// 原句其余内容保留且同句不再带引用、发布包（模拟 npm pack 产物）不携带任何 ut-swift 引用。
// 本单实现前登记用例为红灯：当前两份 swift.md 与发布产物都还带着 ut-swift 引用。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_createMockAgent, i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';
import { i_packAtbSnapshot } from '../../lib/npm-atb-snapshot.mjs';

const f_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

const f_SWIFT_GUIDES = [
  'skills/atb-refine/tech/swift.md',
  'skills/atb-dev/tech/swift.md',
];

/** 输入：装配真实 atb 入口并驱动一次 help（bin 分区入口证据），返回 agent 供后续命令使用。 */
async function f_entry(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); });
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const helped = await agent.run(['help']);
  assert.equal(helped.code, 0, `真实入口 atb help 应执行成功：${helped.err}`);
  return agent;
}

/** 输入：读仓库真实文件，缺失返回 null（由用例断言存在性，不用异常充当红灯）。 */
function f_read(rel) {
  try {
    return liteFs.readFileSync(path.join(f_ROOT, rel), 'utf8');
  } catch {
    return null;
  }
}

/** 场景：SC-01 两份 Swift 技术栈指引全文不再出现 ut-swift 字样。
 * 输入：【命令】真实 atb help；【文件】skills/atb-refine/tech/swift.md 与 skills/atb-dev/tech/swift.md 全文。
 * 预期：两份指引都存在，且全文（逐文件检索）不含 ut-swift——它是作者机器上的个人技能，不随插件
 * 分发，面向所有使用者的指引不得引用它。
 * 单号：BUG-20261215-016。
 */
test('SC-01 两份 Swift 技术栈指引不含 ut-swift 字样', async function testSwiftGuidesDropUtSwiftReference(t) {
  // 输入：真实入口 + 两份指引全文。
  await f_entry(t);
  for (const rel of f_SWIFT_GUIDES) {
    const text = f_read(rel);
    assert.ok(text, `${rel} 应存在`);
    // 预期：全文不含 ut-swift 引用（当前两份文件各带 1–2 处，登记时红灯）。
    assert.doesNotMatch(text, /ut-swift/, `${rel} 不应再引用未随插件分发的 ut-swift 技能`);
  }
});

/** 场景：SC-02 删除引用后原句其余内容保留、与引用不同句，且不残留失去指向的残句。
 * 输入：【命令】真实 atb help；【文件】两份 swift.md 全文。
 * 预期：分析侧保留「关键边界如下，不依赖另一台开发机的安装路径」、开发侧保留「遵循已有的执行授权」
 * 及其后真实 UI 自动化约束；这些保留短语所在行不再与 ut-swift 同句；两份文件也不再出现
 * 「环境有 … skill … 先读」这类指向插件外技能的条件引用残句。
 * 单号：BUG-20261215-016。
 */
test('SC-02 保留内容完整且引用与保留内容不同句', async function testKeptSentencesSurviveWithoutReference(t) {
  // 输入：真实入口 + 两份指引全文。
  await f_entry(t);
  const refine = f_read('skills/atb-refine/tech/swift.md');
  const dev = f_read('skills/atb-dev/tech/swift.md');
  assert.ok(refine, 'skills/atb-refine/tech/swift.md 应存在');
  assert.ok(dev, 'skills/atb-dev/tech/swift.md 应存在');
  // 预期 1：分析侧保留关键边界表述，且所在行不再与 ut-swift 同句（当前同句，登记时红灯）。
  const refineLine = refine.split('\n').find((line) => line.includes('关键边界如下'));
  assert.ok(refineLine, '分析侧应保留「关键边界如下，不依赖另一台开发机的安装路径」');
  assert.ok(refineLine.includes('不依赖另一台开发机的安装路径'), '分析侧保留句应完整含「不依赖另一台开发机的安装路径」');
  assert.doesNotMatch(refineLine, /ut-swift/, '分析侧保留「关键边界如下」的行不应再与 ut-swift 引用同句');
  // 预期 2：开发侧保留执行授权与真实 UI 自动化约束，所在行不再与 ut-swift 同句（当前同句，登记时红灯）。
  const devLine = dev.split('\n').find((line) => line.includes('遵循已有的执行授权'));
  assert.ok(devLine, '开发侧应保留「遵循已有的执行授权」');
  assert.ok(devLine.includes('未经授权不自动运行真实 UI 自动化'), '开发侧保留句应完整含「未经授权不自动运行真实 UI 自动化」约束');
  assert.doesNotMatch(devLine, /ut-swift/, '开发侧保留「遵循已有的执行授权」的行不应再与 ut-swift 引用同句');
  // 预期 3：不残留「环境有 … skill … 先读」条件引用残句（防只删 ut-swift 词、留下不通顺骨架的假修复）。
  assert.doesNotMatch(refine, /环境有[^。\n]*skill[^。\n]*先读/, '分析侧不应残留「若环境有 … skill，编写测试前先读」残句');
  assert.doesNotMatch(dev, /环境有[^。\n]*skill[^。\n]*先读/, '开发侧不应残留「环境有 … skill 时，编写测试前先读」残句');
});

/** 场景：SC-03 发布包文件清单与内容均不含 ut-swift 引用。
 * 输入：【文件】真实项目仓库；【命令】模拟 npm pack 生成的发布快照（package.json files 清单产物）。
 * 预期：包内文件清单不含 ut-swift 命名的文件，包内每个文件的内容都不含 ut-swift 字样——使用者
 * 装上插件后不应该在任何分发文件里见到这个引用。
 * 单号：BUG-20261215-016。
 */
test('SC-03 发布包不含 ut-swift 引用', function testPublishedPackageHasNoUtSwiftReference(t) {
  // 输入：真实仓库经模拟 npm 打出只读包快照。
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
  const { result, files } = i_packAtbSnapshot();
  assert.equal(result.status, 0, `模拟 npm 应生成发布包：${result.stderr}`);
  const names = Object.keys(files);
  assert.ok(names.length > 0, '发布包应产出文件清单');
  // 预期：清单不含 ut-swift 命名文件；包内每个文件内容不含 ut-swift 引用（当前两份 swift.md 随包带引用，登记时红灯）。
  for (const name of names) {
    assert.doesNotMatch(name, /ut-swift/i, `发布包不应包含 ut-swift 命名的文件：${name}`);
    const content = Buffer.from(files[name], 'base64').toString('utf8');
    assert.equal(content.includes('ut-swift'), false, `发布包文件 ${name} 不应包含 ut-swift 引用`);
  }
});
