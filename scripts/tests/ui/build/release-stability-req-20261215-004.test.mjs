// REQ-20261215-004 版本稳定性与发布检查需求（服务端契约）：黑盒用例经 lite 链驱动生产前后端，
// 直接请求生产 HTTP 接口观察，不开页面。覆盖：稳定性判定口径（SPEC-08）、状态变化驱动重判定
// 并落盘（SPEC-10）、从不稳定变稳定自动创建发布检查需求与序号递增（SPEC-11 / SPEC-12）、
// 发布检查需求说明内容与留痕（SPEC-13 / SPEC-14 / SPEC-15 / SPEC-16）。
// 实现前红灯：/api/build/state 不带稳定性、创建接口仍要求手选条目（400）、发布检查需求尚不存在。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_openBoard, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

const f_VERSION = '2.0.2';
const f_VERSION_FILE = (id) => `${i_BOARD_ROOT}/runtime/builds/versions/${id}/version.json`;

// 已合入条目播种：待测试（开发中且已上报）+ dev 上带单号归属提交（与候选「已合入」口径同源）。
function f_mergedItemSetup(item) {
  return async (env) => {
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/feature.txt`, '需求已合回 dev\n');
    assert.equal(env.git.i_run(['add', '--', 'feature.txt']).status, 0, '已合入条目提交应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', `feat: 需求实现 ${item.id}`]).status, 0, '已合入条目归属提交应落在 dev');
  };
}

// 已合入条目（开发中且已上报 + 关联提交在 dev 上）。
function f_mergedItem() {
  return i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T09:00:00.000Z' });
}

// 创建版本计划：只传版本号（新契约）。
async function f_createVersion(f, version) {
  return f.environment.http.request('POST', '/api/build/version', { version });
}

// 读取版本清单（GET /api/build/state）。
async function f_versions(f) {
  const res = await f.environment.http.request('GET', '/api/build/state');
  assert.equal(res.status, 200, `版本清单接口应可用，实得：${res.status}`);
  return res.json.versions || [];
}

// 读取看板条目清单（GET /api/board）。
async function f_boardItems(f) {
  const res = await f.environment.http.request('GET', '/api/board');
  assert.equal(res.status, 200, `看板清单接口应可用，实得：${res.status}`);
  return res.json.items || [];
}

// 看板里的发布检查需求（标题形如「<版本号> 发布检查第 X 次」），按标题排序返回。
async function f_checkReqs(f) {
  const items = await f_boardItems(f);
  return items
    .filter((it) => new RegExp(`^${f_VERSION} 发布检查第 \\d+ 次$`).test(String(it.title || '')))
    .sort((a, b) => String(a.title).localeCompare(String(b.title), 'zh'));
}

// 读取版本计划落盘的稳定性判定（GET /api/build/state 附带 stability）。
async function f_stabilityOf(f) {
  const res = await f.environment.http.request('GET', '/api/build/state');
  assert.equal(res.status, 200, `版本清单接口应可用，实得：${res.status}`);
  return res.json.versions?.[0]?.stability ?? null;
}

// BUG-20261219-009 起条目状态流转触发的稳定性重判定挪到响应返回之后的定时器回调里执行，建单
// 发生在那轮清扫内；用例拿到 200 后立即断言会跑在清扫前面。这里轮询等清扫落定（等发布检查
// 需求出现到 pred 满足的可观察信号），超时由 expect.poll 报错、由调用方断言给出如实差异。
async function f_pollCheckReqs(f, pred, { timeoutMs = 5_000 } = {}) {
  let reqs = [];
  await expect.poll(async () => {
    reqs = await f_checkReqs(f);
    return pred(reqs);
  }, { timeout: timeoutMs, message: '稳定性清扫后的发布检查需求未在超时内达到预期数量' }).toBe(true);
  return reqs;
}

// 负向断言前置等待：等「未稳定」这轮清扫的落盘结果出现（可观察信号）——落盘稳定值变为 stable
// 即清扫已跑完；此后再核对发布检查需求数量未变（不该出现新需求）。
async function f_waitStability(f, stable, { timeoutMs = 5_000 } = {}) {
  await expect.poll(async () => (await f_stabilityOf(f))?.stable, {
    timeout: timeoutMs,
    message: `稳定性落盘值未在超时内变为 ${String(stable)}`,
  }).toBe(stable);
}

// 人工状态流转（看板人工专属接口 POST /api/item/<id>/status）。
async function f_setStatus(f, id, to) {
  const res = await f.environment.http.request('POST', `/api/item/${encodeURIComponent(id)}/status`, { to });
  assert.equal(res.status, 200, `状态流转 ${id} → ${to} 应成功，实得：${res.status} ${JSON.stringify(res.json)}`);
  return res.json;
}

// 读取某条目文档（GET /api/item/<id>/doc/<name>）。
async function f_itemDoc(f, id, name) {
  const res = await f.environment.http.request('GET', `/api/item/${encodeURIComponent(id)}/doc/${name}`);
  assert.equal(res.status, 200, `条目文档 ${name} 应可读，实得：${res.status}`);
  return String(res.json?.content || '');
}

/** 场景：有已接受 / 已计划 / 开发中条目时版本判未稳定（SPEC-08）。
 * 输入：【数据】看板各有 accepted / planned / in-progress（未上报）条目一枚；【操作】创建版本计划后读版本清单。
 * 预期：versions[0].stability.stable === false（版本未稳定）。
 * 单号：REQ-20261215-004
 */
test('SC-01 有进行中条目时版本未稳定', async function testStabilityCountsActiveItems(t) {
  const f = await i_openBoard(t, i_boardData({
    items: [
      i_item(1, { status: 'accepted' }),
      i_item(2, { status: 'planned' }),
      i_item(3, { status: 'in-progress' }),
    ],
  }));
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const v = (await f_versions(f))[0];
  assert.equal(v.stability?.stable, false, `有已接受/已计划/开发中条目时应判未稳定，实得：${JSON.stringify(v.stability)}`);
});

/** 场景：待接受、已合入、已完成条目不影响稳定性（SPEC-08）。
 * 输入：【数据】看板只有 submitted / done / 已合入（待测试且关联提交在 dev）三类条目；【操作】创建版本计划后读版本清单。
 * 预期：versions[0].stability.stable === true（版本稳定）。
 * 单号：REQ-20261215-004
 */
test('SC-02 待接受已合入已完成不影响稳定', async function testStabilityIgnoresQuietStates(t) {
  const merged = f_mergedItem();
  const f = await i_openBoard(t, i_boardData({
    items: [
      i_item(2, { status: 'submitted' }),
      i_item(3, { status: 'done' }),
      merged,
    ],
    setup: f_mergedItemSetup(merged),
  }));
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const v = (await f_versions(f))[0];
  assert.equal(v.stability?.stable, true, `只有待接受/已合入/已完成条目时应判稳定，实得：${JSON.stringify(v.stability)}`);
});

/** 场景：稳定性随条目状态变化重新判定并落盘（SPEC-10）。
 * 输入：【数据】只有一条待接受条目；【操作】创建版本计划 → 接受该条目 → 驳回接受，每步后读版本清单与 version.json。
 * 预期：稳定 → 未稳定 → 稳定，且 version.json 里落盘的 stability 与接口一致（不依赖页面轮询）。
 * 单号：REQ-20261215-004
 */
test('SC-03 稳定性随状态变化重判定并落盘', async function testStabilityRerunsOnStatusChange(t) {
  const item = i_item(1, { status: 'submitted' });
  const f = await i_openBoard(t, i_boardData({ items: [item] }));
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const versions = await f_versions(f);
  const v = versions[0];
  assert.equal(v.stability?.stable, true, '基线：只有待接受条目时应判稳定');
  // 输入：接受条目（稳定 → 未稳定）
  await f_setStatus(f, item.id, 'accepted');
  const afterAccept = (await f_versions(f))[0];
  assert.equal(afterAccept.stability?.stable, false, `接受条目后应判未稳定，实得：${JSON.stringify(afterAccept.stability)}`);
  const persisted = JSON.parse(f.environment.fs.readTextFile(f_VERSION_FILE(v.id)));
  assert.equal(persisted.stability?.stable, false, `未稳定结果应落盘 version.json，实得：${JSON.stringify(persisted.stability)}`);
  // 输入：驳回接受（未稳定 → 稳定）
  await f_setStatus(f, item.id, 'submitted');
  const afterReject = (await f_versions(f))[0];
  assert.equal(afterReject.stability?.stable, true, `驳回后应回到稳定，实得：${JSON.stringify(afterReject.stability)}`);
  const persisted2 = JSON.parse(f.environment.fs.readTextFile(f_VERSION_FILE(v.id)));
  assert.equal(persisted2.stability?.stable, true, `稳定结果应落盘 version.json，实得：${JSON.stringify(persisted2.stability)}`);
});

/** 场景：创建时就已稳定的版本同样触发第 1 次发布检查需求（SPEC-11）。
 * 输入：【数据】只有一条待接受条目（不计入未稳定）；【操作】创建版本计划后读看板清单。
 * 预期：出现标题「2.0.2 发布检查第 1 次」的需求，创建即已接受（REQ-20261218-013 起不再停留待接受）。
 * 单号：REQ-20261215-004
 */
test('SC-04 创建即稳定同样触发第 1 次', async function testPublishCheckCreatedWhenStableAtCreate(t) {
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'submitted' })] }));
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const reqs = await f_checkReqs(f);
  assert.deepEqual(reqs.map((it) => it.title), [`${f_VERSION} 发布检查第 1 次`],
    `创建即稳定应触发第 1 次发布检查需求，实得：${JSON.stringify(reqs.map((it) => it.title))}`);
  assert.equal(reqs[0]?.status, 'accepted', '发布检查需求应创建即已接受（REQ-20261218-013）');
});

/** 场景：从不稳定变为稳定时自动创建第 1 次发布检查需求（SPEC-11）。
 * 输入：【数据】有一条已接受条目（创建时未稳定）；【操作】创建版本计划 → 驳回接受使其变稳定。
 * 预期：创建时无发布检查需求；变稳定后出现「2.0.2 发布检查第 1 次」。
 * 单号：REQ-20261215-004
 */
test('SC-05 不稳定变稳定触发第 1 次', async function testPublishCheckCreatedOnUnstableToStable(t) {
  const item = i_item(1, { status: 'accepted' });
  const f = await i_openBoard(t, i_boardData({ items: [item] }));
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  assert.deepEqual((await f_checkReqs(f)).map((it) => it.title), [], '未稳定时不应创建发布检查需求');
  // 输入：驳回接受 → 版本变稳定
  await f_setStatus(f, item.id, 'submitted');
  const reqs = await f_pollCheckReqs(f, (rs) => rs.length === 1);
  assert.deepEqual(reqs.map((it) => it.title), [`${f_VERSION} 发布检查第 1 次`],
    `变稳定后应创建第 1 次发布检查需求，实得：${JSON.stringify(reqs.map((it) => it.title))}`);
});

/** 场景：再次经历未稳定、再变稳定时序号递增，同一段稳定期间不重复触发（SPEC-12）。
 * 输入：【数据】一条已接受、一条待接受；【操作】创建 → 驳回 1（第 1 次）→ 接受 2（仍第 1 次）→ 驳回 2（第 2 次）。
 * 预期：发布检查需求恰好两条，标题依次为「第 1 次」「第 2 次」。
 * 单号：REQ-20261215-004
 */
test('SC-06 再次触发时序号递增', async function testPublishCheckRetriggerIncrements(t) {
  const first = i_item(1, { status: 'accepted' });
  const second = i_item(2, { status: 'submitted' });
  const f = await i_openBoard(t, i_boardData({ items: [first, second] }));
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  // 输入：第一段未稳定结束
  await f_setStatus(f, first.id, 'submitted');
  assert.deepEqual((await f_pollCheckReqs(f, (rs) => rs.length === 1)).map((it) => it.title), [`${f_VERSION} 发布检查第 1 次`], '第一段稳定应触发第 1 次');
  // 输入：同一段稳定期间再次接受（不重复触发），随后再驳回进入第二段
  await f_setStatus(f, second.id, 'accepted');
  await f_waitStability(f, false); // 等清扫把「未稳定」落盘，确认这段未稳定期间没有重复建单
  assert.deepEqual((await f_checkReqs(f)).map((it) => it.title), [`${f_VERSION} 发布检查第 1 次`], '变回未稳定不应重复触发');
  await f_setStatus(f, second.id, 'submitted');
  const reqs = await f_pollCheckReqs(f, (rs) => rs.length === 2);
  assert.deepEqual(reqs.map((it) => it.title), [`${f_VERSION} 发布检查第 1 次`, `${f_VERSION} 发布检查第 2 次`],
    `第二段稳定应触发第 2 次，实得：${JSON.stringify(reqs.map((it) => it.title))}`);
});

/** 场景：第一次发布检查需求的说明留痕（SPEC-13 / SPEC-15 / SPEC-16）。
 * 输入：【数据】一条已合入条目与一条待接受条目（创建即稳定）；【操作】创建版本计划，读第 1 次需求 README。
 * 预期：说明包含第几次、依据的已合入条目、把版本号写入项目版本字段的要求、文档清单与翻译要求。
 * 单号：REQ-20261215-004
 */
test('SC-07 第一次发布检查需求说明留痕', async function testFirstCheckRequirementContent(t) {
  const merged = f_mergedItem();
  const f = await i_openBoard(t, i_boardData({
    items: [merged, i_item(2, { status: 'submitted' })],
    setup: f_mergedItemSetup(merged),
  }));
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const reqs = await f_checkReqs(f);
  assert.equal(reqs.length, 1, `创建即稳定应触发第 1 次发布检查需求，实得：${JSON.stringify(reqs.map((it) => it.title))}`);
  const readme = await f_itemDoc(f, reqs[0].id, 'README.md');
  // 预期 1：留痕第几次与依据条目（SPEC-16）
  assert.match(readme, /第\s*1\s*次/, `说明应写明本次是第几次，实得：${readme.slice(0, 400)}`);
  assert.ok(readme.includes(merged.id), `第一次应写明依据的已合入条目 ${merged.id}，实得：${readme.slice(0, 600)}`);
  // 预期 2：写版本号的要求（SPEC-13）
  assert.ok(readme.includes(f_VERSION), `说明应包含要写入的版本号 ${f_VERSION}，实得：${readme.slice(0, 600)}`);
  // 预期 3：文档清单与翻译要求（SPEC-13 / SPEC-15）
  assert.ok(readme.includes('CHANGELOG'), `说明应列出发布文档清单（含 CHANGELOG），实得：${readme.slice(0, 800)}`);
  assert.ok(readme.includes('翻译'), `说明应写明翻译沿用文档与翻译流程，实得：${readme.slice(0, 800)}`);
});

/** 场景：第二次发布检查需求只针对之后新建的 Bug（SPEC-14 / SPEC-16）。
 * 输入：【数据】一条已接受、一条待接受；【操作】创建 → 驳回 1（第 1 次）→ 新建 Bug → 驳回 2（第 2 次），读第 2 次 README。
 * 预期：第 2 次说明写明第几次与依据的新建 Bug（含其编号），不再依据已合入条目清单。
 * 单号：REQ-20261215-004
 */
test('SC-08 第二次发布检查只针对新建 Bug', async function testSecondCheckRequirementContent(t) {
  const first = i_item(1, { status: 'accepted' });
  const second = i_item(2, { status: 'submitted' });
  const f = await i_openBoard(t, i_boardData({ items: [first, second] }));
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  await f_setStatus(f, first.id, 'submitted');
  // BUG-20261219-009 起状态流转触发的稳定性清扫在响应后的定时器回调里执行：先等第 1 次需求
  // 真实落定，再走「第 1 次之后新建 Bug」的规格顺序，避免各轮清扫挤在同一次事件循环让渡里
  // 观察到同一个终态、把两段稳定期折叠成一段。
  assert.deepEqual((await f_pollCheckReqs(f, (rs) => rs.length === 1)).map((it) => it.title), [`${f_VERSION} 发布检查第 1 次`],
    '第一段稳定应触发第 1 次');
  // 输入：第 1 次之后新建一个 Bug
  const newBug = await f.environment.http.request('POST', '/api/new', { type: 'bug', title: '新增示例缺陷', description: '发布检查期间新建的缺陷。' });
  assert.equal(newBug.status, 201, `新建 Bug 应成功，实得：${newBug.status} ${JSON.stringify(newBug.json)}`);
  await f_setStatus(f, second.id, 'accepted');
  await f_waitStability(f, false); // 让「未稳定」这轮清扫先落盘，下一轮「变稳定」才满足从不稳定变为稳定的触发前提
  await f_setStatus(f, second.id, 'submitted');
  const reqs = await f_pollCheckReqs(f, (rs) => rs.length === 2);
  assert.deepEqual(reqs.map((it) => it.title), [`${f_VERSION} 发布检查第 1 次`, `${f_VERSION} 发布检查第 2 次`],
    `应恰好两条发布检查需求，实得：${JSON.stringify(reqs.map((it) => it.title))}`);
  const readme = await f_itemDoc(f, reqs[1].id, 'README.md');
  // 预期：留痕第几次与依据的新建 Bug，不再列已合入条目依据
  assert.match(readme, /第\s*2\s*次/, `第 2 次说明应写明本次是第几次，实得：${readme.slice(0, 400)}`);
  assert.ok(readme.includes(newBug.json.id), `第 2 次应写明依据的新建 Bug ${newBug.json.id}，实得：${readme.slice(0, 600)}`);
});

/**
 * 场景：发布检查需求给出单一许可证正文的处理指引。
 * 输入：已有 LICENSE 的项目创建新版本计划。
 * 预期：说明分别覆盖沿用、去重、冲突确认及完全缺失。
 * 单号：BUG-20261219-002。
 */
test('SC-01 发布检查需求区分许可文件场景', async function testPublishCheckLicenseInstructions(t) {
  // 输入：项目已有许可，创建版本计划并读取生产生成的需求。
  const merged = f_mergedItem();
  const f = await i_openBoard(t, i_boardData({
    items: [merged],
    setup: async (env) => {
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/LICENSE`, 'MIT License\nCopyright (c) Demo\n');
      await f_mergedItemSetup(merged)(env);
    },
  }));
  const created = await f_createVersion(f, f_VERSION);
  // 预期 1：生产入口成功生成一条发布检查需求。
  assert.equal(created.status, 200, '应成功创建版本计划');
  const reqs = await f_checkReqs(f);
  assert.equal(reqs.length, 1, '应生成一条发布检查需求');
  const readme = await f_itemDoc(f, reqs[0].id, 'README.md');

  // 预期 2：覆盖已有、重复、冲突及缺失许可，避免按扩展名错误补建。
  assert.match(readme, /只保留[^。\n]*一份[^。\n]*许可证/, '发布检查应要求只保留一份许可证');
  assert.match(readme, /沿用[^。\n]*(现有|原)[^。\n]*(许可|版权)/, '已有许可应沿用原许可或版权');
  assert.match(readme, /(重复|副本)[^。\n]*(删除|移除|清理)/, '说明应覆盖重复副本清理');
  assert.match(readme, /(差异|不同|冲突)[^。\n]*人工确认/, '条款冲突应先人工确认');
  assert.match(readme, /(完全没有|均不存在|完全缺失)[^。\n]*(声明|MIT)/, '完全缺失才按项目声明或默认许可准备');
});
