// 覆盖面：ATB 专属测试规范的存放位置（REQ-20261211-011 起迁至扩展技能目录）、读取入口与相对链接。
// 经模拟 npm 生成的真实分发产物和真实仓库文件验证，环境边界走 litenvi-node 的 lite 门面；
// 不修改任何业务文件。REQ-20261211-011 修订：atb-test-writing.md 迁出插件，ATB 专属内容落到
// skills/atb-req-ext、skills/atb-refine-ext、skills/atb-dev-ext（-ext 目录不进 npm 包）。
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
// REQ-20261211-011：测试规范真源迁至扩展技能目录（-ext 目录不进包，仓库内读取）
const f_SPEC = 'skills/atb-refine-ext/test-writing.md';
const f_DEV_EXT_ENTRY = 'skills/atb-dev-ext/SKILL.md';
// ATB 专属内容锚点（条目规格给定，不逐字锁全文）：夹具用法与 scripts/tests 分区
const f_SPEC_ANCHORS = ['scripts/tests/', 'lite-board.mjs', 'mock-agent.mjs'];
const f_OLD_PATHS = ['.codex/skills/atb-test-writing/SKILL.md', '.trae/skills/atb-test-writing/SKILL.md'];

// 私有：取文档里的站内相对链接（去掉锚点，排除外网地址），供用例逐个判断是否有效。
function f_relativeLinks(text) {
  return [...text.matchAll(/\]\(([^)\s]+)\)/g)]
    .map(match => match[1].replace(/#[^/]*$/, '').replace(/^\.\//, ''))
    .filter(target => target !== '' && !/^[a-z][a-z0-9+.-]*:/i.test(target));
}

// 私有：装配测试世界并登记清理；不带断言。
function f_setup(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
}

/**
 * 场景：SC-01 ATB 测试规范真源唯一且位于扩展技能目录，分发包内不再有这份本体专属文档。
 * 输入：【文件】真实仓库 skills/ 与真实发布清单；【命令】模拟 npm pack。
 * 预期：仓库内 skills/atb-refine-ext/test-writing.md 存在且是唯一带 ATB 夹具锚点的 .md；
 * 包内不含任何含 atb-test-writing 的路径（该文件已迁出插件），也不含扩展技能目录内的文件。
 * 单号：REQ-20261130-003；REQ-20261211-011 修订
 */
test('SC-01 ATB 测试规范真源唯一且位于扩展技能目录', function testSpecShippedOnceInMainSkill(t) {
  // 输入：生产仓库文件及清单。
  f_setup(t);
  const { result, report } = i_packAtbSnapshot();

  // 预期 1：打包成功；真源在仓库扩展技能目录内，且是 skills/ 下唯一带 ATB 夹具锚点的文档。
  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  const specPath = path.join(f_ROOT, f_SPEC);
  assert.equal(liteFs.existsSync(specPath), true, `仓库应有测试规范真源 ${f_SPEC}（REQ-20261211-011 迁移目标，当前缺失）`);
  assert.ok(f_SPEC_ANCHORS.every(anchor => liteFs.readFileSync(specPath, 'utf8').includes(anchor)), `${f_SPEC} 应保留 ATB 测试约定锚点（scripts/tests 分区与夹具用法）`);
  const inSkills = liteFs.readdirSync(path.join(f_ROOT, 'skills'), { recursive: true })
    .map(name => `skills/${String(name).split(path.sep).join('/')}`)
    .filter(name => name.endsWith('.md') && liteFs.readFileSync(path.join(f_ROOT, name), 'utf8').includes('lite-board.mjs'));
  assert.deepEqual(inSkills, [f_SPEC], `skills 下带 ATB 夹具锚点的文件应只有真源：${inSkills.join('、')}`);

  // 预期 2：包内不再有 atb-test-writing（迁出插件），也不进扩展技能目录内容（-ext 不进包）。
  const names = report.files.map(file => file.path);
  const specRemains = names.filter(name => name.includes('atb-test-writing'));
  assert.deepEqual(specRemains, [], `分发包不应再包含 atb-test-writing（当前仍在包内：${specRemains.join('、')}）`);
  assert.equal(names.includes(f_SPEC), false, `扩展技能文档不应随包分发：${f_SPEC}`);
});

/**
 * 场景：SC-02 开发薄入口技能（skills/atb-dev-ext/SKILL.md）提供指向测试规范的按需读取入口。
 * 输入：【文件】真实仓库的扩展技能目录（只读）。
 * 预期：skills/atb-dev-ext/SKILL.md 里有相对链接指向 skills/atb-refine-ext/test-writing.md，
 * 链接目标在仓库内存在，沿链接读得到带夹具锚点的规范正文。
 * 单号：REQ-20261130-003；REQ-20261211-011 修订
 */
test('SC-02 开发薄入口技能有指向测试规范的可用入口', function testMainSkillLinksToSpec(t) {
  // 输入：生产仓库文件与清单（扩展文档只在仓库，不进包）。
  f_setup(t);
  const { result, report } = i_packAtbSnapshot();

  // 预期 1：打包成功；薄入口文档在仓库存在（REQ-20261211-011 迁移目标，当前缺失即红灯）。
  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  assert.equal(liteFs.existsSync(path.join(f_ROOT, f_DEV_EXT_ENTRY)), true, `仓库应有开发薄入口 ${f_DEV_EXT_ENTRY}`);
  // 预期 2：薄入口里的站内链接至少有一条落到测试规范真源。
  const entry = liteFs.readFileSync(path.join(f_ROOT, f_DEV_EXT_ENTRY), 'utf8');
  const targets = f_relativeLinks(entry).map(target => path.posix.normalize(path.posix.join('skills/atb-dev-ext', target)));
  assert.ok(targets.includes(f_SPEC), `${f_DEV_EXT_ENTRY} 应有链接指向 ${f_SPEC}，现有链接：${targets.join('、')}`);
  // 预期 3：薄入口只做指引，不复制夹具等具体测试约定内容。
  assert.doesNotMatch(entry, /lite-board\.mjs/, `薄入口不应复制夹具用法细节（那是 ${f_SPEC} 的内容）`);
  // 预期 4：沿链接读得到规范正文。
  assert.ok(liteFs.readFileSync(path.join(f_ROOT, f_SPEC), 'utf8').includes('lite-board.mjs'), `沿薄入口应读到带夹具锚点的测试规范正文：${f_SPEC}`);
  // 预期 5：扩展技能文档不进包（薄入口只在仓库内被通用技能按路径读取）。
  const names = report.files.map(file => file.path);
  assert.equal(names.includes(f_DEV_EXT_ENTRY), false, `扩展技能文档不应随包分发：${f_DEV_EXT_ENTRY}`);
  assert.equal(names.includes(f_SPEC), false, `扩展技能文档不应随包分发：${f_SPEC}`);
});

/**
 * 场景：SC-03 通用分析指引不再指向 ATB 专属测试规范。
 * 输入：【文件】真实仓库的 skills/atb-refine/tech/node.md（只读）。
 * 预期：node.md 的站内链接目标里没有任何含 atb-test-writing 的路径（该文件已迁出插件，
 * 通用文档不应再引用 ATB 专属文件）。
 * 单号：REQ-20261130-003；REQ-20261211-011 修订
 */
test('SC-03 通用分析指引不再指向 ATB 专属测试规范', function testNodeReferenceLinksToSpec(t) {
  // 输入：经模拟 npm 生成的包内通用分析指引（node.md 照常随包分发）。
  f_setup(t);
  const { result, read, report } = i_packAtbSnapshot();
  const names = new Set(report.files.map(file => file.path));
  const source = 'skills/atb-refine/tech/node.md';

  // 预期 1（基线）：node.md 在包内存在且含有站内链接（否则无法判断引用关系）。
  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  assert.ok(names.has(source), `分发包应包含通用分析指引 ${source}`);
  const links = f_relativeLinks(read(source));
  assert.ok(links.length > 0, `${source} 应含有站内链接，否则无法核对引用去向`);

  // 预期 2：链接目标里没有任何 atb-test-writing（迁出插件的 ATB 专属文件不再被通用文档引用）。
  const targets = links.map(target => path.posix.normalize(path.posix.join(path.posix.dirname(source), target)));
  const stale = targets.filter(target => target.includes('atb-test-writing'));
  assert.deepEqual(stale, [], `${source} 不应再链接 atb-test-writing（当前仍有：${stale.join('、')}）`);
});

/**
 * 场景：SC-04 分发包内没有指向已迁出测试规范的断链，扩展技能文档的站内链接在仓库内有效。
 * 输入：【文件】真实发布清单与仓库扩展技能目录；【命令】模拟 npm pack。
 * 预期：包内每个 .md 的站内链接目标都不含 atb-test-writing（该文件已不在包内，链接即断链）；
 * atb-req-ext / atb-refine-ext / atb-dev-ext 三个扩展目录内的 .md 在仓库内存在且站内链接逐条可解析。
 * 单号：REQ-20261130-003；REQ-20261211-011 修订
 */
test('SC-04 分发包无迁出断链且扩展文档链接在仓库内有效', function testSpecLinksResolveInPackage(t) {
  // 输入：生产仓库文件及清单。
  f_setup(t);
  const { result, report, read } = i_packAtbSnapshot();

  // 预期 1：打包成功；包内 .md 的站内链接没有任何指向 atb-test-writing 的目标（包内已无该文件）。
  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  for (const name of report.files.map(file => file.path).filter(name => name.endsWith('.md'))) {
    const targets = f_relativeLinks(read(name)).map(target => path.posix.normalize(path.posix.join(path.posix.dirname(name), target)));
    const dangling = targets.filter(target => target.includes('atb-test-writing'));
    assert.deepEqual(dangling, [], `包内 ${name} 不应有指向已迁出 atb-test-writing 的断链（当前：${dangling.join('、')}）`);
  }
  // 预期 2：三个扩展技能目录的 .md 在仓库内存在（当前缺失即红灯），站内链接逐条在仓库内可解析。
  const extDocs = ['skills/atb-req-ext/SKILL.md', 'skills/atb-refine-ext/SKILL.md', f_SPEC, f_DEV_EXT_ENTRY];
  for (const source of extDocs) {
    assert.equal(liteFs.existsSync(path.join(f_ROOT, source)), true, `仓库应有扩展技能文档 ${source}`);
    for (const link of f_relativeLinks(liteFs.readFileSync(path.join(f_ROOT, source), 'utf8'))) {
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(source), link));
      assert.equal(liteFs.existsSync(path.join(f_ROOT, target)), true, `${source} 的链接 ${link} 在仓库内应指向存在的文件 ${target}`);
    }
  }
});

/**
 * 场景：SC-05 仓库旧路径不再保留测试规范正文。
 * 输入：【文件】真实仓库的 skills、.codex、.trae 目录（只读清点）。
 * 预期：skills/ 下不再有任何 atb-test-writing 路径（含 skills/agent-team-board/ 旧位置）；
 * .codex 与 .trae 下的旧路径均已删除。
 * 单号：REQ-20261130-003；REQ-20261211-011 修订
 */
test('SC-05 仓库旧路径不再保留测试规范正文', function testOldPathsKeepNoSpecBody(t) {
  // 输入：真实仓库文件（只读）+ 真实发布清单。
  f_setup(t);
  const { result, report } = i_packAtbSnapshot();

  // 预期 1：打包成功且包内不再有 atb-test-writing（旧位置已随本单迁出插件）。
  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  const inPackage = report.files.map(file => file.path).filter(name => name.includes('atb-test-writing'));
  assert.deepEqual(inPackage, [], `分发包不应再包含 atb-test-writing（当前仍在包内：${inPackage.join('、')}）`);

  // 预期 2：skills/ 递归清点不含任何 atb-test-writing 路径（旧位置 skills/agent-team-board/ 也已清空）。
  const inSkills = liteFs.readdirSync(path.join(f_ROOT, 'skills'), { recursive: true })
    .map(name => `skills/${String(name).split(path.sep).join('/')}`)
    .filter(name => name.includes('atb-test-writing'));
  assert.deepEqual(inSkills, [], `skills/ 下不应再保留 atb-test-writing（当前仍有：${inSkills.join('、')}）`);

  // 预期 3：两处宿主私有旧入口都已删除。
  for (const old of f_OLD_PATHS) {
    const oldPath = path.join(f_ROOT, old);
    const oldDir = path.dirname(oldPath);
    const entries = liteFs.existsSync(oldDir) ? liteFs.readdirSync(oldDir) : [];
    assert.equal(entries.includes(path.basename(oldPath)), false, `旧入口 ${old} 应已删除，包括软链接`);
  }
});
