// REQ-20261212-003 SPEC-04 完成核验：「场景登记」登记项的引用与处置校验。纯文本解析，不读文件、
// 不跑 Git——调用方负责取来用例文档原文、README 规格清单编号与用例文档各规格条目的 SC 用例
// 说明块编号清单。口径（design.md「方案」节固化的最少字段，与 REQ-20261211-006 登记模式同构）：
//   · 场景登记：用例文档里标题以「场景登记」开头的章节小节登记关键场景；登记项是节内以
//     SCEN-数字 开头的列表条目、编号本条目内唯一。
//   · 闭合标记：每项以「（对应：SPEC-xx SC-xx）」对应到规格与用例（SPEC 编号必填、SC 用例编号
//     选填），或以「（处置：UC-xx）」交接到「未覆盖范围」登记项（UC 编号必填）；两种标记都没有
//     算引用缺失。
//   · 引用目标存在性：对应引用的 SPEC 编号须在 README 规格清单，SC 编号须是对应规格条目内的
//     `##### SC-数字` 用例说明块；处置引用的 UC 编号须在用例文档「未覆盖范围」节有登记。
//   · 编号重复：SCEN 编号本条目内唯一，重复出现无法唯一对应处置，逐组点名。
//   · 核验只在有 SCEN 登记项时介入：无登记项（节缺失或空节）返回空问题清单，不新增任何输入要求。

import { i_keywordSections, i_registeredItems } from './refine-pending-gate.mjs';

// 对应 / 处置标记里的编号引用（SPEC-9、SC-01、UC-12 形态，尾部连字符/点归一交给读取方）。
const SPEC_REF_RE = /SPEC-\d[\w.-]*/g;
const CASE_REF_RE = /SC-\d[\w.-]*/g;
const UNCOVERED_REF_RE = /UC-\d[\w.-]*/g;

// 私有：取标记内容——「（对应：…）」「（处置：…）」全角括号里的文字；缺标记返回 null。
function f_markContent(text, mark) {
  const m = new RegExp(`（${mark}：([^）]*)）`).exec(text);
  return m ? m[1] : null;
}

// 私有：「对应」标记的问题行——SPEC 编号必填且须在 README 规格清单；SC 编号选填，填了须是
// 对应规格条目内的 SC 用例说明块编号（多个规格引用时取其并集）。
function f_correspondingProblems(file, item, content, readmeSpecIds, caseScIds) {
  const problems = [];
  const specRefs = [...content.matchAll(SPEC_REF_RE)].map((m) => m[0].replace(/[.-]+$/, ''));
  const caseRefs = [...content.matchAll(CASE_REF_RE)].map((m) => m[0].replace(/[.-]+$/, ''));
  if (!specRefs.length) {
    return [`${file}：${item.id} 的「对应」缺规格编号（须写「（对应：SPEC-xx SC-xx）」，SPEC 编号必填）`];
  }
  const missingSpecs = specRefs.filter((ref) => !readmeSpecIds.includes(ref));
  if (missingSpecs.length) {
    problems.push(`${file}：${item.id} 的「对应」引用的 ${missingSpecs.join('、')} 不在 README 规格清单（先在 README 规格清单落该规格再回执）`);
  }
  const knownCaseIds = specRefs.flatMap((ref) => caseScIds.get(ref) || []);
  const missingCases = caseRefs.filter((ref) => !knownCaseIds.includes(ref));
  if (missingCases.length) {
    problems.push(`${file}：${item.id} 的「对应」引用的用例编号 ${missingCases.join('、')} 不是对应规格条目内的用例说明块（在该规格条目内补「##### <编号> 用例名」说明块，或改为条目内已有的 SC 编号）`);
  }
  return problems;
}

// 私有：「处置」标记的问题行——UC 编号必填且须在用例文档「未覆盖范围」节有登记。
function f_disposalProblems(file, item, content, uncoveredIds) {
  const uncoveredRefs = [...content.matchAll(UNCOVERED_REF_RE)].map((m) => m[0].replace(/[.-]+$/, ''));
  if (!uncoveredRefs.length) {
    return [`${file}：${item.id} 的「处置」缺未覆盖编号（须写「（处置：UC-xx）」，UC 编号必填）`];
  }
  const missing = uncoveredRefs.filter((ref) => !uncoveredIds.includes(ref));
  if (missing.length) {
    return [`${file}：${item.id} 的「处置」引用的 ${missing.join('、')} 不在「未覆盖范围」节（先在未覆盖范围落该编号再回执）`];
  }
  return [];
}

// 私有：一条场景登记项的问题行清单（合规返回空表）——两种闭合标记都没有点名补哪种写法；
// 写了的标记逐个核对引用目标存在性（对应与处置同时写时两处都查）。
function f_scenarioProblems(file, item, readmeSpecIds, caseScIds, uncoveredIds) {
  const corresponding = f_markContent(item.text, '对应');
  const disposal = f_markContent(item.text, '处置');
  if (corresponding === null && disposal === null) {
    return [`${file}：${item.id} 缺闭合标记（每项以「（对应：SPEC-xx SC-xx）」对应到规格与用例，或以「（处置：UC-xx）」交接到未覆盖范围登记项）`];
  }
  const problems = [];
  if (corresponding !== null) problems.push(...f_correspondingProblems(file, item, corresponding, readmeSpecIds, caseScIds));
  if (disposal !== null) problems.push(...f_disposalProblems(file, item, disposal, uncoveredIds));
  return problems;
}

// 内部：包内协作——refine done 记完成前的场景登记核验（REQ-20261212-003 SPEC-04，与
// REQ-20261211-006 悬空项核验并列叠加）。casesDoc：{ file, text } | null 用例文档，扫描「场景
// 登记」节；readmeSpecIds：README 规格清单编号；caseScIds：用例文档各规格条目内的 SC 用例
// 说明块编号清单（Map）。返回逐条人话问题清单（含场景编号、所在文件与修正方式），空清单表示
// 没有登记项或全部闭合合规、照常放行。
export function i_verifyScenarioGate({ casesDoc = null, readmeSpecIds = [], caseScIds = new Map() } = {}) {
  if (!casesDoc || typeof casesDoc.text !== 'string') return [];
  const registryItems = i_keywordSections(casesDoc.text, '场景登记')
    .flatMap((section) => i_registeredItems(section.lines, 'SCEN'));
  if (!registryItems.length) return []; // 无登记项不介入
  const uncoveredIds = i_keywordSections(casesDoc.text, '未覆盖范围')
    .flatMap((section) => i_registeredItems(section.lines, 'UC'))
    .map((item) => item.id);
  const problems = [];
  const seenIds = new Map();
  for (const item of registryItems) {
    seenIds.set(item.id, [...(seenIds.get(item.id) || []), casesDoc.file]);
    problems.push(...f_scenarioProblems(casesDoc.file, item, readmeSpecIds, caseScIds, uncoveredIds));
  }
  for (const [id, files] of seenIds) {
    if (files.length > 1) problems.push(`${id} 编号重复（登记于：${[...new Set(files)].join('、')}）`);
  }
  return problems;
}
