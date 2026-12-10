// REQ-20261209-003 删除以 Codex 后台自动派发为被测对象的测试用例（入口已隐藏）——套件构成黑盒校验。
// 本单交付物就是测试套件本身（产品代码不动）：被测对象是「这批用例是否按规格删除、保留面是否完整」，
// 因此从真实文件系统与真实 node --test 运行器这两个公开边界观察，不 Mock 业务、不做源码内容断言。
// 环境边界：只读仓库文件；子进程只用于运行测试运行器枚举登记用例；ui 分区入口经 i_openBoard
// 启动真实看板（红灯路径执行，顺带证明产品启动不受本单影响；删除完成后走免启动的护栏快路径）。
// SC-06 的保留由保留文件自身在全量套件的真实运行与本单 test-cases.md 的执行留痕保证，不在此重复执行。
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import { i_openBoard } from '../../lib/lite-board.mjs';

const f_TASKS_DIR = path.resolve(fileURLToPath(new URL('.', import.meta.url)));
const f_REPO_ROOT = path.resolve(f_TASKS_DIR, '..', '..', '..', '..');
// REQ-20261209-003 规格列出的 8 个整文件删除对象（第 9 个文件只删 SC-07，见保留文件）。
const f_REMOVED_FILES = [
  'dispatch.test.mjs',
  'dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs',
  'dispatch-scheduling.test.mjs',
  'dispatch-running.test.mjs',
  'dispatch-api-residual.test.mjs',
  'codex-workdir-req-20261129-003.test.mjs',
  'dispatch-timeout.test.mjs',
  'dispatch-model-api.test.mjs',
].map(name => path.join(f_TASKS_DIR, name));
const f_KEPT_FILE = path.join(f_TASKS_DIR, 'report-coverage-prompt-bug-20261129-006.test.mjs');

// 私有：用真实 node --test 运行器按名称模式枚举保留文件登记的顶层用例，返回 TAP 用例行名。
// 只装配与读取运行器输出，断言全部留在用例体内；node --test 在无匹配用例时以文件级用例行收尾
//（如「ok 1 - report-coverage-prompt-….test.mjs」），按名称前缀过滤即可区分「登记」与「无登记」。
async function f_registeredCaseNames(pattern) {
  const runner = child.spawn('node', ['--test', '--test-name-pattern', pattern, f_KEPT_FILE], { cwd: f_REPO_ROOT });
  let stdout = '';
  runner.stdout.on('data', chunk => { stdout += chunk; });
  await child.waitForClose(runner);
  return [...stdout.matchAll(/^(?:ok|not ok) \d+ - (.+)$/gm)].map(row => row[1]);
}

/** 场景：REQ-20261209-003 要求删除的 Codex 后台自动派发用例已从套件移除且保留面完整（黑盒观察：
 * 真实文件系统 + 真实 node --test 运行器）。
 * 输入：scripts/tests/ui/tasks 目录当前文件集合；保留文件 report-coverage-prompt-bug-20261129-006.test.mjs
 * 经「node --test --test-name-pattern ^SC-07」真实运行得到的登记用例清单。
 * 预期：1) 规格点名的 8 个用例文件不再存在（删除完成前此项必红）；2) 保留文件不再登记 SC-07
 * （删除完成前运行器会真实执行 SC-07 并给出用例行，此项必红）；红灯路径另经 i_openBoard 启动真实
 * 看板，证明产品启动不受删除影响。删除完成后本用例退化为免启动看板的毫秒级构成护栏。
 * 单号：REQ-20261209-003。
 */
test('REQ-20261209-003 Codex 自动派发用例按规格删除且保留面完整', async function testCodexDispatchCasesRemovedPerReq(t) {
  // 输入：tasks 目录当前文件集合（只读真实文件系统）
  const stillThere = f_REMOVED_FILES.filter(file => fs.existsSync(file));

  // 预期 0（仅删除完成前的红灯路径）：ui 分区真实入口——启动真实看板（atb serve + 浏览器导航），
  // 顺带证明本单未动产品代码、看板照常可启动；删除完成后不再启动，走免启动护栏路径。
  if (stillThere.length) {
    const board = await i_openBoard(t);
    assert.ok(board.page, '删除用例不应影响产品：看板应照常启动并给出页面');
  }

  // 预期 1：规格点名的 8 个用例文件应已删除（红灯失败点：删除完成前列出的文件仍然存在）
  assert.deepEqual(stillThere, [], `以 Codex 后台自动派发为被测对象的用例文件应随 REQ-20261209-003 删除：${stillThere.map(file => path.relative(f_REPO_ROOT, file)).join('、')}`);

  // 预期 2：保留文件 report-coverage-prompt-bug-20261129-006.test.mjs 不再登记 SC-07
  //（红灯失败点：当前仍登记并真实执行；删除后运行器无匹配用例，SC-07 行数应为 0）
  const registered = await f_registeredCaseNames('^SC-07');
  const sc07Rows = registered.filter(name => name.startsWith('SC-07'));
  assert.equal(sc07Rows.length, 0, 'report-coverage-prompt-bug-20261129-006.test.mjs 不应再登记 SC-07（自动派发的执行者提示词用例随 REQ-20261209-003 删除，SC-06 保留）');
});
