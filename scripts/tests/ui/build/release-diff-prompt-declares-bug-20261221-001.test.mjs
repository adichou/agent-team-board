// BUG-20261221-001 「复制分析提示词」漏掉手动补充归类的文件：黑盒用例经 lite 链驱动生产服务，
// 直接请求生产 HTTP 接口观察，不开页面。口径（README 预期行为）：提示词生成（i_releaseDiffPrompt）
// 与页签数据（i_releaseDiffOfVersion）同源——分类时带手动补充条目，手动归类的文件按所归类别
// 出现在提示词里；条目只影响分类，不凭空增加本次无变更的路径；未发布与已发布（发布锚点）两个
// 口都要带手动条目。实现前红灯：提示词与页签都还不读项目目录 catalog，手动归类的文件按默认
// 规则归不进分组，提示词清单里没有、所在分组显示为 0。
// 2026-12-25 分析修订（REQ-20261221-004）：声明接口随「清单对比补充文件」分区下线，手动条目改
// 经项目目录 catalog 装配期预置；页签分组改四组，提示词分组名同步为「对外接口文件」等新组名。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_boardData, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import fs from 'litenvi-node/lite-fs.mjs';

const f_VERSION_ID = i_VERSION.id; // 假根看板计数器日期固定，编号可硬断言
const f_VERSION_NO = '2.0.2';
const f_T0 = '2026-12-21T00:00:00.000Z';
// 发布运行编号按生产形态（BPUB-UUID）播种，账本路径与编号校验同 build-store.f_publishRunOf。
const f_BPUB = 'BPUB-3f2a1c8e-5d4b-4a9f-8c2e-7b6d1e0a9f3c';

// JS 项目基线：根清单 + 产品文档 + 内部实现各一枚（写入 seed，随基线提交进 main 与 dev）。
// package.json 无 bin / files，tools/ 下新文件默认规则不识别（REQ-20261216-018 SPEC-03 口径）。
function f_seedBaseFiles(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'prompt-demo', version: '1.0.0' }, null, 2)}\n`);
  fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
  fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG.md`, '# 更新日志\n\n## 1.0.0\n\n- 基线\n');
  fs.mkdirSync(`${i_PROJECT_ROOT}/scripts/lib`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/lib/inner.mjs`, 'export const inner = 1;\n');
}

// 预置项目目录 catalog 手动条目（装配期初始条件；migratedAt 置位避免触发迁移）。
function f_seedCatalog(manual) {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/project-dirs`, { recursive: true });
  fs.writeFileSync(`${i_BOARD_ROOT}/runtime/project-dirs/catalog.json`, JSON.stringify({
    version: 1, updatedAt: '2026-12-25T00:00:00.000Z', migratedAt: '2026-12-25T00:00:00.000Z',
    manual: {
      allCode: [], tests: [], build: [], ui: [], skills: [], config: [], docs: [], api: [],
      ...manual,
    },
  }));
}

// dev 相对 main 的变更：改 package.json（默认归配置）、改 README.md（文档）、新增 tools/gen-docs.mjs
//（默认规则不识别，留作手动条目归类对象）、改内部实现（不进清单）。
async function f_commitLiveChanges(env) {
  const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
  w('package.json', `${JSON.stringify({ name: 'prompt-demo', version: f_VERSION_NO }, null, 2)}\n`);
  w('README.md', '# demo\n\n新版说明\n');
  w('tools/gen-docs.mjs', 'export const gen = 1;\n');
  w('scripts/lib/inner.mjs', 'export const inner = 2;\n');
  assert.equal(env.git.i_run(['add', '--', 'package.json', 'README.md', 'tools', 'scripts']).status, 0, '夹具变更应实际暂存');
  assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 BUG-20261221-001']).status, 0, '夹具应实际提交到 dev');
}

// 读清单对比页签数据（GET /api/build/release-diff），用于与提示词清单做同源核对。
async function f_requestDiff(f) {
  return f.environment.http.request('GET', `/api/build/release-diff?id=${encodeURIComponent(f_VERSION_ID)}`);
}

// 请求分析提示词（POST /api/build/release-diff/prompt）。
async function f_requestPrompt(f) {
  return f.environment.http.request('POST', '/api/build/release-diff/prompt', { id: f_VERSION_ID });
}

// 已发布版本夹具（口径与 BUG-20261218-021 用例同形）：发布变更 → main 快进合并 → 打版本标签 →
// 播种发布运行账本（冻结发布前 main 提交）→ 发布后 dev 继续前进。
async function f_setupExactRelease(env) {
  await f_commitLiveChanges(env);
  // 发布变更追加一枚默认规则不识别的新文件（手动条目只影响分类、不凭空增加文件，
  // 发布锚点差异里必须真实存在 commands/release.md，手动归类才有归类对象）。
  env.fs.writeTextFile(`${i_PROJECT_ROOT}/commands/release.md`, '# release 指引\n');
  assert.equal(env.git.i_run(['add', '--', 'commands']).status, 0, '发布变更追加文件应实际暂存');
  assert.equal(env.git.i_run(['commit', '-m', 'feat: 新增发布指引 BUG-20261221-001']).status, 0, '追加文件应提交到 dev');
  const mainSha = env.git.i_run(['rev-parse', 'refs/heads/main']).stdout.trim();
  const devSha = env.git.i_run(['rev-parse', 'refs/heads/dev']).stdout.trim();
  assert.notEqual(mainSha, devSha, '夹具前置：dev 应领先 main 才能模拟发布合并');
  assert.equal(env.git.i_run(['switch', 'main']).status, 0, '夹具应切到 main 模拟发布合并');
  assert.equal(env.git.i_run(['merge', '--ff-only', 'dev']).status, 0, '夹具应把 main 快进合并到 dev');
  assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应切回 dev');
  assert.equal(env.git.i_run(['tag', `v${f_VERSION_NO}`, devSha]).status, 0, '夹具应打版本标签');
  env.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/builds/publish-runs/${f_BPUB}/run.json`, JSON.stringify({
    id: f_BPUB, bldId: f_VERSION_ID, productId: 'project', bldName: '示例版本', version: f_VERSION_NO,
    status: 'succeeded', createdAt: f_T0, updatedAt: f_T0, logs: [],
    frozen: { mainBranch: 'main', mainSha, devSha, version: f_VERSION_NO, items: [] },
    steps: [{ key: 'released', status: 'done', label: '版本计划置为已发布' }],
  }));
  env.fs.writeTextFile(`${i_PROJECT_ROOT}/scripts/lib/inner.mjs`, 'export const inner = 3;\n');
  assert.equal(env.git.i_run(['add', '--', 'scripts']).status, 0, '发布后开发提交应实际暂存');
  assert.equal(env.git.i_run(['commit', '-m', 'chore: 发布后开发继续 BUG-20261221-001']).status, 0, '发布后提交应落在 dev');
}

// 播种已发布版本计划：已发布状态由服务端按确认账（release.confirmedAt）推导。
function f_seedReleasedVersion(fs) {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION_ID}`, { recursive: true });
  fs.writeFileSync(i_versionFile(f_VERSION_ID), JSON.stringify({
    id: f_VERSION_ID, name: '示例版本', version: f_VERSION_NO, status: 'released', items: [],
    release: { confirmedAt: f_T0, confirmedRunId: f_BPUB },
  }));
}

// 播种未发布版本计划（draft 状态，live 口径对比 main..dev）。
function f_seedDraftVersion(fs) {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION_ID}`, { recursive: true });
  fs.writeFileSync(i_versionFile(f_VERSION_ID), JSON.stringify({
    id: f_VERSION_ID, name: '示例版本', version: f_VERSION_NO, status: 'draft', items: [],
  }));
}

/** 场景：未发布版本有手动条目时，提示词清单与页签一致（EXPECT-01 / EXPECT-04）。
 * 输入：【数据】catalog 预置手动条目——tools/gen-docs.mjs 与本次无变更的 docs/note.md 归
 * 对外接口文件、package.json 改归产品使用文档（手动条目优先于配置默认规则）；dev 相对 main：
 * 改 package.json、改 README.md、新增 tools/gen-docs.mjs、改内部实现；【操作】请求页签数据与
 * 提示词并互相核对。
 * 预期：页签对外接口组恰含 A tools/gen-docs.mjs（红灯：页签尚未读 catalog）；提示词含
 * 「对外接口文件（1）」与 A tools/gen-docs.mjs，package.json 出现在产品使用文档（手动条目
 * 优先），与页签逐项一致。
 * 预期 3：本次无变更的 docs/note.md 不出现在提示词里（条目只影响分类，不凭空增加文件）；
 * 内部实现照旧不进清单。
 * 单号：BUG-20261221-001（2026-12-25 分析修订：声明接口下线改 catalog 预置；分组名随
 * REQ-20261221-004 四组口径更新）
 */
test('SC-01 提示词清单带手动条目归类且与页签一致', async function testPromptIncludesManuallyDeclaredFiles(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs2) {
      f_seedBaseFiles(fs2);
      f_seedDraftVersion(fs2);
      f_seedCatalog({
        api: [{ path: 'tools/gen-docs.mjs', type: 'file' }, { path: 'docs/note.md', type: 'file' }],
        docs: [{ path: 'package.json', type: 'file' }],
      });
    },
    setup: f_commitLiveChanges,
  }));
  // 页签同源核对：同一数据下页签对外接口组是什么，提示词就应是什么（预期 2）
  const diff = await f_requestDiff(f);
  assert.equal(diff.status, 200, `清单对比接口应可用，实得：${diff.status} ${JSON.stringify(diff.json)}`);
  const apiPaths = (diff.json.groups.api || []).map((r) => `${r.status} ${r.path}`);
  assert.deepEqual(apiPaths, ['A tools/gen-docs.mjs'], `页签对外接口文件组应为手动条目命中的文件，实得：${JSON.stringify(apiPaths)}（红灯：页签尚未读 catalog）`);
  // 预期 2：提示词带手动条目归类，分组名随四组口径更新
  const res = await f_requestPrompt(f);
  assert.equal(res.status, 200, `提示词生成接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  const prompt = String(res.json?.prompt || '');
  assert.ok(prompt.includes('tools/gen-docs.mjs'), `提示词应含手动条目命中的文件，实得清单段：${prompt.slice(prompt.indexOf('本次发布文件清单'), prompt.indexOf('本次发布文件清单') + 600)}`);
  assert.ok(prompt.includes('对外接口文件（1）'), `手动条目所在分组计数应为 1 且用新组名，实得：${prompt.slice(prompt.indexOf('本次发布文件清单'), prompt.indexOf('本次发布文件清单') + 600)}`);
  assert.ok(prompt.includes('A tools/gen-docs.mjs'), '提示词应带与页签一致的新增标记');
  assert.ok(prompt.includes('产品使用文档') && prompt.includes('M package.json'), '改归产品使用文档的文件应出现在该组（手动条目优先于默认规则）');
  // 预期 3：无变更路径不凭空出现；内部实现照旧不进清单
  assert.ok(!prompt.includes('docs/note.md'), '本次无变更的手动条目路径不得凭空写进提示词清单');
  assert.ok(!prompt.includes('scripts/lib/inner.mjs'), '内部实现改动不得写进提示词清单');
});

/** 场景：已发布版本（精确发布锚点）带手动条目时，提示词按锚点差异同样带手动归类（EXPECT-02）。
 * 输入：【数据】发布运行账本冻结发布前 main 提交、版本标签 v2.0.2 在本地、main 已与 dev 快进重合
 *（发布后状态），发布后 dev 又前进一笔；catalog 预置 commands/release.md 归对外接口文件
 *（默认规则不识别）；【操作】请求已发布版本的提示词。
 * 预期：提示词按发布锚点生成，含「对外接口文件（1）」与 A commands/release.md（手动条目生效）。
 * 预期 2：发布后 dev 新提交的内部实现不出现在清单（清单冻结在发布锚点）。
 * 单号：BUG-20261221-001（2026-12-25 分析修订同 SC-01）
 */
test('SC-02 已发布版本提示词同样带手动条目归类', async function testReleasedPromptIncludesManuallyDeclaredFiles(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs2) {
      f_seedBaseFiles(fs2);
      f_seedReleasedVersion(fs2);
      f_seedCatalog({ api: [{ path: 'commands/release.md', type: 'file' }] });
    },
    setup: f_setupExactRelease,
  }));
  const res = await f_requestPrompt(f);
  assert.equal(res.status, 200, `已发布版本提示词生成应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  const prompt = String(res.json?.prompt || '');
  assert.ok(prompt.length > 0, '应返回非空提示词');
  // 预期 1：手动条目随发布锚点口径进入提示词
  assert.ok(prompt.includes('commands/release.md'), `已发布版本提示词应含手动条目命中的文件，实得清单段：${prompt.slice(prompt.indexOf('本次发布文件清单'), prompt.indexOf('本次发布文件清单') + 600)}`);
  assert.ok(prompt.includes('对外接口文件（1）'), '手动条目所在分组计数应为 1 且用新组名');
  assert.ok(prompt.includes('A commands/release.md'), '提示词应带与页签一致的新增标记');
  // 预期 2：清单冻结在发布锚点，发布后提交不出现
  assert.ok(!prompt.includes('scripts/lib/inner.mjs'), '发布后 dev 新提交的内部实现不得写进提示词清单');
});
