// 覆盖面：技术栈接入指南（skills/references/stack-support.md）的内容守护（REQ-20261216-002）——
// 文档交付、三层接入模型、第③层接入清单、覆盖率现状与接入步骤、TS/Java/Swift 差距、Swift 场景
// 清单与教训、流程约束、AGENTS.md 入口链接、发布流程按技术栈差异、引用与源码一致。
// 分区依据：references 文档不在 config 分区登记范围（约定守护名只登记 skills/<name>/SKILL.md），
// 沿 test-writing-skill-req-20261214-006 的先例放 bin 分区：经模拟 npm 生成的真实分发包读取交付
// 原文断言；AGENTS.md 与条目目录文档不入包，从仓库工作区读取（根第一层文档差异由收口带回看板
// 目录保持未提交，工作区始终可见）。环境边界走 litenvi-node 的 lite 门面；不修改任何业务文件。
// 开发阶段新增用例（REQ-20261216-002 为文档单，分析未登记红灯）：写出即绿，已同步登记条目 test-cases.md。
// BUG-20261217-006 修订（分析轮）：SC-06/SC-07/SC-08 原本断言指南正文出现完整单号（REQ-20261216-009 /
// REQ-20261216-012 / BUG-20261215-015/016/017），与打包门禁冲突——指南随 npm 包分发，打包 skills 文档
// 不得出现完整单号（SC-PACK-01，BUG-20261212-009）与 ut-swift 引用（swift-tech-refs SC-03）。修订后
// 改为断言教训与跟踪指向的内容本身保留，不再要求单号出现；来源单号保留在仓库侧条目文档（不入包）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';
import { i_packAtbSnapshot } from '../../lib/npm-atb-snapshot.mjs';

const f_DOC = 'skills/references/stack-support.md';
const f_TITLE = '# 技术栈接入指南：如何让 ATB 支持一门新语言（TS / Java / Swift）';
const f_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

// 私有：装配测试世界并生成包快照，取包内技术栈接入指南正文；只做装配与读取，断言留在各用例。
function f_pack(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
  const packed = i_packAtbSnapshot();
  return { ...packed, doc: packed.report ? packed.read(f_DOC) : '' };
}

// 私有：读仓库工作区的文件原文（AGENTS.md 等不入 npm 包的第一层文档与条目文档）。
// 经 liteFs 门面读取：i_resetHookWorld 的虚拟文件系统把仓库根列在 exclude，仓库内路径落到真实盘。
function f_repo(name) {
  return liteFs.readFileSync(`${f_ROOT}${name}`, 'utf8');
}

/**
 * 场景：SC-01 分发包中存在技术栈接入指南正文并注明随接入条目复核更新（SPEC-01）。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack。
 * 预期：包内 skills/references/stack-support.md 存在，标题正确，开头写明「每接入一门语言须同步更新」。
 * 单号：REQ-20261216-002
 */
test('SC-01 技术栈接入指南随分发包交付', function testStackSupportDocDelivered(t) {
  // 输入：经模拟 npm 生成的包内技术栈接入指南正文。
  const { result, doc } = f_pack(t);

  // 预期 1：打包成功且包内存在指南正文（先确认读的是交付原文）。
  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  assert.ok(doc.includes(f_TITLE), `分发包应包含技术栈接入指南正文（${f_DOC}）`);

  // 预期 2：文档开头注明随技术栈接入复核更新。
  assert.match(doc, /每接入一门语言[^\n]*同步更新/, '指南开头应写明接入新语言时同步更新本文');
});

/**
 * 场景：SC-02 指南讲清三层接入模型与「只改对照表」的边界（SPEC-01-1）。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack。
 * 预期：写明①只走 V1 不改源码、②能在看板跑测试按扩展名选运行器、③完整 V2 且前提是该语言有
 * litenvi 实现；说明 AGENTS.md「只改这张表」只对 V1 成立；V1/V2 判定在 litenvi-policy.mjs。
 * 单号：REQ-20261216-002
 */
test('SC-02 指南讲清三层接入模型', function testStackSupportExplainsThreeLayers(t) {
  // 输入：包内技术栈接入指南正文。
  const { doc } = f_pack(t);

  // 预期 1：写明「只改对照表」只对 V1 成立。
  assert.match(doc, /只对[^。\n]*V1[^。\n]*成立/, '指南应说明「只改对照表」只对第①层（V1）成立');

  // 预期 2：三层各自的能力与前提。
  assert.match(doc, /只走 V1[\s\S]{0,200}不改/, '指南应写明第①层只走 V1、不改源码');
  assert.match(doc, /能在看板跑测试[\s\S]{0,200}运行器/, '指南应写明第②层按扩展名选运行器');
  assert.match(doc, /完整 V2[\s\S]{0,200}litenvi 实现/, '指南应写明第③层前提是该语言有 litenvi 实现');

  // 预期 3：V1/V2 判定位置。
  assert.match(doc, /litenvi-policy\.mjs/, '指南应写明 V1/V2 判定在 litenvi-policy.mjs');
  assert.match(doc, /人工指定值[^。\n]*优先[\s\S]{0,80}清单推导/, '指南应写明人工指定优先、回落清单推导');
});

/**
 * 场景：SC-03 指南给出第③层按环节的接入清单（SPEC-01-2）。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack。
 * 预期：按「识别与路由」「用例引用与核验」「登记与全量」列文件——围栏语言清单统一取自语言路由
 *（REQ-20261218-004 收口后六处不再各写一份）、前端 case-ref.js 白名单按服务端注入的栈语言清单、
 * case-source 经栈目录 code-parser 解析、stack-support 栈目录 lintest-info 样板模块、
 * commit-store / batch / confirm-store / task-settings / i18n.js，并写明基线与用例保护不扩则
 * 新语言不受保护。
 * 单号：REQ-20261216-002
 */
test('SC-03 指南给出第③层接入清单', function testStackSupportListsLayer3Checklist(t) {
  // 输入：包内技术栈接入指南正文。
  const { doc } = f_pack(t);

  // 预期 1：按环节组织清单。
  assert.match(doc, /识别与路由/, '接入清单应含「识别与路由」环节');
  assert.match(doc, /用例引用与核验/, '接入清单应含「用例引用与核验」环节');
  assert.match(doc, /登记与全量/, '接入清单应含「登记与全量」环节');

  // 预期 2：围栏白名单六处收口与前端注入来源。
  // REQ-20261218-004：六处正则改为统一取语言路由的语言清单（不再各写一份），前端白名单改为
  // 服务端注入栈语言清单 + 本地 java 豁免——「前后端各写一份不一致」的旧例子随收口消除，
  // 断言改为核对收口后的写法。
  assert.match(doc, /六处[\s\S]{0,600}refine-store\.mjs[\s\S]{0,200}cron-tasks\.mjs/, '清单应列全围栏正则的六处文件');
  assert.match(doc, /case-ref\.js[\s\S]{0,200}java 豁免/, '清单应写明前端 case-ref.js 白名单来自注入清单与本地 java 豁免');

  // 预期 3：方法解析、样板模块与登记/全量环节。
  // REQ-20261218-004：扩展名与解析分派收进栈目录 code-parser（经 lang-router 静态路由），
  // case-source 的 LANG_EXTS 表删除，清单改写为经 code-parser 解析的口径。
  assert.match(doc, /case-source\.mjs[\s\S]{0,200}code-parser/, '清单应写明 case-source.mjs 经栈目录 code-parser 解析');
  assert.match(doc, /样板[^.\n]{0,60}lintest-info\.mjs/, '清单应以栈目录 lintest-info.mjs 为运行装配样板（REQ-20261218-005 迁移后）');
  for (const name of ['commit-store.mjs', 'batch.mjs', 'confirm-store.mjs', 'task-settings.mjs', 'i18n.js']) {
    assert.ok(doc.includes(name), `登记与全量清单应提到 ${name}`);
  }

  // 预期 4：基线与用例保护不扩的后果。
  assert.match(doc, /不受保护/, '清单应写明基线与用例保护不扩则新语言已确认用例不受保护');
});

/**
 * 场景：SC-04 指南单独讲覆盖率运行现状与接入步骤（SPEC-01-3）。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack。
 * 预期：写明 i_runCoverage 只有 Node 实现、各环节依赖、无 JS 引用条目的报错原文、testing-evidence
 * 证据语言中立、定时覆盖率要求 npm 脚本，以及接入新语言的五步。
 * 单号：REQ-20261216-002
 */
test('SC-04 指南单独讲覆盖率运行', function testStackSupportExplainsCoverageRun(t) {
  // 输入：包内技术栈接入指南正文。
  const { doc } = f_pack(t);

  // 预期 1：壳与栈分离的现状与各环节（REQ-20261218-006 SPEC-04：i_runCoverage 为壳，
  // 运行命令与覆盖率表提取经语言路由栈对象取用）。
  assert.match(doc, /case-coverage\.mjs[\s\S]{0,200}i_runCoverage/, '覆盖率一节应点名 case-coverage.mjs 的 i_runCoverage');
  for (const step of ['运行范围', '执行命令', '用例统计', '覆盖率表', '新增行计算']) {
    assert.ok(doc.includes(step), `覆盖率一节应覆盖环节「${step}」`);
  }

  // 预期 2：全部语言围栏的报错原文与证据一侧语言中立（REQ-20261218-006 SPEC-02）。
  assert.match(doc, /没有 code-ref-js \/ code-ref-ts \/ code-ref-swift 引用，无法确定覆盖率运行范围/, '覆盖率一节应写明无引用条目的报错原文');
  assert.match(doc, /testing-evidence\.mjs[\s\S]{0,200}语言中立/, '覆盖率一节应写明 testing-evidence.mjs 证据一侧语言中立');

  // 预期 3：定时覆盖率两段命令取栈对象，缺 npm 脚本不再判失败提 Bug（REQ-20261218-006 SPEC-03 / SPEC-07）。
  assert.match(doc, /lint[\s\S]{0,40}coverageRun[\s\S]{0,200}不适用/, '覆盖率一节应写明定时任务两段命令取栈对象、无法识别栈记不适用');

  // 预期 4：接入新语言的五步。
  for (const key of ['选行覆盖数据来源', '拆壳与适配器', '运行范围读全部语言围栏', '注释掩码按语言参数化', '如实标注边界']) {
    assert.ok(doc.includes(key), `覆盖率接入步骤应含「${key}」`);
  }
});

/**
 * 场景：SC-05 指南给出 TS、Java、Swift 的现状差距（SPEC-01-4）。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack。
 * 预期：TS 走 Node 运行器但扩展名表不含 .ts；Java 没有 litenvi 实现、有方法扫描但无 code-ref-java
 * 后端围栏；SwiftPM 已接入部分入口而覆盖率与发布仍有缺口；仅 Xcode 工程项目在确认复验被跳过。
 * 单号：REQ-20261216-002
 */
test('SC-05 指南给出 TS、Java、Swift 现状差距', function testStackSupportExplainsLanguageGaps(t) {
  // 输入：包内技术栈接入指南正文。
  const { doc } = f_pack(t);

  // 预期 1：TS 的差距。
  assert.match(doc, /TypeScript[\s\S]{0,400}扩展名表不含[^\n]{0,10}\.ts/, 'TS 一节应写明 JS 扩展名表不含 .ts');

  // 预期 2：Java 的差距。
  assert.match(doc, /Java 没有 litenvi 实现/, 'Java 一节应写明没有 litenvi 实现');
  assert.match(doc, /code-ref-java/, 'Java 一节应写明后端围栏没有 code-ref-java');

  // 预期 3：Swift 的缺口与仅 Xcode 工程项目的表现。
  assert.match(doc, /SwiftPM 项目已接入第②层与大半第③层/, 'Swift 一节应写明已接入部分执行入口');
  assert.match(doc, /仍有缺口[\s\S]{0,60}\*\*覆盖率\*\*：入口只有 Node 实现/, 'Swift 一节应写明覆盖率仍是缺口');
  assert.match(doc, /仅有 Xcode 工程且没有 SwiftPM 清单[\s\S]{0,200}跳过/, 'Swift 一节应写明仅 Xcode 工程项目在确认复验被跳过');
});

/**
 * 场景：SC-06 指南以 TS 说明测试目录与运行器的区别（SPEC-01-4a）。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack。
 * 预期：写明测试目录仅声明文件范围、当前关联复验没有 .ts 运行分支、单用例执行未自动加载 tsx、
 * 全量可用项目脚本 node --import tsx --test；按环节列支持状态，写明 TypeScript 执行链路由后续
 * 条目跟踪（BUG-20261217-006：指南随包分发不得出现完整单号，跟踪指向改为不带单号的说法）。
 * 单号：REQ-20261216-002
 */
test('SC-06 指南以 TS 说明测试目录与运行器的区别', function testStackSupportExplainsTsDirectoryVsRunner(t) {
  // 输入：包内技术栈接入指南正文与仓库跟踪条目。
  const { doc } = f_pack(t);

  // 预期 1：测试目录只声明范围、不选运行器。
  assert.match(doc, /测试目录[^。\n]*只声明[\s\S]{0,80}文件范围/, '指南应写明测试目录仅声明文件范围');

  // 预期 2：关联复验与单用例执行的现状、全量的可用路径。
  assert.match(doc, /关联复验没有 `\.ts` 运行分支/, '指南应写明当前关联复验没有 .ts 运行分支');
  assert.match(doc, /未自动加载 `?tsx`?|没有自动加载 `?tsx`?/, '指南应写明单用例执行未自动加载 tsx');
  assert.match(doc, /node --import tsx --test/, '指南应写明全量可用项目脚本 node --import tsx --test');

  // 预期 3：按环节列支持状态。
  for (const phase of ['发现', '用例登记', '单条运行', '关联复验', '覆盖率']) {
    assert.ok(doc.includes(phase), `TS 支持状态应覆盖环节「${phase}」`);
  }

  // 预期 4：写明 TypeScript 执行链路由后续条目跟踪（BUG-20261217-006：指南随包分发、不得出现
  // 完整单号，跟踪指向改为不带单号的说法），且该跟踪条目 README 在仓库存在（指向不悬空）。
  assert.match(doc, /TypeScript 执行链路/, '指南应写明 TypeScript 执行链路由后续条目跟踪');
  assert.ok(liteFs.existsSync(`${f_ROOT}agent-team-board/data/requirements/REQ-20261216-009/README.md`), 'TypeScript 执行链路的跟踪条目 README 应在仓库存在');
});

/**
 * 场景：SC-07 指南提供 Swift 测试场景清单（SPEC-01-5）。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack。
 * 预期：逐项记录 Swift 七类场景的当前执行命令与覆盖率支持情况，写明 Swift 全链路由后续条目
 * 跟踪（BUG-20261217-006：指南随包分发不得出现完整单号，跟踪指向改为不带单号的说法）。
 * 单号：REQ-20261216-002
 */
test('SC-07 指南提供 Swift 测试场景清单', function testStackSupportHasSwiftScenarioChecklist(t) {
  // 输入：包内技术栈接入指南正文与仓库跟踪条目。
  const { doc } = f_pack(t);

  // 预期 1：七类场景齐全。
  for (const scene of ['需求完善时核验红灯', '看板手动运行', '待人工确认时重新核验', '合回前验证与合回后复验', '批次全量验证', '条目覆盖率和一键测试报告', '定时测试与发布前验证']) {
    assert.ok(doc.includes(scene), `Swift 场景清单应含「${scene}」`);
  }

  // 预期 2：写明 Swift 全链路由后续条目跟踪（BUG-20261217-006：指南随包分发、不得出现完整
  // 单号，跟踪指向改为不带单号的说法），且该跟踪条目 README 在仓库存在（指向不悬空）。
  assert.match(doc, /Swift 全链路/, '场景清单应写明 Swift 全链路由后续条目跟踪');
  assert.ok(liteFs.existsSync(`${f_ROOT}agent-team-board/data/requirements/REQ-20261216-012/README.md`), 'Swift 全链路的跟踪条目 README 应在仓库存在');
});

/**
 * 场景：SC-08 指南沉淀 Swift 接入的三个教训（SPEC-01-6）。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack。
 * 预期：三条教训的教训内容保留——先用真实工具链核对命令语义、清单解析别用宽正则、技能里别引用
 * 没随插件分发的技能；教训不再以完整单号标注（BUG-20261217-006：指南随包分发不得出现完整单号）。
 * 单号：REQ-20261216-002
 */
test('SC-08 指南沉淀 Swift 接入教训', function testStackSupportRecordsSwiftLessons(t) {
  // 输入：包内技术栈接入指南正文。
  const { doc } = f_pack(t);

  // 预期：三条教训的教训内容齐全（BUG-20261217-006：教训不再以完整单号标注，改为不带单号的
  // 说法，教训事实本身不得丢失；来源单号保留在仓库侧条目文档）。
  assert.match(doc, /先用真实工具链核对命令语义/, '教训一应保留「先用真实工具链核对命令语义」的教训');
  assert.match(doc, /清单解析别用宽正则/, '教训二应保留「清单解析别用宽正则」的教训');
  assert.match(doc, /技能里别引用没随插件分发的技能/, '教训三应保留「技能里别引用没随插件分发的技能」的教训');
});

/**
 * 场景：SC-09 指南写明流程约束（SPEC-01-7）。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack。
 * 预期：写明源码改动先 /req 登记、人工接受并移入计划、atb claim 认领后在独立工作区开发；接入用
 * TDD，并找一个该语言的真实项目做端到端验收。
 * 单号：REQ-20261216-002
 */
test('SC-09 指南写明流程约束', function testStackSupportStatesProcessConstraints(t) {
  // 输入：包内技术栈接入指南正文。
  const { doc } = f_pack(t);

  // 预期 1：登记与认领流程。
  assert.match(doc, /\/req[^。\n]*登记[\s\S]{0,200}接受[\s\S]{0,80}移入计划[\s\S]{0,120}atb claim/, '流程约束应写明登记 → 人工接受 → 移入计划 → claim');
  assert.match(doc, /独立工作区/, '流程约束应写明在独立工作区开发');

  // 预期 2：TDD 与真实项目端到端验收。
  assert.match(doc, /接入工作本身用 TDD|接入用 TDD/, '流程约束应写明接入用 TDD');
  assert.match(doc, /真实项目[\s\S]{0,120}端到端验收/, '流程约束应写明找该语言的真实项目做端到端验收');
});

/**
 * 场景：SC-10 AGENTS.md 技术栈对照表处有指南入口链接（SPEC-01-8）。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack；【文件】仓库根 AGENTS.md（不入包，从工作区读）。
 * 预期：AGENTS.md 技术栈对照表段落链接 ./skills/references/stack-support.md，且指南在分发包内（可被找到）。
 * 单号：REQ-20261216-002
 */
test('SC-10 AGENTS.md 对照表有指南入口链接', function testAgentsTechTableLinksStackSupport(t) {
  // 输入：包快照与仓库根 AGENTS.md 原文。
  const { report, doc } = f_pack(t);
  const agents = f_repo('AGENTS.md');

  // 预期 1：对照表段落带链接，指向指南。
  const tableIndex = agents.indexOf('当前技术栈对照表');
  assert.notEqual(tableIndex, -1, 'AGENTS.md 应有「当前技术栈对照表」段落');
  const section = agents.slice(tableIndex, tableIndex + 600);
  assert.match(section, /\[技术栈接入指南\]\(\.\/skills\/references\/stack-support\.md\)/, '技术栈对照表处应链接技术栈接入指南');

  // 预期 2：指南随分发包交付，链接目标真实可被找到。
  assert.ok(report && doc.includes(f_TITLE), `链接目标应随分发包交付（${f_DOC}）`);
});

/**
 * 场景：SC-11 指南单独讲发布流程按技术栈的差异并链接整改清单（SPEC-01-10）。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack；【文件】条目整改清单（仓库工作区读取）。
 * 预期：写明十三步顺序一致、每步实现按 JS + dev/main + 根目录文档写死；按 JS / TS / Swift / Java
 * 列各步可用情况；TS 完整发布、Swift 与 Java 第①步报错；链接 stack-remediation.md 且清单在仓库存在。
 * 单号：REQ-20261216-002
 */
test('SC-11 指南讲发布流程按技术栈的差异', function testStackSupportExplainsReleaseDiffs(t) {
  // 输入：包内技术栈接入指南正文与条目整改清单。
  const { doc } = f_pack(t);
  const remediation = f_repo('agent-team-board/data/requirements/REQ-20261216-002/stack-remediation.md');

  // 预期 1：十三步顺序一致、实现按单一形态写死。
  assert.match(doc, /十三个步骤顺序对所有项目一样/, '发布一节应写明十三步顺序对所有项目一样');
  assert.match(doc, /JS（Node）项目 \+ dev\/main 双分支 \+ 文档平铺在仓库根/, '发布一节应写明写死的形态');

  // 预期 2：按 JS / TS / Swift / Java 分列。
  for (const lang of ['JS（Node）', 'TS', 'Swift（SwiftPM）', 'Java']) {
    assert.ok(doc.includes(lang), `发布差异表应含「${lang}」列`);
  }

  // 预期 3：关键结论——TS 能完整发布，SwiftPM 与 Java 第①步报错。
  assert.match(doc, /TS 项目今天就能完整发布/, '发布一节应写明 TS 今天就能完整发布');
  assert.match(doc, /SwiftPM 与纯 Java 项目在发布第一步就失败/, '发布一节应写明 SwiftPM 与 Java 第①步报错');

  // 预期 4：链接整改清单且清单文件在仓库存在。
  assert.match(doc, /stack-remediation\.md/, '发布一节应链接整改清单 stack-remediation.md');
  assert.ok(remediation.includes('技术栈写死规则整改清单'), '整改清单文件应在仓库存在');
});

/**
 * 场景：SC-12 指南引用的源码路径与函数名真实存在（SPEC-01-9）。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack。
 * 预期：指南提到的 scripts/ 与 skills/ 路径在仓库工作区都存在；其中 lib / web / 技能路径随分发包
 * 分发（* -ext 为项目扩展不入包）；抽核的函数名在对应源码文件中能找到。
 * 单号：REQ-20261216-002
 */
test('SC-12 指南引用的源码路径与函数名真实存在', function testStackSupportReferencesRealSource(t) {
  // 输入：包内指南正文、包内源码与仓库工作区。
  const { files, read, doc } = f_pack(t);

  // 预期 1：提取指南里的 scripts/ 与 skills/ 路径，逐个确认在仓库工作区存在。
  // 以 - 结尾的匹配是通配写法（如 skills/atb-*-ext）被截断的残段，跳过不计。
  const mentioned = [...new Set([...doc.matchAll(/(?:scripts|skills)\/[\w./-]+/g)]
    .map((m) => m[0])
    .filter((raw) => !raw.endsWith('-'))
    .map((raw) => raw.replace(/[./-]+$/, '')))]
    .filter((p) => p.includes('/') && !p.endsWith('scripts') && !p.endsWith('skills'));
  assert.ok(mentioned.length >= 15, `指南应引用具体源码路径（实际提取 ${mentioned.length} 条）`);
  for (const p of mentioned) {
    assert.ok(liteFs.existsSync(`${f_ROOT}${p}`), `指南引用的路径应在仓库存在：${p}`);
  }

  // 预期 2：lib / web / 技能路径（非 *-ext）随分发包分发（教训三：不引用未分发内容）。
  for (const p of mentioned) {
    const distributable = p.startsWith('scripts/lib/') || p.startsWith('scripts/web/') || (p.startsWith('skills/') && !p.includes('-ext/'));
    if (!distributable || !/\.\w+$/.test(p)) continue;
    assert.ok(Object.hasOwn(files, p), `指南引用的实现文件应随分发包分发：${p}`);
  }

  // 预期 3：抽核函数名与所在文件一致（文档里的名字在对应源码里能找到）。
  const symbolChecks = [
    ['scripts/lib/litenvi-policy.mjs', 'f_detectStacks'],
    ['scripts/lib/case-registration.mjs', 'f_litenviEnabled'],
    ['scripts/lib/case-registration.mjs', 'f_REF_BLOCK_RE'],
    ['scripts/lib/case-source.mjs', 'i_resolveCaseRef'],
    // REQ-20261218-004：扩展名与解析分派收进栈目录 code-parser（经 lang-router 静态路由），
    // case-source 的 LANG_EXTS 表删除，改为抽核语言路由的语言清单与栈合同 extensions。
    ['scripts/lib/stack-support/lang-router.mjs', 'i_stackLanguagePattern'],
    ['scripts/lib/stack-support/js/code-parser.mjs', 'i_extensions'],
    ['scripts/lib/stack-support/swift/lintest-info.mjs', 'i_swiftTestTargetOf'],
    ['scripts/lib/stack-support/swift/lintest-info.mjs', 'i_swiftFilterArg'],
    // REQ-20261218-011：函数改名 i_manifestTestTargets，抽核清单同步现名（BUG-20261219-011）。
    ['scripts/lib/stack-support/swift/lintest-info.mjs', 'i_manifestTestTargets'],
    ['scripts/lib/commit-store.mjs', 'i_isTestPath'],
    ['scripts/lib/batch.mjs', 'f_fulltestCommandOf'],
    // REQ-20261218-009：MEIT_STACKS 白名单随 MEIT 废弃删除，指南改由技术栈自动识别承接，
    // 不再抽核该符号（MEIT 不出现的反向断言见 ui/setting/meit-retire-req-20261218-009.test.mjs）。
    ['scripts/lib/case-coverage.mjs', 'i_runCoverage'],
    ['scripts/lib/stack-support/js/lintest-info.mjs', 'i_extractCoverageTable'],
    ['scripts/lib/refine-spec-mapping.mjs', 'CODE_REF_FENCE_RE'],
  ];
  for (const [file, symbol] of symbolChecks) {
    assert.ok(doc.includes(symbol), `指南应引用 ${symbol}（核对 ${file}）`);
    assert.match(read(file), new RegExp(`\\b${symbol}\\b`), `${file} 应定义 ${symbol}`);
  }
});

/**
 * 场景：SC-13 指南引用的清单解析函数与改名后的源码现名一致（BUG-20261219-011）。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack。
 * 预期：指南引用 REQ-20261218-011 改名后的现名 i_manifestTestTargets、不再出现旧名
 * f_manifestTestTargets；源码 scripts/lib/stack-support/swift/lintest-info.mjs 定义现名。
 * 单号：BUG-20261219-011
 */
test('SC-13 指南引用的清单解析函数为改名后的现名', function testGuideUsesRenamedManifestTestTargets(t) {
  // 输入：包内指南正文与包内源码。
  const { read, doc } = f_pack(t);

  // 预期 1：指南引用改名后的现名，且不再出现旧名（改名后指南未同步，登记红灯）。
  assert.ok(doc.includes('i_manifestTestTargets'), '指南应引用改名后的 i_manifestTestTargets');
  assert.ok(!doc.includes('f_manifestTestTargets'), '指南不应再引用旧名 f_manifestTestTargets');

  // 预期 2：现名在对应源码文件中定义（确认对齐目标真实存在）。
  assert.match(
    read('scripts/lib/stack-support/swift/lintest-info.mjs'),
    /\bi_manifestTestTargets\b/,
    'lintest-info.mjs 应定义 i_manifestTestTargets',
  );
});
