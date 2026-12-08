// 检视报告「测试用例覆盖率」复制按钮携带条目信息：真实页面与生产前后端，报告播种内存卷，
// 只控制剪贴板与复制失败两个环境边界。BUG-20261126-009。
// 断言口径：条目信息与「未覆盖」说明的排版由实现选择，用例只看内容包含性；等待复制完成只认
// 「剪贴板已不再是操作前内容」或「已带上清单行」，不把整串相等当完成条件（整串相等与「含条目
// 信息」互斥，修复后永远等不到）；清单部分按现行「路径: 行号」整段原样核对。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { i_boardData, i_clipboard, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT, i_readState } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem, i_SEL } from '../../lib/req-selectors.mjs';

const f_source = '// 上下文起点\nexport const first = 1;\n// 中间上下文\nexport const second = 2;\nexport const third = 3;\n// 上下文终点\n';
const f_other = '// 另一个文件\nexport const other = 9;\n';
// 清单期望：与现行复制口径一致的「路径: 行号」两行全文。修复后剪贴板应在条目信息与说明之后
// 原样带上这一整段（整段连续出现＝格式、顺序、内容都没变）。它只是清单部分的输入期望，
// 不是预置的复制产物——条目信息与说明仍须由生产复制逻辑拼入。
const f_listText = 'scripts/demo.mjs: 2, 4-5\nscripts/other.mjs: 2';
// 剪贴板基线：每次复制前先写入，用来判断「已重新写入」与「保持原内容」。
const f_baseline = '复制前的内容';

// 私有：只构造覆盖率报告输入，不预置复制产物。表格行格式沿用生产 coverage-report.md
// 的「# 文件 | 未覆盖行」两列清单（REQ-20261031-001 口径），三反引号 text 围栏按
// REQ-20261124-006 既有用例同样可渲染。
function f_report(rows) {
  const lines = rows.length
    ? ['# file | uncovered lines', ...rows.map(([file, ranges]) => `# ${file} | ${ranges}`)]
    : ['（无未覆盖行——本单新增行均已覆盖或无本单新增行）'];
  return ['# 测试覆盖率报告', '', '## 用例统计', '', '- 用例总数：2', '- 通过：2', '- 失败：0',
    '', '## 覆盖率', '', '```text', ...lines, '```', ''].join('\n');
}

// 私有：复现用 Bug 条目——标题与两个文件路径都不含「未覆盖」，剪贴板里出现该表述只能来自
// 复制逻辑加的清单性质说明。
function f_copyItem() {
  return i_item(1, {
    id: 'BUG-20261001-009', type: 'bug', status: 'accepted',
    title: '复制按钮缺少条目信息',
    docs: { 'coverage-report.md': f_report([['scripts/demo.mjs', '2, 4-5'], ['scripts/other.mjs', '2']]) },
  });
}

// 私有：报告渲染完成的识别文本——有未覆盖行时取第一个文件路径，空报告取空态说明的开头。
function f_reportMarker(item) {
  const match = /^# (\S+) \|/m.exec(item.docs['coverage-report.md']);
  return match ? match[1] : '（无未覆盖行';
}

// 私有：打开指定条目的详情，等基本信息摘要区里该条目自己的报告（未覆盖行清单或空态
// 说明）渲染出来，避免把上一个条目的报告当成当前条目的。
async function f_showCoverage(fixture, item) {
  await i_openItem(fixture, item.id);
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示，下面的等待即就绪信号。
  await fixture.page.locator('#reportSummary [data-summary-block="runs"] .coverage-report pre', { hasText: f_reportMarker(item) }).first().waitFor({ state: 'visible' });
}

// 私有：装配真实看板与给定条目（同一状态泳道，工作区放两份源码供查看代码入口识别），
// 打开第一条的「代码检视」页签并等其报告渲染。
async function f_open(t, items) {
  const fixture = await i_openReqBoard(t, i_boardData({ items, seed(fs) {
    fs.mkdirSync(`${i_PROJECT_ROOT}/scripts`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/demo.mjs`, f_source);
    fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/other.mjs`, f_other);
  } }));
  await i_lane(fixture, items[0].status);
  await f_showCoverage(fixture, items[0]);
  return fixture;
}

/**
 * 场景：在基本信息摘要区的「测试用例覆盖率」块点复制，剪贴板应同时包含条目信息、未覆盖行说明与清单。
 * 输入：【条目】Bug BUG-20261001-009「复制按钮缺少条目信息」，报告列 demo.mjs 2、4-5 与 other.mjs 2；
 * 【界面】先写入剪贴板原文「复制前的内容」，点块头「复制」。
 * 预期：复制成功反馈保留；剪贴板文本包含条目完整编号、标题原文与「未覆盖」性质说明（本单
 * 新行为），「路径: 行号」清单整段保持原格式、原顺序、原内容且每个文件恰好出现一次；复制动作
 * 只读，不改报告、条目状态，不发业务写请求。
 * 单号：BUG-20261126-009（EXPECT-01）
 */
test('SC-01 复制内容包含条目信息、未覆盖行说明与清单', async function testCopyCarriesItemInfoAndNote(t) {
  // 输入：有未覆盖行的报告，先在剪贴板放原内容作为基线。
  const item = f_copyItem();
  const f = await f_open(t, [item]);
  const reportPath = `${i_itemDirectory(item)}/coverage-report.md`;
  const report = f.environment.fs.readTextFile(reportPath);
  const state = JSON.stringify(i_readState(f, item.id));
  const writes = f.requests('POST', /.*/).length;
  await liteBrowser.t_clipboard.t_mock({ text: f_baseline }); // REQ-20261208-005：预置内容经剪贴板门面
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); }); // 本例装配的内存剪贴板随例卸载
  assert.equal(await i_clipboard(f), f_baseline, '操作前剪贴板应为写入的原内容（基线）');

  // 操作：从真实按钮触发生产复制逻辑。
  await f.page.locator('[data-summary-copy]').click();
  // 预期 1：复制执行完成——剪贴板已被重新写入（完成信号只看「不再是原内容」，整串排版不断言）。
  await expect.poll(() => i_clipboard(f), { message: '点复制后剪贴板应被重新写入' }).not.toBe(f_baseline);
  await expect(f.page.locator(i_SEL.toast), '复制成功应保留明确反馈').toContainText('已复制');
  const text = await i_clipboard(f);

  // 预期 2（本单新行为）：条目完整编号、标题原文与「未覆盖」说明——本例标题与路径都不含
  // 「未覆盖」，该表述只能来自复制逻辑加的清单性质说明。
  assert.ok(text.includes(item.id), `复制内容应包含条目完整编号 ${item.id}，实际剪贴板文本：${text}`);
  assert.ok(text.includes(item.title), `复制内容应包含条目标题原文「${item.title}」，实际剪贴板文本：${text}`);
  assert.ok(text.includes('未覆盖'), `复制内容应说明清单是未覆盖行（含「未覆盖」表述），实际剪贴板文本：${text}`);

  // 预期 3：加入条目信息不得破坏清单——「路径: 行号」清单整段连续出现（格式、顺序、内容不变）。
  assert.ok(text.includes(f_listText), `未覆盖行清单应整段保持「路径: 行号」原格式与顺序，实际剪贴板文本：${text}`);
  // 预期 4：清单行数与报告列出的未覆盖文件数一致——每个文件恰好出现一次，不丢行、不重复。
  for (const line of f_listText.split('\n')) {
    assert.equal(text.split(line).length - 1, 1, `清单行「${line}」应恰好出现一次，实际剪贴板文本：${text}`);
  }

  // 预期 5：独立事实核对——复制只读，不改报告与条目状态，不发业务写请求。
  assert.equal(f.environment.fs.readTextFile(reportPath), report, '复制不能改覆盖率报告');
  assert.equal(JSON.stringify(i_readState(f, item.id)), state, '复制不能修改条目状态');
  assert.equal(f.requests('POST', /.*/).length, writes, '复制不能发业务写请求');
});

/**
 * 场景：先后打开两个条目并各点一次复制，第二次复制带的是当前条目的信息与清单。
 * 输入：【条目】需求 REQ-20261001-001「告警阈值支持按项目配置」（报告列 scripts/alpha.mjs 7、9）与
 * Bug BUG-20261001-009「未覆盖行高亮错位 | 含 3 个区间」（标题自带「未覆盖」「|」和数字；报告列
 * scripts/beta.mjs 3、8 与 scripts/gamma.mjs 12）；【界面】在需求的基本信息摘要区点「复制」，再切到
 * Bug 的基本信息摘要区点「复制」。
 * 预期：第二次复制后剪贴板含 Bug 的完整编号、标题原文（特殊字符原样保留）、独立于标题的
 * 「未覆盖」说明与 Bug 的清单整段；上一个条目的编号、标题与清单行都不残留。
 * 单号：BUG-20261126-009（EXPECT-01）
 */
test('SC-02 切换条目后复制带当前条目的信息与清单', async function testCopyCarriesCurrentItemAfterSwitch(t) {
  // 输入：同泳道的两个条目各带一份报告；先在需求 A 的基本信息摘要区点复制，让剪贴板带上 A 的清单。
  const a = i_item(1, {
    status: 'accepted', title: '告警阈值支持按项目配置',
    docs: { 'coverage-report.md': f_report([['scripts/alpha.mjs', '7, 9']]) },
  });
  const b = i_item(1, {
    id: 'BUG-20261001-009', type: 'bug', status: 'accepted', title: '未覆盖行高亮错位 | 含 3 个区间',
    docs: { 'coverage-report.md': f_report([['scripts/beta.mjs', '3, 8'], ['scripts/gamma.mjs', '12']]) },
  });
  const listB = 'scripts/beta.mjs: 3, 8\nscripts/gamma.mjs: 12';
  const f = await f_open(t, [a, b]);
  await f.page.locator('[data-summary-copy]').click();
  // 预期 1：A 的清单先进入剪贴板（作为后面「不残留」判断的操作前事实）。
  await expect.poll(() => i_clipboard(f), { message: '条目 A 点复制后剪贴板应带上 A 的未覆盖行清单' }).toContain('scripts/alpha.mjs: 7, 9');

  // 操作：切换到 Bug B 的详情，等 B 自己的报告渲染后再点复制。
  await f_showCoverage(f, b);
  await f.page.locator('[data-summary-copy]').click();
  // 预期 2：B 的清单进入剪贴板（完成信号）。
  await expect.poll(() => i_clipboard(f), { message: '切到条目 B 点复制后剪贴板应带上 B 的未覆盖行清单' }).toContain('scripts/beta.mjs: 3, 8');
  const text = await i_clipboard(f);

  // 预期 3：带的是当前条目 B 的完整编号与标题原文（标题含「|」与数字也原样保留）。
  assert.ok(text.includes(b.id), `复制内容应包含当前条目完整编号 ${b.id}，实际剪贴板文本：${text}`);
  assert.ok(text.includes(b.title), `复制内容应包含当前条目标题原文「${b.title}」，实际剪贴板文本：${text}`);
  // 预期 4：清单是 B 的，整段保持「路径: 行号」原格式与顺序。
  assert.ok(text.includes(listB), `未覆盖行清单应是条目 B 的清单且整段保持原格式，实际剪贴板文本：${text}`);
  // 预期 5：上一个条目 A 的编号、标题与清单行都不残留。
  assert.ok(!text.includes(a.id), `复制内容不应混入上一个条目的编号 ${a.id}，实际剪贴板文本：${text}`);
  assert.ok(!text.includes(a.title), `复制内容不应混入上一个条目的标题「${a.title}」，实际剪贴板文本：${text}`);
  assert.ok(!text.includes('scripts/alpha.mjs'), `复制内容不应混入上一个条目的清单行，实际剪贴板文本：${text}`);
  // 预期 6：「未覆盖」说明独立出现——B 的标题本身带「未覆盖」，去掉标题与清单后仍应找到说明。
  const note = text.replace(b.title, '').replace(listB, '');
  assert.ok(note.includes('未覆盖'), `去掉标题与清单后仍应有「未覆盖」说明（说明不能只靠标题带出），实际剪贴板文本：${text}`);
});

/**
 * 场景：报告没有未覆盖行时点复制，维持「无未覆盖行可复制」且不写入空壳内容。
 * 输入：【条目】BUG-20261001-009，报告为无未覆盖行空态；剪贴板先写入「复制前的内容」。
 * 预期：提示无未覆盖行可复制，剪贴板保留原内容，不出现只有条目信息、没有清单的复制。
 * 单号：BUG-20261126-009（EXPECT-02 现状护栏，不登记红灯）
 */
test('SC-G1 无未覆盖行不复制空壳内容', async function testEmptyReportKeepsClipboard(t) {
  // 输入：无未覆盖行的报告与既有剪贴板内容。
  const f = await f_open(t, [i_item(1, {
    id: 'BUG-20261001-009', type: 'bug', status: 'accepted', title: '复制按钮缺少条目信息',
    docs: { 'coverage-report.md': f_report([]) },
  })]);
  await liteBrowser.t_clipboard.t_mock({ text: f_baseline }); // REQ-20261208-005：预置内容经剪贴板门面
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); }); // 本例装配的内存剪贴板随例卸载
  assert.equal(await i_clipboard(f), f_baseline, '操作前剪贴板应为写入的原内容（基线）');

  // 操作：点复制。
  await f.page.locator('[data-summary-copy]').click();
  // 预期：明确提示且剪贴板保持原内容。
  await expect(f.page.locator(i_SEL.toast), '空态应提示无未覆盖行可复制').toContainText('无未覆盖行可复制');
  assert.equal(await i_clipboard(f), f_baseline, '空态不得覆盖剪贴板或复制只有条目信息的空壳内容');
});

/**
 * 场景：剪贴板写入被浏览器拒绝时，维持失败反馈并保留原剪贴板内容；恢复后重试复制完整内容。
 * 输入：【条目】BUG-20261001-009 有未覆盖行；【界面】剪贴板原文「复制前的内容」；【环境】writeText
 * 抛权限异常、execCommand 拦截 copy（一次性故障，finally 恢复）。
 * 预期：提示复制失败，剪贴板保留「复制前的内容」；恢复后再次点击提示已复制，剪贴板按 EXPECT-01
 * 带上条目完整编号、标题原文、「未覆盖」说明与整段清单（本单新行为）。
 * 单号：BUG-20261126-009（EXPECT-02）
 */
test('SC-03 复制失败保留原剪贴板且重试后复制完整内容', async function testCopyFailureKeepsClipboardAndRetryCopiesFullContent(t) {
  // 输入：有未覆盖行的报告、原剪贴板内容与一次性剪贴板故障。
  const item = f_copyItem();
  const f = await f_open(t, [item]);
  await liteBrowser.t_clipboard.t_mock({ text: f_baseline }); // REQ-20261208-005：预置内容经剪贴板门面
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); }); // 本例装配的内存剪贴板随例卸载
  assert.equal(await i_clipboard(f), f_baseline, '操作前剪贴板应为写入的原内容（基线）');
  // 故障注入：writeError 令页面经门面的写入失败（触发页面既定 execCommand 降级），浏览器原生
  // copy 命令保持原样用 evaluateHandle 拦截（document 为浏览器内置全局）。
  await liteBrowser.t_clipboard.t_mock({ text: f_baseline, writeError: new Error('剪贴板权限被拒绝') });
  const restore = await f.page.evaluateHandle(() => {
    const ownExecCommand = Object.getOwnPropertyDescriptor(document, 'execCommand');
    const execCommand = document.execCommand.bind(document);
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: (command, ...args) => command === 'copy' ? false : execCommand(command, ...args),
    });
    return () => {
      if (ownExecCommand) Object.defineProperty(document, 'execCommand', ownExecCommand);
      else delete document.execCommand;
    };
  });
  try {
    // 操作：故障期间点复制。
    await f.page.locator('[data-summary-copy]').click();
    // 预期 1：失败反馈明确，原剪贴板内容不丢。
    await expect(f.page.locator(i_SEL.toast), '复制失败应提示用户').toContainText('复制失败');
    assert.equal(await i_clipboard(f), f_baseline, '复制失败时剪贴板应保留原内容');
  } finally {
    await restore.evaluate(reset => reset());
    await restore.dispose();
  }

  // 操作：恢复剪贴板能力（卸载内存剪贴板回到透传）后重试同一按钮。
  await liteBrowser.t_clipboard.t_unmock();
  await f.page.locator('[data-summary-copy]').click();
  // 预期 2：重试成功——剪贴板被重新写入并给出成功反馈。
  await expect.poll(() => i_clipboard(f), { message: '恢复后重试应重新写入剪贴板' }).not.toBe(f_baseline);
  await expect(f.page.locator(i_SEL.toast), '重试成功应提示已复制').toContainText('已复制');
  const text = await i_clipboard(f);
  // 预期 3（本单新行为）：重试成功后复制的是完整内容——条目完整编号、标题原文、「未覆盖」说明。
  assert.ok(text.includes(item.id), `重试复制内容应包含条目完整编号 ${item.id}，实际剪贴板文本：${text}`);
  assert.ok(text.includes(item.title), `重试复制内容应包含条目标题原文「${item.title}」，实际剪贴板文本：${text}`);
  assert.ok(text.includes('未覆盖'), `重试复制内容应说明清单是未覆盖行（含「未覆盖」表述），实际剪贴板文本：${text}`);
  // 预期 4：清单整段保持「路径: 行号」原格式与顺序。
  assert.ok(text.includes(f_listText), `重试复制内容的清单应整段保持原格式与顺序，实际剪贴板文本：${text}`);
});
