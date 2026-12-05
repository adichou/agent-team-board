// 看板删除待接受条目（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链）。覆盖面：确认框说明与结果提示列出同步删除的文件、认不清归属的产物列为需人工
// 检查、测试文件有未提交改动时阻止删除、测试文件删除失败时保留条目并恢复已删文件、带清单提示的停留
// 时长、英文界面下的译文；条目带干净的工作区时一并清理工作区和专属测试文件，确认框与结果提示同时
// 说明两样（含英文）。工作区经真实命令流程造出；工作区核对与清理本身由 REQ-20261126-005 提供并用它
// 的用例守护，这里只验证它与测试文件清理合并之后的行为。单号 BUG-20261124-002。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_row, i_openItem, i_SEL } from '../../lib/req-selectors.mjs';
import { i_openReqBoard, i_readItems, i_itemDirectory, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

// 样本文件（相对项目根）：专属测试文件、登记为独占的夹具、文件名带单号但未登记的夹具、共享测试文件、
// 他人单号的测试文件
const f_TEST = 'scripts/tests/bin/agent/sample-req-20261001-001.test.mjs';
const f_SECOND = 'scripts/tests/bin/agent/second-req-20261001-001.test.mjs';
const f_EXCLUSIVE = 'scripts/tests/lib/sample-req-20261001-001.fixture.mjs';
const f_ID_FIXTURE = 'scripts/tests/lib/helper-req-20261001-001.mjs';
const f_SHARED = 'scripts/tests/ui/requirements/shared.test.mjs';
const f_OTHER = 'scripts/tests/bin/agent/other-req-20261001-002.test.mjs';
const f_content = (file) => `// 样本：${file}\n`;
const f_path = (file) => `${i_PROJECT_ROOT}/${file}`;
// 模拟 Agent（命令行边界）：停放的分析工作区经真实命令流程造出，不在夹具里手写工作区记录
const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });

// 私有：把样本测试文件写进项目（调用方决定哪些进入 Git 基线）。
function f_seedTestFiles(filesystem, files) {
  for (const file of files) filesystem.writeFileSync(f_path(file), f_content(file));
}

// 私有：条目用例文档——可用 code-ref-js 引用块登记共享测试文件里的用例，可用 item-exclusive-files 块
//（一行一个仓库相对路径）登记本条目独占的测试产物。
function f_casesDoc({ shared = false, exclusive = [] } = {}) {
  const parts = ['# 测试用例\n', '## 具体用例\n'];
  if (shared) {
    parts.push('### EXPECT 样本\n', '#### SC 样本\n', '样本说明。\n',
      '```code-ref-js\n' + JSON.stringify({ path: f_SHARED, method: 'testSharedCase' }) + '\n```\n');
  }
  if (exclusive.length) parts.push('### 本条目独占的测试产物\n', '```item-exclusive-files\n' + exclusive.join('\n') + '\n```\n');
  return parts.join('\n');
}

// 私有：在确认框点确认按钮，等删除请求返回（responses 是本用例累计已返回的删除请求数）。
async function f_confirmDelete(f, id, label = '删除', responses = 1) {
  await f.page.locator('.confirm-box').getByRole('button', { name: label, exact: true }).click();
  await expect.poll(() => f.requests('DELETE', `/api/item/${id}`).filter((request) => request.response).length, { message: '确认后删除请求应已返回' }).toBe(responses);
}

// 私有：读取结果提示的文字与样式类——先等提示出现，只读不判定。
async function f_readToast(f) {
  const toast = f.page.locator(i_SEL.toast);
  await expect(toast, '删除完成后应出现结果提示').toBeVisible();
  return { text: await toast.textContent(), className: await toast.getAttribute('class') };
}

// 私有：英文界面读取结果提示——先等首行按既有词条译成英文（含 marker），再读整段文字。
async function f_readToastInEnglish(f, marker) {
  const toast = f.page.locator(i_SEL.toast);
  await expect(toast, '删除完成后应出现结果提示').toBeVisible();
  await expect.poll(() => toast.textContent(), { message: '结果提示首行应按词条译成英文' }).toContain(marker);
  return toast.textContent();
}

// 私有：条目的删除留痕提交（主题带单号的提交）。
function f_traceCommits(f, id) {
  return f.environment.git.i_log().filter((entry) => entry.subject.includes(id));
}

// 私有：关闭详情抽屉（若仍打开）。
async function f_closeDrawerIfOpen(f) {
  if (await f.page.locator(i_SEL.drawer).isVisible()) await f.page.locator(i_SEL.drawerCloseButton).click();
}

// 私有：经真实命令给条目造一个停放的分析工作区——启用 litenvi 的 Git 项目领取分析时即创建条目工作区；
// 释放分析运行（工作区停放，没有留下分析产出，所以没有未合回 dev 的提交）；最后人工把条目退回待接受。
// 工作区路径与分支名取自产品接口（atb show --json 的 worktree 字段），不写死目录约定。
async function f_parkWorktree(id) {
  // REQ-20261201-012：refine create 随批次机制取消——领取即开新一轮，refine next 直接领取
  const run = await f_agent.json(['refine', 'next', '--by', 'r1', '--json']);
  await f_agent.call(['refine', 'release', run.runId, '--reason', '样本：分析中止，保留现场']);
  const view = (await f_agent.json(['show', id])).worktree;
  await f_agent.call(['status', id, 'submitted']);
  return view;
}

// 私有：工作区现场快照（只读）——目录、工作分支、书签分支、工作区记录是否都在。
function f_worktreeSnapshot(f, id, view) {
  const exists = (branch) => f.environment.git.i_run(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`]).status === 0;
  return {
    dirExists: liteFs.existsSync(view.path),
    branchExists: exists(view.branch),
    bookmarkExists: exists(view.bookmark),
    recordExists: liteFs.existsSync(`${i_BOARD_ROOT}/runtime/workspaces/${id}.json`),
  };
}

// 私有：打开「带干净停放工作区的待接受条目」的看板——条目先以已接受状态进入看板，在页面加载前经真实
// 命令停放工作区并退回待接受。item 为条目（可带用例文档），seed 追加看板目录里的样本文件（随基线提交
// 入库）。返回条目、页面夹具和工作区视图。
async function f_openBoardWithWorktree(t, { item = null, seed = () => {} } = {}) {
  const a = item || i_item(1, { status: 'accepted' });
  let view = null;
  const f = await i_openReqBoard(t, i_boardData({
    items: [a],
    seed(filesystem) {
      filesystem.writeFileSync(path.join(i_PROJECT_ROOT, 'package.json'),
        JSON.stringify({ name: 'fixture', devDependencies: { 'litenvi-node': '0.1.0' } }));
      seed(filesystem);
    },
    async setup() { view = await f_parkWorktree(a.id); },
  }));
  return { a, f, view };
}

/**
 * 场景：SC-08 看板删除条目时，确认框说明会一并删除专属且已提交的测试文件，结果提示列出同步删除的文件。
 * 输入：【文件】待接受条目 REQ-20261001-001，用例文档把一个夹具登记为独占；已入库且无未提交改动的
 * 2 个专属测试文件、1 个独占夹具、他人单号的测试文件；点卡片「删除」并确认。
 * 预期：确认框说明提到专属且已提交的测试文件，以及有未提交改动时会阻止删除；结果提示说明同步删除
 * 3 个测试文件并列出三个路径，不提他人单号的文件；条目与三个文件消失，他人单号的文件逐字不变；
 * 删除留痕提交包含这些文件的删除。
 * 单号：BUG-20261124-002。
 */
test('SC-08 看板删除的确认说明与结果提示列出同步删除的文件', async function testBoardDeleteListsOwnedTestFiles(t) {
  // 输入：【文件】待接受条目（夹具登记为独占）；已入库的 2 个专属测试文件、独占夹具、他人单号的测试文件
  const a = i_item(1, { docs: { 'test-cases.md': f_casesDoc({ exclusive: [f_EXCLUSIVE] }) } });
  const owned = [f_TEST, f_SECOND, f_EXCLUSIVE];
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(filesystem) { f_seedTestFiles(filesystem, [...owned, f_OTHER]); } }));
  for (const file of owned) assert.equal(f.environment.git.i_isCommitted(file), true, `基线：${file} 应已入库`);
  // 输入：点卡片「删除」
  await i_row(f, a.id).locator(i_SEL.deleteButton).click();
  await expect(f.page.locator('.confirm-box'), '点删除后应出现确认框').toBeVisible();
  // 预期 1：确认框说明提到专属且已提交的测试文件，以及有未提交改动时会阻止删除
  const message = await f.page.locator('.confirm-message').textContent();
  assert.match(message, /专属且已提交的测试文件/, `确认框应说明会一并删除专属且已提交的测试文件：${message}`);
  assert.match(message, /未提交改动/, `确认框应说明有未提交改动时会阻止删除：${message}`);
  // 输入：确认删除
  await f_confirmDelete(f, a.id);
  // 预期 2：结果提示说明同步删除 3 个测试文件并列出三个路径，不提他人单号的文件
  const { text } = await f_readToast(f);
  assert.ok(text.includes(`已删除 ${a.id}`), `结果提示应说明条目已删除：${text}`);
  assert.ok(text.includes('同步删除 3 个测试文件'), `结果提示应说明同步删除的文件数量：${text}`);
  for (const file of owned) assert.ok(text.includes(file), `结果提示应列出已删除的文件：${text}`);
  assert.ok(!text.includes(f_OTHER), `结果提示不应提他人单号的文件：${text}`);
  // 预期 3：条目与三个文件消失，他人单号的文件逐字不变
  await expect.poll(() => i_readItems(f).length, { message: '条目应从看板消失' }).toBe(0);
  assert.equal(f.environment.fs.exists(i_itemDirectory(a)), false, '条目目录应已移除');
  for (const file of owned) assert.equal(f.environment.fs.exists(f_path(file)), false, `${file} 应从磁盘删除`);
  assert.equal(f.environment.fs.readTextFile(f_path(f_OTHER)), f_content(f_OTHER), '他人单号的测试文件不得删除');
  // 预期 4：删除留痕提交包含这些文件的删除，主题不变
  const traces = f_traceCommits(f, a.id);
  assert.equal(traces.length, 1, '删除应只产生一条留痕提交');
  assert.ok(traces[0].subject.startsWith('doc: 删除待接受条目'), `留痕提交主题应保持不变：${traces[0].subject}`);
  for (const file of owned) assert.ok(traces[0].paths.includes(file), `留痕提交应包含 ${file} 的删除`);
  assert.ok(!traces[0].paths.includes(f_OTHER), '留痕提交不得卷入他人单号的文件');
});

/**
 * 场景：SC-09 看板删除条目时，共享测试文件和未登记为独占的带单号夹具不删除，结果提示列为需人工检查。
 * 输入：【文件】待接受条目，用例文档登记了共享测试文件里的用例；已入库的本单专属测试文件、共享测试
 * 文件、文件名带单号但未登记的夹具；点卡片「删除」并确认。
 * 预期：结果提示包含「未自动删除，请人工检查」、共享文件路径、带单号夹具路径和「无法识别」提醒；
 * 专属测试文件从磁盘删除；共享文件和带单号夹具逐字不变且仍在 HEAD；留痕提交不包含它们。
 * 单号：BUG-20261124-002。
 */
test('SC-09 看板删除时共享文件与未登记的带单号夹具列为需人工检查', async function testBoardDeleteHintsUnclearOwnership(t) {
  // 输入：【文件】待接受条目（用例文档登记了共享文件里的用例）；已入库的专属测试文件、共享测试文件、未登记的带单号夹具
  const a = i_item(1, { docs: { 'test-cases.md': f_casesDoc({ shared: true }) } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(filesystem) { f_seedTestFiles(filesystem, [f_TEST, f_SHARED, f_ID_FIXTURE]); } }));
  assert.equal(f.environment.git.i_isCommitted(f_SHARED), true, '基线：共享测试文件应已入库');
  assert.equal(f.environment.git.i_isCommitted(f_ID_FIXTURE), true, '基线：带单号的夹具应已入库');
  // 输入：点卡片「删除」并确认
  await i_row(f, a.id).locator(i_SEL.deleteButton).click();
  await f_confirmDelete(f, a.id);
  // 预期 1：结果提示列出需人工检查的共享文件与带单号夹具，并提醒有系统无法识别的夹具
  const { text } = await f_readToast(f);
  assert.ok(text.includes('未自动删除，请人工检查'), `结果提示应有需人工检查清单：${text}`);
  assert.ok(text.includes(f_SHARED), `结果提示应提示未删除的共享测试文件：${text}`);
  assert.ok(text.includes(f_ID_FIXTURE), `结果提示应提示未登记为独占的带单号夹具：${text}`);
  assert.match(text, /无法识别/, `结果提示应提醒不带单号也未登记为独占的夹具系统无法识别：${text}`);
  // 预期 2：专属测试文件从磁盘删除；共享文件和带单号夹具逐字不变且仍在 HEAD
  await expect.poll(() => i_readItems(f).length, { message: '条目应从看板消失' }).toBe(0);
  assert.equal(f.environment.fs.exists(f_path(f_TEST)), false, '专属测试文件应从磁盘删除');
  for (const file of [f_SHARED, f_ID_FIXTURE]) {
    assert.equal(f.environment.fs.readTextFile(f_path(file)), f_content(file), `${file} 不得删除或改写`);
    assert.equal(f.environment.git.i_isCommitted(file), true, `${file} 应仍在 HEAD 里`);
  }
  // 预期 3：留痕提交不包含共享文件和带单号夹具
  const traces = f_traceCommits(f, a.id);
  assert.equal(traces.length, 1, '删除应只产生一条留痕提交');
  assert.ok(!traces[0].paths.includes(f_SHARED), '留痕提交不得包含共享测试文件');
  assert.ok(!traces[0].paths.includes(f_ID_FIXTURE), '留痕提交不得包含未登记为独占的夹具');
});

/**
 * 场景：SC-10 看板删除条目时，专属测试文件有未提交改动则删除被阻止，条目与文件保持不变。
 * 输入：【文件】待接受条目和本单一个还没提交（未跟踪）的专属测试文件；点卡片「删除」并确认。
 * 预期：删除请求被拒绝（4xx）；结果提示为错误样式，说明条目未删除并列出冲突路径；条目仍在看板、
 * 目录与状态保留；测试文件逐字不变且仍是未跟踪；没有留痕提交。
 * 单号：BUG-20261124-002。
 */
test('SC-10 看板删除时测试文件有未提交改动则阻止删除', async function testBoardDeleteBlockedByUncommittedTestFile(t) {
  // 输入：【文件】待接受条目；本单的专属测试文件未提交（未跟踪）
  const a = i_item(1);
  const f = await i_openReqBoard(t, i_boardData({ items: [a], gitChanges: [`?? ${f_TEST}`], seed(filesystem) { f_seedTestFiles(filesystem, [f_TEST]); } }));
  assert.equal(f.environment.git.i_isCommitted(f_TEST), false, '基线：专属测试文件应未提交');
  // 输入：点卡片「删除」并确认
  await i_row(f, a.id).locator(i_SEL.deleteButton).click();
  await f_confirmDelete(f, a.id);
  // 预期 1：删除请求被拒绝（4xx）
  const [response] = f.requests('DELETE', `/api/item/${a.id}`);
  assert.ok(response.response.status >= 400 && response.response.status < 500, `有未提交改动时删除请求应被拒绝：${response.response.status}`);
  // 预期 2：错误样式的结果提示说明条目未删除并列出冲突路径
  const toast = await f_readToast(f);
  assert.match(toast.className, /\berr\b/, `删除被阻止的结果提示应为错误样式：${toast.className}`);
  assert.ok(toast.text.includes(`未删除 ${a.id}`), `结果提示应说明条目未被删除：${toast.text}`);
  assert.ok(toast.text.includes(f_TEST), `结果提示应列出有未提交改动的文件：${toast.text}`);
  // 预期 3：条目仍在看板、目录与状态保留；测试文件逐字不变且仍是未跟踪；没有留痕提交
  await expect(i_row(f, a.id), '删除被阻止时条目应仍在看板上').toHaveCount(1);
  assert.equal(f.environment.fs.exists(i_itemDirectory(a)), true, '删除被阻止时条目目录应保留');
  assert.equal(i_readItems(f).length, 1, '删除被阻止时状态文件应保留');
  assert.equal(f.environment.fs.readTextFile(f_path(f_TEST)), f_content(f_TEST), '未提交的测试文件不得删除或改写');
  assert.equal(f.environment.git.i_run(['status', '--porcelain', '--', f_TEST]).stdout.trim(), `?? ${f_TEST}`, '未提交的测试文件应仍是未跟踪');
  assert.equal(f_traceCommits(f, a.id).length, 0, '删除被阻止时不应产生留痕提交');
});

/**
 * 场景：SC-11 看板删除条目时某个测试文件删除失败，条目保留、已删除的文件被恢复，排除故障后可重试。
 * 输入：【文件】待接受条目与 2 个已入库的本单专属测试文件；【故障】路径排在后面的那个文件删除
 * （rmSync / unlinkSync）返回 EACCES；从详情抽屉点「删除」并确认；随后排除故障，从卡片重试。
 * 预期：错误样式的结果提示说明条目未删除，指出删除失败的文件与原因；条目仍在看板、目录保留；先删掉
 * 的文件已恢复成原内容且 Git 无差异；没有留痕提交。排除故障后重试成功，两个文件都被删除。
 * 单号：BUG-20261124-002。
 */
test('SC-11 看板删除时测试文件删除失败则保留条目并恢复已删文件', async function testBoardDeleteRestoresFilesWhenRemovalFails(t) {
  // 输入：【文件】待接受条目与 2 个已入库的专属测试文件；【故障】后一个文件删除返回 EACCES
  const a = i_item(1);
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(filesystem) { f_seedTestFiles(filesystem, [f_TEST, f_SECOND]); } }));
  const removeRm = liteFs.t_inject({ op: 'rmSync', matches: (target) => target.endsWith(f_SECOND), code: 'EACCES' });
  const removeUnlink = liteFs.t_inject({ op: 'unlinkSync', matches: (target) => target.endsWith(f_SECOND), code: 'EACCES' });
  let toast;
  try {
    // 输入：打开详情抽屉，点「删除」并确认
    await i_openItem(f, a.id);
    await f.page.locator(i_SEL.drawerDeleteButton).click();
    await f_confirmDelete(f, a.id);
    // 预期 1：读取结果提示
    toast = await f_readToast(f);
  } finally { removeRm(); removeUnlink(); }
  // 预期 1：错误样式的结果提示说明条目未删除，指出删除失败的文件与原因
  assert.match(toast.className, /\berr\b/, `测试文件删除失败的结果提示应为错误样式：${toast.className}`);
  assert.ok(toast.text.includes(`未删除 ${a.id}`), `结果提示应说明条目未被删除：${toast.text}`);
  assert.ok(toast.text.includes('删除失败'), `结果提示应有删除失败的说明：${toast.text}`);
  assert.ok(toast.text.includes(f_SECOND), `结果提示应指出删除失败的文件：${toast.text}`);
  assert.ok(toast.text.includes('EACCES'), `结果提示应带出失败原因：${toast.text}`);
  // 预期 2：条目仍在看板、目录保留；先删掉的文件已恢复成原内容且 Git 无差异；没有留痕提交
  await expect(i_row(f, a.id), '测试文件删除失败时条目应仍在看板上').toHaveCount(1);
  assert.equal(f.environment.fs.exists(i_itemDirectory(a)), true, '测试文件删除失败时条目目录应保留');
  assert.equal(f.environment.fs.readTextFile(f_path(f_TEST)), f_content(f_TEST), `本次已删除的 ${f_TEST} 应恢复成原内容`);
  assert.equal(f.environment.git.i_run(['status', '--porcelain', '--', f_TEST]).stdout.trim(), '', `恢复后的 ${f_TEST} 不应留下 Git 差异`);
  assert.equal(f.environment.git.i_isCommitted(f_SECOND), true, '删除失败的文件应仍在 HEAD 里');
  assert.equal(f_traceCommits(f, a.id).length, 0, '测试文件删除失败时不应产生留痕提交');
  // 输入：排除故障后从卡片重试
  await f_closeDrawerIfOpen(f);
  await i_row(f, a.id).locator(i_SEL.deleteButton).click();
  await f_confirmDelete(f, a.id, '删除', 2);
  // 预期 3：重试成功，两个文件都被删除
  await expect(f.page.locator(i_SEL.toast), '重试成功的结果提示应说明同步删除的文件数量').toContainText('同步删除 2 个测试文件');
  await expect.poll(() => i_readItems(f).length, { message: '重试成功后条目应从看板消失' }).toBe(0);
  assert.equal(f.environment.fs.exists(f_path(f_TEST)), false, '重试成功后前一个测试文件应从磁盘删除');
  assert.equal(f.environment.fs.exists(f_path(f_SECOND)), false, '重试成功后后一个测试文件应从磁盘删除');
});

/**
 * 场景：SC-12 看板删除后带清单的结果提示停留时间足够读完，再自动消失。
 * 输入：【文件】待接受条目与本单一个已入库的专属测试文件；【界面/时钟】page.clock 冻结时间后点卡片
 * 「删除」并确认，快进 4 秒，再快进 5 秒。
 * 预期：带清单的结果提示出现；4 秒后仍在显示（超过普通提示的 3.2 秒）；累计 9 秒后自动消失
 * （与带操作按钮提示的 8 秒停留时长同口径）。
 * 单号：BUG-20261124-002。
 */
test('SC-12 看板删除后带清单的结果提示停留时间足够读完', async function testBoardDeleteListToastStaysReadable(t) {
  // 输入：【文件】待接受条目与本单一个已入库的专属测试文件；【界面/时钟】page.clock 冻结时间
  const a = i_item(1);
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(filesystem) { f_seedTestFiles(filesystem, [f_TEST]); } }));
  await f.page.clock.install({ time: new Date('2026-10-08T04:00:00Z') });
  await f.page.clock.pauseAt(new Date('2026-10-08T04:00:00Z'));
  try {
    // 输入：点卡片「删除」并确认
    await i_row(f, a.id).locator(i_SEL.deleteButton).click();
    await f_confirmDelete(f, a.id);
    const toast = f.page.locator(i_SEL.toast);
    // 预期 1：带清单的结果提示出现并列出已删除的测试文件
    await expect(toast, '删除完成后应出现结果提示').toBeVisible();
    const text = await toast.textContent();
    assert.ok(text.includes(f_TEST), `结果提示应列出已删除的测试文件：${text}`);
    // 输入：假时钟快进 4 秒——超过普通提示的 3.2 秒停留时长
    await f.page.clock.fastForward(4000);
    await f.page.clock.runFor(0);
    // 预期 2：清单仍在显示
    assert.equal(await toast.isVisible(), true, '4 秒后带清单的结果提示应仍在显示');
    // 输入：假时钟再快进 5 秒——累计 9 秒，超过带操作按钮提示的 8 秒停留时长
    await f.page.clock.fastForward(5000);
    await f.page.clock.runFor(0);
    // 预期 3：提示自动消失
    assert.equal(await toast.isVisible(), false, '累计 9 秒后结果提示应自动消失');
  } finally {
    // 共享页面收尾：解除时间冻结，避免假时钟停摆泄漏到后续用例
    await f.page.clock.resume();
  }
});

/**
 * 场景：SC-13 英文界面下，删除确认说明与同步删除清单、需人工检查清单里的新增文案同步译出。
 * 输入：【文件】待接受条目（用例文档登记了共享文件里的用例）、本单一个已入库的专属测试文件、共享测试
 * 文件、文件名带单号但未登记的夹具；切到英文界面后点卡片「删除」并确认。
 * 预期：确认框的英文说明提到专属且已提交的测试文件和未提交改动；结果提示译出同步删除清单、需人工
 * 检查清单（含共享文件路径、带单号夹具路径与「无法识别」提醒）；文件路径保持原样。
 * 单号：BUG-20261124-002。
 */
test('SC-13 英文界面下删除确认说明与同步删除清单同步译出', async function testBoardDeleteResultTranslatedInEnglish(t) {
  // 输入：【文件】待接受条目（用例文档登记了共享文件里的用例）；已入库的专属测试文件、共享测试文件、未登记的带单号夹具
  const a = i_item(1, { docs: { 'test-cases.md': f_casesDoc({ shared: true }) } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(filesystem) { f_seedTestFiles(filesystem, [f_TEST, f_SHARED, f_ID_FIXTURE]); } }));
  // 输入：切换顶栏语言按钮到英文，再点卡片「删除」；等确认框的既有词条译完（确认按钮变为 Delete）
  await f.page.locator('#btnLang').click();
  await i_row(f, a.id).locator(i_SEL.deleteButton).click();
  await expect(f.page.locator('.confirm-box').getByRole('button', { name: 'Delete', exact: true }), '确认框既有词条应先译成英文').toBeVisible();
  // 预期 1：确认框的英文说明提到专属且已提交的测试文件，以及未提交改动
  const message = await f.page.locator('.confirm-message').textContent();
  assert.match(message, /own committed test files/, `确认框的英文说明应提到专属且已提交的测试文件：${message}`);
  assert.match(message, /uncommitted changes/, `确认框的英文说明应提到未提交改动：${message}`);
  // 输入：确认删除（英文按钮 Delete）
  await f_confirmDelete(f, a.id, 'Delete');
  // 预期 2：结果提示译出同步删除清单与需人工检查清单，路径保持原样
  const text = await f_readToastInEnglish(f, 'Deleted');
  assert.ok(text.includes(`Deleted ${a.id}`), `英文结果提示首行应说明条目已删除：${text}`);
  assert.ok(text.includes('Also removed 1 test file'), `英文结果提示应译出同步删除清单：${text}`);
  assert.ok(text.includes(f_TEST), `英文结果提示应列出已删除的测试文件路径：${text}`);
  assert.match(text, /please check manually/i, `英文结果提示应译出需人工检查清单：${text}`);
  assert.ok(text.includes(f_SHARED), `英文结果提示应列出未删除的共享测试文件路径：${text}`);
  assert.ok(text.includes(f_ID_FIXTURE), `英文结果提示应列出未登记为独占的带单号夹具路径：${text}`);
  assert.match(text, /cannot be identified/i, `英文结果提示应译出「无法识别」提醒：${text}`);
});

/**
 * 场景：SC-14 英文界面下，删除被阻止的错误提示同样译出。
 * 输入：【文件】待接受条目和本单一个还没提交（未跟踪）的专属测试文件；切到英文界面后点卡片「删除」并
 * 确认。
 * 预期：结果提示为错误样式，英文说明条目未删除（Not deleted）并列出冲突路径；条目仍在看板上。
 * 单号：BUG-20261124-002。
 */
test('SC-14 英文界面下删除被阻止的提示同步译出', async function testBoardDeleteBlockedToastTranslatedInEnglish(t) {
  // 输入：【文件】待接受条目；本单的专属测试文件未提交（未跟踪）；切换顶栏语言按钮到英文
  const a = i_item(1);
  const f = await i_openReqBoard(t, i_boardData({ items: [a], gitChanges: [`?? ${f_TEST}`], seed(filesystem) { f_seedTestFiles(filesystem, [f_TEST]); } }));
  await f.page.locator('#btnLang').click();
  await i_row(f, a.id).locator(i_SEL.deleteButton).click();
  await expect(f.page.locator('.confirm-box').getByRole('button', { name: 'Delete', exact: true }), '确认框既有词条应先译成英文').toBeVisible();
  // 输入：确认删除（英文按钮 Delete）
  await f_confirmDelete(f, a.id, 'Delete');
  // 预期 1：错误样式的结果提示用英文说明条目未删除，并列出冲突路径
  const toast = await f_readToast(f);
  assert.match(toast.className, /\berr\b/, `删除被阻止的结果提示应为错误样式：${toast.className}`);
  await expect.poll(() => f.page.locator(i_SEL.toast).textContent(), { message: '结果提示首行应按词条译成英文' }).toContain('Not deleted');
  const text = await f.page.locator(i_SEL.toast).textContent();
  assert.ok(text.includes(`Not deleted ${a.id}`), `英文结果提示应说明条目未被删除：${text}`);
  assert.ok(text.includes(f_TEST), `英文结果提示应列出有未提交改动的文件：${text}`);
  // 预期 2：条目仍在看板上
  await expect(i_row(f, a.id), '删除被阻止时条目应仍在看板上').toHaveCount(1);
  assert.equal(f.environment.fs.exists(i_itemDirectory(a)), true, '删除被阻止时条目目录应保留');
});

/**
 * 场景：SC-22 看板删除带干净工作区的条目时，一并清理工作区和专属测试文件，确认框与结果提示同时说明两样。
 * 输入：【文件】启用 litenvi 的项目；已接受条目经 AI 分析（没有留下分析产出）后工作区停放，再被人工退回
 * 待接受；用例文档把一个夹具登记为独占；已入库且无未提交改动的 2 个专属测试文件和 1 个独占夹具；点卡片
 * 「删除」，读确认框，点「删除」并等删除请求返回。
 * 预期：确认框既给出工作区路径（说明会一并清理工作区），也说明会一并删除专属且已提交的测试文件；删除
 * 请求成功，结果提示是成功样式，同时说明已清理关联工作区和同步删除 3 个测试文件并列出三个路径；条目从
 * 看板消失；工作区目录、两条分支与工作区记录消失；三个文件从磁盘删除；删除留痕提交包含它们的删除。
 * 单号：BUG-20261124-002。
 */
test('SC-22 看板删除带干净工作区的条目时一并清理工作区和测试文件并同时说明两样', async function testBoardDeleteCleansWorktreeAndTestFilesTogether(t) {
  // 输入：【文件】待接受条目（夹具登记为独占）带干净的工作区；已入库的 2 个专属测试文件、独占夹具
  const owned = [f_TEST, f_SECOND, f_EXCLUSIVE];
  const a = i_item(1, { status: 'accepted', docs: { 'test-cases.md': f_casesDoc({ exclusive: [f_EXCLUSIVE] }) } });
  const { f, view } = await f_openBoardWithWorktree(t, { item: a, seed(filesystem) { f_seedTestFiles(filesystem, owned); } });
  const parked = f_worktreeSnapshot(f, a.id, view);
  assert.equal(typeof view?.path, 'string', '基线：领取分析后条目应有工作区');
  assert.deepEqual(parked, { dirExists: true, branchExists: true, bookmarkExists: true, recordExists: true }, '基线：工作区目录、两条分支与记录应都在');
  assert.equal(f.environment.git.i_run(['merge-base', '--is-ancestor', view.bookmark, 'dev']).status, 0, '基线：书签分支不应有未合回 dev 的提交');
  for (const file of owned) assert.equal(f.environment.git.i_isCommitted(file), true, `基线：${file} 应已入库`);
  // 输入：点卡片「删除」，读确认框
  await i_row(f, a.id).locator(i_SEL.deleteButton).click();
  const box = f.page.locator('.confirm-box');
  await expect(box, '点删除后应出现确认框').toBeVisible();
  const boxText = await box.textContent();
  // 预期 1：确认框同时说明会一并清理工作区（给出工作区路径）和会一并删除专属且已提交的测试文件
  assert.ok(boxText.includes(view.path), `条目带工作区时确认框应给出会一并清理的工作区路径：${boxText}`);
  assert.match(boxText, /专属且已提交的测试文件/, `确认框应说明会一并删除专属且已提交的测试文件：${boxText}`);
  // 输入：确认删除
  await f_confirmDelete(f, a.id);
  // 预期 2：删除请求成功，结果提示是成功样式
  const [response] = f.requests('DELETE', `/api/item/${a.id}`);
  assert.ok(response.response.status >= 200 && response.response.status < 300, `条目与工作区都干净时删除请求应成功：${response.response.status}`);
  const { text, className } = await f_readToast(f);
  assert.doesNotMatch(className, /\berr\b/, `删除成功的结果提示不应是错误样式：${className}`);
  // 预期 3：结果提示同时说明已清理关联工作区和同步删除 3 个测试文件（含路径）
  assert.ok(text.includes(`已删除 ${a.id}`), `结果提示应说明条目已删除：${text}`);
  assert.match(text, /已清理关联工作区/, `结果提示应说明已清理关联工作区：${text}`);
  assert.ok(text.includes('同步删除 3 个测试文件'), `结果提示应说明同步删除的文件数量：${text}`);
  for (const file of owned) assert.ok(text.includes(file), `结果提示应列出已删除的文件：${text}`);
  // 预期 4：条目从看板消失；工作区目录、两条分支与工作区记录消失；三个文件从磁盘删除
  await expect.poll(() => i_readItems(f).length, { message: '条目应从看板消失' }).toBe(0);
  assert.equal(f.environment.fs.exists(i_itemDirectory(a)), false, '条目目录应已移除');
  assert.deepEqual(f_worktreeSnapshot(f, a.id, view), { dirExists: false, branchExists: false, bookmarkExists: false, recordExists: false }, '工作区目录、两条分支与记录应随条目一并清理');
  for (const file of owned) assert.equal(f.environment.fs.exists(f_path(file)), false, `${file} 应从磁盘删除`);
  // 预期 5：删除留痕提交只有一条、主题不变，包含三个文件的删除
  const traces = f_traceCommits(f, a.id);
  assert.equal(traces.length, 1, '删除应只产生一条留痕提交');
  assert.ok(traces[0].subject.startsWith('doc: 删除待接受条目'), `留痕提交主题应保持不变：${traces[0].subject}`);
  for (const file of owned) assert.ok(traces[0].paths.includes(file), `留痕提交应包含 ${file} 的删除`);
});

/**
 * 场景：SC-23 英文界面下，清理工作区与同步删除测试文件的说明在确认框和结果提示里同步译出。
 * 输入：【文件】同 SC-22 的待接受条目（带干净的工作区，已入库的 2 个专属测试文件和 1 个独占夹具）；切到
 * 英文界面后点卡片「删除」，读确认框，点「Delete」并等删除请求返回。
 * 预期：英文确认框给出工作区路径，并提到专属且已提交的测试文件（own committed test files）；英文结果提示
 * 说明条目已删除（Deleted）、已清理关联工作区（separate workspace removed）和同步删除 3 个测试文件
 * （Also removed），三个路径原样列出；工作区目录与记录消失，条目从看板消失。
 * 单号：BUG-20261124-002。
 */
test('SC-23 英文界面下清理工作区与同步删除测试文件的说明同步译出', async function testBoardWorktreeAndTestFileCleanupTranslatedInEnglish(t) {
  // 输入：【文件】同 SC-22 的条目与文件；切换顶栏语言按钮到英文
  const owned = [f_TEST, f_SECOND, f_EXCLUSIVE];
  const a = i_item(1, { status: 'accepted', docs: { 'test-cases.md': f_casesDoc({ exclusive: [f_EXCLUSIVE] }) } });
  const { f, view } = await f_openBoardWithWorktree(t, { item: a, seed(filesystem) { f_seedTestFiles(filesystem, owned); } });
  assert.deepEqual(f_worktreeSnapshot(f, a.id, view), { dirExists: true, branchExists: true, bookmarkExists: true, recordExists: true }, '基线：工作区目录、两条分支与记录应都在');
  await f.page.locator('#btnLang').click();
  // 输入：点卡片「删除」；等确认框的既有词条译完（确认按钮变为 Delete）
  await i_row(f, a.id).locator(i_SEL.deleteButton).click();
  await expect(f.page.locator('.confirm-box').getByRole('button', { name: 'Delete', exact: true }), '确认框既有词条应先译成英文').toBeVisible();
  // 预期 1：英文确认框同时给出工作区路径和专属测试文件的说明
  const boxText = await f.page.locator('.confirm-box').textContent();
  assert.ok(boxText.includes(view.path), `英文确认框应给出会一并清理的工作区路径：${boxText}`);
  assert.match(boxText, /own committed test files/, `英文确认框应说明会一并删除专属且已提交的测试文件：${boxText}`);
  // 输入：确认删除（英文按钮 Delete）
  await f_confirmDelete(f, a.id, 'Delete');
  // 预期 2：英文结果提示同时说明已清理关联工作区和同步删除 3 个测试文件，路径原样
  const text = await f_readToastInEnglish(f, 'Deleted');
  assert.ok(text.includes(`Deleted ${a.id}`), `英文结果提示首行应说明条目已删除：${text}`);
  assert.match(text, /separate workspace removed/, `英文结果提示应说明已清理关联工作区：${text}`);
  assert.ok(text.includes('Also removed 3 test file'), `英文结果提示应译出同步删除清单：${text}`);
  for (const file of owned) assert.ok(text.includes(file), `英文结果提示应列出已删除的文件路径：${file}`);
  // 预期 3：工作区目录与记录消失；条目从看板消失
  assert.deepEqual(f_worktreeSnapshot(f, a.id, view), { dirExists: false, branchExists: false, bookmarkExists: false, recordExists: false }, '工作区目录、两条分支与记录应随条目一并清理');
  await expect.poll(() => i_readItems(f).length, { message: '条目应从看板消失' }).toBe(0);
  assert.equal(f.environment.fs.exists(i_itemDirectory(a)), false, '条目目录应已移除');
});
