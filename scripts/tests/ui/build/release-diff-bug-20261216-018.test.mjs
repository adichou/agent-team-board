// BUG-20261216-018 清单对比漏项（服务端契约）：黑盒用例经 lite 链驱动生产前后端，直接请求生产
// HTTP 接口观察，不开页面。原单三例断言「写死白名单把 .codex-plugin/plugin.json、plugin/skills
// 与根 skills 技能文档、根目录 API-bin*.md 列入对应分组」；REQ-20261216-018 SPEC-09 删除写死
// 路径表后这些路径不再默认归类，BUG-20261217-004 按新口径修订：三例改为「补充前不进任何分组、
// 留在 extra 候选；经补充接口（POST /api/build/release-diff/declare）手动补充后列入对应分组」，
// 对应 REQ-20261216-018 验收标准「ATB 自身需要的路径在页面上手动添加后与原来一致，包含
// BUG-20261216-018 列出的漏项」。BUG-20261217-024 合回后配置文件改按共享扩展名清单判定
//（任意目录的 .json 等自动归配置分组，2026-12-18 人工答复确认），BUG-20261218-006 据此把
// SC-01 的补充前预期再修订为「插件清单已自动列在配置变更分组、不留在 extra」；SC-02（SKILL.md）
// 与 SC-03（API-bin*.md）不在共享配置清单，断言不变。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_boardData, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_VERSION = '2.0.2';

// 双分支共有基线：插件清单、根目录与 plugin/skills 技能文档、根目录 API 接口文档各一枚
//（写入 seed，随基线提交进 main 与 dev）。
function f_seedBaseFiles(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'release-demo', version: '1.0.0' }, null, 2)}\n`);
  fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
  fs.mkdirSync(`${i_PROJECT_ROOT}/.codex-plugin`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/.codex-plugin/plugin.json`, `${JSON.stringify({ name: 'release-demo' }, null, 2)}\n`);
  fs.mkdirSync(`${i_PROJECT_ROOT}/.zcode-plugin`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/.zcode-plugin/plugin.json`, `${JSON.stringify({ name: 'release-demo' }, null, 2)}\n`);
  fs.mkdirSync(`${i_PROJECT_ROOT}/plugin/skills/atb-req`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/plugin/skills/atb-req/SKILL.md`, '# atb-req\n\n基线技能说明\n');
  fs.mkdirSync(`${i_PROJECT_ROOT}/skills/atb-req`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/skills/atb-req/SKILL.md`, '# atb-req 运行时\n\n基线技能说明\n');
  fs.writeFileSync(`${i_PROJECT_ROOT}/API-bin.md`, '# API\n\n基线接口说明\n');
  fs.writeFileSync(`${i_PROJECT_ROOT}/API-bin_en.md`, '# API\n\nBase API notes\n');
}

// 创建版本计划：只传版本号（新契约）。
async function f_createVersion(f, version) {
  return f.environment.http.request('POST', '/api/build/version', { version });
}

// 读取版本清单，取指定版本号的计划编号。
async function f_versionId(f, version) {
  const res = await f.environment.http.request('GET', '/api/build/state');
  assert.equal(res.status, 200, `版本清单接口应可用，实得：${res.status}`);
  const found = (res.json.versions || []).find((v) => v.version === version);
  assert.ok(found, `应存在版本号为 ${version} 的版本计划`);
  return found.id;
}

// 读取清单对比（GET /api/build/release-diff）。
async function f_releaseDiff(f, id) {
  return f.environment.http.request('GET', `/api/build/release-diff?id=${encodeURIComponent(id)}`);
}

// 手动补充声明（REQ-20261216-018 SPEC-05）：把路径归入 config / api / docs 指定分类。
async function f_declare(f, paths, category) {
  return f.environment.http.request('POST', '/api/build/release-diff/declare', { paths, category });
}

// 取三类分组的「状态 路径」行列表（组内已按路径排序，这里再排序一次保证断言稳定）。
function f_pathsOf(groups, kind) {
  return (groups[kind] || []).map((row) => `${row.status || ''} ${row.path || ''}`).sort();
}

// extra 候选路径（过滤看板自身数据目录）：创建版本计划会自动创建「发布检查需求」，其条目文档随
// 系统提交进入 dev（REQ-20260927-001），这些路径默认未归类、如实出现在 extra 候选里；与本单
// 断言无关，断言前过滤（生产界面上它们就是普通候选，不影响三类分组）。
const f_extraPaths = (json) => (json?.extra || []).map((x) => x.path)
  .filter((p) => !p.startsWith('agent-team-board/')).sort();

/** 场景：.codex-plugin / .zcode-plugin 插件清单改动按共享配置扩展名清单自动列入配置变更分组
 *（BUG-20261217-024 已确认口径：配置文件按扩展名判定、任意目录都算），手动补充为「配置变更」后
 * 仍列在配置变更分组且归类一致（BUG-20261216-018 漏项按现行口径）。
 * 输入：【数据】dev 相对 main 同时修改 .codex-plugin/plugin.json 与 .zcode-plugin/plugin.json；
 * 【操作】创建版本计划后先读一次清单对比，再经补充接口把两份清单归入 config，然后重读一次。
 * 预期 1：补充前插件清单已自动进配置变更分组（配置 = .codex-plugin/plugin.json（M）与
 * .zcode-plugin/plugin.json（M）两行），不进产品文档 / 公开接口分组，也不留在 extra 候选里。
 * 预期 2：补充后配置变更仍为这两行（手动声明优先生效、归类一致），补充清单（manual）记录两份
 * 清单（category=config、仓库中存在），且这两份清单不出现在产品文档或公开接口分组。
 * 单号：BUG-20261216-018（2026-12-17 经 BUG-20261217-004 按 REQ-20261216-018 SPEC-09 修订断言
 * 口径；2026-12-18 经 BUG-20261218-006 按 BUG-20261217-024 已确认口径再修订：.json 清单进配置
 * 分组属预期）
 */
test('SC-01 插件清单改动经手动补充列入配置变更', async function testReleaseDiffListsCodexPluginConfig(t) {
  const f = await i_openBoard(t, i_boardData({
    seed: f_seedBaseFiles,
    async setup(env) {
      const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
      // 输入：dev 相对 main 修改两个宿主的插件清单
      w('.codex-plugin/plugin.json', `${JSON.stringify({ name: 'release-demo', version: '2.0.2' }, null, 2)}\n`);
      w('.zcode-plugin/plugin.json', `${JSON.stringify({ name: 'release-demo', version: '2.0.2' }, null, 2)}\n`);
      assert.equal(env.git.i_run(['add', '--', '.codex-plugin/plugin.json', '.zcode-plugin/plugin.json']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'chore: 更新宿主插件清单 BUG-20261216-018']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const id = await f_versionId(f, f_VERSION);
  // 预期 1：补充前插件清单已按共享扩展名清单（.json、任意目录）自动列入配置变更分组
  //（BUG-20261217-024 已确认口径），不再留在 extra 候选里
  const before = await f_releaseDiff(f, id);
  assert.equal(before.status, 200, `清单对比接口应可用，实得：${before.status} ${JSON.stringify(before.json)}`);
  const beforeGroups = before.json?.groups || {};
  assert.deepEqual(f_pathsOf(beforeGroups, 'config'), ['M .codex-plugin/plugin.json', 'M .zcode-plugin/plugin.json'],
    `补充前两份插件清单应已自动列入配置变更分组（BUG-20261217-024 口径），实得：${JSON.stringify(beforeGroups.config)}`);
  assert.deepEqual(f_extraPaths(before.json), [],
    `补充前两份插件清单已自动归类，extra 候选不应再列出（过滤看板自身数据后），实得：${JSON.stringify(before.json?.extra)}`);
  const beforeDocsText = JSON.stringify(beforeGroups.docs || []);
  const beforeApiText = JSON.stringify(beforeGroups.api || []);
  assert.ok(!beforeDocsText.includes('plugin.json'), '插件清单不得列入产品文档变更，实得：' + beforeDocsText);
  assert.ok(!beforeApiText.includes('plugin.json'), '插件清单不得列入公开接口变更，实得：' + beforeApiText);
  // 输入：手动补充两份插件清单为「配置变更」
  const declared = await f_declare(f, ['.codex-plugin/plugin.json', '.zcode-plugin/plugin.json'], 'config');
  assert.equal(declared.status, 200, `补充接口应可用，实得：${declared.status} ${JSON.stringify(declared.json)}`);
  const res = await f_releaseDiff(f, id);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  const groups = res.json?.groups || {};
  // 预期 2：补充后配置变更仍同时列出 .codex-plugin 与 .zcode-plugin 的清单改动（手动声明优先生效、归类一致）
  assert.deepEqual(f_pathsOf(groups, 'config'), ['M .codex-plugin/plugin.json', 'M .zcode-plugin/plugin.json'], `配置变更应含两份插件清单，实得：${JSON.stringify(groups.config)}`);
  assert.deepEqual(res.json?.manual || [], [
    { path: '.codex-plugin/plugin.json', category: 'config', exists: true },
    { path: '.zcode-plugin/plugin.json', category: 'config', exists: true },
  ], `手动补充清单应记录两份插件清单（分类 config、仓库中存在），实得：${JSON.stringify(res.json?.manual)}`);
  // 插件清单不得串到产品文档 / 公开接口分组
  const docsText = JSON.stringify(groups.docs || []);
  const apiText = JSON.stringify(groups.api || []);
  assert.ok(!docsText.includes('plugin.json'), '插件清单不得列入产品文档变更，实得：' + docsText);
  assert.ok(!apiText.includes('plugin.json'), '插件清单不得列入公开接口变更，实得：' + apiText);
});

/** 场景：plugin/skills/ 与根目录 skills/ 的技能文档改动不再默认归类（REQ-20261216-018 SPEC-09），
 * 手动补充为「产品文档变更」后列入产品文档变更分组（BUG-20261216-018 漏项按新口径）。
 * 输入：【数据】dev 相对 main 修改 plugin/skills/atb-req/SKILL.md 与 skills/atb-req/SKILL.md，
 * 并新增 plugin/skills/atb-dev/SKILL.md；【操作】创建版本计划后先读一次清单对比，再经补充接口
 * 把三份技能文档归入 docs，然后重读一次。
 * 预期 1：补充前技能文档不进任何分组，三份都留在 extra 候选里。
 * 预期 2：补充后产品文档变更 = 新增 plugin/skills/atb-dev/SKILL.md（A）、修改
 * plugin/skills/atb-req/SKILL.md（M）与修改 skills/atb-req/SKILL.md（M）三行，且这三份技能文档
 * 不出现在配置或公开接口分组。
 * 单号：BUG-20261216-018（2026-12-17 经 BUG-20261217-004 按 REQ-20261216-018 SPEC-09 修订断言口径）
 */
test('SC-02 技能文档改动经手动补充列入产品文档变更', async function testReleaseDiffListsPluginSkillsDocs(t) {
  const f = await i_openBoard(t, i_boardData({
    seed: f_seedBaseFiles,
    async setup(env) {
      const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
      // 输入：dev 相对 main 修改两份技能文档、新增一份随插件分发的技能文档
      w('plugin/skills/atb-req/SKILL.md', '# atb-req\n\n新版技能说明\n');
      w('skills/atb-req/SKILL.md', '# atb-req 运行时\n\n新版技能说明\n');
      w('plugin/skills/atb-dev/SKILL.md', '# atb-dev\n\n新增技能说明\n');
      assert.equal(env.git.i_run(['add', '--', 'plugin/skills', 'skills']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'docs: 更新技能文档 BUG-20261216-018']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const id = await f_versionId(f, f_VERSION);
  // 预期 1：补充前不默认归类，三份技能文档都留在 extra 候选里
  const before = await f_releaseDiff(f, id);
  assert.equal(before.status, 200, `清单对比接口应可用，实得：${before.status} ${JSON.stringify(before.json)}`);
  assert.ok(!JSON.stringify(before.json?.groups || {}).includes('SKILL.md'),
    `技能文档不得再默认归类（REQ-20261216-018 SPEC-09），实得：${JSON.stringify(before.json?.groups)}`);
  assert.deepEqual(f_extraPaths(before.json), [
    'plugin/skills/atb-dev/SKILL.md',
    'plugin/skills/atb-req/SKILL.md',
    'skills/atb-req/SKILL.md',
  ], `补充前三份技能文档应留在 extra 候选，实得：${JSON.stringify(before.json?.extra)}`);
  // 输入：手动补充三份技能文档为「产品文档变更」
  const declared = await f_declare(f, [
    'plugin/skills/atb-dev/SKILL.md',
    'plugin/skills/atb-req/SKILL.md',
    'skills/atb-req/SKILL.md',
  ], 'docs');
  assert.equal(declared.status, 200, `补充接口应可用，实得：${declared.status} ${JSON.stringify(declared.json)}`);
  const res = await f_releaseDiff(f, id);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  const groups = res.json?.groups || {};
  // 预期 2：补充后产品文档变更同时列出 plugin/skills 与根 skills 的改动（含新增）
  assert.deepEqual(f_pathsOf(groups, 'docs'), [
    'A plugin/skills/atb-dev/SKILL.md',
    'M plugin/skills/atb-req/SKILL.md',
    'M skills/atb-req/SKILL.md',
  ], `产品文档变更应含 plugin/skills 与 skills 的技能文档，实得：${JSON.stringify(groups.docs)}`);
  // 技能文档不得串到配置 / 公开接口分组
  const configText = JSON.stringify(groups.config || []);
  const apiText = JSON.stringify(groups.api || []);
  assert.ok(!configText.includes('SKILL.md'), '技能文档不得列入配置变更，实得：' + configText);
  assert.ok(!apiText.includes('SKILL.md'), '技能文档不得列入公开接口变更，实得：' + apiText);
});

/** 场景：根目录 API-bin 接口文档改动不再默认归类（REQ-20261216-018 SPEC-09），手动补充为
 * 「公开接口变更」后列入公开接口变更分组（BUG-20261216-018 漏项按新口径）。
 * 输入：【数据】dev 相对 main 修改 API-bin.md 与 API-bin_en.md；【操作】创建版本计划后先读一次
 * 清单对比，再经补充接口把两份接口文档归入 api，然后重读一次。
 * 预期 1：补充前接口文档不进任何分组，两份都留在 extra 候选里。
 * 预期 2：补充后公开接口变更 = API-bin.md（M）与 API-bin_en.md（M）两行，且接口文档不出现在
 * 产品文档或配置分组。
 * 单号：BUG-20261216-018（2026-12-17 经 BUG-20261217-004 按 REQ-20261216-018 SPEC-09 修订断言口径）
 */
test('SC-03 接口文档改动经手动补充列入公开接口变更', async function testReleaseDiffListsApiBinDocsInApiGroup(t) {
  const f = await i_openBoard(t, i_boardData({
    seed: f_seedBaseFiles,
    async setup(env) {
      const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
      // 输入：dev 相对 main 修改两份根目录接口文档
      w('API-bin.md', '# API\n\n新版接口说明\n');
      w('API-bin_en.md', '# API\n\nUpdated API notes\n');
      assert.equal(env.git.i_run(['add', '--', 'API-bin.md', 'API-bin_en.md']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'docs: 更新接口文档 BUG-20261216-018']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const id = await f_versionId(f, f_VERSION);
  // 预期 1：补充前不默认归类，两份接口文档都留在 extra 候选里
  const before = await f_releaseDiff(f, id);
  assert.equal(before.status, 200, `清单对比接口应可用，实得：${before.status} ${JSON.stringify(before.json)}`);
  assert.ok(!JSON.stringify(before.json?.groups || {}).includes('API-bin'),
    `接口文档不得再默认归类（REQ-20261216-018 SPEC-09），实得：${JSON.stringify(before.json?.groups)}`);
  assert.deepEqual(f_extraPaths(before.json), ['API-bin.md', 'API-bin_en.md'],
    `补充前两份接口文档应留在 extra 候选，实得：${JSON.stringify(before.json?.extra)}`);
  // 输入：手动补充两份接口文档为「公开接口变更」
  const declared = await f_declare(f, ['API-bin.md', 'API-bin_en.md'], 'api');
  assert.equal(declared.status, 200, `补充接口应可用，实得：${declared.status} ${JSON.stringify(declared.json)}`);
  const res = await f_releaseDiff(f, id);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  const groups = res.json?.groups || {};
  // 预期 2：补充后公开接口变更列出两份接口文档
  assert.deepEqual(f_pathsOf(groups, 'api'), ['M API-bin.md', 'M API-bin_en.md'], `公开接口变更应含两份接口文档，实得：${JSON.stringify(groups.api)}`);
  // 接口文档归公开接口组，不得重复列入产品文档 / 配置分组
  const docsText = JSON.stringify(groups.docs || []);
  const configText = JSON.stringify(groups.config || []);
  assert.ok(!docsText.includes('API-bin'), '接口文档不得重复列入产品文档变更，实得：' + docsText);
  assert.ok(!configText.includes('API-bin'), '接口文档不得列入配置变更，实得：' + configText);
});
