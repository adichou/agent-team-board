import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openDevelop, i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/batch-util.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_readState } from '../../lib/lite-board.mjs';

const f_TARGET = 'LiteFileManagerTests';
const f_FILE = `Tests/${f_TARGET}/${f_TARGET}.swift`;
const f_METHODS = [
  'testInjectWaitCancelsPendingCopy',
  'testNativeFileManagerSignaturesPreserveExistingMoveDestination',
  'testReplaceItemAtPublishesStagedFile',
  'testNativeMoveAttributesAndSymbolicLink',
];

// Swift 夹具只用来定位筛选参数。Swift 命令输出在外部进程边界装配。
function f_seedSwiftProject(f) {
  const world = f.environment;
  world.fs.writeTextFile(`${i_PROJECT_ROOT}/Package.swift`, `// swift-tools-version: 6.0\nimport PackageDescription\nlet package = Package(name: "Fixture", targets: [.testTarget(name: "${f_TARGET}", path: "Tests/${f_TARGET}")])\n`);
  const declarations = f_METHODS.map((method) => `    @Test func ${method}() {}`).join('\n');
  world.fs.writeTextFile(`${i_PROJECT_ROOT}/${f_FILE}`, `import Testing\nstruct ${f_TARGET} {\n${declarations}\n}\n`);
  world.git.i_run(['add', '--', 'Package.swift', 'Tests']);
  return world.git.i_run(['commit', '-m', 'chore: Swift 合回测试基线']);
}

/**
 * 场景：开发上报后 Swift 只有零匹配，人工打开待确认详情查看所有完整标识。
 * 输入：四条长标识，Swift 退出 0 且只输出构建进度和零用例汇总，经真实开发上报和看板。
 * 预期：保留失败挂起与工作区，详情明确显示筛选零匹配及完整清单，构建进度不算编译失败。
 * 单号：BUG-20261224-007。
 */
test('待人工确认详情显示 Swift 零匹配的完整清单', async function testConfirmShowsFullSwiftZeroMatchList(t) {
  const item = i_item(1, { status: 'planned' });
  const f = await i_openDevelop(t, i_boardData({ items: [item] }));
  const commit = f_seedSwiftProject(f);
  assert.equal(commit.status, 0, `前置：Swift 基线应提交成功：${commit.stderr}`);
  const filters = [];
  mgr.t_defineUserCommand('swift', {
    i_runSync(argv) {
      const filterAt = argv.indexOf('--filter');
      if (filterAt !== -1) filters.push(argv[filterAt + 1]);
      const filter = filterAt === -1 ? '' : argv[filterAt + 1];
      const output = `Building for debugging...\n✔ Test run with 0 tests passed after 0.001 seconds\n`;
      return { status: 0, stdout: output, stderr: `No matching test cases were run for ${filter}\n` };
    },
  });
  t.after(() => fs.rmSync('/mock/bin/swift', { force: true }));
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  const claim = await agent.run(['claim', item.id, '--by', 'swift-closeout']);
  assert.equal(claim.code, 0, `前置：条目应成功认领：${claim.err || claim.out}`);
  const { worktree } = await agent.json(['show', item.id]);
  const itemDir = `${worktree.path}/agent-team-board/data/requirements/${item.id}`;
  const refs = f_METHODS.map((method) => '```code-ref-swift\n' + JSON.stringify({ path: f_FILE, method }) + '\n```');
  fs.writeFileSync(`${itemDir}/test-cases.md`, `# 合回验证样本\n\n${refs.join('\n\n')}\n`);
  await agent.run(['report', item.id, '--by', 'swift-closeout', '--framework', 'swift test', '--summary', '样本上报']);
  assert.equal(filters.length, f_METHODS.length, `前置：所有登记方法都应执行筛选：${JSON.stringify(filters)}`);
  assert.equal(i_readState(f, item.id).status, 'in-progress', '零匹配时应继续拦截合回');
  assert.ok(fs.existsSync(worktree.path), '挂起应保留条目工作区');
  await f.page.reload();
  await f.page.locator(`[data-confirm-panel="${item.id}"]`).click();
  const detail = f.page.locator('#confirmForm');
  await detail.locator('.confirm-reason').waitFor({ state: 'visible' });
  const content = await detail.innerText();
  const preview = await f.page.locator(`[data-confirm-card="${item.id}"]`).textContent();
  assert.match(content, /筛选零匹配/, `待人工确认详情应明确显示筛选零匹配分类：${content}`);
  assert.doesNotMatch(content, /编译失败/, `构建开始信息不应被报为编译失败：${content}`);
  assert.match(preview, /筛选零匹配[^\d]*4\s*条/, `受限预览应显示唯一零匹配总数：${preview}`);
  for (const method of f_METHODS) {
    const identifier = `${f_TARGET}.${f_TARGET}/${method}`;
    assert.equal(content.split(identifier).length - 1, 1, `原因区应仅展示一次完整标识 ${identifier}：${content}`);
  }
});
