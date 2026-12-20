// REQ-20261215-004 版本计划按版本号组织（数据与接口契约）：黑盒用例经 lite 链驱动生产前后端，
// 直接请求生产 HTTP 接口观察，不开页面。覆盖：只填版本号即可创建版本计划且版本号即写回文本
//（SPEC-01 / SPEC-02）、未发布版本范围自动为当前已合入条目（SPEC-03 / SPEC-24 未发布侧）、
// 变更记录按版本号取 CHANGELOG 的服务端契约（SPEC-05 / SPEC-06）。
// 实现前红灯：创建接口仍要求手选条目（400）、变更记录接口尚不存在（404）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_boardData, i_item, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_VERSION = '2.0.2';

// 已合入条目播种：待测试（开发中且已上报）+ dev 上带单号归属提交（与候选「已合入」口径同源）。
function f_mergedItemSetup(item) {
  return async (env) => {
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/feature.txt`, '需求已合回 dev\n');
    assert.equal(env.git.i_run(['add', '--', 'feature.txt']).status, 0, '已合入条目提交应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', `feat: 需求实现 ${item.id}`]).status, 0, '已合入条目归属提交应落在 dev');
  };
}

// 读取版本清单（GET /api/build/state 生产接口）。
async function f_versions(f) {
  const res = await f.environment.http.request('GET', '/api/build/state');
  assert.equal(res.status, 200, `版本清单接口应可用，实得：${res.status}`);
  return res.json.versions || [];
}

// 创建版本计划：只传版本号——新契约不再填名称、不再手选条目。
async function f_createVersion(f, version) {
  return f.environment.http.request('POST', '/api/build/version', { version });
}

/** 场景：只填版本号创建版本计划，范围自动确定为当前已合入条目（SPEC-01 / SPEC-02 / SPEC-03 / SPEC-24）。
 * 输入：【数据】看板有一条已合入条目（待测试且关联提交已合回 dev）和一条待接受条目；
 * 【操作】POST /api/build/version 只带版本号 2.0.2，再读版本清单。
 * 预期 1：创建成功，不再要求版本名称与手选条目。
 * 预期 2：版本计划的版本号就是填写的文本（之后写回项目、填充各处版本字段的文本）。
 * 预期 3：未发布版本的范围自动为当前已合入条目；待接受条目不进范围。
 * 单号：REQ-20261215-004
 */
test('SC-01 只填版本号创建且范围自动为已合入条目', async function testCreateVersionByNumberOnly(t) {
  const merged = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T09:00:00.000Z' });
  const f = await i_openBoard(t, i_boardData({
    items: [merged, i_item(2, { status: 'submitted' })],
    setup: f_mergedItemSetup(merged),
  }));
  // 输入：只带版本号创建版本计划
  const created = await f_createVersion(f, f_VERSION);
  // 预期 1：创建成功（不再要求名称与手选条目）
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  // 预期 2：版本号即计划标识与写回文本
  const versions = await f_versions(f);
  assert.equal(versions.length, 1, `应恰好创建一个版本计划，实得：${versions.length}`);
  assert.equal(versions[0].version, f_VERSION, `版本计划的版本号应为填写的文本，实得：${versions[0].version}`);
  // 预期 3：范围自动为当前已合入条目，待接受条目不进范围
  assert.deepEqual(versions[0].items.map((it) => it.itemId), [merged.id],
    `未发布版本范围应自动为当前已合入条目，实得：${JSON.stringify(versions[0].items)}`);
});

/** 场景：变更记录按版本号取 CHANGELOG，英文读 CHANGELOG_en.md，缺失时标记未生成（SPEC-05 / SPEC-06）。
 * 输入：【数据】项目根 CHANGELOG.md 与 CHANGELOG_en.md 各含 2.0.2 与 2.0.1 两段；
 * 【操作】创建 2.0.2 与 9.9.9 两个版本计划，分别请求变更记录接口（GET /api/build/changelog）。
 * 预期 1：2.0.2 的变更记录只含该版本号标题到下一个版本标题之间的内容，不带其他版本段落。
 * 预期 2：lang=en 时读 CHANGELOG_en.md 的对应段。
 * 预期 3：CHANGELOG 没有该版本号时返回 missing 标记，不返回任何变更内容。
 * 单号：REQ-20261215-004
 */
test('SC-02 变更记录按版本号取 CHANGELOG 且缺失时标记未生成', async function testChangelogServiceByVersion(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG.md`, '# 更新日志\n\n## 2.0.2 示例版本\n\n- 本版修复了示例问题\n\n## 2.0.1 旧版本\n\n- 旧内容不应出现\n');
      fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG_en.md`, '# Changelog\n\n## 2.0.2 Sample release\n\n- Sample fix in English\n\n## 2.0.1 Old\n\n- old content\n');
    },
  }));
  // 输入：创建 2.0.2 版本计划并请求其中文变更记录
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const versions = await f_versions(f);
  const id = versions.find((v) => v.version === f_VERSION)?.id;
  const zh = await f.environment.http.request('GET', `/api/build/changelog?id=${encodeURIComponent(id || '')}`);
  // 预期 1：按版本号取到 2.0.2 段，且不跨段落
  assert.equal(zh.status, 200, `变更记录接口应可用，实得：${zh.status} ${JSON.stringify(zh.json)}`);
  const zhText = String(zh.json?.text || '');
  assert.ok(zhText.includes('本版修复了示例问题'), `应取到 2.0.2 段内容，实得：${zhText}`);
  assert.ok(!zhText.includes('旧内容不应出现'), `不得带入其他版本段落，实得：${zhText}`);
  // 预期 2：英文语言读 CHANGELOG_en.md 对应段
  const en = await f.environment.http.request('GET', `/api/build/changelog?id=${encodeURIComponent(id || '')}&lang=en`);
  assert.ok(String(en.json?.text || '').includes('Sample fix in English'), `英文应读 CHANGELOG_en.md 对应段，实得：${JSON.stringify(en.json)}`);
  // 预期 3：CHANGELOG 没有该版本号时标记未生成
  const created2 = await f_createVersion(f, '9.9.9');
  assert.equal(created2.status, 200, `第二个版本计划应创建成功，实得：${created2.status} ${JSON.stringify(created2.json)}`);
  const versions2 = await f_versions(f);
  const id2 = versions2.find((v) => v.version === '9.9.9')?.id;
  const missing = await f.environment.http.request('GET', `/api/build/changelog?id=${encodeURIComponent(id2 || '')}`);
  assert.equal(missing.json?.missing, true, `CHANGELOG 缺该版本号时应标记 missing，实得：${JSON.stringify(missing.json)}`);
  assert.ok(!missing.json?.text, `未生成时不得返回变更内容，实得：${JSON.stringify(missing.json)}`);
});
