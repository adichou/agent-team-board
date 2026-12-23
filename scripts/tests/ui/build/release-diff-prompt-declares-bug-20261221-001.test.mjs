// BUG-20261221-001 「复制分析提示词」漏掉手动补充归类的文件：黑盒用例经 lite 链驱动生产服务，
// 直接请求生产 HTTP 接口观察，不开页面。口径（README 预期行为）：提示词生成（i_releaseDiffPrompt）
// 与页签数据（i_releaseDiffOfVersion）同源——分类时带手动补充声明，手动归类的文件按所归类别
// 出现在提示词里；声明只影响分类，不凭空增加本次无变更的路径；未发布与已发布（发布锚点）两个
// 口都要带声明。实现前红灯：i_releaseDiffPrompt 调用 f_releaseDiff 不带 declares，手动归类的
// 文件按默认规则归不进三类，提示词清单里没有、所在分组显示为 0。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_boardData, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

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

// 播种未发布版本计划（draft 状态，live 口径对比 main..dev）。
function f_seedDraftVersion(fs) {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION_ID}`, { recursive: true });
  fs.writeFileSync(i_versionFile(f_VERSION_ID), JSON.stringify({
    id: f_VERSION_ID, name: '示例版本', version: f_VERSION_NO, status: 'draft', items: [],
  }));
}

// dev 相对 main 的变更：改 package.json（默认归配置）、改 README.md（文档）、新增 tools/gen-docs.mjs
//（默认规则不识别，留作手动补充对象）、改内部实现（不进三类）。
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

// 补充声明（POST /api/build/release-diff/declare）。
async function f_declare(f, paths, category) {
  return f.environment.http.request('POST', '/api/build/release-diff/declare', { paths, category });
}

// 已发布版本夹具（口径与 BUG-20261218-021 用例同形）：发布变更 → main 快进合并 → 打版本标签 →
// 播种发布运行账本（冻结发布前 main 提交）→ 发布后 dev 继续前进。
async function f_setupExactRelease(env) {
  await f_commitLiveChanges(env);
  // 发布变更追加一枚默认规则不识别的新文件（修订：声明只影响分类、不凭空增加文件，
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

/** 场景：未发布版本有手动补充声明时，提示词清单与页签一致（EXPECT-01 / EXPECT-04）。
 * 输入：【数据】dev 相对 main：改 package.json、改 README.md、新增 tools/gen-docs.mjs（默认规则
 * 不识别）、改内部实现；【操作】先不声明请求提示词（基线），再经声明接口把 tools/gen-docs.mjs
 * 归「公开接口变更」、package.json 改归「产品文档变更」、另声明一条本次无变更的路径 docs/note.md
 * 也归「公开接口变更」，随后再次请求提示词并与页签数据核对。
 * 预期：SC-01 提示词清单带手动补充归类且与页签一致（下列各项逐条成立）。
 * 预期 1（基线，无声明）：提示词不含 tools/gen-docs.mjs，与默认规则识别结果一致（EXPECT-03 口径）。
 * 预期 2（带声明）：提示词含「公开接口变更（1）」并列出 A tools/gen-docs.mjs，package.json 出现在
 *          产品文档变更（用户分类优先），与页签三组逐项一致。
 * 预期 3（带声明）：本次无变更的 docs/note.md 不出现在提示词里（声明只影响分类，不凭空增加文件）；
 *          内部实现照旧不进清单。
 * 单号：BUG-20261221-001
 */
test('SC-01 提示词清单带手动补充归类且与页签一致', async function testPromptIncludesManuallyDeclaredFiles(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      f_seedBaseFiles(fs);
      f_seedDraftVersion(fs);
    },
    setup: f_commitLiveChanges,
  }));
  // 基线：未声明时请求提示词（预期 1）
  const base = await f_requestPrompt(f);
  assert.equal(base.status, 200, `提示词生成接口应可用，实得：${base.status} ${JSON.stringify(base.json)}`);
  const basePrompt = String(base.json?.prompt || '');
  assert.ok(basePrompt.length > 0, '应返回非空提示词');
  assert.ok(!basePrompt.includes('tools/gen-docs.mjs'), '无声明时提示词应保持默认规则识别结果，不含未识别文件');
  // 输入：经真实声明接口补充手动归类
  const added = await f_declare(f, ['tools/gen-docs.mjs'], 'api');
  assert.equal(added.status, 200, `补充声明应成功，实得：${added.status} ${JSON.stringify(added.json)}`);
  const added2 = await f_declare(f, ['package.json'], 'docs');
  assert.equal(added2.status, 200, `改分类声明应成功，实得：${added2.status} ${JSON.stringify(added2.json)}`);
  const added3 = await f_declare(f, ['docs/note.md'], 'api');
  assert.equal(added3.status, 200, `无变更路径的声明应可登记（存在性允许为否），实得：${added3.status} ${JSON.stringify(added3.json)}`);
  // 页签同源核对：同一数据下页签三组是什么，提示词就应是什么（预期 2）
  const diff = await f_requestDiff(f);
  assert.equal(diff.status, 200, `清单对比接口应可用，实得：${diff.status} ${JSON.stringify(diff.json)}`);
  const apiPaths = (diff.json.groups.api || []).map((r) => `${r.status} ${r.path}`);
  assert.deepEqual(apiPaths, ['A tools/gen-docs.mjs'], `页签公开接口变更应为手动归类的文件，实得：${JSON.stringify(apiPaths)}`);
  // 预期 2：提示词带手动归类
  const res = await f_requestPrompt(f);
  assert.equal(res.status, 200, `带声明后提示词生成应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  const prompt = String(res.json?.prompt || '');
  assert.ok(prompt.includes('tools/gen-docs.mjs'), `提示词应含手动归类的文件，实得清单段：${prompt.slice(prompt.indexOf('本次发布文件清单'), prompt.indexOf('本次发布文件清单') + 600)}`);
  assert.ok(prompt.includes('公开接口变更（1）'), `手动归类文件所在分组计数应为 1，实得：${prompt.slice(prompt.indexOf('本次发布文件清单'), prompt.indexOf('本次发布文件清单') + 600)}`);
  assert.ok(prompt.includes('A tools/gen-docs.mjs'), '提示词应带与页签一致的新增标记');
  assert.ok(prompt.includes('产品文档变更') && prompt.includes('M package.json'), '改归产品文档的文件应出现在产品文档变更（用户分类优先）');
  // 预期 3：无变更路径不凭空出现；内部实现照旧不进清单
  assert.ok(!prompt.includes('docs/note.md'), '本次无变更的声明路径不得凭空写进提示词清单');
  assert.ok(!prompt.includes('scripts/lib/inner.mjs'), '内部实现改动不得写进提示词清单');
});

/** 场景：已发布版本（精确发布锚点）带手动补充声明时，提示词按锚点差异同样带手动归类（EXPECT-02）。
 * 输入：【数据】发布运行账本冻结发布前 main 提交、版本标签 v2.0.2 在本地、main 已与 dev 快进重合
 *（发布后状态），发布后 dev 又前进一笔；dev 发布变更里新增 commands/release.md（SPEC-09 后默认
 * 规则不识别）；【操作】把 commands/release.md 声明为「公开接口变更」，请求已发布版本的提示词。
 * 预期：提示词按发布锚点生成，含「公开接口变更（1）」与 A commands/release.md（手动归类生效）。
 * 预期 2：发布后 dev 新提交的内部实现不出现在清单（清单冻结在发布锚点）。
 * 单号：BUG-20261221-001
 */
test('SC-02 已发布版本提示词同样带手动补充归类', async function testReleasedPromptIncludesManuallyDeclaredFiles(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      f_seedBaseFiles(fs);
      f_seedReleasedVersion(fs);
    },
    setup: f_setupExactRelease,
  }));
  // 输入：声明默认规则不识别的发布变更文件
  const added = await f_declare(f, ['commands/release.md'], 'api');
  assert.equal(added.status, 200, `补充声明应成功，实得：${added.status} ${JSON.stringify(added.json)}`);
  const res = await f_requestPrompt(f);
  assert.equal(res.status, 200, `已发布版本提示词生成应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  const prompt = String(res.json?.prompt || '');
  assert.ok(prompt.length > 0, '应返回非空提示词');
  // 预期 1：手动归类随发布锚点口径进入提示词
  assert.ok(prompt.includes('commands/release.md'), `已发布版本提示词应含手动归类的文件，实得清单段：${prompt.slice(prompt.indexOf('本次发布文件清单'), prompt.indexOf('本次发布文件清单') + 600)}`);
  assert.ok(prompt.includes('公开接口变更（1）'), '手动归类文件所在分组计数应为 1');
  assert.ok(prompt.includes('A commands/release.md'), '提示词应带与页签一致的新增标记');
  // 预期 2：清单冻结在发布锚点，发布后提交不出现
  assert.ok(!prompt.includes('scripts/lib/inner.mjs'), '发布后 dev 新提交的内部实现不得写进提示词清单');
});
