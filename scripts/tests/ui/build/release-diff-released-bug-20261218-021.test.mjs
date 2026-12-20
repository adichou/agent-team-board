// BUG-20261218-021 已发布版本清单对比按发布锚点还原：黑盒用例经 lite 链驱动生产前后端，
// 服务端契约直接请求生产 HTTP 接口观察，页面契约经共享真实浏览器操作清单对比页签。
// 口径（README 预期行为 + design 方案）：已发布版本（i_isReleased）不再实时比较两个分支的
// 当前指向，改用发布锚点——① 精确锚点：发布运行账本冻结的发布前 main 提交（frozen.mainSha）
// → 版本标签 v<版本号>；② 近似锚点（人工 2026-12-18 确认）：缺发布前 main 锚点时用相邻版本
// 标签（上一版本标签 → 本版本标签）近似对比，并在页面显著标注；③ 无法还原：锚点取不到时
// 明确提示「无法还原发布对比」，不静默显示「无变更」。三个消费口（清单对比三组 / 单文件差异 /
// 分析提示词）同一解析。未发布版本保持现状（护栏由 REQ-20261215-004 既有用例守护，不登记）。
// 实现前红灯：三个消费口仍实时比较，发布后 main 与 dev 重合 → 三组全空、文件差异空串、
// 提示词空清单，且没有任何近似或无法还原标注。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_VERSION, i_openBuild, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_boardData, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_VERSION_ID = i_VERSION.id; // 假根看板计数器日期固定，编号可硬断言
const f_VERSION_NO = '2.0.2';
const f_T0 = '2026-12-18T00:00:00.000Z';
// 发布运行编号按生产形态（BPUB-UUID）播种，账本路径与编号校验同 build-store.f_publishRunOf。
const f_BPUB = 'BPUB-3f2a1c8e-5d4b-4a9f-8c2e-7b6d1e0a9f3c';

// 双分支共有基线（与 REQ-20261215-004 服务契约夹具同形）：配置、产品文档与内部实现 / 开发用
// 测试各一枚，随基线提交进 main 与 dev。
function f_seedBaseFiles(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'release-demo', version: '1.0.0' }, null, 2)}\n`);
  fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
  fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG.md`, '# 更新日志\n\n## 1.0.0\n\n- 基线\n');
  fs.mkdirSync(`${i_PROJECT_ROOT}/scripts/lib`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/lib/inner.mjs`, 'export const inner = 1;\n');
  fs.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/tests/inner.test.mjs`, 'import { test } from "node:test";\ntest("inner", function testInner() {});\n');
}

// 播种已发布版本计划：已发布状态由服务端按确认账（release.confirmedAt，i_isReleased）推导；
// withRun 为真时带发布运行编号（对应账本由夹具另行播种），为假时模拟账本缺失的存量已发布版本。
function f_seedVersion(fs, withRun) {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION_ID}`, { recursive: true });
  fs.writeFileSync(i_versionFile(f_VERSION_ID), JSON.stringify({
    ...i_VERSION, version: f_VERSION_NO, name: '示例版本',
    release: { confirmedAt: f_T0, ...(withRun ? { confirmedRunId: f_BPUB } : {}) },
  }));
}

// dev 相对基线的发布变更：改 package.json（配置）、改 README.md 与 CHANGELOG.md（产品文档）、
// 新增 commands/release.md、改内部实现与开发用测试（不应列入三组，留在「添加文件」候选）。
async function f_commitShippedChanges(env) {
  const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
  w('package.json', `${JSON.stringify({ name: 'release-demo', version: f_VERSION_NO }, null, 2)}\n`);
  w('README.md', '# demo\n\n新版说明\n');
  w('CHANGELOG.md', '# 更新日志\n\n## 2.0.2\n\n- 本版变更\n\n## 1.0.0\n\n- 基线\n');
  w('commands/release.md', '# release 命令\n');
  w('scripts/lib/inner.mjs', 'export const inner = 2;\n');
  w('scripts/tests/inner.test.mjs', 'import { test } from "node:test";\ntest("inner2", function testInner2() {});\n');
  assert.equal(env.git.i_run(['add', '--', 'package.json', 'README.md', 'CHANGELOG.md', 'commands', 'scripts']).status, 0, '夹具发布变更应实际暂存');
  assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 BUG-20261218-021']).status, 0, '夹具发布变更应实际提交到 dev');
}

// 模拟一键发布的合并落点（对齐生产 f_mergeStep：切到 main 快进合并 dev 后切回 dev），
// 返回 { mainSha, devSha }（mainSha 即发布前 main）。
async function f_fastForwardMain(env) {
  const mainSha = env.git.i_run(['rev-parse', 'refs/heads/main']).stdout.trim();
  const devSha = env.git.i_run(['rev-parse', 'refs/heads/dev']).stdout.trim();
  assert.notEqual(mainSha, devSha, '夹具前置：dev 应领先 main 才能模拟发布合并');
  assert.equal(env.git.i_run(['switch', 'main']).status, 0, '夹具应切到 main 模拟发布合并');
  assert.equal(env.git.i_run(['merge', '--ff-only', 'dev']).status, 0, '夹具应把 main 快进合并到 dev（发布第⑦步的落点）');
  assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应切回 dev（发布以 dev 为源分支）');
  return { mainSha, devSha };
}

// 播种发布运行账本（succeeded + 创建时冻结的发布输入）：发布前 main 提交来自夹具真实 git。
function f_writeRunLedger(env, mainSha, devSha) {
  env.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/builds/publish-runs/${f_BPUB}/run.json`, JSON.stringify({
    id: f_BPUB, bldId: f_VERSION_ID, productId: 'project', bldName: '示例版本', version: f_VERSION_NO,
    status: 'succeeded', createdAt: f_T0, updatedAt: f_T0, logs: [],
    frozen: { mainBranch: 'main', mainSha, devSha, version: f_VERSION_NO, items: [] },
    steps: [{ key: 'released', status: 'done', label: '版本计划置为已发布' }],
  }));
}

// 精确锚点夹具：发布变更 → main 快进合并 → 打版本标签 → 播种发布运行账本 → 发布后 dev 继续前进
// （验证清单冻结在发布锚点上，不随后续提交变化）。
async function f_setupExactRelease(env) {
  await f_commitShippedChanges(env);
  const { mainSha, devSha } = await f_fastForwardMain(env);
  assert.equal(env.git.i_run(['tag', `v${f_VERSION_NO}`, devSha]).status, 0, '夹具应给发布后 main 打版本标签（发布第⑩步的落点）');
  f_writeRunLedger(env, mainSha, devSha);
  env.fs.writeTextFile(`${i_PROJECT_ROOT}/scripts/lib/inner.mjs`, 'export const inner = 3;\n');
  assert.equal(env.git.i_run(['add', '--', 'scripts']).status, 0, '发布后开发提交应实际暂存');
  assert.equal(env.git.i_run(['commit', '-m', 'chore: 发布后开发继续 BUG-20261218-021']).status, 0, '发布后开发提交应实际落在 dev');
}

// 近似锚点夹具：基线上先打上一版本标签 v1.0.0（上一版本发布点）→ 发布变更 → main 快进合并 →
// 打本版本标签 v2.0.2；不播种发布运行账本（缺发布前 main 锚点的触发场景）。
async function f_setupApproxRelease(env) {
  const baselineSha = env.git.i_run(['rev-parse', 'refs/heads/main']).stdout.trim();
  assert.equal(env.git.i_run(['tag', 'v1.0.0', baselineSha]).status, 0, '夹具应在基线上打上一版本标签 v1.0.0');
  await f_commitShippedChanges(env);
  const { devSha } = await f_fastForwardMain(env);
  assert.equal(env.git.i_run(['tag', `v${f_VERSION_NO}`, devSha]).status, 0, '夹具应打本版本标签 v2.0.2');
}

// 无法还原夹具（缺版本标签）：发布变更 → main 快进合并 → 播种发布运行账本；全程不打标签
// （模拟新克隆未拉标签、本地拿不到版本标签）。
async function f_setupMissingTagRelease(env) {
  await f_commitShippedChanges(env);
  const { mainSha, devSha } = await f_fastForwardMain(env);
  f_writeRunLedger(env, mainSha, devSha);
}

// 无法还原夹具（首个版本）：发布变更 → main 快进合并 → 打本版本标签；无发布运行账本、
// 也没有任何上一版本标签（人工已确认：首个版本无法近似，直接如实提示无法还原）。
async function f_setupFirstVersionRelease(env) {
  await f_commitShippedChanges(env);
  const { devSha } = await f_fastForwardMain(env);
  assert.equal(env.git.i_run(['tag', `v${f_VERSION_NO}`, devSha]).status, 0, '夹具应打本版本标签 v2.0.2');
}

// 服务端契约夹具装配：播种基线文件与已发布版本记录，setup 按各场景模拟发布落点。
async function f_openServerFixture(t, { withRun, setup }) {
  return i_openBoard(t, i_boardData({
    seed(fs) {
      f_seedBaseFiles(fs);
      f_seedVersion(fs, withRun);
    },
    setup,
  }));
}

// 读清单对比（GET /api/build/release-diff）。
async function f_requestDiff(f) {
  return f.environment.http.request('GET', `/api/build/release-diff?id=${encodeURIComponent(f_VERSION_ID)}`);
}

// 读单文件差异（GET /api/build/release-diff?path=）。
async function f_requestFileDiff(f, filePath) {
  return f.environment.http.request('GET', `/api/build/release-diff?id=${encodeURIComponent(f_VERSION_ID)}&path=${encodeURIComponent(filePath)}`);
}

// 请求分析提示词（POST /api/build/release-diff/prompt）。
async function f_requestPrompt(f) {
  return f.environment.http.request('POST', '/api/build/release-diff/prompt', { id: f_VERSION_ID });
}

const f_pathsOf = (rows) => (rows || []).map((row) => `${row.status || ''} ${row.path || ''}`);
// extra 断言过滤看板自身路径（防御性，与既有清单对比夹具同口径；本夹具不经接口创建版本，正常无此路径）。
const f_extraOf = (data) => (data.extra || []).map((x) => `${x.status || ''} ${x.path || ''}`).filter((s) => !s.split(' ', 2)[1].startsWith('agent-team-board/'));
const f_noticesOf = (data) => ((data?.stack?.notices) || []).join('\n');

// 等详情区渲染落定（首屏 loading 结束），随后的读取型断言不与加载态竞态。
async function f_waitDetailReady(f) {
  await f.page.locator('#buildView .rel-detail').waitFor();
}

// 读整个构建视图可见文本（title 属性不出现在 innerText 里，可区分「页面提示」与「仅悬停说明」）。
async function f_viewText(f) {
  return f.page.locator('#buildView').innerText();
}

/** 场景：命中精确锚点的已发布版本，清单对比按「发布前 main 提交 → 版本标签」还原发布时差异。
 * 输入：【数据】发布运行账本冻结发布前 main 提交、版本标签 v2.0.2 在本地、main 已与 dev 快进重合
 * （发布后状态），发布后 dev 又前进一笔（scripts/lib/inner.mjs 改第三版）；【操作】请求清单对比接口，
 * 随后再次请求核对发布后提交不影响结果。
 * 预期 1：三组按锚点差异显示——配置变更 = M package.json，产品文档变更 = M CHANGELOG.md、
 * M README.md，公开接口变更为空；发布后新提交的文件不出现（清单冻结在发布锚点）。
 * 预期 2：未归类文件照旧留在 extra 候选（添加文件面板数据源）。
 * 预期 3：精确锚点下响应不携带近似或无法还原提示（stack.notices 为空）。
 * 单号：BUG-20261218-021
 */
test('SC-01 已发布版本清单对比按发布锚点还原差异且不随后续提交变化', async function testReleasedVersionDiffRestoresShippedChanges(t) {
  const f = await f_openServerFixture(t, { withRun: true, setup: f_setupExactRelease });
  // 输入：请求已发布版本的清单对比
  const res = await f_requestDiff(f);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  const groups = res.json?.groups || {};
  // 预期 1：三组按「发布前 main 提交 → 版本标签」还原（红灯点：当前实现比较两个分支当前指向，
  // 发布后两边重合，三组全空）
  assert.deepEqual(f_pathsOf(groups.config), ['M package.json'], `配置变更应按锚点还原 package.json，实得：${JSON.stringify(groups.config)}`);
  assert.deepEqual(f_pathsOf(groups.docs), ['M CHANGELOG.md', 'M README.md'], `产品文档变更应按锚点还原 CHANGELOG 与 README，实得：${JSON.stringify(groups.docs)}`);
  assert.deepEqual(f_pathsOf(groups.api), [], `公开接口变更应为空，实得：${JSON.stringify(groups.api)}`);
  assert.ok(!JSON.stringify(groups).includes('scripts/lib/inner.mjs'), '发布后 dev 新提交的文件不得进入锚点差异');
  // 预期 2：未归类文件照旧留在 extra 候选
  assert.deepEqual(f_extraOf(res.json).sort(), [
    'A commands/release.md', 'M scripts/lib/inner.mjs', 'M scripts/tests/inner.test.mjs',
  ], `未归类文件应按锚点差异留在 extra 候选，实得：${JSON.stringify(res.json?.extra)}`);
  // 预期 3：精确锚点下无近似 / 无法还原提示
  assert.equal(f_noticesOf(res.json), '', `精确锚点下不应携带提示标注，实得：${f_noticesOf(res.json)}`);
  // 预期 1（续）：发布后再次查看结果稳定（发布后多久查看都一样）
  const again = await f_requestDiff(f);
  assert.deepEqual(f_pathsOf(again.json?.groups?.docs), ['M CHANGELOG.md', 'M README.md'], `发布后再次查看应保持锚点差异，实得：${JSON.stringify(again.json?.groups?.docs)}`);
});

/** 场景：已发布版本点开文件行的内容差异按同一锚点返回（EXPECT-02 同源解析）。
 * 输入：【数据】同 SC-01 精确锚点夹具；【操作】以 path=README.md 与 path=CHANGELOG.md 请求单文件差异。
 * 预期：README.md 的差异文本含 dev 侧新内容「新版说明」，CHANGELOG.md 含新版本段「2.0.2」
 * ——点开能看到相对发布基准的具体改动（红灯点：当前实现比较两个分支当前指向，返回空串）。
 * 单号：BUG-20261218-021
 */
test('SC-02 已发布版本单文件差异按同一锚点返回内容', async function testReleasedVersionFileDiffUsesSameAnchors(t) {
  const f = await f_openServerFixture(t, { withRun: true, setup: f_setupExactRelease });
  // 输入：请求 README.md 与 CHANGELOG.md 的单文件差异
  const readme = await f_requestFileDiff(f, 'README.md');
  assert.equal(readme.status, 200, `单文件差异接口应可用，实得：${readme.status} ${JSON.stringify(readme.json)}`);
  const changelog = await f_requestFileDiff(f, 'CHANGELOG.md');
  assert.equal(changelog.status, 200, `单文件差异接口应可用，实得：${changelog.status} ${JSON.stringify(changelog.json)}`);
  // 预期：差异文本含发布侧新内容（按锚点基准 / 目标取，非空串）
  assert.ok(String(readme.json?.text || '').includes('新版说明'), `README.md 差异应含发布侧新内容「新版说明」，实得：${JSON.stringify(readme.json?.text || '')}`);
  assert.ok(String(changelog.json?.text || '').includes('2.0.2'), `CHANGELOG.md 差异应含新版本段 2.0.2，实得：${JSON.stringify(changelog.json?.text || '')}`);
});

/** 场景：已发布版本「复制分析提示词」按同一锚点生成非空清单并写明锚点（EXPECT-02 同源解析）。
 * 输入：【数据】同 SC-01 精确锚点夹具；【操作】POST /api/build/release-diff/prompt 请求生成。
 * 预期 1：提示词三类清单与页面一致——含 package.json 与 README.md，不再是「（三类均无变更）」
 * 的空清单（红灯点：当前实现复制到空清单）。
 * 预期 2：对比基准一行写明实际锚点（发布前 main 提交与版本标签 v2.0.2），不是「dev 相对 main」。
 * 单号：BUG-20261218-021
 */
test('SC-03 已发布版本分析提示词按同一锚点生成非空清单', async function testReleasedVersionPromptUsesSameAnchors(t) {
  const f = await f_openServerFixture(t, { withRun: true, setup: f_setupExactRelease });
  // 输入：请求生成分析提示词
  const res = await f_requestPrompt(f);
  assert.equal(res.status, 200, `提示词生成接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  const prompt = String(res.json?.prompt || '');
  // 预期 1：三类清单与页面一致（非空）
  assert.ok(prompt.includes('package.json'), `提示词应含配置变更 package.json，实得：${prompt.slice(0, 600)}`);
  assert.ok(prompt.includes('README.md'), `提示词应含产品文档变更 README.md，实得：${prompt.slice(0, 600)}`);
  assert.ok(!prompt.includes('（三类均无变更）'), '已发布版本的提示词不得是「三类均无变更」的空清单');
  // 预期 2：对比基准写明发布锚点
  assert.match(prompt, /发布前 main/, `提示词对比基准应写明发布前 main 提交，实得：${prompt.slice(0, 600)}`);
  assert.ok(prompt.includes(`v${f_VERSION_NO}`), `提示词对比目标应写明版本标签 v${f_VERSION_NO}，实得：${prompt.slice(0, 600)}`);
});

/** 场景：缺发布前 main 锚点时按相邻版本标签近似对比并在响应中携带标注（EXPECT-03，人工已确认）。
 * 输入：【数据】已发布版本无发布运行账本（缺发布前 main 锚点）；本地有上一版本标签 v1.0.0（基线）
 * 与本版本标签 v2.0.2（发布点），main 已与 dev 快进重合；【操作】请求清单对比接口。
 * 预期 1：三组按「上一版本标签 → 本版本标签」的近似差异显示（与精确锚点同内容），不是「无变更」
 * （红灯点：当前实现比较两个分支当前指向，三组全空）。
 * 预期 2：响应 stack.notices 携带近似标注「缺发布前 main 锚点，以上一版本标签为基线的近似对比，
 * 可能含 main 独有提交」。
 * 单号：BUG-20261218-021
 */
test('SC-04 缺发布前 main 锚点时按相邻版本标签近似对比并携带标注', async function testApproximateDiffViaAdjacentTagsWithNotice(t) {
  const f = await f_openServerFixture(t, { withRun: false, setup: f_setupApproxRelease });
  // 输入：请求已发布版本的清单对比
  const res = await f_requestDiff(f);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  const groups = res.json?.groups || {};
  // 预期 1：三组按近似锚点显示
  assert.deepEqual(f_pathsOf(groups.config), ['M package.json'], `近似对比应按相邻标签还原配置变更，实得：${JSON.stringify(groups.config)}`);
  assert.deepEqual(f_pathsOf(groups.docs), ['M CHANGELOG.md', 'M README.md'], `近似对比应按相邻标签还原文档变更，实得：${JSON.stringify(groups.docs)}`);
  assert.deepEqual(f_pathsOf(groups.api), [], `近似对比下公开接口变更应为空，实得：${JSON.stringify(groups.api)}`);
  // 预期 2：近似标注随响应携带（页面渲染的断言见 SC-05）
  const notices = f_noticesOf(res.json);
  assert.ok(notices.includes('缺发布前 main 锚点'), `响应应携带「缺发布前 main 锚点」标注，实得：${notices}`);
  assert.ok(notices.includes('以上一版本标签为基线的近似对比'), `响应应说明近似口径，实得：${notices}`);
  assert.ok(notices.includes('可能含 main 独有提交'), `响应应说明近似对比的风险（可能含 main 独有提交），实得：${notices}`);
});

/** 场景：近似标注在页面上可见（EXPECT-03 页面契约，人工确认「标注要页面可见，不能只放 title」）。
 * 输入：【数据】同 SC-04 近似锚点夹具；【操作】真实页面打开已发布版本的清单对比页签。
 * 预期 1：页面出现近似标注文字（innerText 可见；title 属性不进 innerText，这里即验证不是仅悬停说明）。
 * 预期 2：分组按近似差异正常列出文件行（不是「无变更」）。
 * 单号：BUG-20261218-021
 */
test('SC-05 近似标注在清单对比页面可见且分组正常显示', async function testApproximateNoticeVisibleOnPage(t) {
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: f_VERSION_NO, name: '示例版本', release: { confirmedAt: f_T0 } }],
    ...i_boardData({ seed: f_seedBaseFiles, setup: f_setupApproxRelease }),
  });
  await f_waitDetailReady(f);
  // 输入：切到清单对比页签
  await f.page.locator('[data-step="diff"]').click();
  // 尽力等待标注渲染（红灯阶段等不到，交给断言给结论，不用等待超时冒充红灯）
  await f.page.getByText('缺发布前 main 锚点').first().waitFor({ timeout: 2_000 }).catch(() => { void 0; });
  const text = await f_viewText(f);
  // 预期 1：近似标注页面可见
  assert.ok(text.includes('缺发布前 main 锚点'), `缺发布前 main 锚点时页面应显示近似对比标注（页面可见，非仅 title），实得：${text.slice(0, 400)}`);
  assert.ok(text.includes('以上一版本标签为基线的近似对比'), `标注应说明近似口径，实得：${text.slice(0, 400)}`);
  // 预期 2：分组按近似差异正常列出文件行
  const rows = f.page.locator('[data-diff-file]');
  await rows.first().waitFor({ timeout: 2_000 }).catch(() => { void 0; });
  assert.ok(await rows.count() >= 2, `近似对比下清单应列出文件行（package.json / README.md 等），实得：${await rows.count()} 行`);
  await expect(rows.filter({ hasText: 'README.md' }).first(), '近似对比下应列出 README.md 行').toBeVisible();
});

/** 场景：本地拿不到版本标签时明确提示无法还原（EXPECT-04 情形一，含提示词接口同口径）。
 * 输入：【数据】已发布版本有发布运行账本（发布前 main 提交在账），但本地没有版本标签 v2.0.2，
 * main 已与 dev 快进重合；【操作】请求清单对比接口与提示词接口。
 * 预期 1：清单对比响应携带「无法还原发布对比」提示并点名缺失的标签 v2.0.2，不得静默显示「无变更」
 * （红灯点：当前实现无任何提示）。
 * 预期 2：提示词接口返回 400 且错误信息说明无法还原，不生成「三类均无变更」的误导提示词。
 * 单号：BUG-20261218-021
 */
test('SC-06 版本标签缺失时明确提示无法还原且提示词接口报错', async function testMissingTagShowsCannotRestoreNotice(t) {
  const f = await f_openServerFixture(t, { withRun: true, setup: f_setupMissingTagRelease });
  // 输入：请求清单对比
  const res = await f_requestDiff(f);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  // 预期 1：无法还原提示（点名版本标签）
  const notices = f_noticesOf(res.json);
  assert.ok(notices.includes('无法还原发布对比'), `本地拿不到版本标签时应提示无法还原发布对比，实得：${notices}`);
  assert.ok(notices.includes(`v${f_VERSION_NO}`), `无法还原提示应点名缺失的版本标签 v${f_VERSION_NO}，实得：${notices}`);
  // 输入：请求分析提示词
  const prompt = await f_requestPrompt(f);
  // 预期 2：提示词接口同口径报错（400），不生成空清单提示词
  assert.equal(prompt.status, 400, `无法还原时提示词接口应返回 400，实得：${prompt.status} ${JSON.stringify(prompt.json)}`);
  assert.ok(String(prompt.json?.error || '').includes('无法还原'), `400 错误信息应说明无法还原，实得：${JSON.stringify(prompt.json)}`);
});

/** 场景：首个版本缺发布前 main 锚点且无上一版本标签时提示无法还原（EXPECT-04 情形二，人工已确认）。
 * 输入：【数据】已发布版本无发布运行账本（缺发布前 main 锚点），本地只有本版本标签 v2.0.2、
 * 没有任何上一版本标签（首个版本无法近似），main 已与 dev 快进重合；【操作】请求清单对比接口。
 * 预期：响应携带「无法还原发布对比」提示并说明首个版本无法近似，不得静默显示「无变更」
 * （红灯点：当前实现无任何提示）。
 * 单号：BUG-20261218-021
 */
test('SC-07 首个版本无相邻标签时明确提示无法还原', async function testFirstVersionWithoutAnchorsShowsCannotRestoreNotice(t) {
  const f = await f_openServerFixture(t, { withRun: false, setup: f_setupFirstVersionRelease });
  // 输入：请求已发布版本的清单对比
  const res = await f_requestDiff(f);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  // 预期：无法还原提示（说明首个版本无法近似）
  const notices = f_noticesOf(res.json);
  assert.ok(notices.includes('无法还原发布对比'), `首个版本无法近似时应提示无法还原发布对比，实得：${notices}`);
  assert.ok(notices.includes('首个版本'), `无法还原提示应说明首个版本无法近似，实得：${notices}`);
});

/** 场景：无法还原提示在页面上可见（EXPECT-04 页面契约）。
 * 输入：【数据】同 SC-07 首个版本夹具；【操作】真实页面打开已发布版本的清单对比页签。
 * 预期：页面出现「无法还原发布对比」提示文字（innerText 可见），不让「无变更」成为唯一呈现
 * （红灯点：当前实现只有三组「无变更」，无任何解释）。
 * 单号：BUG-20261218-021
 */
test('SC-08 无法还原提示在清单对比页面可见', async function testCannotRestoreNoticeVisibleOnPage(t) {
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: f_VERSION_NO, name: '示例版本', release: { confirmedAt: f_T0 } }],
    ...i_boardData({ seed: f_seedBaseFiles, setup: f_setupFirstVersionRelease }),
  });
  await f_waitDetailReady(f);
  // 输入：切到清单对比页签
  await f.page.locator('[data-step="diff"]').click();
  // 尽力等待提示渲染（红灯阶段等不到，交给断言给结论）
  await f.page.getByText('无法还原发布对比').first().waitFor({ timeout: 2_000 }).catch(() => { void 0; });
  const text = await f_viewText(f);
  // 预期：无法还原提示页面可见
  assert.ok(text.includes('无法还原发布对比'), `无法还原时页面应显示明确提示，不得静默显示「无变更」，实得：${text.slice(0, 400)}`);
});
