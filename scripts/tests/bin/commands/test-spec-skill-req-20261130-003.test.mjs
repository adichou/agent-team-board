// 覆盖面：ATB 专属测试规范的存放位置、读取入口与相对链接。经模拟 npm 生成的真实分发产物和真实仓库文件验证，
// 环境边界走 litenvi-node 的 lite 门面；不修改任何业务文件。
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
// REQ-20261211-010 技能重组：真源随主技能改名迁至 skills/atb-req/atb-test-writing.md。
const f_SPEC = 'skills/atb-req/atb-test-writing.md';
const f_TITLE = '# ATB 测试用例编写规范';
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
 * 场景：SC-01 分发包里有一份 ATB 测试规范，且只有这一份（REQ-20261211-010 后真源随主技能迁至 skills/atb-req/）。
 * 输入：【文件】真实项目根；【命令】模拟 npm pack。
 * 预期：包内含 skills/atb-req/atb-test-writing.md，正文标题是「ATB 测试用例编写规范」；包内其余路径不再出现 atb-test-writing，也不带宿主私有目录里的副本。
 * 单号：REQ-20261130-003。
 */
test('SC-01 分发包内的 ATB 测试规范只有一份且位于主技能目录', function testSpecShippedOnceInMainSkill(t) {
  // 输入：生产仓库文件及清单。
  f_setup(t);
  const { result, report, read } = i_packAtbSnapshot();

  // 预期 1：打包成功并给出文件清单。
  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  const files = new Set(report.files.map(file => file.path));

  // 预期 2：规范正文随主技能目录发布。
  assert.ok(files.has(f_SPEC), `用户包应包含 ${f_SPEC}`);
  const spec = read(f_SPEC);
  assert.ok(spec.includes(f_TITLE), `${f_SPEC} 应是标题为「ATB 测试用例编写规范」的规范正文`);

  // 预期 3：包内没有第二份规范，也不带宿主私有目录里的旧副本。
  const named = [...files].filter(name => name.includes('atb-test-writing'));
  assert.deepEqual(named, [f_SPEC], `包内与 atb-test-writing 相关的文件应只有真源这一份：${named.join('、')}`);
  const privateCopies = [...files].filter(name => /^\.codex\/|^\.trae\//.test(name));
  assert.deepEqual(privateCopies, [], `用户包不应带 .codex 或 .trae 目录下的文件：${privateCopies.join('、')}`);
});

/**
 * 场景：SC-02 主技能提供指向测试规范的按需读取入口。
 * 输入：【文件】真实项目根；【命令】模拟 npm pack。
 * 预期：skills/atb-req/SKILL.md 里有相对链接指向同目录的 atb-test-writing.md，链接目标在包内存在。
 * 单号：REQ-20261130-003。
 */
test('SC-02 主技能 SKILL.md 有指向测试规范的可用入口', function testMainSkillLinksToSpec(t) {
  // 输入：生产仓库文件及清单。
  f_setup(t);
  const { result, read } = i_packAtbSnapshot();

  // 预期 1：打包成功。
  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);

  // 预期 2：主技能里的站内链接至少有一条落到测试规范。
  const skill = read('skills/atb-req/SKILL.md');
  const targets = f_relativeLinks(skill).map(target => path.posix.normalize(path.posix.join('skills/atb-req', target)));
  assert.ok(targets.includes(f_SPEC), `主技能 SKILL.md 应有链接指向 ${f_SPEC}，现有链接：${targets.join('、')}`);

  // 预期 3：沿链接读得到规范正文。
  assert.ok(read(f_SPEC).includes(f_TITLE), `沿主技能入口应读到测试规范正文：${f_SPEC}`);
});

/**
 * 场景：SC-03 通用分析指引改为链接到测试规范的新位置。
 * 输入：【文件】真实项目根；【命令】模拟 npm pack。
 * 预期：skills/atb-refine/tech/node.md 里有相对链接落到 skills/atb-req/atb-test-writing.md（链接目标相对自身目录上跳到技能根之外时使用仓库根相对写法，按包内存在校验）。
 * 单号：REQ-20261130-003。
 */
test('SC-03 通用 Node 分析指引链接到测试规范的新位置', function testNodeReferenceLinksToSpec(t) {
  // 输入：生产仓库文件及清单。
  f_setup(t);
  const { result, read } = i_packAtbSnapshot();

  // 预期 1：打包成功。
  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);

  // 预期 2：node.md 的站内链接能落到测试规范真源。
  // REQ-20261211-010：原 litenvi-refine/references/node.md 的内容归入 atb-refine/tech/node.md。
  const source = 'skills/atb-refine/tech/node.md';
  const targets = f_relativeLinks(read(source)).map(target => path.posix.normalize(path.posix.join(path.posix.dirname(source), target)));
  assert.ok(targets.includes(f_SPEC), `${source} 应有链接指向 ${f_SPEC}，现有链接：${targets.join('、')}`);
});

/**
 * 场景：SC-04 测试规范与主技能里的站内相对链接在分发包内都能解析。
 * 输入：【文件】真实项目根；【命令】模拟 npm pack。
 * 预期：两份文档的每条站内链接都对应包内一个真实文件，没有因迁移而断开。
 * 单号：REQ-20261130-003。
 */
test('SC-04 测试规范与主技能的站内相对链接在包内全部有效', function testSpecLinksResolveInPackage(t) {
  // 输入：生产仓库文件及清单。
  f_setup(t);
  const { result, report, read } = i_packAtbSnapshot();

  // 预期 1：打包成功并给出文件清单。
  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  const files = new Set(report.files.map(file => file.path));
  assert.ok(files.has(f_SPEC), `检查链接前包内应已有 ${f_SPEC}`);

  // 预期 2：两份文档的站内链接都没有断开。
  for (const source of ['skills/atb-req/SKILL.md', f_SPEC]) {
    const links = f_relativeLinks(read(source));
    assert.ok(links.length > 0, `${source} 应含有站内链接，否则无法判断迁移后链接是否有效`);
    for (const link of links) {
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(source), link));
      assert.ok(files.has(target), `${source} 的链接 ${link} 在包内应指向存在的文件 ${target}`);
    }
  }
});

/**
 * 场景：SC-05 仓库旧路径不再保留测试规范正文。
 * 输入：【文件】真实仓库的 skills、.codex、.trae 目录；【命令】模拟 npm pack。
 * 预期：规范正文标题只出现在 skills/atb-req/atb-test-writing.md；.codex 与 .trae 下的旧路径均已删除（REQ-20261211-010 后真源随主技能迁至 skills/atb-req/）。
 * 单号：REQ-20261130-003。
 */
test('SC-05 仓库旧路径不再保留测试规范正文', function testOldPathsKeepNoSpecBody(t) {
  // 输入：真实仓库文件（只读）。
  i_resetHookWorld();
  try {
    const { result, report, read } = i_packAtbSnapshot();
    // 预期 1：新位置的正文原样进入分发包。
    assert.equal(result.status, 0, `模拟 npm pack 应生成包快照：${result.stderr}`);
    const specPath = path.join(f_ROOT, f_SPEC);
    assert.equal(liteFs.existsSync(specPath), true, `仓库应有测试规范真源 ${f_SPEC}`);
    assert.ok(liteFs.readFileSync(specPath, 'utf8').includes(f_TITLE), `${f_SPEC} 应是标题为「ATB 测试用例编写规范」的规范正文`);

    assert.ok(report.files.some(file => file.path === f_SPEC), `分发包应包含工作区真源 ${f_SPEC}`);
    assert.equal(read(f_SPEC), liteFs.readFileSync(specPath, 'utf8'), `包内 ${f_SPEC} 内容应与工作区真源一致`);

    // 预期 2：skills 目录下带正文标题的文件只有真源这一份。
    const inSkills = liteFs.readdirSync(path.join(f_ROOT, 'skills'), { recursive: true })
      .map(name => `skills/${String(name).split(path.sep).join('/')}`)
      .filter(name => name.endsWith('.md') && liteFs.readFileSync(path.join(f_ROOT, name), 'utf8').includes(f_TITLE));
    assert.deepEqual(inSkills, [f_SPEC], `skills 下含规范正文的文件应只有真源：${inSkills.join('、')}`);

    // 预期 3：两处旧入口都已删除。
    for (const old of f_OLD_PATHS) {
      const oldPath = path.join(f_ROOT, old);
      const oldDir = path.dirname(oldPath);
      const entries = liteFs.existsSync(oldDir) ? liteFs.readdirSync(oldDir) : [];
      assert.equal(entries.includes(path.basename(oldPath)), false, `旧入口 ${old} 应已删除，包括软链接`);
    }
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  }
});
