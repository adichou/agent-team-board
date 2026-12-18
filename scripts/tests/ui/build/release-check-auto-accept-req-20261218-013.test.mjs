// REQ-20261218-013 发布检查需求创建即已接受且不阻塞稳定性与发布：黑盒用例经 lite 链驱动生产
// 前后端观察——SC-01 ～ SC-04 直接请求生产 HTTP 接口（不开页面），SC-05 走真实页面（发布模块
// 基本信息页签）。覆盖：创建即已接受（SPEC-01）、不计入版本稳定性统计（SPEC-02）、不阻塞
// 「dev 是干净的」发布前置检查（SPEC-03）、说明正文自动接受口径（SPEC-04）、稳定性说明文案
// 写明发布检查需求不计入（SPEC-05）。
// 实现前红灯：发布检查需求仍创建为待接受；人工接受它会把版本打回未稳定并卡住「dev 是干净的」
// 发布前置检查；说明正文仍写「人工接受后」；页面稳定性说明未写发布检查需求不计入。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_boardData, i_item, i_openBoard, i_readState, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_VERSION = '2.0.2';
const f_BLD_ID = 'BLD-20261008-001';
const f_VERSION_FILE = (id) => `${i_BOARD_ROOT}/runtime/builds/versions/${id}/version.json`;
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_PKG_FILE = `${i_PROJECT_ROOT}/package.json`;
const f_LOCK_FILE = `${i_PROJECT_ROOT}/package-lock.json`;
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md'];

const f_manifest = (version) => `${JSON.stringify({ name: 'release-demo', version, private: true, scripts: { test: 'node --test "tests/**/*.test.mjs"' } }, null, 2)}\n`;
const f_lock = (version) => `${JSON.stringify({ name: 'release-demo', version, lockfileVersion: 3, requires: true, packages: { '': { name: 'release-demo', version } } }, null, 2)}\n`;

// npm test 全部通过时的 TAP 输出（发布第 5 步 dev 全量测试用）。
const f_TAP_PASS = [
  '> release-demo@2.0.2 test',
  '> node --test "tests/**/*.test.mjs"',
  '',
  'TAP version 13',
  ...Array.from({ length: 12 }, (_, i) => `ok ${i + 1} - 用例 ${i + 1}`),
  '1..12',
  '# tests 12',
  '# pass 12',
  '# fail 0',
].join('\n');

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

// 准备：把发布检查需求置为已接受——新版创建即已接受时是空操作；存量待接受单经人工接口补接受。
async function f_ensureCheckReqAccepted(f) {
  const reqs = await f_checkReqs(f);
  assert.equal(reqs.length, 1, `应恰好有一条发布检查需求，实得：${JSON.stringify(reqs.map((it) => it.title))}`);
  if (reqs[0].status !== 'accepted') await f_setStatus(f, reqs[0].id, 'accepted');
  const after = await f_checkReqs(f);
  assert.equal(after[0]?.status, 'accepted', `准备「发布检查需求已接受」前置未达成，实得：${after[0]?.status}`);
  return after[0];
}

// 发布运行夹具（照 release-run-steps-req-20261215-004 的 f_openPublish 形态裁剪）：六份发布文档、
// 版本计划（2.0.2）与已合入条目种子，package.json / package-lock.json 为 2.0.2 并真实提交进 main
//（dev 指向同一提交并检出）；npm test / view 经命令边界回包，git 推送挂测试远端。
async function f_openPublishBoard(t) {
  let remote = null;
  const f = await i_openBoard(t, { git: false, seed(fs) {
    for (const name of f_DOCS) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_BLD_ID}`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_BLD_ID}/version.json`, JSON.stringify({
      id: f_BLD_ID, name: '示例版本', status: 'draft', version: f_VERSION,
      items: [{ itemId: 'REQ-20261001-001', commits: ['01'.repeat(20)], title: '需求 1' }],
    }));
    fs.mkdirSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001/README.md`, '# REQ-20261001-001 需求 1\n\n## 描述\n\n示例需求。\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/runtime/status/REQ-20261001-001.json`, JSON.stringify(i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T09:00:00.000Z' })));
  }, async setup(env) {
    remote = i_createPublishRemote({});
    t.after(i_installPublishRemote(remote));
    // npm 命令边界打桩：test 全过、view 区分「精确版本不存在」与「历史版本列表」；pack / publish
    // 不打桩，交给环境内建实现（本地版本包模式）
    const npm = mgr.command('npm');
    t.after(() => npm.t_onRun(null));
    npm.t_onRun(async (call) => {
      const [action, name] = call.argv;
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      if (action === 'view') {
        const target = String(call.argv[1] || '');
        if (target.includes(`@${f_VERSION}`)) return { status: 1, stdout: '', stderr: 'npm error code E404' };
        return { status: 0, stdout: '1.0.0\n1.2.2\n', stderr: '' };
      }
      if (action === 'test' || (action === 'run' && name === 'test')) return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      return undefined;
    });
    // 输入：main 提交（发布文档 + 版本文件），dev 指向同一提交并检出；主题带条目单号构成「已合入」
    env.fs.writeTextFile(f_PKG_FILE, f_manifest(f_VERSION));
    env.fs.writeTextFile(f_LOCK_FILE, f_lock(f_VERSION));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_DOCS, 'package.json', 'package-lock.json']).status, 0, '夹具文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261001-001']).status, 0, '夹具应实际提交');
    const hash = env.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
  } });
  return f;
}

// 读取发布运行记录（run.json 落盘事实；缺失返回 null）。
function f_readRun(runId) {
  try {
    return JSON.parse(liteFs.readFileSync(`${f_RUNS_ROOT}/${runId}/run.json`, 'utf8'));
  } catch (error) {
    assert.equal(error?.code, 'ENOENT', `读取运行记录失败：${error?.message}`);
    return null;
  }
}

// 等待运行收尾（succeeded / failed / canceled 任一终态）。
async function f_waitRunFinished(http, runId) {
  await expect.poll(() => {
    const run = f_readRun(runId);
    return run ? run.status : 'missing';
  }, { timeout: 30_000, message: '发布运行应收尾（进入 succeeded / failed / canceled）' }).toMatch(/^(succeeded|failed|canceled)$/);
  return f_readRun(runId);
}

// 创建发布运行草稿并直接启动。
async function f_startPublish(f) {
  const created = await f.environment.http.request('POST', '/api/build-publish/from-build', { bldId: f_BLD_ID, version: f_VERSION });
  assert.equal(created.status, 200, `应能从版本计划创建发布运行，实得：${created.status} ${JSON.stringify(created.json)}`);
  const runId = created.json?.run?.id;
  assert.ok(runId, `应返回发布运行编号，实得：${JSON.stringify(created.json)}`);
  const started = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/start`, {});
  assert.equal(started.status, 200, `点发布应直接启动动作清单，实得：${started.status} ${JSON.stringify(started.json)}`);
  return runId;
}

/** 场景：版本稳定时自动创建的发布检查需求创建即已接受（SPEC-01）。
 * 输入：【数据】只有一条待接受条目（不计入未稳定）；【操作】创建版本计划，读看板清单与该条目状态文件。
 * 预期 1：出现「2.0.2 发布检查第 1 次」且清单状态为已接受（不再停留待接受）。
 * 预期 2：状态文件独立核对——状态为 accepted，历史含 from submitted → to accepted、备注「创建并接受」、操作者 release-check 的留痕。
 * 单号：REQ-20261218-013
 */
test('SC-01 发布检查需求创建即已接受', async function testCheckReqCreatedAccepted(t) {
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'submitted' })] }));
  // 输入：创建版本计划（创建时就已稳定，触发第 1 次发布检查需求）
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const reqs = await f_checkReqs(f);
  assert.deepEqual(reqs.map((it) => it.title), [`${f_VERSION} 发布检查第 1 次`],
    `创建即稳定应触发第 1 次发布检查需求，实得：${JSON.stringify(reqs.map((it) => it.title))}`);
  // 预期 1：清单状态为已接受
  assert.equal(reqs[0]?.status, 'accepted', `发布检查需求应创建即已接受，实得：${reqs[0]?.status}`);
  // 预期 2：状态文件独立核对留痕
  const st = i_readState(f, reqs[0].id);
  assert.equal(st.status, 'accepted', `状态文件应落盘 accepted，实得：${st.status}`);
  const acceptedEntry = (st.history || []).find((h) => h.to === 'accepted');
  assert.ok(acceptedEntry, `状态文件历史应含接受留痕，实得：${JSON.stringify(st.history)}`);
  assert.equal(acceptedEntry.from, 'submitted', `接受留痕应来自待接受，实得：${JSON.stringify(acceptedEntry)}`);
  assert.equal(acceptedEntry.note, '创建并接受', `接受留痕备注应为「创建并接受」，实得：${JSON.stringify(acceptedEntry)}`);
  assert.equal(acceptedEntry.by, 'release-check', `接受留痕操作者应为发布检查，实得：${JSON.stringify(acceptedEntry)}`);
});

/** 场景：已接受的发布检查需求不计入版本稳定性统计（SPEC-02，含存量待接受单人工补接受的形态）。
 * 输入：【数据】一条待接受普通条目；【操作】创建版本计划（触发第 1 次发布检查需求）→ 确保发布检查需求已接受 →
 * 接受普通条目 → 驳回普通条目，每步后读版本清单与 version.json。
 * 预期 1：普通条目被接受后版本未稳定（既有口径不变）。
 * 预期 2：驳回普通条目后，已接受的发布检查需求不计入——版本保持稳定并落盘 version.json。
 * 单号：REQ-20261218-013
 */
test('SC-02 已接受发布检查需求不使版本未稳定', async function testCheckReqExcludedFromStability(t) {
  const item = i_item(1, { status: 'submitted' });
  const f = await i_openBoard(t, i_boardData({ items: [item] }));
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const reqs = await f_checkReqs(f);
  assert.equal(reqs.length, 1, `创建即稳定应触发第 1 次发布检查需求，实得：${JSON.stringify(reqs.map((it) => it.title))}`);
  // 输入：确保发布检查需求处于已接受（存量旧单人工补接受；新版创建即已接受时为空操作）
  await f_ensureCheckReqAccepted(f);
  // 输入：接受普通条目
  await f_setStatus(f, item.id, 'accepted');
  // 预期 1：普通条目被接受仍使版本未稳定
  const afterAccept = (await f_versions(f))[0];
  assert.equal(afterAccept.stability?.stable, false, `普通条目被接受后应判未稳定，实得：${JSON.stringify(afterAccept.stability)}`);
  // 输入：驳回普通条目（未稳定 → 稳定）
  await f_setStatus(f, item.id, 'submitted');
  // 预期 2：已接受的发布检查需求不计入，版本保持稳定并落盘
  const afterReject = (await f_versions(f))[0];
  assert.equal(afterReject.stability?.stable, true, `已接受的发布检查需求不应使版本未稳定，实得：${JSON.stringify(afterReject.stability)}`);
  const persisted = JSON.parse(f.environment.fs.readTextFile(f_VERSION_FILE(afterReject.id)));
  assert.equal(persisted.stability?.stable, true, `稳定结果应落盘 version.json，实得：${JSON.stringify(persisted.stability)}`);
});

/** 场景：已接受的发布检查需求不阻塞「dev 是干净的」发布前置检查（SPEC-03）。
 * 输入：【文件】发布夹具（dev / main 版本文件 2.0.2、唯一条目已合入、npm test 全过）；
 * 【操作】读版本清单触发稳定性兜底判定（自动创建发布检查需求）→ 确保其已接受 → 创建发布运行并直接启动，等收尾。
 * 预期 1：发布成功收尾（succeeded），十三步全部执行。
 * 预期 2：「dev 是干净的」步骤通过（落盘状态 done）——版本不等待发布检查需求处理完成。
 * 单号：REQ-20261218-013
 */
test('SC-03 已接受发布检查需求不阻塞一键发布', async function testCheckReqNotBlockingDevClean(t) {
  const f = await f_openPublishBoard(t);
  // 输入：读版本清单触发稳定性兜底判定，自动创建发布检查需求
  const state = await f.environment.http.request('GET', '/api/build/state');
  assert.equal(state.status, 200, `版本清单接口应可用，实得：${state.status}`);
  const reqs = await f_checkReqs(f);
  assert.equal(reqs.length, 1, `版本稳定应自动创建发布检查需求，实得：${JSON.stringify(reqs.map((it) => it.title))}`);
  // 输入：确保发布检查需求处于已接受（新版创建即已接受，此步为空操作；存量待接受单人工补接受）
  await f_ensureCheckReqAccepted(f);
  // 输入：创建发布运行并直接启动
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  // 预期 1：发布成功收尾
  assert.equal(run?.status, 'succeeded', `存在已接受发布检查需求时发布应成功，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  const statuses = Object.fromEntries((run?.steps || []).map((s) => [s.key, s.status]));
  // 预期 2：「dev 是干净的」检查通过（步骤落盘状态枚举为 pending/running/done/skipped/failed，通过即 done）
  assert.equal(statuses['dev-clean'], 'done', `「dev 是干净的」步骤应通过（落盘 done），实得：${statuses['dev-clean']}`);
});

/** 场景：发布检查需求说明正文写自动接受留痕口径（SPEC-04）。
 * 输入：【数据】只有一条待接受条目；【操作】创建版本计划，读第 1 次发布检查需求的 README。
 * 预期 1：正文不再含「人工接受后」表述。
 * 预期 2：正文写明自动创建并置为已接受的留痕口径（含「留痕」）。
 * 预期 3：发布动作清单保留（文档清单含 CHANGELOG、LICENSE 缺省按 MIT 准备）。
 * 单号：REQ-20261218-013
 */
test('SC-04 说明正文写自动接受留痕口径', async function testCheckReqDescriptionAutoAccept(t) {
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'submitted' })] }));
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const reqs = await f_checkReqs(f);
  assert.equal(reqs.length, 1, `创建即稳定应触发第 1 次发布检查需求，实得：${JSON.stringify(reqs.map((it) => it.title))}`);
  const readme = await f_itemDoc(f, reqs[0].id, 'README.md');
  // 预期 1：不再要求人工接受
  assert.equal(readme.includes('人工接受后'), false, `说明不应再写「人工接受后」，实得：${readme.slice(0, 300)}`);
  // 预期 2：写明自动接受留痕口径
  assert.ok(readme.includes('留痕'), `说明应写明自动接受留痕口径，实得：${readme.slice(0, 400)}`);
  // 预期 3：发布动作清单保留
  assert.ok(readme.includes('CHANGELOG'), `说明应保留文档清单（含 CHANGELOG），实得：${readme.slice(0, 800)}`);
  assert.ok(readme.includes('MIT'), `说明应保留 LICENSE 缺省按 MIT 准备，实得：${readme.slice(0, 800)}`);
});

/** 场景：版本计划基本信息页签的稳定性说明写明发布检查需求不计入（SPEC-05）。
 * 输入：【数据】一条版本号 2.0.2 的版本计划草稿；【操作】打开发布模块进入基本信息页签，读页签正文。
 * 预期 1：稳定性说明含「不计入」的发布检查需求排除表述（发布检查需求本身是已接受条目却不再计入）。
 * 预期 2：说明保留「未稳定」的基本口径表述（既有语义不丢）。
 * 单号：REQ-20261218-013
 */
test('SC-05 稳定性说明写明发布检查需求不计入', async function testStabilityHintMentionsCheckReqExemption(t) {
  const f = await i_openBuild(t, { versions: [{ ...i_VERSION, version: f_VERSION, name: '示例版本' }] });
  // 输入：等详情区就绪后进入基本信息页签
  await f.page.locator('#buildView .rel-detail').waitFor();
  await f.page.locator('#buildView [data-step="info"]').click();
  await f.page.locator('#buildView .rel-detail').getByText('创建时间').waitFor();
  const text = await f.page.locator('#buildView .rel-detail').innerText();
  // 预期 1：说明含发布检查需求不计入的排除表述
  assert.ok(text.includes('不计入'), `稳定性说明应写明发布检查需求不计入，实得：${text.slice(0, 600)}`);
  // 预期 2：基本口径保留
  assert.ok(text.includes('未稳定'), `稳定性说明应保留「未稳定」基本口径，实得：${text.slice(0, 600)}`);
});
