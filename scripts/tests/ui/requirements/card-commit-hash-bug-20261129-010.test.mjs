// BUG-20261129-010 需求列表卡片不再展示 Git 提交号。
// 在真实内存仓库里制造主题带单号的提交（与「到待测试自动提交」同口径：提交索引按主题里的单号关联），
// 在看板列表卡片上观察：
//   ① 待测试、已完成两档的卡片（需求与 Bug 各一）不再出现提交号；
//   ② 外部新增提交、页面轮询刷新后也不出现；
//   ③ 同屏没有关联提交的条目仍显示「未提交」——只去掉提交号本身；
//   ④ 提交状态查询失败时卡片仍显示重试入口，恢复后有关联提交的卡片同样不出现提交号。
// 同时核对不应改变的事：服务端提交索引仍列出这些提交、Git 历史不被改写、卡片的单号 / 标题 /
// 认领者照常显示、浏览与重试不产生写请求。修复前 SC-01～SC-05 预期红灯
//（EXPECT-01、EXPECT-02、EXPECT-04）。详情抽屉保留提交号属于不变行为，由既有用例守护
//（见条目 test-cases.md 的用例影响表），本文件不重复登记。
// 断言分工：页面等待与基线用 Playwright expect；判定本单新行为的决定性断言用 node:assert——
// 先等到完成信号（主轮询走完、卡片上的「未提交」消失、重试入口消失）再断言，不靠固定等待猜时间。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openReqBoard, i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_lane, i_row, i_SEL } from '../../lib/req-selectors.mjs';

// 私有：卡片上承载提交号的元素（短号文本节点，以及带完整提交号的复制属性）。
const f_HASH_ON_CARD = '.commit-hash, [data-copy-hash]';

// 私有：主轮询「走完」的次数。每轮主轮询依次取看板数据、待人工确认区、提交状态，最后取待处理的
// 模型配置（GET /api/dispatch/pending）。这个请求记入账本时，同一轮里排在它前面的提交状态取数与
// 列表重绘已经做完，所以拿它当完成信号。
function f_finishedPolls(f) {
  return f.requests('GET', '/api/dispatch/pending').length;
}

// 私有：等到主轮询走完的次数不少于 minimum（等到为止，超时即失败，不靠固定等待猜时间）。
async function f_waitFinishedPolls(f, minimum) {
  await expect.poll(() => f_finishedPolls(f), { timeout: 10_000, message: `应等到 ${minimum} 轮主轮询走完（该轮的提交状态已取回并重绘列表）` }).toBeGreaterThanOrEqual(minimum);
}

// 私有：等卡片完成一次「按最新提交状态重绘」。名下有关联提交的条目，重绘后「未提交」徽标会消失；
// 修复前同一轮重绘画出提交号、修复后什么都不画，所以这个信号与修复前后无关，都能等到。
async function f_waitCardRedrawnWithCommits(card) {
  await expect(card.locator('.commit-badge'), '名下有关联提交的卡片不应再有「未提交」徽标（说明列表已按取回的提交状态重绘）').toHaveCount(0);
}

// 私有：写入一个文件并做一次真实提交，返回两条命令的结果；成功与否由用例里的断言判定。
function f_commitFile(environment, file, subject) {
  environment.fs.writeTextFile(`${i_PROJECT_ROOT}/${file}`, `// ${subject}\n`);
  return {
    add: environment.git.i_run(['add', '--', file]),
    commit: environment.git.i_run(['commit', '-m', subject]),
  };
}

/**
 * 场景：SC-01 已合入档的需求卡片名下有多条关联提交时，卡片不再出现提交号（用户截图场景：同一单号下有 doc / feat / test 等多条提交，短号排满卡片首行）。
 * 输入：【文件 / Git】条目 REQ-20261001-001 已合入（status merged，REQ-20261215-003；提交状态徽标可见面与提交号隐藏契约随新状态等价搬迁），内存仓库里有三条主题带该单号的真实提交；【界面】等提交状态取回后切到「已合入」档看该条目卡片。
 * 预期：卡片显示单号、标题与认领者，但没有任何提交号；服务端提交索引仍列出这三条提交，Git 历史不变、没有产生写请求。
 * 单号：BUG-20261129-010。
 */
test('SC-01 已合入档需求卡片不再出现提交号（多条关联提交）', async function testPendingTestCardHidesCommitHashes(t) {
  const a = i_item(1, { status: 'merged', agentCompletedAt: '2026-10-07T10:00:00Z', owner: 'codex-worker' });
  let hashes = [];
  const f = await i_openReqBoard(t, i_boardData({ git: false, items: [a], setup(environment) {
    assert.equal(environment.git.i_run(['init', '-b', 'main']).status, 0, '应能初始化内存仓库');
    for (const [file, subject] of [['docs/notes.md', `doc: 分析产出 ${a.id}`], ['src/feature.js', `feat: 页面功能 ${a.id}`], ['tests/feature.test.mjs', `test: 页面用例 ${a.id}`]]) {
      const result = f_commitFile(environment, file, subject);
      assert.equal(result.add.status, 0, `应能暂存 ${file}`);
      assert.equal(result.commit.status, 0, `应能提交 ${file}`);
    }
    hashes = environment.git.i_log().map((commit) => commit.hash);
  } }));
  // 输入：先等首轮主轮询把提交状态取回，再切到「已合入」档（切档会按最新提交状态重绘列表）
  await f_waitFinishedPolls(f, 1);
  await i_lane(f, 'merged');
  assert.equal(hashes.length, 3, '前置数据应有三条真实提交');
  // 独立事实：服务端提交索引确实列出了这三条提交（数据都在，只是卡片不该展示）
  const indexed = await f.environment.http.request('GET', '/api/commit/item-status');
  assert.equal(indexed.status, 200, '读取提交索引应成功');
  assert.deepEqual([...indexed.json.statuses[a.id].commits].sort(), [...hashes].sort(), '提交索引应包含该条目的三条真实提交');
  const row = i_row(f, a.id);
  // 基线：卡片其余信息照常显示
  await expect(row, '已合入档应显示该条目的卡片').toContainText(a.title);
  await expect(row, '卡片应显示单号').toContainText(a.id);
  await expect(row, '卡片应显示认领者').toContainText('codex-worker');
  // 等列表按取回的提交状态重绘完成，再判定
  await f_waitCardRedrawnWithCommits(row);
  // 预期 1（本单新行为）：卡片上没有任何提交号元素
  const hashCount = await row.locator(f_HASH_ON_CARD).count();
  assert.equal(hashCount, 0, `卡片不应出现提交号（实得 ${hashCount} 个）`);
  // 预期 2：首行文字里也不含任何一条提交的短号
  const topText = await row.locator('.card-top').textContent();
  for (const hash of hashes) {
    assert.equal(topText.includes(hash.slice(0, 5)), false, `卡片首行不应出现短提交号 ${hash.slice(0, 5)}（实得「${topText}」）`);
  }
  // 预期 3：看卡片不改动任何东西——Git 历史不变、没有任何写请求
  assert.deepEqual(f.environment.git.i_log().map((commit) => commit.hash), hashes, '查看卡片不应新增或改写提交');
  assert.equal(f.requests('POST', /./).length, 0, '查看卡片不应产生任何写请求');
});

/**
 * 场景：SC-02 已完成档的 Bug 卡片名下有关联提交时，卡片同样不再出现提交号（Bug 卡片与需求卡片共用同一渲染路径）。
 * 输入：【文件 / Git】Bug 条目 BUG-20261001-001 已完成，内存仓库里有一条主题带该单号的真实提交；【界面】切到「已完成」档看该条目卡片。
 * 预期：卡片显示单号与标题，但没有任何提交号；服务端提交索引仍列出这条提交，Git 历史不变、没有产生写请求。
 * 单号：BUG-20261129-010。
 */
test('SC-02 已完成档 Bug 卡片不再出现提交号（单条关联提交）', async function testDoneBugCardHidesCommitHash(t) {
  const a = i_item(1, { id: 'BUG-20261001-001', type: 'bug', status: 'done' });
  let hashes = [];
  const f = await i_openReqBoard(t, i_boardData({ git: false, items: [a], setup(environment) {
    assert.equal(environment.git.i_run(['init', '-b', 'main']).status, 0, '应能初始化内存仓库');
    const result = f_commitFile(environment, 'src/fix.js', `fix: 修复缺陷 ${a.id}`);
    assert.equal(result.add.status, 0, '应能暂存修复文件');
    assert.equal(result.commit.status, 0, '应能提交修复文件');
    hashes = environment.git.i_log().map((commit) => commit.hash);
  } }));
  // 输入：等首轮主轮询把提交状态取回，再切到「已完成」档
  await f_waitFinishedPolls(f, 1);
  await i_lane(f, 'done');
  assert.equal(hashes.length, 1, '前置数据应有一条真实提交');
  // 独立事实：服务端提交索引确实列出了这条提交
  const indexed = await f.environment.http.request('GET', '/api/commit/item-status');
  assert.equal(indexed.status, 200, '读取提交索引应成功');
  assert.deepEqual([...indexed.json.statuses[a.id].commits], hashes, '提交索引应包含该条目这条真实提交');
  const row = i_row(f, a.id);
  // 基线：卡片其余信息照常显示
  await expect(row, '已完成档应显示该条目的卡片').toContainText(a.title);
  await expect(row, '卡片应显示单号').toContainText(a.id);
  // 等列表按取回的提交状态重绘完成，再判定
  await f_waitCardRedrawnWithCommits(row);
  // 预期 1（本单新行为）：卡片上没有任何提交号元素
  const hashCount = await row.locator(f_HASH_ON_CARD).count();
  assert.equal(hashCount, 0, `卡片不应出现提交号（实得 ${hashCount} 个）`);
  // 预期 2：首行文字里也不含这条提交的短号
  const topText = await row.locator('.card-top').textContent();
  assert.equal(topText.includes(hashes[0].slice(0, 5)), false, `卡片首行不应出现短提交号 ${hashes[0].slice(0, 5)}（实得「${topText}」）`);
  // 预期 3：看卡片不改动任何东西——Git 历史不变、没有任何写请求
  assert.deepEqual(f.environment.git.i_log().map((commit) => commit.hash), hashes, '查看卡片不应新增或改写提交');
  assert.equal(f.requests('POST', /./).length, 0, '查看卡片不应产生任何写请求');
});

/**
 * 场景：SC-03 页面开着时外部新增一条带单号的提交，主轮询取回新的提交状态并重绘后，卡片仍不出现提交号（迟到的刷新不让提交号回来）。
 * 输入：【文件 / Git】已完成条目 REQ-20261001-001 先有一条带单号的提交；页面打开后在外部再提交一条主题带该单号的改动；【界面】停留在「已完成」档，等之后两轮主轮询走完再看卡片。
 * 预期：服务端提交索引已包含新增的提交，但卡片自始至终没有任何提交号，单号与标题照常显示。
 * 单号：BUG-20261129-010。
 */
test('SC-03 外部新增提交并经轮询刷新后卡片仍不出现提交号', async function testCardStaysFreeOfCommitHashesAfterLateCommit(t) {
  const a = i_item(1, { status: 'done' });
  let first = '';
  const f = await i_openReqBoard(t, i_boardData({ git: false, items: [a], setup(environment) {
    assert.equal(environment.git.i_run(['init', '-b', 'main']).status, 0, '应能初始化内存仓库');
    const result = f_commitFile(environment, 'src/feature.js', `feat: 页面功能 ${a.id}`);
    assert.equal(result.add.status, 0, '应能暂存功能文件');
    assert.equal(result.commit.status, 0, '应能提交功能文件');
    first = environment.git.i_log()[0].hash;
  } }));
  // 输入：等首轮主轮询把提交状态取回，再切到「已完成」档
  await f_waitFinishedPolls(f, 1);
  await i_lane(f, 'done');
  const pollsBefore = f_finishedPolls(f);
  const row = i_row(f, a.id);
  // 基线：卡片已显示
  await expect(row, '已完成档应显示该条目的卡片').toContainText(a.title);
  // 输入：外部再提交一条主题带该单号的改动，然后等之后两轮主轮询走完（至少一整轮在新增提交之后开始并取回新提交状态）
  const late = f_commitFile(f.environment, 'src/late.js', `test: 外部补充提交 ${a.id}`);
  assert.equal(late.add.status, 0, '应能暂存新增的文件');
  assert.equal(late.commit.status, 0, '应能新增一条提交');
  const lateHash = f.environment.git.i_log().at(-1).hash;
  assert.notEqual(lateHash, first, '新增提交应与原提交不同');
  await f_waitFinishedPolls(f, pollsBefore + 2);
  // 独立事实：服务端提交索引已包含原提交与新增提交
  const indexed = await f.environment.http.request('GET', '/api/commit/item-status');
  assert.equal(indexed.status, 200, '读取提交索引应成功');
  assert.deepEqual([...indexed.json.statuses[a.id].commits].sort(), [first, lateHash].sort(), '提交索引应同时包含原提交与新增提交');
  // 预期 1（本单新行为）：轮询刷新之后卡片上仍然没有任何提交号元素
  const hashCount = await row.locator(f_HASH_ON_CARD).count();
  assert.equal(hashCount, 0, `轮询刷新后卡片仍不应出现提交号（实得 ${hashCount} 个）`);
  // 预期 2：首行文字里也不含两条提交的短号；卡片其余信息照常显示
  const topText = await row.locator('.card-top').textContent();
  for (const hash of [first, lateHash]) {
    assert.equal(topText.includes(hash.slice(0, 5)), false, `刷新后卡片首行不应出现短提交号 ${hash.slice(0, 5)}（实得「${topText}」）`);
  }
  await expect(row, '刷新后卡片应仍显示单号').toContainText(a.id);
  // 预期 3：除上面那一次外部提交外，页面没有再改动任何东西——没有写请求
  assert.equal(f.requests('POST', /./).length, 0, '轮询刷新不应产生任何写请求');
});

/**
 * 场景：SC-04 同一档里两张卡片——需求条目名下有关联提交、Bug 条目名下没有。有提交的卡片不再出现提交号，也不留「未提交」或重试标记；没提交的卡片照旧显示「未提交」。本单只去掉提交号本身，其余提交标记保留。
 * 输入：【文件 / Git】需求 REQ-20261001-001 与 Bug BUG-20261001-002 均已完成，内存仓库里只有一条主题带需求单号的提交；【界面】切到「已完成」档看两张卡片。
 * 预期：提交索引只列出需求的那条提交；需求卡片没有任何提交号元素、也没有提交徽标；Bug 卡片显示「未提交」；两张卡片的单号与标题照常；Git 历史不变、没有写请求。
 * 单号：BUG-20261129-010。
 */
test('SC-04 同屏有关联提交的卡片不留提交标记、无关联提交的卡片仍显示「未提交」', async function testMixedLaneKeepsUncommittedBadgeWhileHidingHashes(t) {
  const a = i_item(1, { status: 'done' });
  const b = i_item(2, { id: 'BUG-20261001-002', type: 'bug', status: 'done', title: '没有关联提交的缺陷' });
  let hash = '';
  const f = await i_openReqBoard(t, i_boardData({ git: false, items: [a, b], setup(environment) {
    assert.equal(environment.git.i_run(['init', '-b', 'main']).status, 0, '应能初始化内存仓库');
    const result = f_commitFile(environment, 'src/feature.js', `feat: 页面功能 ${a.id}`);
    assert.equal(result.add.status, 0, '应能暂存功能文件');
    assert.equal(result.commit.status, 0, '应能提交功能文件');
    hash = environment.git.i_log()[0].hash;
  } }));
  // 输入：等首轮主轮询把提交状态取回，再切到「已完成」档
  await f_waitFinishedPolls(f, 1);
  await i_lane(f, 'done');
  // 独立事实：提交索引只有需求的那条提交，Bug 条目名下没有任何提交
  const indexed = await f.environment.http.request('GET', '/api/commit/item-status');
  assert.equal(indexed.status, 200, '读取提交索引应成功');
  assert.deepEqual(indexed.json.statuses[a.id].commits, [hash], '提交索引应列出需求条目的这条真实提交');
  assert.equal(indexed.json.statuses[b.id], undefined, '提交索引里不应有这个 Bug 条目（它名下没有提交）');
  const rowA = i_row(f, a.id);
  const rowB = i_row(f, b.id);
  // 基线：两张卡片都在，单号与标题照常
  await expect(rowA, '已完成档应显示需求卡片').toContainText(a.title);
  await expect(rowA, '需求卡片应显示单号').toContainText(a.id);
  await expect(rowB, '已完成档应显示 Bug 卡片').toContainText(b.title);
  await expect(rowB, 'Bug 卡片应显示单号').toContainText(b.id);
  // 预期 1（保留项）：名下没有提交的 Bug 卡片仍显示「未提交」
  await expect(rowB.locator('.commit-badge'), '没有关联提交的卡片应仍显示「未提交」').toHaveText('未提交');
  // 等需求卡片按取回的提交状态重绘完成，再判定
  await f_waitCardRedrawnWithCommits(rowA);
  // 预期 2（本单新行为）：名下有关联提交的需求卡片不出现提交号
  const hashCount = await rowA.locator(f_HASH_ON_CARD).count();
  assert.equal(hashCount, 0, `有关联提交的卡片不应出现提交号（实得 ${hashCount} 个）`);
  // 预期 3：也不残留「未提交」或重试标记——有提交的卡片顶部没有任何提交相关标记
  const badgeCount = await rowA.locator('.commit-badge').count();
  assert.equal(badgeCount, 0, `有关联提交的卡片不应残留提交徽标（实得 ${badgeCount} 个）`);
  // 预期 4：看卡片不改动任何东西——Git 历史不变、没有任何写请求
  assert.deepEqual(f.environment.git.i_log().map((commit) => commit.hash), [hash], '查看卡片不应新增或改写提交');
  assert.equal(f.requests('POST', /./).length, 0, '查看卡片不应产生任何写请求');
});

/**
 * 场景：SC-05 已完成条目名下有关联提交时，提交状态查询失败——卡片显示「提交状态加载失败」重试入口；故障未除时点重试仍失败，入口保留；故障解除、页面恢复取数后，卡片不出现提交号。重试入口保留，只是恢复后不再画提交号。
 * 输入：【文件 / Git】需求 REQ-20261001-001 已完成，内存仓库里有一条主题带该单号的提交；【故障】给 GET /api/commit/item-status 注入持续性 503，稍后移除；【界面】停留在「已完成」档，点卡片上的重试入口，再等页面恢复。
 * 预期：失败时卡片显示重试入口，不显示「未提交」也不显示提交号；点重试会重新请求提交状态，入口保留、不打开详情、没有写请求；故障解除后入口消失，卡片没有提交号也没有「未提交」，单号与标题照常，Git 历史不变。
 * 单号：BUG-20261129-010。
 */
test('SC-05 提交状态查询失败与恢复后，有关联提交的卡片都不出现提交号', async function testRetryBadgeStaysAndHashStaysHiddenAfterRecovery(t) {
  const a = i_item(1, { status: 'done' });
  let hash = '';
  const f = await i_openReqBoard(t, i_boardData({ git: false, items: [a], setup(environment) {
    assert.equal(environment.git.i_run(['init', '-b', 'main']).status, 0, '应能初始化内存仓库');
    const result = f_commitFile(environment, 'src/feature.js', `feat: 页面功能 ${a.id}`);
    assert.equal(result.add.status, 0, '应能暂存功能文件');
    assert.equal(result.commit.status, 0, '应能提交功能文件');
    hash = environment.git.i_log()[0].hash;
  } }));
  // 输入：等首轮主轮询把提交状态取回，再切到「已完成」档
  await f_waitFinishedPolls(f, 1);
  await i_lane(f, 'done');
  const row = i_row(f, a.id);
  // 基线：卡片已显示；服务端提交索引里有这条提交
  await expect(row, '已完成档应显示该条目的卡片').toContainText(a.title);
  const indexed = await f.environment.http.request('GET', '/api/commit/item-status');
  assert.equal(indexed.status, 200, '读取提交索引应成功');
  assert.deepEqual(indexed.json.statuses[a.id].commits, [hash], '提交索引应包含该条目的真实提交');
  await f_waitCardRedrawnWithCommits(row);
  // 输入：注入持续性故障——提交状态查询每次都失败（503），直到用例移除
  const removeFault = await f.environment.http.injectFault({ method: 'GET', path: '/api/commit/item-status', status: 503, body: { error: '提交查询故障' } });
  try {
    // 预期 1（保留项）：下一轮轮询取数失败后，卡片显示重试入口（等到为止）
    await expect(row.locator(i_SEL.commitRetryBadge), '查询失败时卡片应显示重试入口').toHaveText('提交状态加载失败', { timeout: 10_000 });
    // 预期 2：失败不伪装成「未提交」，也不出现提交号
    const uncommittedCount = await row.locator('.commit-badge.cm-uncommitted').count();
    assert.equal(uncommittedCount, 0, `查询失败时不应把条目标成「未提交」（实得 ${uncommittedCount} 个）`);
    const failingHashCount = await row.locator(f_HASH_ON_CARD).count();
    assert.equal(failingHashCount, 0, `查询失败时卡片不应出现提交号（实得 ${failingHashCount} 个）`);
    // 输入：故障仍在时点卡片上的重试入口
    const failedBefore = f.requests('GET', '/api/commit/item-status').filter((request) => request.status === 503).length;
    await row.locator(i_SEL.commitRetryBadge).click();
    await expect.poll(() => f.requests('GET', '/api/commit/item-status').filter((request) => request.status === 503).length, { message: '点重试应重新请求提交状态' }).toBeGreaterThan(failedBefore);
    // 预期 3：重试仍失败——重试入口保留，卡片仍无提交号
    await expect(row.locator(i_SEL.commitRetryBadge), '重试仍失败时重试入口应保留').toHaveText('提交状态加载失败');
    const retriedHashCount = await row.locator(f_HASH_ON_CARD).count();
    assert.equal(retriedHashCount, 0, `重试失败后卡片不应出现提交号（实得 ${retriedHashCount} 个）`);
    // 预期 4：点重试不打开详情抽屉，也不产生写请求
    await expect(f.page.locator(i_SEL.drawerTitle), '点重试不应打开详情抽屉').toHaveCount(0);
    assert.equal(f.requests('POST', /./).length, 0, '重试不应产生任何写请求');
    // 输入：解除故障，等页面下一轮轮询取数成功（重试入口随之消失，等到为止）
    removeFault();
    await expect(row.locator(i_SEL.commitRetryBadge), '故障解除后重试入口应消失').toHaveCount(0, { timeout: 10_000 });
    // 预期 5（本单新行为）：恢复后有关联提交的卡片不出现提交号
    const hashCount = await row.locator(f_HASH_ON_CARD).count();
    assert.equal(hashCount, 0, `恢复后卡片不应出现提交号（实得 ${hashCount} 个）`);
    // 预期 6：恢复后没有「未提交」标记；单号与标题照常；Git 历史不变
    const badgeCount = await row.locator('.commit-badge').count();
    assert.equal(badgeCount, 0, `恢复后有关联提交的卡片不应残留提交徽标（实得 ${badgeCount} 个）`);
    await expect(row, '恢复后卡片应仍显示单号与标题').toContainText(a.id);
    await expect(row, '恢复后卡片应仍显示单号与标题').toContainText(a.title);
    assert.deepEqual(f.environment.git.i_log().map((commit) => commit.hash), [hash], '重试与恢复不应新增或改写提交');
  } finally {
    removeFault();
  }
});
