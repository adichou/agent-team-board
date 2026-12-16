// BUG-20261216-018 清单对比白名单漏列（服务端契约）：黑盒用例经 lite 链驱动生产前后端，
// 直接请求生产 HTTP 接口观察，不开页面。覆盖：.codex-plugin/plugin.json 列入配置变更、
// plugin/skills/ 技能文档列入产品文档变更（根目录 skills/ 仍在）、根目录 API-bin*.md
// 接口文档列入公开接口变更（公开接口白名单既有行为，随本单固定）。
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

// 取三类分组的「状态 路径」行列表（组内已按路径排序，这里再排序一次保证断言稳定）。
function f_pathsOf(groups, kind) {
  return (groups[kind] || []).map((row) => `${row.status || ''} ${row.path || ''}`).sort();
}

/** 场景：.codex-plugin/plugin.json 的改动列入配置变更分组（BUG-20261216-018）。
 * 输入：【数据】dev 相对 main 同时修改 .codex-plugin/plugin.json 与 .zcode-plugin/plugin.json；
 * 【操作】创建版本计划后请求清单对比接口。
 * 预期 1：配置变更 = .codex-plugin/plugin.json（M）与 .zcode-plugin/plugin.json（M）两行。
 * 预期 2：这两份插件清单不出现在产品文档或公开接口分组。
 * 单号：BUG-20261216-018
 */
test('SC-01 配置变更列入 .codex-plugin 插件清单', async function testReleaseDiffListsCodexPluginConfig(t) {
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
  const res = await f_releaseDiff(f, id);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  const groups = res.json?.groups || {};
  // 预期 1：配置变更同时列出 .codex-plugin 与 .zcode-plugin 的清单改动
  assert.deepEqual(f_pathsOf(groups, 'config'), ['M .codex-plugin/plugin.json', 'M .zcode-plugin/plugin.json'], `配置变更应含两份插件清单，实得：${JSON.stringify(groups.config)}`);
  // 预期 2：插件清单不得串到产品文档 / 公开接口分组
  const docsText = JSON.stringify(groups.docs || []);
  const apiText = JSON.stringify(groups.api || []);
  assert.ok(!docsText.includes('plugin.json'), '插件清单不得列入产品文档变更，实得：' + docsText);
  assert.ok(!apiText.includes('plugin.json'), '插件清单不得列入公开接口变更，实得：' + apiText);
});

/** 场景：plugin/skills/ 与根目录 skills/ 的技能文档改动都列入产品文档变更分组（BUG-20261216-018）。
 * 输入：【数据】dev 相对 main 修改 plugin/skills/atb-req/SKILL.md 与 skills/atb-req/SKILL.md，
 * 并新增 plugin/skills/atb-dev/SKILL.md；【操作】创建版本计划后请求清单对比接口。
 * 预期 1：产品文档变更 = 新增 plugin/skills/atb-dev/SKILL.md（A）、修改 plugin/skills/atb-req/SKILL.md（M）
 * 与修改 skills/atb-req/SKILL.md（M）三行。
 * 预期 2：这三份技能文档不出现在配置或公开接口分组。
 * 单号：BUG-20261216-018
 */
test('SC-02 产品文档变更列入 plugin/skills 与根 skills 技能文档', async function testReleaseDiffListsPluginSkillsDocs(t) {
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
  const res = await f_releaseDiff(f, id);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  const groups = res.json?.groups || {};
  // 预期 1：产品文档变更同时列出 plugin/skills 与根 skills 的改动（含新增）
  assert.deepEqual(f_pathsOf(groups, 'docs'), [
    'A plugin/skills/atb-dev/SKILL.md',
    'M plugin/skills/atb-req/SKILL.md',
    'M skills/atb-req/SKILL.md',
  ], `产品文档变更应含 plugin/skills 与 skills 的技能文档，实得：${JSON.stringify(groups.docs)}`);
  // 预期 2：技能文档不得串到配置 / 公开接口分组
  const configText = JSON.stringify(groups.config || []);
  const apiText = JSON.stringify(groups.api || []);
  assert.ok(!configText.includes('SKILL.md'), '技能文档不得列入配置变更，实得：' + configText);
  assert.ok(!apiText.includes('SKILL.md'), '技能文档不得列入公开接口变更，实得：' + apiText);
});

/** 场景：根目录 API-bin 接口文档改动列入公开接口变更分组（BUG-20261216-018 固定既有白名单行为）。
 * 输入：【数据】dev 相对 main 修改 API-bin.md 与 API-bin_en.md；【操作】创建版本计划后请求清单对比接口。
 * 预期 1：公开接口变更 = API-bin.md（M）与 API-bin_en.md（M）两行。
 * 预期 2：接口文档不出现在产品文档或配置分组（接口文档归公开接口组，不重复列）。
 * 单号：BUG-20261216-018
 */
test('SC-03 公开接口变更列入根目录 API-bin 文档', async function testReleaseDiffListsApiBinDocsInApiGroup(t) {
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
  const res = await f_releaseDiff(f, id);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  const groups = res.json?.groups || {};
  // 预期 1：公开接口变更列出两份接口文档
  assert.deepEqual(f_pathsOf(groups, 'api'), ['M API-bin.md', 'M API-bin_en.md'], `公开接口变更应含两份接口文档，实得：${JSON.stringify(groups.api)}`);
  // 预期 2：接口文档归公开接口组，不得重复列入产品文档 / 配置分组
  const docsText = JSON.stringify(groups.docs || []);
  const configText = JSON.stringify(groups.config || []);
  assert.ok(!docsText.includes('API-bin'), '接口文档不得重复列入产品文档变更，实得：' + docsText);
  assert.ok(!configText.includes('API-bin'), '接口文档不得列入配置变更，实得：' + configText);
});
