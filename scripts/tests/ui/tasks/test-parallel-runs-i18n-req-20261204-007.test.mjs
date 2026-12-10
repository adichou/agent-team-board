// REQ-20261204-007 AI 测试支持 10 个需求并发——面板并行展示的补充用例（AI 测试（QA）补的 SC-17～SC-20）。
// 覆盖 SC-05 没走到的分支：英文界面的多在途列表（新增文案中英文同步）、条目编号链接跳转、
// 满员 10 个时的标题计数、本轮已开始但暂无在途的空态说明。
// 装配：非 Git 项目；运行账本预置在途（reserved）运行记录（形态与命令行领取产生的账本一致，
// 作为面板初始数据——多运行并行领取的 CLI 行为由命令行用例守护，本文件只验证面板如何呈现）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

const f_TEST_DIR = `${i_BOARD_ROOT}/runtime/test`;
const f_LOOP_FILE = `${f_TEST_DIR}/loop.json`;
const f_ZH = /[\u4e00-\u9fff]/;

// 私有：一条「待测试」条目（in-progress 且已上报）；number 越小上报越早。
function f_reported(number) {
  const reportedAt = `2026-12-04T01:${String(number).padStart(2, '0')}:00.000Z`;
  return i_item(number, {
    id: `REQ-20261204-${String(770 + number).padStart(3, '0')}`, title: `待测试条目 ${number}`, status: 'in-progress',
    agentCompletedAt: reportedAt,
    lastReport: { at: reportedAt, coverage: null, framework: 'node:test', summary: '开发自测通过', runId: null },
  });
}

// 私有：一条在途（reserved）运行记录——字段形态与领取回执落盘的运行记录一致，精简到面板渲染所需。
// 真实领取写 createdAt = 领取当时时间、reportedAt = 条目上报时间（agentCompletedAt），两个时间各表其义；
// REQ-20261204-008 口径下在途拦队列以「reportedAt === 条目当前上报时间」判定，夹具按真实形态对齐。
function f_reservedRecord(itemId, title, { runId, at, reportedAt = at, owner }) {
  return {
    version: 1, runId, itemId, type: 'requirement', itemTitle: title, owner, executor: 'subagent',
    phase: 'reserved', createdAt: at, startedAt: null, finishedAt: null, completedAt: null, reportedAt,
    reason: null, summary: null, issues: [], existingCaseRefs: [], claim: null,
    worktree: null, targetBranch: null, cases: [], counts: { green: 0, red: 0 },
    merge: null, mergeBackDeferred: null, transition: null, attempts: [],
  };
}

// 私有：第 number 条条目的在途运行记录（运行编号与开始时间按 number 区分先后；领取发生在上报数分钟后，
// reportedAt 取条目 agentCompletedAt——与命令行真实领取落盘的账本形态一致）。
function f_run(number) {
  const item = f_reported(number);
  return f_reservedRecord(item.id, item.title, {
    runId: `run-20261204-0120${String(number).padStart(2, '0')}-ab${String(number).padStart(2, '0')}`,
    at: `2026-12-04T01:20:${String(number).padStart(2, '0')}.000Z`,
    reportedAt: item.agentCompletedAt,
    owner: `qa-${number}`,
  });
}

// 私有：打开看板并进入任务页签「AI 测试」分区，返回夹具、抽屉与概况容器。
async function f_openTestOverview(t, items, runs) {
  const f = await i_openBoard(t, i_boardData({
    items, git: false,
    seed(fs) {
      for (const run of runs) {
        fs.mkdirSync(`${f_TEST_DIR}/runs/${run.runId}`, { recursive: true });
        fs.writeFileSync(`${f_TEST_DIR}/runs/${run.runId}/run.json`, JSON.stringify(run));
      }
      fs.writeFileSync(f_LOOP_FILE, JSON.stringify({ version: 1, aborted: false, startedAt: '2026-12-04T01:19:00.000Z', finishedAt: null }));
    },
  }));
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#batchDrawer [data-bmode="test"]').click();
  const drawer = f.page.locator('#batchDrawer');
  const overview = drawer.locator('.task-pane[data-pane="overview"][data-pane-scope="test"]');
  return { f, drawer, overview };
}

/**
 * 场景：SPEC-05 面板并行展示——英文界面下「当前运行」列表的新增文案全部有英文，不残留中文。
 * 输入：【页面】两条待测试条目 A、B；运行账本预置 A、B 两条在途运行记录（owner qa-1 / qa-2）；界面切到英文。
 * 预期 1：概况出现「Current runs」标题，并写明在途数 2 / 上限 10；预期 2：每张在途卡片带子代理会话、
 * 开始时间、已用时长三项英文标签；预期 3：概况里的在途列表与计数行不残留中文。
 * 单号：REQ-20261204-007（SC-17）。
 */
test('SPEC-05 SC-17 英文界面多在途列表文案同步', async function test_spec05_sc17_英文界面多在途列表文案同步(t) {
  const runA = f_run(1);
  const runB = f_run(2);
  const { f, overview } = await f_openTestOverview(t, [f_reported(1), f_reported(2)], [runA, runB]);
  // 输入：切到英文
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('html'), '切换后界面语言为英文').toHaveAttribute('lang', 'en');
  const head = overview.locator('.refine-active-head');
  // 预期 1：标题与在途数 / 上限
  await expect(head, '英文概况应有当前运行区块').toContainText('Current runs');
  const headText = await head.innerText();
  assert.match(headText, /\b2\s*\/\s*10\b/, `英文标题应写明在途 2 / 上限 10：${headText}`);
  assert.doesNotMatch(headText, f_ZH, `英文标题不应残留中文：${headText}`);
  // 预期 2：每张卡片三项英文标签
  const cards = overview.locator('.refine-run-card');
  await expect(cards, '概况应有两张在途卡片').toHaveCount(2);
  const cardTexts = await cards.allInnerTexts();
  for (const [index, owner] of [[0, 'qa-1'], [1, 'qa-2']]) {
    const text = cardTexts[index].replace(/\s+/g, ' ');
    assert.ok(text.includes(`Subagent session ${owner}`), `第 ${index + 1} 张卡片应带英文的子代理会话 ${owner}：${text}`);
    assert.match(text, /Started at \S/, `第 ${index + 1} 张卡片应带英文的开始时间：${text}`);
    assert.match(text, /Elapsed \d+:\d{2}/, `第 ${index + 1} 张卡片应带英文的已用时长：${text}`);
  }
  // 预期 3：不残留中文（条目标题是数据本身，按字符剔除后再查）
  const runsText = (await overview.locator('.refine-active-head').innerText()) + cardTexts.join('\n');
  assert.doesNotMatch(runsText.replaceAll('待测试条目 1', '').replaceAll('待测试条目 2', ''), f_ZH, `英文在途列表不应残留中文：${runsText}`);
  const statsText = await overview.locator('.task-stats').innerText();
  assert.match(statsText, /Processing\s*2/, `英文计数行「处理中」应为在途数 2：${statsText}`);
  assert.doesNotMatch(statsText, f_ZH, `英文计数行不应残留中文：${statsText}`);
});

/**
 * 场景：SPEC-05 面板并行展示——「当前运行」列表里的条目编号是链接，点击打开对应条目详情。
 * 输入：【页面】两条待测试条目 A、B 在途；鼠标点击 B 那张卡片的条目编号。
 * 预期 1：两张卡片的条目编号都带跳转属性与按钮语义，文字就是编号；预期 2：点击 B 的编号打开条目详情抽屉，
 * 抽屉顶部编号是 B；预期 3：不新开浏览器页签，AI 测试分区仍留在任务页。
 * 单号：REQ-20261204-007（SC-18）。
 */
test('SPEC-05 SC-18 当前运行列表的条目编号可跳转到条目详情', async function test_spec05_sc18_当前运行列表的条目编号可跳转到条目详情(t) {
  const runA = f_run(1);
  const runB = f_run(2);
  const { f, overview } = await f_openTestOverview(t, [f_reported(1), f_reported(2)], [runA, runB]);
  // 预期 1：两张卡片的编号都是链接
  for (const run of [runA, runB]) {
    const link = overview.locator('.refine-run-card [data-goto-item]').filter({ hasText: run.itemId });
    await expect(link, `${run.itemId} 的卡片应带条目编号链接`).toHaveCount(1);
    assert.equal(await link.getAttribute('role'), 'button', `${run.itemId} 的编号应按按钮语义提供给读屏`);
    assert.equal((await link.innerText()).trim(), run.itemId, `${run.itemId} 的链接文字就是编号本身`);
  }
  const pagesBefore = f.context.pages().length;
  // 输入：点击 B 的条目编号
  const linkB = overview.locator('.refine-run-card [data-goto-item]').filter({ hasText: runB.itemId });
  await linkB.click();
  const drawerTitle = f.page.locator('#drawer .drawer-title-row h2');
  await expect(drawerTitle, '点击编号应打开条目详情抽屉').toContainText(runB.itemTitle);
  // 预期 2：打开的是 B
  assert.equal((await f.page.locator('#drawer .card-top .cid').first().innerText()).trim(), runB.itemId, '详情抽屉顶部的编号应是被点击的 B');
  // 预期 3：不新开页签
  assert.equal(f.context.pages().length, pagesBefore, '点击条目编号不应新开浏览器页签');
});

/**
 * 场景：SPEC-05 面板并行展示——10 个在途（满员）时标题写明 10 / 10，计数行「处理中」为 10，10 张卡片全部列出。
 * 输入：【页面】10 条待测试条目；运行账本预置 10 条在途运行记录（owner qa-1…qa-10）。
 * 预期 1：概况列出 10 张在途卡片，10 个条目编号全部可见；预期 2：标题为「当前运行 10/10」；
 * 预期 3：计数行「处理中 10」「可领 0」。
 * 单号：REQ-20261204-007（SC-19）。
 */
test('SPEC-05 SC-19 满员10个在途时列表与计数如实', async function test_spec05_sc19_满员10个在途时列表与计数如实(t) {
  const numbers = Array.from({ length: 10 }, (_, index) => index + 1);
  const runs = numbers.map(f_run);
  const { overview } = await f_openTestOverview(t, numbers.map(f_reported), runs);
  // 预期 1：10 张卡片全部可见
  const cards = overview.locator('.refine-run-card');
  await expect(cards, '满员时概况应有 10 张在途卡片').toHaveCount(10);
  const text = await overview.innerText();
  for (const run of runs) {
    assert.ok(text.includes(run.itemId), `概况应列出在途条目 ${run.itemId}：${text.slice(0, 400)}`);
    assert.ok(text.includes(run.owner), `概况应列出在途运行的会话 ${run.owner}`);
  }
  // 预期 2：标题
  const headText = (await overview.locator('.refine-active-head').innerText()).replace(/\s+/g, '');
  assert.equal(headText, '当前运行10/10', `满员时标题应写明 10 / 10：${headText}`);
  // 预期 3：计数行
  const statsText = await overview.locator('.task-stats').innerText();
  assert.match(statsText, /处理中\s*10/, `计数行「处理中」应为 10：${statsText}`);
  assert.match(statsText, /可领\s*0/, `满员时没有可领条目，计数行「可领」应为 0：${statsText}`);
});

/**
 * 场景：SPEC-05 面板并行展示——本轮已开始、暂无在途运行（等待调度会话领取）时的空态说明，中英文都有。
 * 输入：【页面】两条待测试条目；本轮已开始，运行账本为空；读取概况 → 切到英文再读取。
 * 预期 1：中文显示「当前运行 0/10」与「没有在途运行：等待调度会话领取」；预期 2：计数行「处理中 0」；
 * 预期 3：英文显示「No in-flight runs」的对应说明，不残留中文。
 * 单号：REQ-20261204-007（SC-20）。
 */
test('SPEC-05 SC-20 本轮已开始暂无在途时的空态说明中英文同步', async function test_spec05_sc20_本轮已开始暂无在途时的空态说明中英文同步(t) {
  const { f, overview } = await f_openTestOverview(t, [f_reported(1), f_reported(2)], []);
  const head = overview.locator('.refine-active-head').locator('xpath=..');
  // 预期 1：中文空态
  await expect(head, '本轮已开始暂无在途时应显示空态说明').toContainText('没有在途运行：等待调度会话领取');
  const headText = (await overview.locator('.refine-active-head').innerText()).replace(/\s+/g, '');
  assert.equal(headText, '当前运行0/10', `暂无在途时标题应写明 0 / 10：${headText}`);
  assert.equal(await overview.locator('.refine-run-card').count(), 0, '暂无在途时不应有在途卡片');
  // 预期 2：计数行
  const statsText = (await overview.locator('.task-stats').innerText()).replace(/\s+/g, '');
  assert.match(statsText, /处理中0/, `暂无在途时「处理中」应为 0：${statsText}`);
  // 输入：切到英文
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('html'), '切换后界面语言为英文').toHaveAttribute('lang', 'en');
  // 预期 3：英文空态
  await expect(head, '英文界面应显示空态说明').toContainText('No in-flight runs');
  const enText = await head.innerText();
  assert.doesNotMatch(enText, f_ZH, `英文空态说明不应残留中文：${enText}`);
});
