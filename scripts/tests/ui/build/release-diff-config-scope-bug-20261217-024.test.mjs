// BUG-20261217-024 红灯用例：发布清单对比按 BUG-20261217-023 确认的共享配置扩展名清单补充配置
// 分组，排除模式强制生效且优先于手动声明，无可识别技术栈时自动识别仍生效并调整提示口径。
// 黑盒用例经 lite 链驱动生产前后端，直接请求生产 HTTP 接口观察，不开页面。共享扩展名归配置、
// 排除短路手动声明与无清单项目自动识别都是本单尚未实现的新行为，登记用例当前红灯是预期
//（断言失败均为 ERR_ASSERTION，非加载或等待错误）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_BOARD_ROOT, i_boardData, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_VERSION = '2.0.2';

// EXPECT-05 的新提示文案（未识别清单文件但共享扩展名自动归类仍生效）。
const f_NEW_HINT = '未识别到项目清单文件；配置文件按共享扩展名清单自动归类，其余文件只列出你手动添加的。';

// JS 项目通用基线：根清单 + 产品文档各一枚（写入 seed，随基线提交进 main 与 dev）。
function f_seedJsBase(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'scope-demo', version: '1.0.0' }, null, 2)}\n`);
  fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
}

async function f_createVersion(f, version) {
  const res = await f.environment.http.request('POST', '/api/build/version', { version });
  assert.equal(res.status, 200, `只填版本号应能创建版本计划，实得：${res.status} ${JSON.stringify(res.json)}`);
  return res;
}

async function f_versionId(f, version) {
  const res = await f.environment.http.request('GET', '/api/build/state');
  assert.equal(res.status, 200, `版本清单接口应可用，实得：${res.status}`);
  const found = (res.json.versions || []).find((v) => v.version === version);
  assert.ok(found, `应存在版本号为 ${version} 的版本计划，实得：${JSON.stringify((res.json.versions || []).map((v) => v.version))}`);
  return found.id;
}

async function f_releaseDiff(f, id) {
  const res = await f.environment.http.request('GET', `/api/build/release-diff?id=${encodeURIComponent(id)}`);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  return res.json;
}

const f_pathsOf = (rows) => (rows || []).map((row) => `${row.status || ''} ${row.path || ''}`);
// extra 断言过滤看板自身数据目录：创建版本计划会自动创建「发布检查需求」，其条目文档随
// 系统提交进入 dev，这些路径默认未归类、如实出现在 extra 候选里；与本单无关，断言前过滤。
const f_extraOf = (data) => (data.extra || []).map((x) => x.path).filter((p) => !p.startsWith('agent-team-board/'));
const f_allGroupPaths = (data) => [
  ...f_pathsOf(data.groups.config),
  ...f_pathsOf(data.groups.api),
  ...f_pathsOf(data.groups.docs),
];

/** 场景：JS 项目里 dev 分支新增共享清单新扩展名的配置文件，核验清单对比把它们归入配置变更
 * 分组而非添加文件候选，Markdown 分组不变（EXPECT-03 + 分组不变项）。
 * 输入：【数据】JS 项目基线（package.json + README.md）；dev 相对 main：新增 settings.ini、db.cfg、
 * app.conf、Info.plist、app.properties、.editorconfig 六个文件并修改 README.md；【操作】创建版本
 * 计划后请求清单对比（不预先手动声明）。
 * 预期：六条新扩展名路径出现在配置变更分组（新增状态），不出现在 extra 候选。
 * 预期 2：README.md 仍进产品文档分组（docs 规则在前自然保留）。
 * 单号：BUG-20261217-024
 */
test('SC-03 清单对比共享扩展名归配置分组且 Markdown 分组不变', async function testReleaseDiffSharedConfigExtensions(t) {
  const f = await i_openBoard(t, i_boardData({
    seed: f_seedJsBase,
    async setup(env) {
      const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
      w('config/settings.ini', '[server]\nport = 8080\nhost = 127.0.0.1\n');
      w('conf/db.cfg', '[database]\nurl = postgres://localhost/app\npool = 4\n');
      w('conf/app.conf', 'log_level=info\ncache_size=128\n');
      w('resources/Info.plist', '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict><key>AppName</key><string>demo</string></dict></plist>\n');
      w('config/app.properties', 'spring.datasource.url=jdbc:pg://localhost/app\nretry.count=3\n');
      w('.editorconfig', 'root = true\n\n[*]\nindent_style = space\n');
      w('README.md', '# demo\n\n新版说明\n');
      assert.equal(env.git.i_run(['add', '--', 'config', 'conf', 'resources', '.editorconfig', 'README.md']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 BUG-20261217-024']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  const data = await f_releaseDiff(f, id);
  // 预期 1（EXPECT-03）：六条新扩展名路径进配置变更分组、不留在 extra。
  // 排序口径：实现按 path.localeCompare 排序（release-inspect 分组落账处），'/' < 'i'，
  // conf/* 恒在 config/* 之前；任何排序方式（默认排序、localeCompare、Intl.Collator）都
  // 不会产生 config/* 在前的结果，断言按实际可达顺序书写（2026-12-18 交回分析修订）。
  const expected = ['A .editorconfig', 'A conf/app.conf', 'A conf/db.cfg', 'A config/app.properties', 'A config/settings.ini', 'A resources/Info.plist'];
  assert.deepEqual(f_pathsOf(data.groups.config), expected, `共享扩展名文件应按排序进配置变更分组，实得：${JSON.stringify(data.groups.config)}`);
  const extraPaths = f_extraOf(data);
  for (const p of ['config/settings.ini', 'conf/db.cfg', 'conf/app.conf', 'resources/Info.plist', 'config/app.properties', '.editorconfig']) {
    assert.ok(!extraPaths.includes(p), `${p} 不得留在添加文件候选，实得：${JSON.stringify(extraPaths)}`);
  }
  // 预期 2（分组不变项）：Markdown 仍进产品文档分组。
  assert.deepEqual(f_pathsOf(data.groups.docs), ['M README.md'], `README 应留在产品文档分组，实得：${JSON.stringify(data.groups.docs)}`);
});

/** 场景：没有 package.json / Package.swift 的项目里，共享扩展名配置文件仍自动归配置分组，
 * 提示文案不再声称「三类只列出你手动添加的文件」（EXPECT-05）。
 * 输入：【数据】项目只有 README.md，无任何清单文件；dev 相对 main：新增 settings.ini；【操作】
 * 创建版本计划后请求清单对比。
 * 预期：settings.ini 出现在配置变更分组，不出现在 extra 候选。
 * 预期 2：stack 提示为新文案（未识别清单文件但共享扩展名自动归类仍生效）。
 * 单号：BUG-20261217-024
 */
test('SC-04 无清单文件项目自动识别共享扩展名配置', async function testNoStackStillClassifiesSharedConfig(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
    },
    async setup(env) {
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/config/settings.ini`, '[server]\nport = 8080\nhost = 127.0.0.1\n');
      assert.equal(env.git.i_run(['add', '--', 'config']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 BUG-20261217-024']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  const data = await f_releaseDiff(f, id);
  // 预期 1（EXPECT-05）：settings.ini 自动进配置变更分组、不留在 extra。
  assert.deepEqual(f_pathsOf(data.groups.config), ['A config/settings.ini'], `无清单项目共享扩展名配置应进配置变更分组，实得：${JSON.stringify(data.groups.config)}`);
  assert.ok(!f_extraOf(data).includes('config/settings.ini'), `settings.ini 不得留在添加文件候选，实得：${JSON.stringify(f_extraOf(data))}`);
  // 预期 2（EXPECT-05）：提示文案改为新口径。
  assert.equal(data.stack?.hint, f_NEW_HINT, `未识别清单文件时应返回新提示文案，实得：${JSON.stringify(data.stack)}`);
});

/** 场景：排除模式命中的文件即使在手动条目里也不进入清单对比任何分组或候选（EXPECT-04）。
 * 输入：【数据】JS 项目基线；catalog 预置三条排除路径为配置文件手动条目（REQ-20261221-004 起
 * 手动补充迁移至项目目录存储）；dev 相对 main：新增 deploy.env、certs/server.pem、
 * secret-credentials.json；【操作】创建版本计划后请求清单对比。
 * 预期：三条路径虽在手动条目里，仍不在任何分组（配置分组为空），也不在 extra 候选
 *（排除在匹配前短路，优先于手动条目）。
 * 单号：BUG-20261217-024（2026-12-25 分析修订：声明接口随 REQ-20261221-004 下线，手动条目改经
 * 项目目录 catalog 预置）
 */
test('SC-05 排除文件优先于手动条目不列入对比', async function testExcludedPathsOverrideManualDeclare(t) {
  const excluded = ['deploy.env', 'certs/server.pem', 'secret-credentials.json'];
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      f_seedJsBase(fs);
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/project-dirs`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/project-dirs/catalog.json`, JSON.stringify({
        version: 1, updatedAt: '2026-12-25T00:00:00.000Z', migratedAt: '2026-12-25T00:00:00.000Z',
        manual: {
          allCode: [], tests: [], build: [], ui: [], skills: [],
          config: excluded.map((p) => ({ path: p, type: 'file' })),
          docs: [], api: [],
        },
      }));
    },
    async setup(env) {
      const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
      w('deploy.env', 'API_KEY=replace-me\n');
      w('certs/server.pem', '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n');
      w('secret-credentials.json', '{\n  "clientSecret": "replace-me"\n}\n');
      assert.equal(env.git.i_run(['add', '--', 'deploy.env', 'certs', 'secret-credentials.json']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 BUG-20261217-024']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  const data = await f_releaseDiff(f, id);
  // 预期 1（EXPECT-04）：排除路径在手动条目里也不进任何分组、不留在 extra。
  assert.ok(!f_allGroupPaths(data).some((line) => excluded.some((p) => line.endsWith(` ${p}`))), `排除文件在手动条目里也不得进任何分组，实得：${JSON.stringify(data.groups)}`);
  assert.deepEqual(f_pathsOf(data.groups.config).filter((line) => excluded.some((p) => line.endsWith(` ${p}`))), [], `排除文件不得出现在配置分组，实得：${JSON.stringify(data.groups.config)}`);
  for (const p of excluded) assert.ok(!f_extraOf(data).includes(p), `排除文件 ${p} 不得出现在添加文件候选，实得：${JSON.stringify(f_extraOf(data))}`);
});
