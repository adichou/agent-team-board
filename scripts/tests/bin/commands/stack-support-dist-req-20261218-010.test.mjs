// REQ-20261218-010 的用例（bin/commands 分区）：技术栈栈目录静态路由（REQ-20261218-011 已合回）后的
// 接入指南与分发守护。
// 覆盖面：栈目录 scripts/lib/stack-support/ 全部实际文件与技术栈文档随分发包交付（SPEC-04 / SPEC-06）；
// 接入指南按静态路由结构组织——先讲新增一门语言 / 栈文件类型要新增哪些文件（加栈目录文件 + lang-router.mjs
// 加一行静态导入并在 i_stackOf 的 switch 加一个 case，新语言或新栈文件类型在 arch/ 清单里登记
// （REQ-20261221-005 SPEC-04 修订，原门禁语言清单 / 必选方法表两步随启动门禁删除）；
// 契约导出统一 i_ 前缀、栈对象方法名保持裸名），再讲三层接入（SPEC-01）；指南写明栈文件契约必读规则
// （SPEC-05）；栈目录语言清单与 refine / dev 两份技术栈技能文档互相核对（SPEC-03）。
// 分区依据：沿 stack-support-doc-req-20261216-002 的先例放 bin 分区——references 文档不在 config
// 分区登记范围（约定守护名只登记 skills/<name>/SKILL.md）；经模拟 npm pack 生成的真实分发包读取
// 交付原文断言。环境边界走 litenvi-node 的 lite 门面；不修改任何业务文件；不直接引用生产 i_ 导出，
// 栈目录信息一律经真实文件清单（目录推导）观测。
// 红绿基线（REQ-20261218-010 分析第 2 轮，静态路由口径）：SC-02 / SC-03 为本单红灯（指南仍为旧结构）；
// SC-01 / SC-04 已随 002 / 005 / 011 合回转绿，作护栏沿用领取时登记——核对清单从实际栈目录推导，
// 上游新栈文件（package-info、code-parser、release-info 等接入条目）合回登记进路由后自动纳入守护。
// REQ-20261221-005 分析轮修订（SPEC-04）：SC-02 / SC-03 里与启动门禁有关的断言改为 arch 清单登记
// 与「由 lint 在开发期检查」口径（启动门禁随该单删除，指南不再引用门禁两张表），修订后为本单红灯，
// 随 REQ-20261221-005 合回转绿；其余断言与 SC-01 / SC-04 不受影响、原样保留。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';
import { i_packAtbSnapshot } from '../../lib/npm-atb-snapshot.mjs';

const f_DOC = 'skills/references/stack-support.md';
const f_STACK_DIR = 'scripts/lib/stack-support';
const f_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

// 技术栈技能文档（refine / dev 各一份）；语言 → 文档映射按现状：node.md 覆盖 Node 运行时的 js 与 ts，
// swift.md 覆盖 swift。待确认：后续条目若把语言 → 文档映射另定（如 js.md / ts.md），按实际源码复核回写
// 本映射与条目文档。
const f_TECH_DOCS = ['skills/atb-refine/tech/node.md', 'skills/atb-dev/tech/node.md', 'skills/atb-refine/tech/swift.md', 'skills/atb-dev/tech/swift.md'];
const f_LANGUAGE_DOC = { js: 'node.md', ts: 'node.md', swift: 'swift.md' };

// 指南要点名的栈文件类型名（技术栈单文件接入系列的目标结构，人工作答确认）；是否已合入不由本清单
// 断言——已合入与否由 SC-01 按实际栈目录推导守护，指南正文对未合入文件只写类型名不写完整路径。
const f_STACK_FILE_TYPES = ['package-info.mjs', 'code-parser.mjs', 'lintest-info.mjs', 'release-info.mjs'];

// 私有：递归收集栈目录下全部实际文件的仓库根相对路径（POSIX）；目录不存在返回 null（由用例断言存在）。
// 经 liteFs 门面读取：i_resetHookWorld 的虚拟文件系统把仓库根列在 exclude，仓库内路径落到真实盘。
function f_stackFiles() {
  const base = `${f_ROOT}${f_STACK_DIR}`;
  const files = [];
  const f_walk = (rel) => {
    for (const name of liteFs.readdirSync(rel ? `${base}/${rel}` : base).sort()) {
      const child = rel ? `${rel}/${name}` : name;
      if (liteFs.statSync(`${base}/${child}`).isDirectory()) f_walk(child);
      else files.push(`${f_STACK_DIR}/${child}`);
    }
  };
  try {
    f_walk('');
  } catch {
    return null;
  }
  return files;
}

// 私有：栈目录下实际存在的语言目录清单（静态路由口径：语言目录即已登记语言，从实际目录推导，
// 不另行硬编码）；目录不存在返回 null。
function f_languages() {
  try {
    return liteFs.readdirSync(`${f_ROOT}${f_STACK_DIR}`)
      .filter(name => liteFs.statSync(`${f_ROOT}${f_STACK_DIR}/${name}`).isDirectory()).sort();
  } catch {
    return null;
  }
}

// 私有：装配测试世界并生成包快照；只做装配，断言留在各用例。
function f_pack(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
  return i_packAtbSnapshot();
}

// 私有：读仓库工作区的文件原文，缺失返回 null（由用例断言存在性，不用异常充当红灯）。
// 经 liteFs 门面读取：i_resetHookWorld 的虚拟文件系统把仓库根列在 exclude，仓库内路径落到真实盘。
function f_read(rel) {
  try {
    return liteFs.readFileSync(`${f_ROOT}${rel}`, 'utf8');
  } catch {
    return null;
  }
}

/** 场景：SC-01 分发包包含栈目录全部实际文件与技术栈文档（SPEC-04 / SPEC-06）。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack；栈目录实际文件清单从真实目录递归推导。
 * 预期：打包成功；栈目录存在且含至少一个语言目录；栈目录下每个实际文件（含 lang-router.mjs 与各
 * 语言目录契约文件）与技术栈文档都在包内——缺任何一个即失败，防止新增语言后栈文件或技能文档漏出
 * 分发包、其他用户的 Agent 被引向不存在的文件。核对清单从实际目录推导：上游新栈文件合回登记进
 * 静态路由后自动纳入守护，无需改用例。
 * 单号：REQ-20261218-010。
 */
test('SC-01 分发包包含栈目录全部文件与技术栈文档', function testStackSupportFilesShipped(t) {
  // 输入：经模拟 npm 生成的真实分发包内容与实际栈目录清单。
  const { result, files } = f_pack(t);
  const stackFiles = f_stackFiles();
  const languages = f_languages();

  // 预期 1 前置：打包成功、栈目录存在且非空、含至少一个语言目录（先确认拿到的是交付原文与真实清单）。
  assert.equal(result.status, 0, `模拟 npm 应生成发布包：${result.stderr}`);
  assert.ok(Array.isArray(stackFiles) && stackFiles.length > 0, `栈目录 ${f_STACK_DIR}/ 应存在且含栈文件（静态路由已合入）`);
  assert.ok(Array.isArray(languages) && languages.length > 0, `栈目录应含至少一个语言目录，实际：${languages && languages.join('、')}`);
  // 预期 1：栈目录下每个实际文件与技术栈文档都在包内（清单按实际目录推导——登记轮栈目录缺失、
  // 目录为空、清单漏收或文件漏出分发包都会在此失败）。
  for (const rel of [...stackFiles, ...f_TECH_DOCS]) {
    assert.ok(Object.hasOwn(files, rel), `分发包应包含 ${rel}（验收口径见条目 test-cases.md：栈目录全部实际文件 + 技术栈文档）`);
  }
});

/** 场景：SC-02 接入指南按静态路由新结构组织：先讲栈目录要新增哪些文件（SPEC-01）。
 * 输入：【文件】skills/references/stack-support.md 全文（仓库工作区原文，经 liteFs 门面读取）。
 * 预期：指南点名 scripts/lib/stack-support/ 栈目录与静态路由器 lang-router.mjs，写明 js / ts / swift
 * 三个语言目录与四类栈文件类型名（package-info.mjs、code-parser.mjs、lintest-info.mjs、
 * release-info.mjs，文件类型名可检索；是否已合入由 SC-01 按实际目录守护）；写明新增方式——加栈目录
 * 文件 + 在 lang-router.mjs 加一行静态导入并在 i_stackOf 的 switch 加一个 case + 新语言或新栈文件
 * 类型「在 arch/ 清单里登记」（REQ-20261221-005 SPEC-04：启动门禁删除，原「启动门禁语言清单追加、
 * 必选方法表登记」两步退役），契约导出统一 i_ 前缀、栈对象方法名保持裸名；
 * 正文以「新增哪些文件」开篇组织；原有「按模块逐处修改」清单保留为历史参考，不整段删除。
 * 单号：REQ-20261218-010。
 */
test('SC-02 指南按新结构先讲栈目录要新增哪些文件', function testGuideDescribesStackDirStructure(t) {
  // 输入：仓库工作区的指南全文（装配经 f_pack，取 bin 入口证据与 lite 门面 mock）。
  f_pack(t);
  const doc = f_read(f_DOC);
  assert.ok(doc, `${f_DOC} 应存在`);

  // 预期 1：点名栈目录与静态路由器（登记时指南全文没有 stack-support/ 目录提法与 lang-router，红灯）。
  assert.match(doc, /scripts\/lib\/stack-support\//, '指南应点名栈目录 scripts/lib/stack-support/');
  assert.match(doc, /lang-router\.mjs/, '指南应写明栈根的静态路由器 lang-router.mjs');
  // 预期 2：三个语言目录与四类栈文件类型名。
  for (const dir of ['js', 'ts', 'swift']) {
    assert.match(doc, new RegExp(`\\b${dir}/`), `指南应写明语言目录 ${dir}/`);
  }
  for (const file of f_STACK_FILE_TYPES) {
    assert.match(doc, new RegExp(`\\b${file.replace('.', '\\.')}\\b`), `指南应写明栈文件类型 ${file}`);
  }
  // 预期 3：新增方式按静态路由口径可检索——加栈目录文件 + 路由加一行静态导入并在 switch 加一个 case，
  // 新语言或新栈文件类型在 arch/ 清单里登记（REQ-20261221-005 SPEC-04 修订：启动门禁语言清单随门禁
  // 删除，原 f_STACK_ROUTE_LANGUAGES 断言退役）；契约导出统一 i_ 前缀、栈对象方法名保持裸名。
  assert.match(doc, /静态导入/, '指南应写明在 lang-router.mjs 为该语言或文件类型加一行静态导入');
  assert.match(doc, /一个 case/, '指南应写明在 i_stackOf 的 switch 加一个 case');
  assert.match(doc, /arch\//, '指南应写明在 arch/ 清单里登记（REQ-20261221-005 后架构检查由 lint 承担）');
  assert.match(doc, /清单里登记/, '指南应写明新增语言或分组的 arch 清单登记步骤');
  assert.match(doc, /i_ 前缀/, '指南应写明契约文件的模块导出统一 i_ 前缀');
  assert.match(doc, /裸名/, '指南应写明栈对象上的方法名保持裸名');
  // 预期 4：正文以「新增哪些文件、每个文件必须提供什么」开篇组织（新结构）。
  assert.match(doc, /新增哪些文件/, '指南应先讲新增一门语言要新增哪些文件');
  // 预期 5：旧的「按模块逐处修改」清单降级为历史参考保留，不是删除。
  assert.match(doc, /历史参考/, '指南应把旧的按模块修改清单保留为历史参考');
});

/** 场景：SC-03 指南写明栈文件契约必读规则（SPEC-05）。
 * 输入：【文件】skills/references/stack-support.md 全文（仓库工作区原文）。
 * 预期：五条必读规则各自可检索，全部按静态路由口径表述——①接口版本号（栈文件 version 常量，
 * 当前必须是 1）；②契约核对由 lint 在开发期检查（REQ-20261221-005 SPEC-04 修订：启动门禁删除，
 * arch/ 清单是契约与必选信息的事实源；坏目录进不了 dev，改坏契约文件 npm run lint 立即失败）；
 * ③契约测试（经路由返回的栈对象、命令行或接口入口断言，测试不直接引用生产 i_ 导出）；④可选与
 * 必选方法的区别（lintest-info 六个必选方法，lint 为可选方法）；⑤「不支持要明示」（未登记语言
 * 返回空，调用方按未识别处理、不抛错）。
 * 单号：REQ-20261218-010。
 */
test('SC-03 指南写明栈文件契约必读规则', function testGuideMandatoryRules(t) {
  // 输入：仓库工作区的指南全文（装配经 f_pack，取 bin 入口证据与 lite 门面 mock）。
  f_pack(t);
  const doc = f_read(f_DOC);
  assert.ok(doc, `${f_DOC} 应存在`);

  // 预期 ①：接口版本号约定（登记时全文均无这些提法，红灯）。
  assert.match(doc, /接口版本号/, '指南应写明栈文件的接口版本号约定');
  // 预期 ②：契约核对由 lint 在开发期检查（REQ-20261221-005 SPEC-04 修订：启动门禁描述退役，
  // arch/ 清单成为事实源；当前指南仍为门禁口径，缺失即红灯）。
  assert.match(doc, /由 lint 在开发期检查/, '指南应写明契约核对由 lint 在开发期检查');
  assert.match(doc, /arch\//, '指南应写明 arch/ 清单是契约与必选信息的事实源');
  // 预期 ③：契约测试要求——断言入口与 i_ 导出边界。
  assert.match(doc, /契约测试/, '指南应写明栈文件的契约测试要求');
  assert.match(doc, /(不直接引用|不得直接引用)[^。\n]{0,20}i_ 导出/, '指南应写明契约测试不直接引用生产 i_ 导出');
  // 预期 ④：可选与必选方法的区别。
  assert.match(doc, /可选方法[\s\S]{0,120}必选方法|必选方法[\s\S]{0,120}可选方法/, '指南应写明可选与必选方法的区别');
  // 预期 ⑤：「不支持要明示」——未登记语言按未识别处理。
  assert.match(doc, /不支持[^\n]{0,40}明示|明示[^\n]{0,40}不支持/, '指南应写明「不支持要明示」的约定');
  assert.match(doc, /未识别/, '指南应写明未登记语言按未识别处理、不抛错');
});

/** 场景：SC-04 栈目录语言清单与 refine / dev 技术栈技能文档互相核对（SPEC-03）。
 * 输入：【文件】仓库工作区的 scripts/lib/stack-support/ 语言目录清单（从实际目录推导）与
 * skills/atb-refine/tech/、skills/atb-dev/tech/ 两份技能目录；refine / dev SKILL.md 的路由行。
 * 预期：栈目录存在且含至少一个语言目录（语言目录即已登记语言）；每种已登记语言在映射登记里都有
 * 对应技术栈文档且文档真实存在（node.md 覆盖 Node 运行时的 js 与 ts，swift.md 覆盖 swift；新增语言
 * 目录缺映射登记即失败），且两边 SKILL.md 的路由行提到这些文档文件——缺任何一份即失败，防止新增
 * 语言后技能文档缺席。
 * 单号：REQ-20261218-010。
 */
test('SC-04 栈语言清单与两份技术栈技能文档互相核对', function testTechGuidesCoverRegisteredLanguages(t) {
  // 装配经 f_pack：取 bin 入口证据与 lite 门面 mock。
  f_pack(t);
  // 输入 1：栈目录的语言目录清单（静态路由口径：语言目录即已登记语言，不另行硬编码）。
  const languages = f_languages();
  // 预期 1：栈目录存在且声明了至少一个语言目录（登记轮栈目录尚未合入，红灯；上游合回后转绿作护栏）。
  assert.ok(Array.isArray(languages) && languages.length > 0, `栈目录 ${f_STACK_DIR}/ 应存在且含语言目录，实际：${languages && languages.join('、')}`);
  // 预期 2：每种已登记语言都有映射的技术栈文档且文档真实存在（映射见 f_LANGUAGE_DOC）。
  for (const lang of languages) {
    const docName = f_LANGUAGE_DOC[lang];
    assert.ok(docName, `语言 ${lang} 应在用例映射登记对应的技术栈文档（新增语言时同步补文档与映射，见条目 test-cases.md 待确认标注）`);
    const doc = f_TECH_DOCS.find(rel => rel.endsWith(`/${docName}`));
    assert.ok(doc, `语言 ${lang} 映射的技术栈文档 ${docName} 应在 f_TECH_DOCS 清单内`);
    assert.ok(f_read(doc), `${doc} 应存在（语言 ${lang} 的技术栈指引）`);
  }
  // 预期 3：refine / dev 两边 SKILL.md 的路由行都提到实际存在的技术栈文档文件。
  for (const skill of ['skills/atb-refine/SKILL.md', 'skills/atb-dev/SKILL.md']) {
    const text = f_read(skill);
    assert.ok(text, `${skill} 应存在`);
    for (const rel of f_TECH_DOCS) {
      const name = rel.split('/').pop();
      assert.match(text, new RegExp(`tech/${name}`), `${skill} 路由行应提到 ${rel}`);
    }
  }
});
