// 覆盖面：通用测试用例注释规范的分发包收录、正文要点、node:test 与 Swift @Test 双语言示例、
// 通用入口链接与包内链接解析、ATB 本体专属要求的去向。经模拟 npm 生成的真实分发产物验证，
// 环境边界走 litenvi-node 的 lite 门面；不修改任何业务文件。
// REQ-20261211-011 修订：atb-test-writing.md 随扩展技能机制迁出插件（本体专属测试要求落到
// skills/atb-refine-ext/test-writing.md，-ext 目录不进 npm 包），通用文档与入口不再引用它。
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
const f_DOC = 'skills/references/test-comments.md';
const f_TITLE = '# 测试用例注释通用规范';
const f_MAIN_SKILL = 'skills/atb-req/SKILL.md';
const f_REFINE_SKILL = 'skills/atb-refine/SKILL.md';
// REQ-20261211-011：本体专属测试要求的新位置（扩展技能目录，不进包）
const f_ATB_EXT = 'skills/atb-refine-ext/test-writing.md';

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

// 私有：生成包快照并给出包内文件名集合；断言留在各用例中。
function f_pack(t) {
  f_setup(t);
  const packed = i_packAtbSnapshot();
  const names = packed.report ? new Set(packed.report.files.map(file => file.path)) : new Set();
  return { ...packed, names };
}

/**
 * 场景：SC-01 模拟 npm pack 生成分发包，检查通用注释规范的收录与真源唯一。
 * 输入：【文件】真实项目根与发布清单；【命令】模拟 npm pack。
 * 预期：包内包含 skills/references/test-comments.md 且标题正确；包内含该标题正文的 .md 只有这一份。
 * 单号：REQ-20261204-003
 */
test('SC-01 分发包收录通用注释规范文档且真源唯一', function testGenericDocShippedOnce(t) {
  // 输入：生产仓库文件与发布清单，经模拟 npm 生成包快照。
  const { result, read, names } = f_pack(t);

  // 预期 1：打包成功且包内存在通用规范文档。
  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  assert.ok(names.has(f_DOC), `分发包应包含通用注释规范 ${f_DOC}`);

  // 预期 2：文档标题为「测试用例注释通用规范」，且包内含该标题的文件只有这一份真源。
  const doc = read(f_DOC);
  assert.ok(doc.includes(f_TITLE), `${f_DOC} 应是标题为「测试用例注释通用规范」的规范正文`);
  const titled = [...names].filter(name => name.endsWith('.md') && read(name).includes(f_TITLE));
  assert.deepEqual(titled, [f_DOC], `包内含通用规范标题正文的文件应只有真源：${titled.join('、')}`);
});

/**
 * 场景：SC-02 读取分发包中的通用规范正文，检查四要素标注、用例体内标注与单号归属规则。
 * 输入：【文件】真实项目根；【命令】模拟 npm pack。
 * 预期：正文覆盖「场景：」「输入：」「预期：」「单号：」四要素与「预期 1：」式逐项预期，并写明单号有归属填实际 REQ-/BUG-、无归属可省略。
 * 单号：REQ-20261204-003
 */
test('SC-02 通用规范覆盖四要素、用例体内标注与单号归属规则', function testGenericDocCoversCommentFormat(t) {
  // 输入：经模拟 npm 生成的包内通用规范正文。
  const { result, read, names } = f_pack(t);

  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  assert.ok(names.has(f_DOC), `检查正文前分发包应已有 ${f_DOC}`);
  const doc = read(f_DOC);

  // 预期 1：四要素标注全部覆盖。
  for (const element of ['场景：', '输入：', '预期：', '单号：']) {
    assert.ok(doc.includes(element), `通用规范应说明四要素标注 ${element}`);
  }

  // 预期 2：用例体内「预期 1：」式逐项预期标注有说明。
  assert.match(doc, /预期\s*1[:：]/, '通用规范应说明用例体内「预期 1：」式逐项预期标注');

  // 预期 3：单号规则——有归属填实际 REQ-/BUG- 编号，无归属可省略。
  assert.match(doc, /REQ-|BUG-/, '通用规范应说明有归属条目时填写实际 REQ-/BUG- 单号');
  assert.match(doc, /无归属|没有归属/, '通用规范应说明无归属条目时单号可省略');
});

/**
 * 场景：SC-03 读取分发包中的通用规范正文，检查 node:test 与 Swift @Test 双语言示例，且不再引用 ATB 专属文件。
 * 输入：【文件】真实项目根；【命令】模拟 npm pack。
 * 预期：正文含 node:test 的 test('…') 注册示例与 Swift 的 @Test + func 示例；正文不再出现 atb-test-writing
 * （REQ-20261211-011 迁移后该文件已离开插件，通用文档不应引用它）。
 * 单号：REQ-20261204-003；REQ-20261211-011 修订
 */
test('SC-03 通用规范提供 node:test 与 Swift @Test 双语言示例', function testGenericDocHasBothLanguageExamples(t) {
  // 输入：经模拟 npm 生成的包内通用规范正文。
  const { result, read, names } = f_pack(t);

  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  assert.ok(names.has(f_DOC), `检查示例前分发包应已有 ${f_DOC}`);
  const doc = read(f_DOC);

  // 预期 1：node:test 示例——模块来源与 test('…') 注册写法。
  assert.match(doc, /node:test/, '通用规范应包含 node:test 示例');
  assert.match(doc, /test\(\s*['"`]/, 'node:test 示例应展示 test 的注册写法');

  // 预期 2：Swift Testing 示例——@Test 属性与函数定义。
  assert.match(doc, /@Test/, '通用规范应包含 Swift @Test 示例');
  assert.match(doc, /func\s+\w+\s*\(/, 'Swift 示例应展示 @Test 函数定义');

  // 预期 3：不再引用已迁出插件的 ATB 专属测试规范。
  assert.doesNotMatch(doc, /atb-test-writing/, '通用规范不应再引用已迁出插件的 atb-test-writing.md');
});

/**
 * 场景：SC-04 读取通用入口文档的站内相对链接，检查都落到同一份通用规范且不再指向 ATB 专属文件。
 * 输入：【文件】真实项目根；【命令】模拟 npm pack。
 * 预期：主技能（atb-req）与 atb-refine 的 SKILL.md 都有解析到 test-comments.md 的站内链接，落点正文标题正确；
 * 两份入口的链接目标里没有任何含 atb-test-writing 的路径（该文件已迁出插件）。
 * 单号：REQ-20261204-003；REQ-20261211-011 修订
 */
test('SC-04 通用入口链接到同一份通用规范且不再指向 ATB 专属文件', function testEntriesLinkSameGenericDoc(t) {
  // 输入：经模拟 npm 生成的包内入口文档。
  const { result, read, names } = f_pack(t);
  const entries = [f_MAIN_SKILL, f_REFINE_SKILL];

  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  assert.ok(names.has(f_DOC), `入口链接的落点 ${f_DOC} 应在包内存在`);
  assert.ok(read(f_DOC).includes(f_TITLE), `入口链接落点 ${f_DOC} 应是通用规范正文`);

  // 预期 1：每个入口都至少有一条站内链接解析到通用规范文档。
  for (const source of entries) {
    const targets = f_relativeLinks(read(source))
      .map(target => path.posix.normalize(path.posix.join(path.posix.dirname(source), target)));
    assert.ok(targets.includes(f_DOC), `${source} 应有站内链接指向 ${f_DOC}，现有链接：${targets.join('、')}`);
  }
  // 预期 2：入口不再链接已迁出插件的 atb-test-writing。
  for (const source of entries) {
    const targets = f_relativeLinks(read(source))
      .map(target => path.posix.normalize(path.posix.join(path.posix.dirname(source), target)));
    const stale = targets.filter(target => target.includes('atb-test-writing'));
    assert.deepEqual(stale, [], `${source} 不应再链接 atb-test-writing（当前仍有：${stale.join('、')}）`);
  }
});

/**
 * 场景：SC-05 逐条检查三份文档的站内相对链接，确认在分发包内都能解析到真实文件。
 * 输入：【文件】真实项目根；【命令】模拟 npm pack。
 * 预期：两份入口文档与通用文档自身的每条站内链接都对应包内存在的文件，且各文档至少有一条站内链接。
 * 单号：REQ-20261204-003；REQ-20261211-011 修订（入口清单随 atb-test-writing.md 迁出插件而收窄）
 */
test('SC-05 通用入口文档的站内链接在分发包内全部有效', function testGenericDocLinksResolveInPackage(t) {
  // 输入：经模拟 npm 生成的包文件清单与三份文档。
  const { result, read, names } = f_pack(t);

  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);

  // 预期：每份文档存在、含站内链接，且链接逐条在包内解析到文件。
  for (const source of [f_MAIN_SKILL, f_REFINE_SKILL, f_DOC]) {
    assert.ok(names.has(source), `检查链接前包内应已有 ${source}`);
    const links = f_relativeLinks(read(source));
    assert.ok(links.length > 0, `${source} 应含有站内链接，否则无法确认入口与引用关系`);
    for (const link of links) {
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(source), link));
      assert.ok(names.has(target), `${source} 的链接 ${link} 在包内应指向存在的文件 ${target}`);
    }
  }
});

/**
 * 场景：SC-06 本体专属测试要求迁至扩展技能目录且不再随包分发。
 * 输入：【文件】真实项目根与仓库扩展技能目录；【命令】模拟 npm pack。
 * 预期：仓库内 skills/atb-refine-ext/test-writing.md 存在并保留 no-missing-test-comment、
 * no-invalid-test-assertions、scripts/tests 分区与夹具锚点；分发包内不再有 atb-test-writing，
 * 扩展技能文档不进包。
 * 单号：REQ-20261204-003；REQ-20261211-011 修订
 */
test('SC-06 本体专属测试要求迁至扩展技能且不再随包分发', function testAtbSpecKeepsOwnRequirements(t) {
  // 输入：经模拟 npm 生成的分发包与仓库扩展技能目录（只读）。
  const { result, names } = f_pack(t);

  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  assert.ok(names.has(f_DOC), `分发包应包含通用注释规范 ${f_DOC}`);

  // 预期 1：本体专属测试要求的新位置存在（REQ-20261211-011 迁移目标，当前缺失即红灯）。
  assert.equal(liteFs.existsSync(path.join(f_ROOT, f_ATB_EXT)), true, `仓库应有 ${f_ATB_EXT} 承接本体专属测试要求`);
  const spec = liteFs.readFileSync(path.join(f_ROOT, f_ATB_EXT), 'utf8');

  // 预期 2：本体专属要求不随迁移丢失——lint 规则对应、scripts/tests 分区与夹具用法。
  assert.match(spec, /no-missing-test-comment/, '本体测试规范应保留用例注释 ESLint 要求 no-missing-test-comment');
  assert.match(spec, /no-invalid-test-assertions/, '本体测试规范应保留断言诊断 ESLint 要求 no-invalid-test-assertions');
  assert.match(spec, /scripts\/tests\//, '本体测试规范应保留 scripts/tests 分区说明');
  assert.match(spec, /lite-board\.mjs/, '本体测试规范应保留 lite-board.mjs 夹具用法');
  assert.match(spec, /mock-agent\.mjs/, '本体测试规范应保留 mock-agent.mjs 夹具用法');

  // 预期 3：本体规范不再随包分发——包内无 atb-test-writing，扩展文档也不进包。
  const specRemains = [...names].filter(name => name.includes('atb-test-writing'));
  assert.deepEqual(specRemains, [], `分发包不应再包含 atb-test-writing（当前仍在包内：${specRemains.join('、')}）`);
  assert.equal(names.has(f_ATB_EXT), false, `扩展技能文档不应随包分发：${f_ATB_EXT}`);
});
