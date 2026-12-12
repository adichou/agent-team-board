// 覆盖面：ATB 扩展技能（skills/<通用技能名>-ext/）的目录落地、内容锚点与打包排除行为
// ——扩展技能随仓库进 Git、不进 npm 包。经真实仓库文件与模拟 npm pack（bin 分区认可的真实
// 分发入口）验证，环境边界走 litenvi-node 的 lite 门面；不修改任何业务文件。
// REQ-20261211-011：ATB 自己是首个使用者（atb-req-ext / atb-refine-ext / atb-dev-ext），
// atb-test-writing.md 的 ATB 专属内容迁入扩展技能；分析阶段用例为有效断言红灯。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';
import { i_packAtbSnapshot } from '../../lib/npm-atb-snapshot.mjs';

const f_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
// 本单定义的三个扩展技能目录（位置与命名约定，ATB 仓库为首个使用者）
const f_EXT_DIRS = ['atb-req-ext', 'atb-refine-ext', 'atb-dev-ext'];
const f_REQ_EXT = 'skills/atb-req-ext/SKILL.md';
const f_EXT_TEST_WRITING = 'skills/atb-refine-ext/test-writing.md';
// 扩展文档的 ATB 专属内容锚点（条目 README 规格给定，不逐字锁全文）
const f_REQ_EXT_ANCHORS = ['npm test', 'test:coverage', 'node --test'];
const f_REFINE_EXT_ANCHORS = ['scripts/tests/', 'lite-board.mjs', 'mock-agent.mjs', '依赖登记'];

// 私有：装配测试世界并登记清理；不带断言。
function f_setup(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
}

// 私有：在内存卷搭一个打包 fixture——真实 package.json + 真实 skills/ 子目录名（stub 化，
// 只取通用技能目录：-ext 扩展目录由下方单独显式添加，不在「通用目录」集合里重复）
// + 三个 -ext 扩展目录（含 SKILL.md 与 refine-ext 的配套文档）；返回 fixture 根与真实技能目录名。
// 只做装配与读取，不带断言。
function f_buildFixture() {
  const fixture = '/mock/skill-ext-pack/pkg';
  liteFs.rmSync(fixture, { recursive: true, force: true });
  liteFs.mkdirSync(fixture, { recursive: true });
  liteFs.writeFileSync(path.join(fixture, 'package.json'), liteFs.readFileSync(path.join(f_ROOT, 'package.json'), 'utf8'));
  const realSkillDirs = liteFs.readdirSync(path.join(f_ROOT, 'skills'), { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.endsWith('-ext'))
    .map(entry => entry.name);
  for (const dir of realSkillDirs) {
    liteFs.mkdirSync(path.join(fixture, 'skills', dir), { recursive: true });
    liteFs.writeFileSync(path.join(fixture, 'skills', dir, 'SKILL.md'), `# ${dir} 通用技能 stub\n`);
  }
  for (const ext of f_EXT_DIRS) {
    liteFs.mkdirSync(path.join(fixture, 'skills', ext), { recursive: true });
    liteFs.writeFileSync(path.join(fixture, 'skills', ext, 'SKILL.md'), `# ${ext} 扩展技能 stub\n`);
  }
  liteFs.writeFileSync(path.join(fixture, f_EXT_TEST_WRITING), '# ATB 测试约定 stub\n');
  return { fixture, realSkillDirs };
}

/**
 * 场景：SC-01 模拟 npm pack 时，fixture 里的 -ext 扩展目录不进包，真实通用技能目录照常进包。
 * 输入：【文件】真实 package.json 清单 + 真实 skills/ 子目录名（stub 化）+ 三个 -ext 目录（含配套文档），
 * 全部落在内存卷 fixture；【命令】模拟 npm pack --json。
 * 预期：打包成功；fixture 内 -ext 文件确已存在（夹具自检）；每个真实通用技能目录的 SKILL.md 都在包内；
 * 包内没有任何带 -ext 段的路径（当前发布清单把 skills/ 整目录收进包，扩展目录会漏进包，为有效断言红灯）。
 * 单号：REQ-20261211-011
 */
test('SC-01 发布清单须把扩展技能目录排除在包外', function testFixtureExtDirsExcludedFromPackage(t) {
  // 输入：内存卷 fixture + 模拟 npm pack。
  f_setup(t);
  const { fixture, realSkillDirs } = f_buildFixture();
  liteFs.mkdirSync('/mock/skill-ext-pack/out', { recursive: true });
  const result = liteChildProcess.spawnSync('npm', ['pack', '--json', '--pack-destination', '/mock/skill-ext-pack/out'], { cwd: fixture, encoding: 'utf8' });

  // 预期 1（基线）：打包成功，fixture 里的扩展文件确实存在（排除断言不是对空世界做空转）。
  assert.equal(result.status, 0, `模拟 npm 应生成包快照：${result.stderr}`);
  for (const ext of f_EXT_DIRS) {
    assert.equal(liteFs.existsSync(path.join(fixture, 'skills', ext, 'SKILL.md')), true, `夹具自检：fixture 应已写入 skills/${ext}/SKILL.md`);
  }
  assert.equal(liteFs.existsSync(path.join(fixture, f_EXT_TEST_WRITING)), true, `夹具自检：fixture 应已写入 ${f_EXT_TEST_WRITING}`);
  // 预期 2（基线）：真实通用技能目录照常进包，排除规则不得误伤通用技能。
  const [report] = JSON.parse(result.stdout);
  const packaged = new Set(report.files.map(file => file.path));
  for (const dir of realSkillDirs) {
    assert.ok(packaged.has(`skills/${dir}/SKILL.md`), `通用技能 ${dir} 的 SKILL.md 应照常进包`);
  }
  // 预期 3：包内没有任何带 -ext 段的路径——扩展技能随仓库进 Git、不进 npm 包。
  const leaked = [...packaged].filter(name => name.startsWith('skills/') && name.includes('-ext'));
  assert.deepEqual(leaked, [], `发布包不应包含 -ext 扩展技能文件（当前漏进包：${leaked.join('、')}）`);
});

/**
 * 场景：SC-02 真实仓库的模拟 npm pack 产物不含 ATB 专属内容：无 atb-test-writing、无 -ext 扩展目录。
 * 输入：【文件】真实项目根（仓库与发布清单）；【命令】模拟 npm pack。
 * 预期：打包成功且包内有技能文档（基线）；包内没有任何含 atb-test-writing 的路径（该文件随本单迁出插件）；
 * 包内没有任何带 -ext 段的路径。
 * 单号：REQ-20261211-011
 */
test('SC-02 分发包不含 ATB 专属测试规范与扩展目录', function testShippedPackageHasNoAtbSpecificContent(t) {
  // 输入：真实仓库文件与发布清单，经模拟 npm 生成包快照。
  f_setup(t);
  const { result, report } = i_packAtbSnapshot();

  // 预期 1（基线）：打包成功且包内有技能文档。
  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  assert.ok(report.files.some(file => file.path.startsWith('skills/')), '分发包应包含 skills/ 下的技能文档');
  // 预期 2：atb-test-writing.md 已迁出插件——包内不再出现该文件。
  const specRemains = report.files.filter(file => file.path.includes('atb-test-writing')).map(file => file.path);
  assert.deepEqual(specRemains, [], `分发包不应再包含 atb-test-writing（当前仍在包内：${specRemains.join('、')}）`);
  // 预期 3：分发包不包含 -ext 扩展技能目录。
  const extRemains = report.files.filter(file => file.path.startsWith('skills/') && file.path.includes('-ext')).map(file => file.path);
  assert.deepEqual(extRemains, [], `分发包不应包含 -ext 扩展技能文件（当前在包内：${extRemains.join('、')}）`);
});

/**
 * 场景：SC-03 扩展技能按命名约定落地在仓库 skills/ 下，且迁入的 ATB 专属内容锚点齐全、不随包分发。
 * 输入：【文件】真实仓库 skills/ 与真实发布清单；【命令】模拟 npm pack。
 * 预期：skills/atb-req-ext/SKILL.md 与 skills/atb-refine-ext/test-writing.md 在仓库内存在（当前缺失，
 * 为有效断言红灯）；前者含验证范围、覆盖率、单跑用例命令锚点，后者含 scripts/tests 分区、夹具与依赖登记锚点；
 * 两个文档都不在分发包内（-ext 不进包）。
 * 单号：REQ-20261211-011
 */
test('SC-03 扩展技能落地仓库且 ATB 专属锚点齐全', function testExtDocsCarryAtbSpecificAnchors(t) {
  // 输入：真实仓库文件与发布清单，经模拟 npm 生成包快照。
  f_setup(t);
  const { result, report } = i_packAtbSnapshot();

  // 预期 1（基线）：打包成功。
  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  // 预期 2：需求管理扩展技能存在并覆盖 ATB 流程约定锚点（当前缺失即红灯）。
  assert.equal(liteFs.existsSync(path.join(f_ROOT, f_REQ_EXT)), true, `仓库应按扩展命名约定提供 ${f_REQ_EXT} 承接 ATB 流程约定（当前缺失）`);
  const reqExt = liteFs.readFileSync(path.join(f_ROOT, f_REQ_EXT), 'utf8');
  for (const anchor of f_REQ_EXT_ANCHORS) {
    assert.ok(reqExt.includes(anchor), `${f_REQ_EXT} 应含流程约定锚点「${anchor}」（验证范围 / 覆盖率命令 / 单跑用例命令）`);
  }
  // 预期 3：分析扩展技能的测试约定文档存在并覆盖分区、夹具与依赖登记锚点（当前缺失即红灯）。
  assert.equal(liteFs.existsSync(path.join(f_ROOT, f_EXT_TEST_WRITING)), true, `仓库应提供 ${f_EXT_TEST_WRITING} 承接 ATB 测试约定（当前缺失）`);
  const testWriting = liteFs.readFileSync(path.join(f_ROOT, f_EXT_TEST_WRITING), 'utf8');
  for (const anchor of f_REFINE_EXT_ANCHORS) {
    assert.ok(testWriting.includes(anchor), `${f_EXT_TEST_WRITING} 应含测试约定锚点「${anchor}」（scripts/tests 分区 / 夹具用法 / 依赖登记）`);
  }
  // 预期 4：两个扩展文档都不进分发包（-ext 目录随仓库进 Git、不进 npm 包）。
  const names = new Set(report.files.map(file => file.path));
  assert.equal(names.has(f_REQ_EXT), false, `扩展技能文档不应随包分发：${f_REQ_EXT}`);
  assert.equal(names.has(f_EXT_TEST_WRITING), false, `扩展技能文档不应随包分发：${f_EXT_TEST_WRITING}`);
});
